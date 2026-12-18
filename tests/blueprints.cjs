// Phones on the big-map patch and older ones share one server: each side only meets battles it can play.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {replay,field,lockFor}=require('../functions/game'),{bot}=require('../functions/bots'),{RaidStore}=require('../vps/store.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'honey-')),s=new RaidStore(path.join(dir,'r.sqlite'));let t=1e12;
const res={honey:40000000,veggie:0,syrup:0};
const base=(keys,hq=5)=>({layout:field.spreadLayout(keys.map((k,i)=>({id:i+1,k,lv:k==='hq'?hq:k==='camp'?5:1,x:0,y:0})),0),field:{v:1,map:0,guards:[]},res,seq:0,honeyVersion:1,mods:{forge:100,studio:1}});
const make=(gun,lv=6)=>{
 const b=base(['hq','barracks','camp','slingshot','forge','studio'],10);
 b.kitVersion=1;b.maker=[11,14,18,gun];
 for(const o of b.layout){
   if(o.k==='studio'||o.k==='forge')o.lv=lv;
   if(o.k==='slingshot')o.kit=[1,2,gun,4];
 }
 return b;
};
const modern={guardVersion:1,allianceVersion:1,carrotVersion:2,fitnessVersion:2,commandVersion:1,army:{maker:5},fieldVersion:1,honeyVersion:1,kitVersion:1};
for(const gun of [4,1,2,3,5,8]){
 const p=make(gun),owner='a'+gun,target='b'+gun;
 s.uploadBase(owner,p,t);s.uploadBase(target,p,t);
 const key=s.player(target).visitKey;
 assert.ok(!s.visitBase(owner,{...modern,visitKey:key,kitVersion:0}).layout.some(b=>b.kit));
 assert.ok(s.visitBase(owner,{...modern,visitKey:key}).layout.some(b=>b.kit));
 const a=s.startAttack(owner,{...modern,target,nonce:'a'+gun},t+101000);
 assert.deepEqual(a.battle.maker,p.maker);assert.equal(a.battle.studioLevel,6);
 assert.deepEqual(a.battle.buildings.find(b=>b.k==='slingshot').kit,[1,2,gun,4]);
 const events=Array.from({length:5},(_,i)=>({k:'maker',x:10,y:50,t:i*2}));
 const r=replay(a.battle,events,3500,175000);
 assert.deepEqual(replay(a.battle,events,3500,175000),r);
 assert.ok(Number.isFinite(r.pct)&&r.pct>0);
 s.finishAttack(owner,{id:a.id,events,ticks:3500},t+276000);s.apply(a.id,r,t+276000);
 console.log(gun,r.pct,r.taken.honey);
}
assert.throws(()=>s.uploadBase('bad',make(2,1),t));
for(const bad of [[1,2,3,4,5],[11,15,17,0],[12,13,16,'2'],[10,15,null,4],{length:4},[0,2,4,3]]){
 assert.throws(()=>s.uploadBase('bad',{...make(4),maker:bad},t));
}
const plan={kind:'forge',parts:[1,2,3,4]};
assert.throws(()=>s.publishPlan('outsider',plan,t));
assert.throws(()=>s.publishPlan('a1',{kind:'forge',parts:[1,2,5,999]},t));
s.publishPlan('a1',plan,t);
assert.deepEqual(s.listPlans('b1',plan).plans,[{parts:plan.parts,mine:false}]);
assert.equal(s.listPlans('a1',plan).plans[0].mine,true);
s.publishPlan('a1',{...plan,remove:true},t);assert.deepEqual(s.listPlans('b1',plan).plans,[]);
function towers(lv,n,regular=field.maxCount('slingshot',10)){
 const d=base(['hq','forge',...Array(n+regular).fill('slingshot')],10);
 d.kitVersion=d.specVersion=1;
 d.layout.find(b=>b.k==='forge').lv=lv;
 for(const b of d.layout.filter(b=>b.k==='slingshot').slice(0,n))b.kit=[0,0,4,0];
 return d;
}
for(let lv=1;lv<=6;lv++){
 s.uploadBase('limit'+lv,towers(lv,lv+1),t);
 assert.throws(()=>s.uploadBase('tooMany'+lv,towers(lv,lv+2,0),t));
 assert.throws(()=>s.uploadBase('regular'+lv,towers(lv,1,field.maxCount('slingshot',10)+1),t));
}
for(const rank of [3,-1,1.5,'2',7]){
 const d=towers(1,1);d.layout.find(b=>b.kit).rangeLv=rank;
 assert.throws(()=>s.uploadBase('badRank',d,t));
}
const upgraded=towers(6,7);
Object.assign(upgraded.layout.find(b=>b.kit),{powerLv:6,rangeLv:4});
s.uploadBase('tuned',upgraded,t);
const visitKey=s.player('tuned').visitKey;
assert.equal(s.visitBase('a1',{...modern,visitKey}).layout.find(b=>b.kit).powerLv,undefined);
const active={...modern,specVersion:1,visitKey};
const kits=s.visitBase('a1',active).layout.filter(b=>b.kit);
assert.equal(kits[0].rangeLv,4);assert.equal(kits[0].powerLv,6);assert.equal(kits[1].powerLv,1);
const fight=s.startAttack('a1',{...active,target:'tuned',nonce:'upgrade'},t+500000);
assert.equal(fight.battle.specVersion,1);
assert.equal(fight.battle.buildings.find(b=>b.kit).powerLv,6);
assert.ok(Number.isFinite(replay(fight.battle,[{k:'maker',x:10,y:50,t:0}],2000,100000).pct));
s.db.close();fs.rmSync(dir,{recursive:true});
console.log('PASS factory unlocks, public plan privacy, withdrawal, compatible clients and six deterministic replays');
