// Post-flight reporting and perfect landings only.
const RocketLanding=(()=>{
 function impact(vx,vy,av){
  if(Math.abs(av)*12>Math.max(45,Math.abs(vx),Math.abs(vy)))return "Spinning at impact · "+Math.round(Math.abs(av)*180/Math.PI)+"°/s";
  const side=Math.abs(vx)>Math.abs(vy);
  return (side?"Sideways impact":vy<0?"Upward impact":"Hard descent")+" · "+Math.round(Math.abs(side?vx:vy))+" px/s";
 }
 function perfect(p,pad){
  return p.y<pad.y&&Math.abs(p.x-pad.x)<=12&&p.vy>=0&&p.vy<=45&&Math.abs(p.vx)<=20&&Math.abs(p.a)<=Math.PI/18&&Math.abs(p.av)<=.7;
 }
 return {impact,perfect};
})();
