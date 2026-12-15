function rocketEffects(){
 let particles=[],labels=[],waves=[],shake=0,trailTime=new Map();
 const reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
 function clear(){particles=[];labels=[];waves=[];shake=0;trailTime.clear()}
 function burst(p,own=false){
  if(reduced)return;
  waves.push({x:p.x,y:p.y,life:.4,color:p.color});
  for(let i=0;i<28;i++){let a=Math.random()*6.283,v=20+Math.random()*90;particles.push({x:p.x,y:p.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:.3+Math.random()*.4,max:.7,r:1+Math.random()*1.5,color:i%3===0?p.color:i%2?"#ff9b65":"#f4be36"})}if(own)shake=.22;
 }
 function touchdown(x,y,speed){
  if(reduced)return;
  const hard=speed>70;
  for(let i=0;i<(hard?14:8);i++){
   const side=i%2?1:-1,r=i%7;
   particles.push({x:x+side*4,y:y-1,vx:side*(12+r*6),vy:-4-(r*13%19),life:.3+r*.025,max:.45,r:1+r%2*.5,color:hard&&i%3?"#ffae61":"#ffecd1"});
  }
 }
 function point(p,amount=1,perfect=false){labels.push({x:p.x,y:Math.max(16,p.y-15),color:p.color,life:.9,text:(perfect?"PERFECT +":"+")+Math.max(1,Math.floor(amount))});if(!reduced)waves.push({x:p.x,y:p.y,life:.4,color:"#ffcb79"})}
 function trail(id,x,y,a,color,vx,vy,now,style="default"){
  if(reduced||now-(trailTime.get(id)||0)<35)return;trailTime.set(id,now);
  particles.push({x:x-Math.sin(a)*10.5,y:y+Math.cos(a)*10.5,vx:vx*.3-Math.sin(a)*42,vy:vy*.3+Math.cos(a)*42,life:.28,max:.28,r:1.3,color:RocketCosmetics.particle(style,color,now)})
 }
 function update(dt){for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt}compactRocketItems(particles,300);for(const p of labels){if(!reduced)p.y-=22*dt;p.life-=dt}compactRocketItems(labels);for(const w of waves)w.life-=dt;compactRocketItems(waves,24);shake=Math.max(0,shake-dt)}
 function draw(g){g.save();for(const w of waves){g.globalAlpha=w.life/.4*.6;g.strokeStyle=w.color;g.lineWidth=1.2;g.beginPath();g.arc(w.x,w.y,6+(1-w.life/.4)*36,0,Math.PI*2);g.stroke()}for(const p of particles){g.globalAlpha=Math.min(1,p.life/p.max);g.fillStyle=p.color;g.fillRect(Math.round(p.x-p.r),Math.round(p.y-p.r),Math.max(1,Math.round(p.r*2)),Math.max(1,Math.round(p.r*2)))}for(const p of labels){g.globalAlpha=Math.min(1,p.life*3);g.fillStyle=p.color;g.font="bold 16px monospace";g.textAlign="center";g.strokeStyle="#101322";g.lineWidth=3;g.strokeText(p.text,p.x,p.y);g.fillText(p.text,p.x,p.y)}g.restore()}
 function offset(){return shake>0?(Math.random()-.5)*shake*12:0}
 return {clear,burst,touchdown,point,trail,update,draw,offset};
}
