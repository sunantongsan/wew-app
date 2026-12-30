'use strict';
const assert=require('node:assert/strict');
require('../scripts/prepare-raid-engine.cjs');
const {field,replay}=require('../functions/game');
for(const [map,size] of [[0,64],[5,90],[0,64]]){
 field.setField(map);
 for(const [kind,lo,hi] of [['toast',.35,.6],['durian',.18,.3],['watermelon',.25,.45]]){
  assert.equal(field.artillerySpec({lv:1,mortarAmmo:kind},2).range,size*lo);
  assert.equal(field.artillerySpec({lv:20,mortarAmmo:kind},2).range,size*hi);
  assert.equal(field.artillerySpec({lv:20,mortarAmmo:kind},1).range,{toast:20,durian:10,watermelon:15}[kind]);
 }
}
const list=[{k:'mortar',id:4,lv:1},{k:'mortar',id:5,lv:6},{k:'hq',id:3,lv:15},{k:'mortar',id:1,lv:6},{k:'mortar',id:2,lv:6}];
const old=structuredClone(list);assert.deepEqual(field.artilleryActiveLayout(list).map(b=>b.id),[3,1,2]);assert.deepEqual(list,old);
const f=require('./fixtures/field-battles.json')[0],battle=structuredClone(f.battle);battle.artilleryVersion=2;battle.buildings=field.artilleryActiveLayout(battle.buildings);
const ticks=200;
assert.deepEqual(replay(battle,[],ticks,ticks*50+1000),replay(battle,[],ticks,ticks*50+1000));
console.log('PASS artillery v2 map-dependent reach/cache, legacy profiles, deterministic replay, stable cap and preserved base');
