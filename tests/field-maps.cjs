// Phones on the big-map patch and older ones share one server: each side only meets battles it can play.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {replay,field,lockFor}=require('../functions/game'),{bot}=require('../functions/bots'),{RaidStore}=require('../vps/store.cjs');
for(const b of JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/field-battles.json')))){
  const r=replay(b.battle,b.events,b.ticks,1e9);
  assert.equal(r.pct,b.pct);assert.equal(r.stars,b.stars);assert.deepEqual(r.taken,b.taken);assert.equal(JSON.stringify(r.guardsLost),JSON.stringify(b.lost));
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'field-')),s=new RaidStore(path.join(dir,'r.sqlite'));let t=1e12;
const old=bot(300,t).layout.map(({id,k,x,y,lv})=>({id,k,x,y,lv})),res={honey:1000,veggie:1000,syrup:0},hq=old.find(b=>b.k==='hq').lv;
const moved=m=>({layout:field.spreadLayout(old,m),field:{v:1,map:m,guards:field.defaultPosts(m,hq)},res,seq:0,name:'new'});
for(const m of [0,1,2,3,5,6,7,8,4]) assert(s.uploadBase('moved',moved(m),t).medals===0);
s.uploadBase('old',{layout:old,res,seq:0,name:'old'},t);s.uploadBase('old2',{layout:old,res,seq:0,name:'old2'},t);s.uploadBase('new',moved(0),t);
assert.throws(()=>s.uploadBase('new',{...moved(0),field:{v:1,map:9,guards:[]}},t));
assert.throws(()=>s.uploadBase('new',{...moved(1),field:{v:1,map:0,guards:[]}},t),undefined,'buildings cannot stand in the river');
assert.throws(()=>s.uploadBase('new',{...moved(0),field:{v:1,map:0,guards:Array(9).fill({k:'fork',x:40,y:20})}},t));
t+=100000;
const both={guardVersion:1,allianceVersion:1,carrotVersion:2,fitnessVersion:2,commandVersion:1,army:{fork:2}},modern={...both,fieldVersion:1};
for(let i=0;i<8;i++){assert.notEqual(s.findOpponent('old',both,t).id,'moved');const o=s.findOpponent('new',modern,t);assert(o.field && field.FIELDS[o.field.map]);}
assert.throws(()=>s.startAttack('old',{...both,nonce:'a',target:'moved'},t),/เปิดเกมใหม่/);
const a=s.startAttack('old',{...both,nonce:'b',target:'old2'},t);assert.equal(a.battle.field,undefined);assert.equal(a.remaining,lockFor());
const b=s.startAttack('new',{...modern,nonce:'c',target:'moved'},t);assert.equal(b.battle.field.map,4);assert.equal(b.remaining,lockFor({map:4}));
s.finishAttack('new',{id:b.id,events:[],ticks:20},t+5000);const job=s.nextJob();const battle=JSON.parse(job.battle),input=JSON.parse(job.input);
s.apply(b.id,replay(battle,input.events,input.ticks,5000),t+5000);assert.equal(s.finishAttack('new',{id:b.id},t+6000).stars,0);
const key=s.sql("SELECT json_extract(state,'$.visitKey') k FROM players WHERE id='moved'").get().k;
assert.throws(()=>s.visitBase('old',{...both,visitKey:key}),/เปิดเกมใหม่/);assert.equal(s.visitBase('new',{...modern,visitKey:key}).field.map,4);
s.db.close();fs.rmSync(dir,{recursive:true});
console.log('PASS big maps: recorded battles replay exactly, and old phones keep their own battles');
