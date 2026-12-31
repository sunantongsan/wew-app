'use strict';
// Issue #99. Internal staging candidate ONLY. Not registered in the HTTP router.
// The caller must inject a server-verified *linked-account* binding. A device
// bearer hash alone is NOT an account identity and cannot authorize a vote.
const {randomUUID}=require('node:crypto');
const {field:engine}=require('../functions/game');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const kinds=Object.freeze({invention:Object.freeze(['studio','forge']),base:Object.freeze(['base'])});
const deny=(reason,status=409)=>{throw Object.assign(new Error(reason),{status});};
const copy=x=>JSON.parse(JSON.stringify(x));
const strict=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>keys.includes(k));
const bracket=hq=>hq<=5?'1-5':hq<=10?'6-10':'11-15';
// Patch 214 retired troop-only water movement. The ordinary raid service still
// supports legacy saves/tickets; this gate affects only new contest submissions.
const retiredTroopMoves=new Set([62,63,64,68,69]);
const hasRetiredMovement=parts=>(parts.length===7||parts.length===8)&&parts.slice(5,7).some(i=>retiredTroopMoves.has(i));
const shellKinds=new Set(['toast','durian','watermelon']);

class CampaignSubmissions {
  constructor(store,{events={},accountForDevice=()=>null,staff=()=>false,now=Date.now}={}){
    this.store=store;this.accountForDevice=accountForDevice;this.staff=staff;this.now=now;
    // Config is installed by the trusted server at startup, never by an HTTP body.
    this.events={};const ids=new Set();
    for(const [key,e] of Object.entries(events)){
      if(!Object.hasOwn(kinds,key)||!strict(e,['id','enabled','start','end'])||typeof e.id!=='string'||
        !/^[a-z0-9-]{1,64}$/.test(e.id)||typeof e.enabled!=='boolean'||!Number.isSafeInteger(e.start)||!Number.isSafeInteger(e.end)||e.end<=e.start)deny('invalid event configuration',500);
      if(ids.has(e.id))deny('duplicate event id',500);
      ids.add(e.id);this.events[key]=Object.freeze({...e});
    }
    Object.freeze(this.events);
    // Additive tables only. This constructor has not been installed in production.
    store.db.exec(`CREATE TABLE IF NOT EXISTS campaign_submissions99(
      id TEXT PRIMARY KEY,event TEXT NOT NULL,account TEXT NOT NULL,kind TEXT NOT NULL,
      bracket TEXT NOT NULL,snapshot TEXT NOT NULL,submitted INTEGER NOT NULL,
      state TEXT NOT NULL CHECK(state IN ('pending','approved','rejected')),
      UNIQUE(event,account,kind));
      CREATE TABLE IF NOT EXISTS campaign_votes99(
      submission TEXT NOT NULL,account TEXT NOT NULL,at INTEGER NOT NULL,
      PRIMARY KEY(submission,account));
      CREATE INDEX IF NOT EXISTS campaign_gallery99 ON campaign_submissions99(event,kind,state,submitted,id);
      CREATE INDEX IF NOT EXISTS campaign_vote_idx99 ON campaign_votes99(submission);`);
  }
  event(key,{open=false,closed=false}={}){
    const e=Object.hasOwn(this.events,key)&&this.events[key], t=this.now();
    if(!e?.enabled)deny('campaign not enabled',404);
    if(!Number.isSafeInteger(t))deny('invalid server clock',500);
    if(open&&(t<e.start||t>=e.end))deny('campaign is not open');
    if(closed&&t<e.end)deny('campaign is not closed');
    return {e,t};
  }
  account(device){
    const proof=this.accountForDevice(device);
    if(!proof||proof.verified!==true||proof.anonymous!==false||typeof proof.account!=='string'||!UUID.test(proof.account))deny('linked account required',401);
    return proof.account.toLowerCase();
  }
  snapshot(device,kind,ref){
    const p=this.store.player(device);
    if(!p||p.isBot)deny('own synced player base required',404);
    if(p.active||p.lockedUntil>this.now())deny('finish current battle before submitting');
    if(kind==='studio'){
      if(typeof ref!=='string'||!engine.isMaker(ref))deny('unknown troop design',400);
      const parts=ref==='maker'?p.maker:Object.hasOwn(p.makers||{},ref)?p.makers[ref]:null;
      if(!p.kitVersion||!Array.isArray(parts)||engine.kitLevel(parts,false)>engine.stationLevel('studio',p.layout))
        deny('sync a valid saved troop design',404);
      if(hasRetiredMovement(parts))deny('update and sync the land/air troop design before entering');
      return {parts:copy(parts)};
    }
    if(kind==='forge'){
      if(!Number.isSafeInteger(ref)||ref<=0)deny('unknown tower',400);
      const tower=p.layout.find(b=>b.id===ref&&b.k==='slingshot'&&b.kit);
      if(!p.kitVersion||!tower||engine.kitLevel(tower.kit,true)>engine.stationLevel('forge',p.layout))
        deny('sync a built invention tower',404);
      return {parts:copy(tower.kit),level:tower.lv};
    }
    if(kind==='base'){
      if(ref!==undefined)deny('cannot select another base',400);
      if(!Number.isInteger(p.hq)||p.hq<1||p.hq>15||!p.field)deny('sync a compatible base',400);
      // No account, name, visit key, resource, chat or editable reference is published.
      // Render from this frozen snapshot rather than the owner's mutable live base.
      // Match the active raid-visible artillery layout without migrating or deleting
      // any old buildings. Current gallery renderer must support v2 shells.
      const visible=engine.artilleryActiveLayout(p.layout).filter(b=>!engine.B[b.k].retired);
      return {hq:p.hq,field:copy(p.field),artilleryVersion:2,layout:visible.map(({k,id,x,y,lv,kit,powerLv,rangeLv,mortarAmmo})=>
        ({k,id,x,y,lv,...(kit?{kit:copy(kit)}:{}),...(powerLv?{powerLv}:{}),...(rangeLv?{rangeLv}:{}),...(k==='mortar'?{mortarAmmo:shellKinds.has(mortarAmmo)?mortarAmmo:'toast'}:{})}))};
    }
    deny('invalid submission kind',400);
  }
  submit(device,key,input){
    if(!strict(input,['kind','ref'])||!Object.hasOwn(kinds,key)||!kinds[key].includes(input.kind))deny('invalid submission',400);
    return this.store.atomic(()=>{
      const {e,t}=this.event(key,{open:true}),account=this.account(device);
      const previous=this.store.sql('SELECT id,state FROM campaign_submissions99 WHERE event=? AND account=? AND kind=?').get(e.id,account,input.kind);
      // Retry from another linked device returns the same immutable entry.
      if(previous)return {...previous,already:true};
      const snapshot=this.snapshot(device,input.kind,input.ref), id=randomUUID();
      const group=input.kind==='base'?bracket(snapshot.hq):input.kind;
      this.store.sql('INSERT INTO campaign_submissions99 VALUES(?,?,?,?,?,?,?,?)').run(id,e.id,account,input.kind,group,JSON.stringify(snapshot),t,'pending');
      return {id,state:'pending',already:false};
    });
  }
  moderate(staffCredential,key,id,decision){
    if(this.staff(staffCredential)!==true)deny('moderator required',403);
    if(!['approved','rejected'].includes(decision)||typeof id!=='string'||!UUID.test(id))deny('invalid moderation',400);
    return this.store.atomic(()=>{
      const {e}=this.event(key,{open:true});
      const row=this.store.sql('SELECT state FROM campaign_submissions99 WHERE id=? AND event=?').get(id,e.id);
      if(!row)deny('not found',404);
      if(row.state==='rejected'&&decision!=='rejected')deny('rejected entry cannot be restored');
      this.store.sql('UPDATE campaign_submissions99 SET state=? WHERE id=?').run(decision,id);
      return {id,state:decision};
    });
  }
  vote(device,key,input){
    if(!strict(input,['id'])||typeof input.id!=='string'||!UUID.test(input.id))deny('invalid vote',400);
    return this.store.atomic(()=>{
      const {e,t}=this.event(key,{open:true}),account=this.account(device);
      const row=this.store.sql('SELECT account,state FROM campaign_submissions99 WHERE id=? AND event=?').get(input.id,e.id);
      if(!row||row.state!=='approved')deny('approved entry not found',404);
      if(row.account===account)deny('cannot vote for own entry',403);
      const inserted=this.store.sql('INSERT OR IGNORE INTO campaign_votes99 VALUES(?,?,?)').run(input.id,account,t).changes===1;
      return {id:input.id,already:!inserted};
    });
  }
  gallery(key,kind,offset=0){
    const {e}=this.event(key);
    if(!kinds[key].includes(kind)||!Number.isSafeInteger(offset)||offset<0||offset>10000)deny('invalid gallery',400);
    if(this.now()<e.start)return [];
    return this.store.sql(`SELECT s.id,s.kind,s.bracket,s.snapshot,s.submitted,
      (SELECT count(*) FROM campaign_votes99 v WHERE v.submission=s.id) votes
      FROM campaign_submissions99 s WHERE s.event=? AND s.kind=? AND s.state='approved'
      ORDER BY s.submitted,s.id LIMIT 30 OFFSET ?`).all(e.id,kind,offset)
      .map(({snapshot,...row})=>({...row,snapshot:JSON.parse(snapshot)}));
  }
  // Internal ranking preview only; no payouts, claims or wallet writes.
  // Ties are kept as ties; the owner must approve a tie/prize policy before settlement.
  ranking(staffCredential,key){
    if(this.staff(staffCredential)!==true)deny('moderator required',403);
    const {e}=this.event(key,{closed:true});
    return this.store.sql(`SELECT s.id,s.kind,s.bracket,s.submitted,
      (SELECT count(*) FROM campaign_votes99 v WHERE v.submission=s.id) votes
      FROM campaign_submissions99 s WHERE s.event=? AND s.state='approved'
      ORDER BY s.bracket,votes DESC,s.submitted,s.id`).all(e.id).map(row=>({...row}));
  }
}
module.exports={CampaignSubmissions};
