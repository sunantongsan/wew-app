"""Isolated, in-memory checkout fulfillment reference. Not a live payment integration.
All catalog prices and provider events here are synthetic fixtures, never production offers.
Production MUST authenticate users, use official Stripe signature SDK + server retrieval,
a real transactional database, strict catalog, and validated native receipt integration.
"""
import sqlite3
import unittest

CATALOG = {(g, 'fixture_gems'): (3400, 'thb', 100) for g in ('village','clans','cat-battle')}

class Ledger:
    def __init__(self):
        self.db=sqlite3.connect(':memory:', isolation_level=None)
        self.db.executescript("""
          create table orders (id text primary key, owner text not null, game text not null,
            sku text not null, minor integer not null, currency text not null, units integer not null,
            session text unique, payment text unique, state text not null default 'pending');
          create table wallet (owner text, game text, balance integer not null, primary key(owner,game));
          create table grants (payment text primary key, order_id text unique, owner text, game text, units integer);
          create table review (payment text primary key, reason text not null);
        """)
    def order(self, owner, game, sku, order_id, session):
        if not owner or not order_id or not session or (game,sku) not in CATALOG:
            raise ValueError('invalid catalog/identity')
        amount,currency,units=CATALOG[game,sku]
        self.db.execute('insert into orders(id,owner,game,sku,minor,currency,units,session) values(?,?,?,?,?,?,?,?)',
                        (order_id,owner,game,sku,amount,currency,units,session))
    def read_balance(self, owner, game):
        row=self.db.execute('select balance from wallet where owner=? and game=?',(owner,game)).fetchone()
        return row[0] if row else 0
    def status(self, owner, order):
        row=self.db.execute('select state from orders where id=? and owner=?',(order,owner)).fetchone()
        return row[0] if row else None
    def fulfill(self, event, simulate_crash=False):
        # verified is supplied only by the trusted server transport in this mock,
        # never accepted from client JSON. No live payment is processed by this code.
        if event.get('verified') is not True or event.get('livemode') is not False:
            raise ValueError('unverified or wrong mode')
        if event.get('type') not in ('checkout.session.completed','checkout.session.async_payment_succeeded'):
            return 'ignored'
        if event.get('payment_status')!='paid':
            return 'pending'
        if not isinstance(event.get('amount_total'),int) or not event.get('payment_intent'):
            raise ValueError('invalid payment')
        db=self.db
        db.execute('begin immediate')
        try:
            row=db.execute('select owner,game,sku,minor,currency,units,session,payment,state from orders where id=?',(event.get('order_id'),)).fetchone()
            if not row: raise ValueError('unknown order')
            owner,game,sku,minor,currency,units,session,payment,state=row
            if (session!=event.get('session') or owner!=event.get('owner') or game!=event.get('game') or
                sku!=event.get('sku') or minor!=event.get('amount_total') or currency!=event.get('currency')):
                raise ValueError('order mismatch')
            tx=event['payment_intent']
            if db.execute('select 1 from review where payment=?',(tx,)).fetchone():
                db.execute('commit');return 'review'
            if state=='paid':
                if payment!=tx:raise ValueError('different payment for completed order')
                db.execute('commit');return 'duplicate'
            db.execute('insert into grants values(?,?,?,?,?)',(tx,event['order_id'],owner,game,units))
            db.execute('insert into wallet values(?,?,?) on conflict(owner,game) do update set balance=balance+excluded.balance',(owner,game,units))
            if simulate_crash:raise RuntimeError('simulated crash')
            db.execute("update orders set state='paid',payment=? where id=?",(tx,event['order_id']))
            db.execute('commit');return 'credited'
        except Exception:
            db.execute('rollback');raise
    def refund_review(self, verified, payment, reason='refund/dispute'):
        if verified is not True or not payment:raise ValueError('unverified review')
        # A hold/reconciliation case, not a blind subtraction of the player's legacy balance.
        self.db.execute('insert or ignore into review values(?,?)',(payment,reason))

