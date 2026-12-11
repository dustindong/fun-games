// Altitude is measured from the visible top edge to the rocket's center.
const ROCKET_MAX_ALTITUDE=500;
function limitRocketAltitude(rocket,scale,Vec){
 const p=rocket.GetPosition(),ceiling=-ROCKET_MAX_ALTITUDE/scale;
 if(p.y>ceiling)return;
 if(p.y<ceiling)rocket.SetPosition(new Vec(p.x,ceiling));
 const v=rocket.GetLinearVelocity();
 if(v.y<0)rocket.SetLinearVelocity(new Vec(v.x,0));
}
function rocketAltitudePercent(y){
 return Math.max(0,Math.min(100,y<=-ROCKET_MAX_ALTITUDE?100:Math.floor(-y/ROCKET_MAX_ALTITUDE*100)));
}
// Draw an edge marker instead of a clamped rocket.
function rocketAltitude(g,W,rockets){
 const markers=rockets.filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.y<0).map(p=>{
  const height=rocketAltitudePercent(p.y),x=((p.x%W)+W)%W;
  const direction=Number.isFinite(p.vy)?p.vy>2?" ↓":height<100&&p.vy < -2?" ↑":"":"";
  const name=p.name?String(p.name).slice(0,20)+" · ":"";
  return {...p,x,text:name+height+"%"+direction+(height===100&&direction!==" ↓"?" MAX":"")};
 }).sort((a,b)=>Number(!!b.own)-Number(!!a.own));
 g.save();g.font="600 11px monospace";g.textBaseline="middle";g.lineWidth=1;
 const lanes=[];
 for(const p of markers){
  const width=Math.min(W-8,g.measureText(p.text).width+16),center=Math.max(width/2+4,Math.min(W-width/2-4,p.x)),left=center-width/2;
  let lane=0;while(lanes[lane]?.some(r=>left<r.right+5&&left+width>r.left-5))lane++;
  (lanes[lane]??=[]).push({left,right:left+width});
  const y=13+lane*24,color=p.color||"#79e5b5";
  g.strokeStyle=color;g.fillStyle=color;g.globalAlpha=p.own?1:.85;
  g.beginPath();g.moveTo(p.x,2);g.lineTo(p.x-4,9);g.lineTo(p.x+4,9);g.closePath();g.fill();
  g.beginPath();g.moveTo(p.x,10);g.lineTo(p.x,y+9);g.lineTo(center,y+9);g.stroke();
  g.globalAlpha=1;g.fillStyle="#0f1d2b";g.fillRect(left,y,width,18);
  g.strokeStyle=color;g.strokeRect(left+.5,y+.5,width-1,17);
  g.fillStyle=color;g.textAlign="center";g.fillText(p.text,center,y+9,width-10);
 }
 g.restore();
}
