const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
require('../scripts/prepare-raid-engine.cjs');
const {replay} = require('../functions/game');

const ctx = vm.createContext({ART:{buildings:{}, turrets:{}, walls:{}}, MAP:40, TEST:false,
  clamp:(v,a,b)=>Math.max(a,Math.min(b,v)), now:()=>1000});
for (const key of ['sfx','burst','buzz','crashFx','impactFx','meleeFx','muzzleFx']) ctx[key]=()=>{};
for (const name of ['02-data','03-home','04-battle'])
  vm.runInContext(fs.readFileSync('src/'+name+'.js','utf8'),ctx);
const buildings=[{id:1,k:'hq',lv:1,x:22,y:22},{id:2,k:'slingshot',lv:1,x:12,y:12},
  ...[0,1,2,3].map((n)=>({id:n+3,k:'wall',lv:1,x:10+n,y:10}))];
const base={buildings,cats:[],army:{fork:2},heroes:{},loot:{honey:0,veggie:0,syrup:0},
  startedAt:1000,seed:123,commandVersion:1};
function start(key,rank=1) {
  ctx.D={buildings:[],army:{}};
  ctx.startRaid(1,{...base,aids:[{key,rank}]});
}
start('balm',3);
assert(ctx.castAid('balm',8,8));
const troop={kind:'fork',side:'duck',x:8,y:8,hp:10,max:100};
ctx.troopAid(troop,1);
assert.equal(troop.hp,16.5);
ctx.tickAid(7);ctx.troopAid(troop,1);assert.equal(troop.hp,16.5);
start('pepper');ctx.castAid('pepper',8,8);ctx.troopAid(troop,.05);
assert.equal(troop.peppered,true);ctx.step(troop,12,8,1,1);assert.equal(troop.x,9.4);
start('decoy',2);ctx.castAid('decoy',14,13);
const decoy=ctx.R.aidZones[0];assert.equal(decoy.hp,500);
const tower=ctx.R.buildings[1];tower.aim=0;
ctx.turretTick(tower,.05);assert.equal(ctx.R.shots[0].target,decoy);
ctx.damage(decoy,500,tower);assert(decoy.dead);ctx.tickAid(.05);assert.equal(ctx.R.aidZones.length,0);
start('ice');assert(!ctx.castAid('ice',2,2));assert(ctx.castAid('ice',12.5,12.5));
assert(!ctx.castAid('ice',12.5,12.5));assert.equal(ctx.R.buildings[1].frozenUntil,2);
start('crackers');ctx.castAid('crackers',11.5,10.5);
assert.deepEqual(Array.from(ctx.R.buildings,b=>b.dead),[false,false,true,true,true,false]);
start('cola');ctx.castAid('cola',11.5,10.5);
Object.assign(troop,{x:11.5,y:9.5});ctx.troopAid(troop,.05);
assert(troop.cola);assert(ctx.jumpAidWall(troop,ctx.R.buildings[3]));
ctx.tickAid(6.1);ctx.advanceAidJump(troop,.5);
assert.equal(troop.y,11.5);assert.equal(troop.jump,null);
const ticket={...base,aids:[{key:'ice',rank:1},{key:'crackers',rank:2}]};
const events=[{aid:'ice',t:0,x:12.5,y:12.5},{aid:'crackers',t:0,x:11.5,y:10.5}];
assert.deepEqual(replay(ticket,events,10,600),replay(ticket,events,10,600));
assert.throws(()=>replay(ticket,[events[0],events[0]],10,600),/aid/);
assert.throws(()=>replay(base,events,10,600),/aid/);
console.log('PASS six battle item effects, jump landing, target validation, two-slot replay and old tickets');
