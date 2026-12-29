const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync('src/game.html','utf8');
const grab=(a,b)=>{const start=src.indexOf(a),end=src.indexOf(b,start);assert(start>=0&&end>start);return src.slice(start,end)};
const migrated=grab('window.onLegacyPotDuck=function(raw){','const count=t=>');
const checks=[];
const old=JSON.stringify({level:49,stars:{1:3,2:2,3:1},sound:false,pot:'gold',pots:['silver','gold'],spent:3,bonus:5,outfit:'chef',outfits:['chef']});
const make=(seed,fail=false)=>{const storage={'potduck.v1':old,'duckVillage1':JSON.stringify(seed)};const ctx={S:structuredClone(seed),home:null,KEY:'duckVillage1',window:{},L:(th,en)=>en,hud(){},toast(){},localStorage:{getItem:k=>storage[k]??null,setItem(k,v){if(fail)throw Error('storage failed');storage[k]=v;}}};vm.createContext(ctx);vm.runInContext(migrated,ctx);return {ctx,storage}};
function run(name,f){f();checks.push(name)}
const initial={coins:80,gems:50,net:{id:'existing'},b:[{id:1,t:'hall',lv:3}],receipts:['past']};
let {ctx,storage}=make(initial);
run('valid old save migrates once',()=>{assert.equal(ctx.window.onLegacyPotDuck(old),true);assert.equal(ctx.S.coins,380);assert.equal(ctx.S.gems,150);assert.equal(ctx.S.legacyPotDuck.level,49);assert.equal(ctx.S.legacyPotDuck.stars,6);assert.equal(ctx.S.legacyPotDuck.pots.length,2)});
run('old save byte-for-byte unchanged',()=>assert.equal(storage['potduck.v1'],old));
run('existing town and receipts unchanged',()=>{assert.deepEqual(JSON.parse(storage.duckVillage1).b,initial.b);assert.deepEqual(ctx.S.receipts,initial.receipts);assert.deepEqual(ctx.S.net,initial.net)});
run('duplicate callback does not add gift',()=>{const before=storage.duckVillage1;assert.equal(ctx.window.onLegacyPotDuck(old),true);assert.equal(storage.duckVillage1,before)});
run('reload does not add gift',()=>{const c=make(JSON.parse(storage.duckVillage1));assert.equal(c.ctx.window.onLegacyPotDuck(old),true);assert.equal(c.ctx.S.gems,150)});
run('fresh user receives no legacy gift',()=>{const c=make(initial);assert.equal(c.ctx.window.onLegacyPotDuck(null),false);assert.equal(c.ctx.S.gems,50)});
run('corrupt legacy save handled without touching new save',()=>{const c=make(initial);assert.equal(c.ctx.window.onLegacyPotDuck('{broken'),false);assert.equal(c.ctx.S.gems,50)});
run('failed persistent write rolls back reward',()=>{const c=make(initial,true);assert.equal(c.ctx.window.onLegacyPotDuck(old),false);assert.equal(c.ctx.S.gems,50);assert.equal(c.ctx.S.coins,80);assert.equal(c.ctx.S.legacyPotDuck,undefined)});
run('visiting neighbour does not modify neighbour state',()=>{const c=make(initial);c.ctx.home=c.ctx.S;c.ctx.S={coins:9999,gems:9999};assert.equal(c.ctx.window.onLegacyPotDuck(old),true);assert.equal(c.ctx.S.gems,9999);assert.equal(c.ctx.home.gems,150)});
console.log(JSON.stringify({passed:checks.length,checks},null,2))
