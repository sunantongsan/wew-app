'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto'),{once}=require('node:events');
const {RaidStore,islandLayout,islandScore}=require('../vps/store.cjs');
const {replay,field,fieldBase}=require('../functions/game'),{bot}=require('../functions/bots');
const {serve}=require('../vps/server.cjs');
const DAY=86400000,t=Date.UTC(2026,11,28,9),land={x:71.5,y:9.5};
function fixture(s){
  for(let i=0;i<7;i++){const b=bot(406,t);s.put('u'+i,{...b,isBot:false,name:'Player '+i,visitKey:('0000000000000000000000000000000'+i).slice(-32),lockedUntil:0,onlineUntil:t-1000});}
  const a=s.allianceCreate('u0',{name:'Island A'},t).alliance,b=s.allianceCreate('u3',{name:'Island B'},t).alliance;
  for(const i of [1,2])s.allianceJoin('u'+i,{id:a.id},t);
  for(const i of [4,5])s.allianceJoin('u'+i,{id:b.id},t);
  return [a,b];
}
function match(s){assert.equal(s.islandWarQueue('u0',{size:3},t).status,'queued');return s.islandWarQueue('u3',{size:3},t);}
function stock(s,uid,qty){s.islandInventorySave(uid,{honey:100000,troops:{fork:qty}});return s.islandDonate(uid,{nonce:'donate01',k:'fork',qty},t);}
function settle(s,ticket,uid,events,time=t,ticks=3200){
  const verdict=replay(ticket.battle,events,ticks,ticks*50+1000);
  assert.deepEqual(replay(ticket.battle,events,ticks,ticks*50+1000),verdict);
  const done=time+ticks*50+1000;
  assert.deepEqual(s.islandWarFinish(uid,{id:ticket.id,events,ticks},done),{pending:true});
  assert.equal(s.nextJob().id,ticket.id);s.apply(ticket.id,verdict,done);
  return s.islandWarFinish(uid,{id:ticket.id},done+1);
}
test('all island levels have real collision-checked land, unique targets and HQ',()=>{
  for(let l=1;l<=15;l++){const x=islandLayout(l);assert.equal(x.field.map,13);assert.equal(x.buildings.filter(b=>b.k==='hq').length,1);assert.equal(new Set(x.buildings.map(b=>b.id)).size,x.buildings.length);}
});
test('opt-in SQLite migration leaves all old player, nest, membership and mission rows unchanged; repeat and restart',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'duck-island-migration-')),file=path.join(dir,'synthetic.sqlite');
  let s=new RaidStore(file);
  try{
    fixture(s);const tables=['players','alliances','alliance_members','alliance_nest','alliance_requests'];
    const before=Object.fromEntries(tables.map(k=>[k,s.sql('SELECT * FROM '+k+' ORDER BY rowid').all()]));
    assert.throws(()=>s.islandState('u0',{},t),/ยังไม่เปิด/);
    assert.equal(s.sql("SELECT count(*) n FROM sqlite_master WHERE name LIKE 'clan_island_%'").get().n,0);s.db.close();
    s=new RaidStore(file,{islands:true});const after=Object.fromEntries(tables.map(k=>[k,s.sql('SELECT * FROM '+k+' ORDER BY rowid').all()]));
    assert.deepEqual(after,before);assert.equal(s.islandState('u0',{},t).level,1);
    stock(s,'u0',80);s.db.close();s=new RaidStore(file,{islands:true});
    assert.equal(s.islandState('u1',{},t).limits.stock,80);
    assert.deepEqual(Object.fromEntries(tables.map(k=>[k,s.sql('SELECT * FROM '+k+' ORDER BY rowid').all()])),before);
  }finally{try{s.db.close()}catch{}fs.rmSync(dir,{recursive:true,force:true});}
});
test('unverified requests cannot create inventory; debit, duplicate, conflicting nonce, reserve, shared quotas and recall',()=>{
  const s=new RaidStore(':memory:',{islands:true});fixture(s);
  assert.throws(()=>s.islandDonate('u0',{nonce:'donate01',k:'fork',qty:80},t),/ไม่เพียงพอ/);
  assert.throws(()=>s.islandState('u6',{},t),/เข้าพันธมิตร/);
  const given=stock(s,'u0',80);assert.deepEqual(s.islandDonate('u0',{nonce:'donate01',k:'fork',qty:80},t),given);
  assert.throws(()=>s.islandDonate('u0',{nonce:'donate01',k:'fork',qty:1},t),/ซ้ำ/);
  const a=s.islandWithdraw('u1',{nonce:'borrow01',k:'fork',qty:20,purpose:'attack'},t);
  s.islandWithdraw('u2',{nonce:'borrow02',k:'fork',qty:20,purpose:'defense'},t);
  assert.throws(()=>s.islandWithdraw('u1',{nonce:'borrow03',k:'fork',qty:1,purpose:'defense'},t),/โควตา/);
  assert.throws(()=>s.islandWithdraw('u0',{nonce:'borrow04',k:'fork',qty:20,purpose:'attack'},t),/รักษาเกาะ/);
  assert.throws(()=>s.allianceLeave('u1',{},t),/เรียกกำลัง/);
  s.islandRecall('u1',{nonce:'recall01',id:a.id},t);s.islandRecall('u1',{nonce:'recall01',id:a.id},t);
  assert.equal(s.islandState('u0',{},t).limits.stock,60);assert.equal(s.islandState('u1',{},t).limits.remaining,0);
  assert.equal(s.islandState('u1',{},t+DAY).limits.remaining,1);
  s.islandHoney('u0',{nonce:'honey001',amount:10000},t);assert.throws(()=>s.islandUpgrade('u1',{nonce:'upgrade1'},t),/หัวหน้า/);
  assert.equal(s.islandUpgrade('u0',{nonce:'upgrade1'},t).level,2);
  s.db.close();
});
test('actual RTS replay scores 100 without mutating any normal player resources, quota, expiry and reward escrow',()=>{
  const s=new RaidStore(':memory:',{islands:true});fixture(s);stock(s,'u0',80);
  const war=match(s);assert.equal(war.status,'active');
  assert.throws(()=>s.allianceLeave('u1',{},t),/สงคราม/);
  assert.throws(()=>s.islandWarStart('u6',{nonce:'attack01',army:{fork:10}},t),/เข้าพันธมิตร/);
  const before=s.sql('SELECT * FROM players ORDER BY id').all();
  assert.throws(()=>s.islandWarStart('u1',{nonce:'unfunded01',army:{fork:40}},t),/ไม่เพียงพอ/);
  s.islandInventorySave('u1',{honey:0,troops:{fork:42}});
  const loan=s.islandWithdraw('u1',{nonce:'borrow01',k:'fork',qty:20,purpose:'attack'},t);
  const ticket=s.islandWarStart('u1',{nonce:'attack01',army:{fork:40}},t);
  assert.equal(ticket.battle.islandLoan,loan.id);assert.equal(ticket.battle.ally.length,20);assert.equal(s.islandInventory('u1').troops.fork,2);
  assert.equal(s.islandWarStart('u1',{nonce:'attack01',army:{fork:40}},t).id,ticket.id);
  assert.throws(()=>s.islandWarStart('u1',{nonce:'attack02',army:{fork:40}},t),/ยังไม่สิ้นสุด/);
  assert.throws(()=>s.islandWarFinish('u2',{id:ticket.id},t),/ไม่พบ/);
  const events=[{t:1,ally:1,...land},...Array.from({length:40},(_,i)=>({t:i+2,k:'fork',...land}))];
  const proof=replay(ticket.battle,events,3200,161000);assert.equal(proof.allyUsed,true);
  const result=settle(s,ticket,'u1',events);assert.equal(result.points,100);assert.deepEqual(result.breakdown,{hq:30,structures:40,towers:20,guards:10});
  assert.equal(result.participated,true);assert.equal(s.islandState('u0',{},t+200000).limits.stock,80-proof.allyLost.length);
  s.apply(ticket.id,{destroyedBuildings:[]},t+201000);assert.deepEqual(s.islandWarFinish('u1',{id:ticket.id},t+202000),result);
  const abandoned=s.islandWarStart('u1',{nonce:'attack02',army:{fork:1}},t+200000);
  s.expire(abandoned.remaining+t+200001);s.apply(abandoned.id,null,t+500000);
  assert.throws(()=>s.islandWarStart('u1',{nonce:'attack03',army:{fork:10}},t+700000),/โควตา/);
  assert.equal(s.islandWarFinish('u1',{id:abandoned.id},t+701000).points,0);assert.equal(s.islandInventory('u1').troops.fork,2);
  assert.deepEqual(s.sql('SELECT * FROM players ORDER BY id').all(),before);
  assert.throws(()=>s.islandWarClaim('u1',{id:war.id},t+DAY),/ยังไม่จบ/);
  assert.throws(()=>s.islandWarClaim('u2',{id:war.id},war.end),/เข้าร่วม/);
  const claim=s.islandWarClaim('u1',{id:war.id},war.end);assert.equal(claim.diamonds,300);assert.equal(claim.parts,1);assert.equal(claim.pendingDelivery,true);
  assert.deepEqual(s.islandWarClaim('u1',{id:war.id},war.end+1),claim);
  assert.deepEqual(s.sql('SELECT * FROM players ORDER BY id').all(),before);s.db.close();
});
test('ordinary modern raid can carry attack and defense loans without consuming existing nest stock',()=>{
  const s=new RaidStore(':memory:',{islands:true});fixture(s);
  for(const uid of ['u1','u4']){
    const p=s.player(uid),base=fieldBase(p.layout.concat([{id:10000,k:'alliance',x:0,y:0,lv:2}]),null,0);
    s.put(uid,{...p,...base,honeyVersion:1,kitVersion:1,res:{honey:100000,veggie:0,syrup:0}});
  }
  stock(s,'u0',80);stock(s,'u3',80);
  const nest1={troops:[{id:'old-attacker-nest',k:'fork',rank:0}],next:0},nest2={troops:[{id:'old-defender-nest',k:'fork',rank:0}],next:0};
  s.nestSave('u1',nest1);s.nestSave('u4',nest2);
  s.islandWithdraw('u1',{nonce:'borrow01',purpose:'attack',k:'fork',qty:20},t);
  s.islandWithdraw('u4',{nonce:'borrow01',purpose:'defense',k:'fork',qty:20},t);
  const ticket=s.startAttack('u1',{nonce:'raid01',target:'u4',army:{fork:10},fieldVersion:1,honeyVersion:1,allianceVersion:1,guardVersion:1,landVersion:2,kitVersion:1,islandVersion:1},t);
  assert.equal(ticket.battle.ally.length,20);assert.equal(ticket.battle.nestGuards.length,20);
  assert.equal(ticket.battle.islandSupport,1);
  const sim=replay(ticket.battle,[],200,11000);
  s.finishAttack('u1',{id:ticket.id,events:[],ticks:200},t+11000);s.apply(ticket.id,sim,t+11000);
  assert.equal(s.islandState('u1',{},t+12000).limits.stock,80);
  assert.equal(s.islandState('u4',{},t+12000).limits.stock,80);
  assert.deepEqual(s.nestOf('u1').troops,nest1.troops);assert.deepEqual(s.nestOf('u4').troops,nest2.troops);
  s.db.close();
});
test('authenticated HTTP route is off by default; enabled endpoint rejects missing token and outsider',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'duck-island-http-'));const token='ab'.repeat(32),uid=createHash('sha256').update('duck-war-v1:'+token).digest('hex');
  for(const islands of [false,true]){
    const app=serve({file:path.join(dir,islands?'yes.sqlite':'no.sqlite'),origins:[],port:0,islands});await once(app.server,'listening');
    try{
      const url='http://127.0.0.1:'+app.server.address().port+'/duck-war/v1/islandState';
      assert.equal((await fetch(url,{method:'POST',body:'{}'})).status,islands?401:404);
      assert.equal((await fetch(url,{method:'POST',body:'{}',headers:{Authorization:'Bearer '+token}})).status,islands?403:404);
      if(islands){app.store.put(uid,{...bot(406,t),isBot:false,name:'Test',lockedUntil:0,onlineUntil:t-1000});app.store.allianceCreate(uid,{name:'Test Clan'},t);
        const res=await fetch(url,{method:'POST',body:'{}',headers:{Authorization:'Bearer '+token}});assert.equal(res.status,200);assert.equal((await res.json()).level,1);}
    }finally{await app.close();}
  }
  fs.rmSync(dir,{recursive:true,force:true});
});

