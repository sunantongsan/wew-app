const assert=require('node:assert/strict');
const {createH5Rewarded}=require('./h5-rewarded.js');
function setup(){let cb, result=[], events=[], timers=new Map(),i=0;
const root={adBreak(c){cb=c}};
const ad=createH5Rewarded({root,pause:()=>events.push('pause'),resume:()=>events.push('resume'),setTimer:f=>{timers.set(++i,f);return i},clearTimer:id=>timers.delete(id)});
return {root,ad,result,events,req:()=>ad.request(x=>result.push(x)),c:()=>cb,expire:()=>[...timers.values()].forEach(f=>f())}}
{
const s=setup();s.req();assert.equal(s.req(),false);let clicked=0;s.c().beforeReward(()=>clicked++);assert.equal(clicked,1);s.c().beforeAd();s.c().adViewed();s.c().adViewed();s.c().afterAd();s.c().adBreakDone({breakStatus:'viewed'});s.c().adBreakDone();assert.deepEqual(s.result,['earned']);assert.deepEqual(s.events,['pause','resume']);assert.equal(s.ad.busy(),false)
}
{
const s=setup();s.req();s.c().beforeAd();s.c().adDismissed();s.c().adViewed();s.c().afterAd();s.c().adBreakDone({breakStatus:'dismissed'});assert.deepEqual(s.result,['closed']);assert.deepEqual(s.events,['pause','resume'])
}
for(const status of ['noAdPreloaded','frequencyCapped','notReady','error','timeout','viewed']){
const s=setup();s.req();s.c().adBreakDone({breakStatus:status});assert.deepEqual(s.result,['none'])
}
{
const s=setup();s.req();const old=s.c();s.expire();s.req();let n=0;old.beforeReward(()=>n++);old.adViewed();old.adBreakDone();assert.equal(n,0);assert.deepEqual(s.result,['none']);s.c().adBreakDone();assert.deepEqual(s.result,['none','none'])
}
{
const s=setup();delete s.root.adBreak;s.req();assert.deepEqual(s.result,['none'])
}
{
const s=setup();s.root.adBreak=()=>{throw Error('load failure')};s.req();assert.deepEqual(s.result,['none'])
}
console.log('PASS: completed reward once, close, no inventory, cap, not-ready, SDK error, timeout, stale callback, duplicate clicks, missing SDK, pause/resume');
