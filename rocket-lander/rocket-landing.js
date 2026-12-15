// Advisory flight cues. Box2D still decides the outcome of each contact.
const RocketLanding=(()=>{
 const limit={vertical:105,drift:60,tilt:20*Math.PI/180,spin:1.6};
 function assess({vx,vy,a,av}){
  const speed=Math.hypot(vx,vy);
  if(vy>limit.vertical)return ["BRAKE","#ff9276"];
  if(vy< -limit.vertical)return ["RISING","#ffcb79"];
  if(Math.abs(vx)>limit.drift||speed>115)return ["DRIFT","#ff9276"];
  if(Math.abs(av)>limit.spin)return ["SPIN","#ffcb79"];
  if(Math.abs(a)>limit.tilt)return ["LEVEL","#ffcb79"];
  return ["STEADY","#83efd1"];
 }
 function impact(vx,vy,av){
  if(Math.abs(av)*12>Math.max(45,Math.abs(vx),Math.abs(vy)))return "Spinning at impact · "+Math.round(Math.abs(av)*180/Math.PI)+"°/s";
  const side=Math.abs(vx)>Math.abs(vy);
  return (side?"Sideways impact":vy<0?"Upward impact":"Hard descent")+" · "+Math.round(Math.abs(side?vx:vy))+" px/s";
 }
 function perfect(p,pad){
  return p.y<pad.y&&Math.abs(p.x-pad.x)<=12&&p.vy>=0&&p.vy<=45&&Math.abs(p.vx)<=20&&Math.abs(p.a)<=Math.PI/18&&Math.abs(p.av)<=.7;
 }
 // Show guidance only near a surface. Keep the rocket and its landing spot unobstructed.
 function guide(g,p,pad,arena,pose,multi=false){
  if(pose.y<0||p.vy< -10||Math.hypot(p.vx,p.vy)<3)return;
  const near=(x,y,w)=>pose.y<y&&y-pose.y<Math.max(86,p.vy*.65)&&Math.abs(pose.x-x)<w/2+26;
  if(!near(480,471,960)&&!near(pad.x,pad.y,pad.w)&&!arena.rocks.some(o=>near(o.x,o.y-o.h/2,o.w)))return;
  const [label,color]=assess(p);
  const text=multi?label+" "+Math.round(Math.max(0,p.vy))+"↓ "+Math.round(Math.abs(p.vx))+(p.vx<0?"←":"→"):label;
  const scale=Math.min(2.25,Math.max(1,960*Math.min(1.5,window.devicePixelRatio||1)/g.canvas.width));
  g.save();g.font="bold 11px monospace";g.textAlign="center";
  const w=Math.ceil(g.measureText(text).width)+12;
  const x=Math.max(w*scale/2+2,Math.min(958-w*scale/2,pose.x));
  const top=pose.y-(multi?32:17);
  if(top<18*scale){g.restore();return}
  g.translate(Math.round(x),Math.round(top));g.scale(scale,scale);
  g.fillStyle="#0d1123ed";g.fillRect(-w/2,-16,w,16);
  g.fillStyle=color;g.fillRect(-w/2,-1,w,1);g.fillText(text,0,-4);g.restore();
 }
 return {limit,assess,impact,perfect,guide};
})();
