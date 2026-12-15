// Draw objectives without putting instructions on top of the pilots.
const ModeDisplay=(()=>{
 const gold="#ffcc70",mint="#7bfbd8";
 function astronaut(g,x,y,k){
  g.save();g.translate(Math.round(x),Math.round(y));g.scale(k,k);
  g.fillStyle="#101328";g.fillRect(-6,-9,12,17);
  g.fillStyle="#fff1ca";g.fillRect(-5,-9,10,8);g.fillRect(-4,0,8,6);
  g.fillRect(-7,0,2,4);g.fillRect(5,0,2,4);g.fillRect(-4,6,3,3);g.fillRect(1,6,3,3);
  g.fillStyle="#255885";g.fillRect(-4,-7,8,4);g.fillStyle=mint;g.fillRect(-3,-7,4,1);
  g.fillStyle="#ff754d";g.fillRect(0,1,3,3);g.restore();
 }
 function pad(g,z,color){
  g.fillStyle=color;g.fillRect(z.x-z.w/2,z.y-3,z.w,3);
  for(const d of [-1,1])g.fillRect(z.x+d*(z.w/2-2)-2,z.y-8,4,8);
 }
 function field(g,state,arena,progress,t){
  const target=state.target,m=target.game;
  if(m?.zones){
   for(const [i,z] of m.zones.entries()){
    let n=0;
    for(const p of state.players)if(RocketModes.pilot(m,p.id)?.zone===i)n=Math.max(n,p.contacts);
    const color=state.players.find(p=>p.id===z.owner)?.color||"#ddd9db";
    RocketRender.platform(g,z,gold,n/60);pad(g,z,color);
    g.fillStyle=color;g.fillRect(z.x-10,z.y+7,20,4);
   }
   return;
  }
  RocketRender.platform(g,target,progress.color,progress.value);
  if(!m)return;
  if(m.mode==="fuel")pad(g,target,mint);
  if(m.mode==="rescue"){
   pad(g,target,mint);
   if(!m.carrier){
    const {x,y}=m.beacon;
    g.save();g.strokeStyle=gold;g.lineWidth=2;g.setLineDash([6,4]);g.lineDashOffset=-t/80;
    g.beginPath();g.arc(x,y,22,0,Math.PI*2);g.stroke();g.restore();
    astronaut(g,x,y+Math.sin(t/320)*2,1.5);
   }
  }
  if(m.mode==="lava"){
   const left=arena.left,w=arena.right-left,y=Math.min(468,Math.round(m.line));
   g.fillStyle="#fb754d";g.fillRect(left,0,w,3);
   for(let x=left;x<arena.right;x+=18)g.fillRect(x,3,6,3);
   g.fillStyle="#a62b37";g.fillRect(left,y,w,472-y);
   g.fillStyle="#f65b29";g.fillRect(left,y,w,Math.min(12,472-y));
   for(let x=left;x<arena.right;x+=12){
    const h=2+Math.round(2*Math.sin(x*.21+t/220));
    g.fillStyle="#ffde76";g.fillRect(x,y-h,12,4);
    if(y<430){g.fillStyle="#f75d2a";g.fillRect(x+2,y+18+((x*37+Math.floor(t/90))%47),6,3)}
   }
  }
 }
 function marker(g,state,q,x,y){
  const m=state.target.game;if(!m)return;
  if(m.marked===q.id){
   g.save();g.lineWidth=3;g.strokeStyle="#753c40";g.beginPath();g.arc(x,y,19,0,Math.PI*2);g.stroke();
   g.strokeStyle=gold;g.beginPath();g.arc(x,y,19,-Math.PI/2,-Math.PI/2+Math.PI*2*(m.next-state.frame)/RocketModes.fuse);g.stroke();g.restore();
  }
  if(m.mode==="lava"){
   const heat=RocketModes.pilot(m,q.id)?.heat;
   if(heat){g.fillStyle="#ff6549";g.fillRect(x-11,y+15,22*heat/60,3)}
  }
  if(m.carrier===q.id)astronaut(g,x+16,y,1);
 }
 function hud(state,p){
  const m=state.target.game;if(!m||!p)return null;
  const v=RocketModes.pilot(m,p.id);if(!v)return null;
  switch(m.mode){
   case "tag":return [p.id===m.marked?"Tagged":"Fuse",Math.ceil((m.next-state.frame)/60)+"s",p.id===m.marked?"Bump a rocket to pass the ring":"Avoid the gold ring"];
   case "lava":return ["Alive",state.players.filter(q=>!q.eliminated).length+"","Keep clear of the ceiling · Double points near the lava"];
   case "territory":return ["Pads",m.zones.filter(z=>z.owner===p.id).length+"/3","Hold a pad for 1 second · Score every 3 seconds"];
   case "fuel":return ["Fuel",Math.ceil(v.fuel/RocketModes.tank*100)+"%",v.fuel?"Land to refill the tank":"Rest on the floor to recharge"];
   case "rescue":return ["Saved",m.saved+"/"+RocketModes.mission,m.carrier===p.id?"Carry the astronaut to the green pad":m.carrier?"Clear the pad for your teammate":"Fly through the gold beacon"];
   case "trick":return ["Bonus","+"+(v.landed?v.bonus:2*RocketModes.spins(v)),"Rotate in flight and land near the center"];
  }
 }
 return {field,marker,hud};
})();
