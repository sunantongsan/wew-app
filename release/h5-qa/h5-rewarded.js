/* Duck Village web-only rewarded ad provider. No fabricated reward or SDK calls before activation. */
function createH5Rewarded({root=window,setTimer=setTimeout,clearTimer=clearTimeout,pause=()=>{},resume=()=>{},timeout=10000}={}){
  let current=null;
  function request(callback){
    if(current)return false;
    if(typeof root.adBreak!=='function'){callback('none');return false}
    const session={settled:false,started:false,earned:false,dismissed:false,timer:null};current=session;
    const active=()=>current===session&&!session.settled;
    const restore=()=>{if(session.started){session.started=false;resume()}};
    const finish=result=>{if(!active())return;session.settled=true;clearTimer(session.timer);current=null;restore();callback(result)};
    session.timer=setTimer(()=>finish('none'),timeout);
    try{
      root.adBreak({
        type:'reward',name:'duck-village-rewarded',
        beforeReward(show){if(active()){try{show()}catch{finish('none')}}},
        beforeAd(){if(active()){clearTimer(session.timer);session.started=true;pause()}},
        afterAd(){if(active()){restore();session.timer=setTimer(()=>finish(session.earned?'earned':session.dismissed?'closed':'none'),timeout)}},
        adViewed(){if(active()&&!session.dismissed)session.earned=true},
        adDismissed(){if(active()&&!session.earned)session.dismissed=true},
        adBreakDone(){finish(session.earned?'earned':session.dismissed?'closed':'none')}
      });
    }catch{finish('none')}
    return true;
  }
  return {request,busy:()=>!!current};
}
if(typeof module!=='undefined')module.exports={createH5Rewarded};
