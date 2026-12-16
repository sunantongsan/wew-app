// The factory compiles repository-owned sources once. Each replay gets fresh battle state.
const fs = require('node:fs');
const path = require('node:path');
const source = ['02-data.js','03-home.js','04-battle.js'].map(file =>
  fs.readFileSync(path.join(__dirname,'engine',file),'utf8')).join('\n');
const factory = new Function(`
var ART={buildings:{},turrets:{},walls:{}}, MAP=40, TEST=false;
var clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), now=Date.now;
var noop=()=>{}, sfx=noop, toast=noop, buzz=noop, burst=noop, crashFx=noop, muzzleFx=noop,
    meleeFx=noop, impactFx=noop, emitSmoke=noop, shake=noop, finishPlayerRaid=noop;
` + source + `
return { B,U,AID_KEYS,maxCount,bMaxLv,rng, limits(layout) {
  D={buildings:layout};
  return {space:armySpace(),yard:barracksLv(),hall:hallLv(),hq:hqLv(),
    caps:{honey:capacity('honey'),veggie:capacity('veggie'),syrup:capacity('syrup')}};
}, replay(base, events, ticks) {
  D={buildings:[],army:{}}; startRaid(0,base); var i=0;
  for(var tick=0;tick<=ticks;tick++){
    while(i<events.length && events[i].t===tick) {
      var e=events[i++]; if(R.over) throw Error('event after end');
      if(e.ally === 1){if(!deployAlly(e.x,e.y)) throw Error('ally');}
      else if(e.aid !== undefined){if(!castAid(e.aid,e.x,e.y)) throw Error('aid');}
      else if(e.order !== undefined){if(!applyRaidOrder(e)) throw Error('order');}
      else if(e.skill){if(!heroSkill(e.k)) throw Error('skill');}
      else {R.pick=e.k;if(!deploy(e.x,e.y)) throw Error('deployment');}
    }
    if(tick===ticks || R.over) break;
    raidTick(.05); R.fx.length=0;
  }
  if(i!==events.length) throw Error('event order');
  return {stars:R.stars||0,pct:R.pct||0,taken:R.taken,allyUsed:!!R.allyUsed,guardsLost:nestGuardsLost()};
}};
`);
const game = factory();
const keys = ['honey','veggie','syrup'];
function amounts(fn) { return Object.fromEntries(keys.map(k => [k,fn(k)])); }
function validLayout(layout) {
  if (!Array.isArray(layout) || layout.length > 300) throw Error('layout');
  const tiles=new Set(), ids=new Set(), counts={};
  const hq=layout.find(b=>b && b.k==='hq')?.lv;
  if (!Number.isInteger(hq) || hq<1 || hq>game.bMaxLv('hq',1)) throw Error('hq');
  return layout.map(({id,k,x,y,lv})=>{
    if (!Object.hasOwn(game.B,k)) throw Error('building');
    const d=game.B[k];
    if (![id,x,y,lv].every(Number.isSafeInteger) || id<1 || ids.has(id) || x<0 || y<0 ||
        x+d.size>40 || y+d.size>40 || lv<1 || lv>game.bMaxLv(k,hq) || (d.unlock||1)>hq ||
        (counts[k]=(counts[k]||0)+1)>game.maxCount(k,hq)) throw Error('building limits');
    ids.add(id);
    for(let i=x;i<x+d.size;i++) for(let j=y;j<y+d.size;j++){
      const tile=i*40+j;
      if(tiles.has(tile)) throw Error('overlap');
      tiles.add(tile);
    }
    return {id,k,x,y,lv};
  });
}
const LOCK=240000, SHIELD=43200000;
function available(p,t){return p && p.onlineUntil<=t && p.shieldUntil<=t && p.lockedUntil<=t;}
function stock(p,t){
  if(!p.isBot) return p.res;
  const hours=Math.max(0,t-p.stockAt)/3600000;
  return amounts(k=>Math.min(p.stockCap[k],Math.floor(p.res[k]+hours*p.stockCap[k]/12)));
}
function loot(res){return amounts(k=>Math.floor(res[k]/5));}
function settlement(sim,base,p,t){
  const max=loot(stock(p,t));
  const got=amounts(k=>Math.min(max[k],base.loot[k],Math.max(0,Math.floor(sim.taken[k]))));
  const stars=sim.stars;
  return {stars,pct:sim.pct,got,coins:stars,medalsEarned:stars,shieldUntil:sim.pct>.4?t+SHIELD:p.shieldUntil};
}
function roster(layout,army,resting) {
  const lim=game.limits(layout); let used=0; const accepted={}, heroes={};
  for(const [k,n] of Object.entries(army||{})){
    const u=Object.hasOwn(game.U,k) && game.U[k];
    if(!u || u.hidden || !Number.isSafeInteger(n) || n<0 || (u.unlock||1)>lim.yard) throw Error('army');
    used+=n*u.space; if(n) accepted[k]=n;
  }
  if(used>lim.space) throw Error('camp');
  for(const k of ['h_colonel','h_king','h_queen'])
    if(lim.hall && game.U[k].hq<=lim.hq && !(resting||[]).includes(k)) heroes[k]=lim.hall;
  if(!used && !Object.keys(heroes).length) throw Error('empty army');
  return {army:accepted,heroes};
}
function replay(base,events,ticks,elapsed){
  if(!Number.isInteger(ticks)||ticks<0||ticks>3601||ticks*50>elapsed+1000||
     !Array.isArray(events)||events.length>(base.commandVersion===1?5000:800)) throw Error('time');
  let last=0;
  for(const e of events){
    if(!e || !Number.isInteger(e.t)||e.t<last||e.t>ticks) throw Error('event');
    if(e.ally !== undefined){
      if(e.ally!==1 || !Array.isArray(base.ally) || !base.ally.length || ![e.x,e.y].every(Number.isFinite)) throw Error('ally');
    }else if(e.aid !== undefined){
      if(!base.aids || !game.AID_KEYS.includes(e.aid) || ![e.x,e.y].every(Number.isFinite)) throw Error('aid');
    }else if(e.order !== undefined){
      if(base.commandVersion!==1 || !Number.isSafeInteger(e.order) || e.order<0 ||
         (e.order && (typeof e.squad!=='string' || !e.squad.length || e.squad.length>8192))) throw Error('order');
    }else if(!Object.hasOwn(game.U,e.k) || (!e.skill && ![e.x,e.y].every(Number.isFinite))) throw Error('event');
    last=e.t;
  }
  return factory().replay(base,events,ticks);
}
module.exports={game,amounts,validLayout,LOCK,SHIELD,available,stock,loot,settlement,roster,replay};
