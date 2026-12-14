'use strict';
const {DatabaseSync} = require('node:sqlite');
const {createHash, randomInt, randomUUID} = require('node:crypto');
const {game, amounts, validLayout, stock, loot, LOCK, settlement, roster} = require('../functions/game');
const {bot,botName,BOT_COUNT,BOT_LAYOUT_VERSION} = require('../functions/bots');
const zero = () => ({stars:0, pct:0, taken:amounts(() => 0)});
function reject(message, status=409) { throw Object.assign(new Error(message), {status}); }
function checked(fn) { try { return fn(); } catch { reject('ข้อมูลฐานหรือกองทัพไม่ถูกต้อง',400); } }

// Clients predating fitness render a lab of identical size and HP on this tile.
function supportsFitness(version) { return version === 1 || version === 2; }
function opponentLayout(layout, version, carrotVersion) {
  return layout.map(b => {
    if (b.k === 'fitness' && !supportsFitness(version)) return {...b, k:'lab'};
    if (b.k === 'carrottower' && carrotVersion !== 2) {
      if (carrotVersion === 1) return {...b, lv:Math.min(5, b.lv)};
      return {...b, k:'slingshot'};
    }
    return b;
  });
}
function aidRoster(layout,slots) {
  if (!Array.isArray(slots) || slots.length>2) throw Error('aid slots');
  const level=layout.find(b=>b.k==='lab')?.lv || 0;
  return slots.map(({key,rank})=>{
    const index=game.AID_KEYS.indexOf(key);
    if(index<0 || index>=level || !Number.isInteger(rank) || rank<1 || rank>3) throw Error('aid');
    return {key,rank};
  });
}
function fitnessRoster(layout, submitted, army) {
  const limit = layout.reduce((max,b) => b.k === 'fitness' ? Math.max(max,b.lv) : max,0);
  const ranks = {};
  for (const k of Object.keys(army)) {
    const rank = submitted?.[k] ?? 0;
    if (!Number.isInteger(rank) || rank < 0 || rank > limit) throw Error('fitness rank');
    if (rank) ranks[k] = rank;
  }
  return ranks;
}
// Keep raid-earned medals as the original balance returned to older clients.
const rankedScore = "medals + 2 * COALESCE(json_extract(state,'$.hqMedalLevel'),json_extract(state,'$.hq'),1)";
class RaidStore {
  constructor(file) {
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=2500;
      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY, bot INTEGER NOT NULL, medals INTEGER NOT NULL, online INTEGER NOT NULL,
        shield INTEGER NOT NULL, locked INTEGER NOT NULL, state TEXT NOT NULL, layout TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS by_score ON players(bot,medals,id);
      CREATE INDEX IF NOT EXISTS bot_hq ON players(json_extract(state,'$.hq')) WHERE bot=1;
      CREATE TABLE IF NOT EXISTS scout_history (
        owner TEXT NOT NULL, bots_only INTEGER NOT NULL, target TEXT NOT NULL,
        PRIMARY KEY(owner,bots_only,target));
      CREATE TABLE IF NOT EXISTS attacks (
        id TEXT PRIMARY KEY, owner TEXT NOT NULL, target TEXT NOT NULL, expires INTEGER NOT NULL,
        battle TEXT, input TEXT, submitted INTEGER, result TEXT);
      CREATE INDEX IF NOT EXISTS unsubmitted ON attacks(expires) WHERE submitted IS NULL;
      CREATE INDEX IF NOT EXISTS verify_queue ON attacks(submitted) WHERE input IS NOT NULL;
      CREATE TABLE IF NOT EXISTS raid_videos(ticket TEXT PRIMARY KEY, attack TEXT NOT NULL UNIQUE, issued INTEGER NOT NULL, ad_transaction TEXT UNIQUE);
      CREATE TABLE IF NOT EXISTS reports (owner TEXT, seq INTEGER, body TEXT NOT NULL, PRIMARY KEY(owner,seq));`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS by_ranked_score ON players((${rankedScore}) DESC,id) WHERE bot=0;
      CREATE UNIQUE INDEX IF NOT EXISTS visit_keys ON players(json_extract(state,'$.visitKey')) WHERE bot=0;
      UPDATE players SET state=json_set(state,'$.visitKey',lower(hex(randomblob(16))))
        WHERE bot=0 AND json_extract(state,'$.visitKey') IS NULL;`);
    this.statements = new Map();
  }
  sql(q) { if (!this.statements.has(q)) this.statements.set(q,this.db.prepare(q)); return this.statements.get(q); }
  atomic(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try { const value=fn(); this.db.exec('COMMIT'); return value; }
    catch(e) { this.db.exec('ROLLBACK'); throw e; }
  }
  player(id) {
    const row=this.sql('SELECT * FROM players WHERE id=?').get(id);
    if (!row) return null;
    return {...JSON.parse(row.state),layout:JSON.parse(row.layout),isBot:!!row.bot,medals:row.medals,
      onlineUntil:row.online,shieldUntil:row.shield,lockedUntil:row.locked};
  }
  put(id,player) {
    const {layout,isBot,medals,onlineUntil,shieldUntil,lockedUntil,...state}=player;
    this.sql(`INSERT INTO players VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      medals=excluded.medals,online=excluded.online,shield=excluded.shield,locked=excluded.locked,state=excluded.state,layout=excluded.layout`)
      .run(id,+isBot,medals,onlineUntil,shieldUntil,lockedUntil,JSON.stringify(state),JSON.stringify(layout));
  }
  seed(t=Date.now()) {
    return this.atomic(()=>{
      let n=0;
      for(let i=0;i<BOT_COUNT;i++){
        const id='bot-'+String(i+1).padStart(3,'0');
        const row=this.sql("SELECT bot,json_extract(state,'$.layoutVersion') version FROM players WHERE id=?").get(id);
        if(!row) {this.put(id,bot(i,t));n++;}
        else if(row.bot && row.version!==BOT_LAYOUT_VERSION) {
          const old=this.player(id), fresh=bot(i,t), balance=stock(old,t), caps=game.limits(fresh.layout).caps;
          const stockCap=amounts(k=>Math.min(old.stockCap[k],caps[k]));
          this.put(id,{...old,name:botName(i),layout:fresh.layout,layoutVersion:BOT_LAYOUT_VERSION,
            stockCap,res:amounts(k=>Math.min(balance[k],stockCap[k])),stockAt:t});
        }
      }
      return n;
    });
  }
  uploadBase(uid,d,t) {
    let p=this.sql(`SELECT medals,locked lockedUntil,json_extract(state,'$.active') active,
      json_extract(state,'$.seq') seq,COALESCE(json_extract(state,'$.hqMedalLevel'),json_extract(state,'$.hq')) hqMedalLevel FROM players WHERE id=?`).get(uid);
    if(!p && !d.layout) return {needBase:true};
    if(!p) p={isBot:false,medals:0,shieldUntil:0,lockedUntil:0,seq:0};
    if(p.active) return {recover:p.active};
    if(p.lockedUntil>t) return {locked:true};
    if(p.seq!==(d.seq||0)) return {needReports:true};
    if(!d.layout) this.sql('UPDATE players SET online=? WHERE id=?').run(t+95000,uid);
    else {
      const layout=checked(()=>validLayout(d.gyms === undefined ? d.layout : d.layout.concat(d.gyms))), {hq,caps}=game.limits(layout);
      const res=amounts(k=>{
        const n=d.res?.[k]; if(!Number.isSafeInteger(n)||n<0) reject('จำนวนทรัพยากรไม่ถูกต้อง',400);
        return Math.min(n,caps[k]);
      });
      const saved=this.player(uid)||p;
      const ground=Number.isInteger(d.ground) && d.ground>=0 && d.ground<5 ? d.ground : saved.ground || 0;
      p.hqMedalLevel=Math.max(saved.hqMedalLevel || saved.hq || 1,hq);
      const visitKey=saved.visitKey || randomUUID().replaceAll('-','');
      this.put(uid,{...saved,visitKey,hqMedalLevel:p.hqMedalLevel,ground,layout,hq,res,name:String(d.name||'ฐานเป็ด').slice(0,40),onlineUntil:t+95000});
    }
    return {medals:p.medals,hqMedalLevel:p.hqMedalLevel};
  }
  findOpponent(uid,d,t) {
    if(!this.sql('SELECT 1 FROM players WHERE id=?').get(uid)) reject('กรุณาซิงก์ฐานก่อน');
    const botsOnly=d.botsOnly===true?1:0;
    const recent=Array.isArray(d.skip)?d.skip.slice(-12).filter(id=>typeof id==='string'):[];
    return this.atomic(()=>{
      const draw=this.sql(`SELECT p.id FROM players p WHERE p.id<>? AND p.online<=? AND p.shield<=? AND p.locked<=?
        AND (?=0 OR p.bot=1) AND NOT EXISTS (
          SELECT 1 FROM scout_history h WHERE h.owner=? AND h.bots_only=? AND h.target=p.id)
        ORDER BY p.id IN (SELECT value FROM json_each(?)),random() LIMIT 1`);
      const pick=(avoid)=>draw.get(uid,t,t,t,botsOnly,uid,botsOnly,JSON.stringify(avoid));
      let target=pick(recent);
      if(!target){
        // Start a fresh shuffle after every available village has been shown.
        const last=this.sql('SELECT target FROM scout_history WHERE owner=? AND bots_only=? ORDER BY rowid DESC LIMIT 1').get(uid,botsOnly);
        this.sql('DELETE FROM scout_history WHERE owner=? AND bots_only=?').run(uid,botsOnly);
        target=pick(last?[last.target]:recent);
      }
      if(!target) reject('ยังไม่มีฐานว่าง ลองค้นหาอีกครั้ง',404);
      this.sql('INSERT INTO scout_history(owner,bots_only,target) VALUES(?,?,?)').run(uid,botsOnly,target.id);
      const p=this.player(target.id);
      return {id:target.id,isBot:p.isBot,name:p.name,hq:p.hq,ground:p.ground||0,medals:p.medals+(p.isBot?0:2*(p.hqMedalLevel||p.hq)),loot:loot(stock(p,t)),layout:opponentLayout(p.layout,d.fitnessVersion,d.carrotVersion)};
    });
  }
  startAttack(uid,d,t) {
    if(typeof d.nonce!=='string'||!/^[-\w]{1,128}$/.test(d.nonce)||typeof d.target!=='string') reject('รหัสการบุกไม่ถูกต้อง',400);
    const id=createHash('sha256').update(uid+'|'+d.nonce).digest('hex');
    return this.atomic(()=>{
      const old=this.sql('SELECT * FROM attacks WHERE id=?').get(id);
      if(old){
        if(old.target===d.target && old.expires>t && old.submitted===null) return {id,battle:JSON.parse(old.battle),remaining:old.expires-t};
        reject('การบุกครั้งนี้สิ้นสุดแล้ว');
      }
      if(this.sql('SELECT 1 FROM attacks WHERE input IS NOT NULL LIMIT 1 OFFSET 63').get())
        reject('มีผลการบุกกำลังตรวจจำนวนมาก กรุณาลองเริ่มบุกอีกครั้ง',503);
      const me=this.player(uid), p=this.player(d.target);
      if(!me || me.active || me.lockedUntil>t || !p || uid===d.target || Math.max(p.onlineUntil,p.shieldUntil,p.lockedUntil)>t) reject('ฐานนี้ไม่ว่างแล้ว ลองค้นหาฐานถัดไป');
      if (!p.isBot && d.guardVersion!==1) reject('กรุณาเปิดเกมใหม่เพื่อรับแพตช์ผู้พันเฝ้าฐานก่อนบุกผู้เล่น');
      const army=checked(()=>roster(me.layout,d.army,d.resting)), expires=t+LOCK;
      const fitness = checked(() => fitnessRoster(me.layout, supportsFitness(d.fitnessVersion) ? d.fitness : {}, army.army));
      const battle={...army,fitness,baseGuard:p.isBot?0:1,rewardChoice:d.rewardChoice===1 && d.commandVersion===1,commandVersion:d.commandVersion===1?1:0,fitnessVersion:d.fitnessVersion === 2 ? 2 : 1,buildings:opponentLayout(p.layout,d.fitnessVersion,d.carrotVersion),cats:[],loot:loot(stock(p,t)),name:p.name,startedAt:t,seed:randomInt(1,2147483647)};
      if(d.aidVersion===1) battle.aids=checked(()=>aidRoster(me.layout,d.aids));
      this.sql('INSERT INTO attacks(id,owner,target,expires,battle) VALUES(?,?,?,?,?)').run(id,uid,d.target,expires,JSON.stringify(battle));
      this.put(uid,{...me,active:id,onlineUntil:expires});this.put(d.target,{...p,lockedUntil:expires,lock:id});
      return {id,battle,remaining:LOCK};
    });
  }
  finishAttack(uid,d,t) {
    if(typeof d.id!=='string') reject('รหัสการบุกไม่ถูกต้อง',400);
    const row=this.sql('SELECT owner,result,submitted,expires FROM attacks WHERE id=?').get(d.id);
    if(!row||row.owner!==uid) reject('ไม่พบการบุกของฐานนี้',404);
    if(row.result) return JSON.parse(row.result);
    if(row.submitted===null) {
      const expired=t>=row.expires;
      if(!expired && (!Array.isArray(d.events)||d.events.length>5000||!Number.isInteger(d.ticks)||d.ticks<0||d.ticks>3601)) reject('ข้อมูลผลการบุกไม่ถูกต้อง',400);
      this.sql('UPDATE attacks SET submitted=?,input=? WHERE id=? AND submitted IS NULL')
        .run(t,JSON.stringify(expired?{ticks:0,events:[]}:{ticks:d.ticks,events:d.events}),d.id);
    }
    return {pending:true};
  }
  expire(t) {
    this.sql(`UPDATE attacks SET submitted=?,input='{"ticks":0,"events":[]}' WHERE id IN
      (SELECT id FROM attacks WHERE submitted IS NULL AND expires<=? ORDER BY expires LIMIT 16)`).run(t,t);
  }
  nextJob() {
    return this.sql('SELECT id,battle,input,submitted,expires FROM attacks WHERE input IS NOT NULL ORDER BY submitted LIMIT 1').get();
  }
  apply(id,sim,t) {
    return this.atomic(()=>{
      const a=this.sql('SELECT * FROM attacks WHERE id=?').get(id);
      if(!a||a.result||a.submitted===null) return;
      const p=this.player(a.target), me=this.player(a.owner), timely=a.submitted<a.expires;
      const battle=JSON.parse(a.battle);
      const award=settlement(timely?sim:zero(),battle,p,t);
      me.medals+=award.medalsEarned;
      const caps=game.limits(me.layout).caps;
      me.res=amounts(k=>Math.min(caps[k],me.res[k]+award.got[k]));
      if(me.active===id){delete me.active;me.onlineUntil=t+95000;}
      this.put(a.owner,me);
      if(p.lock===id){delete p.lock;p.lockedUntil=0;}
      if(timely){
        const balance=stock(p,t);p.res=amounts(k=>balance[k]-award.got[k]);
        p.shieldUntil=Math.max(p.shieldUntil,award.shieldUntil);
        if(p.isBot) p.stockAt=t;
        else {
          p.seq++;
          const body={seq:p.seq,attacker:me.name,stars:award.stars,pct:award.pct,lost:award.got,time:t};
          this.sql('INSERT INTO reports VALUES(?,?,?)').run(a.target,p.seq,JSON.stringify(body));
        }
      }
      this.put(a.target,p);
      const result={...award,medals:me.medals,expired:!timely};
      if(battle.rewardChoice && timely && (award.stars || Object.values(award.got).some(n=>n>0))) {
        result.videoTicket=randomUUID(); result.offerUntil=t+86400000;
        this.sql('INSERT INTO raid_videos(ticket,attack,issued) VALUES(?,?,?)').run(result.videoTicket,id,t);
      }
      this.sql('UPDATE attacks SET result=?,input=NULL,battle=NULL WHERE id=?').run(JSON.stringify(result),id);
    });
  }
  raidReward(uid,id) {
    if(typeof id!=='string') reject('รหัสการบุกไม่ถูกต้อง',400);
    const row=this.sql('SELECT result FROM attacks WHERE id=? AND owner=?').get(id,uid);
    const award=row?.result && JSON.parse(row.result);
    if(!award?.videoTicket) reject('ไม่พบรางวัลการบุก',404);
    return award;
  }
  recordRaidVideo(data,now) {
    const earned=Number(data.timestamp), ticket=data.custom_data;
    const offer=this.sql('SELECT issued,ad_transaction FROM raid_videos WHERE ticket=?').get(ticket);
    if(!offer || earned<offer.issued-60000 || earned>offer.issued+86400000 || earned>now+300000) return false;
    if(offer.ad_transaction) return offer.ad_transaction===data.transaction_id;
    return this.sql('UPDATE OR IGNORE raid_videos SET ad_transaction=? WHERE ticket=? AND ad_transaction IS NULL')
      .run(data.transaction_id,ticket).changes===1;
  }
  claimRaidBonus(uid,d) {
    const award=this.raidReward(uid,d.id);
    if(!award.bonusGranted && !this.sql('SELECT 1 FROM raid_videos WHERE ticket=? AND ad_transaction IS NOT NULL').get(award.videoTicket)) return {pending:true};
    return this.atomic(()=>{
      const result=this.raidReward(uid,d.id), me=this.player(uid);
      if(!result.bonusGranted){
        me.medals+=2*result.medalsEarned;
        const caps=game.limits(me.layout).caps;
        me.res=amounts(k=>Math.min(caps[k],me.res[k]+2*result.got[k]));
        this.put(uid,me);
        result.bonusGranted=true;
        this.sql('UPDATE attacks SET result=? WHERE id=?').run(JSON.stringify(result),d.id);
      }
      return {granted:true,medals:me.medals,got:result.got,coins:result.coins};
    });
  }
  claimDefenseReports(uid,d) {
    const after=d.after||0; if(!Number.isSafeInteger(after)||after<0) reject('ลำดับรายงานไม่ถูกต้อง',400);
    return {reports:this.sql('SELECT body FROM reports WHERE owner=? AND seq>? ORDER BY seq LIMIT 40').all(uid,after).map(r=>JSON.parse(r.body))};
  }
  visitBase(uid,d) {
    if(typeof d.visitKey!=='string' || !/^[0-9a-f]{32}$/.test(d.visitKey)) reject('ไม่พบฐานผู้เล่น',404);
    const row=this.sql(`SELECT layout,json_extract(state,'$.name') name,json_extract(state,'$.hq') hq,
      json_extract(state,'$.ground') ground,(${rankedScore}) medals FROM players
      WHERE bot=0 AND json_extract(state,'$.visitKey')=?`).get(d.visitKey);
    if(!row) reject('ไม่พบฐานผู้เล่น',404);
    return {name:row.name,hq:row.hq,ground:row.ground||0,medals:row.medals,
      layout:opponentLayout(JSON.parse(row.layout),d.fitnessVersion,d.carrotVersion)};
  }
  getLeaderboard(uid) {
    const rows=this.sql(`SELECT id,(${rankedScore}) score,json_extract(state,'$.name') name,
      json_extract(state,'$.visitKey') visitKey FROM players WHERE bot=0 ORDER BY score DESC,id LIMIT 20`).all();
    const medals=this.sql(`SELECT (${rankedScore}) score FROM players WHERE bot=0 AND id=?`).get(uid)?.score || 0;
    let rank,prev;
    return {rows:rows.map((r,i)=>{
      if(r.score!==prev) rank=i+1;
      prev=r.score;
      return {name:r.name,medals:r.score,rank,self:r.id===uid,visitKey:r.visitKey};
    }),medals,ownRank:medals?1+this.sql(`SELECT COUNT(*) n FROM players WHERE bot=0 AND (${rankedScore})>?`).get(medals).n:null};
  }
}
module.exports={RaidStore,zero};
