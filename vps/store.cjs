'use strict';
const {DatabaseSync} = require('node:sqlite');
const {createHash, randomInt, randomUUID, randomBytes} = require('node:crypto');
const {field:engine,game, amounts, validLayout, stock, loot, lockFor, settlement, roster, fieldBase, validFieldBase} = require('../functions/game');
const {bot,botName,BOT_COUNT,BOT_LAYOUT_VERSION} = require('../functions/bots');
const INACTIVE_MS = 7 * 86400000;   // a week away: the base is left alone in matchmaking
const zero = () => ({stars:0, pct:0, taken:amounts(() => 0)});
function reject(message, status=409) { throw Object.assign(new Error(message), {status}); }
function checked(fn) { try { return fn(); } catch { reject('ข้อมูลฐานหรือกองทัพไม่ถูกต้อง',400); } }

// Clients predating fitness render a lab of identical size and HP on this tile.
function supportsFitness(version) { return version === 1 || version === 2; }
function opponentLayout(layout, version, carrotVersion, allianceVersion) {
  // Clients before the alliance patch do not know the nest building.
  if (allianceVersion !== 1) layout = layout.filter(b => b.k !== 'alliance');
  return layout.map(b => {
    if (b.k === 'fitness' && !supportsFitness(version)) return {...b, k:'lab'};
    if (b.k === 'carrottower' && carrotVersion !== 2) {
      if (carrotVersion === 1) return {...b, lv:Math.min(5, b.lv)};
      return {...b, k:'slingshot'};
    }
    return b;
  });
}
const NEW_MAPS = 'กรุณาเปิดเกมใหม่เพื่อรับแพตช์แผนที่ใหม่ก่อนบุกผู้เล่น';
// Phones on the new patch get every base on a big map; a base that moved there is hidden from older ones.
function capsFor(p){
  return p.honeyVersion===1?{honey:Number.MAX_SAFE_INTEGER,veggie:0,syrup:0}:game.limits(p.layout).caps;
}
// Towers added in the household patch. Phones without it neither see nor fight them.
const LATE_TOWERS=['popcorn','microwave','dryer'];
// How full the honey bottles of a base are. Bases still counted in the old room are measured against that room.
// Helper bases refill on their own, so their bottles give less: that honey is new, not taken from another player.
const BOT_JAR_SHARE=.06;
const oldRoom=p=>p.isBot||p.honeyVersion!==1;
function jarFill(p,t){
  const room=oldRoom(p)?game.limits(p.layout).caps.honey:engine.honeyRoom(p.layout);
  return room>0?Math.round(Math.min(1,stock(p,t).honey/room)*1000)/1000:0;
}
// Phones from before the household update meet a dressed-up tower as the plain tower under it.
const plainKit=kit=>{
  if(!Array.isArray(kit)||kit.length!==8&&!kit.slice(2).some(i=>i>=40))return kit;
  const guns=kit.slice(2,6).filter(Boolean).map(i=>i===46?24:i>=40?4:i);return [kit[0],kit[1],...guns,...(guns.length<2?[0]:[])];
};
function sight(p, id, d, t) {
  if(d.towerVersion!==1 && p.layout.some(b=>LATE_TOWERS.includes(b.k)))p={...p,layout:p.layout.filter(b=>!LATE_TOWERS.includes(b.k))};
  if (d.fieldVersion === 1) {
    const modern=d.honeyVersion===1;
    let shown=modern?p.layout.filter(b=>!engine.B[b.k].retired&&(d.jarVersion===1||b.k!=='honeyjar')):p.layout.map(b=>
      ['forge','studio','hangar'].includes(b.k)?{...b,k:'lab'}:b);
    // Existing clients interpret ranks above six as rank one. Send a compatible battle snapshot.
    if(d.powerVersion!==2)shown=shown.map(b=>b.powerLv>6?{...b,powerLv:6}:b);
    if(d.houseVersion!==1)shown=shown.map(b=>b.kit?{...b,kit:plainKit(b.kit)}:b);
    // Older clients must see and replay the unmodified slingshot.
    const visible=modern&&d.kitVersion===1
      ?(d.specVersion===1?shown:shown.map(({powerLv,rangeLv,...b})=>b))
      :shown.map(({kit,powerLv,rangeLv,...b})=>b);
    // Phones without the sculpted maps meet the same base laid out on one of the maps they know.
    const known=p.field&&engine.FIELDS[p.field.map].art&&!(d.landVersion===2||d.landVersion===1&&p.field.map<9)?null:p.field;   // 1 knows the first four, 2 all twenty
    const seen=fieldBase(visible,known,parseInt(createHash('sha256').update(id).digest('hex').slice(0,6),16));
    if(modern){
      if(d.jarVersion===1&&p.res&&shown.some(b=>b.k==='honeyjar')){seen.jarFill=jarFill(p,t);if(p.isBot)seen.jarShare=BOT_JAR_SHARE;}
      seen.loot={honey:engine.bountyTotal(shown)+engine.jarTotal(shown,seen.jarFill||0,seen.jarShare),veggie:0,syrup:0};
    }
    return seen;
  }
  return {layout:opponentLayout(p.layout,d.fitnessVersion,d.carrotVersion,d.allianceVersion)};
}
// The owner loses what leaked out of the bottles, plus a small part of the prizes for buildings: never over a fifth in all.
function raidLoss(p,battle,balance,got,jar=0){
  jar=Math.min(got,Math.max(0,jar||0));
  const prizes=Math.min(Math.floor(balance/20),Math.floor((got-jar)/5));
  if(jar&&oldRoom(p))jar=Math.floor(jar*game.limits(p.layout).caps.honey/Math.max(1,engine.honeyRoom(battle.buildings)));
  return {honey:Math.min(Math.floor(balance/(jar?5:20)),jar+prizes),veggie:0,syrup:0};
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
    const rank = submitted?.[engine.isMaker(k) ? 'maker' : k] ?? 0;   // designed ducks train as one kind
    if (!Number.isInteger(rank) || rank < 0 || rank > limit) throw Error('fitness rank');
    if (rank) ranks[k] = rank;
  }
  return ranks;
}
// Keep raid-earned medals as the original balance returned to older clients.
const rankedScore = "medals + 2 * COALESCE(json_extract(state,'$.hqMedalLevel'),json_extract(state,'$.hq'),1)";
const REVENGE_MS=24*3600000, REPLAY_MS=7*86400000;
class RaidStore {
  constructor(file,{islands=false}={}) {
    this.islandEnabled=islands===true;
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
    this.db.exec(`CREATE TABLE IF NOT EXISTS public_plans(
      player TEXT NOT NULL,kind TEXT NOT NULL,parts TEXT NOT NULL,updated INTEGER NOT NULL,
      PRIMARY KEY(player,kind));
      CREATE INDEX IF NOT EXISTS recent_plans ON public_plans(kind,updated DESC);`);
    // The last raids on every player's base: enough to play them back and to hit back once.
    this.db.exec(`CREATE TABLE IF NOT EXISTS replays(id TEXT PRIMARY KEY, owner TEXT NOT NULL, attacker TEXT NOT NULL,
      at INTEGER NOT NULL, lost INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0, battle TEXT NOT NULL, input TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS replay_owner ON replays(owner,at DESC);`);
    this.allianceSetup();
    if(this.islandEnabled)this.atomic(()=>this.islandSetup());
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
      const all=d.gyms === undefined || !Array.isArray(d.layout) ? d.layout : d.layout.concat(d.gyms);
      const modern=d.honeyVersion===1;
      if((modern&&!d.field)||(!modern&&p.honeyVersion===1))reject(NEW_MAPS);
      const saved=this.player(uid)||p;
      if(modern&&d.kitVersion!==1&&Array.isArray(all)&&all.some(b=>b?.kit!=null))reject(NEW_MAPS);
      const previous=(saved.layout||[]).filter(b=>b.kit).length;
      const {layout,field}=checked(()=>d.field ? validFieldBase(all,d.field,modern,previous) : {layout:validLayout(all),field:undefined}), {hq,caps}=game.limits(layout);
      const res=amounts(k=>{
        const n=d.res?.[k]; if(!Number.isSafeInteger(n)||n<0) reject('จำนวนทรัพยากรไม่ถูกต้อง',400);
        return modern?(k==="honey"?n:0):Math.min(n,caps[k]);
      });
      const ground=Number.isInteger(d.ground) && d.ground>=0 && d.ground<5 ? d.ground : saved.ground || 0;
      p.hqMedalLevel=Math.max(saved.hqMedalLevel || saved.hq || 1,hq);
      const visitKey=saved.visitKey || randomUUID().replaceAll('-','');
      const mods=modern?engine.equipmentFor(layout,{forge:{slot:d.mods?.forge},studio:{slot:d.mods?.studio}}):{};
      const kitVersion=modern&&d.kitVersion===1?1:0;
      let maker,makers;
      if(kitVersion){
        const forge=engine.stationLevel('forge',layout);
        layout.forEach((b,i)=>{
          if(all[i].kit==null)return;
          if(b.k!=='slingshot'||engine.kitLevel(all[i].kit,true)>forge)reject('ตรวจสอบชิ้นส่วนป้อม',400);
          b.kit=all[i].kit.slice();
          if(d.specVersion===1)for(const key of ['powerLv','rangeLv']){
            const rank=all[i][key]??1;
            if(!Number.isInteger(rank)||rank<1||rank>Math.min(key==='powerLv'?9:6,forge+1))reject('ตรวจสอบระดับป้อมประดิษฐ์',400);
            b[key]=rank;
          }
        });
        if(!engine.kitRules(layout.map(b=>b.kit)))reject('ตรวจสอบชิ้นส่วนป้อม',400);
        if(d.maker!=null){
          if(engine.kitLevel(d.maker,false)>engine.stationLevel('studio',layout))reject('ตรวจสอบชุดทหาร',400);
          maker=d.maker.slice();
        }
        // Four more designs of their own, each within what the workshop can build.
        if(d.makers!=null){
          if(typeof d.makers!=='object'||Array.isArray(d.makers))reject('ตรวจสอบชุดทหาร',400);
          for(const k of Object.keys(d.makers)){
            if(k==='maker'||!engine.isMaker(k)||engine.kitLevel(d.makers[k],false)>engine.stationLevel('studio',layout))reject('ตรวจสอบชุดทหาร',400);
            (makers||={})[k]=d.makers[k].slice();
          }
        }
      }
      this.put(uid,{...saved,kitVersion,maker,makers,mods,honeyVersion:modern?1:0,visitKey,hqMedalLevel:p.hqMedalLevel,ground,layout,field,hq,res,name:String(d.name||'ฐานเป็ด').slice(0,40),onlineUntil:t+95000});
    }
    return {medals:p.medals,hqMedalLevel:p.hqMedalLevel};
  }
  clanRoster(id){
    const a=this.allianceRow(id);
    return a ? this.allianceReal(id).map(m=>m.player).concat(a.bots) : [];
  }
  checkOpponent(uid,me,id,p,rival){
    if(Math.abs(me.hq-p.hq)>4)reject('บ้านเป็ดต้องห่างกันไม่เกิน 4 เลเวล');
    const own=this.allianceMine(uid)?.alliance;
    if(own && this.clanRoster(own).includes(id))reject('บุกพันธมิตรเดียวกันไม่ได้');
    if(rival!=null && (!own || typeof rival!=='string' || !this.clanRoster(rival).includes(id)))
      reject('สมาชิกพันธมิตรเปลี่ยนแล้ว กรุณาค้นหาอีกครั้ง');
  }
  // One strike back per raid, within a day. It goes through the raider's shield, never at someone who is playing.
  revengeOn(uid,id,t){
    const r=typeof id==='string'&&this.sql('SELECT * FROM replays WHERE id=? AND owner=?').get(id,uid);
    if(!r||r.used||r.at<t-REVENGE_MS)reject('หมดเวลาล้างแค้นหรือใช้สิทธิ์ไปแล้ว');
    const p=this.player(r.attacker);
    if(!p||Math.max(p.onlineUntil,p.lockedUntil)>t)reject('ผู้บุกกำลังเล่นอยู่ ลองล้างแค้นอีกครั้งในอีกสักครู่');
    const own=this.allianceMine(uid)?.alliance;
    if(own&&this.clanRoster(own).includes(r.attacker))reject('บุกพันธมิตรเดียวกันไม่ได้');
    return {r,p};
  }
  getReplay(uid,d){
    const r=typeof d.id==='string'&&this.sql('SELECT * FROM replays WHERE id=? AND owner=?').get(d.id,uid);
    if(!r)reject('ไม่มีภาพย้อนหลังของการบุกนี้แล้ว',404);
    const {events,ticks}=JSON.parse(r.input);
    return {battle:JSON.parse(r.battle),events,ticks};
  }
  findOpponent(uid,d,t) {
    const me=this.player(uid);if(!me)reject('กรุณาซิงก์ฐานก่อน');
    if(d.revenge!=null){
      const {r,p}=this.revengeOn(uid,d.revenge,t);
      return {id:r.attacker,revenge:r.id,back:r.lost,isBot:p.isBot,name:p.name,hq:p.hq,ground:p.ground||0,medals:p.medals+(p.isBot?0:2*(p.hqMedalLevel||p.hq)),loot:loot(stock(p,t)),...sight(p,r.attacker,d,t)};
    }
    const botsOnly=d.botsOnly===true?1:0;
    const recent=Array.isArray(d.skip)?d.skip.slice(-12).filter(id=>typeof id==='string'):[];
    return this.atomic(()=>{
      const own=this.allianceMine(uid)?.alliance;
      const allies=own?this.clanRoster(own):[];
      const rival=d.rivalId;
      if(rival!=null){
        if(!own||typeof rival!=='string'||rival===own||!d.rivalKey)reject('เลือกสมาชิกต่างพันธมิตร');
        const id=this.clanRoster(rival).find(pid=>allyKey(pid)===d.rivalKey);
        const p=id&&this.player(id);
        if(!p||id===uid||Math.max(p.onlineUntil,p.shieldUntil,p.lockedUntil)>t||(!p.isBot&&p.onlineUntil<t-INACTIVE_MS))reject('ฐานนี้ไม่ว่างแล้ว');
        this.checkOpponent(uid,me,id,p,rival);
        return {id,rivalId:rival,isBot:p.isBot,name:p.name,hq:p.hq,ground:p.ground||0,medals:p.medals+(p.isBot?0:2*(p.hqMedalLevel||p.hq)),loot:loot(stock(p,t)),...sight(p,id,d,t)};
      }
      const draw=this.sql(`SELECT p.id FROM players p WHERE p.id<>? AND p.online<=? AND p.shield<=? AND p.locked<=?
        AND json_extract(p.state,'$.hq') BETWEEN ? AND ?
        AND p.id NOT IN (SELECT value FROM json_each(?))
        AND (p.bot=1 OR p.online>=?)
        AND (?=0 OR p.bot=1) AND (?=1 OR json_extract(p.state,'$.field') IS NULL) AND NOT EXISTS (
          SELECT 1 FROM scout_history h WHERE h.owner=? AND h.bots_only=? AND h.target=p.id)
        ORDER BY p.id IN (SELECT value FROM json_each(?)),random() LIMIT 1`);
      const pick=(avoid)=>draw.get(uid,t,t,t,me.hq-4,me.hq+4,JSON.stringify(allies),t-INACTIVE_MS,botsOnly,d.fieldVersion===1?1:0,uid,botsOnly,JSON.stringify(avoid));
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
      return {id:target.id,isBot:p.isBot,name:p.name,hq:p.hq,ground:p.ground||0,medals:p.medals+(p.isBot?0:2*(p.hqMedalLevel||p.hq)),loot:loot(stock(p,t)),...sight(p,target.id,d,t)};
    });
  }
  startAttack(uid,d,t) {
    if(typeof d.nonce!=='string'||!/^[-\w]{1,128}$/.test(d.nonce)||typeof d.target!=='string') reject('รหัสการบุกไม่ถูกต้อง',400);
    const id=createHash('sha256').update(uid+'|'+d.nonce).digest('hex');
    return this.atomic(()=>{
      if(this.islandAttackActive(uid,t))reject('กำลังรบในสงครามพันธมิตร');
      const old=this.sql('SELECT * FROM attacks WHERE id=?').get(id);
      if(old){
        if(old.target===d.target && old.expires>t && old.submitted===null) return {id,battle:JSON.parse(old.battle),remaining:old.expires-t};
        reject('การบุกครั้งนี้สิ้นสุดแล้ว');
      }
      if(this.sql('SELECT 1 FROM attacks WHERE input IS NOT NULL LIMIT 1 OFFSET 63').get())
        reject('มีผลการบุกกำลังตรวจจำนวนมาก กรุณาลองเริ่มบุกอีกครั้ง',503);
      const me=this.player(uid), p=this.player(d.target);
      if(!me || me.active || me.lockedUntil>t || !p || uid===d.target || Math.max(p.onlineUntil,d.revenge!=null?0:p.shieldUntil,p.lockedUntil)>t) reject('ฐานนี้ไม่ว่างแล้ว ลองค้นหาฐานถัดไป');
      const strike=d.revenge!=null?this.revengeOn(uid,d.revenge,t).r:null;
      if(strike&&strike.attacker!==d.target)reject('ฐานนี้ไม่ว่างแล้ว');
      if(!strike)this.checkOpponent(uid,me,d.target,p,d.rivalId);
      if(d.rivalId!=null&&!p.isBot&&p.onlineUntil<t-INACTIVE_MS)reject('ฐานนี้ไม่ว่างแล้ว');
      if (!p.isBot && d.allianceVersion!==1) reject('กรุณาเปิดเกมใหม่เพื่อรับแพตช์พันธมิตรก่อนบุกผู้เล่น');
      if (!p.isBot && d.guardVersion!==1) reject('กรุณาเปิดเกมใหม่เพื่อรับแพตช์ผู้พันเฝ้าฐานก่อนบุกผู้เล่น');
      if (p.field && d.fieldVersion!==1) reject(NEW_MAPS);
      const seen=sight(p,d.target,d,t), lock=lockFor(seen.field);
      const modern=d.honeyVersion===1 && d.fieldVersion===1;
      if(modern!==(me.honeyVersion===1))reject(NEW_MAPS);
      const army=checked(()=>roster(me.layout,d.army,d.resting,modern)), expires=t+lock;
      const custom=modern&&d.kitVersion===1, maker=custom&&me.maker||undefined, makers=custom&&me.makers||undefined;
      for(const k of Object.keys(army.army))if(engine.isMaker(k)&&!(k==='maker'?maker:makers?.[k]))reject('บันทึกแบบทหารก่อนบุก',400);
      const fitness = checked(() => fitnessRoster(me.layout, supportsFitness(d.fitnessVersion) ? d.fitness : {}, army.army));
      const battle={...army,...(maker||makers?{maker,makers,studioLevel:engine.stationLevel("studio",me.layout)}:{}),fitness,baseGuard:p.isBot?0:1,rewardChoice:d.rewardChoice===1 && d.commandVersion===1,commandVersion:d.commandVersion===1?1:0,fitnessVersion:d.fitnessVersion === 2 ? 2 : 1,buildings:seen.layout,...(seen.field?{field:seen.field}:{}),cats:[],loot:modern?seen.loot:loot(stock(p,t)),...(modern&&seen.jarFill!==undefined?{jarFill:seen.jarFill,jarShare:seen.jarShare}:{}),...(modern?{honeyVersion:1,mods:{studio:me.mods?.studio,forge:p.mods?.forge}}:{}),name:p.name,startedAt:t,seed:randomInt(1,2147483647)};
      if(modern&&d.kitVersion===1&&d.specVersion===1)battle.specVersion=1;
      // Seasonings and weapons fitted in the troop workshop, cut down to what its level can make.
      if(modern&&d.arms&&typeof d.arms==='object'){const arms=engine.armsFor(army.army,d.arms,engine.stationLevel('studio',me.layout));if(Object.keys(arms).length)battle.arms=arms;}
      if(strike){battle.revenge={id:strike.id,back:strike.lost};this.sql('UPDATE replays SET used=1 WHERE id=?').run(strike.id);}
      if(d.aidVersion===1) battle.aids=checked(()=>aidRoster(me.layout,d.aids));
      if(d.allianceVersion===1) Object.assign(battle,this.allianceBattle(uid,d.target,p));
      if(this.islandEnabled&&modern&&d.islandVersion===1){
        const mine=this.allianceMine(uid),theirs=this.allianceMine(d.target);
        const attack=mine&&this.islandBindLoan(mine.alliance,uid,'attack',id);
        const defend=theirs&&!p.isBot&&nestLevel(p.layout)&&this.islandBindLoan(theirs.alliance,d.target,'defense',id);
        if(attack){battle.islandSupport=1;battle.islandLoan=attack.id;battle.ally=attack.troops;}
        if(defend){battle.islandSupport=1;battle.islandDefenseLoan=defend.id;battle.nestGuards=defend.troops;}
      }
      this.sql('INSERT INTO attacks(id,owner,target,expires,battle) VALUES(?,?,?,?,?)').run(id,uid,d.target,expires,JSON.stringify(battle));
      this.put(uid,{...me,active:id,onlineUntil:expires});this.put(d.target,{...p,lockedUntil:expires,lock:id});
      return {id,battle,remaining:lock};
    });
  }
  finishAttack(uid,d,t) {
    if(typeof d.id!=='string') reject('รหัสการบุกไม่ถูกต้อง',400);
    const row=this.sql('SELECT owner,result,submitted,expires FROM attacks WHERE id=?').get(d.id);
    if(!row||row.owner!==uid) reject('ไม่พบการบุกของฐานนี้',404);
    if(row.result) return JSON.parse(row.result);
    if(row.submitted===null) {
      const expired=t>=row.expires;
      if(!expired && (!Array.isArray(d.events)||d.events.length>5000||!Number.isInteger(d.ticks)||d.ticks<0||d.ticks>7201)) reject('ข้อมูลผลการบุกไม่ถูกต้อง',400);
      this.sql('UPDATE attacks SET submitted=?,input=? WHERE id=? AND submitted IS NULL')
        .run(t,JSON.stringify(expired?{ticks:0,events:[]}:{ticks:d.ticks,events:d.events}),d.id);
    }
    return {pending:true};
  }
  expire(t) {
    this.islandExpire(t);
    this.sql(`UPDATE attacks SET submitted=?,input='{"ticks":0,"events":[]}' WHERE id IN
      (SELECT id FROM attacks WHERE submitted IS NULL AND expires<=? ORDER BY expires LIMIT 16)`).run(t,t);
  }
  nextJob() {
    const normal=this.sql('SELECT id,battle,input,submitted,expires FROM attacks WHERE input IS NOT NULL ORDER BY submitted LIMIT 1').get(),war=this.islandJob();
    return war&&(!normal||war.submitted<normal.submitted)?war:normal;
  }
  apply(id,sim,t) {
    if(this.islandApply(id,sim,t))return;
    return this.atomic(()=>{
      const a=this.sql('SELECT * FROM attacks WHERE id=?').get(id);
      if(!a||a.result||a.submitted===null) return;
      const p=this.player(a.target), me=this.player(a.owner), timely=a.submitted<a.expires;
      const battle=JSON.parse(a.battle);
      const award=settlement(timely?sim:zero(),battle,p,t);
      me.medals+=award.medalsEarned;
      const caps=capsFor(me);
      // A revenge worth one star brings back what that raid took.
      const back=battle.revenge&&timely&&award.stars>0?battle.revenge.back:0;
      me.res=amounts(k=>Math.min(caps[k],me.res[k]+award.got[k]+(k==='honey'?back:0)));
      if(me.active===id){delete me.active;me.onlineUntil=t+95000;}
      this.put(a.owner,me);
      if(p.lock===id){delete p.lock;p.lockedUntil=0;}
      if(timely){
        const balance=stock(p,t);
        const lost=battle.honeyVersion===1||p.honeyVersion===1?
          raidLoss(p,battle,balance.honey,award.got.honey,timely&&sim?sim.jar:0):award.got;
        p.res=amounts(k=>balance[k]-lost[k]);
        p.shieldUntil=Math.max(p.shieldUntil,award.shieldUntil);
        if(p.isBot) p.stockAt=t;
        else {
          p.seq++;
          const body={seq:p.seq,id,attacker:me.name,stars:award.stars,pct:award.pct,lost,time:t};
          this.sql('INSERT INTO reports VALUES(?,?,?)').run(a.target,p.seq,JSON.stringify(body));
          if(battle.field&&a.input){
            this.sql('INSERT OR REPLACE INTO replays(id,owner,attacker,at,lost,used,battle,input) VALUES(?,?,?,?,?,?,?,?)').run(id,a.target,a.owner,t,lost.honey,battle.revenge?1:0,a.battle,a.input);
            this.sql('DELETE FROM replays WHERE owner=? AND id NOT IN (SELECT id FROM replays WHERE owner=? ORDER BY at DESC LIMIT 10)').run(a.target,a.target);
            this.sql('DELETE FROM replays WHERE at<?').run(t-REPLAY_MS);
          }
        }
      }
      this.put(a.target,p);
      const result={...award,...(battle.revenge?{revenge:battle.revenge.id,back}:{}),medals:me.medals,expired:!timely};
      if(battle.rewardChoice && timely && (award.stars || Object.values(award.got).some(n=>n>0))) {
        result.videoTicket=randomUUID(); result.offerUntil=t+86400000;
        this.sql('INSERT INTO raid_videos(ticket,attack,issued) VALUES(?,?,?)').run(result.videoTicket,id,t);
      }
      if(timely) this.allianceSettle(a.owner,a.target,battle,sim||{});
      if(this.islandEnabled&&battle.islandSupport){
        if(battle.islandLoan)this.islandCloseLoan(battle.islandLoan,id,timely?sim?.allyLost:[]);
        if(battle.islandDefenseLoan)this.islandCloseLoan(battle.islandDefenseLoan,id,timely?sim?.guardsLost:[]);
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
        const caps=capsFor(me);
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
  publishPlan(uid,d,t) {
    const kind=d.kind;
    if(!['forge','studio'].includes(kind))reject('Invalid workshop',400);
    if(d.remove===true){
      this.sql('DELETE FROM public_plans WHERE player=? AND kind=?').run(uid,kind);
      return {removed:true};
    }
    const owner=this.player(uid),need=engine.kitLevel(d.parts,kind==='forge');
    if(!owner||!owner.kitVersion||need>engine.stationLevel(kind,owner.layout))reject('อัปเกรดโรงงานก่อน',400);
    const prev=this.sql('SELECT updated,parts FROM public_plans WHERE player=? AND kind=?').get(uid,kind);
    const parts=JSON.stringify(d.parts);
    if(prev&&parts===prev.parts)return {published:true};
    if(prev&&t-prev.updated<10000)reject('รอ 10 วินาทีก่อนเปลี่ยนแบบ');
    this.sql('INSERT OR REPLACE INTO public_plans VALUES(?,?,?,?)').run(uid,kind,parts,t);
    return {published:true};
  }
  listPlans(uid,d) {
    if(!['forge','studio'].includes(d.kind))reject('Invalid workshop',400);
    const rows=this.sql('SELECT player,parts FROM public_plans WHERE kind=? ORDER BY updated DESC LIMIT 48').all(d.kind);
    return {plans:rows.map(r=>({parts:JSON.parse(r.parts),mine:r.player===uid}))};
  }
  visitBase(uid,d) {
    if(typeof d.visitKey!=='string' || !/^[0-9a-f]{32}$/.test(d.visitKey)) reject('ไม่พบฐานผู้เล่น',404);
    const row=this.sql(`SELECT id,layout,json_extract(state,'$.field') field,json_extract(state,'$.name') name,json_extract(state,'$.hq') hq,
      json_extract(state,'$.ground') ground,(${rankedScore}) medals FROM players
      WHERE bot=0 AND json_extract(state,'$.visitKey')=?`).get(d.visitKey);
    if(!row) reject('ไม่พบฐานผู้เล่น',404);
    if(row.field && d.fieldVersion!==1) reject(NEW_MAPS);
    return {name:row.name,hq:row.hq,ground:row.ground||0,medals:row.medals,
      ...sight(this.player(row.id),row.id,d,0)};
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
// alliance and leave one by one as real players join. Players type their own chat (filtered, reportable); helper
// ducks answer now and then with preset lines, stored as numbers.
// The nest (alliance building) holds donated troops: they land with the owner's raid or defend the owner's base.
const ALLIANCE_MAX=10, ALLIANCE_BOTS=true, ALLIANCE_TROOPS=true, ALLIANCE_MIN_HQ=3, CHAT_KEEP=120;
const BOT_MESSAGES=[0,1,2,3,4,5,6,7,8,9];   // preset ids helper ducks may post (no shop, video or spending nudges)
const PRESET_COUNT=16, CHAT_MAX=120, BADGES=12, DESC_COUNT=8, TYPES=['open','request','closed'];
const NEST_SPACE=[0,10,15,20,25,30], REQUEST_EVERY=600000, DONOR_UNITS=5, HELPER_DELAY=25000;
const ROLES=['member','elder','co','leader'];
// Helper-duck answers to a typed line, picked by what it says (preset ids only, never shop or video nudges).
const BOT_REPLIES=[
  [/สวัสดี|หวัดดี|ดีจ้า|ดีครับ|ดีค่ะ|hello|\bhi\b|ทัก/i,[0,8,9]],
  [/ขอบคุณ|ขอบใจ|thank|thx|แต๊งกิ้ว/i,[8,15,1]],
  [/555|ฮ่า|ขำ|lol|haha/i,[14,8]],
  [/บุก|รบ|ปล้น|แมว|attack|raid/i,[4,1,2]],
  [/ภารกิจ|ดาว|mission|star/i,[10,5,1]],
  [/อัป|อัพ|เลเวล|upgrade|level/i,[15,1,2]],
  [/ฝันดี|นอน|ไปละ|ไปก่อน|บาย|bye|night/i,[6,11,8]],
  [/เช้า|morning/i,[7,8]],
  [/ขอโทษ|sorry|โทษที/i,[13,8]],
  [/ทหาร|ส่ง|ช่วย|help|troop/i,[1,8,3]],
];
const BOT_ANY=[1,2,8,14,15];
// Masked before a typed line is stored: strong profanity, links and long digit runs (phone or chat ids).
const CHAT_BLOCK=[/ควย|เหี้ย|เหี่ย|สัส|ไอ้สัตว์|อีสัตว์|สัตว์นรก|เย็ด|หี(?!บ)|แตด|ระยำ|อีดอก|อีควาย|ไอ้ควาย|ชาติหมา|พ่อมึงตาย|แม่มึงตาย|จัญไร/g,
  /f+u+c+k+|sh[i1]t|b[i1]tch|d[i1]ck|puss(y|ies)|c+u+n+t|asshole|nigg/gi,
  /(https?:\/\/|www\.)\S+|\b[\w-]+\.(com|net|org|co|me|ly|gg|xyz|io|th)\b\S*/gi, /\d[\d\s-]{6,}\d/g];
function cleanChat(raw){
  let text=String(raw).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
  if(!text) return '';
  text=Array.from(text).slice(0,CHAT_MAX).join('');
  for(const re of CHAT_BLOCK) text=text.replace(re,m=>'*'.repeat(Math.min(6,Array.from(m).length)));
  return text;
}
function botReply(text,random){
  const hit=BOT_REPLIES.find(([re])=>re.test(text)), pool=hit?hit[1]:BOT_ANY;
  return pool[Math.floor(random()*pool.length)];
}
const STARTERS=[
  ['กองพันเป็ดทอง',0,3,6],['ก๊วนก้าบริมคลอง',1,3,6],['เป็ดซ่าท้าลุย',2,4,8],['ขนฟูไม่กลัวใคร',3,4,8],
  ['หน่วยไข่เจียว',4,5,9],['พันธมิตรบึงใหญ่',5,6,10],['เป็ดเหล็กหัวแข็ง',6,7,11],['สายลมปีกเร็ว',7,8,12],
  ['อัศวินหนองน้ำ',8,9,13],['ทัพเป็ดสุวรรณ',9,10,15],['เป็ดราชันย์',10,11,15],['ก้าบก้าบยูไนเต็ด',11,3,15]
];
function bangkokDay(t){return new Date(t+7*3600000).toISOString().slice(0,10);}
function allianceGoal(members){return 12+members*6;}
function allianceLevel(xp){return Math.min(10,1+Math.floor(Math.sqrt(Math.max(0,xp)/40)));}
function allianceLevelXp(level){return level>=10?null:40*level*level;}
function allianceReward(hq,level){const k=1+.05*(level-1);
  return {honey:Math.round(1500*hq*k),veggie:Math.round(1500*hq*k),syrup:hq>=5?Math.round(15*hq*k):0};}
function seeded(seed){let x=seed>>>0||1;return()=>{x^=x<<13;x>>>=0;x^=x>>17;x^=x<<5;x>>>=0;return x/4294967296;};}
function allyKey(pid){return createHash('sha256').update('ally:'+pid).digest('hex').slice(0,10);}
function rank(role){return Math.max(0,ROLES.indexOf(role));}
function nestLevel(layout){return (layout||[]).find(b=>b.k==='alliance')?.lv||0;}
function troopSpace(k){return game.U[k]?.space||1;}
function nestLoad(troops){return troops.reduce((n,u)=>n+troopSpace(u.k),0);}
function fitnessCap(layout){return (layout||[]).reduce((m,b)=>b.k==='fitness'?Math.max(m,b.lv):m,0);}
function donatable(k,layout){
  const u=Object.hasOwn(game.U,k)&&game.U[k];
  return !!u && !u.hero && !u.hidden && ((u.unlock||1)<=game.limits(layout).yard || engine.stationLevel("hangar",layout)>=engine.AIR_LEVEL[k]);
}
const allianceMethods={
  allianceSetup(){
    this.db.exec(`CREATE TABLE IF NOT EXISTS alliances(id TEXT PRIMARY KEY, name TEXT NOT NULL, badge INTEGER NOT NULL,
        lo INTEGER NOT NULL, hi INTEGER NOT NULL, starter INTEGER NOT NULL, bots TEXT NOT NULL, mission TEXT NOT NULL,
        tick INTEGER NOT NULL, seq INTEGER NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS alliance_members(player TEXT PRIMARY KEY, alliance TEXT NOT NULL, role TEXT NOT NULL,
        joined INTEGER NOT NULL, claimed TEXT, given TEXT, chat_at INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS alliance_roster ON alliance_members(alliance);
      CREATE TABLE IF NOT EXISTS alliance_chat(alliance TEXT NOT NULL, seq INTEGER NOT NULL, at INTEGER NOT NULL,
        who TEXT NOT NULL, kind TEXT NOT NULL, msg INTEGER NOT NULL, PRIMARY KEY(alliance,seq));
      CREATE TABLE IF NOT EXISTS alliance_reports(id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, reporter TEXT NOT NULL,
        target TEXT NOT NULL, alliance TEXT NOT NULL, seq INTEGER NOT NULL, text TEXT, UNIQUE(reporter,alliance,seq));
      CREATE TABLE IF NOT EXISTS alliance_nest(player TEXT PRIMARY KEY, troops TEXT NOT NULL, next INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS alliance_requests(id INTEGER PRIMARY KEY AUTOINCREMENT, alliance TEXT NOT NULL, player TEXT NOT NULL,
        at INTEGER NOT NULL, cap INTEGER NOT NULL, got INTEGER NOT NULL, open INTEGER NOT NULL, donors TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS open_requests ON alliance_requests(alliance) WHERE open=1;
      CREATE TABLE IF NOT EXISTS alliance_joinreqs(alliance TEXT NOT NULL, player TEXT NOT NULL, at INTEGER NOT NULL,
        PRIMARY KEY(alliance,player));`);
    const add=(table,col,def)=>{
      if(!this.db.prepare(`PRAGMA table_info(${table})`).all().some(c=>c.name===col)) this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
    };
    add('alliances','xp','INTEGER NOT NULL DEFAULT 0'); add('alliances','type',"TEXT NOT NULL DEFAULT 'open'");
    add('alliances','min_hq','INTEGER NOT NULL DEFAULT 3'); add('alliances','descr','INTEGER NOT NULL DEFAULT 0');
    add('alliances','botinfo',"TEXT NOT NULL DEFAULT '{}'"); add('alliances','reply',"TEXT NOT NULL DEFAULT ''");
    add('alliance_chat','text','TEXT');
    add('alliance_members','donated','INTEGER NOT NULL DEFAULT 0'); add('alliance_members','received','INTEGER NOT NULL DEFAULT 0');
    add('alliance_members','req_at','INTEGER NOT NULL DEFAULT 0');
    const t=Date.now();
    STARTERS.forEach(([name,badge,lo,hi],i)=>{
      const id='starter-'+(i+1);
      if(this.sql('SELECT 1 FROM alliances WHERE id=?').get(id)) return;
      this.sql(`INSERT INTO alliances(id,name,badge,lo,hi,starter,bots,mission,tick,seq,created,min_hq)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(id,name,badge,lo,hi,1,'[]',JSON.stringify({day:bangkokDay(t),stars:0}),t,0,t,3);
    });
  },
  allianceRow(id){const a=this.sql('SELECT * FROM alliances WHERE id=?').get(id); if(!a) return null;
    return {...a,bots:JSON.parse(a.bots),mission:JSON.parse(a.mission),botinfo:JSON.parse(a.botinfo||'{}'),reply:a.reply?JSON.parse(a.reply):null};},
  allianceSave(a){this.sql('UPDATE alliances SET bots=?,mission=?,tick=?,seq=?,xp=?,botinfo=?,reply=? WHERE id=?')
    .run(JSON.stringify(a.bots),JSON.stringify(a.mission),a.tick,a.seq,a.xp,JSON.stringify(a.botinfo),a.reply?JSON.stringify(a.reply):'',a.id);},
  allianceReal(id){return this.sql('SELECT * FROM alliance_members WHERE alliance=? ORDER BY joined').all(id);},
  allianceSay(a,t,who,kind,msg,text){
    a.seq++;
    this.sql('INSERT INTO alliance_chat(alliance,seq,at,who,kind,msg,text) VALUES(?,?,?,?,?,?,?)').run(a.id,a.seq,t,who,kind,msg,text||null);
    this.sql('DELETE FROM alliance_chat WHERE alliance=? AND seq<=?').run(a.id,a.seq-CHAT_KEEP);
  },
  // Keep helper ducks at about half the alliance: one leaves for each real player who joins.
  allianceBots(id,t,quiet){
    const a=this.allianceRow(id), real=this.allianceReal(id).length;
    const want=ALLIANCE_BOTS ? Math.max(0,Math.min(5,6-real,ALLIANCE_MAX-real)) : 0;
    while(a.bots.length>want){const gone=a.bots.pop(); delete a.botinfo[gone]; if(!quiet) this.allianceSay(a,t,gone,'leave',0);}
    if(a.bots.length<want){
      const pool=this.sql(`SELECT id FROM players WHERE bot=1 AND json_extract(state,'$.hq') BETWEEN ? AND ?
        AND id NOT IN (SELECT value FROM alliances, json_each(alliances.bots)) ORDER BY random() LIMIT ?`).all(a.lo,a.hi,want-a.bots.length);
      for(const {id:bot} of pool){a.bots.push(bot); if(!quiet) this.allianceSay(a,t,bot,'join',0);}
    }
    this.allianceSave(a); return a;
  },
  // Helper ducks act while nobody is looking: a few messages, mission stars and troops for open requests.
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
    // A helper duck answers a typed line a little later, like a friend glancing at the chat.
    if(a.reply && t>=a.reply.at){
      const r=a.reply; a.reply=null;
      if(a.bots.includes(r.bot) && t-r.at<3600000) this.allianceSay(a,r.at,r.bot,'msg',r.msg);
    }
    if(ALLIANCE_TROOPS && a.bots.length) this.allianceHelpers(a,t);
    this.allianceSave(a);
  },
  // One helper duck answers an open request every 25 s, each with up to five troops the requester could train.
  allianceHelpers(a,t){
    for(const r of this.sql('SELECT * FROM alliance_requests WHERE alliance=? AND open=1').all(a.id)){
      const donors=JSON.parse(r.donors), owner=this.player(r.player); if(!owner) continue;
      const turns=Math.min(a.bots.length,Math.floor((t-r.at)/HELPER_DELAY));
      const kinds=Object.keys(game.U).filter(k=>donatable(k,owner.layout)).sort((x,y)=>(game.U[x].unlock||1)-(game.U[y].unlock||1));
      if(!kinds.length) continue;
      for(let i=0;i<turns && r.open;i++){
        const bot=a.bots[i]; if(donors[bot]) continue;
        const pickFrom=kinds.slice(-3), random=seeded(r.id*7919+i);
        let given=0;
        while(given<DONOR_UNITS){
          const k=pickFrom[Math.floor(random()*pickFrom.length)], fit=r.cap-r.got;
          const choice=troopSpace(k)<=fit ? k : kinds.find(q=>troopSpace(q)<=fit);
          if(!choice) break;
          if(!this.allianceGive(a,r,bot,owner.id||r.player,choice,0,t,true)) break;
          given++;
        }
        donors[bot]=given||1; if(given) a.botinfo[bot]={...(a.botinfo[bot]||{}),donated:(a.botinfo[bot]?.donated||0)+given};
        this.sql('UPDATE alliance_requests SET donors=? WHERE id=?').run(JSON.stringify(donors),r.id);
        r.donors=JSON.stringify(donors);
      }
    }
  },
  nestOf(pid){const row=this.sql('SELECT * FROM alliance_nest WHERE player=?').get(pid);
    return row?{troops:JSON.parse(row.troops),next:row.next}:{troops:[],next:1};},
  nestSave(pid,nest){this.sql('INSERT INTO alliance_nest VALUES(?,?,?) ON CONFLICT(player) DO UPDATE SET troops=excluded.troops,next=excluded.next')
    .run(pid,JSON.stringify(nest.troops),nest.next);},
  // Put one troop into a requester's nest. Returns false when it no longer fits.
  allianceGive(a,r,donor,owner,k,rankValue,t,helper){
    const p=this.player(r.player); if(!p) return false;
    const nest=this.nestOf(r.player), cap=NEST_SPACE[nestLevel(p.layout)]||0, space=troopSpace(k);
    if(nestLoad(nest.troops)+space>cap || r.got+space>r.cap) return false;
    nest.troops.push({id:nest.next++,k,rank:rankValue}); this.nestSave(r.player,nest);
    r.got+=space; if(r.got>=r.cap || nestLoad(nest.troops)>=cap) r.open=0;
    this.sql('UPDATE alliance_requests SET got=?,open=? WHERE id=?').run(r.got,r.open,r.id);
    this.sql('UPDATE alliance_members SET received=received+1 WHERE player=?').run(r.player);
    if(!helper) this.sql('UPDATE alliance_members SET donated=donated+1 WHERE player=?').run(donor);
    a.xp=(a.xp||0)+1;
    return true;
  },
  allianceMine(uid){return this.sql('SELECT * FROM alliance_members WHERE player=?').get(uid);},
  alliancePlayer(uid){
    const p=this.player(uid); if(!p) reject('กรุณาซิงก์ฐานก่อน');
    if((p.hq||1)<ALLIANCE_MIN_HQ) reject('พันธมิตรเปิดเมื่อบ้านเป็ดเลเวล 3');
    return p;
  },
  allianceView(uid,id,t){
    const a=this.allianceRow(id); this.allianceTick(a,t);
    const real=this.allianceReal(id), me=this.allianceMine(uid), mine=!!me && me.alliance===id;
    const member=(pid,m)=>{const p=this.player(pid)||{}; const bot=!!p.isBot, info=bot?a.botinfo[pid]||{}:m;
      const online=bot ? parseInt(createHash('sha256').update(pid+':'+Math.floor(t/1800000)).digest('hex').slice(0,8),16)/4294967296<.45 : (p.onlineUntil||0)>t;
      return {id:pid===uid?'me':allyKey(pid),name:p.name||'ฐานเป็ด',hq:p.hq||1,medals:p.medals||0,role:(bot?info.role:m.role)||'member',online,
        donated:info.donated||0,received:info.received||0};};
    const members=real.map(m=>member(m.player,m)).concat(a.bots.map(b=>member(b,null)));
    const names=new Map(); for(const m of real) names.set(m.player,this.player(m.player)?.name||'ฐานเป็ด');
    const joinreqs=new Set(this.sql('SELECT player FROM alliance_joinreqs WHERE alliance=?').all(id).map(r=>r.player));
    const chat=mine ? this.sql('SELECT seq,at,who,kind,msg,text FROM alliance_chat WHERE alliance=? ORDER BY seq DESC LIMIT 40').all(id).reverse()
      .map(c=>{
        const line={seq:c.seq,at:c.at,mine:c.who===uid,name:names.get(c.who)||this.player(c.who)?.name||'ฐานเป็ด',kind:c.kind,msg:c.msg};
        if(c.kind==='msg'){ line.who=allyKey(c.who); if(c.text) line.text=c.text; }
        if(c.kind==='request'){
          const r=this.sql('SELECT * FROM alliance_requests WHERE id=?').get(c.msg);
          if(!r) return null;
          const donors=JSON.parse(r.donors);
          line.req={id:r.id,got:r.got,cap:r.cap,open:!!r.open,given:donors[uid]||0,limit:DONOR_UNITS};
        }
        if(c.kind==='joinreq') { line.who=allyKey(c.who); line.pending=joinreqs.has(c.who); line.hq=this.player(c.who)?.hq||1; }
        if(c.kind==='promote'||c.kind==='demote'||c.kind==='kick') line.role=ROLES[c.msg]||'member';
        return line;
      }).filter(Boolean) : [];
    const goal=allianceGoal(members.length), done=a.mission.stars>=goal, level=allianceLevel(a.xp||0);
    const view={id:a.id,name:a.name,badge:a.badge,lo:a.lo,hi:a.hi,max:ALLIANCE_MAX,members,chat,seq:a.seq,
      type:a.type,minHq:a.min_hq,desc:a.descr,level,xp:a.xp||0,nextXp:allianceLevelXp(level),
      role:mine?me.role:null,
      mission:{stars:Math.min(a.mission.stars,goal),goal,done,claimed:mine && me.claimed===a.mission.day}};
    if(mine){
      const p=this.player(uid), nest=this.nestOf(uid);
      // Active requests remain visible even after they scroll out of chat.
      view.requests=this.sql('SELECT * FROM alliance_requests WHERE alliance=? AND open=1 ORDER BY at DESC').all(id)
        .filter(r=>names.has(r.player)).map(r=>({name:names.get(r.player),mine:r.player===uid,at:r.at,
          req:{id:r.id,got:r.got,cap:r.cap,open:true,given:JSON.parse(r.donors)[uid]||0,limit:DONOR_UNITS}}));
      view.nest={cap:NEST_SPACE[nestLevel(p?.layout)]||0,troops:nest.troops.map(({k,rank})=>({k,rank})),
        requestAt:me.req_at+REQUEST_EVERY,troopsOn:ALLIANCE_TROOPS};
    }
    return view;
  },
  allianceState(uid,d,t){
    const me=this.allianceMine(uid);
    if(!me){
      const nest=this.nestOf(uid);
      return {none:true,minHq:ALLIANCE_MIN_HQ,nest:{cap:0,troops:nest.troops.map(({k,rank})=>({k,rank}))}};
    }
    return {alliance:this.allianceView(uid,me.alliance,t)};
  },
  // Look at another alliance before joining: members, rules and level, without its chat.
  allianceInfo(uid,d,t){
    if(!this.allianceRow(String(d.id||''))) reject('ไม่พบพันธมิตรนี้',404);
    const me=this.allianceMine(uid), view=this.allianceView(uid,String(d.id),t);
    const asked=!!this.sql('SELECT 1 FROM alliance_joinreqs WHERE alliance=? AND player=?').get(view.id,uid);
    if(me && me.alliance!==view.id){
      const myHQ=this.player(uid).hq;
      for(const pid of this.clanRoster(view.id)){
        const p=this.player(pid),m=view.members.find(v=>v.id===allyKey(pid));
        if(m&&p)m.raidStatus=Math.abs(p.hq-myHQ)>4?'level':
          Math.max(p.onlineUntil,p.shieldUntil,p.lockedUntil)>t||(!p.isBot&&p.onlineUntil<t-INACTIVE_MS)?'busy':'ready';
      }
    }
    delete view.nest;
    return {info:{...view,chat:[],mine:!!me && me.alliance===view.id,inAlliance:!!me,asked}};
  },
  allianceList(uid,d,t){
    const p=this.alliancePlayer(uid), q=typeof d.q==='string'?d.q.trim().slice(0,20):'';
    const rows=this.sql(`SELECT a.*, (SELECT count(*) FROM alliance_members m WHERE m.alliance=a.id) real FROM alliances a
      WHERE (?='' OR instr(lower(a.name),lower(?))>0) ORDER BY abs((a.lo+a.hi)/2.0-?) , real DESC LIMIT 40`).all(q,q,p.hq||3);
    if(d.rivals===true){
      const own=this.allianceMine(uid)?.alliance;if(!own)reject('เข้าพันธมิตรก่อน');
      const ready=this.sql(`SELECT count(*) n FROM players WHERE id IN (
        SELECT player FROM alliance_members WHERE alliance=? UNION ALL SELECT value FROM json_each(?))
        AND online<=? AND shield<=? AND locked<=? AND (bot=1 OR online>=?)
        AND json_extract(state,'$.hq') BETWEEN ? AND ?`);
      return {list:rows.filter(r=>r.id!==own).map(r=>({id:r.id,name:r.name,badge:r.badge,level:allianceLevel(r.xp||0),
        ready:ready.get(r.id,r.bots,t,t,t,t-INACTIVE_MS,p.hq-4,p.hq+4).n,
        count:r.real+JSON.parse(r.bots).length,max:ALLIANCE_MAX,type:r.type,minHq:r.min_hq})).sort((a,b)=>b.ready-a.ready)};
    }
    return {list:rows.map(r=>({id:r.id,name:r.name,badge:r.badge,lo:r.lo,hi:r.hi,type:r.type,minHq:r.min_hq,level:allianceLevel(r.xp||0),
      count:r.real+JSON.parse(r.bots).length,max:ALLIANCE_MAX})).filter(r=>q || (r.count<r.max && r.type!=='closed' && r.minHq<=(p.hq||3)))};
  },
  allianceAdmit(a,pid,t){
    this.sql('INSERT INTO alliance_members(player,alliance,role,joined) VALUES(?,?,?,?)').run(pid,a.id,this.allianceReal(a.id).length?'member':'leader',t);
    this.sql('DELETE FROM alliance_joinreqs WHERE player=?').run(pid);
    const b=this.allianceBots(a.id,t,false); this.allianceSay(b,t,pid,'join',0); this.allianceWelcome(b,t); this.allianceSave(b);
  },
  allianceJoin(uid,d,t){
    return this.atomic(()=>{
      const p=this.alliancePlayer(uid);
      if(this.allianceMine(uid)) reject('คุณอยู่ในพันธมิตรแล้ว');
      const a=this.allianceRow(String(d.id||'')); if(!a) reject('ไม่พบพันธมิตรนี้',404);
      if(this.allianceReal(a.id).length>=ALLIANCE_MAX) reject('พันธมิตรนี้เต็มแล้ว');
      if((p.hq||1)<a.min_hq) reject('บ้านเป็ดยังไม่ถึงเลเวลที่พันธมิตรนี้กำหนด');
      if(a.type==='closed') reject('พันธมิตรนี้ปิดรับสมาชิก');
      if(a.type==='request'){
        if(!this.sql('SELECT 1 FROM alliance_joinreqs WHERE alliance=? AND player=?').get(a.id,uid)){
          this.sql('INSERT INTO alliance_joinreqs VALUES(?,?,?)').run(a.id,uid,t);
          this.allianceSay(a,t,uid,'joinreq',0); this.allianceSave(a);
        }
        return {asked:true};
      }
      this.allianceAdmit(a,uid,t);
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
      const type=TYPES.includes(d.type)?d.type:'open', minHq=Number.isInteger(d.minHq)?Math.max(3,Math.min(15,d.minHq)):3;
      const descr=Number.isInteger(d.desc)&&d.desc>=0&&d.desc<DESC_COUNT?d.desc:0;
      this.sql(`INSERT INTO alliances(id,name,badge,lo,hi,starter,bots,mission,tick,seq,created,type,min_hq,descr)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id,name,badge,Math.max(3,hq-1),Math.min(15,hq+1),0,'[]',
        JSON.stringify({day:bangkokDay(t),stars:0}),t,0,t,type,minHq,descr);
      this.sql('DELETE FROM alliance_joinreqs WHERE player=?').run(uid);
      this.sql('INSERT INTO alliance_members(player,alliance,role,joined) VALUES(?,?,?,?)').run(uid,id,'leader',t);
      const a=this.allianceBots(id,t,true); this.allianceSay(a,t,uid,'create',0); this.allianceWelcome(a,t); this.allianceSave(a);
      return {alliance:this.allianceView(uid,id,t)};
    });
  },
  allianceDepart(pid,a,t,kind){
    this.islandDepartCheck(pid,a.id,t);
    const me=this.allianceMine(pid);
    this.sql('DELETE FROM alliance_members WHERE player=?').run(pid);
    this.sql('UPDATE alliance_requests SET open=0 WHERE player=? AND open=1').run(pid);
    const real=this.allianceReal(a.id);
    this.allianceSay(a,t,pid,kind,0); this.allianceSave(a);
    if(!real.length && !a.starter){
      for(const q of ['DELETE FROM alliance_chat WHERE alliance=?','DELETE FROM alliance_joinreqs WHERE alliance=?',
        'DELETE FROM alliance_requests WHERE alliance=?','DELETE FROM alliances WHERE id=?']) this.sql(q).run(a.id);
      return;
    }
    if(me && me.role==='leader' && real.length){
      const next=real.slice().sort((x,y)=>rank(y.role)-rank(x.role)||x.joined-y.joined)[0];
      this.sql("UPDATE alliance_members SET role='leader' WHERE player=?").run(next.player);
    }
    this.allianceBots(a.id,t,false);
  },
  allianceLeave(uid,d,t){
    return this.atomic(()=>{
      const me=this.allianceMine(uid); if(!me) return {none:true,minHq:ALLIANCE_MIN_HQ};
      this.allianceDepart(uid,this.allianceRow(me.alliance),t,'leave');
      return {none:true,minHq:ALLIANCE_MIN_HQ};
    });
  },
  // Find a member (real or helper) by the opaque id the client sees.
  allianceTarget(a,key){
    const real=this.allianceReal(a.id).find(m=>allyKey(m.player)===key);
    if(real) return {pid:real.player,role:real.role,bot:false};
    const bot=a.bots.find(b=>allyKey(b)===key);
    if(bot) return {pid:bot,role:a.botinfo[bot]?.role||'member',bot:true};
    reject('ไม่พบสมาชิกนี้',404);
  },
  allianceRole(uid,d,t){
    return this.atomic(()=>{
      const me=this.allianceMine(uid); if(!me) reject('คุณยังไม่มีพันธมิตร');
      const a=this.allianceRow(me.alliance), target=this.allianceTarget(a,String(d.who||'')), role=String(d.role||'');
      if(!ROLES.includes(role) || target.pid===uid) reject('เปลี่ยนยศนี้ไม่ได้');
      const mine=rank(me.role), theirs=rank(target.role), next=rank(role);
      if(role==='leader'){
        if(me.role!=='leader' || target.bot) reject('เปลี่ยนยศนี้ไม่ได้');
        this.sql("UPDATE alliance_members SET role='co' WHERE player=?").run(uid);
      } else if(mine<2 || theirs>=mine || next>=mine) reject('ยศของคุณเปลี่ยนยศสมาชิกนี้ไม่ได้');
      if(target.bot) a.botinfo[target.pid]={...(a.botinfo[target.pid]||{}),role};
      else this.sql('UPDATE alliance_members SET role=? WHERE player=?').run(role,target.pid);
      this.allianceSay(a,t,target.pid,next>=theirs?'promote':'demote',next); this.allianceSave(a);
      return {alliance:this.allianceView(uid,a.id,t)};
    });
  },
  allianceKick(uid,d,t){
    return this.atomic(()=>{
      const me=this.allianceMine(uid); if(!me) reject('คุณยังไม่มีพันธมิตร');
      const a=this.allianceRow(me.alliance), target=this.allianceTarget(a,String(d.who||''));
      if(target.pid===uid || rank(me.role)<1 || rank(target.role)>=rank(me.role)) reject('ยศของคุณเชิญสมาชิกนี้ออกไม่ได้');
      if(target.bot){ a.bots=a.bots.filter(b=>b!==target.pid); delete a.botinfo[target.pid]; this.allianceSay(a,t,target.pid,'kick',0); this.allianceSave(a); }
      else this.allianceDepart(target.pid,a,t,'kick');
      return {alliance:this.allianceView(uid,a.id,t)};
    });
  },
  allianceAccept(uid,d,t){
    return this.atomic(()=>{
      const me=this.allianceMine(uid); if(!me) reject('คุณยังไม่มีพันธมิตร');
      if(rank(me.role)<1) reject('ผู้อาวุโสขึ้นไปจึงรับสมาชิกได้');
      const a=this.allianceRow(me.alliance);
      const req=this.sql('SELECT player FROM alliance_joinreqs WHERE alliance=?').all(a.id).find(r=>allyKey(r.player)===String(d.who||''));
      if(!req) reject('คำขอนี้ไม่มีแล้ว');
      if(d.ok!==true || this.allianceMine(req.player) || this.allianceReal(a.id).length>=ALLIANCE_MAX){
        this.sql('DELETE FROM alliance_joinreqs WHERE alliance=? AND player=?').run(a.id,req.player);
      } else this.allianceAdmit(a,req.player,t);
      return {alliance:this.allianceView(uid,a.id,t)};
    });
  },
  allianceSettings(uid,d,t){
    return this.atomic(()=>{
      const me=this.allianceMine(uid); if(!me) reject('คุณยังไม่มีพันธมิตร');
      if(rank(me.role)<2) reject('หัวหน้าหรือรองหัวหน้าจึงแก้ตั้งค่าได้');
      const a=this.allianceRow(me.alliance);
      const type=TYPES.includes(d.type)?d.type:a.type, minHq=Number.isInteger(d.minHq)?Math.max(3,Math.min(15,d.minHq)):a.min_hq;
      const descr=Number.isInteger(d.desc)&&d.desc>=0&&d.desc<DESC_COUNT?d.desc:a.descr;
      const badge=Number.isInteger(d.badge)&&d.badge>=0&&d.badge<BADGES?d.badge:a.badge;
      this.sql('UPDATE alliances SET type=?,min_hq=?,descr=?,badge=? WHERE id=?').run(type,minHq,descr,badge,a.id);
      this.allianceSay(a,t,uid,'settings',0); this.allianceSave(a);
      return {alliance:this.allianceView(uid,a.id,t)};
    });
  },
  allianceChat(uid,d,t){
    return this.atomic(()=>{
      const me=this.allianceMine(uid); if(!me) reject('คุณยังไม่มีพันธมิตร');
      const typed=typeof d.text==='string', text=typed?cleanChat(d.text):'';
      if(typed ? !text.replace(/\*/g,'').trim() : !Number.isInteger(d.msg)||d.msg<0||d.msg>=PRESET_COUNT) reject('ข้อความไม่ถูกต้อง');
      if(t-me.chat_at<1200) reject('ส่งข้อความถี่เกินไป');
      this.sql('UPDATE alliance_members SET chat_at=? WHERE player=?').run(t,uid);
      const a=this.allianceRow(me.alliance); this.allianceTick(a,t);
      if(typed){
        this.allianceSay(a,t,uid,'msg',-1,text);
        // Not every line gets an answer, and fewer at night (Bangkok time).
        const hour=new Date(t+7*3600000).getUTCHours(), random=seeded((t^Math.imul(a.seq,2654435761))>>>0);
        if(a.bots.length && !a.reply && random()<(hour<8?.3:.65))
          a.reply={at:t+12000+Math.floor(random()*60000),bot:a.bots[Math.floor(random()*a.bots.length)],msg:botReply(text,random)};
      } else this.allianceSay(a,t,uid,'msg',d.msg);
      this.allianceSave(a);
      return {alliance:this.allianceView(uid,me.alliance,t)};
    });
  },
  // Report a chat line: kept on the server for the owner to review; the reporter can also hide that member.
  allianceReport(uid,d,t){
    return this.atomic(()=>{
      const me=this.allianceMine(uid); if(!me) reject('คุณยังไม่มีพันธมิตร');
      const c=this.sql("SELECT * FROM alliance_chat WHERE alliance=? AND seq=? AND kind='msg'").get(me.alliance,Number(d.seq));
      if(!c) reject('ไม่พบข้อความนี้',404);
      if(c.who===uid) reject('รายงานข้อความของตัวเองไม่ได้');
      this.sql('INSERT OR IGNORE INTO alliance_reports(at,reporter,target,alliance,seq,text) VALUES(?,?,?,?,?,?)')
        .run(t,uid,c.who,me.alliance,c.seq,c.text||('#'+c.msg));
      return {reported:true};
    });
  },
  allianceRequest(uid,d,t){
    return this.atomic(()=>{
      if(!ALLIANCE_TROOPS) reject('ขอทหารปิดชั่วคราว');
      const me=this.allianceMine(uid); if(!me) reject('คุณยังไม่มีพันธมิตร');
      const p=this.player(uid), cap=NEST_SPACE[nestLevel(p?.layout)]||0, load=nestLoad(this.nestOf(uid).troops);
      if(!cap) reject('ยังไม่พบรังพันธมิตรในฐาน กรุณาเปิดเกมใหม่');
      if(load>=cap) reject('รังพันธมิตรเต็มแล้ว');
      if(t<me.req_at+REQUEST_EVERY) reject('ขอทหารได้ทุก 10 นาที');
      this.sql('UPDATE alliance_requests SET open=0 WHERE player=? AND open=1').run(uid);
      const id=this.sql('INSERT INTO alliance_requests(alliance,player,at,cap,got,open,donors) VALUES(?,?,?,?,0,1,?)')
        .run(me.alliance,uid,t,cap-load,'{}').lastInsertRowid;
      this.sql('UPDATE alliance_members SET req_at=? WHERE player=?').run(t,uid);
      const a=this.allianceRow(me.alliance); this.allianceSay(a,t,uid,'request',Number(id)); this.allianceSave(a);
      return {alliance:this.allianceView(uid,me.alliance,t)};
    });
  },
  allianceDonate(uid,d,t){
    return this.atomic(()=>{
      if(!ALLIANCE_TROOPS) reject('ส่งทหารปิดชั่วคราว');
      const me=this.allianceMine(uid); if(!me) reject('คุณยังไม่มีพันธมิตร');
      const r=this.sql('SELECT * FROM alliance_requests WHERE id=?').get(Number(d.req));
      if(!r || r.alliance!==me.alliance) reject('ไม่พบคำขอนี้',404);
      if(r.player===uid) reject('ส่งทหารให้ตัวเองไม่ได้');
      if(!r.open) reject('คำขอนี้ได้ทหารครบแล้ว');
      const donor=this.player(uid), k=String(d.k||'');
      if(!donatable(k,donor.layout)) reject('ส่งทหารชนิดนี้ไม่ได้');
      const rankValue=Number.isInteger(d.rank)?Math.max(0,Math.min(fitnessCap(donor.layout),d.rank)):0;
      const donors=JSON.parse(r.donors);
      if((donors[uid]||0)>=DONOR_UNITS) reject('ส่งให้คำขอนี้ครบ 5 ตัวแล้ว');
      const a=this.allianceRow(me.alliance);
      if(!this.allianceGive(a,r,uid,r.player,k,rankValue,t,false)) reject('ทหารตัวนี้ใหญ่เกินที่ว่างในรัง');
      donors[uid]=(donors[uid]||0)+1;
      this.sql('UPDATE alliance_requests SET donors=? WHERE id=?').run(JSON.stringify(donors),r.id);
      this.allianceSave(a);
      return {given:true,alliance:this.allianceView(uid,me.alliance,t)};
    });
  },
  // Nest troops spent in an offline cat raid. Online raids settle on the server.
  allianceNestUse(uid,d,t){
    return this.atomic(()=>{ const nest=this.nestOf(uid); nest.troops=[]; this.nestSave(uid,nest); return {used:true}; });
  },
  allianceBattle(uid,target,p){
    const fields={};
    if(ALLIANCE_TROOPS){
      const mine=this.nestOf(uid).troops; if(mine.length) fields.ally=mine;
      if(!p.isBot && nestLevel(p.layout)){ const guards=this.nestOf(target).troops; if(guards.length) fields.nestGuards=guards; }
    }
    return fields;
  },
  allianceSettle(owner,target,battle,sim){
    if(Array.isArray(battle.ally) && battle.ally.length && sim.allyUsed){
      const used=new Set(battle.ally.map(u=>u.id)), nest=this.nestOf(owner);
      nest.troops=nest.troops.filter(u=>!used.has(u.id)); this.nestSave(owner,nest);
    }
    if(Array.isArray(battle.nestGuards) && Array.isArray(sim.guardsLost) && sim.guardsLost.length){
      const lost=new Set(sim.guardsLost), nest=this.nestOf(target);
      nest.troops=nest.troops.filter(u=>!lost.has(u.id)); this.nestSave(target,nest);
    }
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
      const a=this.allianceRow(me.alliance); a.xp=(a.xp||0)+10; this.allianceSave(a);
      return {reward:allianceReward(this.player(uid)?.hq||3,view.level),day};
    });
  },
  // A helper duck greets each newcomer, so a fresh alliance never opens to a silent chat.
  allianceWelcome(a,t){ if(a.bots.length) this.allianceSay(a,t+1,a.bots[Math.floor(Math.random()*a.bots.length)],'msg',9); }
};
Object.assign(RaidStore.prototype,allianceMethods);
// Alliance islands: staged, opt-in schema. No legacy row is rewritten by this migration.
// The only funding boundary is trusted training/wallet integration; clients cannot mint inventory.
// All operations are synchronous in the existing BEGIN IMMEDIATE transaction.
const ISLAND_DAY=86400000, ISLAND_MAP=13, ISLAND_WEIGHTS={structures:40,hq:30,towers:20,guards:10};
const islandDay=t=>Math.floor(t/ISLAND_DAY);
function islandWindow(t){
  const d=islandDay(t),w=((d+3)%7+7)%7;
  if(w===6)return null;
  const start=(d-w+(w>=3?3:0))*ISLAND_DAY;
  return {start,end:start+3*ISLAND_DAY};
}
const ISLAND_SUPPORT_CAP=80;
function islandLimits(level){const trips=level===15?6:Math.floor((level-1)/3)+1;return {trips,housing:Math.min(ISLAND_SUPPORT_CAP,20*trips),bodyCap:ISLAND_SUPPORT_CAP,capacity:100*level,attacks:Math.ceil(level/5)+1};}
function islandInt(n,min,max){if(!Number.isSafeInteger(n)||n<min||n>max)reject('จำนวนไม่ถูกต้อง',400);return n;}
function islandNonce(n){if(typeof n!=='string'||!/^[A-Za-z0-9_-]{8,128}$/.test(n))reject('คำขอไม่ถูกต้อง',400);return n;}
const islandUnitSpace=k=>Object.hasOwn(game.U,k)&&!game.U[k].hero&&!game.U[k].hidden?game.U[k].space:0;
const islandSpace=units=>units.reduce((n,u)=>n+islandUnitSpace(u.k),0);
function islandScore(battle,sim){
  if(!sim||!Array.isArray(sim.destroyedBuildings)||!Array.isArray(sim.guardsLost))return {points:0,breakdown:{structures:0,hq:0,towers:0,guards:0}};
  const dead=new Set(sim.destroyedBuildings),lost=new Set(sim.guardsLost),groups={hq:[],structures:[],towers:[],guards:[]};
  for(const b of battle.buildings){
    if(b.k==='wall')continue;
    const cat=b.k==='hq'?'hq':fieldKind(b.k)==='defense'?'towers':'structures';
    groups[cat].push(b.id);
  }
  groups.guards=(battle.nestGuards||[]).map(x=>x.id);
  const breakdown=Object.fromEntries(Object.entries(groups).map(([k,ids])=>[k,ids.length?Math.floor(ISLAND_WEIGHTS[k]*ids.filter(id=>(k==='guards'?lost:dead).has(id)).length/ids.length):0]));
  return {points:Object.values(breakdown).reduce((a,n)=>a+n,0),breakdown};
}
const fieldKind=k=>engine.B[k]?.kind;
// Uses the existing real coral island terrain and nav mesh. Separate from personal bases.
function islandLayout(level){
  const kinds=['hq','alliance','camp','barracks','honeypump','slingshot','boxtower'];
  for(let i=3;i<=level;i+=3) kinds.push(['carrottower','mortar','watergun','chili','flamecrew'][(i/3-1)%5],'honeyjar');
  const raw=kinds.map((k,i)=>({id:i+1,k,lv:level,x:0,y:0}));
  const layout=engine.spreadLayout(raw,ISLAND_MAP);
  if(layout.length!==raw.length)throw Error('island placement incomplete');
  const m=engine.FIELDS[ISLAND_MAP],occupied=new Set();
  for(const b of layout){const size=engine.B[b.k].size;
    for(let y=b.y;y<b.y+size;y++)for(let x=b.x;x<b.x+size;x++){
      const i=y*m.size+x;
      if(x<0||y<0||x>=m.size||y>=m.size||m.terrain[i]||occupied.has(i))throw Error('invalid island terrain');occupied.add(i);
    }
  }
  return {buildings:layout,field:{v:1,map:ISLAND_MAP,guards:[]}};
}
const islandMethods={
  islandSetup(){
    this.db.exec(`CREATE TABLE IF NOT EXISTS clan_island_state(
      clan TEXT PRIMARY KEY, level INTEGER NOT NULL DEFAULT 1, honey INTEGER NOT NULL DEFAULT 0, stock TEXT NOT NULL DEFAULT '[]');
      CREATE TABLE IF NOT EXISTS clan_island_inventory(
        player TEXT PRIMARY KEY, honey INTEGER NOT NULL DEFAULT 0, troops TEXT NOT NULL DEFAULT '{}');
      CREATE TABLE IF NOT EXISTS clan_island_inventory_receipts(
        receipt TEXT PRIMARY KEY, player TEXT NOT NULL, owner TEXT NOT NULL,
        fingerprint TEXT NOT NULL, result TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS clan_island_ops(
        player TEXT NOT NULL, nonce TEXT NOT NULL, op TEXT NOT NULL, fingerprint TEXT NOT NULL, result TEXT NOT NULL,
        PRIMARY KEY(player,nonce));
      CREATE TABLE IF NOT EXISTS clan_island_loans(
        id TEXT PRIMARY KEY, clan TEXT NOT NULL, player TEXT NOT NULL, purpose TEXT NOT NULL, at INTEGER NOT NULL,
        day INTEGER NOT NULL, troops TEXT NOT NULL, battle TEXT, closed INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS clan_island_loan_player ON clan_island_loans(player,day);
      CREATE INDEX IF NOT EXISTS clan_island_active_loan ON clan_island_loans(clan,closed);
      CREATE TABLE IF NOT EXISTS clan_island_queue(
        clan TEXT PRIMARY KEY, window INTEGER NOT NULL, level INTEGER NOT NULL, avg REAL NOT NULL, members TEXT NOT NULL, queued INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS clan_island_wars(
        id TEXT PRIMARY KEY, start INTEGER NOT NULL, end INTEGER NOT NULL, left_clan TEXT NOT NULL, right_clan TEXT NOT NULL,
        quota INTEGER NOT NULL, left_team TEXT NOT NULL, right_team TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS clan_island_war_left ON clan_island_wars(left_clan,start);
      CREATE INDEX IF NOT EXISTS clan_island_war_right ON clan_island_wars(right_clan,start);
      CREATE TABLE IF NOT EXISTS clan_island_attacks(
        id TEXT PRIMARY KEY, owner TEXT NOT NULL, clan TEXT NOT NULL, war TEXT NOT NULL, day INTEGER NOT NULL, expires INTEGER NOT NULL,
        battle TEXT NOT NULL, input TEXT, submitted INTEGER, result TEXT);
      CREATE INDEX IF NOT EXISTS clan_island_attack_queue ON clan_island_attacks(submitted) WHERE input IS NOT NULL;
      CREATE INDEX IF NOT EXISTS clan_island_attack_quota ON clan_island_attacks(war,owner,day);
      CREATE TABLE IF NOT EXISTS clan_island_reward_escrow(
        war TEXT NOT NULL, player TEXT NOT NULL, reward TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(war,player));
      CREATE TABLE IF NOT EXISTS clan_island_account_challenges(
        player TEXT PRIMARY KEY, challenge TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS clan_island_account_links(
        player TEXT PRIMARY KEY, owner TEXT NOT NULL UNIQUE, linked_at INTEGER NOT NULL);
    `);
  },
  islandMember(uid){
    if(!this.islandEnabled)reject('ระบบเกาะยังไม่เปิด',404);
    const m=this.allianceMine(uid),p=this.player(uid);
    if(!m||!p||p.isBot)reject('เข้าพันธมิตรก่อน',403);
    return {m,p};
  },
  islandRow(clan){
    this.sql('INSERT OR IGNORE INTO clan_island_state(clan) VALUES(?)').run(clan);
    const a=this.sql('SELECT * FROM clan_island_state WHERE clan=?').get(clan);
    return {...a,stock:JSON.parse(a.stock)};
  },
  islandSave(a){this.sql('UPDATE clan_island_state SET level=?,honey=?,stock=? WHERE clan=?').run(a.level,a.honey,JSON.stringify(a.stock),a.clan);},
  islandAccountChallenge(uid,t){
    return this.atomic(()=>{
      this.islandMember(uid);
      const prior=this.sql('SELECT player FROM clan_island_account_links WHERE player=?').get(uid);
      if(prior)return {linked:true};
      const active=this.sql('SELECT challenge,expires FROM clan_island_account_challenges WHERE player=? AND expires>?').get(uid,t);
      if(active)return active;
      const challenge=randomBytes(32).toString('hex'),expires=t+10*60000;
      this.sql('INSERT INTO clan_island_account_challenges VALUES(?,?,?) ON CONFLICT(player) DO UPDATE SET challenge=excluded.challenge,expires=excluded.expires').run(uid,challenge,expires);
      return {challenge,expires};
    });
  },
  // Internal: the owner comes only from a trusted wallet proof verifier, never a player POST body.
  islandAccountBindVerified(uid,challenge,owner,t){
    return this.atomic(()=>{
      this.islandMember(uid);
      if(typeof owner!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(owner))reject('บัญชีไม่ถูกต้อง',403);
      if(!this.sql('SELECT 1 FROM clan_island_account_challenges WHERE player=? AND challenge=? AND expires>?').get(uid,challenge,t))reject('รหัสยืนยันหมดอายุ',403);
      const prior=this.sql('SELECT player,owner FROM clan_island_account_links WHERE player=? OR owner=?').all(uid,owner);
      if(prior.some(x=>x.player!==uid||x.owner!==owner))reject('บัญชีผูกกับผู้เล่นอื่นแล้ว',409);
      this.sql('INSERT OR IGNORE INTO clan_island_account_links VALUES(?,?,?)').run(uid,owner,t);
      this.sql('DELETE FROM clan_island_account_challenges WHERE player=?').run(uid);
      return {linked:true};
    });
  },
  islandNextDelivery(){
    if(!this.islandEnabled)return null;
    const row=this.sql("SELECT e.war,e.player,e.reward,l.owner FROM clan_island_reward_escrow e JOIN clan_island_account_links l ON l.player=e.player WHERE COALESCE(json_extract(e.reward,'$.diamondDelivered'),0)=0 ORDER BY e.at,e.war,e.player LIMIT 1").get();
    return row?{...row,reward:JSON.parse(row.reward)}:null;
  },
  islandMarkDiamondDelivery(job,result){
    return this.atomic(()=>{
      if(!result||result.receipt!==job.reward.receipt||result.owner!==job.owner||result.diamondDelivered!==true)throw Error('invalid wallet receipt');
      const row=this.sql('SELECT reward FROM clan_island_reward_escrow WHERE war=? AND player=?').get(job.war,job.player);
      if(!row)throw Error('missing escrow');
      const reward=JSON.parse(row.reward);if(reward.receipt!==result.receipt)throw Error('receipt mismatch');
      // Parts/blueprints remain pending until their actual inventory adapter acknowledges them.
      const itemPending=reward.parts>0||!!reward.blueprint;
      const next={...reward,diamondDelivered:true,itemPending,pendingDelivery:itemPending};
      this.sql('UPDATE clan_island_reward_escrow SET reward=? WHERE war=? AND player=?').run(JSON.stringify(next),job.war,job.player);
      return next;
    });
  },
  islandInventory(uid){
    const row=this.sql('SELECT * FROM clan_island_inventory WHERE player=?').get(uid);
    return row?{honey:row.honey,troops:JSON.parse(row.troops)}:{honey:0,troops:{}};
  },
  // INTERNAL ONLY; upstream authority must have durably debited the original
  // inventory and persisted the transfer before returning this verified record.
  // Do not expose this operation to the raid HTTP routes or call it with a save.
  islandCreditVerified(uid,record,t){
    return this.atomic(()=>{
      if(!this.islandEnabled)reject('ระบบเกาะยังไม่เปิด',404);
      if(!record||typeof record!=='object'||record.status!=='debited'||
         typeof record.receipt!=='string'||!/^[-A-Za-z0-9_:]{12,128}$/.test(record.receipt)||
         typeof record.owner!=='string'||!['training-transfer','honey-transfer'].includes(record.kind))
        reject('หลักฐานคลังไม่ถูกต้อง',400);
      const link=this.sql('SELECT owner FROM clan_island_account_links WHERE player=?').get(uid);
      if(!link||link.owner!==record.owner)reject('บัญชีคลังไม่ตรงกัน',403);
      let k=null,qty=0,honey=0;
      if(record.kind==='training-transfer'){
        k=record.k;
        if(typeof k!=='string'||!islandUnitSpace(k)||engine.isMaker(k))reject('ชนิดทหารยังไม่รองรับ',400);
        qty=islandInt(record.qty,1,360);
        if(qty*islandUnitSpace(k)>360)reject('กำลังพลเกินความจุ',400);
      }else honey=islandInt(record.honey,1,100000000);
      const fingerprint=JSON.stringify([record.kind,k,qty,honey]);
      const prior=this.sql('SELECT * FROM clan_island_inventory_receipts WHERE receipt=?').get(record.receipt);
      if(prior){
        if(prior.player!==uid||prior.owner!==record.owner||prior.fingerprint!==fingerprint)reject('ใบรับคลังซ้ำไม่ตรงกัน',409);
        return JSON.parse(prior.result);
      }
      this.islandMember(uid);
      const inv=this.islandInventory(uid);
      if(k){
        const next=(inv.troops[k]||0)+qty;
        const housing=Object.entries(inv.troops).reduce((n,[unit,count])=>n+islandUnitSpace(unit)*count,0);
        if(housing+islandUnitSpace(k)*qty>360)reject('คลังทหารพันธมิตรเต็ม',409);
        inv.troops[k]=next;
      }else{
        if(inv.honey+honey>1000000000)reject('คลังน้ำผึ้งเต็ม',409);
        inv.honey+=honey;
      }
      this.islandInventorySave(uid,inv);
      const result={receipt:record.receipt,credited:true,k,qty,honey};
      this.sql('INSERT INTO clan_island_inventory_receipts VALUES(?,?,?,?,?,?)').run(record.receipt,uid,record.owner,fingerprint,JSON.stringify(result),t);
      return result;
    });
  },
  islandInventorySave(uid,row){
    this.sql('INSERT INTO clan_island_inventory(player,honey,troops) VALUES(?,?,?) ON CONFLICT(player) DO UPDATE SET honey=excluded.honey,troops=excluded.troops').run(uid,row.honey,JSON.stringify(row.troops));
  },
  islandOp(uid,op,d,fingerprint,fn){
    const nonce=islandNonce(d.nonce), key=JSON.stringify(fingerprint);
    const old=this.sql('SELECT op,fingerprint,result FROM clan_island_ops WHERE player=? AND nonce=?').get(uid,nonce);
    if(old){if(old.op!==op||old.fingerprint!==key)reject('คำขอซ้ำไม่ตรงกัน',409);return JSON.parse(old.result);}
    const result=fn();
    this.sql('INSERT INTO clan_island_ops VALUES(?,?,?,?,?)').run(uid,nonce,op,key,JSON.stringify(result));
    return result;
  },
  // Atomically resolve a lost non-war response. If the earlier command won
  // the race return its receipt; otherwise tombstone its nonce so a delayed
  // request can never debit after the client has cleared its journal.
  islandCancelOp(uid,d,t){
    return this.atomic(()=>{
      if(!this.islandEnabled)reject('ระบบเกาะยังไม่เปิด',404);
      const nonce=islandNonce(d.nonce),op={islandDonate:'donate',islandHoney:'honey',islandUpgrade:'upgrade',islandWithdraw:'withdraw',islandRecall:'recall'}[d.name];
      if(!op||typeof op!=='string')reject('ยกเลิกรายการนี้ไม่ได้',400);
      const prior=this.sql('SELECT op,fingerprint,result FROM clan_island_ops WHERE player=? AND nonce=?').get(uid,nonce);
      if(prior){
        if(prior.op!==op)reject('คำขอซ้ำไม่ตรงกัน',409);
        return prior.fingerprint==='!cancelled'?{cancelled:true}:{committed:true,result:JSON.parse(prior.result)};
      }
      this.islandMember(uid);
      this.sql('INSERT INTO clan_island_ops VALUES(?,?,?,?,?)').run(uid,nonce,op,'!cancelled',JSON.stringify({cancelled:true}));
      return {cancelled:true};
    });
  },
  islandOpenLoans(clan){return this.sql('SELECT * FROM clan_island_loans WHERE clan=? AND closed=0').all(clan).map(x=>({...x,troops:JSON.parse(x.troops)}));},
  islandAvailability(a,uid,t){
    const limits=islandLimits(a.level),stock=islandSpace(a.stock),outstanding=this.islandOpenLoans(a.clan).reduce((n,x)=>n+islandSpace(x.troops),0);
    const used=this.sql('SELECT count(*) n FROM clan_island_loans WHERE player=? AND day=?').get(uid,islandDay(t)).n;
    const reserve=Math.ceil((stock+outstanding)*.3);
    return {...limits,stock,outstanding,reserve,available:Math.max(0,stock-reserve),remaining:Math.max(0,limits.trips-used)};
  },
  islandState(uid,d,t){
    return this.atomic(()=>{
      const {m}=this.islandMember(uid),a=this.islandRow(m.alliance),inv=this.islandInventory(uid);
      const loans=this.islandOpenLoans(a.clan).filter(x=>x.player===uid).map(({id,purpose,at,battle,troops})=>({id,purpose,at,inBattle:!!battle,troops:troops.map(({k,rank})=>({k,rank}))}));
      const group={};for(const u of a.stock)group[u.k]=(group[u.k]||0)+1;
      return {level:a.level,honey:a.honey,role:m.role,limits:this.islandAvailability(a,uid,t),stock:group,loans,inventory:inv,map:islandLayout(a.level),war:this.islandWarView(uid,m.alliance,t)};
    });
  },
  islandDonate(uid,d,t){
    return this.atomic(()=>{
      const {m,p}=this.islandMember(uid),k=String(d.k||''),qty=islandInt(d.qty,1,120);
      if(!islandUnitSpace(k)||!donatable(k,p.layout))reject('ทหารชนิดนี้ไม่พร้อมส่ง',400);
      return this.islandOp(uid,'donate',d,[m.alliance,k,qty],()=>{
        const a=this.islandRow(m.alliance),inv=this.islandInventory(uid),avail=this.islandAvailability(a,uid,t);
        if((inv.troops[k]||0)<qty)reject('ทหารที่ยืนยันแล้วไม่เพียงพอ');
        if(avail.stock+avail.outstanding+qty*islandUnitSpace(k)>avail.capacity)reject('เกาะเต็มแล้ว');
        inv.troops[k]-=qty;this.islandInventorySave(uid,inv);
        for(let i=0;i<qty;i++)a.stock.push({id:randomUUID(),k,rank:0});
        this.islandSave(a);
        return {ok:true,debit:{k,qty},stock:islandSpace(a.stock)};
      });
    });
  },
  islandHoney(uid,d,t){
    return this.atomic(()=>{
      const {m}=this.islandMember(uid),amount=islandInt(d.amount,1,100000000);
      return this.islandOp(uid,'honey',d,[m.alliance,amount],()=>{
        const a=this.islandRow(m.alliance),inv=this.islandInventory(uid);
        if(inv.honey<amount)reject('น้ำผึ้งที่ยืนยันแล้วไม่เพียงพอ');
        inv.honey-=amount;a.honey+=amount;this.islandInventorySave(uid,inv);this.islandSave(a);
        return {ok:true,honey:a.honey};
      });
    });
  },
  islandUpgrade(uid,d,t){
    return this.atomic(()=>{
      const {m}=this.islandMember(uid);
      return this.islandOp(uid,'upgrade',d,[m.alliance],()=>{
        if(rank(m.role)<2)reject('หัวหน้าหรือรองหัวหน้าเท่านั้น',403);
        const a=this.islandRow(m.alliance),cost=10000*a.level*a.level;
        if(a.level>=15||a.honey<cost)reject('อัปเกรดไม่ได้');
        a.honey-=cost;a.level++;this.islandSave(a);return {level:a.level,honey:a.honey};
      });
    });
  },
  islandWithdraw(uid,d,t){
    return this.atomic(()=>{
      const {m}=this.islandMember(uid),purpose=d.purpose,k=String(d.k||''),qty=islandInt(d.qty,1,120);
      if(!['attack','defense'].includes(purpose)||!islandUnitSpace(k))reject('เลือกทหารและหน้าที่ให้ถูกต้อง',400);
      return this.islandOp(uid,'withdraw',d,[m.alliance,purpose,k,qty],()=>{
        const a=this.islandRow(m.alliance),avail=this.islandAvailability(a,uid,t),space=qty*islandUnitSpace(k);
        if(!avail.remaining||qty>ISLAND_SUPPORT_CAP||space>avail.housing||space>avail.available)reject('เกินโควตาหรือกองรักษาเกาะ');
        if(this.islandOpenLoans(a.clan).some(x=>x.player===uid&&x.purpose===purpose))reject('มีหน่วยสนับสนุนอยู่แล้ว');
        const troops=a.stock.filter(x=>x.k===k).slice(0,qty);
        if(troops.length!==qty)reject('ทหารในเกาะไม่พอ');
        const ids=new Set(troops.map(x=>x.id));a.stock=a.stock.filter(x=>!ids.has(x.id));this.islandSave(a);
        const id=randomUUID();this.sql('INSERT INTO clan_island_loans(id,clan,player,purpose,at,day,troops) VALUES(?,?,?,?,?,?,?)').run(id,a.clan,uid,purpose,t,islandDay(t),JSON.stringify(troops));
        return {id,purpose,qty,k};
      });
    });
  },
  islandCloseLoan(id,battle,lost){
    const loan=this.sql('SELECT * FROM clan_island_loans WHERE id=? AND closed=0').get(id);
    if(!loan||loan.battle!==battle)return;
    const a=this.islandRow(loan.clan),dead=new Set(lost||[]);
    a.stock.push(...JSON.parse(loan.troops).filter(x=>!dead.has(x.id)));
    this.islandSave(a);this.sql('UPDATE clan_island_loans SET closed=1 WHERE id=?').run(id);
  },
  islandRecall(uid,d,t){
    return this.atomic(()=>{
      const {m}=this.islandMember(uid);
      return this.islandOp(uid,'recall',d,[m.alliance,String(d.id||'')],()=>{
        const loan=this.sql('SELECT * FROM clan_island_loans WHERE id=? AND player=? AND clan=? AND closed=0').get(String(d.id||''),uid,m.alliance);
        if(!loan||loan.battle)reject('เรียกกลับไม่ได้ขณะกำลังรบ');
        this.islandCloseLoan(loan.id,null,[]);return {ok:true};
      });
    });
  },
  islandBindLoan(clan,uid,purpose,id){
    const loan=this.sql('SELECT * FROM clan_island_loans WHERE clan=? AND player=? AND purpose=? AND closed=0 AND battle IS NULL ORDER BY at LIMIT 1').get(clan,uid,purpose);
    if(!loan)return null;
    // Old unused loans can exceed the new cap. Preserve every unit ID:
    // return the overflow to stock atomically before binding the new ticket.
    // Already-bound tickets are excluded above and keep replay compatibility.
    const troops=[],overflow=[];let space=0;
    for(const u of JSON.parse(loan.troops)){const weight=islandUnitSpace(u.k);if(weight>0&&troops.length<ISLAND_SUPPORT_CAP&&space+weight<=ISLAND_SUPPORT_CAP){troops.push(u);space+=weight;}else overflow.push(u);}
    if(overflow.length){const a=this.islandRow(clan);a.stock.push(...overflow);this.islandSave(a);}
    this.sql('UPDATE clan_island_loans SET battle=?,troops=? WHERE id=?').run(id,JSON.stringify(troops),loan.id);
    return {id:loan.id,troops};
  },
  islandDepartCheck(uid,clan,t){
    if(!this.islandEnabled)return;
    if(this.islandOpenLoans(clan).some(x=>x.player===uid))reject('เรียกกำลังสนับสนุนกลับก่อนออกจากพันธมิตร');
    const war=this.islandCurrentWar(clan,t);
    if(war&&this.islandTeam(war,clan).members.includes(uid))reject('ออกจากพันธมิตรหลังสงครามจบ');
    this.sql('DELETE FROM clan_island_queue WHERE clan=?').run(clan);
  },
  islandCurrentWar(clan,t){
    return this.sql('SELECT * FROM clan_island_wars WHERE (left_clan=? OR right_clan=?) AND start<=? AND end>? ORDER BY start DESC LIMIT 1').get(clan,clan,t,t);
  },
  islandTeam(w,clan){return JSON.parse(w.left_clan===clan?w.left_team:w.right_team);},
  islandEnemy(w,clan){return this.islandTeam(w,w.left_clan===clan?w.right_clan:w.left_clan);},
  islandTargets(a,members){
    const layout=islandLayout(a.level);
    // War snapshots keep guards fixed; no repeated damage to the home stock.
    const reserve=Math.ceil(islandSpace(a.stock)*.3),guards=[];let space=0;
    for(const u of a.stock){if(guards.length>=60||space+islandUnitSpace(u.k)>reserve)continue;guards.push(u);space+=islandUnitSpace(u.k);}
    // A small fixed garrison gives every island a defendable 10-point objective.
    if(!guards.length)guards.push({id:'garrison-'+a.clan,k:'fork',rank:0});
    const leader=this.player(members[0]);
    return {...layout,clan:a.clan,name:this.allianceRow(a.clan).name,level:a.level,members,guards,
      blueprint:(()=>{const parts=leader?.makers?.maker||leader?.maker;return Array.isArray(parts)&&engine.kitLevel(parts,false)>0&&engine.kitLevel(parts,false)<=engine.stationLevel('studio',leader.layout)?parts.slice():null;})()};
  },
  islandWarView(uid,clan,t){
    const window=islandWindow(t),q=this.sql('SELECT window,members FROM clan_island_queue WHERE clan=?').get(clan);
    const w=this.sql('SELECT * FROM clan_island_wars WHERE left_clan=? OR right_clan=? ORDER BY start DESC LIMIT 1').get(clan,clan);
    if(!w||(window&&q?.window===window.start&&w.end<=t))return {status:window&&q?.window===window.start?'queued':'idle',window};
    const team=this.islandTeam(w,clan),enemy=this.islandEnemy(w,clan),total=id=>this.sql("SELECT COALESCE(sum(json_extract(result,'$.points')),0) points FROM clan_island_attacks WHERE war=? AND clan=?").get(w.id,id).points;
    const used=this.sql('SELECT count(*) n FROM clan_island_attacks WHERE war=? AND owner=? AND day=?').get(w.id,uid,islandDay(t)).n;
    const claim=this.sql('SELECT reward FROM clan_island_reward_escrow WHERE war=? AND player=?').get(w.id,uid);
    return {status:t<w.end?'active':'ended',id:w.id,start:w.start,end:w.end,quota:w.quota,remaining:Math.max(0,w.quota-used),eligible:team.members.includes(uid),myScore:total(clan),enemyScore:total(enemy.clan),enemy:{name:enemy.name,level:enemy.level,map:enemy.field},claimed:!!claim,window};
  },
  islandWarQueue(uid,d,t){
    return this.atomic(()=>{
      const {m}=this.islandMember(uid),clan=m.alliance;
      if(rank(m.role)<2)reject('หัวหน้าหรือรองหัวหน้าเท่านั้น',403);
      const win=islandWindow(t);
      if(!win||t>=win.start+ISLAND_DAY)reject('เปิดจับคู่ในวันแรกของสงครามเท่านั้น');
      if(this.islandCurrentWar(clan,t))reject('กำลังทำสงคราม');
      const real=this.allianceReal(clan).map(x=>x.player).filter(x=>this.player(x)&&!this.player(x).isBot);
      const members=real.slice(0,Math.min(real.length,islandInt(d.size,3,15)));
      if(members.length!==d.size)reject('สมาชิกจริงไม่เพียงพอ');
      const a=this.islandRow(clan),avg=members.reduce((n,x)=>n+this.player(x).hq,0)/members.length,limits=islandLimits(a.level);
      this.sql('INSERT INTO clan_island_queue VALUES(?,?,?,?,?,?) ON CONFLICT(clan) DO UPDATE SET window=excluded.window,level=excluded.level,avg=excluded.avg,members=excluded.members,queued=excluded.queued').run(clan,win.start,a.level,avg,JSON.stringify(members),t);
      for(const q of this.sql('SELECT * FROM clan_island_queue WHERE clan<>? AND window=? ORDER BY queued,clan').all(clan,win.start)){
        const rival=this.allianceRow(q.clan),rivalMembers=JSON.parse(q.members),rivalReal=new Set(this.allianceReal(q.clan).map(x=>x.player));
        if(!rival||rivalMembers.length!==members.length||rivalMembers.some(x=>!rivalReal.has(x))||this.islandCurrentWar(q.clan,t))continue;
        const b=this.islandRow(q.clan),qavg=rivalMembers.reduce((n,x)=>n+(this.player(x)?.hq||0),0)/rivalMembers.length;
        if(Math.abs(a.level-b.level)>2||islandLimits(b.level).attacks!==limits.attacks||Math.abs(avg-qavg)>2)continue;
        const id=randomUUID(),left=this.islandTargets(a,members),right=this.islandTargets(b,rivalMembers);
        this.sql('INSERT INTO clan_island_wars VALUES(?,?,?,?,?,?,?,?)').run(id,win.start,win.end,clan,q.clan,limits.attacks,JSON.stringify(left),JSON.stringify(right));
        this.sql('DELETE FROM clan_island_queue WHERE clan IN (?,?)').run(clan,q.clan);
        break;
      }
      return this.islandWarView(uid,clan,t);
    });
  },
  islandWarStart(uid,d,t){
    return this.atomic(()=>{
      const {m,p}=this.islandMember(uid),clan=m.alliance,w=this.islandCurrentWar(clan,t),nonce=islandNonce(d.nonce);
      if(!w||!this.islandTeam(w,clan).members.includes(uid))reject('ไม่อยู่ในรายชื่อสงคราม',403);
      const id=createHash('sha256').update('island:'+w.id+':'+uid+':'+nonce).digest('hex');
      const previous=this.sql('SELECT * FROM clan_island_attacks WHERE id=?').get(id);
      if(previous){if(previous.result||previous.expires<=t||previous.submitted!==null)reject('การบุกนี้สิ้นสุดแล้ว');return {id,battle:JSON.parse(previous.battle),remaining:previous.expires-t};}
      if(p.active||p.lockedUntil>t||this.islandAttackActive(uid,t))reject('มีการบุกที่ยังไม่สิ้นสุด');
      const used=this.sql('SELECT count(*) n FROM clan_island_attacks WHERE owner=? AND war=? AND day=?').get(uid,w.id,islandDay(t)).n;
      if(used>=w.quota)reject('โควตาการบุกวันนี้หมดแล้ว');
      if(this.sql('SELECT 1 FROM clan_island_attacks WHERE input IS NOT NULL LIMIT 1 OFFSET 31').get())reject('รอคิวตรวจการรบ',503);
      const enemy=this.islandEnemy(w,clan);
      // The island inventory is a trusted, independent allocation. Never mint an attacking
      // army from a client-provided local save. Reserve the chosen roster in this transaction.
      // Hero/fitness/weapon economy is not yet linked; keep those bonuses disabled here.
      const army=checked(()=>roster(p.layout,d.army,['h_colonel','h_king','h_queen'],p.honeyVersion===1));
      const inv=this.islandInventory(uid);
      for(const [k,n] of Object.entries(army.army))if(!islandUnitSpace(k)||n>(inv.troops[k]||0))reject('ทหารที่ยืนยันแล้วไม่เพียงพอ');
      for(const [k,n] of Object.entries(army.army))inv.troops[k]-=n;
      this.islandInventorySave(uid,inv);
      const battle={...army,buildings:enemy.buildings,field:enemy.field,cats:[],loot:amounts(()=>0),name:enemy.name,startedAt:t,seed:randomInt(1,2147483647),
        islandWar:1,islandReserved:1,commandVersion:1,fitnessVersion:2,baseGuard:0,honeyVersion:1,nestGuards:enemy.guards,
        fitness:{}};
      if(p.maker||p.makers){battle.maker=p.maker;battle.makers=p.makers;battle.studioLevel=engine.stationLevel('studio',p.layout);}
      for(const k of Object.keys(army.army))if(engine.isMaker(k)&&!(p.makers?.[k]||k==='maker'&&p.maker))reject('ตรวจสอบแบบทหารก่อนบุก');
      // Weapon bonuses await authoritative ownership verification.
      const loan=this.islandBindLoan(clan,uid,'attack',id);if(loan){battle.ally=loan.troops;battle.islandLoan=loan.id;}
      const expires=Math.min(t+lockFor(enemy.field),w.end);
      this.sql('INSERT INTO clan_island_attacks(id,owner,clan,war,day,expires,battle) VALUES(?,?,?,?,?,?,?)').run(id,uid,clan,w.id,islandDay(t),expires,JSON.stringify(battle));
      return {id,battle,remaining:expires-t};
    });
  },
  islandAttackActive(uid,t){return this.islandEnabled&&!!this.sql('SELECT 1 FROM clan_island_attacks WHERE owner=? AND result IS NULL').get(uid);},
  islandWarFinish(uid,d,t){
    if(!this.islandEnabled)reject('ระบบเกาะยังไม่เปิด',404);
    const row=this.sql('SELECT owner,result,submitted,expires FROM clan_island_attacks WHERE id=?').get(String(d.id||''));
    if(!row||row.owner!==uid)reject('ไม่พบการบุก',404);
    if(row.result)return JSON.parse(row.result);
    if(row.submitted===null){
      if(t<row.expires&&(!Array.isArray(d.events)||d.events.length>5000||!Number.isInteger(d.ticks)||d.ticks<0||d.ticks>7201))reject('ข้อมูลผลการบุกไม่ถูกต้อง',400);
      this.sql('UPDATE clan_island_attacks SET submitted=?,input=? WHERE id=? AND submitted IS NULL').run(t,JSON.stringify(t>=row.expires?{ticks:0,events:[]}:{ticks:d.ticks,events:d.events}),d.id);
    }
    return {pending:true};
  },
  islandExpire(t){if(this.islandEnabled)this.sql('UPDATE clan_island_attacks SET submitted=?,input=\'{"ticks":0,"events":[]}\' WHERE id IN (SELECT id FROM clan_island_attacks WHERE submitted IS NULL AND expires<=? ORDER BY expires LIMIT 16)').run(t,t);},
  islandJob(){return this.islandEnabled?this.sql('SELECT id,battle,input,submitted,expires FROM clan_island_attacks WHERE input IS NOT NULL ORDER BY submitted LIMIT 1').get():null;},
  islandApply(id,sim,t){
    if(!this.islandEnabled)return false;
    const attack=this.sql('SELECT * FROM clan_island_attacks WHERE id=?').get(id);if(!attack)return false;
    if(attack.result||attack.submitted===null)return true;
    this.atomic(()=>{
      const b=JSON.parse(attack.battle),valid=attack.submitted<attack.expires&&Array.isArray(sim?.destroyedBuildings);
      const result={...islandScore(b,valid?sim:null),verified:valid,participated:valid&&JSON.parse(attack.input||'{"events":[]}').events.some(e=>e.ally===1||e.k&&!e.skill),expired:attack.submitted>=attack.expires};
      if(b.islandLoan)this.islandCloseLoan(b.islandLoan,id,valid?sim.allyLost:[]);
      // Return only units that the verified replay did not deploy. If a ticket
      // expires or verification fails, restore the reserved roster, not the attempt.
      // The flag protects earlier staging tickets that never reserved any troops.
      if(b.islandReserved===1){
        const inv=this.islandInventory(attack.owner);
        for(const [k,n] of Object.entries(b.army)){
          const left=valid?Math.min(n,Math.max(0,Number.isSafeInteger(sim.remainingArmy?.[k])?sim.remainingArmy[k]:0)):n;
          inv.troops[k]=(inv.troops[k]||0)+left;
        }
        this.islandInventorySave(attack.owner,inv);
      }
      this.sql('UPDATE clan_island_attacks SET result=?,input=NULL WHERE id=?').run(JSON.stringify(result),id);
    });
    return true;
  },
  islandWarClaim(uid,d,t){
    return this.atomic(()=>{
      if(!this.islandEnabled)reject('ระบบเกาะยังไม่เปิด',404);
      const w=this.sql('SELECT * FROM clan_island_wars WHERE id=?').get(String(d.id||''));
      if(!w||t<w.end)reject('สงครามยังไม่จบ');
      const left=this.islandTeam(w,w.left_clan),right=this.islandTeam(w,w.right_clan),team=left.members.includes(uid)?left:right.members.includes(uid)?right:null;
      if(!team)reject('ไม่อยู่ในสงคราม',403);
      if(this.sql('SELECT 1 FROM clan_island_attacks WHERE war=? AND result IS NULL LIMIT 1').get(w.id))reject('กำลังตรวจผลการรบ');
      const previous=this.sql('SELECT reward FROM clan_island_reward_escrow WHERE war=? AND player=?').get(w.id,uid);
      if(previous)return JSON.parse(previous.reward);
      const rows=this.sql('SELECT owner,clan,result FROM clan_island_attacks WHERE war=? AND result IS NOT NULL').all(w.id).map(x=>({...x,result:JSON.parse(x.result)}));
      if(!rows.some(x=>x.owner===uid&&x.result.verified&&x.result.participated))reject('ต้องเข้าร่วมการรบที่ตรวจสอบแล้ว');
      const score=clan=>rows.filter(x=>x.clan===clan).reduce((n,x)=>n+x.result.points,0),enemy=team.clan===left.clan?right:left;
      const my=score(team.clan),other=score(enemy.clan),win=my>other;
      const best=team.members.map(p=>({p,score:rows.filter(x=>x.owner===p).reduce((n,x)=>n+x.result.points,0)})).sort((a,b)=>b.score-a.score||a.p.localeCompare(b.p))[0];
      // Escrow only. The authenticated wallet/weapon ledger must atomically deliver this entitlement before production enablement.
      const reward={receipt:randomUUID(),diamonds:win?300:my===other?150:50,parts:win?1:0,blueprint:win&&best.p===uid&&best.score>0?enemy.blueprint:null,pendingDelivery:true};
      this.sql('INSERT INTO clan_island_reward_escrow VALUES(?,?,?,?)').run(w.id,uid,JSON.stringify(reward),t);
      return reward;
    });
  }
};
Object.assign(RaidStore.prototype,islandMethods);

module.exports={RaidStore,zero,islandLayout,islandScore};
