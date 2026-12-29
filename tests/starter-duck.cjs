// Starter ducks: level-0 parts need no workshop, dearer parts still do, and replays are deterministic.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
require('../scripts/prepare-raid-engine.cjs');
const {field,game,replay}=require('../functions/game'),{RaidStore}=require('../vps/store.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'starter-')),db=new RaidStore(path.join(dir,'r.sqlite'));let t=1e12;
const flags={guardVersion:1,allianceVersion:1,carrotVersion:2,fitnessVersion:2,commandVersion:1,fieldVersion:1,landVersion:2,honeyVersion:1,jarVersion:1,kitVersion:1,specVersion:1,powerVersion:2,towerVersion:1,houseVersion:1};
assert.equal(field.kitLevel([30,33,16,90],false),0);assert.equal(field.kitLevel([10,13,16,92,0,0,0,1],false),0);
assert.equal(field.kitLevel([30,33,16,27],false),9);assert.equal(field.kitLevel([30,33,16,93],false),99);assert.equal(field.kitLevel([0,1,90,0],true),99);
const layout=field.spreadLayout([['hq',2],['barracks',1],['camp',1],['honeypump',1],['slingshot',1]].map(([k,lv],i)=>({id:i+1,k,lv,x:0,y:0})),1),hq=2;
const save=extra=>({...flags,layout,field:{v:1,map:1,guards:field.defaultPosts(1,hq)},res:{honey:5000,veggie:0,syrup:0},seq:0,name:'new player',...extra});
db.uploadBase('target',save({}),t);db.uploadBase('new',save({maker:[30,33,16,90]}),t);assert.deepEqual(db.player('new').maker,[30,33,16,90]);
for(const maker of [[30,33,16,27],[32,33,16,90],[30,33,17,90],[30,33,16,93]])assert.throws(()=>db.uploadBase('new',save({maker}),t));
t+=200000;const space=game.limits(layout).space,fits=Math.floor(space/8),out=[];
for(const gun of [90,91,92]){
  db.uploadBase('new',save({maker:[30,33,16,gun]}),t);
  assert.throws(()=>db.startAttack('new',{...flags,army:{maker:fits+1},nonce:'x'+gun,target:'target'},t));
  const raid=db.startAttack('new',{...flags,army:{maker:fits},nonce:'n'+gun,target:'target'},t);
  assert.deepEqual(raid.battle.maker,[30,33,16,gun]);
  db.finishAttack('new',{id:raid.id,events:[],ticks:0},t+1000);db.apply(raid.id,replay(raid.battle,[],0,1000),t+1000);
  t+=13*3600e3;   // the target's shield runs out
}
// Battles fought by the real game client: the server must reach the very same result.
for(const f of require('./fixtures/starter-duck.json')){
  const r=replay(f.battle,f.events,f.ticks,1e7);assert.deepEqual(JSON.parse(JSON.stringify(r)),f.result);assert(r.pct>0);out.push([f.battle.maker[3],r.stars,r.pct]);
}
// Ordinary troops carrying the same weapons.
for(const f of require('./fixtures/armed-troops.json'))assert.deepEqual(JSON.parse(JSON.stringify(replay(f.battle,f.events,f.ticks,1e7))),f.result);
for(const k of ['fork','sling','giant'])for(const i of ['seed','sticks','bigfork'])assert(field.U[field.WEAPONS?field.WEAPONS[k][i].unit:k+'_'+i].hidden);
db.db.close();fs.rmSync(dir,{recursive:true});console.log('PASS starter duck: hq '+hq+', camp '+space+' '+JSON.stringify(out));
