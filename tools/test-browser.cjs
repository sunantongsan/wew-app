const {chromium,firefox,webkit}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http');
const html=fs.readFileSync('release/web/index.html','utf8');
const server=http.createServer((req,res)=>{res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(html)});
(async()=>{
 await new Promise(r=>server.listen(8766,'127.0.0.1',r));
 try{
 for(const [name,engine] of Object.entries({chromium,firefox,webkit})){
  const browser=await engine.launch(name==='chromium'?{args:['--no-sandbox']}:{});try{
   const page=await browser.newPage({viewport:{width:390,height:844},locale:'en-US'});
   let errs=[],outbound=[];page.on('pageerror',e=>errs.push(e.message));
   await page.route('**/*',r=>{if(!r.request().url().startsWith('http://127.0.0.1:8766/')){outbound.push(r.request().url());return r.abort()}return r.continue()});
   await page.goto('http://127.0.0.1:8766/');await page.locator('#say button').first().click();await page.locator('#say button').first().click();
   const state=await page.evaluate(()=>{S.mute=1;save();return [KEY,webPublic,S.gems,S.coins,S.intro]});
   assert.equal(state[0],'duckVillageBrowser1');assert.equal(state[1],true);assert.equal(state[4],1);
   await page.locator('#bshop').click();assert.equal(await page.locator('#sheet [data-a="buy"]').count(),0);
   await page.evaluate(()=>{closeSheet();buy('starter');watch(()=>{S.gems+=999});openTown();save()});
   assert.equal(await page.evaluate(()=>S.gems),state[2]);assert.equal(await page.evaluate(()=>S.coins),state[3]);
   assert.equal(await page.evaluate(()=>localStorage.getItem('duckVillage1')),null);
   await page.reload();await page.waitForFunction(()=>typeof S==='object'&&S.intro===1);
   for(const [width,height] of [[390,844],[1366,768],[800,600]]){
    await page.setViewportSize({width,height});await page.evaluate(()=>{$('#say').classList.add('hide');closeSheet()});
    await page.locator('#bbuild').click();await page.locator('#sheet').waitFor({state:'visible'});await page.evaluate(()=>closeSheet());
    const before=await page.evaluate(()=>Z);await page.mouse.move(width/2,height/2);await page.mouse.wheel(0,-100);await page.waitForTimeout(100);
    assert(await page.evaluate(()=>Z)>=before);assert.equal(await page.evaluate(()=>cv.clientWidth),width);
   }
   assert.equal(await page.evaluate(()=>S.gems),state[2]);assert.deepEqual(errs,[]);assert.deepEqual(outbound,[]);
   console.log('PASS',name,'browser save, no native billing/ads or production requests, mobile/desktop menus and zoom');
  }finally{await browser.close()}
 }
 }finally{server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
