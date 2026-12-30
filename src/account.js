/* Optional native Google account backup; guest play and local save key are unchanged. */
const DV_AUTH='https://uzinxxeadejmzxqmqqtx.supabase.co';
const DV_API_KEY='sb_publishable_4R8VSfnmuFq6hAgWRtDX6Q_IcSVh82m';
const DV_SESSION=KEY+'.googleSession', DV_PENDING=KEY+'.googlePending', DV_REV=KEY+'.cloudRevision';
const dvEnabled=()=>!webPublic&&!!window.DuckAccount;
let dvBusy=false,dvRemote=null,dvMessage='';
const dvJSON=(k)=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}};
const dvPut=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const dvUUID=()=>{const a=crypto.getRandomValues(new Uint8Array(16));a[6]=(a[6]&15)|64;a[8]=(a[8]&63)|128;const h=Array.from(a,x=>x.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20)};
const dvB64=a=>btoa(String.fromCharCode(...a)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
function dvSnapshot(town){return JSON.parse(JSON.stringify(town))}
function dvPersist(town,next){localStorage.setItem(KEY,JSON.stringify(next));town.dvAccount=next.dvAccount;town.gems=next.gems}
function dvTownId(town){
 if(town.dvAccount?.town)return town.dvAccount.town;
 const next=dvSnapshot(town);next.dvAccount={town:dvUUID()};dvPersist(town,next);return next.dvAccount.town;
}
function dvApplyLink(town,row,uid){
 if(!row||row.town_id!==town.dvAccount?.town||row.revision!==1||row.snapshot.dvAccount?.owner!==uid||town.dvAccount.owner)return false;
 const next=dvSnapshot(town);next.gems+=100;next.dvAccount={town:row.town_id,owner:uid,reward:true};
 dvPersist(town,next);return true;
}
function dvCanRestore(local,remote){
 if(!remote||remote.v!==4||!Number.isFinite(remote.coins)||!Number.isFinite(remote.gems)||!Array.isArray(remote.b)||!remote.b.some(b=>b.t==='hall')||!Array.isArray(remote.receipts))return false;
 if((local.receipts||[]).some(x=>!remote.receipts.includes(x)))return false;
 if(local.legacyPotDuck?.gift&&!remote.legacyPotDuck?.gift)return false;
 if(local.pass>remote.pass||local.starter&&!remote.starter)return false;
 return true;
}
async function dvRequest(path,body,token){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{
  const r=await fetch(DV_AUTH+path,{method:'POST',headers:{apikey:DV_API_KEY,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:controller.signal});
  if(!r.ok)throw Error('request '+r.status);return await r.json();
 }finally{clearTimeout(timer)}
}
async function dvSession(){
 let s=dvJSON(DV_SESSION);if(!s?.access_token||!s?.user?.id)throw Error('session unavailable');
 if(s.expires_at<=Math.floor(Date.now()/1000)+60){
  s=await dvRequest('/auth/v1/token?grant_type=refresh_token',{refresh_token:s.refresh_token});
  if(!s?.user?.id)throw Error('session unavailable');dvPut(DV_SESSION,s);
 }return s;
}
async function dvCall(op,town=null,revision=null){
 const s=await dvSession();const row=await dvRequest('/rest/v1/rpc/dv_account_action',{p_action:op,p_town:town?.dvAccount?.town||null,p_save:town,p_revision:revision},s.access_token);
 return {row,uid:s.user.id};
}
function dvAccountCard(){
 if(!dvEnabled())return '';
 const town=home||S,linked=!!town.dvAccount?.owner;
 return `<div class="card"><div><h3>${L('บัญชี Google','Google account')}</h3><p>${linked?L('เชื่อมหมู่บ้านแล้ว','Village linked'):L('สำรองหมู่บ้าน รับ 100 เพชรครั้งแรก','Back up your village · 100 gems on first link')}</p></div><button class="btn y" data-a="account-open">${L('จัดการ','Manage')}</button></div>`;
}
function dvAccountSheet(){
 let session=dvJSON(DV_SESSION),town=home||S,linked=session?.user?.id&&town.dvAccount?.owner===session.user.id;
 const button=(a,label,klass='')=>`<div class="card"><div><h3>${label}</h3></div><button class="btn ${klass}" data-a="account-${a}" ${dvBusy?'disabled':''}>${L('เลือก','Select')}</button></div>`;
 sheet('account',`<h2>${L('บัญชีและสำรองข้อมูล','Account & backup')}</h2><p class="note">${L('เล่นได้โดยไม่ต้องสมัคร เซฟในเครื่องจะไม่ถูกลบอัตโนมัติ','Guest play stays available. Your local save is never replaced automatically.')}</p>`+
 (dvBusy?`<p class="note">${L('กำลังดำเนินการ…','Working…')}</p>`:'')+
 (dvMessage?`<p class="note">${dvMessage}</p>`:'')+
 (!session?button('login',L('เชื่อม Google · 100 เพชร','Connect Google · 100 gems')):(
  (linked?button('sync',L('สำรองข้อมูลตอนนี้','Back up now')):button('check',L('ตรวจสอบบัญชีและเชื่อมหมู่บ้าน','Check account and link village')))+
  (dvRemote?button('restore',L('กู้คืนหมู่บ้านจากคลาวด์','Restore cloud village'),'r'):'')+
  button('logout',L('ออกจากบัญชี (เก็บเซฟในเครื่อง)','Sign out (keep local save)'),'y')))+
 button('delete-request',L('ขอลบบัญชีและข้อมูล Duck Village','Request Duck Village account and data deletion'),'r')+
 `<p class="note">${L('ส่งคำขอไปยัง cockro22admin@gmail.com เพื่อยืนยันเจ้าของบัญชี ไม่ต้องส่งรหัสผ่านหรือรหัสยืนยัน การส่งคำขอไม่ลบเซฟทันที','Contact cockro22admin@gmail.com to verify ownership. Never send passwords or verification codes. Submitting a request does not immediately erase your save.')}</p>`);
}
function dvAccountError(){dvMessage=L('เชื่อมบัญชีไม่สำเร็จ ลองอีกครั้งได้','Sign-in failed. Please try again.');if(open==='account')dvAccountSheet()}
async function dvLogin(){
 const verifier=dvB64(crypto.getRandomValues(new Uint8Array(32)));
 const challenge=dvB64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
 dvPut(DV_PENDING,{verifier,at:Date.now()});window.DuckAccount.begin(challenge);
}
async function dvReceiveCode(code){
 if(!dvEnabled()||dvBusy)return;
 const pending=dvJSON(DV_PENDING);if(!pending||Date.now()-pending.at>600000)return dvAccountError();
 dvBusy=true;try{
   localStorage.removeItem(DV_PENDING);
   const result=await dvRequest('/auth/v1/token?grant_type=pkce',{auth_code:code,code_verifier:pending.verifier});
   if(!result?.user?.id||!result.access_token)throw Error('no session');
   dvPut(DV_SESSION,result);dvMessage=L('ตรวจสอบบัญชีแล้ว','Account checked');await dvCheck();
 }catch(e){dvAccountError()}finally{dvBusy=false;if(open==='account'||!open)dvAccountSheet()}
}
function dvSetRevision(uid,row){dvPut(DV_REV,{uid,town:row.town_id,revision:row.revision})}
async function dvCheck(){
 if(home||raid||att||moving||watching)throw Error('return home');
 const town=S;let result=await dvCall('get');dvRemote=result.row;
 if(!dvRemote){
   if(town.dvAccount?.owner&&town.dvAccount.owner!==result.uid)throw Error('different account');
   dvTownId(town);result=await dvCall('link',dvSnapshot(town));dvRemote=result.row;
 }
 if(dvApplyLink(town,dvRemote,result.uid)){
   dvSetRevision(result.uid,dvRemote);hud();toast(L('เชื่อมบัญชีแล้ว +100 เพชร','Account linked +100 gems'),4000);
 }else if(town.dvAccount?.owner===result.uid&&town.dvAccount.town===dvRemote?.town_id){
   const local=dvJSON(DV_REV);
   if(!local||local.revision!==dvRemote.revision)dvMessage=L('พบเซฟบนคลาวด์ โปรดตรวจสอบก่อนกู้คืน','Cloud save found. Review before restoring.');
 }else dvMessage=L('พบอีกหมู่บ้านในบัญชีนี้ เซฟเดิมยังอยู่','Another village is in this account. Your local save is kept.');
}
async function dvSync(){
 if(home||raid||att||moving||watching)return;
 const town=S,rev=dvJSON(DV_REV),s=dvJSON(DV_SESSION);
 if(!rev||!s||rev.uid!==s.user?.id||town.dvAccount?.owner!==rev.uid||town.dvAccount?.town!==rev.town)return;
 save();const result=await dvCall('save',dvSnapshot(town),rev.revision);
 if(!result.row||result.row.conflict){dvRemote=(await dvCall('get')).row;dvMessage=L('เซฟคลาวด์ใหม่กว่า ไม่ได้เขียนทับ','Cloud changed. Nothing was overwritten.');return}
 dvRemote=result.row;dvSetRevision(result.uid,result.row);dvMessage=L('สำรองข้อมูลสำเร็จ','Backup saved');
}
async function dvRestore(){
 if(home||raid||att||moving||watching)throw Error('return home');
 const session=await dvSession(),result=await dvCall('get'),row=result.row;
 if(home||raid||att||moving||watching||!row||row.snapshot.dvAccount?.owner!==session.user.id||!dvCanRestore(S,row.snapshot))throw Error('unsafe restore');
 if(!confirm(L('ใช้หมู่บ้านบนคลาวด์แทนหมู่บ้านปัจจุบันหรือไม่? เซฟปัจจุบันจะถูกเก็บสำรองไว้ในเครื่อง','Replace this village with the cloud village? The current save will be archived on this device.')))return;
 save();const raw=localStorage.getItem(KEY);if(!raw)throw Error('no local backup');
 localStorage.setItem(KEY+'.beforeCloudRestore.'+Date.now(),raw);
 localStorage.setItem(KEY,JSON.stringify(row.snapshot));dvSetRevision(result.uid,row);
 S=row.snapshot;window.DuckAccount.reloadGame();
}
function dvRequestDeletion(){
 dvMessage=L('ส่งคำขอลบบัญชีไปที่ cockro22admin@gmail.com หัวข้อ Duck Village account deletion โดยใช้อีเมลที่เชื่อมบัญชีไว้','Send a deletion request to cockro22admin@gmail.com with subject Duck Village account deletion from your linked email.');
 if(typeof window.DuckAccount?.requestDeletion==='function')window.DuckAccount.requestDeletion();
}
async function dvAccountAction(action){
 if(!dvEnabled()||dvBusy)return;
 if(action==='account-open'){dvAccountSheet();return}
 dvBusy=true;dvMessage='';dvAccountSheet();
 try{
  if(action==='account-login')await dvLogin();
  else if(action==='account-check')await dvCheck();
  else if(action==='account-sync')await dvSync();
  else if(action==='account-restore')await dvRestore();
  else if(action==='account-delete-request')dvRequestDeletion();
  else if(action==='account-logout'){localStorage.removeItem(DV_SESSION);localStorage.removeItem(DV_PENDING);dvRemote=null;dvMessage=L('เซฟหมู่บ้านยังอยู่ในเครื่อง','Local village kept')}
 }catch(e){dvMessage=L('ยังทำรายการไม่ได้ เซฟเดิมยังอยู่','Could not complete. Local save kept.')}
 finally{dvBusy=false;if(open==='account')dvAccountSheet()}
}
setInterval(async()=>{if(!dvEnabled()||dvBusy||!dvJSON(DV_SESSION))return;dvBusy=true;try{await dvSync()}catch{}finally{dvBusy=false}},60000);
