'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {RaidStore}=require('../vps/store.cjs');
const {bot}=require('../functions/bots');
const {transferOne}=require('../vps/island-inventory.cjs');
const legacyRoot=process.env.DUCK_LEGACY_CHECKOUT;
test('pinned old binary can reopen a quiescent synthetic migrated DB without dropping island receipts',async()=>{
  assert(legacyRoot,'Missing isolated legacy checkout');
  const {RaidStore:OldStore}=require(path.join(legacyRoot,'vps/store.cjs'));
  assert.notEqual(OldStore,RaidStore);
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'duck-old-binary-'));
  const file=path.join(dir,'synthetic.sqlite'),backup=path.join(dir,'backup.sqlite');
  const t=Date.UTC(2026,11,29,9),owner='11111111-2222-4333-8444-555555555555';
  const record={receipt:'training:old-binary-001',owner,status:'debited',kind:'training-transfer',k:'fork',qty:80};
  const source={readDebitedTransfer:async key=>key===record.receipt?{...record}:null};
  const war='a1111111-2222-4333-8444-555555555555',receipt='b1111111-2222-4333-8444-555555555555';
  let s;
  const islandRows=db=>Object.fromEntries(db.sql("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'clan_island_%' ORDER BY name").all().map(({name})=>[name,db.sql('SELECT * FROM "'+name.replaceAll('"','""')+'" ORDER BY rowid').all()]));
  try {
    s=new OldStore(file);
    s.put('u0',{...bot(406,t),isBot:false,name:'Before upgrade',lockedUntil:0,onlineUntil:t-1000});
    s.allianceCreate('u0',{name:'Test Clan'},t);
    s.db.close();
    s=new RaidStore(file,{islands:true});
    const c=s.islandAccountChallenge('u0',t);s.islandAccountBindVerified('u0',c.challenge,owner,t);
    const credit=await transferOne(s,source,'u0',record.receipt,()=>t);
    const donation=s.islandDonate('u0',{nonce:'old-bin-donate1',k:'fork',qty:20},t);
    const reward={receipt,diamonds:150,parts:1,blueprint:null,pendingDelivery:true};
    s.sql('INSERT INTO clan_island_reward_escrow VALUES(?,?,?,?)').run(war,'u0',JSON.stringify(reward),t);
    s.put('u0',{...s.player('u0'),name:'After upgrade'});
    // No active war or loan issued. This does not prove active ticket rollback.
    const before=islandRows(s);assert(Object.keys(before).length>0);
    s.sql('VACUUM INTO ?').run(backup);s.db.close();
    s=new OldStore(file);
    assert.equal(s.player('u0').name,'After upgrade');
    assert.deepEqual(islandRows(s),before);
    s.put('u0',{...s.player('u0'),name:'Legacy binary write'});
    const normal=s.sql('SELECT * FROM players ORDER BY id').all();
    s.db.close();s=new RaidStore(file,{islands:true});
    assert.deepEqual(s.sql('SELECT * FROM players ORDER BY id').all(),normal);
    assert.deepEqual(islandRows(s),before);
    assert.deepEqual(await transferOne(s,source,'u0',record.receipt,()=>t+1),credit);
    assert.deepEqual(s.islandDonate('u0',{nonce:'old-bin-donate1',k:'fork',qty:20},t+1),donation);
    assert.equal(s.islandInventory('u0').troops.fork,60);
    assert.equal(s.islandNextDelivery().reward.receipt,receipt);
    const b=new RaidStore(backup,{islands:true});
    try{assert.equal(b.player('u0').name,'After upgrade');assert.deepEqual(islandRows(b),before);}finally{b.db.close();}
  }finally{try{s?.db.close();}catch{}fs.rmSync(dir,{recursive:true,force:true});}
});


