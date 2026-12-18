'use strict';
// Troop requests, donations, helper ducks, roles, join rules, nest battles and matchmaking rules.
const assert=require('node:assert');
const {RaidStore}=require('../vps/store.cjs');
const {bot}=require('../functions/bots');
const {game}=require('../functions/game');
const store=new RaidStore(':memory:'); store.seed(Date.now());
let t=Date.parse('2026-12-16T05:00:00Z');
function player(i,hq,nest){const b=bot(400+(hq-1),t);
  const layout=nest?b.layout.concat([{id:9999,k:'alliance',x:0,y:0,lv:nest}]):b.layout;
  store.put('u'+i,{...b,layout,isBot:false,name:'ผู้เล่น'+i,medals:0,onlineUntil:t-1000,shieldUntil:0,lockedUntil:0});}
for(let i=1;i<=8;i++) player(i,7,2);
const a=store.allianceCreate('u1',{name:'ทดสอบทหาร',badge:1},t).alliance;
assert.equal(a.nest.cap,15); assert.equal(a.level,1);
store.allianceJoin('u2',{id:a.id},t); store.allianceJoin('u3',{id:a.id},t);
// request and donate
let v=store.allianceRequest('u2',{},t).alliance;
const card=v.chat.find(c=>c.kind==='request'); assert(card && card.req.open && card.req.cap===15);
assert.throws(()=>store.allianceRequest('u2',{},t+1000),/10 นาที/);
const kinds=Object.keys(game.U).filter(k=>!game.U[k].hero&&!game.U[k].hidden&&(game.U[k].unlock||1)<=game.limits(store.player('u1').layout).yard);
const small=kinds.find(k=>game.U[k].space===1);
assert.throws(()=>store.allianceDonate('u2',{req:card.req.id,k:small},t),/ตัวเอง/);
for(let i=0;i<5;i++) store.allianceDonate('u1',{req:card.req.id,k:small,rank:9},t+i);
assert.throws(()=>store.allianceDonate('u1',{req:card.req.id,k:small},t),/ครบ 5/);
assert.throws(()=>store.allianceDonate('u1',{req:card.req.id,k:'h_colonel'},t),/ชนิดนี้/);
let nest=store.nestOf('u2'); assert.equal(nest.troops.length,5); assert(nest.troops.every(u=>u.rank<=5));
// helper ducks answer within a minute
v=store.allianceState('u2',{},t+80000).alliance;
const after=v.chat.find(c=>c.kind==='request');
assert(after.req.got>5,'helpers donated: '+after.req.got);
nest=store.nestOf('u2'); assert(nest.troops.reduce((n,u)=>n+game.U[u.k].space,0)<=15);
const me2=v.members.find(m=>m.id==='me'); assert(me2.received>=5);
assert(v.members.find(m=>m.name==='ผู้เล่น1').donated===5);
// battle tickets carry the nest; online replay settles it
const army={}; army[small]=10;
store.put('u4',{...store.player('u4'),onlineUntil:t-1});
assert.throws(()=>store.startAttack('u2',{nonce:'n1',target:'u3',army,guardVersion:1},t+90000),/พันธมิตร/);
// u3 has its own nest guards
const r3=store.allianceRequest('u3',{},t+90000);
const req3=r3.alliance.chat.filter(c=>c.kind==='request').pop().req.id;
for(let i=0;i<3;i++) store.allianceDonate('u1',{req:req3,k:small},t+90001+i);
assert.throws(()=>store.startAttack('u2',{nonce:'friendly',target:'u3',army,guardVersion:1,allianceVersion:1},t+90100),/พันธมิตรเดียวกัน/);
// Fight a different clan whose defender has the same reinforcements.
const enemy=store.allianceList('u4',{},t).list.find(c=>c.id!==a.id);
store.allianceJoin('u4',{id:enemy.id},t);
store.allianceJoin('u7',{id:enemy.id},t);
const req4=store.allianceRequest('u4',{},t+90000).alliance.requests[0].req.id;
for(let i=0;i<3;i++) store.allianceDonate('u7',{req:req4,k:small},t+90001+i);
const tk=store.startAttack('u2',{nonce:'n2',rivalId:enemy.id,target:'u4',army,guardVersion:1,allianceVersion:1,commandVersion:1},t+90100);
assert(tk.battle.ally.length===store.nestOf('u2').troops.length && tk.battle.nestGuards.length>=3);
assert(tk.battle.buildings.some(b=>b.k==='alliance'));
// replay: deploy ally + a few troops at the edge, run to end
const {replay}=require('../functions/game');
const base=tk.battle, events=[{t:1,ally:1,x:38.5,y:38.5},{t:2,k:small,x:38.5,y:37.5},{t:3,k:small,x:37.5,y:38.5}];
const sim=replay(base,events,2400,2400*50+5000);
assert.equal(sim.allyUsed,true); assert(Array.isArray(sim.guardsLost));
store.allianceSettle('u2','u4',base,sim);
assert.equal(store.nestOf('u2').troops.length,0,'used ally troops leave the nest');
assert.equal(store.nestOf('u4').troops.length,3-sim.guardsLost.length);
// determinism: same input, same verdict
const sim2=replay(base,events,2400,2400*50+5000);
assert.deepStrictEqual(sim2,sim);
// roles, kick, settings, join requests
const k2=store.allianceState('u1',{},t).alliance.members.find(m=>m.name==='ผู้เล่น2').id;
store.allianceRole('u1',{who:k2,role:'co'},t);
const k3=store.allianceState('u1',{},t).alliance.members.find(m=>m.name==='ผู้เล่น3').id;
store.allianceRole('u2',{who:k3,role:'elder'},t);
assert.throws(()=>store.allianceRole('u2',{who:k3,role:'co'},t),/ไม่ได้/);
assert.throws(()=>store.allianceKick('u3',{who:k2},t),/ไม่ได้/);
store.allianceSettings('u2',{type:'request',minHq:5,desc:3},t);
v=store.allianceState('u1',{},t).alliance; assert.equal(v.type,'request'); assert.equal(v.minHq,5); assert.equal(v.desc,3);
assert.deepEqual(store.allianceJoin('u5',{id:a.id},t),{asked:true});
const jr=store.allianceState('u3',{},t).alliance.chat.find(c=>c.kind==='joinreq');
assert(jr.pending);
store.allianceAccept('u3',{who:jr.who,ok:true},t);
assert(store.allianceMine('u5'));
store.allianceKick('u3',{who:store.allianceState('u3',{},t).alliance.members.find(m=>m.name==='ผู้เล่น5').id},t);
assert(!store.allianceMine('u5'));
store.allianceSettings('u1',{type:'closed'},t);
assert.throws(()=>store.allianceJoin('u6',{id:a.id},t),/ปิดรับ/);
// leader leaves: highest role takes over
store.allianceLeave('u1',{},t); assert.equal(store.allianceMine('u2').role,'leader');
// a week away: no longer offered in matchmaking
player(20,7,0); store.put('u20',{...store.player('u20'),onlineUntil:t-8*86400000});
for(let i=0;i<60;i++){ const o=store.findOpponent('u4',{skip:[]},t+200000); assert.notEqual(o.id,'u20'); }
// old clients never see the nest
store.put('u3',{...store.player('u3'),visitKey:'a'.repeat(32)});
const visit=store.visitBase('u4',{visitKey:'a'.repeat(32)});
assert(!visit.layout.some(b=>b.k==='alliance'));
console.log('alliance troops PASS');
