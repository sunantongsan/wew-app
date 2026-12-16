const assert=require('node:assert/strict');
require('../scripts/prepare-raid-engine.cjs');
const {game,LOCK,SHIELD,validLayout,stock,loot,settlement,available,replay,roster}=require('../functions/game');
const {bot,BOT_COUNT}=require('../functions/bots');
module.exports=function testRaids(ctx){
  const time=1000000,bots=Array.from({length:BOT_COUNT},(_,i)=>bot(i,time));
  assert.equal(new Set(bots.map(b=>b.name)).size,BOT_COUNT);
  assert.equal(new Set(bots.map(b=>JSON.stringify(b.layout))).size,BOT_COUNT);
  // 30 original bases per level for HQ 1-10 and 20 for HQ 11-15, plus 15 newer bases on every level.
  for(let hq=1;hq<=game.bMaxLv('hq',1);hq++) assert.equal(bots.filter(b=>b.hq===hq).length,(hq<=10?30:20)+15);
  for(const b of bots) assert.deepEqual(validLayout(b.layout),b.layout);
  assert.deepEqual(bot(19,time),bots[19]);
  const def=bots[0],balance={honey:99,veggie:101,syrup:4};
  assert.deepEqual(loot(balance),{honey:19,veggie:20,syrup:0});
  const p={...def,isBot:false,medals:200,res:balance};
  const sim={stars:2,pct:.4,taken:{honey:9999,veggie:9999,syrup:9999}};
  const base={...roster(bots[0].layout,{fork:6},[]),cats:[],seed:1,startedAt:time,buildings:p.layout,loot:loot(balance)};
  const a=settlement(sim,base,p,time);
  assert.equal(a.coins,2);assert.equal(a.shieldUntil,0);assert.deepEqual(a.got,base.loot);
  for(let stars=0;stars<=3;stars++){
    const award=settlement({...sim,stars},base,p,time);
    assert.equal(award.medalsEarned,stars);assert.equal(award.coins,stars);
  }
  assert.equal(settlement({...sim,pct:.401},base,p,time,10).shieldUntil,time+SHIELD);
  for(const field of ['lockedUntil','shieldUntil','onlineUntil']){
    const expiry=time+(field==='lockedUntil'?LOCK:SHIELD);
    const busy={...def,[field]:expiry};
    assert.equal(available(busy,expiry-1),false);assert.equal(available(busy,expiry),true);
  }
  const empty={...def,res:{honey:0,veggie:0,syrup:0}};
  assert.ok(stock(empty,time+3600000).honey>0);assert.deepEqual(stock(empty,time+86400000),def.stockCap);
  assert.throws(()=>validLayout(def.layout.concat(def.layout[0])));
  assert.throws(()=>roster(def.layout,{fork:9999},[]));
  assert.throws(()=>replay(base,[],100,100));
  assert.throws(()=>replay(base,[{t:0,k:'fork',x:base.buildings[0].x+1,y:base.buildings[0].y+1}],1,50));
  // Play the actual client simulation, then send only the input log to the server.
  const old=ctx.D;ctx.D=ctx.newGame();ctx.D.playerAttack={id:'test'};
  ctx.startRaid(0,base);
  assert.equal(ctx.R.troops.length,0);
  const spot=base.buildings.find(b=>b.k==='honeypump');
  for(let i=0;i<6;i++){ctx.R.pick='fork';assert.ok(ctx.deploy(spot.x-1.2,spot.y+.5));}
  for(let i=0;i<300 && !ctx.R.over;i++)ctx.raidTick(.05);
  const verified=replay(base,ctx.R.events,ctx.R.tick,ctx.R.tick*50);
  assert.equal(verified.stars,ctx.R.stars||0);
  for(const k of ['honey','veggie','syrup']) assert.equal(verified.taken[k],ctx.R.taken[k]);
  assert.ok(verified.taken.honey>0);
  assert.equal(ctx.D.raid,1);
  // A deliberately unresolved network request must never hold the results UI.
  const open=ctx.openSheet, queue=ctx.raidQueue, button=ctx.raidButton;
  let heading,go;
  ctx.openSheet=(title,draw)=>{heading=title;draw({appendChild(){}});};
  ctx.raidButton=(body,label,onclick)=>{if(label==='กลับบ้าน') go=onclick;};
  ctx.raidQueue=()=>new Promise(()=>{});
  const coin=ctx.D.res.coin;
  ctx.finishPlayerRaid();
  assert.ok(heading.includes('รอยืนยัน'));assert.equal(go,ctx.goHome);
  assert.equal(ctx.D.res.coin,coin);assert.equal(ctx.D.playerAttack.id,'test');
  ctx.openSheet=open;ctx.raidQueue=queue;ctx.raidButton=button;
  ctx.D=old;ctx.R=null;
};
