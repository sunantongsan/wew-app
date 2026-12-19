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
assert.notEqual(score[0],score[2]);console.log('PASS fitted arms',score.map(p=>(p*100).toFixed(1)+'%').join(' / '));