test('trusted account binding and wallet receipt survive response loss without double credit',async()=>{
  const {bind,deliverOne}=require('../vps/island-wallet.cjs'),s=new RaidStore(':memory:',{islands:true});fixture(s);
  const owner='11111111-2222-4333-8444-555555555555',war='a1111111-2222-4333-8444-555555555555',receipt='b1111111-2222-4333-8444-555555555555';
  const reward={receipt,diamonds:300,parts:1,blueprint:null,pendingDelivery:true};
  s.sql('INSERT INTO clan_island_reward_escrow VALUES(?,?,?,?)').run(war,'u1',JSON.stringify(reward),t);
  const c=s.islandAccountChallenge('u1',t);assert.equal(c.challenge.length,64);
  const other=s.islandAccountChallenge('u2',t);
  assert.equal(s.islandNextDelivery(),null);
  const proofs=new Map(),ledger=new Map();let credited=0,lose=true;
  const wallet={lookupProof:async k=>proofs.has(k)?{owner:proofs.get(k)}:null,
    deliver:async p=>{
      if(ledger.has(p.p_receipt))assert.deepEqual(ledger.get(p.p_receipt),p);
      else{ledger.set(p.p_receipt,p);credited+=p.p_diamonds;}
      if(lose){lose=false;throw Error('network response lost after ledger commit');}
      return {receipt:p.p_receipt,owner:p.p_owner,diamondDelivered:true,itemPending:true};
    }};
  await assert.rejects(bind(s,wallet,'u1',c.challenge,()=>t),/ไม่ได้ยืนยัน/);
  proofs.set(c.challenge,owner);
  await assert.rejects(bind(s,wallet,'u2',c.challenge,()=>t),/ไม่ตรง/);
  assert.deepEqual(await bind(s,wallet,'u1',c.challenge,()=>t),{linked:true});
  proofs.set(other.challenge,owner);
  await assert.rejects(bind(s,wallet,'u2',other.challenge,()=>t),/ผู้เล่นอื่น/);
  assert.equal(s.islandNextDelivery().owner,owner);
  await assert.rejects(deliverOne(s,wallet),/network response lost/);
  assert.equal(credited,300);assert.equal(s.islandNextDelivery().reward.receipt,receipt);
  assert.equal(await deliverOne(s,wallet),true);assert.equal(credited,300);
  assert.equal(await deliverOne(s,wallet),false);
  const delivered=JSON.parse(s.sql('SELECT reward FROM clan_island_reward_escrow WHERE war=? AND player=?').get(war,'u1').reward);
  assert.equal(delivered.diamondDelivered,true);assert.equal(delivered.itemPending,true);assert.equal(delivered.pendingDelivery,true);
  s.db.close();
});

