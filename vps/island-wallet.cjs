'use strict';
// Internal worker. Inject a service-authenticated adapter. The live service
// does not create an adapter, configure credentials, or start this worker.
async function bind(store,wallet,uid,challenge,now=Date.now){
  if(typeof challenge!=='string'||! /^[a-f0-9]{64}$/.test(challenge))throw Object.assign(Error('รหัสยืนยันไม่ถูกต้อง'),{status:400});
  const issued=store.islandAccountChallenge(uid,now());
  if(issued.linked)return {linked:true};
  if(issued.challenge!==challenge)throw Object.assign(Error('รหัสยืนยันไม่ตรงกับเครื่อง'),{status:403});
  const owner=(await wallet.lookupProof(challenge))?.owner;
  if(!owner)throw Object.assign(Error('ยังไม่ได้ยืนยันบัญชี'),{status:403});
  return store.islandAccountBindVerified(uid,challenge,owner,now());
}
async function deliverOne(store,wallet){
  const job=store.islandNextDelivery();if(!job)return false;
  const r=job.reward;
  // Remote ledger must commit an idempotent receipt and credit in one transaction.
  // If the connection drops after the commit, a retry sends exactly the same receipt.
  const result=await wallet.deliver({p_receipt:r.receipt,p_war:job.war,p_owner:job.owner,p_diamonds:r.diamonds,p_parts:r.parts,p_blueprint:r.blueprint});
  store.islandMarkDiamondDelivery(job,result);return true;
}
function rpcAdapter({baseUrl,serviceCredential,fetchImpl=fetch}){
  const dest=new URL(baseUrl);
  if(dest.protocol!=='https:'||dest.username||dest.password||dest.search||dest.hash||!serviceCredential)throw Error('Invalid private wallet configuration');
  async function rpc(name,p){
    const r=await fetchImpl(new URL('/rest/v1/rpc/'+name,dest),{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000),
      headers:{'Content-Type':'application/json',apikey:serviceCredential,Authorization:'Bearer '+serviceCredential},body:JSON.stringify(p)});
    if(!r.ok)throw Error('Wallet RPC unavailable');
    return r.json();
  }
  return {lookupProof:challenge=>rpc('duck_island_lookup_proof',{p_challenge:challenge}),deliver:p=>rpc('duck_island_deliver_reward',p)};
}
module.exports={bind,deliverOne,rpcAdapter};
