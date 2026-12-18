const {game,amounts,validLayout}=require('./game');
const first=['พี่เป็ด','ก๊าบ','เจ้าไข่','เป็ดน้อย','ลุงเป็ด','แม่เป็ด','หมวกฟาง','เป็ดแสบ','Captain','Ducky','Quack','Duck','Waddle','Sunny','Puddle'];
const last=['สายซิ่ง','ริมน้ำ','นักชิม','ไข่ดาว','ปากคลอง','ขนฟู','ติดปีก','สายลม','เท้าไฟ','ตื่นสาย','ส้มจี๊ด','จอมจุ้น','Splash','Pancake','Toast','Rocket','Pepper','Mango','Noodle','Moon','เมฆทอง','เรือบิน','ทุ่งข้าว','เกาะลอย','ฟ้าคราม','แสงดาว','สายหมอก'];
const BOT_COUNT=925;   // 400 original bases + 35 per HQ level for levels 1-15
const names=last.flatMap(suffix=>first.map(prefix=>prefix+suffix));
const shuffleNames=game.rng(719304);
for(let i=names.length-1;i>0;i--){
  const j=Math.floor(shuffleNames()*(i+1));
  [names[i],names[j]]=[names[j],names[i]];
}
function botName(i){return i>=EXTRA_START ? extraNames[i-EXTRA_START] : names[i];}
const BOT_LAYOUT_VERSION=2;

function villageLayout(i,hq,random) {
  const layout=[], occupied=new Uint8Array(40*40);
  const style=Math.floor(i/10)%5, turn=Math.floor(random()*4), mirror=random()<.5;
  const originX=17+Math.floor(random()*6), originY=17+Math.floor(random()*6);
  // Local tile coordinates are relative to the village centre. Rotate entire footprints together.
  function position(x,y,size) {
    if(mirror) x=-x-size;
    for(let n=0;n<turn;n++) [x,y]=[-y-size,x];
    return [originX+x,originY+y];
  }
  function place(k,x,y,lv) {
    const size=game.B[k].size;
    [x,y]=position(x,y,size);
    if(x<1 || y<1 || x+size>39 || y+size>39) return false;
    for(let row=y;row<y+size;row++) for(let col=x;col<x+size;col++) if(occupied[row*40+col]) return false;
    for(let row=y;row<y+size;row++) occupied.fill(1,row*40+x,row*40+x+size);
    layout.push({id:layout.length+1,k,x,y,lv}); return true;
  }
  const keeps=[[-1,-1],[-3,-2],[1,-3],[-3,1],[0,0]], keep=keeps[style];
  place('hq',...keep,hq);
  let walls=game.maxCount('wall',hq);
  const wallLevel=Math.max(1,game.bMaxLv('wall',hq)-Math.floor(random()*3));
  function wall(x,y) { if(walls && place('wall',x,y,wallLevel)) walls--; }
  function courtyard(x,y,w,h) {
    // Only add complete enclosures. Shared walls cost fewer segments.
    const perimeter=[];
    for(let col=x;col<x+w;col++) perimeter.push([col,y],[col,y+h-1]);
    for(let row=y+1;row<y+h-1;row++) perimeter.push([x,row],[x+w-1,row]);
    const needed=perimeter.filter(([col,row])=>{const [a,b]=position(col,row,1);return !occupied[b*40+a];}).length;
    if(needed<=walls) for(const [col,row] of perimeter) wall(col,row);
  }
  const width=hq<3?6:7+Math.floor(random()*3), height=hq<3?6:7+Math.floor(random()*3);
  const x=keep[0]-2, y=keep[1]-2;
  if(style===3) { // Working village with an open front and a guarded rear lane.
    for(let col=x-2;col<x+width+3;col++) wall(col,y);
    for(let row=y+1;row<y+height;row++) {wall(x-2,row);wall(x+width+2,row);}
    courtyard(x-2,y+height-1,7,6);
  } else {
    courtyard(x,y,width,height);
    if(style===0) courtyard(x-2,y-2,width+4,height+4);
    if(style===1 || style===4) courtyard(x+width-1,y,7,height);
    if(style===2 || style===4) courtyard(x,y+height-1,width,7);
    if(style===2) courtyard(x-width+1,y,width,height);
  }
  const districts=[
    {farm:[-6,6],camp:[7,2],vault:[0,1]},
    {farm:[6,6],camp:[-8,4],vault:[5,-2]},
    {farm:[-4,8],camp:[7,3],vault:[0,4]},
    {farm:[4,1],camp:[-5,8],vault:[-2,4]},
    {farm:[7,-6],camp:[-7,2],vault:[5,1]}
  ];
  const district=districts[style], spread=hq<3?2:4;
  // Search outwards from a functional district, keeping narrow lanes between groups.
  function near(k,anchor,lv) {
    const x=anchor[0]+Math.floor(random()*(spread*2+1))-spread;
    const y=anchor[1]+Math.floor(random()*(spread*2+1))-spread;
    for(let r=0;r<=32;r++) {
      for(let d=-r;d<=r;d++) {
        if(place(k,x+d,y-r,lv) || (r && place(k,x+d,y+r,lv))) return;
      }
      for(let d=1-r;d<r;d++) if(place(k,x-r,y+d,lv) || place(k,x+r,y+d,lv)) return;
    }
    throw Error('No plot for '+k);
  }
  const defensePosts=[[x+1,y+1],[x+width-3,y+height-3],[x+width-3,y+1],[x+1,y+height-3]];
  let post=style;
  for(const [k,b] of Object.entries(game.B)){
    if(k==='hq'||k==='wall'||k==='alliance'||(b.unlock||1)>hq) continue;   // helper bases have no alliance nest
    const count=game.maxCount(k,hq);
    for(let j=0;j<count;j++){
      const anchor=b.kind==='defense'?defensePosts[post++%4]:b.kind==='make'?district.farm:b.kind==='store'?district.vault:district.camp;
      near(k,anchor,Math.max(1,game.bMaxLv(k,hq)-Math.floor(random()*3)));
    }
  }
  return validLayout(layout);
}

