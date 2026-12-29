'use strict';
// Executable contract prototype only. No network, no production tokens or player data.
// Server implementations must enforce the same rules transactionally.
const assert = require('node:assert/strict');
class Contract {
  constructor() { this.saves = new Map(); this.claims = new Map(); this.receipts = new Map(); }
  key(user, game) {
    if (typeof user !== 'string' || !user || !['village','clans','cat-battle'].includes(game)) throw Error('identity');
    return JSON.stringify([user,game]);
  }
  read(user, game) {
    const row = this.saves.get(this.key(user,game));
    return row ? structuredClone(row) : null;
  }
  // authenticated subject is supplied by the server, never a client-selected player id.
  bindLegacy(user, game, legacyId, proofValid, progress) {
    const key = this.key(user,game), claim = JSON.stringify([game,legacyId]);
    if (!proofValid || !legacyId) throw Error('unverified legacy owner');
    if (this.claims.has(claim)) {
      if (this.claims.get(claim) !== key) throw Error('already linked');
      return this.read(user,game);
    }
    if (this.saves.has(key)) throw Error('conflict requires explicit reconciliation');
    this.saves.set(key,{revision:1,progress:structuredClone(progress),wallet:0});
    this.claims.set(claim,key);
    return this.read(user,game);
  }
  save(user, game, expectedRevision, progress) {
    const key = this.key(user,game), row = this.saves.get(key);
    if (!row || row.revision !== expectedRevision) throw Error('revision conflict');
    // Progress is an opaque gameplay snapshot. Never use it to authorize paid value.
    row.progress=structuredClone(progress);row.revision++;
    return this.read(user,game);
  }
  grant(user, game, proof) {
    const key=this.key(user,game),row=this.saves.get(key);
    // In production these values MUST come from provider/backend verification, not browser callbacks.
    if (!row || !proof.verified || proof.user!==user || proof.game!==game || !proof.id ||
        !['play','web','reward'].includes(proof.provider) ||
        !Number.isSafeInteger(proof.units) || proof.units<=0) throw Error('unverified entitlement');
    const id=JSON.stringify([proof.provider,proof.id]);
    if (this.receipts.has(id)) {
      if(this.receipts.get(id)!==key) throw Error('receipt owned by another account or game');
      return this.read(user,game);
    }
    this.receipts.set(id,key);row.wallet+=proof.units;row.revision++;
    return this.read(user,game);
  }
}
function test() {
  const x=new Contract(),games=['village','clans','cat-battle'];
  let passed=0;
  for(const game of games) {
    const original={level:9,offlineCoins:88,inventory:['old']};const old=JSON.stringify(original);
    assert.throws(()=>x.bindLegacy('A',game,'one',false,original));passed++;
    assert.equal(x.bindLegacy('A',game,'one',true,original).revision,1);passed++;
    assert.equal(JSON.stringify(original),old);passed++;
    assert.equal(x.bindLegacy('A',game,'one',true,original).revision,1);passed++;
    assert.throws(()=>x.bindLegacy('B',game,'one',true,original));passed++;
    assert.throws(()=>x.bindLegacy('A',game,'other',true,{level:1}));passed++;
    assert.equal(x.read('B',game),null);passed++;
    const first=x.read('A',game);x.save('A',game,first.revision,{level:10});
    assert.throws(()=>x.save('A',game,first.revision,{level:1}));passed++;
    assert.equal(x.read('A',game).progress.level,10);passed++;
    const proof={verified:true,provider:'play',id:'txn-'+game,user:'A',game,units:100};
    assert.throws(()=>x.grant('A',game,{...proof,verified:false}));passed++;
    assert.equal(x.grant('A',game,proof).wallet,100);passed++;
    assert.equal(x.grant('A',game,proof).wallet,100);passed++;
    const web={...proof,provider:'web',id:'web-'+game,units:20};
    assert.equal(x.grant('A',game,web).wallet,120);passed++;
    const reward={...proof,provider:'reward',id:'reward-'+game,units:3};
    assert.equal(x.grant('A',game,reward).wallet,123);passed++;
    assert.equal(x.grant('A',game,reward).wallet,123);passed++;
    x.save('A',game,x.read('A',game).revision,{level:11,wallet:999999});
    assert.equal(x.read('A',game).wallet,123);passed++;
  }
  assert.throws(()=>x.grant('A','clans',{verified:true,provider:'play',id:'txn-village',user:'A',game:'clans',units:100}));passed++;
  console.log('PASS '+passed+' reference contract assertions across 3 games; NOT production integration or device QA.');
}
if(require.main===module) test();
module.exports={Contract};
