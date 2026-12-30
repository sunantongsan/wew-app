'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
require('../scripts/prepare-raid-engine.cjs');
const {field,game,replay}=require('../functions/game'),{RaidStore}=require('../vps/store.cjs'),{bot}=require('../functions/bots');
const fixture=require('./fixtures/field-battles.json');
for(const kind of ['toast','durian','watermelon']){
 const p=field.artillerySpec({lv:1,mortarAmmo:kind},1);assert.equal(p.range,{toast:12,durian:6,watermelon:9}[kind]);assert.equal(p.dmg,{toast:30,durian:75,watermelon:42}[kind]);assert.equal(p.splash,{toast:2,durian:1.6,watermelon:3.2}[kind]);
 assert.equal(field.artillerySpec({lv:20,mortarAmmo:kind},1).range,{toast:20,durian:10,watermelon:15}[kind]);
 assert.equal(field.artillerySpec({lv:1,mortarAmmo:kind},1),p);
}
const f=fixture[0],battle=structuredClone(f.battle);
const ticks=f.ticks??Math.max(...f.events.map(e=>e.t))+20;
const base=replay(battle,f.events,ticks, ticks*50+1000);
for(const b of battle.buildings)if(b.k==='mortar')b.mortarAmmo='durian';
assert.deepEqual(replay(battle,f.events,ticks,ticks*50+1000),base,'legacy ticket ignores new ammo field');
for(const kind of ['toast','durian','watermelon']){
 battle.artilleryVersion=1;for(const b of battle.buildings)if(b.k==='mortar')b.mortarAmmo=kind;
 assert.deepEqual(replay(battle,f.events,ticks,ticks*50+1000),replay(battle,f.events,ticks,ticks*50+1000));
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'artillery-qa-')),db=new RaidStore(path.join(dir,'db.sqlite')),t=Date.now(),flags={guardVersion:1,allianceVersion:1,carrotVersion:2,fitnessVersion:2,commandVersion:1,fieldVersion:1,landVersion:2,honeyVersion:1,jarVersion:1,kitVersion:1,specVersion:1,powerVersion:2,towerVersion:1,houseVersion:1,assemblyVersion:1};
try{
 let l=bot(304,t).layout.filter(b=>!field.B[b.k].retired);const seen={};l=field.spreadLayout(l.map(b=>({...b,lv:Math.min(b.lv,field.bMaxLv(b.k,15))})).filter(b=>(field.B[b.k].unlock||1)<=15&&(seen[b.k]=(seen[b.k]||0)+1)<=field.maxCount(b.k,15)),5);
 const mortar=l.filter(b=>b.k==='mortar').sort((a,b)=>b.lv-a.lv||a.id-b.id)[0];assert(mortar);
 const layout={...flags,layout:l,field:{v:1,map:5,guards:field.defaultPosts(5,15)},res:{honey:12345678,veggie:0,syrup:0},seq:0,name:'synthetic artillery QA'};
 db.uploadBase('defender',{...layout},t);db.uploadBase('attacker',layout,t);
 const modified=structuredClone(layout);modified.artilleryVersion=1;modified.layout.find(b=>b.id===mortar.id).mortarAmmo='durian';
 db.uploadBase('defender',modified,t);
 assert.equal(db.player('defender').layout.find(b=>b.id===mortar.id).mortarAmmo,'durian');
 assert.equal(db.player('defender').layout.find(b=>b.id===mortar.id).lv,mortar.lv);
 const invalid=structuredClone(modified);invalid.layout.find(b=>b.id===mortar.id).mortarAmmo='__proto__';assert.throws(()=>db.uploadBase('defender',invalid,t));
 db.uploadBase('defender',layout,t);assert.equal(db.player('defender').layout.find(b=>b.id===mortar.id).mortarAmmo,'durian','legacy sync preserves saved ammo');
 db.sql('UPDATE players SET online=0 WHERE id=?').run('defender');
 const req={...flags,army:{fork:1},fitness:{},nonce:'local-artillery',target:'defender',artilleryVersion:1};
 const a=db.startAttack('attacker',req,t);assert.equal(a.battle.artilleryVersion,1);
 assert.equal(a.battle.buildings.find(b=>b.id===mortar.id).mortarAmmo,'durian');assert.throws(()=>db.finishAttack('attacker',{id:a.id,events:[],ticks:0,assemblyVersion:1},t));
 assert.deepEqual(db.finishAttack('attacker',{id:a.id,events:[],ticks:0,assemblyVersion:1,artilleryVersion:1},t),{pending:true});
 console.log('PASS artillery types and cache, deterministic replay and legacy replay parity, whitelist, old sync retention, versioned peer ticket and completion gate');
}finally{db.db.close();fs.rmSync(dir,{recursive:true,force:true});}
