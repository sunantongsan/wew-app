'use strict';
const http=require('node:http');
const path=require('node:path');
const {createHash,verify}=require('node:crypto');
const {Worker}=require('node:worker_threads');
const {RaidStore,zero}=require('./store.cjs');

const ops=new Set(['publishPlan','listPlans','uploadBase','findOpponent','startAttack','finishAttack','claimRaidBonus','claimDefenseReports','getLeaderboard','visitBase','getReplay',
  'allianceState','allianceInfo','allianceList','allianceJoin','allianceCreate','allianceLeave','allianceChat','allianceStars','allianceClaim','allianceRequest','allianceDonate','allianceNestUse','allianceRole','allianceKick','allianceAccept','allianceSettings','allianceReport']);
const prefix='/duck-war/v1/';
let adKeys, refreshKeysAt=0;
async function verifyRaidVideo(raw) {
  const match=/^(.+)&signature=([A-Za-z0-9_%=-]+)&key_id=(\d+)$/.exec(raw);
  if(!match) return null;
  const params=new URLSearchParams(match[1]), data=Object.fromEntries(params);
  if([...params].length!==Object.keys(data).length || data.user_id!=='cf65bf96-642f-4bf1-b5c5-92e2bf80370f' ||
     !['9387691342','ca-app-pub-4585492700643566/9387691342'].includes(data.ad_unit) || data.reward_amount!=='1' ||
     !/^[0-9a-f-]{36}$/.test(data.custom_data||'') || !/^\d{13}$/.test(data.timestamp||'') ||
     !data.transaction_id || data.transaction_id.length>256) return null;
  if(!adKeys || Date.now()>=refreshKeysAt) {
    const r=await fetch('https://www.gstatic.com/admob/reward/verifier-keys.json',{signal:AbortSignal.timeout(4000)});
    if(!r.ok) throw Error('AdMob keys unavailable');
    adKeys=(await r.json()).keys; refreshKeysAt=Date.now()+3600000;
  }
  const key=adKeys.find(k=>String(k.keyId)===match[3]);
  if(!key) return null;
  const signed=decodeURIComponent(match[1].replace(/\+/g,' '));
  return verify('sha256',Buffer.from(signed),key.pem,Buffer.from(decodeURIComponent(match[2]),'base64url')) ? data : null;
}
function serve({file, origins, port, host='127.0.0.1',islands=false,wallet=null}) {
  const revisionFile=path.join(__dirname,'../revision');
  const fs=require('node:fs');
  const revision=fs.existsSync(revisionFile)?fs.readFileSync(revisionFile,'utf8').trim():null;
  const store=new RaidStore(file,{islands});
  const enabledOps=new Set(ops);
  if(islands)for(const op of ['islandState','islandCancelOp','islandDonate','islandHoney','islandUpgrade','islandWithdraw','islandRecall','islandWarQueue','islandWarStart','islandWarFinish','islandWarClaim'])enabledOps.add(op);
  if(islands&&wallet){enabledOps.add('islandLinkChallenge');enabledOps.add('islandLinkComplete');}
  store.seed();
  const botLevels=store.sql("SELECT json_extract(state,'$.hq') hq,count(*) total FROM players WHERE bot=1 GROUP BY 1 ORDER BY 1").all();
  const worker=new Worker(path.join(__dirname,'verify.cjs'));
  let busy=false;
  function drain() {
    if(busy) return;
    const job=store.nextJob();
    if(job){busy=true;worker.postMessage(job);}
  }
  worker.on('message',({id,verdict})=>{store.apply(id,verdict||zero(),Date.now());busy=false;setImmediate(drain);});
  // A supervisor restarts the process on fatal worker errors; queued jobs survive in SQLite.
  worker.on('error',e=>{throw e;});
  worker.on('exit',code=>{if(code && !closing) process.exit(1);});
  let closing=false;
  // Only an explicitly injected service adapter may deliver rewards. Single
  // in-flight job; retries reuse the exact receipt after ambiguous responses.
  let walletJob=null,nextWalletAt=0;
  const walletTick=()=>{
    if(closing||!islands||!wallet||walletJob||Date.now()<nextWalletAt)return;
    walletJob=require('./island-wallet.cjs').deliverOne(store,wallet)
      .catch(()=>{nextWalletAt=Date.now()+15000;})
      .finally(()=>{walletJob=null;});
  };
  const walletTimer=islands&&wallet?setInterval(walletTick,1000):null;
  const reap=setInterval(()=>{store.expire(Date.now());drain();},15000);
  const server=http.createServer({requestTimeout:15000,headersTimeout:10000}, async(req,res)=>{
    function reply(code,value) {
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
      res.end(JSON.stringify(value));
    }
    try{
      const origin=req.headers.origin;
      if(origin && !origins.includes(origin)) return reply(403,{error:'ไม่อนุญาตให้เชื่อมต่อ'});
      if(origin){
        res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');
        res.setHeader('Access-Control-Allow-Headers','Authorization,Content-Type');
        res.setHeader('Access-Control-Allow-Methods','POST,OPTIONS');
      }
      if(req.url===prefix+'health' && req.method==='GET') return reply(200,{service:'duck-war',version:1,revision,botLevels});
      const op=req.url.startsWith(prefix)?req.url.slice(prefix.length):'';
      if(op==='raidVideoReceipt' && req.method==='POST'){
        let raw='';
        for await(const chunk of req){raw+=chunk.toString('ascii');if(raw.length>8192) return reply(413,{});}
        const data=await verifyRaidVideo(raw);
        if(!data) return reply(403,{});
        return reply(200,{received:store.recordRaidVideo(data,Date.now())});
      }
      if(!enabledOps.has(op)) return reply(404,{error:'ไม่พบรายการนี้'});
      if(req.method==='OPTIONS'){res.writeHead(204);return res.end();}
      if(req.method!=='POST') return reply(405,{error:'คำขอไม่ถูกต้อง'});
      const token=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'');
      if(!token) return reply(401,{error:'ไม่พบรหัสประจำเครื่อง'});
      const uid=createHash('sha256').update('duck-war-v1:'+token[1]).digest('hex');
      const chunks=[];let received=0;
      for await(const chunk of req){received+=chunk.length;if(received>((op==='finishAttack'||op==='islandWarFinish')?1048576:98304))return reply(413,{error:'ข้อมูลเกินขนาด'});chunks.push(chunk);}
      let d;try{d=JSON.parse(Buffer.concat(chunks).toString());}catch{return reply(400,{error:'ข้อมูลไม่ถูกต้อง'});}
      if(!d || typeof d!=='object'||Array.isArray(d)) return reply(400,{error:'ข้อมูลไม่ถูกต้อง'});
      const result=op==='islandLinkChallenge'?store.islandAccountChallenge(uid,Date.now()):op==='islandLinkComplete'?await require('./island-wallet.cjs').bind(store,wallet,uid,d.challenge):store[op](uid,d,Date.now());
      reply(200,result);
      if(op==='finishAttack'||op==='islandWarFinish') setImmediate(drain);
      if(op==='islandLinkComplete'||op==='islandWarClaim')setImmediate(walletTick);
    }catch(e){if(!e.status) console.error('Duck War request failed',e.name);if(!res.headersSent) reply(e.status||500,{error:e.status?e.message:'เชื่อมต่อฐานเป็ดไม่ได้'});}
  });
  server.listen(port,host,drain);
  return {server,store,async close(){closing=true;clearInterval(reap);if(walletTimer)clearInterval(walletTimer);await new Promise(r=>server.close(r));if(walletJob)await walletJob;await worker.terminate();store.db.close();}};
}
if(require.main===module){
  const app=serve({file:process.env.DUCK_DB||'/var/lib/duck-war/raids.sqlite',
    origins:['https://appassets.androidplatform.net','https://sunantongsan.github.io'],port:Number(process.env.DUCK_PORT||17843)});
  process.on('SIGTERM',()=>app.close().then(()=>process.exit(0)));
}
module.exports={serve};
