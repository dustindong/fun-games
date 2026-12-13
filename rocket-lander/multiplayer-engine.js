function multiplayerEngine(){
 const {W,H,FLOOR,SCALE,STEP,WAIT,HALF_H,LAND_SPEED,MAX_TILT,D,V,norm,body,box,rocketShape,applyControls,finishFlight,HULL_DENSITY,PLATFORM_W,PLATFORM_H}=rocketPhysics();
 const MAX=8,CONTACT=99,RESPAWN=120,colors=["#72aae8","#f4be36","#f781a4","#79e5b5","#c4a4ff","#ff9b65","#62d9e7","#e7edf4"];
 function goal(s){
  const {x,y}=RocketArenas.goal(s.arena,s.random,s.mode==="chaos");
  s.target={x,y:y-PLATFORM_H/2*SCALE,w:PLATFORM_W*SCALE,id:++s.goalId};s.goalOrigin=x;s.goalFrame=s.frame;
  s.platform=body(s.world,D.b2Body.b2_staticBody,x/SCALE,y/SCALE,box(PLATFORM_W,PLATFORM_H),1,.2);
  for(const p of s.players.values())p.contacts=0;
 }
 function make(random=Math.random,mode="classic",arenaId="classic"){
  const arena=RocketArenas.get(arenaId),world=new D.b2World(new V(0,arena.gravity),true),s={world,random,mode,arena,arenaId:RocketArenas.valid(arenaId),gravity:arena.gravity,boost:1,frame:0,goalId:0,powerOrb:null,nextOrbFrame:600,players:new Map(),byBody:new Map(),event:null};
  s.floor=body(world,D.b2Body.b2_staticBody,W/(2*SCALE),FLOOR/SCALE+1.6,box(W/SCALE,3.2),1,.4);
  for(const o of arena.rocks)body(world,D.b2Body.b2_staticBody,o.x/SCALE,o.y/SCALE,box(o.w/SCALE,o.h/SCALE),1,.35);
  goal(s);
  const listener=new D.b2ContactListener();
  listener.PostSolve=(contact,impulse)=>{
   const p=s.byBody.get(contact.GetFixtureA().GetBody()),q=s.byBody.get(contact.GetFixtureB().GetBody());
   if(!p&&!q)return;
   const values=impulse.normalImpulses,mean=values.reduce((a,b)=>a+b,0)/values.length,relative=p&&q?Math.hypot(p.preVx-q.preVx,p.preVy-q.preVy):0;
   for(const player of [p,q]){
    if(!player||player.dead||s.frame<player.protectedUntil||mean<3||s.frame-player.lastImpact<6)continue;
    player.lastImpact=s.frame;
    if(mean>90||player.preSpeed>50||relative>50){
     player.x=player.body.GetPosition().x*SCALE;player.y=player.body.GetPosition().y*SCALE;player.dead=true;player.respawnAt=s.frame+RESPAWN;player.crashes++;player.longest=Math.max(player.longest,s.frame-player.spawnFrame);if(s.mode==="survival"&&player.crashes>=3){player.eliminated=true;player.eliminatedAt=s.frame;}player.reason=p&&q?"Rocket collision":"Hard impact";player.contacts=0;player.input={};player.thrust=false;
     s.event={text:player.name+" crashed"+(p&&q?" into another rocket":"")+"!",frame:s.frame};
    }
   }
  };
  world.SetContactListener(listener);return s;
 }
 function spawn(s,p){
  let x=W/2,best=-1;
  for(let i=0;i<17;i++){
   const margin=s.arena.left===0?40:24,candidate=s.arena.left+margin+i*(s.arena.right-s.arena.left-2*margin)/16;let clearance=W;
   for(const q of s.players.values())if(q!==p&&q.body){const pos=q.body.GetPosition();clearance=Math.min(clearance,Math.hypot(candidate-pos.x*SCALE,FLOOR-HALF_H-pos.y*SCALE))}
   if(clearance>best){best=clearance;x=candidate}
  }
  const shape=rocketShape();

  p.botKeys=null;p.body=body(s.world,D.b2Body.b2_dynamicBody,x/SCALE,FLOOR/SCALE-HALF_H/SCALE,shape,HULL_DENSITY,.4);
  s.byBody.set(p.body,p);Object.assign(p,{dead:false,spawnFrame:s.frame,protectedUntil:s.frame+60,contacts:0,lastImpact:-Infinity,lastAngle:0,lastScrape:-Infinity,scrape:0,input:{},lastInput:s.frame,preSpeed:0,preVx:0,preVy:0,reason:"",x,y:FLOOR-HALF_H,a:0,vx:0,vy:0,thrust:false});
 }
 function add(s,id,name,preferred,skin=RocketCosmetics.DEFAULT_SKIN,team=0,trailStyle=RocketCosmetics.DEFAULT_TRAIL){
  if(s.players.has(id)||s.players.size>=MAX)return false;
  const used=new Set([...s.players.values()].map(p=>p.color)),p={id,name,color:colors.includes(preferred)&&!used.has(preferred)?preferred:colors.find(c=>!used.has(c)),skin:RocketCosmetics.skin(skin),trailStyle:RocketCosmetics.trail(trailStyle),team:team===1?1:0,ready:false,score:0,crashes:0,captureCrashes:0,abilityReady:0,longest:0,eliminated:false,eliminatedAt:0};
  s.players.set(id,p);spawn(s,p);return true;
 }
 function remove(s,id){const p=s.players.get(id);if(!p)return;if(p.body){s.byBody.delete(p.body);s.world.DestroyBody(p.body)}s.players.delete(id)}
 function input(s,id,k){const p=s.players.get(id);if(!p||!k||typeof k!=="object")return;p.input={left:k.left===true,right:k.right===true,up:k.up===true};p.lastInput=s.frame}
 // One shared 12-second cooldown, enforced by the authoritative simulation.
 function ability(s,id,type){
  const p=s.players.get(id);if(!p||p.dead||p.eliminated||!p.body||s.frame<p.abilityReady||!["boost","brake","shield"].includes(type))return false;
  const b=p.body,v=b.GetLinearVelocity(),a=b.GetAngle();
  if(type==="boost"){const dx=v.x+22*Math.sin(a),dy=v.y-22*Math.cos(a),scale=Math.min(1,65/Math.max(1,Math.hypot(dx,dy)));b.SetLinearVelocity(new V(dx*scale,dy*scale))}
  if(type==="brake"){b.SetLinearVelocity(new V(v.x*.2,v.y*.2));b.SetAngularVelocity(b.GetAngularVelocity()*.2)}
  if(type==="shield")p.protectedUntil=Math.max(p.protectedUntil,s.frame+120);
  b.SetAwake(true);p.abilityReady=s.frame+720;s.event={text:p.name+" · "+({boost:"Boost",brake:"Air brake",shield:"Shield"})[type],frame:s.frame};return true;
 }
 const botProfiles={easy:{speed:65,tilt:.48,reaction:12,noise:.16},normal:{speed:105,tilt:.68,reaction:6,noise:.07},hard:{speed:150,tilt:.85,reaction:3,noise:.025}};
 function botControl(s,p,difficulty="normal"){
  const profile=botProfiles[difficulty]||botProfiles.normal;
  if(!p.body||p.dead||p.eliminated)return {};
  const pos=p.body.GetPosition(),v=p.body.GetLinearVelocity(),x=pos.x*SCALE,y=pos.y*SCALE,vx=v.x*SCALE,vy=v.y*SCALE,a=norm(p.body.GetAngle()),av=p.body.GetAngularVelocity();
  const clamp=(n,l,h)=>Math.max(l,Math.min(h,n)),span=s.arena.right-s.arena.left;
  const dx=((s.target.x-x+span/2)%span+span)%span-span/2,landingY=s.target.y-HALF_H-1;
  // Rise above the landing surface before approaching horizontally, then descend slowly.
  const approach=Math.abs(dx)>23,above=y<landingY-22;
  let goalY=approach?landingY-54:landingY,desiredVx=clamp(dx*1.7,-profile.speed,profile.speed);
  if(!above&&(approach||y>landingY+8)){goalY=landingY-65;desiredVx=clamp(dx*.6,-35,35)}
  if(!approach&&Math.abs(dx)<12)desiredVx=dx*.8;
  // Brake toward the target; steer away from solid terrain in the immediate flight path.
  for(const o of s.arena.rocks){const ox=((o.x-x+span/2)%span+span)%span-span/2,oy=o.y-y;if(Math.abs(ox)<o.w/2+45&&Math.abs(oy)<o.h/2+52){if(oy<0&&Math.abs(ox)<o.w/2+22){desiredVx=(ox>0?-1:1)*profile.speed;goalY=Math.max(goalY,y-10)}else if(Math.abs(oy)<o.h/2+18){desiredVx=(ox>0?-1:1)*profile.speed;goalY=Math.min(goalY,y-45)}}}
  const desiredVy=clamp((goalY-y)*1.8,-profile.speed,approach?45:25);
  const ax=clamp((desiredVx-vx)*2.3,-170,170),ay=clamp((desiredVy-vy)*2.4,-190,130),gravity=s.gravity*SCALE;
  const angle=clamp(Math.atan2(ax,Math.max(35,gravity-ay)),-profile.tilt,profile.tilt)+Math.sin(s.frame*.031+p.id.length)*profile.noise;
  if(p.contacts>0&&Math.abs(dx)<36&&Math.abs(a)<.25&&Math.abs(vx)<25&&Math.abs(vy)<25)return {};
  const turn=norm(angle-a)-av*.24,deadband=.065;
  const up=Math.cos(a)>.25&&((gravity-ay)>gravity*.40)&&(vy>desiredVy-12||Math.abs(dx)>20&&Math.abs(a)>.12);
  return {left:turn< -deadband,right:turn>deadband,up};
 }
 function driveBots(s,difficulty,powers){
  for(const p of s.players.values())if(p.id.startsWith("cpu:")&&!p.dead&&!p.eliminated){
   const profile=botProfiles[difficulty]||botProfiles.normal;
   if(s.frame%profile.reaction===0||!p.botKeys||p.botGoal!==s.target.id){p.botKeys=botControl(s,p,difficulty);p.botGoal=s.target.id}
   input(s,p.id,p.botKeys);
   if(powers&&difficulty!=="easy"&&s.frame>=p.abilityReady&&s.frame%30===0&&p.body){const v=p.body.GetLinearVelocity();if(v.Length()>30&&p.y>s.target.y-35)ability(s,p.id,"brake");else if(v.y>30&&p.y>FLOOR-85)ability(s,p.id,"shield")}
  }
 }
 function step(s,powers=false){
  s.frame++;
  if(s.mode==="chaos"){
   s.gravity=s.arena.gravity*(1+.3*Math.sin(s.frame/240));s.boost=1.22;
   s.world.SetGravity(new V(0,s.gravity));
   s.target.x=Math.max(s.arena.left+PLATFORM_W*SCALE/2,Math.min(s.arena.right-PLATFORM_W*SCALE/2,s.goalOrigin+75*Math.sin((s.frame-s.goalFrame)/100)));
   s.platform.SetPosition(new V(s.target.x/SCALE,s.target.y/SCALE+PLATFORM_H/2));
  }
  for(const p of s.players.values()){
   if(p.dead){if(!p.eliminated&&s.frame>=p.respawnAt)spawn(s,p);else continue}
   const rocket=p.body,v=rocket.GetLinearVelocity(),k=s.frame-p.lastInput<=30?p.input:{},dt=STEP;
   p.preSpeed=v.Length();p.preVx=v.x;p.preVy=v.y;
   p.thrust=!!k.up;applyControls(rocket,k,dt,s.boost,s.arena);


  }
  s.world.Step(STEP,10,10);s.world.ClearForces();
  let winner=null;const capture=s.mode==="rush"?45:s.mode==="king"?180:CONTACT;
  for(const p of s.players.values()){
   if(p.dead){if(p.body){s.byBody.delete(p.body);s.world.DestroyBody(p.body);p.body=null}continue}
   const rocket=p.body;finishFlight(rocket,s.arena);const pos=rocket.GetPosition(),v=rocket.GetLinearVelocity();
   p.x=pos.x*SCALE;p.y=pos.y*SCALE;p.a=norm(rocket.GetAngle());p.vx=v.x*SCALE;p.vy=v.y*SCALE;
   let onGoal=false,onFloor=false;
   for(let c=rocket.GetContactList();c;c=c.next){if(!c.contact.IsTouching())continue;if(c.other===s.platform)onGoal=true;if(c.other===s.floor)onFloor=true}
   if((onGoal||onFloor)&&p.preSpeed>7){if(++p.scrape>10)p.lastScrape=s.frame}else p.scrape=0;
   if(s.mode==="king"&&!onGoal)p.contacts=0;
   if(onGoal&&++p.contacts>=capture&&!winner)winner=p;
  }
  if(powers){
   if(!s.powerOrb&&s.frame>=s.nextOrbFrame){for(let i=0;i<12;i++){const q=RocketArenas.goal(s.arena,s.random);if(Math.hypot(q.x-s.target.x,q.y-s.target.y)>100){s.powerOrb={x:q.x,y:q.y};break}}if(!s.powerOrb)s.nextOrbFrame=s.frame+120}
   if(s.powerOrb){for(const p of s.players.values()){if(!p.dead&&!p.eliminated&&p.abilityReady>s.frame&&Math.hypot(p.x-s.powerOrb.x,p.y-s.powerOrb.y)<23){p.abilityReady=s.frame;s.event={text:p.name+" · Ability recharged",frame:s.frame};s.powerOrb=null;s.nextOrbFrame=s.frame+900;break}}}
  }
  if(winner){const points=s.mode==="precision"?(winner.crashes===winner.captureCrashes?3:1):1;winner.score+=points;winner.captureCrashes=winner.crashes;s.event={text:winner.name+" · "+(s.mode==="precision"&&points===3?"Clean capture":"Platform completed")+" +"+points,frame:s.frame};if(s.mode==="king"){for(const p of s.players.values())p.contacts=0}else{s.world.DestroyBody(s.platform);goal(s)}}
 }
 function snapshot(s){return {t:"state",frame:s.frame,target:{...s.target},event:s.event?{...s.event}:null,gravity:s.gravity,boost:s.boost,players:[...s.players.values()].map(p=>({id:p.id,name:p.name,color:p.color,skin:p.skin,trailStyle:p.trailStyle,team:p.team,ready:p.ready,longest:Math.max(p.longest,p.dead?0:s.frame-p.spawnFrame),eliminated:p.eliminated,eliminatedAt:p.eliminatedAt,protected:s.frame<p.protectedUntil,x:p.x,y:p.y,a:p.a,vx:p.vx,vy:p.vy,av:p.body?p.body.GetAngularVelocity():0,score:p.score,crashes:p.crashes,contacts:p.contacts,dead:!!p.dead,respawn:p.dead?Math.max(0,(p.respawnAt-s.frame)/60):0,up:!!p.thrust,reason:p.reason}))}}
 // Migration checkpoints carry authoritative fields not included in presentation snapshots.
 function checkpoint(s){
  return {...snapshot(s),arenaId:s.arenaId,mode:s.mode,powerOrb:s.powerOrb?{...s.powerOrb}:null,nextOrbFrame:s.nextOrbFrame,goalOrigin:s.goalOrigin,goalFrame:s.goalFrame,
   players:[...s.players.values()].map(p=>({id:p.id,name:p.name,color:p.color,skin:p.skin,trailStyle:p.trailStyle,team:p.team,ready:p.ready,score:p.score,crashes:p.crashes,captureCrashes:p.captureCrashes,abilityReady:p.abilityReady,longest:p.longest,eliminated:p.eliminated,eliminatedAt:p.eliminatedAt,dead:p.dead,spawnFrame:p.spawnFrame,protectedUntil:p.protectedUntil,respawnAt:p.respawnAt??0,contacts:p.contacts,reason:p.reason,x:p.x,y:p.y,a:p.a,vx:p.vx,vy:p.vy,av:p.body?p.body.GetAngularVelocity():0,lastImpact:Number.isFinite(p.lastImpact)?p.lastImpact:-1000000,scrape:p.scrape||0,lastScrape:Number.isFinite(p.lastScrape)?p.lastScrape:-1000000}))};
 }
 function restore(c){
  if(!c||!Number.isSafeInteger(c.frame)||c.frame<0||!Array.isArray(c.players)||c.players.length>MAX||!c.target||!["x","y","w","id"].every(k=>Number.isFinite(c.target[k]))||!Number.isFinite(c.gravity)||!Number.isFinite(c.boost))throw Error("Invalid migration checkpoint");
  const s=make(Math.random,c.mode,c.arenaId);
  s.frame=c.frame;s.powerOrb=c.powerOrb&&Number.isFinite(c.powerOrb.x)&&Number.isFinite(c.powerOrb.y)?{x:c.powerOrb.x,y:c.powerOrb.y}:null;s.nextOrbFrame=Number.isSafeInteger(c.nextOrbFrame)?c.nextOrbFrame:s.frame+600;s.goalId=c.target.id;s.target={...c.target};s.goalOrigin=Number.isFinite(c.goalOrigin)?c.goalOrigin:c.target.x;s.goalFrame=Number.isFinite(c.goalFrame)?c.goalFrame:c.frame;s.event=c.event;s.gravity=c.gravity;s.boost=c.boost;
  s.world.SetGravity(new V(0,s.gravity));s.platform.SetPosition(new V(c.target.x/SCALE,c.target.y/SCALE+PLATFORM_H/2));
  for(const q of c.players){
   if(typeof q.id!=="string"||typeof q.name!=="string"||!["x","y","a","vx","vy","av","score","crashes","contacts","spawnFrame","protectedUntil","respawnAt"].every(k=>Number.isFinite(q[k]))||!add(s,q.id,q.name,q.color,q.skin,q.team,q.trailStyle))throw Error("Invalid migration player");
   const p=s.players.get(q.id);
   for(const k of ["ready","score","crashes","longest","eliminated","eliminatedAt","dead","spawnFrame","protectedUntil","respawnAt","contacts","reason","x","y","a","vx","vy","lastImpact","scrape","lastScrape"])p[k]=q[k];
   p.captureCrashes=Number.isSafeInteger(q.captureCrashes)?q.captureCrashes:q.crashes;p.abilityReady=Number.isSafeInteger(q.abilityReady)?q.abilityReady:0;p.input={};p.lastInput=s.frame;p.thrust=false;
   if(q.dead){s.byBody.delete(p.body);s.world.DestroyBody(p.body);p.body=null}
   else{p.body.SetPositionAndAngle(new V(q.x/SCALE,q.y/SCALE),q.a);p.body.SetLinearVelocity(new V(q.vx/SCALE,q.vy/SCALE));p.body.SetAngularVelocity(q.av);p.body.SetAwake(true)}
  }
  return s;
 }
 // Local presentation only: collisions and awards remain host-authoritative.
 function predictor(arenaId="classic"){
  const arena=RocketArenas.get(arenaId),world=new D.b2World(new V(0,arena.gravity),true);
  body(world,D.b2Body.b2_staticBody,W/(2*SCALE),FLOOR/SCALE+1.6,box(W/SCALE,3.2),1,.4);
  for(const o of arena.rocks)body(world,D.b2Body.b2_staticBody,o.x/SCALE,o.y/SCALE,box(o.w/SCALE,o.h/SCALE),1,.35);
  const rocket=body(world,D.b2Body.b2_dynamicBody,W/(2*SCALE),FLOOR/SCALE-HALF_H/SCALE,rocketShape(),HULL_DENSITY,.4);
  let platform=null,goalId=null,boost=1,lastX=null,lastY=null,lastGravity=arena.gravity;
  function reset(q,target,gravity=40,power=1){
   if(goalId!==target.id){if(platform)world.DestroyBody(platform);platform=body(world,D.b2Body.b2_staticBody,target.x/SCALE,target.y/SCALE+PLATFORM_H/2,box(PLATFORM_W,PLATFORM_H),1,.2);goalId=target.id;lastX=target.x;lastY=target.y}
   if(target.x!==lastX||target.y!==lastY){platform.SetPosition(new V(target.x/SCALE,target.y/SCALE+PLATFORM_H/2));lastX=target.x;lastY=target.y}if(gravity!==lastGravity){world.SetGravity(new V(0,gravity));lastGravity=gravity}boost=power;
   rocket.SetPositionAndAngle(new V(q.x/SCALE,q.y/SCALE),q.a);
   rocket.SetLinearVelocity(new V(q.vx/SCALE,q.vy/SCALE));limitRocketAltitude(rocket,SCALE,V);rocket.SetAngularVelocity(q.av||0);rocket.SetAwake(true);world.ClearForces();
  }
  function tick(k){applyControls(rocket,k,STEP,boost,arena);world.Step(STEP,10,10);world.ClearForces();limitRocketAltitude(rocket,SCALE,V)}
  function pose(){const pos=rocket.GetPosition();return {x:RocketArenas.wrap(pos.x*SCALE,arena),y:pos.y*SCALE,a:norm(rocket.GetAngle())}}
  return {reset,tick,pose};
 }
 return {W,H,FLOOR,STEP,CONTACT,MAX,colors,make,add,remove,input,ability,driveBots,botControl,step,snapshot,checkpoint,restore,predictor};
}
