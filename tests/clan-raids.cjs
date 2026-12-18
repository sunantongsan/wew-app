const assert=require('node:assert/strict'),{RaidStore}=require('../vps/store.cjs'),{bot,BOT_COUNT}=require('../functions/bots');
const s=new RaidStore(':memory:'),t=Date.now();
assert.equal(s.seed(t),BOT_COUNT);assert.equal(s.seed(t),0);
function add(id,hq){s.put(id,{...bot(399+hq,t),name:id,isBot:false,onlineUntil:t-1000});}
for(let h=1;h<=15;h++){
  let uid='level'+h;add(uid,h);let seen=new Set();
  for(let j=0;j<25;j++){
    let p=s.findOpponent(uid,{botsOnly:true,fieldVersion:1,honeyVersion:1},t);
    assert.ok(Math.abs(p.hq-h)<=4 && p.layout.length);seen.add(p.id);
  }
  assert.equal(seen.size,25);
}
add('A',7);add('B',11);add('C',12);add('D',7);
const [a,b]=s.allianceList('A',{},t).list;
for(let [uid,group] of [['A',a],['D',a],['B',b],['C',b]])s.allianceJoin(uid,{id:group.id},t);
assert(!s.allianceList('A',{rivals:true},t).list.some(g=>g.id===a.id));
const member=n=>s.allianceInfo('A',{id:b.id},t).info.members.find(m=>m.name===n);
const pick={rivalId:b.id,rivalKey:member('B').id,fieldVersion:1,honeyVersion:1};
assert.equal(member('B').raidStatus,'ready');assert.equal(member('C').raidStatus,'level');
assert.equal(s.findOpponent('A',pick,t).id,'B');
assert.throws(()=>s.findOpponent('A',{...pick,rivalKey:member('C').id},t),/4/);
assert.throws(()=>s.findOpponent('A',{...pick,rivalId:a.id},t));
assert.throws(()=>s.startAttack('A',{nonce:'n',target:'C',guardVersion:1,allianceVersion:1},t),/4/);
s.put('B',{...s.player('B'),shieldUntil:t+9000});
assert.equal(member('B').raidStatus,'busy');assert.throws(()=>s.findOpponent('A',pick,t));
s.allianceLeave('B',{},t+10000);
assert.throws(()=>s.startAttack('A',{nonce:'gone',target:'B',rivalId:b.id},t+10001),/สมาชิก/);
console.log('PASS 15 HQ bands, 375 distinct-per-player draws, clan scouting, eligibility and revalidation');
