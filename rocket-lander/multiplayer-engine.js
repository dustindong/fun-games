function multiplayerEngine(){
 const {W,H,FLOOR,SCALE,STEP,WAIT,HALF_H,LAND_SPEED,MAX_TILT,D,V,norm,body,box,rocketShape,applyControls,finishFlight,HULL_DENSITY,PLATFORM_W,PLATFORM_H}=rocketPhysics();
 const MAX=8,CONTACT=99,RESPAWN=120,colors=["#72aae8","#f4be36","#f781a4","#79e5b5","#c4a4ff","#ff9b65","#62d9e7","#e7edf4"];
 function goal(s){
  const {x,y}=RocketArenas.goal(s.arena,s.random,s.mode==="chaos");
  s.target={x,y:y-PLATFORM_H/2*SCALE,w:PLATFORM_W*SCALE,id:++s.goalId};s.goalOrigin=x;s.goalFrame=s.frame;
  s.platform=body(s.world,D.b2Body.b2_staticBody,x/SCALE,y/SCALE,box(PLATFORM_W,PLATFORM_H),1,.2);
  for(const p of s.players.values())p.contacts=0;
 }
 function extraPads(world,game){
  return (game?.zones||[]).slice(1).map(z=>body(world,D.b2Body.b2_staticBody,z.x/SCALE,z.y/SCALE+PLATFORM_H/2,box(PLATFORM_W,PLATFORM_H),1,.2));
 }
 // Tag and Lava keep all pilots visible so flying offscreen cannot win a round.
 function ceiling(rocket,mode){
  const pos=rocket.GetPosition();
  if((mode==="tag"||mode==="lava")&&pos.y*SCALE<HALF_H){
   rocket.SetPosition(new V(pos.x,HALF_H/SCALE));
   const v=rocket.GetLinearVelocity();if(v.y<0)rocket.SetLinearVelocity(new V(v.x,0));
  }
 }
 function make(random=Math.random,mode="classic",arenaId="classic",minutes=3){
  const arena=RocketArenas.get(arenaId),world=new D.b2World(new V(0,arena.gravity),true),s={world,random,mode,arena,arenaId:RocketArenas.valid(arenaId),gravity:arena.gravity,boost:1,frame:0,goalId:0,players:new Map(),byBody:new Map(),event:null};
  s.floor=body(world,D.b2Body.b2_staticBody,W/(2*SCALE),FLOOR/SCALE+1.6,box(W/SCALE,3.2),1,.4);
  for(const o of arena.rocks)body(world,D.b2Body.b2_staticBody,o.x/SCALE,o.y/SCALE,box(o.w/SCALE,o.h/SCALE),1,.35);
  goal(s);RocketModes.init(s,minutes);s.extra=extraPads(world,s.game);
  const listener=new D.b2ContactListener();
  if(mode==="tag")listener.BeginContact=c=>RocketModes.bump(s,s.byBody.get(c.GetFixtureA().GetBody()),s.byBody.get(c.GetFixtureB().GetBody()));
  listener.PostSolve=(contact,impulse)=>{
   const p=s.byBody.get(contact.GetFixtureA().GetBody()),q=s.byBody.get(contact.GetFixtureB().GetBody());
   if(!p&&!q)return;
   const values=impulse.normalImpulses,mean=values.reduce((a,b)=>a+b,0)/values.length,relative=p&&q?Math.hypot(p.preVx-q.preVx,p.preVy-q.preVy):0;
   for(const player of [p,q]){
    if(!player||player.dead||s.frame<player.protectedUntil||mean<3||s.frame-player.lastImpact<6)continue;
    player.lastImpact=s.frame;
    if(mean>90||player.preSpeed>50||relative>50){
     player.x=player.body.GetPosition().x*SCALE;player.y=player.body.GetPosition().y*SCALE;player.dead=true;player.respawnAt=s.frame+RESPAWN;player.crashes++;player.longest=Math.max(player.longest,s.frame-player.spawnFrame);if(s.mode==="lava"||s.mode==="survival"&&player.crashes>=3){player.eliminated=true;player.eliminatedAt=s.frame;}player.reason=p&&q?"Rocket collision":"Hard impact";player.contacts=0;player.input={};player.thrust=false;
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
  const used=new Set([...s.players.values()].map(p=>p.color)),p={id,name,color:colors.includes(preferred)&&!used.has(preferred)?preferred:colors.find(c=>!used.has(c)),skin:RocketCosmetics.skin(skin),trailStyle:RocketCosmetics.trail(trailStyle),team:team===1?1:0,ready:false,score:0,crashes:0,captureCrashes:0,longest:0,eliminated:false,eliminatedAt:0};
  s.players.set(id,p);RocketModes.add(s,id);spawn(s,p);return true;
 }
 function remove(s,id){const p=s.players.get(id);if(!p)return;if(p.body){s.byBody.delete(p.body);s.world.DestroyBody(p.body)}s.players.delete(id);RocketModes.remove(s,id)}
 function input(s,id,k){const p=s.players.get(id);if(!p||!k||typeof k!=="object")return;p.input={left:k.left===true,right:k.right===true,up:k.up===true};p.lastInput=s.frame}
 const botProfiles={easy:{speed:65,tilt:.48,reaction:12,noise:.16},normal:{speed:105,tilt:.68,reaction:6,noise:.07},hard:{speed:150,tilt:.85,reaction:3,noise:.025}};
 function botControl(s,p,difficulty="normal"){
  const profile=botProfiles[difficulty]||botProfiles.normal;
  if(!p.body||p.dead||p.eliminated)return {};
  const pos=p.body.GetPosition(),v=p.body.GetLinearVelocity(),x=pos.x*SCALE,y=pos.y*SCALE,vx=v.x*SCALE,vy=v.y*SCALE,a=norm(p.body.GetAngle()),av=p.body.GetAngularVelocity();
  const clamp=(n,l,h)=>Math.max(l,Math.min(h,n)),span=s.arena.right-s.arena.left;
  const target=RocketModes.aim(s,p);
  const dx=((target.x-x+span/2)%span+span)%span-span/2,landingY=target.y-HALF_H-1;
  if(s.mode==="fuel"&&y>FLOOR-13&&RocketModes.pilot(s.game,p.id).fuel<280)return {};
  // Rise above the landing surface before approaching horizontally, then descend slowly.
  const approach=Math.abs(dx)>23,above=y<landingY-22;
  let goalY=approach?landingY-54:landingY,desiredVx=clamp(dx*1.7,-profile.speed,profile.speed);
  if(!above&&(approach||y>landingY+8)){goalY=landingY-65;desiredVx=clamp(dx*.6,-35,35)}
  if(!approach&&Math.abs(dx)<12)desiredVx=dx*.8;
  if(target.chase){goalY=landingY;desiredVx=clamp(dx*1.8,-profile.speed,profile.speed)}
  if(s.game&&!target.chase&&Math.abs(dx)<29&&Math.abs(a)<.30&&Math.abs(vx)<24&&Math.abs(vy)<32&&y>landingY-25&&y<landingY+5)return {};
  // Brake toward the target; steer away from solid terrain in the immediate flight path.
  for(const o of s.arena.rocks){const ox=((o.x-x+span/2)%span+span)%span-span/2,oy=o.y-y;if(Math.abs(ox)<o.w/2+45&&Math.abs(oy)<o.h/2+52){if(oy<0&&Math.abs(ox)<o.w/2+22){desiredVx=(ox>0?-1:1)*profile.speed;goalY=Math.max(goalY,y-10)}else if(Math.abs(oy)<o.h/2+18){desiredVx=(ox>0?-1:1)*profile.speed;goalY=Math.min(goalY,y-45)}}}
  const desiredVy=clamp((goalY-y)*1.8,-profile.speed,approach?45:25);
  const ax=clamp((desiredVx-vx)*2.3,-170,170),ay=clamp((desiredVy-vy)*2.4,-190,130),gravity=s.gravity*SCALE;
  const angle=clamp(Math.atan2(ax,Math.max(35,gravity-ay)),-profile.tilt,profile.tilt)+Math.sin(s.frame*.031+p.id.length)*profile.noise;
  if(!s.game&&p.contacts>0&&Math.abs(dx)<36&&Math.abs(a)<.25&&Math.abs(vx)<25&&Math.abs(vy)<25)return {};
  const turn=norm(angle-a)-av*.24,deadband=.065;
  const up=Math.cos(a)>.25&&((gravity-ay)>gravity*.40)&&(vy>desiredVy-12||Math.abs(dx)>20&&Math.abs(a)>.12);
  return {left:turn< -deadband,right:turn>deadband,up};
 }
 function driveBots(s,difficulty){
  for(const p of s.players.values())if(p.id.startsWith("cpu:")&&!p.dead&&!p.eliminated){
   const profile=botProfiles[difficulty]||botProfiles.normal;
   if(s.frame%profile.reaction===0||!p.botKeys||p.botGoal!==s.target.id){p.botKeys=botControl(s,p,difficulty);p.botGoal=s.target.id}
   input(s,p.id,p.botKeys);
  }
 }
 function step(s){
  s.frame++;if(s.game)RocketModes.before(s);
  if(s.mode==="chaos"){
   s.gravity=s.arena.gravity*(1+.3*Math.sin(s.frame/240));s.boost=1.22;
   s.world.SetGravity(new V(0,s.gravity));
   s.target.x=Math.max(s.arena.left+PLATFORM_W*SCALE/2,Math.min(s.arena.right-PLATFORM_W*SCALE/2,s.goalOrigin+75*Math.sin((s.frame-s.goalFrame)/100)));
   s.platform.SetPosition(new V(s.target.x/SCALE,s.target.y/SCALE+PLATFORM_H/2));
  }
  for(const p of s.players.values()){
   if(p.dead){if(!p.eliminated&&s.frame>=p.respawnAt)spawn(s,p);else continue}
   const rocket=p.body,v=rocket.GetLinearVelocity(),dt=STEP;
   let k=s.frame-p.lastInput<=30?p.input:{};
   if(s.mode==="fuel")k=RocketModes.power(s,p,k);
   if(s.mode==="trick")p.beforeAngle=norm(rocket.GetAngle());
   p.preSpeed=v.Length();p.preVx=v.x;p.preVy=v.y;
   p.thrust=!!k.up;applyControls(rocket,k,dt,s.boost,s.arena);


  }
  s.world.Step(STEP,10,10);s.world.ClearForces();
  let winner=null;const capture=s.mode==="rush"||s.mode==="rescue"?45:s.mode==="king"?180:CONTACT;
  for(const p of s.players.values()){
   if(p.dead){if(s.game)RocketModes.lost(s,p);if(p.body){s.byBody.delete(p.body);s.world.DestroyBody(p.body);p.body=null}continue}
   const rocket=p.body;finishFlight(rocket,s.arena);if(s.game)ceiling(rocket,s.mode);const pos=rocket.GetPosition(),v=rocket.GetLinearVelocity();
   p.x=pos.x*SCALE;p.y=pos.y*SCALE;p.a=norm(rocket.GetAngle());p.vx=v.x*SCALE;p.vy=v.y*SCALE;
   let onGoal=false,onFloor=false,zone=-1;
   for(let c=rocket.GetContactList();c;c=c.next){if(!c.contact.IsTouching())continue;if(c.other===s.platform)onGoal=true;if(c.other===s.floor)onFloor=true;if(s.mode==="territory"&&s.extra.includes(c.other))zone=s.extra.indexOf(c.other)+1}
   if((onGoal||onFloor)&&p.preSpeed>7){if(++p.scrape>10)p.lastScrape=s.frame}else p.scrape=0;
   if(s.game){
    onGoal=RocketModes.contact(s,p,onGoal,onFloor,onGoal?0:zone);
    if(p.dead){s.byBody.delete(p.body);s.world.DestroyBody(p.body);p.body=null;continue}
   }
   if(s.mode==="king"&&!onGoal)p.contacts=0;
   if(onGoal&&++p.contacts>=capture&&!winner)winner=p;
  }
  if(winner){
   const points=s.mode==="trick"?1+RocketModes.pilot(s.game,winner.id).bonus:
    s.mode==="precision"&&winner.crashes===winner.captureCrashes?3:1;
   winner.score+=points;winner.captureCrashes=winner.crashes;
   s.event={text:winner.name+" · "+(s.mode==="precision"&&points===3?"Clean capture":"Platform completed")+" +"+points,frame:s.frame};
   if(s.mode==="king"){for(const p of s.players.values())p.contacts=0}
   else{s.world.DestroyBody(s.platform);goal(s)}
   if(s.game)RocketModes.award(s,winner);
  }
  if(s.game)RocketModes.after(s);
 }
 function gameTarget(s){
  const target={...s.target};
  if(s.game){
   target.game={...s.game,pilots:s.game.pilots.map(m=>({...m}))};
   if(s.game.zones)target.game.zones=s.game.zones.map(z=>({...z}));
  }
  return target;
 }
 function snapshot(s){return {t:"state",frame:s.frame,target:gameTarget(s),event:s.event?{...s.event}:null,gravity:s.gravity,boost:s.boost,players:[...s.players.values()].map(p=>({id:p.id,name:p.name,color:p.color,skin:p.skin,trailStyle:p.trailStyle,team:p.team,ready:p.ready,longest:Math.max(p.longest,p.dead?0:s.frame-p.spawnFrame),eliminated:p.eliminated,eliminatedAt:p.eliminatedAt,protected:s.frame<p.protectedUntil,x:p.x,y:p.y,a:p.a,vx:p.vx,vy:p.vy,av:p.body?p.body.GetAngularVelocity():0,score:p.score,crashes:p.crashes,contacts:p.contacts,dead:!!p.dead,respawn:p.dead?Math.max(0,(p.respawnAt-s.frame)/60):0,up:!!p.thrust,reason:p.reason}))}}
 // Migration checkpoints carry authoritative fields not included in presentation snapshots.
 function checkpoint(s){
  return {...snapshot(s),arenaId:s.arenaId,mode:s.mode,goalOrigin:s.goalOrigin,goalFrame:s.goalFrame,
   players:[...s.players.values()].map(p=>({id:p.id,name:p.name,color:p.color,skin:p.skin,trailStyle:p.trailStyle,team:p.team,ready:p.ready,score:p.score,crashes:p.crashes,captureCrashes:p.captureCrashes,longest:p.longest,eliminated:p.eliminated,eliminatedAt:p.eliminatedAt,dead:p.dead,spawnFrame:p.spawnFrame,protectedUntil:p.protectedUntil,respawnAt:p.respawnAt??0,contacts:p.contacts,reason:p.reason,x:p.x,y:p.y,a:p.a,vx:p.vx,vy:p.vy,av:p.body?p.body.GetAngularVelocity():0,lastImpact:Number.isFinite(p.lastImpact)?p.lastImpact:-1000000,scrape:p.scrape||0,lastScrape:Number.isFinite(p.lastScrape)?p.lastScrape:-1000000}))};
 }
 function restore(c){
  if(!c||!Number.isSafeInteger(c.frame)||c.frame<0||!Array.isArray(c.players)||c.players.length>MAX||!c.target||!["x","y","w","id"].every(k=>Number.isFinite(c.target[k]))||!Number.isFinite(c.gravity)||!Number.isFinite(c.boost))throw Error("Invalid migration checkpoint");
  const s=make(Math.random,c.mode,c.arenaId);
  s.frame=c.frame;s.goalId=c.target.id;s.target={...c.target};s.goalOrigin=Number.isFinite(c.goalOrigin)?c.goalOrigin:c.target.x;s.goalFrame=Number.isFinite(c.goalFrame)?c.goalFrame:c.frame;s.event=c.event;s.gravity=c.gravity;s.boost=c.boost;
  s.world.SetGravity(new V(0,s.gravity));s.platform.SetPosition(new V(c.target.x/SCALE,c.target.y/SCALE+PLATFORM_H/2));
  for(const q of c.players){
   if(typeof q.id!=="string"||typeof q.name!=="string"||!["x","y","a","vx","vy","av","score","crashes","contacts","spawnFrame","protectedUntil","respawnAt"].every(k=>Number.isFinite(q[k]))||!add(s,q.id,q.name,q.color,q.skin,q.team,q.trailStyle))throw Error("Invalid migration player");
   const p=s.players.get(q.id);
   for(const k of ["ready","score","crashes","longest","eliminated","eliminatedAt","dead","spawnFrame","protectedUntil","respawnAt","contacts","reason","x","y","a","vx","vy","lastImpact","scrape","lastScrape"])p[k]=q[k];
   p.captureCrashes=Number.isSafeInteger(q.captureCrashes)?q.captureCrashes:q.crashes;p.input={};p.lastInput=s.frame;p.thrust=false;
   if(q.dead){s.byBody.delete(p.body);s.world.DestroyBody(p.body);p.body=null}
   else{p.body.SetPositionAndAngle(new V(q.x/SCALE,q.y/SCALE),q.a);p.body.SetLinearVelocity(new V(q.vx/SCALE,q.vy/SCALE));p.body.SetAngularVelocity(q.av);p.body.SetAwake(true)}
  }
  if(s.game){
   const data=c.target.game;
   if(data?.mode!==s.mode||!Array.isArray(data.pilots)||data.pilots.length!==s.players.size||
      [...s.players.keys()].some(id=>!RocketModes.pilot(data,id)))throw Error("Invalid mode checkpoint");
   if(s.mode==="territory"&&(!Array.isArray(data.zones)||data.zones.length!==3||
      data.zones.some(z=>!Number.isFinite(z.x)||!Number.isFinite(z.y))))throw Error("Invalid territory");
   for(const pad of s.extra)s.world.DestroyBody(pad);
   delete s.target.game;s.game=structuredClone(data);s.extra=extraPads(s.world,s.game);
  }
  return s;
 }
 // Local presentation only: collisions and awards remain host-authoritative.
 function predictor(arenaId="classic"){
  const arena=RocketArenas.get(arenaId),world=new D.b2World(new V(0,arena.gravity),true);
  body(world,D.b2Body.b2_staticBody,W/(2*SCALE),FLOOR/SCALE+1.6,box(W/SCALE,3.2),1,.4);
  for(const o of arena.rocks)body(world,D.b2Body.b2_staticBody,o.x/SCALE,o.y/SCALE,box(o.w/SCALE,o.h/SCALE),1,.35);
  const rocket=body(world,D.b2Body.b2_dynamicBody,W/(2*SCALE),FLOOR/SCALE-HALF_H/SCALE,rocketShape(),HULL_DENSITY,.4);
  let extra=[],mode=null,fuel=0,platform=null,goalId=null,boost=1,lastX=null,lastY=null,lastGravity=arena.gravity;
  function reset(q,target,gravity=40,power=1){
   mode=target.game?.mode;
   if(mode==="fuel")fuel=RocketModes.pilot(target.game,q.id)?.fuel||0;
   if(goalId!==target.id){
    for(const pad of extra)world.DestroyBody(pad);
    extra=extraPads(world,target.game);
    if(platform)world.DestroyBody(platform);platform=body(world,D.b2Body.b2_staticBody,target.x/SCALE,target.y/SCALE+PLATFORM_H/2,box(PLATFORM_W,PLATFORM_H),1,.2);goalId=target.id;lastX=target.x;lastY=target.y}
   if(target.x!==lastX||target.y!==lastY){platform.SetPosition(new V(target.x/SCALE,target.y/SCALE+PLATFORM_H/2));lastX=target.x;lastY=target.y}if(gravity!==lastGravity){world.SetGravity(new V(0,gravity));lastGravity=gravity}boost=power;
   rocket.SetPositionAndAngle(new V(q.x/SCALE,q.y/SCALE),q.a);
   rocket.SetLinearVelocity(new V(q.vx/SCALE,q.vy/SCALE));limitRocketAltitude(rocket,SCALE,V);rocket.SetAngularVelocity(q.av||0);rocket.SetAwake(true);world.ClearForces();
  }
  function tick(k){
   if(mode==="fuel"&&k.up){if(fuel>0)fuel--;else k={...k,up:false}}
   applyControls(rocket,k,STEP,boost,arena);world.Step(STEP,10,10);world.ClearForces();limitRocketAltitude(rocket,SCALE,V);ceiling(rocket,mode)}
  function pose(){const pos=rocket.GetPosition();return {x:RocketArenas.wrap(pos.x*SCALE,arena),y:pos.y*SCALE,a:norm(rocket.GetAngle())}}
  return {reset,tick,pose};
 }
 return {W,H,FLOOR,STEP,CONTACT,MAX,colors,make,add,remove,input,driveBots,botControl,step,snapshot,checkpoint,restore,predictor};
}