test('trusted inventory transfer receipt is atomic, bound to account, persistent and cannot recreate spent units',async()=>{
  const {transferOne}=require('../vps/island-inventory.cjs');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'duck-island-transfer-')),file=path.join(dir,'synthetic.sqlite');
  let s=new RaidStore(file,{islands:true});
  try {
    fixture(s);
    const owner='11111111-2222-4333-8444-555555555555',other='22222222-2222-4333-8444-555555555555';
    for(const [uid,a] of [['u0',owner],['u3',other]]){
      const c=s.islandAccountChallenge(uid,t);s.islandAccountBindVerified(uid,c.challenge,a,t);
    }
    const record={receipt:'training:batch-001',owner,status:'debited',kind:'training-transfer',k:'fork',qty:80};
    const source={readDebitedTransfer:async key=>key===record.receipt?record:null};
    const before=s.sql('SELECT * FROM players ORDER BY id').all();
    await assert.rejects(transferOne(s,source,'u0','fake:batch-000',()=>t),/not verified/);
    await assert.rejects(transferOne(s,source,'u3',record.receipt,()=>t),/บัญชีคลัง/);
    const first=await transferOne(s,source,'u0',record.receipt,()=>t);assert.equal(first.qty,80);
    assert.equal(s.islandInventory('u0').troops.fork,80);
    s.islandDonate('u0',{nonce:'credit-donate1',k:'fork',qty:30},t);
    s.db.close();s=new RaidStore(file,{islands:true});
    assert.deepEqual(await transferOne(s,source,'u0',record.receipt,()=>t+1),first);
    assert.equal(s.islandInventory('u0').troops.fork,50);
    record.qty=81;await assert.rejects(transferOne(s,source,'u0',record.receipt,()=>t),/ซ้ำ/);record.qty=80;
    assert.throws(()=>s.islandCreditVerified('u0',{...record,receipt:'training:batch-over',qty:360},t),/เต็ม/);
    assert.throws(()=>s.islandCreditVerified('u0',{...record,receipt:'training:batch-custom',k:'maker'},t),/ไม่รองรับ/);
    const honey={receipt:'honey:batch-001',owner,status:'debited',kind:'honey-transfer',honey:50000};
    assert.equal(s.islandCreditVerified('u0',honey,t).honey,50000);
    s.islandHoney('u0',{nonce:'credit-honey1',amount:10000},t);
    s.islandCreditVerified('u0',honey,t);assert.equal(s.islandInventory('u0').honey,40000);
    assert.deepEqual(s.sql('SELECT * FROM players ORDER BY id').all(),before);
    assert.equal(s.sql('SELECT count(*) n FROM clan_island_inventory_receipts').get().n,2);
  } finally {try{s.db.close()}catch{}fs.rmSync(dir,{recursive:true,force:true});}
});

