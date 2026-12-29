'use strict';
// QA candidate: sequential rewarded providers. Native AdMob bidding remains inside one provider.
// Contract: provider.start({started, earned, noFill, closed, failed}) starts ONE opted-in attempt.
// Only an explicit noFill before any presentation may trigger a second provider. Timeout or unknown
// failure cannot silently show a second ad. Earned means provider-confirmed completion AND the ad UI has closed; it is never payment verification.
function createRewardedCoordinator({providers, timeoutMs=10000, displayTimeoutMs=180000, setTimer=setTimeout, clearTimer=clearTimeout}) {
  let active=null;
  return {
    busy:()=>active!==null,
    request(done) {
      if(active || typeof done!=='function')return false;
      const run={index:0,attempt:null,settled:false};active=run;
      const finish=result=>{
        if(active!==run || run.settled)return;
        run.settled=true; if(run.attempt)clearTimer(run.attempt.timer);
        active=null;done(result);
      };
      function next(){
        if(active!==run||run.settled)return;
        const provider=providers[run.index++];
        if(!provider){finish('unavailable');return}
        const attempt={presented:false,timer:null};run.attempt=attempt;
        const valid=()=>active===run&&!run.settled&&run.attempt===attempt;
        const clear=()=>clearTimer(attempt.timer);
        attempt.timer=setTimer(()=>{if(valid())finish('unavailable')},timeoutMs);
        const cb={
          started(){if(valid()&&!attempt.presented){attempt.presented=true;clear();attempt.timer=setTimer(()=>{if(valid())finish('unavailable')},displayTimeoutMs)}},
          earned(){if(valid()&&attempt.presented)finish('earned')},
          noFill(){if(!valid())return;clear();if(attempt.presented){finish('closed');return}run.attempt=null;next()},
          closed(){if(valid())finish('closed')},
          failed(){if(valid())finish('unavailable')}
        };
        try {provider.start(cb)} catch {if(valid())finish('unavailable')}
      }
      next();return true;
    }
  }
}
if(typeof module!=='undefined')module.exports={createRewardedCoordinator};
