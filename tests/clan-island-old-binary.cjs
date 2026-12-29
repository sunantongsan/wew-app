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