class QA(unittest.TestCase):
    def setUp(self):
        self.l=Ledger()
        self.l.order('player-a','village','fixture_gems','o1','s1')
        self.e=dict(verified=True,livemode=False,type='checkout.session.completed',payment_status='paid',
                    payment_intent='pi1',order_id='o1',session='s1',owner='player-a',game='village',
                    sku='fixture_gems',amount_total=3400,currency='thb')
    def patch(self,**kw):return {**self.e,**kw}
    def test_paid(self):
        self.assertEqual(self.l.fulfill(self.e),'credited');self.assertEqual(self.l.read_balance('player-a','village'),100)
    def test_duplicate_event(self):
        self.l.fulfill(self.e);self.assertEqual(self.l.fulfill(self.e),'duplicate');self.assertEqual(self.l.read_balance('player-a','village'),100)
    def test_async_success(self):
        self.assertEqual(self.l.fulfill(self.patch(payment_status='unpaid')),'pending')
        self.assertEqual(self.l.fulfill(self.patch(type='checkout.session.async_payment_succeeded')),'credited')
    def test_async_duplicate(self):
        self.l.fulfill(self.e);self.assertEqual(self.l.fulfill(self.patch(type='checkout.session.async_payment_succeeded')),'duplicate')
    def test_unpaid(self):
        self.assertEqual(self.l.fulfill(self.patch(payment_status='unpaid')),'pending');self.assertEqual(self.l.read_balance('player-a','village'),0)
    def test_failure(self):
        self.assertEqual(self.l.fulfill(self.patch(type='checkout.session.async_payment_failed')),'ignored')
    def test_unverified(self):
        with self.assertRaises(ValueError):self.l.fulfill(self.patch(verified=False))
    def test_live_mode_rejected(self):
        with self.assertRaises(ValueError):self.l.fulfill(self.patch(livemode=True))
    def test_mismatches(self):
        for k,v in dict(order_id='missing',session='s2',owner='player-b',game='clans',sku='fake',amount_total=1,currency='usd').items():
            with self.subTest(key=k):
                with self.assertRaises(ValueError):self.l.fulfill(self.patch(**{k:v}))
        self.assertEqual(self.l.read_balance('player-a','village'),0)
    def test_order_replay_on_other_game(self):
        self.l.fulfill(self.e);self.l.order('player-a','clans','fixture_gems','o2','s2')
        with self.assertRaises(sqlite3.IntegrityError):self.l.fulfill(self.patch(order_id='o2',session='s2',game='clans'))
        self.assertEqual(self.l.read_balance('player-a','clans'),0)
    def test_cross_game_isolation(self):
        self.l.fulfill(self.e)
        for game,oid,sid,pi in [('clans','o2','s2','pi2'),('cat-battle','o3','s3','pi3')]:
            self.l.order('player-a',game,'fixture_gems',oid,sid)
            self.l.fulfill(self.patch(game=game,order_id=oid,session=sid,payment_intent=pi))
            self.assertEqual(self.l.read_balance('player-a',game),100)
        self.assertEqual(self.l.read_balance('player-a','village'),100)
    def test_other_account(self):
        self.l.fulfill(self.e);self.assertEqual(self.l.read_balance('player-b','village'),0)
        self.assertIsNone(self.l.status('player-b','o1'))
    def test_rollback_and_retry(self):
        with self.assertRaises(RuntimeError):self.l.fulfill(self.e,simulate_crash=True)
        self.assertEqual(self.l.read_balance('player-a','village'),0)
        self.assertEqual(self.l.status('player-a','o1'),'pending')
        self.assertEqual(self.l.fulfill(self.e),'credited')
    def test_refund_before_completion(self):
        self.l.refund_review(True,'pi1')
        self.assertEqual(self.l.fulfill(self.e),'review')
        self.assertEqual(self.l.read_balance('player-a','village'),0)
    def test_refund_after_completion(self):
        self.l.fulfill(self.e);self.l.refund_review(True,'pi1');self.l.refund_review(True,'pi1')
        self.assertEqual(self.l.fulfill(self.e),'review')
        self.assertEqual(self.l.read_balance('player-a','village'),100)
    def test_different_payment_on_paid_order(self):
        self.l.fulfill(self.e)
        with self.assertRaises(ValueError):self.l.fulfill(self.patch(payment_intent='pi2'))
    def test_unknown_sku(self):
        with self.assertRaises(ValueError):self.l.order('player-a','village','fake','o4','s4')
    def test_missing_payment(self):
        with self.assertRaises(ValueError):self.l.fulfill(self.patch(payment_intent=''))
    def test_session_uniqueness(self):
        with self.assertRaises(sqlite3.IntegrityError):self.l.order('player-b','village','fixture_gems','o4','s1')
if __name__=='__main__':unittest.main(verbosity=2)
