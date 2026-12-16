const assert=require('node:assert/strict');
const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {randomBytes,createHash}=require('node:crypto');
const {once}=require('node:events');
require('../scripts/prepare-raid-engine.cjs');
const {serve}=require('../vps/server.cjs');
const {RaidStore}=require('../vps/store.cjs');
const {bot,BOT_COUNT}=require('../functions/bots');
async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'duck-war-test-')), file=path.join(dir,'game.sqlite');
  const tokens=Array.from({length:100},()=>randomBytes(32).toString('hex'));
  const uid=i=>createHash('sha256').update('duck-war-v1:'+tokens[i]).digest('hex');
  const sample=bot(0,Date.now()), payload={layout:sample.layout,name:'เป็ดทดสอบ',res:sample.res};
  let app=serve({file,origins:['https://appassets.androidplatform.net'],port:0});
  await once(app.server,'listening');
  const base='http://127.0.0.1:'+app.server.address().port+'/duck-war/v1/';
  const call=async(i,op,body)=>{
    const response=await fetch(base+op,{method:'POST',headers:{Authorization:'Bearer '+tokens[i]},body:JSON.stringify(op==='startAttack'?{guardVersion:1,allianceVersion:1,...body}:body)});
    return {status:response.status,data:await response.json()};
  };
  try{
    assert.equal((await fetch(base+'health')).status,200);
    assert.equal((await fetch(base+'findOpponent',{method:'POST'})).status,401);
    assert.equal((await fetch(base+'health',{headers:{origin:'https://example.invalid'}})).status,403);
    assert.equal(app.store.seed(),0);
    const uploads=await Promise.all(tokens.map((_,i)=>call(i,'uploadBase',payload)));
    assert.ok(uploads.every(x=>x.status===200));
    const finds=await Promise.all(tokens.map((_,i)=>call(i,'findOpponent',{})));
    assert.ok(finds.every(x=>x.status===200&&x.data.id.startsWith('bot-')));
    const advanced=bot(304,Date.now());
    await call(1,'uploadBase',{...payload,layout:advanced.layout});
    // The first request above already drew one of the offline bot bases (400 originals + 15 per level).
    const seen=new Set([finds[1].data.id]), levels=new Set([finds[1].data.hq]);
    for(let n=1;n<BOT_COUNT;n++){
      const picked=app.store.findOpponent(uid(1),{},Date.now());
      assert.ok(!seen.has(picked.id));
      seen.add(picked.id);levels.add(picked.hq);
    }
    assert.equal(levels.size,15);
    app.store.sql('UPDATE players SET online=? WHERE id=?').run(Date.now()-1000,uid(99)); // just went offline
    const fresh=(await call(1,'findOpponent',{})).data;
    assert.equal(fresh.id,uid(99)); // a newly eligible player joins the same pool
    assert.ok(seen.has((await call(1,'findOpponent',{})).data.id)); // next shuffle
    const training=(await call(0,'findOpponent',{botsOnly:true})).data;
    assert.equal(training.isBot,true);assert.ok(training.layout.length);
    app.store.sql('UPDATE players SET shield=? WHERE bot=1').run(Date.now()+600000);
    const found=(await call(0,'findOpponent',{})).data, target=found.id;
    assert.ok(found.layout.length);
    assert.equal(target,uid(99));assert.equal(found.isBot,false);
    app.store.sql('UPDATE players SET online=? WHERE id=?').run(Date.now()-1000,uid(98)); // just went offline
    assert.equal((await call(0,'findOpponent',{skip:[target]})).data.id,uid(98));
    app.store.sql('UPDATE players SET shield=0 WHERE bot=1').run();
    const starts=await Promise.all([0,1].map(i=>call(i,'startAttack',{target,nonce:'first',army:{fork:4}})));
    assert.deepEqual(starts.map(x=>x.status).sort(),[200,409]);
    const winner=starts.findIndex(x=>x.status===200), fight=starts[winner].data;
    assert.equal(fight.battle.baseGuard,1);
    assert.equal((await call(winner,'startAttack',{target,nonce:'first',army:{fork:4}})).data.id,fight.id);
    assert.notEqual((await call(2,'findOpponent',{})).data.id,target);
    assert.equal((await call(2,'finishAttack',{id:fight.id})).status,404);
    // Model a fight that finished 15 seconds after the initial snapshot.
    const original=fight.battle.startedAt;fight.battle.startedAt-=16000;
    app.store.sql('UPDATE attacks SET battle=? WHERE id=?').run(JSON.stringify(fight.battle),fight.id);
    const pump=fight.battle.buildings.find(b=>b.k==='honeypump');
    const events=Array.from({length:4},()=>({t:0,k:'fork',x:pump.x-1.2,y:pump.y+.5}));
    const end={id:fight.id,events,ticks:300,projected:{stars:3,taken:{honey:9999999}}};
    const submitted=await call(winner,'finishAttack',end);
    assert.equal(submitted.status,200);assert.ok(submitted.data.pending);
    let result;
    for(let i=0;i<200;i++){
      result=(await call(winner,'finishAttack',end)).data;
      if(!result.pending)break;
      await new Promise(r=>setTimeout(r,20));
    }
    assert.deepEqual((await call(winner,'finishAttack',{id:fight.id})).data,result);
    assert.ok(result.got.honey>0);assert.ok(result.got.honey<=Math.floor(sample.res.honey/5));
    assert.ok(result.stars<3);assert.equal(result.coins,result.stars);
    assert.deepEqual((await call(winner,'finishAttack',end)).data,result);
    assert.ok((await call(99,'uploadBase',payload)).data.needReports);
    const reports=(await call(99,'claimDefenseReports',{})).data.reports;
    assert.equal(reports.length,1);assert.deepEqual(reports[0].lost,result.got);
    assert.deepEqual((await call(99,'claimDefenseReports',{after:1})).data.reports,[]);
    // Durable queue survives a service restart, even beyond the original lock deadline.
    const s=app.store, att=s.startAttack(uid(3),{target:'bot-002',nonce:'persist',army:{fork:1}},original);
    assert.ok(s.finishAttack(uid(3),{id:att.id,events:[],ticks:1},original+1000).pending);
    await app.close();app=null;
    const reopened=new RaidStore(file);
    try{assert.equal(reopened.nextJob().id,att.id);assert.equal(reopened.seed(),0);}
    finally{reopened.db.close();}
    app=serve({file,origins:[],port:0});await once(app.server,'listening');
    for(let i=0;i<200 && !app.store.sql('SELECT result FROM attacks WHERE id=?').get(att.id).result;i++)await new Promise(r=>setTimeout(r,15));
    assert.equal(app.store.finishAttack(uid(3),{id:att.id},original+300000).coins,0);
    console.log('100 distinct clients matched; conflicting starts, authoritative replay, duplicate settlement, reports and restart passed');
  }finally{if(app)await app.close();fs.rmSync(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});

