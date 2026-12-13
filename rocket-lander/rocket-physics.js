/* Shared flight primitives. Preserve Box2D operation order and constants. */
function rocketPhysics(){
 const W=960,H=472,FLOOR=471,SCALE=4,STEP=1/60,WAIT=99/60,HALF_H=14.4,LAND_SPEED=200,MAX_TILT=1;
 const B=globalThis.Box2D,D=B.Dynamics,V=B.Common.Math.b2Vec2,Poly=B.Collision.Shapes.b2PolygonShape;
 const TAU=2*Math.PI,norm=a=>((a+Math.PI)%TAU+TAU)%TAU-Math.PI;
 function body(world,type,x,y,shape,density,friction){
  const def=new D.b2BodyDef();def.type=type;def.position.Set(x,y);
  const fixture=new D.b2FixtureDef();fixture.shape=shape;fixture.density=density;fixture.friction=friction;fixture.restitution=.1;
  const result=world.CreateBody(def);result.CreateFixture(fixture);return result;
 }
 function box(w,h){const p=new Poly();p.SetAsBox(w/2,h/2);return p}

 // Twice the original hull dimensions, same mass via quarter density.
 const HULL_DENSITY=.75/4,PLATFORM_W=30,PLATFORM_H=5.2;
 function rocketShape(){
  const shape=new Poly();const points=[[-.6,-1.3],[-.5,-1.5],[0,-1.8],[.5,-1.5],[.6,-1.3],[1.2,.7],[.9,1.8],[-.9,1.8],[-1.2,.7]].map(([x,y])=>new V(x*2,y*2));shape.SetAsArray(points,points.length);
  return shape;
 }
 function applyControls(rocket,k,dt=STEP,boost=1,arena=RocketArenas.get("classic")){
  const position=rocket.GetPosition();
   if(position.x*SCALE<arena.left||position.x*SCALE>=arena.right)rocket.SetPosition(new V(RocketArenas.wrap(position.x*SCALE,arena)/SCALE,position.y));
  const pos=rocket.GetPosition(),angle=rocket.GetAngle(),sin=Math.sin(angle),cos=Math.cos(angle),ms=dt*1000;
  if(k.up)rocket.ApplyImpulse(new V(400*dt*boost*sin,-400*dt*boost*cos),new V(pos.x-4.8*sin,pos.y+4.8*cos));
  const a=(angle%TAU+TAU)%TAU,slow=Math.abs(rocket.GetAngularVelocity())<.1,nearFloor=pos.y*SCALE>FLOOR-40;
  if(k.right){const lever=slow&&nearFloor&&a>3.8&&a<4.8?800:6.8;rocket.ApplyImpulse(new V(.025*ms*cos,.02*ms*sin),new V(pos.x+sin*lever,pos.y-cos*lever))}
  if(k.left){const lever=slow&&nearFloor&&a>1.8&&a<1.9?800:6.8;rocket.ApplyImpulse(new V(-.025*ms*cos,-.02*ms*sin),new V(pos.x+sin*lever,pos.y-cos*lever))}
 }
 function wrapRocket(rocket,arena,position=rocket.GetPosition()){
  if(position.x*SCALE<arena.left||position.x*SCALE>=arena.right)rocket.SetPosition(new V(RocketArenas.wrap(position.x*SCALE,arena)/SCALE,position.y));
 }
 function finishFlight(rocket,arena){limitRocketAltitude(rocket,SCALE,V);wrapRocket(rocket,arena)}
 return {W,H,FLOOR,SCALE,STEP,WAIT,HALF_H,LAND_SPEED,MAX_TILT,D,V,norm,body,box,rocketShape,applyControls,wrapRocket,finishFlight,HULL_DENSITY,PLATFORM_W,PLATFORM_H};
}