// Bases 401-925: thirty-five more per HQ level (1-15), each built from its own plan so no two look alike.
// They are laid out the way players build: a walled core, farms, stores and camps in districts, walls that run
// out where a player ran out of walls, and a mix of rushed, ordinary and maxed bases.
const EXTRA_FIRST=['ซุปเปอร์','จอม','น้อง','บิ๊ก','เสือ','ยอด','หัวหน้า','ขุน','เทพ','เซียน','Mr.','Lady','Duke','Sir','Boss','Mama'];
const EXTRA_LAST=['เป็ดย่าง','ก้าบก้าบ','ปีกหัก','ไข่เค็ม','หนองน้ำ','ทุ่งนา','บึงใหญ่','คลองเตย','ขาสั้น','จะงอยทอง','Quack','Waddle','Feather','Puddle','Beak','Paddle'];
const extraNames=EXTRA_LAST.flatMap(suffix=>EXTRA_FIRST.map(prefix=>prefix+suffix));
const shuffleExtra=game.rng(551237);
for(let i=extraNames.length-1;i>0;i--){
  const j=Math.floor(shuffleExtra()*(i+1));
  [extraNames[i],extraNames[j]]=[extraNames[j],extraNames[i]];
}
// Append without shuffling existing names or changing saved bot IDs.
for(const tail of ['ป้อมทอง','สายหมอก','สายรุ้ง','นักบิน','ท่าเรือ','แสงเหนือ','จันทร์เจ้า','ชานเมือง','ตะวัน','เกาะลับ','ค่ายกล','ดาวเหนือ','เรือด่วน','น้ำผึ้ง','ลำธาร','ป่าสน','เมฆขาว','สายน้ำ','หอคอย','ปีกทอง'])
  for(const prefix of EXTRA_FIRST)extraNames.push(prefix+tail);