// A fitness-aware raid and a legacy raid can scout the same gym tile.
{
  const db=new RaidStore(':memory:'), t=Date.now();
  const base={layout:[{id:1,k:'hq',x:10,y:10,lv:3},{id:2,k:'camp',x:1,y:1,lv:1},
    {id:3,k:'barracks',x:5,y:1,lv:1}],gyms:[{id:4,k:'fitness',x:8,y:2,lv:2}],res:{honey:0,veggie:0,syrup:0}};
  for(const id of ['a','b']) db.uploadBase(id,base,t);
  const get=(version)=>db.findOpponent('a',{fitnessVersion:version},t+96000).layout.at(-1);
  assert.equal(get(2).k,'fitness'); assert.equal(get(1).k,'fitness'); assert.equal(get(0).k,'lab');
  const request={guardVersion:1,allianceVersion:1,target:'b',nonce:'gym',army:{fork:2},fitnessVersion:1,fitness:{fork:3}};
  assert.throws(()=>db.startAttack('a',request,t+96000));
  request.fitness.fork=2;
  const {battle}=db.startAttack('a',request,t+96000);
  assert.deepEqual(battle.fitness,{fork:2});
  const replay=require('../functions/game').replay;
  const target={id:1,k:'hq',x:10,y:10,lv:1};
  const fixture={...battle,buildings:[target],army:{fork:1},loot:{honey:1000,veggie:0,syrup:0}};
  const events=[{t:0,k:'fork',x:8.9,y:11}];
  const baseline=replay({...fixture,fitness:{}},events,400,20000);
  const trained=replay(fixture,events,400,20000);
  assert.ok(trained.taken.honey>baseline.taken.honey);
  const stronger=replay({...fixture,fitnessVersion:2},events,400,20000);
  assert.ok(stronger.taken.honey>trained.taken.honey);
  assert.deepEqual(replay({...fixture,fitnessVersion:undefined},events,400,20000),trained);
  assert.equal(battle.fitnessVersion,1);
  const second=db.startAttack('b',{...request,target:'a',fitnessVersion:2},t+400000);
  assert.equal(second.battle.fitnessVersion,2);
  db.db.close();
}

