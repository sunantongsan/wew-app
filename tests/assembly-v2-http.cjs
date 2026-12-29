'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{once}=require('node:events'),{createHash,randomBytes}=require('node:crypto');
require('../scripts/prepare-raid-engine.cjs');
const {serve}=require('../vps/server.cjs'),{field,game}=require('../functions/game'),{bot}=require('../functions/bots');
const t=Date.now(),dir=fs.mkdtempSync(path.join(os.tmpdir(),'assembly-http-')),file=path.join(dir,'r.sqlite');
const flags={guardVersion:1,allianceVersion:1,carrotVersion:2,fitnessVersion:2,commandVersion:1,fieldVersion:1,landVersion:2,honeyVersion:1,jarVersion:1,kitVersion:1,specVersion:1,powerVersion:2,towerVersion:1,houseVersion:1};
let l=bot(304,t).layout.filter(b=>!field.B[b.k].retired).map(({id,k,x,y,lv})=>({id,k,x,y,lv:k==='camp'?15:lv}));
for(const [k,lv] of [['studio',11],['forge',11],['hangar',11]])if(!l.some(b=>b.k===k))l.push({id:9000+l.length,k,x:0,y:0,lv});
const seen={};l=field.spreadLayout(l.map(b=>({...b,lv:Math.min(b.lv,field.bMaxLv(b.k,15))})).filter(b=>(field.B[b.k].unlock||1)<=15&&(seen[b.k]=(seen[b.k]||0)+1)<=field.maxCount(b.k,15)),5);
const base={...flags,layout:l,field:{v:1,map:5,guards:field.defaultPosts(5,15)},res:{honey:12345678,veggie:0,syrup:0},seq:0,name:'synthetic assembly QA'};
const legacy={...base,maker:[10,13,16,4],makers:{maker2:[10,13,16,4,0,62,0]}};
const extended={...legacy,assemblyVersion:1,makers:{...legacy.makers,maker6:[0,0,0,4,0,60,0,1],maker7:[0,0,0,47,0,62,0,2],maker8:[0,0,0,3,0,66,0,4],maker480:[0,0,0,4,0,0,0,1]}};
(async()=>{
 let app=serve({file,origins:['https://appassets.androidplatform.net'],port:0});
 await once(app.server,'listening');
 const token=randomBytes(32).toString('hex'),targetToken=randomBytes(32).toString('hex'),uid=k=>createHash('sha256').update('duck-war-v1:'+k).digest('hex');
 const call=async (op,data,k=token)=>{const r=await fetch('http://127.0.0.1:'+app.server.address().port+'/duck-war/v1/'+op,{method:'POST',headers:{Authorization:'Bearer '+k},body:JSON.stringify(data)});return {status:r.status,json:await r.json()};};
 try{
  const health=await fetch('http://127.0.0.1:'+app.server.address().port+'/duck-war/v1/health');assert.equal((await health.json()).assemblyVersion,1);
  assert.equal((await call('uploadBase',legacy)).status,200);
  const old=app.store.player(uid(token));
  assert.equal((await call('uploadBase',extended)).status,200);
  const newSave=app.store.player(uid(token));assert.deepEqual(newSave.res,old.res);assert.deepEqual(newSave.layout,old.layout);
  assert.equal((await call('uploadBase',legacy)).status,409);assert.deepEqual(app.store.player(uid(token)).makers,extended.makers);
  assert.equal((await call('uploadBase',base,targetToken)).status,200);
  app.store.sql('UPDATE players SET online=0 WHERE id=?').run(uid(targetToken));
  const cap=game.limits(l).space,n=Math.floor(cap/3),request={...flags,assemblyVersion:1,army:{maker6:n,maker7:n,maker8:cap-2*n},fitness:{},nonce:'test-local',target:uid(targetToken)};
  const started=await call('startAttack',request);assert.equal(started.status,200,JSON.stringify(started));
  const a=started.json;assert.equal(a.battle.assemblyVersion,1);assert.equal((await call('startAttack',{...request,assemblyVersion:0})).status,409);
  assert.equal((await call('uploadBase',{seq:0})).status,409);
  assert.equal((await call('finishAttack',{id:a.id,events:[],ticks:0})).status,409);
  assert.equal((await call('uploadBase',{assemblyVersion:1,seq:0})).json.recover,a.id);
  assert.equal((await call('finishAttack',{id:a.id,assemblyVersion:1,events:[],ticks:0})).status,200);
  let result;for(let i=0;i<40;i++){await new Promise(r=>setTimeout(r,100));result=await call('finishAttack',{id:a.id,assemblyVersion:1});if(!result.json.pending)break;}
  assert.equal(result.status,200);assert(!result.json.pending);
  assert.deepEqual(app.store.player(uid(token)).makers,extended.makers);console.log('PASS assembly HTTP: isolated auth/upload, old client rejected before recovery/overwrite/settlement, 360-slot mixed ticket and worker settlement preserve all designs');
 }finally{await app.close();fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
