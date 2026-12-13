/* Render in device pixels; game physics stay in fixed world coordinates. */
(function(){
 function dimensions(width,height,dpr){
  if(!(width>0&&height>0))return null;
  const ratio=Math.min(Math.max(1,dpr||1),Math.sqrt(8000000/(width*height)));
  return {width:Math.max(1,Math.round(width*ratio)),height:Math.max(1,Math.round(height*ratio))};
 }
 function create(canvas,W,H,FLOOR){
  const ctx=canvas.getContext("2d"),background=document.createElement("canvas"),bg=background.getContext("2d");
  let dirty=true,lastDpr=0,lastArena="",stars=[];
  const reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const invalidate=()=>{dirty=true};
  if(typeof ResizeObserver!=="undefined")new ResizeObserver(invalidate).observe(canvas);
  window.addEventListener("resize",invalidate);document.addEventListener("fullscreenchange",invalidate);
  function paint(arena){
   const gradient=bg.createLinearGradient(0,0,0,H);gradient.addColorStop(0,arena.sky);gradient.addColorStop(1,arena.horizon);bg.fillStyle=gradient;bg.fillRect(0,0,W,H);
   let seed=13829;const rand=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
   const haze=bg.createRadialGradient(W*.72,H*.32,0,W*.72,H*.32,W*.52);haze.addColorStop(0,arena.planet+"30");haze.addColorStop(1,arena.sky+"00");bg.fillStyle=haze;bg.fillRect(0,0,W,H);
   stars=[];for(let i=0;i<145;i++){const x=rand()*W,y=rand()*FLOOR,r=.35+rand()*.85;bg.globalAlpha=.2+rand()*.55;bg.fillStyle="#d9edff";bg.fillRect(x,y,r,r);if(i<18)stars.push({x,y,r})}bg.globalAlpha=1;
   const px=W*.79,py=H*.88,pr=H*.56;
   const planet=bg.createRadialGradient(px-pr*.3,py-pr*.7,2,px,py,pr);planet.addColorStop(0,arena.planet+"92");planet.addColorStop(1,arena.sky+"18");bg.fillStyle=planet;bg.beginPath();bg.arc(px,py,pr,0,Math.PI*2);bg.fill();
   bg.save();bg.beginPath();bg.arc(px,py,pr,0,Math.PI*2);bg.clip();for(let i=0;i<18;i++){bg.globalAlpha=.12;bg.fillStyle=arena.sky;bg.beginPath();bg.ellipse(px+(rand()-.5)*pr*2,py+(rand()-.5)*pr*2,6+rand()*25,3+rand()*12,-.3,0,Math.PI*2);bg.fill()}bg.restore();
   bg.strokeStyle=arena.accent+"12";bg.lineWidth=.7;bg.beginPath();for(let x=0;x<=W;x+=48){bg.moveTo(x,0);bg.lineTo(x,FLOOR)}for(let y=0;y<FLOOR;y+=48){bg.moveTo(0,y);bg.lineTo(W,y)}bg.stroke();
   for(const o of arena.rocks){const x=o.x-o.w/2,y=o.y-o.h/2;const rock=bg.createLinearGradient(x,y,x+o.w,y+o.h);rock.addColorStop(0,"#a57b67");rock.addColorStop(1,"#3b2937");bg.fillStyle=rock;bg.fillRect(x,y,o.w,o.h);bg.strokeStyle="#efb18d";bg.strokeRect(x+.5,y+.5,o.w-1,o.h-1);bg.fillStyle="#35263180";bg.beginPath();bg.moveTo(x,y+o.h);bg.lineTo(x+o.w*.38,y+o.h*.35);bg.lineTo(x+o.w,y+o.h*.65);bg.lineTo(x+o.w,y+o.h);bg.fill();bg.strokeStyle="#eac0a34a";bg.beginPath();bg.moveTo(x+o.w*.38,y+o.h*.35);bg.lineTo(x+o.w*.65,y);bg.stroke()}
   if(arena.left>0){bg.fillStyle="#050914d9";bg.fillRect(0,0,arena.left,FLOOR);bg.fillRect(arena.right,0,W-arena.right,FLOOR);bg.strokeStyle=arena.accent+"88";bg.setLineDash([5,7]);bg.beginPath();for(const x of [arena.left,arena.right]){bg.moveTo(x,0);bg.lineTo(x,FLOOR)}bg.stroke();bg.setLineDash([]);bg.font="600 10px monospace";bg.fillStyle=arena.accent;bg.textAlign="center";bg.fillText("WRAP ZONE",arena.left/2,FLOOR-16);bg.fillText("WRAP ZONE",(W+arena.right)/2,FLOOR-16)}
   bg.fillStyle="#101c2b";bg.fillRect(0,FLOOR,W,H-FLOOR);bg.fillStyle=arena.accent;bg.fillRect(arena.left,FLOOR-1,arena.right-arena.left,2);
   bg.font="600 10px monospace";bg.textAlign="left";bg.fillStyle="#c5d3e7aa";bg.fillText(arena.name.toUpperCase()+"  /  G "+arena.gravity,12,15);
  }
  function prepare(id="classic"){
   const dpr=window.devicePixelRatio||1,arena=RocketArenas.get(id);
   if(dirty||lastDpr!==dpr){const rect=canvas.getBoundingClientRect(),size=dimensions(rect.width,rect.height,dpr);if(!size)return false;dirty=false;lastDpr=dpr;if(canvas.width!==size.width||canvas.height!==size.height){canvas.width=size.width;canvas.height=size.height}}
   const sx=canvas.width/W,sy=canvas.height/H;
   if(background.width!==canvas.width||background.height!==canvas.height||lastArena!==id){background.width=canvas.width;background.height=canvas.height;bg.setTransform(sx,0,0,sy,0,0);paint(arena);lastArena=id}
   ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.drawImage(background,0,0);ctx.setTransform(sx,0,0,sy,0,0);
   if(!reduced){const t=performance.now()/1000;ctx.save();ctx.fillStyle="#e1efff";for(const p of stars){ctx.globalAlpha=.18+.12*Math.sin(t+p.x);const x=(p.x+t*.8)%W;if(x>=arena.left&&x<=arena.right)ctx.fillRect(x,p.y,p.r,p.r)}ctx.restore()}
   return true;
  }
  return {prepare,ctx};
 }
 // Docking pad artwork: only the 60 x 10.4 world-pixel deck is solid.
 // Beacons, guidance marks and the status display are purely decorative.
 const reducePadMotion=window.matchMedia?.("(prefers-reduced-motion: reduce)");
 function platform(ctx,p,color,progress=0,label="LAND HERE"){
  if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||!(p.w>0))return;
  const x=p.x-p.w/2,y=p.y,w=p.w,h=10.4;
  const capture=Math.min(1,Math.max(0,Number.isFinite(progress)?progress:0));
  const t=reducePadMotion?.matches?0:performance.now()/1000;
  const pulse=reducePadMotion?.matches?1:.75+.25*Math.sin(t*3.5);
  ctx.save();
  // Soft light spill, kept behind the collision surface.
  ctx.fillStyle=color+"0d";ctx.fillRect(x-5,y-4,w+10,h+8);
  ctx.fillStyle=color+"19";ctx.fillRect(x-2,y-2,w+4,h+4);
  // Holographic approach markers sit outside the hull's docking path.
  ctx.strokeStyle=color;ctx.globalAlpha=.35+.25*pulse;ctx.lineWidth=1;
  ctx.beginPath();
  ctx.moveTo(x,y-11);ctx.lineTo(x,y-6);ctx.lineTo(x+6,y-6);
  ctx.moveTo(x+w,y-11);ctx.lineTo(x+w,y-6);ctx.lineTo(x+w-6,y-6);
  ctx.stroke();ctx.globalAlpha=1;
  // A crisp top rail marks the exact physical contact surface.
  ctx.fillStyle="#111c2b";ctx.fillRect(x,y,w,h);
  ctx.fillStyle="#40536b";ctx.fillRect(x,y+2,w,1);
  ctx.strokeStyle="#50667c";ctx.lineWidth=.8;ctx.strokeRect(x+.4,y+.4,w-.8,h-.8);
  ctx.fillStyle=color;ctx.fillRect(x,y,w,1.6);
  // End caps and inset mechanical details, contained inside the deck.
  ctx.fillStyle="#23354b";ctx.fillRect(x+2,y+3,8,6);ctx.fillRect(x+w-10,y+3,8,6);
  ctx.fillStyle=color;ctx.globalAlpha=pulse;
  ctx.fillRect(x+3,y+4,2,4);ctx.fillRect(x+w-5,y+4,2,4);ctx.globalAlpha=1;
  ctx.fillStyle="#71849a";ctx.fillRect(x+7,y+4,1,4);ctx.fillRect(x+w-8,y+4,1,4);
  // Six embedded charge cells fill progressively, including partial cells.
  const gap=1.5,cell=(w-24-5*gap)/6;
  for(let i=0;i<6;i++){
   const sx=x+12+i*(cell+gap),fraction=Math.max(0,Math.min(1,capture*6-i));
   ctx.fillStyle="#080f1c";ctx.fillRect(sx,y+4,cell,4);
   if(fraction>0){ctx.fillStyle=color;ctx.fillRect(sx,y+4,cell*fraction,4)}
  }
  // Animated chevron beacon below the deck, never resembling a solid ledge.
  ctx.strokeStyle=color;ctx.globalAlpha=capture>0?.9:.45+.35*pulse;
  ctx.beginPath();ctx.moveTo(p.x-4,y+14);ctx.lineTo(p.x,y+17);ctx.lineTo(p.x+4,y+14);ctx.stroke();ctx.globalAlpha=1;
  // Keep status below the target so it does not overlap a landed rocket.
  const title=String(label).slice(0,32);
  ctx.font="600 10px monospace";ctx.textAlign="center";ctx.textBaseline="middle";
  const tw=Math.max(w,ctx.measureText(title).width+12);
  ctx.fillStyle="#081321e8";ctx.fillRect(p.x-tw/2,y+21,tw,15);
  ctx.strokeStyle=color+"60";ctx.strokeRect(p.x-tw/2+.5,y+21.5,tw-1,14);
  ctx.fillStyle=color;ctx.fillText(title,p.x,y+28.5,tw-8);
  ctx.restore();
 }
 function rocket(g,color,skin,up,steer=0){
  g.save();g.translate(0,.6);g.scale(.35,.4);
  if(up){const flame=g.createLinearGradient(0,10,0,31);flame.addColorStop(0,"#fff4bc");flame.addColorStop(.35,"#ffad68");flame.addColorStop(1,"#ff784000");g.fillStyle=flame;g.beginPath();g.moveTo(-5,11);g.lineTo(0,27+Math.sin(performance.now()/38)*4);g.lineTo(5,11);g.fill()}
  if(steer){g.fillStyle="#ffba78";g.beginPath();g.moveTo(steer*7,-8);g.lineTo(steer*15,-7);g.lineTo(steer*7,-3);g.fill()}
  g.fillStyle=color;g.beginPath();g.moveTo(-7,1);g.lineTo(-13,16);g.lineTo(-5,13);g.moveTo(7,1);g.lineTo(13,16);g.lineTo(5,13);g.fill();
  const shell=g.createLinearGradient(-10,0,10,0);shell.addColorStop(0,"#819ab4");shell.addColorStop(.48,"#f4f9ff");shell.addColorStop(1,"#a8bfd3");g.fillStyle=shell;g.strokeStyle=color;g.lineWidth=2;g.beginPath();g.moveTo(0,-19);
  if(skin==="delta"){g.lineTo(11,12);g.lineTo(-11,12)}else{g.quadraticCurveTo(12,-7,8,10);g.lineTo(-8,10);g.quadraticCurveTo(-12,-7,0,-19)}g.closePath();g.fill();g.stroke();
  g.fillStyle="#20334c";g.beginPath();g.arc(0,-5,4.8,0,Math.PI*2);g.fill();g.fillStyle=color;g.beginPath();g.arc(-.6,-5.7,3.1,0,Math.PI*2);g.fill();g.restore()
 }
 window.RocketRender={create,dimensions,platform,rocket};
})();