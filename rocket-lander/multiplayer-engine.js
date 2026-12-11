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
  const x=(175+s.random()*(W/SCALE*10-350))*SCALE/10,y=(50+s.random()*(H/SCALE*10-300))*SCALE/10;
  s.target={x,y:y-1.3*SCALE,w:15*SCALE,id:++s.goalId};
  s.platform=body(s.world,D.b2Body.b2_staticBody,x/SCALE,y/SCALE,box(15,2.6),1,.2);
  for(const p of s.players.values())p.contacts=0;
 }
 function make(random=Math.random){
  const world=new D.b2World(new V(0,40),true),s={world,random,frame:0,goalId:0,players:new Map(),byBody:new Map(),event:null};
  s.floor=body(world,D.b2Body.b2_staticBody,W/(2*SCALE),FLOOR/SCALE+1.6,box(W/SCALE,3.2),1,.4);
  goal(s);
  const listener=new D.b2ContactListener();
  listener.PostSolve=(contact,impulse)=>{
   const p=s.byBody.get(contact.GetFixtureA().GetBody()),q=s.byBody.get(contact.GetFixtureB().GetBody());
   if(!p&&!q)return;
   const values=impulse.normalImpulses,mean=values.reduce((a,b)=>a+b,0)/values.length,relative=p&&q?Math.hypot(p.preVx-q.preVx,p.preVy-q.preVy):0;
   for(const player of [p,q]){
    if(!player||player.dead||mean<3||s.frame-player.lastImpact<6)continue;
    player.lastImpact=s.frame;
    if(mean>90||player.preSpeed>50||relative>50){
     player.dead=true;player.respawnAt=s.frame+RESPAWN;player.crashes++;player.reason=p&&q?"Rocket collision":"Hard impact";player.contacts=0;player.input={};player.thrust=false;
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
   const candidate=40+i*(W-80)/16;let clearance=W;
   for(const q of s.players.values())if(q!==p&&q.body){const pos=q.body.GetPosition();clearance=Math.min(clearance,Math.hypot(candidate-pos.x*SCALE,FLOOR-7.2-pos.y*SCALE))}
   if(clearance>best){best=clearance;x=candidate}
  }
  const shape=rocketShape();

  p.body=body(s.world,D.b2Body.b2_dynamicBody,x/SCALE,FLOOR/SCALE-1.8,shape,.75,.4);
  s.byBody.set(p.body,p);Object.assign(p,{dead:false,contacts:0,lastImpact:-Infinity,lastAngle:0,lastScrape:-Infinity,scrape:0,input:{},lastInput:s.frame,preSpeed:0,preVx:0,preVy:0,reason:"",x,y:FLOOR-7.2,a:0,vx:0,vy:0,thrust:false});
 }
 function add(s,id,name){
  if(s.players.has(id)||s.players.size>=MAX)return false;
  const used=new Set([...s.players.values()].map(p=>p.color)),p={id,name,color:colors.find(c=>!used.has(c)),score:0,crashes:0};
  s.players.set(id,p);spawn(s,p);return true;
 }
 function remove(s,id){const p=s.players.get(id);if(!p)return;if(p.body){s.byBody.delete(p.body);s.world.DestroyBody(p.body)}s.players.delete(id)}
 function input(s,id,k){const p=s.players.get(id);if(!p||!k||typeof k!=="object")return;p.input={left:k.left===true,right:k.right===true,up:k.up===true};p.lastInput=s.frame}
 function points(p,s){
  const angle=p.body.GetAngle(),a=(angle%TAU+TAU)%TAU,upright=a<1||a>5,top=p.body.GetPosition().y<=s.platform.GetPosition().y,flip=Math.abs(angle-p.lastAngle)>1.5*Math.PI,slide=s.frame-p.lastScrape<60;
  if(flip&&upright)return [5000,"Flip"];if(!top&&slide)return [4000,"Under-slide"];if(top&&slide&&upright)return [3000,"Upright slide"];if(top&&slide)return [750,"Sideways slide"];if(top&&upright)return [1000,"Upright landing"];if(top)return [250,"Sideways landing"];return [500,"Underside landing"];
 }
 function applyControls(rocket,k,dt=STEP){
  const position=rocket.GetPosition();
   if(position.x<0||position.x>W/SCALE)rocket.SetPosition(new V((position.x%(W/SCALE)+W/SCALE)%(W/SCALE),position.y));
  const pos=rocket.GetPosition(),angle=rocket.GetAngle(),sin=Math.sin(angle),cos=Math.cos(angle),ms=dt*1000;
  if(k.up)rocket.ApplyImpulse(new V(400*dt*sin,-400*dt*cos),new V(pos.x-2.4*sin,pos.y+2.4*cos));
  const a=(angle%TAU+TAU)%TAU,slow=Math.abs(rocket.GetAngularVelocity())<.1,nearFloor=pos.y*SCALE>FLOOR-20;
  if(k.right){const lever=slow&&nearFloor&&a>3.8&&a<4.8?200:1.7;rocket.ApplyImpulse(new V(.025*ms*cos,.02*ms*sin),new V(pos.x+sin*lever,pos.y-cos*lever))}
  if(k.left){const lever=slow&&nearFloor&&a>1.8&&a<1.9?200:1.7;rocket.ApplyImpulse(new V(-.025*ms*cos,-.02*ms*sin),new V(pos.x+sin*lever,pos.y-cos*lever))}
 }
 function step(s){
  s.frame++;
  for(const p of s.players.values()){
   if(p.dead){if(s.frame>=p.respawnAt)spawn(s,p);else continue}
   const rocket=p.body,position=rocket.GetPosition(),v=rocket.GetLinearVelocity(),k=s.frame-p.lastInput<=30?p.input:{},dt=STEP;
   p.preSpeed=v.Length();p.preVx=v.x;p.preVy=v.y;
   p.thrust=!!k.up;applyControls(rocket,k,dt);


  }
  s.world.Step(STEP,10,10);s.world.ClearForces();
  let winner=null;
  for(const p of s.players.values()){
   if(p.dead){if(p.body){s.byBody.delete(p.body);s.world.DestroyBody(p.body);p.body=null}continue}
   const rocket=p.body,pos=rocket.GetPosition(),v=rocket.GetLinearVelocity();
   p.x=pos.x*SCALE;p.y=pos.y*SCALE;p.a=norm(rocket.GetAngle());p.vx=v.x*SCALE;p.vy=v.y*SCALE;
   let onGoal=false,onFloor=false;
   for(let c=rocket.GetContactList();c;c=c.next){if(!c.contact.IsTouching())continue;if(c.other===s.platform)onGoal=true;if(c.other===s.floor)onFloor=true}
   if((onGoal||onFloor)&&p.preSpeed>7){if(++p.scrape>10)p.lastScrape=s.frame}else p.scrape=0;
   if(onGoal&&++p.contacts>=CONTACT&&!winner)winner=p;
  }
  if(winner){const [n,label]=points(winner,s);winner.score+=n;winner.lastAngle=winner.body.GetAngle();s.event={text:winner.name+" · "+label+" +"+n.toLocaleString(),frame:s.frame};s.world.DestroyBody(s.platform);goal(s)}
 }
 function snapshot(s){return {t:"state",frame:s.frame,target:s.target,event:s.event,players:[...s.players.values()].map(p=>({id:p.id,name:p.name,color:p.color,x:p.x,y:p.y,a:p.a,vx:p.vx,vy:p.vy,av:p.body?p.body.GetAngularVelocity():0,score:p.score,crashes:p.crashes,contacts:p.contacts,dead:!!p.dead,respawn:p.dead?Math.max(0,(p.respawnAt-s.frame)/60):0,up:!!p.thrust,reason:p.reason}))}}
 // Local presentation only: collisions and awards remain host-authoritative.
 function predictor(){
  const world=new D.b2World(new V(0,40),true);
  body(world,D.b2Body.b2_staticBody,W/(2*SCALE),FLOOR/SCALE+1.6,box(W/SCALE,3.2),1,.4);
  const rocket=body(world,D.b2Body.b2_dynamicBody,W/(2*SCALE),FLOOR/SCALE-1.8,rocketShape(),.75,.4);
  let platform=null,goalId=null;
  function reset(q,target){
   if(goalId!==target.id){if(platform)world.DestroyBody(platform);platform=body(world,D.b2Body.b2_staticBody,target.x/SCALE,target.y/SCALE+1.3,box(15,2.6),1,.2);goalId=target.id}
   rocket.SetPositionAndAngle(new V(q.x/SCALE,q.y/SCALE),q.a);
   rocket.SetLinearVelocity(new V(q.vx/SCALE,q.vy/SCALE));rocket.SetAngularVelocity(q.av||0);rocket.SetAwake(true);world.ClearForces();
  }
  function tick(k){applyControls(rocket,k);world.Step(STEP,10,10);world.ClearForces()}
  function pose(){const pos=rocket.GetPosition();return {x:(pos.x*SCALE%W+W)%W,y:pos.y*SCALE,a:norm(rocket.GetAngle())}}
  return {reset,tick,pose};
 }
 return {W,H,FLOOR,STEP,CONTACT,MAX,make,add,remove,input,step,snapshot,predictor};
}
