// Isolated SQLite v2 troop plans: old account, mixed branches, camp accounting, replay.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {field,game,replay}=require('../functions/game'),{bot}=require('../functions/bots'),{RaidStore}=require('../vps/store.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'assembly-v2-')),file=path.join(dir,'r.sqlite');let db=new RaidStore(file),t=1e12;
const flags={guardVersion:1,allianceVersion:1,carrotVersion:2,fitnessVersion:2,commandVersion:1,fieldVersion:1,landVersion:2,honeyVersion:1,jarVersion:1,kitVersion:1,specVersion:1,powerVersion:2,towerVersion:1,houseVersion:1};
let old=bot(304,t).layout.map(({id,k,x,y,lv})=>({id,k,x,y,lv}));
function make(){
 let l=old.filter(b=>!field.B[b.k].retired).map(b=>({...b,lv:b.k==='camp'?15:b.lv}));
 for(const [k,lv] of [['studio',11],['forge',11],['hangar',11]])if(!l.some(b=>b.k===k))l.push({id:9000+l.length,k,x:0,y:0,lv});
 const seen={};l=l.map(b=>({...b,lv:Math.min(b.lv,field.bMaxLv(b.k,15))})).filter(b=>(field.B[b.k].unlock||1)<=15&&(seen[b.k]=(seen[b.k]||0)+1)<=field.maxCount(b.k,15));
 l=field.spreadLayout(l,5);
 return {...flags,layout:l,field:{v:1,map:5,guards:field.defaultPosts(5,15)},res:{honey:12345678,veggie:0,syrup:0},seq:0,name:'test only'};
}
const legacy={...make(),maker:[10,13,16,4],makers:{maker2:[10,13,16,4,0,62,0],maker3:[10,13,16,4,0,66,0]}};
db.uploadBase('old',legacy,t);const saved=db.player('old');assert.deepEqual(saved.maker,legacy.maker);assert.deepEqual(saved.makers,legacy.makers);
const next={...legacy,assemblyVersion:1,makers:{...legacy.makers}};
for(let i=1;i<=19;i++)next.makers['maker'+(i+3)]=[10,13,16,4,i%8,[60,62,66][i%3],0,i];
next.makers.maker6=[0,0,0,4,0,60,0,1];
next.makers.maker7=[0,0,0,47,0,62,0,2];
next.makers.maker8=[0,0,0,3,0,66,0,4];
next.makers.maker480=[10,13,16,4,0,0,0,1];
db.uploadBase('old',next,t);const upgraded=db.player('old');assert.deepEqual(upgraded.makers,next.makers);assert.deepEqual(upgraded.maker,legacy.maker);assert.deepEqual(upgraded.res,saved.res);assert.deepEqual(upgraded.layout,saved.layout);
for(const bad of [
 {...next,assemblyVersion:0},
 {...next,makers:{...next.makers,maker481:next.makers.maker6}},
 {...next,makers:{...next.makers,maker9:[10,13,16,4,0,0,0,20]}},
 {...next,makers:{...next.makers,maker9:[10,13,16,4,0,66,60,1]}},
 {...next,makers:{...next.makers,maker9:[10,13,16,4,8,0,0,1]}}
]){
 assert.throws(()=>db.uploadBase('old',bad,t));assert.deepEqual(db.player('old').makers,upgraded.makers);
}
db.db.close();db=new RaidStore(file);assert.deepEqual(db.player('old').makers,next.makers,'restart preserves all IDs and parts');
db.uploadBase('target',make(),t);t+=200000;
const cap=game.limits(next.layout).space,each=Math.floor(cap/3),army={maker6:each,maker7:each,maker8:cap-each*2};
const request={...flags,assemblyVersion:1,army,fitness:{fork:1,sling:2,thief:3},nonce:'ok',target:'target'};
assert.throws(()=>db.startAttack('old',{...request,assemblyVersion:0},t));
assert.throws(()=>db.startAttack('old',{...request,army:{maker6:cap+1}},t));
assert.throws(()=>db.startAttack('old',{...request,army:{maker479:1}},t));
const raid=db.startAttack('old',request,t);assert.throws(()=>db.startAttack('old',{...request,assemblyVersion:0},t));assert.throws(()=>db.uploadBase('old',{seq:0},t));assert.throws(()=>db.finishAttack('old',{id:raid.id,events:[],ticks:0},t));assert.equal(raid.battle.assemblyVersion,1);assert.deepEqual(raid.battle.army,army);
assert.deepEqual(raid.battle.fitness,{maker6:1,maker7:2,maker8:3});
const f=field.FIELDS[raid.battle.field.map],spot=i=>[f.beach[(i*31)%f.beach.length]%f.size+.5,Math.floor(f.beach[(i*31)%f.beach.length]/f.size)+.5];
// full camp deployment, three branches in the same battle. Queue all on the beach at tick zero.
const events=Object.entries(army).flatMap(([k,n])=>Array.from({length:n},(_,i)=>({t:0,k,x:spot(i)[0],y:spot(i)[1]})));
const ticks=1000,elapsed=60000,r=replay(raid.battle,events,ticks,elapsed);
assert.deepEqual(replay(raid.battle,events,ticks,elapsed),r);assert(r.pct>0);
db.finishAttack('old',{id:raid.id,events,ticks,assemblyVersion:1},t+elapsed);db.apply(raid.id,r,t+elapsed);
if(process.env.ASSEMBLY_FIXTURE)fs.writeFileSync(process.env.ASSEMBLY_FIXTURE,JSON.stringify({battle:raid.battle,events,ticks,result:r}));
db.db.close();fs.rmSync(dir,{recursive:true});console.log('PASS assembly v2: 19 body profiles, over five designs, ID 480, unchanged legacy save, invalid protocol rejected, durable restart, full camp '+cap+' troops and deterministic three-branch replay '+JSON.stringify(r));
