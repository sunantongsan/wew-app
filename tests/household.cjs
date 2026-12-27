// The household update on the server: new designs are checked, stored and fought with; older phones meet plain towers.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {field,replay}=require('../functions/game'),{bot}=require('../functions/bots'),{RaidStore}=require('../vps/store.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'house-')),s=new RaidStore(path.join(dir,'r.sqlite'));let t=1e12;
let n=0,old;do old=bot(n++,t).layout.map(({id,k,x,y,lv})=>({id,k,x,y,lv}));while(old.find(b=>b.k==='hq').lv<13);
const hq=old.find(b=>b.k==='hq').lv,flags={guardVersion:1,allianceVersion:1,carrotVersion:2,fitnessVersion:2,commandVersion:1,fieldVersion:1,landVersion:1,honeyVersion:1,jarVersion:1,kitVersion:1,specVersion:1,powerVersion:2,towerVersion:1};
const level=(l,k,lv)=>{let b=l.find(b=>b.k===k);if(!b){b={id:9000+l.length,k,x:0,y:0,lv};l.push(b);}b.lv=lv;return b;};
const make=kits=>{let l=old.filter(b=>!field.B[b.k].retired).map(b=>({...b}));level(l,'forge',11);level(l,'studio',11);const seen={};l=l.map(b=>({...b,lv:Math.min(b.lv,field.bMaxLv(b.k,hq))})).filter(b=>(field.B[b.k].unlock||1)<=hq&&(seen[b.k]=(seen[b.k]||0)+1)<=field.maxCount(b.k,hq));let i=0;l.filter(b=>b.k==='slingshot').forEach(b=>{if(kits[i])b.kit=kits[i++];});assert.equal(i,Math.min(i,kits.length));l=field.spreadLayout(l,5);return {...flags,layout:l,field:{v:1,map:5,guards:field.defaultPosts(5,hq)},res:{honey:100000,veggie:0,syrup:0},seq:0,name:'house'};};
let jar=[0,1,46,4,0,0,50,67],veil=[1,2,40,41,0,0,58,69];
const ok=(uid,d)=>s.uploadBase(uid,d,t),bad=d=>assert.throws(()=>s.uploadBase('bad',d,t));
let why;try{ok('owner',{...make([jar,veil]),maker:[52,55,58,48,0,62,66],makers:{maker2:[51,54,57,47,3,68,0]}});}catch(e){why=e;}
if(why)throw why;
bad(make([jar,[...jar]]));bad(make([[0,1,46,46]]));bad(make([[0,1,46,4,19,40]]));bad({...make([]),maker:[52,55,58,48,0,66,62]});bad({...make([]),maker:[60,55,58,48]});
s.uploadBase('me',{...make([]),maker:[52,55,58,48,0,62,66],makers:{maker2:[51,54,57,47,3,68,0]}},t);t+=200000;
const key=s.sql("SELECT json_extract(state,'$.visitKey') k FROM players WHERE id=?").get('owner').k,kits=d=>s.visitBase('me',{...flags,...d,visitKey:key}).layout.filter(b=>b.kit).map(b=>b.kit);
assert.deepEqual(kits({houseVersion:1}).map(String).sort(),[jar,veil].map(String).sort());
for(const k of kits({}))assert(k.length<=6&&k.slice(2).every(i=>i<40)&&field.kitLevel(k,true)<99,'older phones');
const a=s.startAttack('me',{...flags,houseVersion:1,army:{maker:3,maker2:3},nonce:'n1',target:'owner'},t),f=field.FIELDS[5],spot=i=>[f.beach[(i*31)%f.beach.length]%f.size+.5,Math.floor(f.beach[(i*31)%f.beach.length]/f.size)+.5];
assert.equal(a.battle.makers.maker2.length,7);
const events=[...Array(6)].map((_,i)=>({t:i*4,k:i%2?'maker2':'maker',x:spot(i)[0],y:spot(i)[1]}));
s.finishAttack('me',{id:a.id,events,ticks:3000},t+160000);const job=s.nextJob(),r=replay(JSON.parse(job.battle),events,3000,160000),again=replay(JSON.parse(job.battle),events,3000,160000);
assert.deepEqual(r,again);assert(r.pct>0);s.apply(a.id,r,t+160000);
s.db.close();fs.rmSync(dir,{recursive:true});console.log('PASS household: designs checked and replayed, one jar and two mirrors a base, older phones see plain towers ('+Math.round(r.pct*100)+'%)');