// The issued ticket selects the scoring rules and the server replays squad orders at their original tick.
{
  const {replay,settlement}=require('../functions/game');
  const base={commandVersion:1,fitnessVersion:2,army:{fork:2},fitness:{fork:5},heroes:{},cats:[],
    buildings:Array.from({length:5},(_,i)=>({id:i+1,k:i===0?'hq':'veggiejar',lv:1,x:10+4*i,y:10})),
    loot:{honey:1500,veggie:1500,syrup:0},startedAt:1,seed:123};
  const drops=[{t:0,k:'fork',x:8.9,y:10},{t:0,k:'fork',x:8.9,y:11}];
  const focus={t:1,order:5,squad:'3'}, release={t:20,order:0};
  const sim=(events,ticks)=>replay(base,events,ticks,ticks*50);
  const group=sim([...drops,focus],240), single=sim([...drops,{...focus,squad:'1'}],240);
  assert.equal(group.taken.honey,0); assert.ok(group.taken.veggie>0);
  assert.ok(single.taken.honey>0);
  assert.ok(sim([...drops,focus,release],240).taken.honey>single.taken.honey);
  const seen=new Set();
  for(let ticks=0;ticks<=1400;ticks+=40){
    const result=sim(drops,ticks);
    const award=settlement(result,base,{res:base.loot,shieldUntil:0},0);
    assert.equal(award.stars,result.pct*5);
    assert.equal(award.coins,award.stars);
    seen.add(award.stars);
  }
  assert.deepEqual([...seen],[0,1,2,3,4,5]);
  assert.equal(replay({...base,commandVersion:0},drops,1400,70000).stars,3);
  assert.throws(()=>replay({...base,commandVersion:0},[...drops,focus],60,3000));
  assert.throws(()=>sim([...drops,{...focus,order:999}],60));
}

// A verified five-star raid pays a total of fifteen coins and medals. Reward retries never debit the defender.
{
  const db=new RaidStore(':memory:'), now=Date.now();
  try {
    const sample=bot(0,now), base={layout:sample.layout,res:sample.res};
    db.uploadBase('raider',base,now); db.uploadBase('target',base,now);
    const t=now+96000;
    const {id,battle}=db.startAttack('raider',{guardVersion:1,allianceVersion:1,target:'target',nonce:'video',army:{fork:1},commandVersion:1,rewardChoice:1},t);
    db.finishAttack('raider',{id,ticks:1,events:[]},t+1000);
    db.apply(id,{stars:5,pct:1,taken:battle.loot},t+1000);
    const award=db.finishAttack('raider',{id},t+2000), defender=db.player('target');
    assert.equal(award.coins,5); assert.equal(award.medalsEarned,5);
    assert.deepEqual(db.claimRaidBonus('raider',{id}),{pending:true});
    const receipt={custom_data:award.videoTicket,transaction_id:'test-receipt',timestamp:t+1000};
    assert.equal(db.recordRaidVideo(receipt,t+2000),true);
    assert.throws(()=>db.claimRaidBonus('target',{id}));
    const bonus=db.claimRaidBonus('raider',{id});
    assert.equal(bonus.medals,15); assert.equal(award.coins+2*bonus.coins,15); assert.deepEqual(bonus.got,award.got);
    assert.deepEqual(db.claimRaidBonus('raider',{id}),bonus); assert.deepEqual(db.player('target'),defender);
    assert.equal(db.getLeaderboard('raider').medals,15+2*sample.hq);
    console.log('Verified raid bonus: normal, pending, triple, retry, ownership, defender and leaderboard passed');
  } finally {db.db.close();}
}

