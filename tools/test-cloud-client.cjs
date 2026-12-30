const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||'src/game.html','utf8');
const fragment=html.slice(html.indexOf('/* Optional cloud backup:'), html.indexOf('function oldPotDuckCard()'));
assert(fragment.includes('function cloudPersist'));
const storage=new Map(),town={v:4,gems:50,coins:100,b:[{t:'hall'}]};
let ctx, response,failWrite=false, last='';
const cloud={
 available:()=>true,invoke(id,act,snap,rev){last=act;const r=response(act,snap,rev);queueMicrotask(()=>ctx.onDuckCloud(id,JSON.stringify(r)))},
 signOut(){},reloadTown(){}
};
ctx=vm.createContext({window:{DuckCloud:cloud},webPublic:false,S:town,home:null,KEY:'town',open:'',L:(a,b)=>b,now:()=>Date.now(),setTimeout,clearTimeout,setInterval(){},document:{hidden:false},toast(){},hud(){},save(){},setSheet(){},say(){},localStorage:{getItem:k=>storage.get(k)||null,setItem(k,v){if(failWrite)throw Error('quota');storage.set(k,v)},},fresh:()=>({})});
vm.runInContext(fragment+'\nwindow.test={cloudLink,cloudBackup,cloudPersist,cloudCard,cloudSignOut,cloudCall,getState:()=>({cloudAuto,cloudRemote,cloudError})};',ctx);
ctx.onDuckCloud=ctx.window.onDuckCloud;const t=ctx.window.test;
(async()=>{
 response=()=>({owner:'user-a',revision:1,snapshot:{...town,gems:150},reward:true});
 await t.cloudLink();assert.equal(town.gems,150);assert.equal(town.accountLinkReward,true);assert.equal(JSON.parse(storage.get('town')).gems,150);
 response=()=>({owner:'user-a',revision:1,snapshot:{...town},reward:false}); await t.cloudLink();assert.equal(town.gems,150);
 response=(action,snap,rev)=>{assert.equal(action,'backup');assert.equal(rev,1);assert.equal(JSON.parse(snap).cloudLink.uid,'user-a');return {owner:'user-a',revision:2,snapshot:town,reward:false}};
 await t.cloudBackup();assert.equal(town.cloudLink.rev,2);assert.equal(town.gems,150);
 response=()=>({owner:'user-a',revision:3,conflict:true,snapshot:{gems:200,b:[{t:'hall'}]}});await t.cloudBackup();assert.equal(town.gems,150);assert(t.getState().cloudRemote);assert.equal(t.getState().cloudAuto,false);
 // A failed durable write never displays the reward or overwrites its local receipt.
 const t2={gems:40,b:[{t:'hall'}]};failWrite=true;assert.throws(()=>t.cloudPersist(t2,{uid:'u',rev:1},true));assert.equal(t2.gems,40);assert.equal(t2.accountLinkReward,undefined);failWrite=false;
 // No Google/native interface means guest mode remains independent.
 ctx.webPublic=true;assert.equal(t.cloudCard(),'');await assert.rejects(t.cloudCall('read',null));
 console.log('Duck Village cloud client: reward, retry, CAS, failed local write, and guest checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});