test('staging HTTP wallet worker actually delivers escrow, no public inventory credits',async()=>{
  const token='cd'.repeat(32),uid=createHash('sha256').update('duck-war-v1:'+token).digest('hex');
  const owner='11111111-2222-4333-8444-555555555555',war='a1111111-2222-4333-8444-555555555555',receipt='b1111111-2222-4333-8444-555555555555';
  const calls=[];let verified;
  const wallet={lookupProof:async c=>c===verified?{owner}:null,deliver:async p=>{
    calls.push(p);return {receipt:p.p_receipt,owner:p.p_owner,diamondDelivered:true,itemPending:false};
  }};
  const app=serve({file:':memory:',origins:[],port:0,islands:true,wallet});await once(app.server,'listening');
  try {
    const now=Date.now();app.store.put(uid,{...bot(406,now),isBot:false,name:'Test',lockedUntil:0,onlineUntil:now-1000});app.store.allianceCreate(uid,{name:'Test Clan'},now);
    app.store.sql('INSERT INTO clan_island_reward_escrow VALUES(?,?,?,?)').run(war,uid,JSON.stringify({receipt,diamonds:150,parts:0,blueprint:null,pendingDelivery:true}),now);
    const post=(name,p={})=>fetch('http://127.0.0.1:'+app.server.address().port+'/duck-war/v1/'+name,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(p)});
    assert.equal((await post('islandCreditVerified',{receipt,owner,qty:1000})).status,404);
    const c=await (await post('islandLinkChallenge')).json();verified=c.challenge;
    assert.deepEqual(await (await post('islandLinkComplete',{challenge:c.challenge,owner:'attacker'})).json(),{linked:true});
    for(let i=0;i<20&&app.store.islandNextDelivery();i++)await new Promise(r=>setTimeout(r,100));
    assert.equal(app.store.islandNextDelivery(),null);
    assert.equal(calls.length,1);assert.equal(calls[0].p_owner,owner);assert.equal(calls[0].p_diamonds,150);
    assert.equal(app.store.islandInventory(uid).honey,0);
  }finally{await app.close();}
});