// Legacy bases are ranked as soon as the service reopens their existing database.
{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'duck-visits-')), file=path.join(dir,'old.sqlite');
  let db=new RaidStore(file);
  try {
    const old=bot(0,0);
    old.isBot=false; old.name='ฐานเดิม'; old.medals=9;
    db.put('legacy',old);
    db.db.close(); db=new RaidStore(file);
    const t=10000, base={name:'ผู้มาเยือน',layout:[{id:1,k:'hq',x:11,y:11,lv:1}],res:{honey:0,veggie:0,syrup:0}};
    db.uploadBase('visitor',base,t);
    assert.equal(db.getLeaderboard('visitor').medals,2);
    base.layout[0].lv=2;
    db.uploadBase('visitor',base,t); db.uploadBase('visitor',base,t);
    assert.equal(db.getLeaderboard('visitor').medals,4);
    base.layout[0].lv=1; db.uploadBase('visitor',base,t);
    assert.equal(db.getLeaderboard('visitor').medals,4);
    const board=db.getLeaderboard('visitor'), row=board.rows.find(r=>!r.self);
    assert.equal(row.medals,9+2*old.hq);
    const before=db.player('legacy');
    const visit=db.visitBase('visitor',{visitKey:row.visitKey,carrotVersion:2,fitnessVersion:2});
    assert.deepEqual(visit.layout,before.layout); assert.equal(visit.name,old.name);
    assert.deepEqual(Object.keys(visit).sort(),['name','hq','ground','layout','medals'].sort());
    assert.deepEqual(db.player('legacy'),before);
    assert.equal(db.sql('SELECT count(*) n FROM attacks').get().n,0);
    assert.equal(db.sql('SELECT count(*) n FROM scout_history').get().n,0);
    assert.throws(()=>db.visitBase('visitor',{visitKey:'bot-001'}));
    db.db.close(); db=new RaidStore(file);
    assert.deepEqual(db.getLeaderboard('visitor'),board);
    console.log('PASS legacy ranking and medals, idempotent HQ credit, visit-only public layout, stable visit key on restart');
  }finally{db.db.close();fs.rmSync(dir,{recursive:true,force:true});}
}

// Confirm a new player raid retains the same defender on retry and in authoritative replay.
{
  const db=new RaidStore(':memory:'), t=10000000;
  try {
    const base={layout:[{id:1,k:'hq',x:12,y:12,lv:1}],res:{honey:1000,veggie:1000,syrup:0}};
    db.uploadBase('owner',base,t);
    db.uploadBase('raider',{...base,layout:[...base.layout,{id:2,k:'camp',x:18,y:12,lv:1},
      {id:3,k:'barracks',x:1,y:1,lv:1}]},t);
    const request={target:'owner',nonce:'guard',guardVersion:1,allianceVersion:1,commandVersion:1,army:{fork:2}};
    assert.throws(()=>db.startAttack('raider',{...request,guardVersion:0},t+100000));
    const {battle}=db.startAttack('raider',request,t+100000);
    assert.deepEqual(db.startAttack('raider',request,t+100000).battle,battle);
    const events=[{t:0,k:'fork',x:3,y:3},{t:0,k:'fork',x:4,y:4}];
    const replay=require('../functions/game').replay;
    const guarded=replay(battle,events,550,30000);
    const legacy={...battle}; delete legacy.baseGuard;
    assert.ok(guarded.taken.honey<replay(legacy,events,550,30000).taken.honey);
    assert.deepEqual(replay(battle,events,550,30000),guarded);
    console.log('PASS real-base guard across retry, deterministic combat, earlier battle tickets and legacy client handling');
  } finally { db.db.close(); }
}
