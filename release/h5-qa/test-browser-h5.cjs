const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http');
const html=fs.readFileSync(__dirname+'/staged-sdk-test.html','utf8');
const server=http.createServer((req,res)=>{res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(html)});
(async()=>{await new Promise(r=>server.listen(8771,'127.0.0.1',r));const b=await chromium.launch({args:['--no-sandbox'],executablePath:'/usr/bin/chromium'});try{
const p=await b.newPage({viewport:{width:390,height:844}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
await p.route('**/*',r=>{const u=r.request().url();if(u.startsWith('http://127.0.0.1:8771'))return r.continue();if(u.includes('pagead2.googlesyndication.com/pagead/js/adsbygoogle.js'))return r.fulfill({contentType:'application/javascript',body:'window.adBreak=c=>{window.mockPlacement=c;if(window.mockResult==="none"){c.adBreakDone({breakStatus:"noAdPreloaded"});return}c.beforeReward(()=>{c.beforeAd();window.mockResult==="earned"?c.adViewed():c.adDismissed();c.afterAd();c.adBreakDone({breakStatus:window.mockResult==="earned"?"viewed":"dismissed"});c.adBreakDone({breakStatus:"viewed"})})}'});return r.abort()});
await p.goto('http://127.0.0.1:8771');await p.locator('#say button').first().click();await p.locator('#say button').first().click();
await p.evaluate(()=>{S.mute=1;S.q=9;S.boost=0;save();boostTick();window.mockResult='earned'});
const before=await p.evaluate(()=>S.boost);await p.locator('#boost').click();const earned=await p.evaluate(()=>S.boost);assert(earned>before+590000);assert(earned<Date.now()+610000);
for(const mode of ['closed','none']){await p.evaluate(mode=>{S.boost=0;window.mockResult=mode;boostTick()},mode);await p.locator('#boost').click();assert.equal(await p.evaluate(()=>S.boost),0)}
assert.equal(await p.evaluate(()=>KEY),'duckVillageBrowser1');assert.equal(await p.evaluate(()=>localStorage.getItem('duckVillage1')),null);assert.deepEqual(errors,[]);console.log('PASS actual game browser x3 button: completed once, dismiss/no fill no reward, no native save, no errors; SDK simulated (no real advertising)');
}finally{await b.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