test('cancel command wins or reads committed receipt, and a late mutation cannot duplicate debit',()=>{
  const s=new RaidStore(':memory:',{islands:true});fixture(s);
  try {
    s.islandInventorySave('u0',{honey:0,troops:{fork:80}});
    const a={nonce:'cancelled-001',k:'fork',qty:20};
    assert.deepEqual(s.islandCancelOp('u0',{name:'islandDonate',nonce:a.nonce},t),{cancelled:true});
    assert.throws(()=>s.islandDonate('u0',a,t),/ซ้ำ/);assert.equal(s.islandInventory('u0').troops.fork,80);
    const b={nonce:'committed-001',k:'fork',qty:20},done=s.islandDonate('u0',b,t);
    assert.deepEqual(s.islandCancelOp('u0',{name:'islandDonate',nonce:b.nonce},t),{committed:true,result:done});
    assert.deepEqual(s.islandDonate('u0',b,t),done);assert.equal(s.islandInventory('u0').troops.fork,60);
    assert.throws(()=>s.islandCancelOp('u0',{name:'islandWarStart',nonce:'war-start-001'},t),/ยกเลิก/);
    assert.throws(()=>s.islandCancelOp('u0',{name:'toString',nonce:'bad-proto-001'},t),/ยกเลิก/);
  } finally{s.db.close();}
});

