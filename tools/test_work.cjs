// Run: node tools/test_work.cjs
// Executes the production work-sheet, canvas hit-test and shade handlers
// against isolated game state; no Android, advertising or payment calls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = fs.readFileSync('src/game.html', 'utf8');
const between = (a,b) => src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const c = vm.createContext({console});
vm.runInContext(`
const webPublic=false;
let nowMs=1000, open=null, workIdUnused, watching=null, home=null, moving=null, att=null, raid=null, menus=[], shadeClick, gemsSpent=0, lang=0, actions=[];
const now=()=>nowMs, L=(th,en)=>lang?en:th, T=x=>x[lang], B={hall:{n:['ศาลา','Hall']},mug:{n:['บ้าน','House']}}, ART={ic_gem:'gem'}, clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const S={gems:10000,b:[{id:1,t:'hall',lv:1,x:0,y:0,w:{e:7201000,t:7200,n:0},ready:1},{id:2,t:'mug',lv:1,x:200,y:0,w:{e:7201000,t:7200,n:1}}]};
const leftOf=b=>Math.max(0,Math.ceil((b.w.e-now())/1000)),hurry=b=>Math.max(5,Math.ceil(5*(leftOf(b)/60)**.8));
const tfmt=s=>String(s),up4=b=>!(b.w&&b.w.n),topOf=()=>100,pic1=t=>t,vip=()=>false,filmTxt=()=>'▶ ',wx=x=>x,wy=y=>y;
const ducks=[],wish=()=>null,tourTap=()=>false,snd=()=>{},collect=b=>actions.push(['collect',b.id]),waiting=()=>actions.push('waiting'),repair=()=>{},hud=()=>{},save=()=>{},townTap=()=>{},topLv=()=>3,upCost=()=>10;
const sheet=(k,html)=>{open=k;menus.push(html)},closeSheet=()=>{open=null},shopSheet=()=>{open='shop'},menSheet=()=>{open='men'};
function step(){for(const b of S.b)if(b.w&&b.w.e<=now()){if(!b.w.n)b.lv++;delete b.w}}
function watch(done,fail){if(watching)return;watching={done,fail}}
const $=()=>({addEventListener:(name,fn)=>shadeClick=fn});
const run=(a,k)=>shadeClick({target:{id:'',closest:()=>({dataset:{a,k}})}});
` + between('let workId=null;', 'function menSheet(){') +
 between("$('#shade').addEventListener('click',", 'const later=[];') +
 between('function tapAt(px,py){','/* ---------- tourists:') +
 between('const workClockY=', 'function drawClock(')
,c);
const check = (code) => vm.runInContext(code,c);
check('tapAt(200,-40)');assert.equal(check('workId'),2);assert.match(check('menus.at(-1)'),/กำลังก่อสร้าง/);
check('tapAt(0,workClockY(S.b[0]))');assert.equal(check('workId'),1);assert.match(check('menus.at(-1)'),/กำลังอัปเกรด/);
check('tapAt(0,-40)');assert.equal(check('workId'),1);
check('run("fastad","1")');assert.match(check('menus.at(-1)'),/disabled/);
check('let before=S.b[0].w.e, f=watching;watching=null;f.fail()');assert.equal(check('S.b[0].w.e'),check('before'));
check('run("fastad","1");f=watching;watching=null;f.done()');assert.equal(check('S.b[0].w.e'),check('before-1800000'));assert.equal(check('S.b[1].w.e'),7201000);
check('let g0=S.gems, price=hurry(S.b[0]);run("fast","1");run("fast","1")');assert.equal(check('S.gems'),check('g0-price'));assert.equal(check('S.b[0].lv'),2);assert.match(check('menus.at(-1)'),/เสร็จเรียบร้อยแล้ว/);
check('lang=1;tapAt(200,workClockY(S.b[1]))');assert.match(check('menus.at(-1)'),/Under construction/);
check('S.gems=0;run("fast","2")');assert.equal(check('open'),'shop');assert.equal(check('S.gems'),0);assert.ok(check('S.b[1].w'));
check('S.b[1].w={e:now()+5000,t:5,n:1};tapAt(200,-40)');assert.equal(check('open'),'work');assert.match(check('menus.at(-1)'),/Under construction/);
check('run("fastad","2");let old=watching;S.b[1].w={e:now()+100000,t:100,n:0};watching=null;old.done()');assert.equal(check('S.b[1].w.e'),101000);
check('nowMs=101000;step();workSheet(S.b[1])');assert.match(check('menus.at(-1)'),/Work completed/);
assert.match(fs.readFileSync('app/src/main/res/values-th/strings.xml','utf8'),/<string name="app_name">Duck Village<\/string>/);
assert.match(fs.readFileSync('app/src/main/res/values/strings.xml','utf8'),/<string name="app_name">Duck Village<\/string>/);
console.log('PASS: construction, upgrade, timer, short jobs, Thai/English, exact gem charge, insufficient gems, failed/completed ads, stale ad callback, natural completion, launcher labels');
