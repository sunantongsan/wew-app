// Bases on the sculpted maps: raids on them play and replay, and phones without them meet the same base on a map they know.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {field,replay}=require('../functions/game'),{bot}=require('../functions/bots'),{RaidStore}=require('../vps/store.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'land-')),s=new RaidStore(path.join(dir,'r.sqlite'));let t=1e12;
const old=bot(300,t).layout.map(({id,k,x,y,lv})=>({id,k,x,y,lv})),hq=old.find(b=>b.k==='hq').lv,res={honey:1000,veggie:1000,syrup:0};
const on=m=>({layout:field.spreadLayout(old,m),field:{v:1,map:m,guards:field.defaultPosts(m,hq)},res,seq:0,name:'base'});
s.uploadBase('me',on(0),t);
const sculpted=field.FIELDS.map((m,i)=>m.art?i:-1).filter(i=>i>=0);assert.equal(sculpted.length,20);
const base={guardVersion:1,allianceVersion:1,carrotVersion:2,fitnessVersion:2,commandVersion:1,fieldVersion:1,army:{fork:4}};
sculpted.forEach((m,i)=>{s.uploadBase('p'+m,on(m),t);
  assert.throws(()=>s.uploadBase('p'+m,{...on(m),field:{v:1,map:0,guards:[]}},t),undefined,'a base cannot be passed off as standing on another map');});
t+=100000;
sculpted.forEach((m,i)=>{
  const key=s.sql("SELECT json_extract(state,'$.visitKey') k FROM players WHERE id=?").get('p'+m).k;
  assert(s.visitBase('me',{...base,visitKey:key}).field.map<4,'older phones');assert.equal(s.visitBase('me',{...base,landVersion:2,visitKey:key}).field.map,m);const mid=s.visitBase('me',{...base,landVersion:1,visitKey:key}).field.map;assert(m<9?mid===m:mid<4,'phones with the first four');
  const a=s.startAttack('me',{...base,...(i%2?{landVersion:2}:{}),nonce:'n'+m,target:'p'+m},t);assert.equal(a.battle.field.map===m,i%2===1);
  const f=field.FIELDS[a.battle.field.map],n=f.size,spot=f.beach?[f.beach[40]%n+.5,Math.floor(f.beach[40]/n)+.5]:[10.5,50.5],events=[0,1,2,3].map(k=>({t:k*4,k:'fork',x:spot[0],y:spot[1]}));
  s.finishAttack('me',{id:a.id,events,ticks:2400},t+130000);const job=s.nextJob(),r=replay(JSON.parse(job.battle),events,2400,130000);assert(r.pct>=0);
  s.apply(a.id,r,t+130000);assert.equal(s.finishAttack('me',{id:a.id},t+131000).pct,r.pct);t+=200000;
});
s.db.close();fs.rmSync(dir,{recursive:true});console.log('PASS sculpted maps: raids play on them, older phones keep to the maps they know');