test('synthetic backup/restore rehearsal supports pre-migration rollback and preserves post-migration receipts',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'duck-island-restore-'));
  const original=path.join(dir,'old.sqlite'),backup=path.join(dir,'before.sqlite'),stage=path.join(dir,'stage.sqlite'),after=path.join(dir,'after.sqlite'),rollback=path.join(dir,'rollback.sqlite');
  const tables=['players','alliances','alliance_members','alliance_nest','alliance_requests'];
  const read=s=>Object.fromEntries(tables.map(k=>[k,s.sql('SELECT * FROM '+k+' ORDER BY rowid').all()]));
  let s=new RaidStore(original);
  try{
    fixture(s);const before=read(s);
    s.sql('VACUUM INTO ?').run(backup);s.db.close();
    fs.copyFileSync(backup,stage);s=new RaidStore(stage,{islands:true});assert.deepEqual(read(s),before);
    const don=stock(s,'u0',80);const loan=s.islandWithdraw('u1',{nonce:'restore-loan-01',k:'fork',qty:20,purpose:'attack'},t);
    s.sql('VACUUM INTO ?').run(after);s.db.close();
    s=new RaidStore(after,{islands:true});assert.deepEqual(read(s),before);
    assert.equal(s.islandState('u1',{},t).loans[0].id,loan.id);
    assert.deepEqual(s.islandDonate('u0',{nonce:'donate01',k:'fork',qty:80},t),don);
    assert.equal(s.islandState('u1',{},t).limits.stock,60);s.db.close();
    fs.copyFileSync(backup,rollback);s=new RaidStore(rollback);assert.deepEqual(read(s),before);
    assert.equal(s.sql("SELECT count(*) n FROM sqlite_master WHERE name LIKE 'clan_island_%'").get().n,0);
  }finally{try{s.db.close()}catch{}fs.rmSync(dir,{recursive:true,force:true});}
});

test('synthetic feature-off rollback preserves post-cutover normal writes and verified inventory receipts on re-enable',async()=>{
  const {transferOne}=require('../vps/island-inventory.cjs');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'duck-island-off-rollback-'));
  const file=path.join(dir,'synthetic.sqlite'),snapshot=path.join(dir,'post-cutover.sqlite');
  const owner='11111111-2222-4333-8444-555555555555';
  const record={receipt:'training:rollback-001',owner,status:'debited',kind:'training-transfer',k:'fork',qty:80};
  const source={readDebitedTransfer:async key=>key===record.receipt?{...record}:null};
  const war='a1111111-2222-4333-8444-555555555555',receipt='b1111111-2222-4333-8444-555555555555';
  const reward={receipt,diamonds:150,parts:1,blueprint:null,pendingDelivery:true};
  let s=new RaidStore(file,{islands:true});
  try {
    fixture(s);
    const c=s.islandAccountChallenge('u0',t);s.islandAccountBindVerified('u0',c.challenge,owner,t);
    const credit=await transferOne(s,source,'u0',record.receipt,()=>t);
    const donation=s.islandDonate('u0',{nonce:'rollback-donate-01',k:'fork',qty:20},t);
    s.sql('INSERT INTO clan_island_reward_escrow VALUES(?,?,?,?)').run(war,'u0',JSON.stringify(reward),t);
    const old=s.player('u0');s.put('u0',{...old,name:'After cutover'});
    s.sql('VACUUM INTO ?').run(snapshot);s.db.close();
    // Disable islands without restoring an older DB or discarding new writes.
    // This is the SAME staged server binary, not an older production binary.
    s=new RaidStore(file);
    assert.throws(()=>s.islandState('u0',{},t+1),/ยังไม่เปิด/);
    assert.equal(s.player('u0').name,'After cutover');
    s.put('u0',{...s.player('u0'),name:'Normal write while off'});
    const normal=s.sql('SELECT * FROM players ORDER BY id').all();
    s.db.close();s=new RaidStore(file,{islands:true});
    assert.deepEqual(s.sql('SELECT * FROM players ORDER BY id').all(),normal);
    assert.equal(s.player('u0').name,'Normal write while off');
    assert.deepEqual(await transferOne(s,source,'u0',record.receipt,()=>t+2),credit);
    assert.deepEqual(s.islandDonate('u0',{nonce:'rollback-donate-01',k:'fork',qty:20},t+2),donation);
    assert.equal(s.islandInventory('u0').troops.fork,60);
    assert.equal(s.sql('SELECT count(*) n FROM clan_island_inventory_receipts').get().n,1);
    assert.deepEqual(JSON.parse(s.sql('SELECT reward FROM clan_island_reward_escrow WHERE war=? AND player=?').get(war,'u0').reward),reward);
    assert.equal(s.islandNextDelivery().reward.receipt,receipt);
    // Read-only comparison of the backup in its own independent copy.
    const backup=new RaidStore(snapshot,{islands:true});
    try{assert.equal(backup.player('u0').name,'After cutover');assert.equal(backup.islandInventory('u0').troops.fork,60);}finally{backup.db.close();}
  } finally {try{s.db.close()}catch{}fs.rmSync(dir,{recursive:true,force:true});}
});