const EXTRA_START=400, EXTRA_LEVELS=15;
// One plan per slot in a level: wall style, how loose the village is, which group guards the HQ, how far it is upgraded.
const PLANS=[
  {walls:'ring',spread:1,core:'defense',tier:'strong',shift:[0,0]},
  {walls:'none',spread:3,core:'store',tier:'weak',shift:[-5,3]},
  {walls:'fragments',spread:2,core:'defense',tier:'normal',shift:[6,-4]},
  {walls:'double',spread:1,core:'store',tier:'strong',shift:[0,0]},
  {walls:'cells',spread:2,core:'defense',tier:'normal',shift:[-3,-6]},
  {walls:'ring',spread:2,core:'store',tier:'weak',shift:[7,5]},
  {walls:'line',spread:2,core:'defense',tier:'normal',shift:[-7,0]},
  {walls:'cells',spread:1,core:'store',tier:'strong',shift:[4,4]},
  {walls:'fragments',spread:3,core:'make',tier:'weak',shift:[-6,-5]},
  {walls:'double',spread:2,core:'defense',tier:'normal',shift:[3,-7]},
  {walls:'ring',spread:3,core:'make',tier:'normal',shift:[-4,6]},
  {walls:'line',spread:1,core:'store',tier:'strong',shift:[6,1]},
  {walls:'none',spread:2,core:'defense',tier:'normal',shift:[0,-5]},
  {walls:'cells',spread:3,core:'make',tier:'weak',shift:[-2,7]},
  {walls:'double',spread:1,core:'defense',tier:'strong',shift:[-6,2]}
];
for(let i=0;i<20;i++)PLANS.push({
  walls:['ring','fragments','double','cells','line'][i%5],spread:1+i%3,
  core:['store','defense','make'][(i+1)%3],tier:['weak','normal','strong','normal'][i%4],
  shift:[(i*7)%13-6,(i*5)%11-5]
});
function plannedLayout(slot,hq,random) {
  const plan=PLANS[slot], layout=[], occupied=new Uint8Array(40*40);
  const cx=19+plan.shift[0]+Math.floor(random()*3)-1, cy=19+plan.shift[1]+Math.floor(random()*3)-1;
  const angle0=random()*Math.PI*2, gap=plan.spread>=3?1:0;
  const free=(x,y,size,margin)=>{
    if(x<1 || y<1 || x+size>39 || y+size>39) return false;
    for(let row=y-margin;row<y+size+margin;row++) for(let col=x-margin;col<x+size+margin;col++)
      if(row>=0 && col>=0 && row<40 && col<40 && occupied[row*40+col]) return false;
    return true;
  };
  const take=(k,x,y,lv)=>{
    const size=game.B[k].size;
    for(let row=y;row<y+size;row++) occupied.fill(1,row*40+x,row*40+x+size);
    layout.push({id:layout.length+1,k,x,y,lv});
  };
  // Search outward from a point for the nearest free plot, keeping a lane between buildings on loose bases.
  const settle=(k,ax,ay,lv,margin)=>{
    const size=game.B[k].size;
    ax=Math.round(ax-size/2); ay=Math.round(ay-size/2);
    for(let r=0;r<=40;r++) for(let d=-r;d<=r;d++)
      for(const [x,y] of [[ax+d,ay-r],[ax+d,ay+r],[ax-r,ay+d],[ax+r,ay+d]])
        if(free(x,y,size,margin)) {take(k,x,y,lv);return true;}
    return false;
  };
  const level=k=>{
    const max=game.bMaxLv(k,hq), drop=plan.tier==='strong'?Math.floor(random()*2):plan.tier==='weak'?2+Math.floor(random()*3):Math.floor(random()*3);
    return Math.max(1,max-drop);
  };
  const count=k=>{
    const max=game.maxCount(k,hq);
    if(plan.tier!=='weak' || max<=1) return max;
    return Math.max(1,Math.round(max*(.6+random()*.25)));   // a rushed base still misses a few buildings
  };
  let walls=game.maxCount('wall',hq);
  if(plan.tier==='weak') walls=Math.floor(walls*(.35+random()*.25));
  const wallLv=Math.max(1,game.bMaxLv('wall',hq)-(plan.tier==='strong'?0:plan.tier==='weak'?2+Math.floor(random()*2):Math.floor(random()*2)));
  const wallAt=(x,y)=>{ if(walls>0 && x>=1 && y>=1 && x<39 && y<39 && !occupied[y*40+x]) {take('wall',x,y,wallLv);walls--;} };
  const box=items=>{
    let x0=40,y0=40,x1=0,y1=0;
    for(const b of items){const s=game.B[b.k].size;x0=Math.min(x0,b.x);y0=Math.min(y0,b.y);x1=Math.max(x1,b.x+s);y1=Math.max(y1,b.y+s);}
    return [x0-1,y0-1,x1,y1];
  };
  const fence=([x0,y0,x1,y1])=>{
    for(let x=x0;x<=x1;x++){wallAt(x,y0);wallAt(x,y1);}
    for(let y=y0+1;y<y1;y++){wallAt(x0,y);wallAt(x1,y);}
  };
  settle('hq',cx,cy,hq,0);
  const groups={defense:[],store:[],make:[],other:[]};
  for(const [k,b] of Object.entries(game.B)){
    if(k==='hq' || k==='wall' || k==='alliance' || (b.unlock||1)>hq) continue;
    const g=b.kind==='defense'?'defense':b.kind==='store'?'store':b.kind==='make'?'make':'other';
    for(let j=0,n=count(k);j<n;j++) groups[g].push(k);
  }
  // The core group hugs the HQ and is walled first, so later districts are built around it like a player would.
  const order=[plan.core].concat(['defense','store','make'].filter(g=>g!==plan.core),['other']);
  const ring=[0,3+plan.spread*1.2,5.5+plan.spread*1.6,7.5+plan.spread*2];
  order.forEach((g,index)=>{
    const list=groups[g], members=[];
    list.forEach((k,j)=>{
      const turn=index===0 ? j/list.length*Math.PI*2 : angle0+index*2.1+(j/list.length-.5)*(1.4+plan.spread*.4);
      const distance=index===0 ? 2.5+plan.spread*.6 : ring[Math.min(3,index)]+(random()-.5)*plan.spread;
      if(settle(k,cx+Math.cos(turn)*distance,cy+Math.sin(turn)*distance,level(k),index===0?0:gap)) members.push(layout[layout.length-1]);
    });
    if(index===0 && plan.walls!=='none' && plan.walls!=='fragments') fence(box([layout[0]].concat(members)));
    else if(index>0 && plan.walls==='cells' && g!=='other' && members.length) fence(box(members));
  });
  if(plan.walls==='double') fence(box(layout.filter(b=>b.k!=='wall')).map((v,i)=>v+(i<2?-1:1)));
  else if(plan.walls==='line') {
    // One long wall across one side of the village, like a player blocking the side troops usually come from.
    const [x0,y0,x1,y1]=box(layout.filter(b=>b.k!=='wall'));
    const vertical=random()<.5, side=random()<.5;
    if(vertical) for(let y=y0;y<=y1;y++) wallAt(side?x0-1:x1+1,y);
    else for(let x=x0;x<=x1;x++) wallAt(x,side?y0-1:y1+1);
  } else if(plan.walls==='fragments') {
    // Short pieces beside defenses: a player who started walling and never finished.
    for(const b of layout.filter(item=>item.k!=='wall' && game.B[item.k].kind==='defense')) {
      const s=game.B[b.k].size, side=Math.floor(random()*4);
      for(let t=-1;t<=s;t++) side===0?wallAt(b.x+t,b.y-1):side===1?wallAt(b.x+t,b.y+s):side===2?wallAt(b.x-1,b.y+t):wallAt(b.x+s,b.y+t);
    }
  }
  // Walls a strong player still has left go round the storages.
  if(plan.tier==='strong' && walls>0) { const vault=layout.filter(b=>b.k!=='wall' && game.B[b.k].kind==='store'); if(vault.length) fence(box(vault)); }
  return validLayout(layout);
}

function bot(i, time) {
  const extra=i>=EXTRA_START, slot=extra ? Math.floor((i-EXTRA_START)/EXTRA_LEVELS) : 0;
  const random=game.rng(15791*(i+1)), hq=extra ? 1+(i-EXTRA_START)%EXTRA_LEVELS : i<300 ? i%10+1 : 11+(i-300)%5;
  const layout=extra ? plannedLayout(slot,hq,random) : villageLayout(i,hq,random);
  const caps=game.limits(layout).caps, stockCap=amounts(k=>Math.floor(caps[k]*(.5+random()*.45)));
  return {name:botName(i),layout,hq,medals:Math.max(0,Math.floor((hq-1)*100+random()*180-90)),
    isBot:true,layoutVersion:BOT_LAYOUT_VERSION,res:stockCap,stockCap,stockAt:time,shieldUntil:0,lockedUntil:0,onlineUntil:0,seq:0};
}
module.exports={bot,botName,BOT_COUNT,BOT_LAYOUT_VERSION};
