const {game,amounts,validLayout}=require('./game');
const first=['พี่เป็ด','ก๊าบ','เจ้าไข่','เป็ดน้อย','ลุงเป็ด','แม่เป็ด','หมวกฟาง','เป็ดแสบ','Captain','Ducky','Quack','Duck','Waddle','Sunny','Puddle'];
const last=['สายซิ่ง','ริมน้ำ','นักชิม','ไข่ดาว','ปากคลอง','ขนฟู','ติดปีก','สายลม','เท้าไฟ','ตื่นสาย','ส้มจี๊ด','จอมจุ้น','Splash','Pancake','Toast','Rocket','Pepper','Mango','Noodle','Moon','เมฆทอง','เรือบิน','ทุ่งข้าว','เกาะลอย','ฟ้าคราม','แสงดาว','สายหมอก'];
const BOT_COUNT=400;
const names=last.flatMap(suffix=>first.map(prefix=>prefix+suffix));
const shuffleNames=game.rng(719304);
for(let i=names.length-1;i>0;i--){
  const j=Math.floor(shuffleNames()*(i+1));
  [names[i],names[j]]=[names[j],names[i]];
}
function botName(i){return names[i];}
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
    if(k==='hq'||k==='wall'||(b.unlock||1)>hq) continue;
    const count=game.maxCount(k,hq);
    for(let j=0;j<count;j++){
      const anchor=b.kind==='defense'?defensePosts[post++%4]:b.kind==='make'?district.farm:b.kind==='store'?district.vault:district.camp;
      near(k,anchor,Math.max(1,game.bMaxLv(k,hq)-Math.floor(random()*3)));
    }
  }
  return validLayout(layout);
}

function bot(i, time) {
  const random=game.rng(15791*(i+1)), hq=i<300 ? i%10+1 : 11+(i-300)%5;
  const layout=villageLayout(i,hq,random);
  const caps=game.limits(layout).caps, stockCap=amounts(k=>Math.floor(caps[k]*(.5+random()*.45)));
  return {name:botName(i),layout,hq,medals:Math.max(0,Math.floor((hq-1)*100+random()*180-90)),
    isBot:true,layoutVersion:BOT_LAYOUT_VERSION,res:stockCap,stockCap,stockAt:time,shieldUntil:0,lockedUntil:0,onlineUntil:0,seq:0};
}
module.exports={bot,botName,BOT_COUNT,BOT_LAYOUT_VERSION};
