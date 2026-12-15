function engine(){
 const {W,H,FLOOR,SCALE,STEP,WAIT,HALF_H,LAND_SPEED,MAX_TILT,D,V,norm,body,box,rocketShape,applyControls,finishFlight,HULL_DENSITY,PLATFORM_W,PLATFORM_H}=rocketPhysics();
 function perfect(p,pad){
  return p.y<pad.y&&Math.abs(p.x-pad.x)<=12&&p.vy>=0&&p.vy<=45&&Math.abs(p.vx)<=20&&Math.abs(p.a)<=Math.PI/18&&Math.abs(p.av)<=.7;
 }
 function goal(s){
  const {x,y}=RocketArenas.goal(s.arena,s.random);
  const p={x,y:y-PLATFORM_H/2*SCALE,w:PLATFORM_W*SCALE};
  s.platform=body(s.world,D.b2Body.b2_staticBody,x/SCALE,y/SCALE,box(PLATFORM_W,PLATFORM_H),1,.2);
  s.target=p;s.contacts=0;s.perfect=false;
 }
 function sync(s){
  const p=s.rocket.GetPosition(),v=s.rocket.GetLinearVelocity();
  s.x=p.x*SCALE;s.y=p.y*SCALE;s.vx=v.x*SCALE;s.vy=v.y*SCALE;s.a=norm(s.rocket.GetAngle());
 }
 function make(random=Math.random,arenaId="classic"){
  const arena=RocketArenas.get(arenaId),world=new D.b2World(new V(0,arena.gravity),true);
  const s={world,random,arena,score:0,t:0,frame:0,contacts:0,lastAngle:0,lastImpact:-Infinity,lastScrape:-Infinity,scrape:0,rest:"floor",state:"playing",reason:"",thrust:false,left:false,right:false,target:null,award:"",awardUntil:0};
  s.floor=body(world,D.b2Body.b2_staticBody,W/(2*SCALE),FLOOR/SCALE+1.6,box(W/SCALE,3.2),1,.4);
  const shape=rocketShape();
  s.rocket=body(world,D.b2Body.b2_dynamicBody,W/(2*SCALE),FLOOR/SCALE-HALF_H/SCALE,shape,HULL_DENSITY,.4);
  for(const o of arena.rocks)body(world,D.b2Body.b2_staticBody,o.x/SCALE,o.y/SCALE,box(o.w/SCALE,o.h/SCALE),1,.35);
  goal(s);sync(s);
  const listener=new D.b2ContactListener();
  listener.BeginContact=contact=>{
   const a=contact.GetFixtureA().GetBody(),b=contact.GetFixtureB().GetBody();
   if(a!==s.rocket&&b!==s.rocket)return;
   const pad=a===s.platform||b===s.platform;
   if(!pad&&a!==s.floor&&b!==s.floor)return;
   const y=pad?s.target.y:FLOOR;
   if(s.y<y&&s.vy>5)s.touchdown={x:s.x,y,speed:s.vy};
   if(pad&&s.contacts===0)s.perfect=perfect(s,s.target);
  };
  listener.PostSolve=(contact,impulse)=>{
   if(s.state!=="playing"||s.t-s.lastImpact<.1)return;
   const a=contact.GetFixtureA().GetBody(),b=contact.GetFixtureB().GetBody();
   if(a!==s.rocket&&b!==s.rocket)return;
   s.lastImpact=s.t;
   const values=impulse.normalImpulses,mean=values.reduce((sum,v)=>sum+v,0)/values.length;
   if(mean>=3&&(mean>90||s.preSpeed>50)){s.state="crashed";s.reason="Impact was too hard.";s.thrust=false;}
  };
  world.SetContactListener(listener);return s;
 }
 function award(s){
  s.score+=1;s.perfectAward=s.perfect;s.award=s.perfect?"PERFECT LANDING +1":"PLATFORM COMPLETED +1";s.awardUntil=s.t+1.3;s.world.DestroyBody(s.platform);goal(s);
 }
 function step(s,k,dt=STEP){
  if(s.state!=="playing")return;
  s.t+=dt;s.frame++;s.touchdown=null;
  const rocket=s.rocket,velocity=rocket.GetLinearVelocity();
  // Freeze the actual approach velocity before Box2D replaces it with the rebound.
  s.vx=velocity.x*SCALE;s.vy=velocity.y*SCALE;s.av=rocket.GetAngularVelocity();
  s.preSpeed=velocity.Length();
  let onGoal=false,onFloor=false;
  for(let c=rocket.GetContactList();c;c=c.next){
   if(!c.contact.IsTouching())continue;
   if(c.other===s.platform)onGoal=true;if(c.other===s.floor)onFloor=true;
  }
  s.rest=onFloor?"floor":onGoal?"platform":null;
  if((onGoal||onFloor)&&s.preSpeed>7){if(++s.scrape>10)s.lastScrape=s.frame}else s.scrape=0;
  if(onGoal&&++s.contacts>=99)award(s);
  // A gentle bounce can separate the fixtures by a fraction of a pixel.
  // Only true contact counts towards the 99 frames, even during this bounce.
  if(!onGoal&&s.contacts>0&&(s.thrust||Math.abs(s.target.y-s.y-HALF_H)>1))s.perfect=false;
  s.thrust=!!k.up;s.left=!!k.left;s.right=!!k.right;
  applyControls(rocket,k,dt,1,s.arena);
  s.world.Step(dt,10,10);s.world.ClearForces();finishFlight(rocket,s.arena);sync(s);
 }
 return {W,H,FLOOR,STEP,WAIT,HALF_H,LAND_SPEED,MAX_TILT,make,step};
}
