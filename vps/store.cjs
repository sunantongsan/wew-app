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
    this.allianceSetup();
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
      for(const {id} of this.sql('SELECT id FROM alliances').all()) this.allianceBots(id,t,true);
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

// ---------------- Alliances (พันธมิตร) ----------------
// Up to 10 members. While real players are few, helper ducks (existing bot bases) fill about half of each
// alliance and leave one by one as real players join. Chat is preset messages only: the server stores a number.
const ALLIANCE_MAX=10, ALLIANCE_BOTS=true, ALLIANCE_MIN_HQ=3, CHAT_KEEP=120;
const BOT_MESSAGES=[0,1,2,3,4,5,6,7,8,9];   // preset ids helper ducks may post (no shop, video or spending nudges)
const PRESET_COUNT=16, BADGES=12;
const STARTERS=[
  ['กองพันเป็ดทอง',0,3,6],['ก๊วนก้าบริมคลอง',1,3,6],['เป็ดซ่าท้าลุย',2,4,8],['ขนฟูไม่กลัวใคร',3,4,8],
  ['หน่วยไข่เจียว',4,5,9],['พันธมิตรบึงใหญ่',5,6,10],['เป็ดเหล็กหัวแข็ง',6,7,11],['สายลมปีกเร็ว',7,8,12],
  ['อัศวินหนองน้ำ',8,9,13],['ทัพเป็ดสุวรรณ',9,10,15],['เป็ดราชันย์',10,11,15],['ก้าบก้าบยูไนเต็ด',11,3,15]
];
function bangkokDay(t){return new Date(t+7*3600000).toISOString().slice(0,10);}
function allianceGoal(members){return 12+members*6;}
function allianceReward(hq){return {honey:1500*hq,veggie:1500*hq,syrup:hq>=5?15*hq:0};}
function seeded(seed){let x=seed>>>0||1;return()=>{x^=x<<13;x>>>=0;x^=x>>17;x^=x<<5;x>>>=0;return x/4294967296;};}
const allianceMethods={
  allianceSetup(){
    this.db.exec(`CREATE TABLE IF NOT EXISTS alliances(id TEXT PRIMARY KEY, name TEXT NOT NULL, badge INTEGER NOT NULL,
        lo INTEGER NOT NULL, hi INTEGER NOT NULL, starter INTEGER NOT NULL, bots TEXT NOT NULL, mission TEXT NOT NULL,
        tick INTEGER NOT NULL, seq INTEGER NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS alliance_members(player TEXT PRIMARY KEY, alliance TEXT NOT NULL, role TEXT NOT NULL,
        joined INTEGER NOT NULL, claimed TEXT, given TEXT, chat_at INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS alliance_roster ON alliance_members(alliance);
      CREATE TABLE IF NOT EXISTS alliance_chat(alliance TEXT NOT NULL, seq INTEGER NOT NULL, at INTEGER NOT NULL,
        who TEXT NOT NULL, kind TEXT NOT NULL, msg INTEGER NOT NULL, PRIMARY KEY(alliance,seq));`);
    const t=Date.now();
    STARTERS.forEach(([name,badge,lo,hi],i)=>{
      const id='starter-'+(i+1);
      if(this.sql('SELECT 1 FROM alliances WHERE id=?').get(id)) return;
      this.sql('INSERT INTO alliances VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id,name,badge,lo,hi,1,'[]',
        JSON.stringify({day:bangkokDay(t),stars:0}),t,0,t);
    });
  },
  allianceRow(id){const a=this.sql('SELECT * FROM alliances WHERE id=?').get(id); if(!a) return null;
    return {...a,bots:JSON.parse(a.bots),mission:JSON.parse(a.mission)};},
  allianceSave(a){this.sql('UPDATE alliances SET bots=?,mission=?,tick=?,seq=? WHERE id=?')
    .run(JSON.stringify(a.bots),JSON.stringify(a.mission),a.tick,a.seq,a.id);},
  allianceReal(id){return this.sql('SELECT player,role,joined,claimed FROM alliance_members WHERE alliance=? ORDER BY joined').all(id);},
  allianceSay(a,t,who,kind,msg){
    a.seq++;
    this.sql('INSERT INTO alliance_chat VALUES(?,?,?,?,?,?)').run(a.id,a.seq,t,who,kind,msg);
    this.sql('DELETE FROM alliance_chat WHERE alliance=? AND seq<=?').run(a.id,a.seq-CHAT_KEEP);
  },
  // Keep helper ducks at about half the alliance: one leaves for each real player who joins.
  allianceBots(id,t,quiet){
    const a=this.allianceRow(id), real=this.allianceReal(id).length;
    const want=ALLIANCE_BOTS ? Math.max(0,Math.min(5,6-real,ALLIANCE_MAX-real)) : 0;
    while(a.bots.length>want){const gone=a.bots.pop(); if(!quiet) this.allianceSay(a,t,gone,'leave',0);}
    if(a.bots.length<want){
      const pool=this.sql(`SELECT id FROM players WHERE bot=1 AND json_extract(state,'$.hq') BETWEEN ? AND ?
        AND id NOT IN (SELECT value FROM alliances, json_each(alliances.bots)) ORDER BY random() LIMIT ?`).all(a.lo,a.hi,want-a.bots.length);
      for(const {id:bot} of pool){a.bots.push(bot); if(!quiet) this.allianceSay(a,t,bot,'join',0);}
    }
    this.allianceSave(a); return a;
  },
  // Helper ducks act while nobody is looking: a few messages and mission stars, mostly in Thai daytime.
  allianceTick(a,t){
    const day=bangkokDay(t);
    if(a.mission.day!==day) a.mission={day,stars:0};
    const H=3600000, first=Math.max(Math.floor(a.tick/H),Math.floor(t/H)-12)+1, last=Math.floor(t/H);
    const random=seeded((last*2654435761)^a.seq^a.id.length);
    for(let hourIndex=first;hourIndex<=last;hourIndex++){
      const at=hourIndex*H, hour=new Date(at+7*H).getUTCHours(); if(hour<8) continue;
      for(const bot of a.bots){
        if(random()<.22) this.allianceSay(a,at+Math.floor(random()*Math.min(H,t-at+1)),bot,'msg',BOT_MESSAGES[Math.floor(random()*BOT_MESSAGES.length)]);
        if(bangkokDay(at)===day && random()<.35) a.mission.stars+=1+Math.floor(random()*2);
      }
    }
    if(last>Math.floor(a.tick/H)) a.tick=last*H;
    this.allianceSave(a);
  },
  // A helper duck greets each newcomer, so a fresh alliance never opens to a silent chat.
  allianceWelcome(a,t){ if(a.bots.length) this.allianceSay(a,t+1,a.bots[Math.floor(Math.random()*a.bots.length)],'msg',9); },
  allianceMine(uid){return this.sql('SELECT * FROM alliance_members WHERE player=?').get(uid);},
  alliancePlayer(uid){
    const p=this.player(uid); if(!p) reject('กรุณาซิงก์ฐานก่อน');
    if((p.hq||1)<ALLIANCE_MIN_HQ) reject('พันธมิตรเปิดเมื่อบ้านเป็ดเลเวล 3');
    return p;
  },
  allianceView(uid,id,t){
    const a=this.allianceRow(id); this.allianceTick(a,t);
    const real=this.allianceReal(id), me=this.allianceMine(uid);
    const member=(pid,role)=>{const p=this.player(pid)||{}; const bot=!!p.isBot;
      const online=bot ? parseInt(createHash('sha256').update(pid+':'+Math.floor(t/1800000)).digest('hex').slice(0,8),16)/4294967296<.45 : (p.onlineUntil||0)>t;
      return {id:pid===uid?'me':createHash('sha256').update('ally:'+pid).digest('hex').slice(0,10),name:p.name||'ฐานเป็ด',hq:p.hq||1,medals:p.medals||0,role,online};};
    const members=real.map(m=>member(m.player,m.role)).concat(a.bots.map(b=>member(b,'member')));
    const names=new Map(); for(const m of real) names.set(m.player,this.player(m.player)?.name||'ฐานเป็ด');
    const chat=this.sql('SELECT seq,at,who,kind,msg FROM alliance_chat WHERE alliance=? ORDER BY seq DESC LIMIT 40').all(id).reverse()
      .map(c=>({seq:c.seq,at:c.at,mine:c.who===uid,name:names.get(c.who)||this.player(c.who)?.name||'ฐานเป็ด',kind:c.kind,msg:c.msg}));
    const goal=allianceGoal(members.length), done=a.mission.stars>=goal;
    return {id:a.id,name:a.name,badge:a.badge,lo:a.lo,hi:a.hi,max:ALLIANCE_MAX,members,chat,seq:a.seq,
      role:me&&me.alliance===id?me.role:null,
      mission:{stars:Math.min(a.mission.stars,goal),goal,done,claimed:!!me && me.claimed===a.mission.day}};
  },
  allianceState(uid,d,t){
    const me=this.allianceMine(uid);
    if(!me) return {none:true,minHq:ALLIANCE_MIN_HQ};
    return {alliance:this.allianceView(uid,me.alliance,t)};
  },
  // Look at another alliance before joining: members and mission, without its chat.
  allianceInfo(uid,d,t){
    if(!this.allianceRow(String(d.id||''))) reject('ไม่พบพันธมิตรนี้',404);
    const me=this.allianceMine(uid), view=this.allianceView(uid,String(d.id),t);
    return {info:{...view,chat:[],mine:!!me && me.alliance===view.id,inAlliance:!!me}};
  },
  allianceList(uid,d,t){
    const p=this.alliancePlayer(uid), q=typeof d.q==='string'?d.q.trim().slice(0,20):'';
    const rows=this.sql(`SELECT a.*, (SELECT count(*) FROM alliance_members m WHERE m.alliance=a.id) real FROM alliances a
      WHERE (?='' OR instr(lower(a.name),lower(?))>0) ORDER BY abs((a.lo+a.hi)/2.0-?) , real DESC LIMIT 40`).all(q,q,p.hq||3);
    return {list:rows.map(r=>({id:r.id,name:r.name,badge:r.badge,lo:r.lo,hi:r.hi,
      count:r.real+JSON.parse(r.bots).length,max:ALLIANCE_MAX})).filter(r=>r.count<r.max || q)};
  },
  allianceJoin(uid,d,t){
    return this.atomic(()=>{
      this.alliancePlayer(uid);
      if(this.allianceMine(uid)) reject('คุณอยู่ในพันธมิตรแล้ว');
      const a=this.allianceRow(String(d.id||'')); if(!a) reject('ไม่พบพันธมิตรนี้',404);
      const real=this.allianceReal(a.id).length;
      if(real>=ALLIANCE_MAX) reject('พันธมิตรนี้เต็มแล้ว');
      this.sql('INSERT INTO alliance_members(player,alliance,role,joined) VALUES(?,?,?,?)').run(uid,a.id,real?'member':'leader',t);
      const b=this.allianceBots(a.id,t,false); this.allianceSay(b,t,uid,'join',0); this.allianceWelcome(b,t); this.allianceSave(b);
      return {alliance:this.allianceView(uid,a.id,t)};
    });
  },
  allianceCreate(uid,d,t){
    return this.atomic(()=>{
      const p=this.alliancePlayer(uid);
      if(this.allianceMine(uid)) reject('คุณอยู่ในพันธมิตรแล้ว');
      const name=String(d.name||'').replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,20);
      if(name.length<2) reject('ตั้งชื่อพันธมิตรอย่างน้อย 2 ตัวอักษร');
      if(this.sql('SELECT 1 FROM alliances WHERE lower(name)=lower(?)').get(name)) reject('ชื่อนี้มีคนใช้แล้ว');
      const badge=Number.isInteger(d.badge)&&d.badge>=0&&d.badge<BADGES?d.badge:0, hq=p.hq||3, id=randomUUID();
      this.sql('INSERT INTO alliances VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id,name,badge,Math.max(3,hq-1),Math.min(15,hq+1),0,'[]',
        JSON.stringify({day:bangkokDay(t),stars:0}),t,0,t);
      this.sql('INSERT INTO alliance_members(player,alliance,role,joined) VALUES(?,?,?,?)').run(uid,id,'leader',t);
      const a=this.allianceBots(id,t,true); this.allianceSay(a,t,uid,'create',0); this.allianceWelcome(a,t); this.allianceSave(a);
      return {alliance:this.allianceView(uid,id,t)};
    });
  },
  allianceLeave(uid,d,t){
    return this.atomic(()=>{
      const me=this.allianceMine(uid); if(!me) return {none:true,minHq:ALLIANCE_MIN_HQ};
      this.sql('DELETE FROM alliance_members WHERE player=?').run(uid);
      const a=this.allianceRow(me.alliance), real=this.allianceReal(a.id);
      this.allianceSay(a,t,uid,'leave',0); this.allianceSave(a);
      if(!real.length && !a.starter){
        this.sql('DELETE FROM alliance_chat WHERE alliance=?').run(a.id); this.sql('DELETE FROM alliances WHERE id=?').run(a.id);
      } else {
        if(me.role==='leader' && real.length) this.sql("UPDATE alliance_members SET role='leader' WHERE player=?").run(real[0].player);
        this.allianceBots(a.id,t,false);
      }
      return {none:true,minHq:ALLIANCE_MIN_HQ};
    });
  },
  allianceChat(uid,d,t){
    return this.atomic(()=>{
      const me=this.allianceMine(uid); if(!me) reject('คุณยังไม่มีพันธมิตร');
      if(!Number.isInteger(d.msg)||d.msg<0||d.msg>=PRESET_COUNT) reject('ข้อความไม่ถูกต้อง');
      if(t-me.chat_at<1200) reject('ส่งข้อความถี่เกินไป');
      this.sql('UPDATE alliance_members SET chat_at=? WHERE player=?').run(t,uid);
      const a=this.allianceRow(me.alliance); this.allianceSay(a,t,uid,'msg',d.msg); this.allianceSave(a);
      return {alliance:this.allianceView(uid,me.alliance,t)};
    });
  },
  // Raid stars count toward the daily alliance mission (at most 3 a raid, 45 a day per player).
  allianceStars(uid,d,t){
    return this.atomic(()=>{
      const me=this.allianceMine(uid); if(!me) return {none:true};
      const stars=Number.isInteger(d.stars)?Math.max(0,Math.min(3,d.stars)):0, day=bangkokDay(t);
      const given=me.given&&me.given.startsWith(day+':')?Number(me.given.slice(11)):0, add=Math.min(stars,45-given);
      if(add>0){
        const a=this.allianceRow(me.alliance); this.allianceTick(a,t); a.mission.stars+=add; this.allianceSave(a);
        this.sql('UPDATE alliance_members SET given=? WHERE player=?').run(day+':'+(given+add),uid);
      }
      return {added:Math.max(0,add)};
    });
  },
  allianceClaim(uid,d,t){
    return this.atomic(()=>{
      const me=this.allianceMine(uid); if(!me) reject('คุณยังไม่มีพันธมิตร');
      const view=this.allianceView(uid,me.alliance,t), day=bangkokDay(t);
      if(!view.mission.done) reject('ภารกิจพันธมิตรยังไม่ครบ');
      if(me.claimed===day) reject('รับรางวัลวันนี้แล้ว');
      this.sql('UPDATE alliance_members SET claimed=? WHERE player=?').run(day,uid);
      return {reward:allianceReward(this.player(uid)?.hq||3),day};
    });
  }
};
Object.assign(RaidStore.prototype,allianceMethods);
module.exports={RaidStore,zero};
