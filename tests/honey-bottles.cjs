// Honey bottles: seen and robbed only by phones with the bottle patch, paid for by the owner, never above a fifth.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {replay,field}=require('../functions/game'),{bot}=require('../functions/bots'),{RaidStore}=require('../vps/store.cjs');
const s=new RaidStore(path.join(fs.mkdtempSync(path.join(os.tmpdir(),'jar-')),'r.sqlite'));let t=1e12;
const make=(list,honey,hq=9)=>({layout:field.spreadLayout(['hq','barracks','camp','camp','camp','camp',...list].map((k,i)=>({id:i+1,k,lv:k==='hq'?hq:k==='barracks'||k==='camp'?9:k==='honeyjar'?hq:1,x:0,y:0})),0),field:{v:1,map:0,guards:[]},res:{honey,veggie:0,syrup:0},seq:0,honeyVersion:1,kitVersion:1,specVersion:1,mods:{}});
const jars=n=>Array(n).fill('honeyjar');
s.uploadBase('me',make([],0),t);
assert.throws(()=>s.uploadBase('bad',make(jars(6),0),t),undefined,'six bottles');
assert.throws(()=>s.uploadBase('bad',make(jars(3),0,4),t),undefined,'three bottles at house 4');
const call={guardVersion:1,allianceVersion:1,carrotVersion:2,fitnessVersion:2,commandVersion:1,fieldVersion:1,honeyVersion:1,kitVersion:1,specVersion:1,towerVersion:1,army:{fork:120,giant:10}};
const events=[];let n=0;for(const k in call.army)for(let i=0;i<call.army[k];i++)events.push({k,x:8+n%5,y:50+(n%7)*.8,t:2+Math.floor(n++/4)});
const raid=(target,jarVersion)=>{
  const a=s.startAttack('me',{...call,jarVersion,target,nonce:target+jarVersion},t+=101000);
  const r=replay(a.battle,events,6000,3e5);assert.deepEqual(replay(a.battle,events,6000,3e5),r);
  const before=s.player(target).res.honey;
  s.finishAttack('me',{id:a.id,events,ticks:6000},t+=3e5);s.apply(a.id,r,t);
  const got=s.finishAttack('me',{id:a.id},t).got.honey;
  return {a:a.battle,r,got,lost:before-s.player(target).res.honey};
};
for(const [id,honey] of [['full',3000000],['half',1500000],['over',9000000],['empty',0]]){
  s.uploadBase(id,make(jars(5),honey),t);
  const v=raid(id,1),room=field.honeyRoom(v.a.buildings);
  assert.equal(room,3000000);
  assert.equal(v.a.jarFill,Math.min(1,honey/room));
  assert.equal(v.a.loot.honey,field.bountyTotal(v.a.buildings)+field.jarTotal(v.a.buildings,v.a.jarFill));
  assert.ok(v.got<=v.a.loot.honey&&v.r.jar<=v.got&&Number.isInteger(v.r.jar));
  assert.ok(v.lost<=honey*.2,'at most a fifth');
  if(honey){assert.ok(v.r.jar>0);assert.ok(v.lost>=v.r.jar&&v.lost<=v.r.jar+honey/20);}else assert.equal(v.r.jar+v.lost,0);
  console.log(id,'got',v.got,'bottles',v.r.jar,'lost',v.lost,(v.r.pct*100|0)+'%');
}
s.uploadBase('old',make(jars(5),3000000),t);
const old=raid('old',undefined);
assert(!old.a.buildings.some(b=>b.k==='honeyjar'));assert.equal(old.a.jarFill,undefined);assert.equal(old.r.jar,0);assert.ok(old.lost<=150000);
const visitKey=s.player('full').visitKey;
assert.equal(s.visitBase('me',{...call,visitKey}).layout.filter(b=>b.k==='honeyjar').length,0);
const seen=s.visitBase('me',{...call,visitKey,jarVersion:1});assert.equal(seen.layout.filter(b=>b.k==='honeyjar').length,5);assert.ok(seen.jarFill>.7);
s.put('helper',bot(8,t));
const b=raid('helper',1);assert.equal(b.a.jarShare,.06);assert.ok(b.a.buildings.some(x=>x.k==='honeyjar'));assert.ok(b.lost>=0);
console.log('PASS honey bottles');
