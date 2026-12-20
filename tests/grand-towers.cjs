// The raid server accepts one to four weapons on a custom tower, refuses broken designs, and replays the battle.
const assert=require('node:assert/strict'),G=require('../functions/game.js'),F=G.field;
assert.equal(F.kitLevel([0,0,19,0],true),1);assert.equal(F.kitLevel([1,3,19,1,24,28],true),7);
for(const bad of [[0,0,4,4,0],[0,0,4,4,4,4,4],[0,0,4,0,4],[0,0,4,4,6]])assert.equal(F.kitLevel(bad,true),99);
function raid(kit){
  const m=F.FIELDS[0],list=[['hq',10],['honeypump',5],['forge',6]].map(([k,lv],i)=>({id:i+1,k,x:1,y:1,lv}));for(let i=0;i<3;i++)list.push({id:10+i,k:'slingshot',x:1,y:1,lv:6,kit});
  const spots=[];for(let y=0;y<m.size;y++)for(let x=0;x<m.size;x++)if(x-y<m.landing-2&&!m.terrain[y*m.size+x]&&x>1&&y<m.size-2)spots.push([x+.5,y+.5]);
  const b={army:{giant:3,sling:8},heroes:{},fitness:{},fitnessVersion:2,specVersion:1,buildings:F.spreadLayout(list,0),field:{v:1,map:0,guards:[]},cats:[],loot:{honey:0,veggie:0,syrup:0},honeyVersion:1,commandVersion:1,baseGuard:0,startedAt:1e12,seed:7,aids:[]};
  const ev=[...Array(11)].map((_,i)=>({t:10+i,k:i<3?'giant':'sling',x:spots[i*7%spots.length][0],y:spots[i*7%spots.length][1]}));
  return G.replay(b,ev,F.FIELD_TIME.online*20,1e9);
}
const four=raid([1,3,19,1,24,28]);assert.deepEqual(raid([1,3,19,1,24,28]),four,'the same raid twice ends the same');assert(Number.isFinite(four.pct));
assert(four.pct<=raid([1,3,19,0]).pct,'four weapons defend at least as well as one');
console.log('PASS grand towers on the raid server');