test('same staged binary resumes a reserved war ticket and pending replay from independent backup exactly once',()=>{
  const {replay}=require('../functions/game');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'duck-war-recovery-'));
  const file=path.join(dir,'synthetic.sqlite'),copy=path.join(dir,'pending-backup.sqlite');
  const t=Date.UTC(2026,11,28,9),land={x:71.5,y:9.5},done=t+161000;
  let s=new RaidStore(file,{islands:true}),backup;
  try{
    for(let i=0;i<6;i++)s.put('u'+i,{...bot(406,t),isBot:false,name:'Synthetic '+i,visitKey:('0000000000000000000000000000000'+i).slice(-32),lockedUntil:0,onlineUntil:t-1000});
    const a=s.allianceCreate('u0',{name:'Recovery A'},t).alliance,b=s.allianceCreate('u3',{name:'Recovery B'},t).alliance;
    for(const i of [1,2])s.allianceJoin('u'+i,{id:a.id},t);
    for(const i of [4,5])s.allianceJoin('u'+i,{id:b.id},t);
    s.islandInventorySave('u0',{honey:0,troops:{fork:80}});
    s.islandDonate('u0',{nonce:'recovery-donation',k:'fork',qty:80},t);
    assert.equal(s.islandWarQueue('u0',{size:3},t).status,'queued');
    const war=s.islandWarQueue('u3',{size:3},t);
    assert.equal(war.status,'active');
    s.islandInventorySave('u1',{honey:0,troops:{fork:42}});
    const loan=s.islandWithdraw('u1',{nonce:'recovery-loan',k:'fork',qty:20,purpose:'attack'},t);
    const request={nonce:'recovery-ticket',army:{fork:40}},ticket=s.islandWarStart('u1',request,t);
    assert.equal(ticket.battle.islandLoan,loan.id);
    assert.equal(s.islandInventory('u1').troops.fork,2);
    const normal=s.sql('SELECT * FROM players ORDER BY id').all();
    s.db.close();s=new RaidStore(file,{islands:true});
    assert.equal(s.islandWarStart('u1',request,t+1).id,ticket.id);
    assert.equal(s.islandInventory('u1').troops.fork,2);
    assert.throws(()=>s.islandWarFinish('u2',{id:ticket.id},t+2),/ไม่พบ/);
    const events=[{t:1,ally:1,...land},...Array.from({length:40},(_,i)=>({t:i+2,k:'fork',...land}))];
    const proof=replay(ticket.battle,events,3200,161000);
    assert.equal(proof.allyUsed,true);
    assert.deepEqual(s.islandWarFinish('u1',{id:ticket.id,events,ticks:3200},done),{pending:true});
    s.sql('VACUUM INTO ?').run(copy);
    s.db.close();s=new RaidStore(file,{islands:true});
    backup=new RaidStore(copy,{islands:true});
    const recover=db=>{
      assert.equal(db.nextJob().id,ticket.id);
      db.apply(ticket.id,proof,done);
      const result=db.islandWarFinish('u1',{id:ticket.id},done+1);
      assert.equal(result.points,100);
      assert.equal(db.islandState('u0',{},done+1).limits.stock,80-proof.allyLost.length);
      const inventory=db.islandInventory('u1'),stock=db.islandState('u0',{},done+1).limits.stock;
      db.apply(ticket.id,proof,done+2);
      assert.deepEqual(db.islandWarFinish('u1',{id:ticket.id},done+3),result);
      assert.deepEqual(db.islandInventory('u1'),inventory);
      assert.equal(db.islandState('u0',{},done+3).limits.stock,stock);
      assert.deepEqual(db.sql('SELECT * FROM players ORDER BY id').all(),normal);
      return {result,inventory,stock};
    };
    assert.deepEqual(recover(s),recover(backup));
  }finally{try{s?.db.close();}catch{}try{backup?.db.close();}catch{}fs.rmSync(dir,{recursive:true,force:true});}
});

