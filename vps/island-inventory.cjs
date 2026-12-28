'use strict';
// Internal migration / training adapter. No public route. The injected source
// must return a persisted debit, not a claimed quantity or uploaded save.
// Durable upstream debit remains recoverable if this service is unavailable.
async function transferOne(store,source,uid,receipt,now=Date.now){
  if(typeof receipt!=='string'||!/^[-A-Za-z0-9_:]{12,128}$/.test(receipt))throw Error('invalid transfer reference');
  const record=await source.readDebitedTransfer(receipt);
  if(!record||record.receipt!==receipt||record.status!=='debited')throw Error('upstream debit not verified');
  return store.islandCreditVerified(uid,record,now());
}
module.exports={transferOne};
