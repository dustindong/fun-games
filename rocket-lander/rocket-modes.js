// New objectives run on the host's fixed 60 Hz clock. The serializable state is
// sent alongside the target, so a late joiner or replacement host gets it all.
const RocketModes=(()=>{
 const descriptions={
  tag:["Tag","Avoid the gold ring. Bump a pilot to pass it. Every 10 seconds all unmarked pilots earn a point and the ring moves."],
  lava:["Rising Lava","Lift off in 5 seconds. Avoid lava, crashes and holding the ceiling for a second. Last pilot wins. If time runs out, survivors compare points. Earn 1 per second and double near the lava."],
  fuel:["Fuel Rush","Six seconds of thrust per tank. Land on the pad to refill and score. Rest on the floor for a slower refill."],
  territory:["Territory Control","Hold a pad for 1 second to claim its color. Each pad you own scores every 3 seconds. Take your rivals’ pads to stop their income."],
  rescue:["Co-op Rescue","Save 3 astronauts together. Fly through the beacon, then land on the pad for 0.75 seconds. A crash returns the astronaut to the beacon."],
  trick:["Trick Attack","Score 1 for a capture, plus 2 per full rotation in flight (up to 3) and 2 for a soft, centered landing. Touching the floor clears your trick."]
 };
 const ids=Object.keys(descriptions),tank=360,fuse=600,mission=3;
 const pilot=(g,id)=>g.pilots.find(p=>p.id===id);
 const emit=(s,text)=>s.event={text,frame:s.frame};
 const offset=(s,x,y)=>{const w=s.arena.right-s.arena.left;return ((x-y+w*1.5)%w+w)%w-w/2};
 function site(s,avoid){
  // Spread the objectives across free cells, including in narrow corridors.
  const a=s.arena;
  let best=null,dist=-1;
  for(let y=a.top;y<=a.bottom;y+=30)for(let x=a.left+55;x<=a.right-55;x+=30){
   if(a.rocks.some(o=>Math.abs(o.x-x)<o.w/2+53&&Math.abs(o.y-y)<o.h/2+40))continue;
   const d=Math.min(...avoid.map(q=>Math.hypot(offset(s,x,q.x),y-q.y)));
   if(d>dist){dist=d;best={x,y}}
  }
  return best;
 }
 function init(s,minutes){
  if(!ids.includes(s.mode))return;
  const g=s.game={mode:s.mode,pilots:[]};
  if(s.mode==="tag")Object.assign(g,{marked:null,next:fuse,lock:0});
  if(s.mode==="lava")Object.assign(g,{duration:minutes*3600,line:480});
  if(s.mode==="rescue")Object.assign(g,{carrier:null,beacon:site(s,[s.target]),saved:0});
  if(s.mode==="territory"){
   const zones=[{...s.target,owner:null}];
   while(zones.length<3)zones.push({...site(s,zones),id:zones.length+1,w:s.target.w,owner:null});
   g.zones=zones;
  }
 }
 function add(s,id){
  if(!s.game)return;
  const entry={id};
  if(s.mode==="lava")entry.heat=0;
  if(s.mode==="fuel")entry.fuel=tank;
  if(s.mode==="territory")Object.assign(entry,{zone:-1,claims:0});
  if(s.mode==="trick")Object.assign(entry,{rotation:0,bonus:0,landed:false});
  s.game.pilots.push(entry);
 }
 function remove(s,id){
  const g=s.game;if(!g)return;
  g.pilots=g.pilots.filter(p=>p.id!==id);
  if(g.marked===id)g.marked=null;
  if(g.carrier===id)g.carrier=null;
  for(const z of g.zones||[])if(z.owner===id)z.owner=null;
 }
 function choose(s){
  const g=s.game,all=[...s.players.values()],choices=all.filter(p=>!p.dead&&p.id!==g.marked);
  const p=choices[Math.floor(s.random()*choices.length)]||all.find(p=>!p.dead)||all[0];
  if(p){g.marked=p.id;g.lock=s.frame+45;emit(s,p.name+" has the ring")}
 }
 function before(s){
  const g=s.game;
  if(s.mode==="tag"){
   if(!g.marked)choose(s);
   if(s.frame>=g.next){
    for(const p of s.players.values())if(p.id!==g.marked)p.score++;
    g.next+=fuse;choose(s);
   }
  }
  if(s.mode==="lava")g.line=471-411*Math.max(0,Math.min(1,(s.frame-300)/(g.duration-300)));
 }
 function bump(s,p,q){
  const g=s.game;
  if(!p||!q||s.frame<g.lock||p.dead||q.dead)return;
  const next=g.marked===p.id?q:g.marked===q.id?p:null;
  if(next){g.marked=next.id;g.lock=s.frame+50;emit(s,next.name+" has the ring")}
 }
 function power(s,p,k){
  const m=pilot(s.game,p.id);
  if(m.fuel<=0)return {...k,up:false};
  if(k.up)m.fuel--;
  return k;
 }
 function lost(s,p){
  if(s.mode==="rescue"&&s.game.carrier===p.id)s.game.carrier=null;
  if(s.mode==="trick")Object.assign(pilot(s.game,p.id),{rotation:0,bonus:0,landed:false});
  if(s.mode==="territory")pilot(s.game,p.id).zone=-1;
 }
 function eliminate(s,p,hot){
  p.dead=p.eliminated=true;p.eliminatedAt=s.frame;p.crashes++;
  p.longest=s.frame-p.spawnFrame;p.contacts=0;p.reason=hot?"Overheated":"Lava";p.respawnAt=s.frame;
  emit(s,p.name+(hot?" overheated":" reached the lava"));
 }
 function contact(s,p,onGoal,onFloor,zone){
  const g=s.game,m=pilot(g,p.id);
  switch(s.mode){
   case "tag":return false;
   case "lava":
    m.heat=p.y<15?m.heat+1:0;
    if(m.heat>=60||s.frame>=300&&p.y+10.8>=g.line){eliminate(s,p,m.heat>=60);return false}
    if(s.frame%60===0)p.score+=s.frame>300&&g.line-p.y<=70?2:1;
    return false;
   case "fuel":
    if(onGoal)m.fuel=tank;
    else if(onFloor&&!p.thrust)m.fuel=Math.min(tank,m.fuel+3);
    return onGoal;
   case "territory":{
    if(zone!==m.zone){m.zone=zone;p.contacts=0}
    if(zone<0)return false;
    const z=g.zones[zone];
    if(z.owner===p.id){p.contacts=0;return false}
    if(++p.contacts>=60){
     z.owner=p.id;m.claims++;p.contacts=0;
     emit(s,p.name+" claimed a pad");
    }
    return false;
   }
   case "rescue":
    if(!g.carrier&&Math.hypot(offset(s,p.x,g.beacon.x),p.y-g.beacon.y)<24){
     g.carrier=p.id;emit(s,p.name+" picked up the astronaut");
    }
    if(g.carrier!==p.id||!onGoal){p.contacts=0;return false}
    return true;
   case "trick":
    if(onFloor){m.rotation=0;m.bonus=0;m.landed=false}
    else if(!onGoal&&p.contacts===0)m.rotation+=Math.atan2(Math.sin(p.a-p.beforeAngle),Math.cos(p.a-p.beforeAngle));
    else if(onGoal&&!m.landed){
     const precise=p.y<s.target.y&&Math.abs(s.target.x-p.x)<=14&&Math.abs(p.a)<.21&&p.preVy>=0&&p.preVy*4<=55&&Math.abs(p.preVx)*4<=25;
     m.bonus=2*spins(m)+(precise?2:0);m.landed=true;
    }
    return onGoal;
  }
 }
 function spins(m){return Math.min(3,Math.floor(Math.abs(m.rotation)/(2*Math.PI)))}
 function after(s){
  if(s.mode==="territory"&&s.frame%180===0)for(const z of s.game.zones){
   const owner=s.players.get(z.owner);if(owner)owner.score++;
  }
 }
 function award(s,winner){
  if(s.mode==="rescue"){
   s.game.saved++;s.game.carrier=null;s.game.beacon=site(s,[s.target]);
   emit(s,winner.name+" delivered an astronaut · "+s.game.saved+"/"+mission);
  }
  if(s.mode==="trick")for(const m of s.game.pilots){
   if(m.id===winner.id||m.landed){m.rotation=0;m.bonus=0;m.landed=false}
  }
 }
 function aim(s,p){
  const g=s.game;
  if(!g)return s.target;
  if(s.mode==="tag"){
   const other=[...s.players.values()].filter(q=>q!==p&&!q.dead);
   if(g.marked===p.id){
    const distance=q=>Math.hypot(offset(s,q.x,p.x),q.y-p.y);
    const q=other.sort((a,b)=>distance(a)-distance(b))[0];
    if(q)return {x:q.x,y:q.y+12,chase:true};
   }
   const q=s.players.get(g.marked);
   return {x:RocketArenas.wrap((q?.x||0)+(s.arena.right-s.arena.left)*.47,s.arena),y:180+65*Math.sin(s.frame/95),chase:true};
  }
  if(s.mode==="lava"){
   const i=g.pilots.indexOf(pilot(g,p.id)),time=s.frame/105+i*2.4;
   const x=RocketArenas.wrap(p.x+32*Math.sin(time),s.arena);
   return {x,y:Math.max(41,Math.min(290,g.line-69+34*Math.cos(time*.8))),chase:true};
  }
  if(s.mode==="territory"){
   const i=g.pilots.indexOf(pilot(g,p.id));
   const open=g.zones.filter(z=>z.owner!==p.id);
   return open[i%open.length]||g.zones[i%3];
  }
  if(s.mode==="rescue"&&g.carrier!==p.id){
   if(!g.carrier)return {...g.beacon,y:g.beacon.y+12,chase:true};
   return {x:g.beacon.x,y:g.beacon.y-24,chase:true};
  }
  return s.target;
 }
 return {ids,descriptions,mission,tank,fuse,init,add,remove,before,bump,power,lost,contact,after,award,aim,spins,pilot};
})();
