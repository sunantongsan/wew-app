'use strict';
const assert=require('node:assert/strict');
const {createRewardedCoordinator}=require('./rewarded-coordinator.cjs');
function fixture(){
  const callbacks=[],results=[],timers=new Map();let id=0;
  const c=createRewardedCoordinator({providers:[0,1].map(()=>({start(cb){callbacks.push(cb)}})),setTimer:f=>{timers.set(++id,f);return id},clearTimer:i=>timers.delete(i)});
  return {c,callbacks,results,request:()=>c.request(v=>results.push(v)),expire:()=>[...timers.values()].forEach(f=>f())};
}
let n=0;
function check(name,fn){fn();n++;console.log('PASS '+name)}
check('successful completion exactly once',()=>{const s=fixture();s.request();s.callbacks[0].started();s.callbacks[0].earned();s.callbacks[0].earned();assert.deepEqual(s.results,['earned']);assert.equal(s.callbacks.length,1)});
check('explicit pre-display no-fill falls back',()=>{const s=fixture();s.request();s.callbacks[0].noFill();s.callbacks[1].started();s.callbacks[1].earned();assert.deepEqual(s.results,['earned'])});
check('closing never shows a second ad',()=>{const s=fixture();s.request();s.callbacks[0].started();s.callbacks[0].closed();assert.deepEqual(s.results,['closed']);assert.equal(s.callbacks.length,1)});
check('no fill after display never falls back',()=>{const s=fixture();s.request();s.callbacks[0].started();s.callbacks[0].noFill();assert.deepEqual(s.results,['closed']);assert.equal(s.callbacks.length,1)});
check('timeout does not risk double ad',()=>{const s=fixture();s.request();s.expire();s.callbacks[0].started();s.callbacks[0].earned();assert.deepEqual(s.results,['unavailable']);assert.equal(s.callbacks.length,1)});
check('stale provider callbacks ignored during fallback',()=>{const s=fixture();s.request();const old=s.callbacks[0];old.noFill();old.started();old.earned();old.noFill();s.callbacks[1].started();s.callbacks[1].earned();assert.deepEqual(s.results,['earned']);assert.equal(s.callbacks.length,2)});
check('no fill from both providers',()=>{const s=fixture();s.request();s.callbacks[0].noFill();s.callbacks[1].noFill();assert.deepEqual(s.results,['unavailable'])});
check('concurrent attempts blocked',()=>{const s=fixture();s.request();assert.equal(s.request(),false);s.callbacks[0].closed();assert.equal(s.request(),true)});
check('unverified early earned signal ignored',()=>{const s=fixture();s.request();s.callbacks[0].earned();assert.deepEqual(s.results,[]);s.callbacks[0].failed();assert.deepEqual(s.results,['unavailable'])});
check('unknown SDK failure not retried',()=>{const s=fixture();s.request();s.callbacks[0].failed();assert.deepEqual(s.results,['unavailable']);assert.equal(s.callbacks.length,1)});
check('missing completion after presentation clears busy without another ad',()=>{const s=fixture();s.request();s.callbacks[0].started();s.expire();assert.deepEqual(s.results,['unavailable']);assert.equal(s.c.busy(),false);assert.equal(s.callbacks.length,1)});
console.log(n+' coordinator tests passed; simulated callbacks only, not live provider/device validation.');
