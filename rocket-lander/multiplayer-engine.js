function multiplayerEngine(){
 const W=960,H=472,FLOOR=471,SCALE=4,STEP=1/60,WAIT=99/60,HALF_H=7.2,LAND_SPEED=200,MAX_TILT=1;
 const B=globalThis.Box2D,D=B.Dynamics,V=B.Common.Math.b2Vec2,Poly=B.Collision.Shapes.b2PolygonShape;
 const TAU=2*Math.PI,norm=a=>((a+Math.PI)%TAU+TAU)%TAU-Math.PI;
 function body(world,type,x,y,shape,density,friction){
  const def=new D.b2BodyDef();def.type=type;def.position.Set(x,y);
  const fixture=new D.b2FixtureDef();fixture.shape=shape;fixture.density=density;fixture.friction=friction;fixture.restitution=.1;
  const result=world.CreateBody(def);result.CreateFixture(fixture);return result;
 }
 function box(w,h){const p=new Poly();p.SetAsBox(w/2,h/2);return p}

 const MAX=8,CONTACT=99,RESPAWN=120,colors=["#72aae8","#f4be36","#f781a4","#79e5b5","#c4a4ff","#ff9b65","#62d9e7","#e7edf4"];
 function goal(s){
  const {x,y}=RocketArenas.goal(s.arena,s.random,s.mode==="chaos");
  s.target={x,y:y-1.3*SCALE,w:15*SCALE,id:++s.goalId};s.goalOrigin=x;s.goalFrame=s.frame;
  s.platform=body(s.world,D.b2Body.b2_staticBody,x/SCALE,y/SCALE,box(15,2.6),1,.2);
  for(const p of s.players.values())p.contacts=0;
 }
 function make(random=Math.random,mode="classic",arenaId="classic"){
  const arena=RocketArenas.get(arenaId),world=new D.b2World(new V(0,arena.gravity),true),s={world,random,mode,arena,arenaId:RocketArenas.valid(arenaId),gravity:arena.gravity,boost:1,frame:0,goalId:0,players:new Map(),byBody:new Map(),event:null};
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
 function rocketShape(){
  const shape=new Poly();const points=[[-.6,-1.3],[-.5,-1.5],[0,-1.8],[.5,-1.5],[.6,-1.3],[1.2,.7],[.9,1.8],[-.9,1.8],[-1.2,.7]].map(([x,y])=>new V(x,y));shape.SetAsArray(points,points.length);
  return shape;
 }
 function spawn(s,p){
  let x=W/2,best=-1;
  for(let i=0;i<17;i++){
   const margin=s.arena.left===0?40:24,candidate=s.arena.left+margin+i*(s.arena.right-s.arena.left-2*margin)/16;let clearance=W;
   for(const q of s.players.values())if(q!==p&&q.body){const pos=q.body.GetPosition();clearance=Math.min(clearance,Math.hypot(candidate-pos.x*SCALE,FLOOR-7.2-pos.y*SCALE))}
   if(clearance>best){best=clearance;x=candidate}
  }
  const shape=rocketShape();

  p.body=body(s.world,D.b2Body.b2_dynamicBody,x/SCALE,FLOOR/SCALE-1.8,shape,.75,.4);
  s.byBody.set(p.body,p);Object.assign(p,{dead:false,spawnFrame:s.frame,protectedUntil:s.frame+60,contacts:0,lastImpact:-Infinity,lastAngle:0,lastScrape:-Infinity,scrape:0,input:{},lastInput:s.frame,preSpeed:0,preVx:0,preVy:0,reason:"",x,y:FLOOR-7.2,a:0,vx:0,vy:0,thrust:false});
 }
 function add(s,id,name,preferred,skin="classic",team=0){
  if(s.players.has(id)||s.players.size>=MAX)return false;
  const used=new Set([...s.players.values()].map(p=>p.color)),p={id,name,color:colors.includes(preferred)&&!used.has(preferred)?preferred:colors.find(c=>!used.has(c)),skin:skin==="delta"?"delta":"classic",team:team===1?1:0,ready:false,score:0,crashes:0,longest:0,eliminated:false,eliminatedAt:0};
  s.players.set(id,p);spawn(s,p);return true;
 }
 function remove(s,id){const p=s.players.get(id);if(!p)return;if(p.body){s.byBody.delete(p.body);s.world.DestroyBody(p.body)}s.players.delete(id)}
 function input(s,id,k){const p=s.players.get(id);if(!p||!k||typeof k!=="object")return;p.input={left:k.left===true,right:k.right===true,up:k.up===true};p.lastInput=s.frame}
 function applyControls(rocket,k,dt=STEP,boost=1,arena=RocketArenas.get("classic")){
  const position=rocket.GetPosition();
   if(position.x*SCALE<arena.left||position.x*SCALE>=arena.right)rocket.SetPosition(new V(RocketArenas.wrap(position.x*SCALE,arena)/SCALE,position.y));
  const pos=rocket.GetPosition(),angle=rocket.GetAngle(),sin=Math.sin(angle),cos=Math.cos(angle),ms=dt*1000;
  if(k.up)rocket.ApplyImpulse(new V(400*dt*boost*sin,-400*dt*boost*cos),new V(pos.x-2.4*sin,pos.y+2.4*cos));
  const a=(angle%TAU+TAU)%TAU,slow=Math.abs(rocket.GetAngularVelocity())<.1,nearFloor=pos.y*SCALE>FLOOR-20;
  if(k.right){const lever=slow&&nearFloor&&a>3.8&&a<4.8?200:1.7;rocket.ApplyImpulse(new V(.025*ms*cos,.02*ms*sin),new V(pos.x+sin*lever,pos.y-cos*lever))}
  if(k.left){const lever=slow&&nearFloor&&a>1.8&&a<1.9?200:1.7;rocket.ApplyImpulse(new V(-.025*ms*cos,-.02*ms*sin),new V(pos.x+sin*lever,pos.y-cos*lever))}
 }
 function step(s){
  s.frame++;
  if(s.mode==="chaos"){
   s.gravity=s.arena.gravity*(1+.3*Math.sin(s.frame/240));s.boost=1.22;
   s.world.SetGravity(new V(0,s.gravity));
   s.target.x=Math.max(s.arena.left+30,Math.min(s.arena.right-30,s.goalOrigin+75*Math.sin((s.frame-s.goalFrame)/100)));
   s.platform.SetPosition(new V(s.target.x/SCALE,s.target.y/SCALE+1.3));
  }
  for(const p of s.players.values()){
   if(p.dead){if(!p.eliminated&&s.frame>=p.respawnAt)spawn(s,p);else continue}
   const rocket=p.body,position=rocket.GetPosition(),v=rocket.GetLinearVelocity(),k=s.frame-p.lastInput<=30?p.input:{},dt=STEP;
   p.preSpeed=v.Length();p.preVx=v.x;p.preVy=v.y;
   p.thrust=!!k.up;applyControls(rocket,k,dt,s.boost,s.arena);


  }
  s.world.Step(STEP,10,10);s.world.ClearForces();
  let winner=null;
  for(const p of s.players.values()){
   if(p.dead){if(p.body){s.byBody.delete(p.body);s.world.DestroyBody(p.body);p.body=null}continue}
   const rocket=p.body;limitRocketAltitude(rocket,SCALE,V);const raw=rocket.GetPosition();if(raw.x*SCALE<s.arena.left||raw.x*SCALE>=s.arena.right)rocket.SetPosition(new V(RocketArenas.wrap(raw.x*SCALE,s.arena)/SCALE,raw.y));const pos=rocket.GetPosition(),v=rocket.GetLinearVelocity();
   p.x=pos.x*SCALE;p.y=pos.y*SCALE;p.a=norm(rocket.GetAngle());p.vx=v.x*SCALE;p.vy=v.y*SCALE;
   let onGoal=false,onFloor=false;
   for(let c=rocket.GetContactList();c;c=c.next){if(!c.contact.IsTouching())continue;if(c.other===s.platform)onGoal=true;if(c.other===s.floor)onFloor=true}
   if((onGoal||onFloor)&&p.preSpeed>7){if(++p.scrape>10)p.lastScrape=s.frame}else p.scrape=0;
   if(onGoal&&++p.contacts>=CONTACT&&!winner)winner=p;
  }
  if(winner){winner.score+=1;s.event={text:winner.name+" · Platform completed +1",frame:s.frame};s.world.DestroyBody(s.platform);goal(s)}
 }
 function snapshot(s){return {t:"state",frame:s.frame,target:{...s.target},event:s.event?{...s.event}:null,gravity:s.gravity,boost:s.boost,players:[...s.players.values()].map(p=>({id:p.id,name:p.name,color:p.color,skin:p.skin,team:p.team,ready:p.ready,longest:Math.max(p.longest,p.dead?0:s.frame-p.spawnFrame),eliminated:p.eliminated,eliminatedAt:p.eliminatedAt,protected:s.frame<p.protectedUntil,x:p.x,y:p.y,a:p.a,vx:p.vx,vy:p.vy,av:p.body?p.body.GetAngularVelocity():0,score:p.score,crashes:p.crashes,contacts:p.contacts,dead:!!p.dead,respawn:p.dead?Math.max(0,(p.respawnAt-s.frame)/60):0,up:!!p.thrust,reason:p.reason}))}}
 // Local presentation only: collisions and awards remain host-authoritative.
 function predictor(arenaId="classic"){
  const arena=RocketArenas.get(arenaId),world=new D.b2World(new V(0,arena.gravity),true);
  body(world,D.b2Body.b2_staticBody,W/(2*SCALE),FLOOR/SCALE+1.6,box(W/SCALE,3.2),1,.4);
  for(const o of arena.rocks)body(world,D.b2Body.b2_staticBody,o.x/SCALE,o.y/SCALE,box(o.w/SCALE,o.h/SCALE),1,.35);
  const rocket=body(world,D.b2Body.b2_dynamicBody,W/(2*SCALE),FLOOR/SCALE-1.8,rocketShape(),.75,.4);
  let platform=null,goalId=null,boost=1;
  function reset(q,target,gravity=40,power=1){
   if(goalId!==target.id){if(platform)world.DestroyBody(platform);platform=body(world,D.b2Body.b2_staticBody,target.x/SCALE,target.y/SCALE+1.3,box(15,2.6),1,.2);goalId=target.id}
   platform.SetPosition(new V(target.x/SCALE,target.y/SCALE+1.3));world.SetGravity(new V(0,gravity));boost=power;
   rocket.SetPositionAndAngle(new V(q.x/SCALE,q.y/SCALE),q.a);
   rocket.SetLinearVelocity(new V(q.vx/SCALE,q.vy/SCALE));limitRocketAltitude(rocket,SCALE,V);rocket.SetAngularVelocity(q.av||0);rocket.SetAwake(true);world.ClearForces();
  }
  function tick(k){applyControls(rocket,k,STEP,boost,arena);world.Step(STEP,10,10);world.ClearForces();limitRocketAltitude(rocket,SCALE,V)}
  function pose(){const pos=rocket.GetPosition();return {x:RocketArenas.wrap(pos.x*SCALE,arena),y:pos.y*SCALE,a:norm(rocket.GetAngle())}}
  return {reset,tick,pose};
 }
 return {W,H,FLOOR,STEP,CONTACT,MAX,colors,make,add,remove,input,step,snapshot,predictor};
}