test('new attack and defense support cap at 80; historical excess returns intact; bound tickets stay unchanged',()=>{
 const s=new RaidStore(':memory:',{islands:true});const [clan]=fixture(s);
 try{
  const a=s.islandRow(clan.id);a.level=15;a.stock=Array.from({length:500},(_,i)=>({id:'cap-unit-'+i,k:'fork',rank:0}));s.islandSave(a);
  const before=s.sql('SELECT * FROM players ORDER BY id').all(),nest=s.nestOf('u1');
  assert.equal(s.islandState('u1',{},t).limits.housing,80);
  for(const purpose of ['attack','defense'])assert.throws(()=>s.islandWithdraw('u1',{nonce:'reject-'+purpose,k:'fork',qty:81,purpose},t),/โควตา/);
  const loans=['attack','defense'].map(purpose=>s.islandWithdraw('u1',{nonce:'cap-'+purpose,k:'fork',qty:80,purpose},t));
  assert.equal(s.islandState('u1',{},t).limits.stock,340);
  for(const [index,loan] of loans.entries()){
   const row=s.sql('SELECT troops FROM clan_island_loans WHERE id=?').get(loan.id);
   const a=s.islandRow(clan.id),extra=a.stock.splice(0,40),legacy=JSON.parse(row.troops).concat(extra);
   s.islandSave(a);s.sql('UPDATE clan_island_loans SET troops=? WHERE id=?').run(JSON.stringify(legacy),loan.id);
   const bound=s.atomic(()=>s.islandBindLoan(clan.id,'u1',loan.purpose,'cap-battle-'+index));
   assert.equal(bound.troops.length,80);assert.deepEqual(bound.troops,legacy.slice(0,80));
   const now=s.islandRow(clan.id).stock;assert(extra.every(u=>now.some(x=>x.id===u.id)));
   assert.equal(new Set(now.map(u=>u.id)).size,now.length);
   assert.equal(s.atomic(()=>s.islandBindLoan(clan.id,'u1',loan.purpose,'other-battle')),null);
   assert.deepEqual(JSON.parse(s.sql('SELECT troops FROM clan_island_loans WHERE id=?').get(loan.id).troops),bound.troops);
  }
  assert.equal(s.islandState('u1',{},t).limits.stock,340);
  assert.deepEqual(s.sql('SELECT * FROM players ORDER BY id').all(),before);
  assert.deepEqual(s.nestOf('u1'),nest);
 }finally{s.db.close();}
});


test('concurrent upstream debit retries and conflicting account receipts cannot mint inventory',async()=>{
  const {transferOne}=require('../vps/island-inventory.cjs');
  const s=new RaidStore(':memory:',{islands:true});
  try {
    fixture(s);
    const owner='11111111-2222-4333-8444-555555555555',other='22222222-2222-4333-8444-555555555555';
    for(const [uid,a] of [['u0',owner],['u3',other]]){
      const c=s.islandAccountChallenge(uid,t);s.islandAccountBindVerified(uid,c.challenge,a,t);
    }
    const before=s.sql('SELECT * FROM players ORDER BY id').all();
    const debit={receipt:'training:concurrent-001',owner,status:'debited',kind:'training-transfer',k:'fork',qty:80};
    let release;
    const barrier=new Promise(resolve=>{release=resolve});
    const source={readDebitedTransfer:async()=>{await barrier;return {...debit}}};
    const pending=Array.from({length:16},()=>transferOne(s,source,'u0',debit.receipt,()=>t));
    const outsider=assert.rejects(transferOne(s,source,'u3',debit.receipt,()=>t),/บัญชีคลัง/);
    assert.equal(s.islandInventory('u0').troops.fork||0,0);
    release();
    const results=await Promise.all(pending);await outsider;
    for(const r of results)assert.deepEqual(r,results[0]);
    assert.equal(s.islandInventory('u0').troops.fork,80);
    assert.equal(s.islandInventory('u3').troops.fork||0,0);
    const conflicting={readDebitedTransfer:async()=>({...debit,owner:other})};
    await assert.rejects(transferOne(s,conflicting,'u3',debit.receipt,()=>t),/ซ้ำ/);
    const mismatched={readDebitedTransfer:async()=>({...debit,receipt:'training:unrelated-001'})};
    await assert.rejects(transferOne(s,mismatched,'u0',debit.receipt,()=>t),/not verified/);
    s.islandDonate('u0',{nonce:'concurrent-donate',k:'fork',qty:20},t);
    assert.deepEqual(await transferOne(s,source,'u0',debit.receipt,()=>t+1),results[0]);
    assert.equal(s.islandInventory('u0').troops.fork,60);
    assert.equal(s.islandInventory('u3').troops.fork||0,0);
    assert.equal(s.sql('SELECT count(*) n FROM clan_island_inventory_receipts').get().n,1);
    assert.deepEqual(s.sql('SELECT * FROM players ORDER BY id').all(),before);
  } finally {s.db.close();}
});


