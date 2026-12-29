const { chromium } = require('playwright');
const http = require('http'),fs=require('fs'),assert=require('assert');
const path='app/src/main/assets/index.html';
const html=fs.readFileSync(path,'utf8');
const server=http.createServer((req,res)=>{res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(html);});
(async()=>{await new Promise(r=>server.listen(8765,'127.0.0.1',r));
const browser=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage'],headless:true});
const c=await browser.newContext({viewport:{width:1080,height:1920},deviceScaleFactor:1,locale:'en-US',isMobile:true,hasTouch:true});
const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.stack||e.message));await p.route('**/rest/v1/**',r=>r.abort());
await p.goto('http://127.0.0.1:8765/');await p.waitForFunction(()=>document.querySelector('#say')&&!document.querySelector('#say').classList.contains('hide'));
await p.screenshot({path:'release/screenshots/new-intro-en.png'});
await p.locator('#say button').first().click();await p.locator('#say button').first().click();
await p.waitForTimeout(300);await p.evaluate(()=>{save()});let initial=await p.evaluate(()=>JSON.parse(localStorage.getItem('duckVillage1')));assert.equal(initial.intro,1);
const old={level:49,stars:{1:3,2:2,3:1},sound:false,pot:'gold',pots:['silver','gold'],spent:3,bonus:5,outfit:'chef',outfits:['chef']};const raw=JSON.stringify(old);
await p.evaluate(raw=>localStorage.setItem('potduck.v1',raw),raw);
assert.equal(await p.evaluate(raw=>onLegacyPotDuck(raw),raw),true);
let migrated=await p.evaluate(()=>JSON.parse(localStorage.getItem('duckVillage1')));assert.equal(migrated.coins,initial.coins+300);assert.equal(migrated.gems,initial.gems+100);assert.equal(migrated.legacyPotDuck.level,49);assert.equal(migrated.legacyPotDuck.stars,6);
assert.equal(await p.evaluate(raw=>onLegacyPotDuck(raw),raw),true);
assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('duckVillage1')).gems),migrated.gems);
assert.equal(await p.evaluate(()=>localStorage.getItem('potduck.v1')),raw);
await p.reload();await p.waitForFunction(()=>typeof onLegacyPotDuck==='function'&&typeof S==='object'&&S.legacyPotDuck);
await p.evaluate(raw=>onLegacyPotDuck(raw),raw);assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('duckVillage1')).gems),migrated.gems);
assert.equal(await p.evaluate(()=>localStorage.getItem('potduck.v1')),raw);
await p.evaluate(()=>setSheet());await p.waitForTimeout(150);assert((await p.locator('#sheet').innerText()).includes('Pot Duck history'));
await p.screenshot({path:'release/screenshots/migration-en.png'});await p.evaluate(()=>closeSheet());
const tests=await p.evaluate(()=>{
 const checks=[],chk=(n,v)=>{if(!v)throw Error(n);checks.push(n)};
 S.mute=1;
 // Construction + timed completion + save/reopen data.
 const prev=S.coins;quickBuild('mug');let m=S.b.find(b=>b.t==='mug');chk('build deducts and schedules',m&&m.w&&S.coins<prev);
 m.w.e=now()-1;works(now());chk('completion and population',has('mug')&&pop()>2);
 S.b[0].ready=1;let tax=S.coins;collect(S.b[0]);chk('tax collection',S.coins>=tax&&S.taxed);
 S.coins=10000;S.gems=5000;let startGem=S.gems;let startPass=S.pass;
 grant('gems_1000','test-123');chk('mock purchase adds gems',S.gems===startGem+1000);
 grant('gems_1000','test-123');chk('duplicate receipt ignored',S.gems===startGem+1000);
 grant('pass_7','test-456');chk('pass extends entitlement',S.pass>startPass&&vip());
 for(const [id,amount] of [['gems_5500',5500],['gems_12000',12000],['gems_26000',26000]]){
  const before=S.gems,t='test-'+id;grant(id,t);chk(id+' credits correct amount',S.gems===before+amount);grant(id,t);chk(id+' rejects duplicate receipt',S.gems===before+amount);
 }
 let passBefore=S.pass, gemBefore=S.gems;grant('pass_30','test-pass30');chk('30-day pass adds 30 days and 3000 gems',S.pass===passBefore+30*864e5&&S.gems===gemBefore+3000);
 let cBefore=S.coins;passBefore=S.pass;gemBefore=S.gems;grant('starter','test-starter');chk('starter adds 2000 gems, 3000 coins, 3 days',S.starter&&S.gems===gemBefore+2000&&S.coins===cBefore+3000&&S.pass===passBefore+3*864e5);
 grant('starter','test-starter');chk('starter duplicate receipt ignored',S.gems===gemBefore+2000&&S.coins===cBefore+3000);
 const stable=JSON.stringify({g:S.gems,c:S.coins,p:S.pass,r:S.receipts});grant('cockro_gold_5000','test-legacy');chk('legacy product is not consumed or granted incorrect currency',stable===JSON.stringify({g:S.gems,c:S.coins,p:S.pass,r:S.receipts}));
 onStoreMessage('cancel');onStoreMessage('pending');onStoreMessage('error');chk('cancel/pending/error leave entitlement unchanged',stable===JSON.stringify({g:S.gems,c:S.coins,p:S.pass,r:S.receipts}));
 chk('purchased receipt saved before finish',JSON.parse(localStorage.getItem(KEY)).receipts.includes('test-starter'));
 S.pass=0;const g0=S.gems;watching=()=>S.gems+=3;window.onAdResult('none');chk('no-fill/timeout gives no reward and clears request',S.gems===g0&&!watching);watching=()=>S.gems+=3;window.onAdResult('closed');chk('incomplete rewarded ad no reward',S.gems===g0);
 watching=()=>S.gems+=3;window.onAdResult('earned');chk('earned rewarded ad credits once',S.gems===g0+3);window.onAdResult('earned');chk('duplicate callback no extra reward',S.gems===g0+3);
 let g=gridOf('pw'),w=gridOf('wt');chk('utilities finite',g>=0&&w>=0);
 chk('all threat types',Object.keys(FOE).length===4);
 S.b[0].br=60;repair(S.b[0]);chk('repair clears damage',!S.b[0].br);
 chk('weather and sky data',typeof sky()==='string'&&Number.isFinite(hour()));
 chk('export destinations',LANDS.length===6);
 S.tour={n:0,gd:0,c:0};let gift=rollGift();chk('first tourist gift is rare',gift&&gift.k&&gift.k!=='coin'&&gift.k!=='gem'&&gift.n===1);
 S.tour=null;chk('quest chain exists',QUEST.length===46);
 save();return checks;
});console.log('PASS:',tests);console.log('page errors:',errs);assert.equal(errs.length,0);
await p.evaluate(()=>{S.lang=0;hud();setSheet()});await p.screenshot({path:'release/screenshots/migration-th.png'});
// Representative mid-game QA fixture; real renderer, no production data or user account.
const advanced=await p.evaluate(()=>{
 const checks=[],chk=(n,v)=>{if(!v)throw Error(n);checks.push(n)};
 closeSheet();$('#say').classList.add('hide');later.length=0;S.seen=Array.from(new Set([...S.seen,'t_gem','t_vid','t_x3']));S.mute=1;S.coins=25000;S.gems=300;S.q=31;S.intro=1;S.sold=1;S.isles=[1,2];S.guests=10;S.stock={corn:80,popcorn:40,berry:40,jam:40,pillow:40,snack:20};
 const types=['teapot','teapot','carton','carton','mug','mug','corn','corn','popcorn','market','battery','faucet','toaster','berry','jam','assist','books','guard','sling','yarn','sponge','washer','harbor','fountain'];
 for(const k of types){const l=freeLot();if(!l)throw Error('no free lot');const b={id:S.nid++,t:k,lv:1,ready:B[k].out?1:0,st:0,born:0,sq:0};seat(b,l);S.b.push(b)}
 syncDucks();S.tier=tierOf();S.q=QUEST.length-1;S.rest=99999;
 chk('population and utilities',pop()>40&&gridOf('pw')>14&&gridOf('wt')>14);
 chk('three islands available',isOpen(1)&&isOpen(2));chk('factories and market available',has('washer')&&has('market')&&has('jam'));
 chk('harbor and first market available',landOpen(0)&&!landOpen(1));
 S.ex.o[0]=null;const old=S.coins;sail(0);chk('cargo shipped',!!S.ex.ship);S.ex.ship.t1=now()-1;arrive('ship');chk('delivery paid',S.coins>old&&S.ex.n[0]>0&&!S.ex.ship);
 const win=S.wins.gull;startFight('gull');chk('combat started',!!att);hurt(att.hp+1);chk('combat win credited',S.wins.gull===win+1);finish();
 S.tour={n:0,at:now()-1,st:-1};newTour();chk('tour requests existing buildings',S.tour.w.every(k=>has(k)));S.tour=null;
 S.net.pend='mock-raid';const before=S.coins;settle({id:'mock-raid',state:'home',bag:{coin:17}});chk('neighbour settlement prevents duplicate',S.coins===before+17);settle({id:'mock-raid',state:'home',bag:{coin:17}});chk('duplicate neighbour settlement ignored',S.coins===before+17);
 S.net={got:[],new:0};S.lang=1;closeSheet();cam.x=S.b[0].x+180;cam.y=S.b[0].y;Z=.78;hud();save();return checks
});console.log('Advanced fixture PASS:',advanced);
for(const lang of ['en','th']){
 await p.evaluate(lang=>{S.lang=lang==='th'?0:1;closeSheet();$('#say').classList.add('hide');hud()},lang);await p.waitForTimeout(250);
 await p.screenshot({path:`release/screenshots/${lang}-01-city.png`});
 await p.evaluate(()=>{tab=0;buildSheet()});await p.screenshot({path:`release/screenshots/${lang}-02-build.png`});
 await p.evaluate(()=>{closeSheet();otab=1;orderSheet()});await p.screenshot({path:`release/screenshots/${lang}-03-trade.png`});
 await p.evaluate(()=>{closeSheet();tab=3;buildSheet()});await p.screenshot({path:`release/screenshots/${lang}-04-defense.png`});
}
// Test the first ×3 tutorial separately from viewport regression: a mid-game fixture has normally seen it.
await p.evaluate(()=>{closeSheet();$('#say').classList.add('hide');later.length=0;S.lang=1;S.seen=S.seen.filter(k=>k!=='t_x3');S.pass=0;S.boost=0;teachT=0;storyT=0;pend=0;teach()});
await p.locator('#say button').filter({hasText:'Turn on ×3'}).click();
assert(await p.evaluate(()=>S.boost>now()&&S.seen.includes('t_x3')),'first free boost tutorial works');
await p.evaluate(()=>{S.boost=0;save()});
// Exercise the first tourist dialog itself: a player can defer it without losing the visitor.
await p.evaluate(()=>{closeSheet();$('#say').classList.add('hide');later.length=0;storyT=0;pend=0;S.lang=1;S.tour={n:0,at:now()-1,st:-1};newTour();T9={p:'dock',q:0,t:0,g:[],l:null};tourTick(0)});
await p.locator('#say button').filter({hasText:'Later'}).click();
assert(await p.evaluate(()=>T9.p==='dock'&&T9.told&&$('#say').classList.contains('hide')),'deferring tourist preserves docked boat');
await p.locator('#tour').click();
assert(await p.evaluate(()=>T9.p==='meet'),'visitor can be welcomed later');
// Device-size/rotation checks use a saved city with the next tourist due later, so unrelated
// timed event dialogs cannot intercept the actual pointer clicks made by the layout test.
await p.evaluate(()=>{closeSheet();$('#say').classList.add('hide');later.length=0;T9=null;S.tour={n:1,at:now()+REST,st:-1};tourBar();S.lang=1;S.coins=132600;S.gems=26000;hud();save()});
const identity=await p.evaluate(()=>JSON.stringify([S.nid,S.legacyPotDuck,S.receipts,S.gems]));
for(const [width,height] of [[320,568],[360,640],[412,915],[568,320],[800,1280],[1280,800],[1024,600],[1080,1920]]){
 await p.setViewportSize({width,height});
 for(const lang of [1,0]){
  await p.evaluate(lang=>{S.lang=lang;closeSheet();$('#say').classList.add('hide');hud()},lang);
  await p.waitForTimeout(150);
  const layout=await p.evaluate(()=>{
   const inBounds=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1};
   const visible=e=>getComputedStyle(e).display!=='none';
   const els=[...document.querySelectorAll('#top .pill,#stock > *,#bar .big,#goal button,#boost')].filter(visible);
   return {canvas:cv.clientWidth===innerWidth&&cv.clientHeight===innerHeight,clipped:els.filter(e=>!inBounds(e)).map(e=>e.id||e.textContent),identity:JSON.stringify([S.nid,S.legacyPotDuck,S.receipts,S.gems])};
  });
  assert(layout.canvas,'canvas resize '+width+'x'+height);
  assert.deepEqual(layout.clipped,[],'HUD clipped '+width+'x'+height+' language '+lang);
  assert.equal(layout.identity,identity,'save identity changed during resize');
  for(const selector of ['#bbuild','#border','#bshop','#bset']){
   await p.locator(selector).click();await p.locator('#sheet').waitFor({state:'visible'});await p.waitForTimeout(260);
   const sheet=await p.locator('#sheet').boundingBox();
   assert(sheet&&sheet.x>=-1&&sheet.y>=-1&&sheet.x+sheet.width<=width+1&&sheet.y+sheet.height<=height+1,'sheet clipped '+selector+' '+width+'x'+height);
   await p.evaluate(()=>closeSheet());
  }
 }
 await p.screenshot({path:'release/screenshots/compat-'+width+'x'+height+'.png'});
 console.log('PASS device viewport:',width,height,'Thai and English, HUD, menus, canvas and save identity');
}
console.log('final page errors:',errs);assert.equal(errs.length,0);
await browser.close();server.close();})().catch(e=>{console.error(e);server.close();process.exit(1)});
