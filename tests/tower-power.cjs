const assert=require('node:assert/strict');
require('../scripts/prepare-raid-engine.cjs');
const {field}=require('../functions/game');
const {RaidStore}=require('../vps/store.cjs');
const store=new RaidStore(':memory:');
const layout=field.spreadLayout([{k:'hq',lv:15,id:1},{k:'forge',lv:8,id:2},{k:'slingshot',lv:1,id:3}],0);
const tower=layout[2];
Object.assign(tower,{kit:[0,0,19,0],rangeLv:6});
const d={layout,field:{v:1,map:0,guards:[]},specVersion:1,kitVersion:1,honeyVersion:1,fieldVersion:1,res:{honey:500,veggie:0,syrup:0}};
const send=()=>store.uploadBase('owner',d,Date.now());
for(let i=6;i<=9;i++){
 tower.powerLv=i;send();
 const visitKey=store.player('owner').visitKey;
 const view=powerVersion=>store.visitBase('guest',{...d,visitKey,powerVersion}).layout[2];
 assert.equal(view(2).powerLv,i);assert.equal(view(1).powerLv,6);
 assert.equal(field.kitStats(tower.kit,true,8,view(2)).power,field.kitStats(tower.kit,true,8).power*(1+.1*(i-1)));
}
tower.powerLv=10;assert.throws(send);tower.powerLv=9;tower.rangeLv=7;assert.throws(send);
tower.rangeLv=6;layout[1].lv=7;assert.throws(send);
console.log('PASS power 7-9, legacy snapshot, range and forge caps');