test('durably debited inventory rejected at capacity remains recoverable after restart, without double credit',async()=>{
  const {transferOne}=require('../vps/island-inventory.cjs');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'duck-island-capacity-retry-')),file=path.join(dir,'synthetic.sqlite');
  const owner='11111111-2222-4333-8444-555555555555';
  const full={receipt:'training:capacity-full',owner,status:'debited',kind:'training-transfer',k:'fork',qty:360};
  const pending={...full,receipt:'training:capacity-pending',qty:20};
  const honey={receipt:'honey:capacity-pending',owner,status:'debited',kind:'honey-transfer',honey:50000};
  const records=new Map([full,pending,honey].map(v=>[v.receipt,v]));
  const source={readDebitedTransfer:async key=>records.get(key)||null};
  let s=new RaidStore(file,{islands:true});
  try{
    fixture(s);
    const c=s.islandAccountChallenge('u0',t);s.islandAccountBindVerified('u0',c.challenge,owner,t);
    const before=s.sql('SELECT * FROM players ORDER BY id').all();
    await transferOne(s,source,'u0',full.receipt,()=>t);
    await assert.rejects(transferOne(s,source,'u0',pending.receipt,()=>t),/เต็ม/);
    assert.equal(s.islandInventory('u0').troops.fork,360);
    assert.equal(s.sql('SELECT count(*) n FROM clan_island_inventory_receipts').get().n,1);
    s.islandDonate('u0',{nonce:'capacity-donate-01',k:'fork',qty:20},t);
    s.db.close();s=new RaidStore(file,{islands:true});
    const retries=await Promise.all(Array.from({length:16},()=>transferOne(s,source,'u0',pending.receipt,()=>t+1)));
    for(const result of retries)assert.deepEqual(result,retries[0]);
    assert.equal(s.islandInventory('u0').troops.fork,360);
    const credits=await Promise.all(Array.from({length:16},()=>transferOne(s,source,'u0',honey.receipt,()=>t+1)));
    for(const result of credits)assert.deepEqual(result,credits[0]);
    assert.equal(s.islandInventory('u0').honey,50000);
    s.islandHoney('u0',{nonce:'capacity-honey-01',amount:10000},t+1);
    s.db.close();s=new RaidStore(file,{islands:true});
    assert.deepEqual(await transferOne(s,source,'u0',honey.receipt,()=>t+2),credits[0]);
    assert.deepEqual(await transferOne(s,source,'u0',pending.receipt,()=>t+2),retries[0]);
    assert.deepEqual(s.islandInventory('u0'),{honey:40000,troops:{fork:360}});
    const changed={readDebitedTransfer:async()=>({...pending,kind:'honey-transfer',honey:20000})};
    await assert.rejects(transferOne(s,changed,'u0',pending.receipt,()=>t+2),/ซ้ำ/);
    assert.equal(s.sql('SELECT count(*) n FROM clan_island_inventory_receipts').get().n,3);
    assert.deepEqual(s.sql('SELECT * FROM players ORDER BY id').all(),before);
  }finally{try{s.db.close()}catch{}fs.rmSync(dir,{recursive:true,force:true});}
});
