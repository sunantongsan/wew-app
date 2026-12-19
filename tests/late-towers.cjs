// Popcorn, microwave and dryer: accepted from house 9/11/13, hidden from phones without the patch, replayed the same every time.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {replay,field}=require('../functions/game'),{RaidStore}=require('../vps/store.cjs');
const s=new RaidStore(path.join(fs.mkdtempSync(path.join(os.tmpdir(),'late-')),'r.sqlite')),t=1e12,late=['popcorn','microwave','dryer'];
const base=(hq,extra)=>({layout:field.spreadLayout(['hq','barracks','camp','camp','hangar','slingshot','mortar',...extra].map((k,i)=>({id:i+1,k,lv:k==='hq'?hq:k==='barracks'||k==='camp'?9:k==='hangar'?5:1,x:0,y:0})),0),field:{v:1,map:0,guards:[]},res:{honey:1e6,veggie:0,syrup:0},seq:0,honeyVersion:1,kitVersion:1,specVersion:1,mods:{}});
const all=['popcorn','popcorn','microwave','microwave','dryer'];
s.uploadBase('me',base(13,[]),t);s.uploadBase('foe',base(13,all),t);
assert.equal(s.player('foe').layout.filter(b=>late.includes(b.k)).length,5);
for(const [hq,list] of [[8,['popcorn']],[9,['popcorn','popcorn']],[10,['microwave']],[12,['dryer']],[15,[...all,'dryer']]])assert.throws(()=>s.uploadBase('bad',base(hq,list),t),undefined,hq+' '+list);
const call={guardVersion:1,allianceVersion:1,carrotVersion:2,fitnessVersion:2,commandVersion:1,fieldVersion:1,honeyVersion:1,kitVersion:1,specVersion:1,army:{fork:20,giant:4,plane:10,kite:2}};
const visitKey=s.player('foe').visitKey;
assert(!s.visitBase('me',{...call,visitKey}).layout.some(b=>late.includes(b.k)),'old phones never see them');
assert.equal(s.visitBase('me',{...call,visitKey,towerVersion:1}).layout.filter(b=>late.includes(b.k)).length,5);
const events=[];let n=0;for(const k in call.army)for(let i=0;i<call.army[k];i++)events.push({k,x:8+n%5,y:50+(n%7)*.8,t:2+Math.floor(n++/4)});
let at=t+101000;const score=[];
for(const towerVersion of [undefined,1]){
  const a=s.startAttack('me',{...call,towerVersion,target:'foe',nonce:'n'+towerVersion},at);
  assert.equal(a.battle.buildings.some(b=>late.includes(b.k)),!!towerVersion);
  const r=replay(a.battle,events,6000,3e5);assert.deepEqual(replay(a.battle,events,6000,3e5),r,'same battle every time');
  s.finishAttack('me',{id:a.id,events,ticks:6000},at+3e5);s.apply(a.id,r,at+3e5);score.push(r.pct);at+=13*3600e3;s.uploadBase('me',{...base(13,[]),seq:s.player('me').seq||0},at-2e5);
}
console.log('PASS late towers',score.map(p=>(p*100).toFixed(1)+'%').join(' / '));
