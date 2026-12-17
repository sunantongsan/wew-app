'use strict';
// Alliance rules: HQ 3 gate, 10 members, helper ducks about half and leaving as players join, preset chat only.
const assert=require('node:assert');
const {RaidStore}=require('../vps/store.cjs');
const {bot}=require('../functions/bots');
const store=new RaidStore(':memory:'); store.seed(Date.now());
let t=Date.parse('2026-12-16T05:00:00Z');
function player(i,hq){const b=bot(400+(hq-1),t); store.put('u'+i,{...b,isBot:false,name:'ผู้เล่น'+i,medals:0,onlineUntil:t+90000,shieldUntil:0,lockedUntil:0});}
player(0,2);
assert.throws(()=>store.allianceList('u0',{},t),/เลเวล 3/);
for(let i=1;i<=12;i++) player(i,5);
const list=store.allianceList('u1',{},t).list;
assert(list.length>=12,'starters listed');
const view=store.allianceJoin('u1',{id:list[0].id},t).alliance;
const bots=view.members.filter(m=>m.id!=='me').length;
assert.equal(bots,5,'5 helper ducks with one player');
assert(!JSON.stringify(view).match(/bot|บอท/i),'no bot label reaches the client');
for(let i=2;i<=6;i++){ const v=store.allianceJoin('u'+i,{id:view.id},t+i).alliance; assert(v.members.length<=10); }
let v=store.allianceState('u1',{},t+10).alliance; assert.equal(v.members.length,6+0,'6 players, helpers gone'); 
for(let i=7;i<=10;i++) store.allianceJoin('u'+i,{id:view.id},t+i);
assert.throws(()=>store.allianceJoin('u11',{id:view.id},t),/เต็ม/);
assert.equal(store.allianceState('u1',{},t).alliance.members.length,10);
store.allianceLeave('u10',{},t+20); store.allianceLeave('u9',{},t+20); store.allianceLeave('u8',{},t+20); store.allianceLeave('u7',{},t+20); store.allianceLeave('u6',{},t+20);
assert.equal(store.allianceState('u1',{},t+21).alliance.members.length,6,'helper returns when players leave');
assert.throws(()=>store.allianceChat('u1',{msg:99},t+30),/ไม่ถูกต้อง/);
assert.throws(()=>store.allianceChat('u1',{msg:'สวัสดี'},t+30),/ไม่ถูกต้อง/);
store.allianceChat('u1',{msg:3},t+30);
assert.throws(()=>store.allianceChat('u1',{msg:3},t+31),/ถี่/);
// typed chat: stored as text, cleaned, filtered; helper ducks answer some lines later with a preset
assert.throws(()=>store.allianceChat('u1',{text:'   '},t+40),/ไม่ถูกต้อง/);
assert.throws(()=>store.allianceChat('u1',{text:'ควย'},t+40),/ไม่ถูกต้อง/,'a line that is only profanity is refused');
let tc=store.allianceChat('u1',{text:'  สวัสดีทุกคน\nเย็ดเข้ ไปเว็บ www.bad.com โทร 081-234-5678 <b>hi</b>  '},t+6000).alliance;
let mineLine=tc.chat.filter(m=>m.mine&&m.text).pop();
assert(mineLine && mineLine.text.startsWith('สวัสดีทุกคน ') && !/เย็ด|bad\.com|5678/.test(mineLine.text) && mineLine.text.includes('<b>hi</b>'),'cleaned: '+(mineLine&&mineLine.text));
assert(typeof mineLine.who==='string' && mineLine.who.length===10,'opaque sender id for hiding');
assert.equal(store.allianceChat('u1',{text:'ก'.repeat(300)},t+9000).alliance.chat.filter(m=>m.mine&&m.text).pop().text.length,120);
assert(!JSON.stringify(tc).match(/bot|บอท|reply/i),'no helper marker reaches the client');
let answered=0, total=0, tt=t+60000;
for(let k=0;k<40;k++){
  tt+=200000; const before=store.allianceState('u1',{},tt).alliance.seq;
  store.allianceChat('u1',{text:'บุกฐานแมวกันไหม'},tt); total++;
  const after=store.allianceState('u1',{},tt+90000).alliance, extra=after.chat.filter(m=>m.seq>before+1 && m.kind==='msg' && !m.mine && !m.text);
  if(extra.length){ answered++; assert(extra.every(m=>[4,1,2].includes(m.msg) || m.at<tt),'attack reply fits: '+extra.map(m=>m.msg)); assert(extra.some(m=>m.at>=tt+12000)); }
}
assert(answered>5 && answered<total,'helpers answer some, not all: '+answered+'/'+total);
const other=store.allianceState('u2',{},tt+100000).alliance.chat.filter(m=>m.text).pop();
assert.equal(other.text,'บุกฐานแมวกันไหม','other members see the typed line');
assert.equal(store.allianceReport('u2',{seq:other.seq},tt+100000).reported,true);
assert.throws(()=>store.allianceReport('u1',{seq:other.seq},tt+100000),/ตัวเอง/);
assert.throws(()=>store.allianceReport('u2',{seq:999999},tt+100000),/ไม่พบ/);
const c=store.allianceCreate('u11',{name:'ทีมทดสอบ',badge:2},t).alliance;
assert.equal(c.role,'leader'); assert.equal(c.members.length,6);
// a day of helper activity plus raid stars
v=store.allianceState('u11',{},t+10*3600000).alliance;
assert(v.chat.some(m=>m.kind==='msg'),'helpers chat');
assert(v.mission.stars>0 && v.mission.stars<v.mission.goal,'helpers help but do not finish alone: '+v.mission.stars+'/'+v.mission.goal);
for(let k=0;k<20;k++) store.allianceStars('u11',{stars:3},t+10*3600000);
v=store.allianceState('u11',{},t+10*3600000).alliance; assert(v.mission.done);
const r=store.allianceClaim('u11',{},t+10*3600000); assert(r.reward.honey>0);
assert.throws(()=>store.allianceClaim('u11',{},t+10*3600000),/แล้ว/);
store.allianceLeave('u11',{},t+11*3600000);
assert(!store.allianceList('u11',{q:'ทีมทดสอบ'},t).list.length,'empty player alliance removed');
const info=store.allianceInfo('u12',{id:view.id},t).info;
assert.equal(info.chat.length,0); assert.equal(info.mine,false); assert(info.members.length>=6);
assert.throws(()=>store.allianceInfo('u12',{id:'nope'},t),/ไม่พบ/);
console.log('alliances PASS');