test('expired reserved war drains exactly once before quiescent old-binary rollback',()=>{
  assert(legacyRoot,'Missing isolated legacy checkout');
  const {RaidStore:OldStore}=require(path.join(legacyRoot,'vps/store.cjs'));
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'duck-expired-war-rollback-'));
  const file=path.join(dir,'synthetic.sqlite');
  const t=Date.UTC(2026,11,28,9);
  let s=new RaidStore(file,{islands:true});
  try{
    for(let i=0;i<6;i++)s.put('u'+i,{...bot(406,t),isBot:false,name:'Synthetic '+i,visitKey:('0000000000000000000000000000000'+i).slice(-32),lockedUntil:0,onlineUntil:t-1000});
    const a=s.allianceCreate('u0',{name:'Expiry A'},t).alliance,b=s.allianceCreate('u3',{name:'Expiry B'},t).alliance;
    for(const i of [1,2])s.allianceJoin('u'+i,{id:a.id},t);
    for(const i of [4,5])s.allianceJoin('u'+i,{id:b.id},t);
    s.islandInventorySave('u0',{honey:0,troops:{fork:80}});
    s.islandDonate('u0',{nonce:'expiry-donation',k:'fork',qty:80},t);
    assert.equal(s.islandWarQueue('u0',{size:3},t).status,'queued');
    const war=s.islandWarQueue('u3',{size:3},t);
    assert.equal(war.status,'active');
    s.islandInventorySave('u1',{honey:0,troops:{fork:42}});
    const loan=s.islandWithdraw('u1',{nonce:'expiry-loan',k:'fork',qty:20,purpose:'attack'},t);
    const quotaBefore=s.islandState('u1',{},t);
    assert.equal(quotaBefore.war.quota,2); // level 1 permits two attacks per day
    assert.equal(quotaBefore.war.remaining,quotaBefore.war.quota);
    assert.equal(quotaBefore.limits.remaining,0); // one daily support trip already reserved
    const request={nonce:'expiry-ticket',army:{fork:40}},ticket=s.islandWarStart('u1',request,t);
    assert.equal(ticket.battle.islandLoan,loan.id);
    const deadline=t+ticket.remaining,expired=deadline+1;
    assert(deadline<war.end);
    assert.equal(s.islandInventory('u1').troops.fork,2);
    const remainingAfterStart=quotaBefore.war.remaining-1;
    assert.equal(s.islandState('u1',{},t).war.remaining,remainingAfterStart);
    const normal=s.sql('SELECT * FROM players ORDER BY id').all();
    s.db.close();s=new RaidStore(file,{islands:true});
    // The maintenance expiry path, not a fabricated battle result.
    s.expire(expired);
    const job=s.nextJob();
    assert.equal(job.id,ticket.id);
    assert.deepEqual(JSON.parse(job.input),{ticks:0,events:[]});
    assert(job.submitted>=job.expires);
    s.db.close();s=new RaidStore(file,{islands:true});
    assert.equal(s.nextJob().id,ticket.id);
    s.apply(ticket.id,null,expired+1);
    const result=s.islandWarFinish('u1',{id:ticket.id},expired+2);
    assert.equal(result.expired,true);assert.equal(result.verified,false);assert.equal(result.points,0);
    assert.equal(s.islandInventory('u1').troops.fork,42);
    const state=s.islandState('u1',{},expired+2);
    assert.equal(state.limits.stock,80);assert.equal(state.limits.outstanding,0);
    assert.equal(state.war.remaining,remainingAfterStart);assert.equal(state.limits.remaining,0);
    s.apply(ticket.id,null,expired+3);
    assert.deepEqual(s.islandWarFinish('u1',{id:ticket.id},expired+4),result);
    assert.equal(s.islandInventory('u1').troops.fork,42);
    const afterRetry=s.islandState('u1',{},expired+4);
    assert.equal(afterRetry.limits.stock,80);
    assert.equal(afterRetry.limits.outstanding,0);
    assert.equal(afterRetry.war.remaining,remainingAfterStart);
    assert.equal(afterRetry.limits.remaining,0);
    assert.equal(result.participated,false);
    assert.equal(s.sql('SELECT count(*) n FROM clan_island_attacks WHERE result IS NULL OR input IS NOT NULL').get().n,0);
    assert.equal(s.sql('SELECT count(*) n FROM clan_island_loans WHERE closed=0').get().n,0);
    assert.deepEqual(s.sql('SELECT * FROM players ORDER BY id').all(),normal);
    const afterWar=war.end+1;
    assert.equal(s.islandState('u1',{},afterWar).war.status,'ended');
    assert.throws(()=>s.islandWarClaim('u1',{id:war.id},afterWar),/ต้องเข้าร่วม/);
    const islandRows=db=>Object.fromEntries(db.sql("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'clan_island_%' ORDER BY name").all().map(({name})=>[name,db.sql('SELECT * FROM "'+name.replaceAll('"','""')+'" ORDER BY rowid').all()]));
    const before=islandRows(s);
    s.db.close();s=new OldStore(file);
    assert.deepEqual(islandRows(s),before);
    s.put('u1',{...s.player('u1'),name:'Quiescent old binary write'});
    const after=s.sql('SELECT * FROM players ORDER BY id').all();
    s.db.close();s=new RaidStore(file,{islands:true});
    assert.deepEqual(islandRows(s),before);
    assert.deepEqual(s.sql('SELECT * FROM players ORDER BY id').all(),after);
    assert.deepEqual(s.islandWarFinish('u1',{id:ticket.id},afterWar+1),result);
    assert.equal(s.islandInventory('u1').troops.fork,42);
    assert.equal(s.islandState('u1',{},afterWar+1).limits.stock,80);
    assert.throws(()=>s.islandWarClaim('u1',{id:war.id},afterWar+1),/ต้องเข้าร่วม/);
  }finally{try{s?.db.close();}catch{}fs.rmSync(dir,{recursive:true,force:true});}
});
