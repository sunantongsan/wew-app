// A raided player can watch the raid again and strike back once, within a day.
const assert=require('node:assert/strict');
const {replay,field}=require('../functions/game'),{RaidStore}=require('../vps/store.cjs');
const s=new RaidStore(':memory:');let t=1e12,n=0;
const make=honey=>({name:'x',layout:field.spreadLayout(['hq','barracks','camp','camp','camp','camp','honeyjar','honeyjar','slingshot'].map((k,i)=>({id:i+1,k,lv:k==='honeyjar'||k==='barracks'||k==='camp'||k==='hq'?9:1,x:0,y:0})),0),field:{v:1,map:0,guards:[]},res:{honey,veggie:0,syrup:0},seq:0,honeyVersion:1,kitVersion:1,specVersion:1,mods:{}});
const call={jarVersion:1,guardVersion:1,allianceVersion:1,carrotVersion:2,fitnessVersion:2,commandVersion:1,fieldVersion:1,honeyVersion:1,kitVersion:1,specVersion:1,towerVersion:1,army:{fork:120,giant:10}};
const events=[];for(const k in call.army)for(let i=0;i<call.army[k];i++)events.push({k,x:8+n%5,y:50+(n%7)*.8,t:2+Math.floor(n++/4)});
function raid(a,b,extra={},ev=events){
  const x=s.startAttack(a,{...call,...extra,target:b,nonce:a+b+t},t);
  s.finishAttack(a,{id:x.id,events:ev,ticks:6000},t+=3e5);const sim=replay(x.battle,ev,6000,3e5);s.apply(x.id,sim,t);
  return {x,sim,result:s.finishAttack(a,{id:x.id},t)};
}
for(const id of ['a','b','c'])s.uploadBase(id,make(900000),t);t+=2e5;
const one=raid('a','b');assert.ok(one.result.stars>0);
const report=s.claimDefenseReports('b',{after:0}).reports[0];assert.equal(report.id,one.x.id);assert.ok(report.lost.honey>0);
const film=s.getReplay('b',{id:report.id});assert.deepEqual(film.events,events);
const again=replay(film.battle,film.events,film.ticks,1e9);assert.deepEqual([again.stars,again.taken.honey],[one.sim.stars,one.sim.taken.honey]);
for(const who of ['a','c'])assert.throws(()=>s.getReplay(who,{id:report.id}));
assert.throws(()=>s.findOpponent('c',{...call,revenge:report.id},t),undefined,'someone else\'s raid');
assert.throws(()=>s.findOpponent('b',{...call,revenge:report.id},t),undefined,'the raider is still playing');
t+=2e5;s.put('a',{...s.player('a'),shieldUntil:t+1e7});
const target=s.findOpponent('b',{...call,revenge:report.id},t);assert.equal(target.id,'a');assert.equal(target.back,report.lost.honey);
assert.throws(()=>s.startAttack('b',{...call,target:'c',revenge:report.id,nonce:'w'},t),undefined,'another base');
const before=s.player('b').res.honey,two=raid('b','a',{revenge:report.id});
assert.equal(two.result.back,report.lost.honey);assert.equal(two.result.revenge,report.id);
assert.equal(s.player('b').res.honey,Math.min(field.honeyRoom(s.player('b').layout)*1e9,before+two.result.got.honey+two.result.back));
t+=2e5;assert.throws(()=>s.findOpponent('b',{...call,revenge:report.id},t),undefined,'once');
const answer=s.claimDefenseReports('a',{after:0}).reports[0];
assert.throws(()=>s.findOpponent('a',{...call,revenge:answer.id},t),undefined,'no endless feud');assert.ok(s.getReplay('a',{id:answer.id}));
// a loss brings nothing back, and a day later the chance is gone
s.put('c',{...s.player('c'),shieldUntil:0});const three=raid('a','c');t+=2e5;
const r3=s.claimDefenseReports('c',{after:0}).reports[0];const four=raid('c','a',{revenge:r3.id},[]);assert.equal(four.result.stars,0);assert.equal(four.result.back,0);
for(let i=0;i<14;i++){t+=2e5;s.put('b',{...s.player('b'),shieldUntil:0});s.put('c',{...s.player('c'),shieldUntil:0});raid('c','b');}
assert.equal(s.db.prepare("SELECT count(*) n FROM replays WHERE owner='b'").get().n,10);
const late=s.claimDefenseReports('b',{after:0}).reports.at(-1);assert.throws(()=>s.findOpponent('b',{...call,revenge:late.id},t+25*36e5));
console.log('PASS replay and revenge');
