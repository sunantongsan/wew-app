// Seasonings and fitted weapons: trimmed to the owner's workshop level, replayed the same every time.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {replay,field}=require('../functions/game'),{RaidStore}=require('../vps/store.cjs');
const s=new RaidStore(path.join(fs.mkdtempSync(path.join(os.tmpdir(),'arms-')),'r.sqlite')),t=1e12;
const base=extra=>({layout:field.spreadLayout(['hq','barracks','camp','camp','hangar','slingshot','slingshot','mortar',...extra].map((k,i)=>({id:i+1,k,lv:k==='hq'?12:k==='barracks'||k==='camp'?9:k==='studio'?[3,2,1][extra.indexOf(k)]||3:k==='hangar'?5:1,x:0,y:0})),0),field:{v:1,map:0,guards:[]},res:{honey:1e6,veggie:0,syrup:0},seq:0,honeyVersion:1,kitVersion:1,specVersion:1,mods:{}});
s.uploadBase('foe',base([]),t);s.uploadBase('me',base(['studio','studio','studio']),t);
assert.throws(()=>s.uploadBase('bad',base(['studio','studio','studio','studio']),t),undefined,'a fourth workshop is refused');
const call={guardVersion:1,allianceVersion:1,carrotVersion:2,fitnessVersion:2,commandVersion:1,fieldVersion:1,honeyVersion:1,kitVersion:1,specVersion:1,towerVersion:1,army:{fork:20,giant:4}};
const events=[];let n=0;for(const k in call.army)for(let i=0;i<call.army[k];i++)events.push({k,x:8+n%5,y:50+(n%7)*.8,t:2+Math.floor(n++/4)});
let at=t+101000;const score=[];
for(const arms of [undefined,'x',{fork:{w:'rocket',s:'chili'},giant:{s:'garlic'},plane:{s:'chili'}}]){
  const a=s.startAttack('me',{...call,arms,target:'foe',nonce:'n'+score.length},at);
  assert.deepEqual(a.battle.arms,score.length<2?undefined:{fork:{w:'rocket',s:'chili'}},'garlic needs a level 5 workshop');
  const r=replay(a.battle,events,6000,3e5);assert.deepEqual(replay(a.battle,events,6000,3e5),r);
  s.finishAttack('me',{id:a.id,events,ticks:6000},at+3e5);s.apply(a.id,r,at+3e5);score.push(r.pct);at+=13*3600e3;s.uploadBase('me',{...base(['studio','studio','studio']),seq:s.player('me').seq||0},at-2e5);
}
assert.notEqual(score[0],score[2]);
// Toy-built ducks: accepted up to the workshop level, with or without a feather colour, and replayed the same.
for(const [maker,ok] of [[[30,33,36,20],1],[[30,33,36,21,4],1],[[10,13,16,24],0],[[10,13,16,4,9],0],[[33,30,36,20],0]]){
  const up=()=>s.uploadBase('me',{...base(['studio','studio','studio']),seq:s.player('me').seq||0,maker},at-2e5);
  if(!ok){assert.throws(up,undefined,JSON.stringify(maker));continue;}
  up();const squad={maker:4,giant:4},ev=[];let q=0;for(const k in squad)for(let i=0;i<4;i++)ev.push({k,x:8+q%5,y:50+q%7*.8,t:2+(q++>>2)});
  const a=s.startAttack('me',{...call,army:squad,target:'foe',nonce:'m'+maker.join('')},at),r=replay(a.battle,ev,6000,3e5);
  assert.deepEqual(a.battle.maker,maker);assert.deepEqual(replay(a.battle,ev,6000,3e5),r);assert(r.pct>0);s.finishAttack('me',{id:a.id,events:ev,ticks:6000},at+3e5);s.apply(a.id,r,at+3e5);at+=13*3600e3;
  s.uploadBase('me',{...base(['studio','studio','studio']),seq:s.player('me').seq||0,maker},at-2e5);assert(s.publishPlan('me',{kind:'studio',parts:maker},at).published);assert.deepEqual(s.listPlans('me',{kind:'studio'},at).plans[0].parts,maker);
}
// Five designs fight side by side; a sixth name, an unsaved one or a part above the workshop level is refused.
{
  const maker=[10,13,16,20],makers={maker2:[30,33,36,21],maker3:[10,13,16,4,2],maker4:[11,14,16,1],maker5:[10,13,16,23]};
  const send=x=>s.uploadBase('me',{...base(['studio','studio','studio']),seq:s.player('me').seq||0,maker,makers:{...makers,...x}},at-2e5);
  assert.throws(()=>send({maker6:[10,13,16,4]}));assert.throws(()=>send({maker:[10,13,16,4]}));assert.throws(()=>send({maker2:[10,13,16,29]}));
  send({});const squad={maker:1,maker2:1,maker3:1,maker4:1,maker5:1},ev=Object.keys(squad).map((k,i)=>({k,x:8+i,y:50+i*.5,t:2}));
  const a=s.startAttack('me',{...call,army:squad,fitness:{},target:'foe',nonce:'five'},at),r=replay(a.battle,ev,6000,3e5);
  assert.deepEqual(a.battle.makers,makers);assert.deepEqual(replay(a.battle,ev,6000,3e5),r);assert(r.pct>0);
  assert.throws(()=>replay(a.battle,[{k:'maker6',x:8,y:50,t:2}],6000,3e5));
  s.finishAttack('me',{id:a.id,events:ev,ticks:6000},at+3e5);s.apply(a.id,r,at+3e5);at+=13*3600e3;
  s.uploadBase('me',{...base(['studio','studio','studio']),seq:s.player('me').seq||0,maker},at-2e5);
  assert.throws(()=>s.startAttack('me',{...call,army:{maker2:1},target:'foe',nonce:'gone'},at),undefined,'a deleted design cannot be sent');
}
console.log('PASS fitted arms',score.map(p=>(p*100).toFixed(1)+'%').join(' / '));
