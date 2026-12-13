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
 // Docking station artwork. The original 60 x 10.4 pixel deck is the ONLY solid part.
 // The translucent reactor, approach guidance and HUD are decorative.
 const reducePadMotion=window.matchMedia?.("(prefers-reduced-motion: reduce)");
 function platform(ctx,p,color,progress=0,label="LAND HERE"){
  if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||!(p.w>0))return;
  const w=p.w,h=10.4,capture=Math.min(1,Math.max(0,Number.isFinite(progress)?progress:0));
  const reduced=!!reducePadMotion?.matches,t=reduced?0:performance.now()/1000;
  const pulse=reduced?1:.72+.28*Math.sin(t*4);
  ctx.save();ctx.translate(p.x,p.y);
  // Decorative elements use a standard 60-pixel layout; the deck width is authoritative.
  ctx.scale(w/60,1);
  const c=color;
  function poly(points,fill,stroke){
   ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);
   for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);
   ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.stroke()}
  }
  ctx.lineWidth=.75;
  // Broad, subtle halo behind the station. No costly per-frame shadow blur.
  ctx.fillStyle=c+"09";ctx.fillRect(-37,-5,74,36);
  ctx.fillStyle=c+"12";ctx.fillRect(-32,-2,64,25);
  // Projected approach corridor. Dashed light is intentionally distinct from solid metal.
  ctx.strokeStyle=c;ctx.globalAlpha=.24+.2*pulse;ctx.setLineDash([2,3]);
  ctx.beginPath();ctx.moveTo(-29,-2);ctx.lineTo(-22,-27);ctx.moveTo(29,-2);ctx.lineTo(22,-27);ctx.stroke();ctx.setLineDash([]);
  ctx.globalAlpha=.6;ctx.beginPath();ctx.moveTo(-7,-25);ctx.lineTo(0,-19);ctx.lineTo(7,-25);ctx.stroke();
  ctx.globalAlpha=.4;ctx.beginPath();ctx.moveTo(-5,-18);ctx.lineTo(0,-14);ctx.lineTo(5,-18);ctx.stroke();ctx.globalAlpha=1;
  // Translucent holographic undercarriage: recognizable as an effect, not collision geometry.
  poly([[-27,10.4],[-20,19],[-9,22],[9,22],[20,19],[27,10.4]],c+"12",c+"65");
  poly([[-18,11],[-12,18],[-6,19],[6,19],[12,18],[18,11]],"#142237b0",c+"75");
  // Twin suspension nacelles and suspension struts.
  for(const side of [-1,1]){
   const sx=side*22;
   ctx.fillStyle="#1d3145a0";ctx.fillRect(sx-4,11,8,5);
   ctx.strokeStyle=c+"80";ctx.strokeRect(sx-4,11,8,5);
   ctx.strokeStyle=c+"60";ctx.beginPath();ctx.moveTo(sx,16);ctx.lineTo(side*13,21);ctx.stroke();
   // Short, flickering anti-gravity jets, visually lightweight and non-solid.
   const jet=reduced?6:5+2*Math.sin(t*7+side);
   poly([[sx-2.5,17],[sx+2.5,17],[sx,17+jet]],c+"48",null);
   ctx.fillStyle=c;ctx.globalAlpha=.55+.3*pulse;ctx.fillRect(sx-2,16,4,1.5);ctx.globalAlpha=1;
  }
  // Central reactor, orbit rings and tiny telemetry details.
  ctx.strokeStyle=c+"66";ctx.beginPath();ctx.ellipse(0,19,10,5,0,0,Math.PI*2);ctx.stroke();
  ctx.strokeStyle=c;ctx.globalAlpha=.8;ctx.beginPath();ctx.arc(0,19,5.2,t*1.6,t*1.6+Math.PI*1.45);ctx.stroke();ctx.globalAlpha=1;
  ctx.fillStyle=c+"35";ctx.beginPath();ctx.arc(0,19,3.6,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=c;ctx.globalAlpha=.6+.4*pulse;ctx.beginPath();ctx.arc(0,19,1.7+capture,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
  // Metallic deck, entirely inside its existing collision rectangle.
  ctx.fillStyle="#101c2d";ctx.fillRect(-30,0,60,h);
  ctx.fillStyle="#3d5069";ctx.fillRect(-30,1.5,60,1.5);
  ctx.fillStyle="#24364b";ctx.fillRect(-30,3,60,6.7);
  ctx.strokeStyle="#7790a7";ctx.strokeRect(-29.6,.4,59.2,h-.8);
  ctx.fillStyle=c;ctx.fillRect(-30,0,60,1.6);
  ctx.fillStyle="#e6f8ff";ctx.globalAlpha=.8;ctx.fillRect(-29,0,58,.55);ctx.globalAlpha=1;
  // Hazard stripes, bolts and independent navigation lamps.
  for(const side of [-1,1]){
   const sx=side*24;
   ctx.fillStyle="#091321";ctx.fillRect(sx-5,3,10,6);
   ctx.fillStyle="#d6aa60";
   for(let i=0;i<3;i++){const bx=sx-4+i*3;poly([[bx,3.5],[bx+1.2,3.5],[bx+3,8],[bx+1.8,8]],"#d6aa60",null)}
   ctx.fillStyle="#b7c9d8";ctx.fillRect(side*17-.6,8.1,1.2,1.2);
   ctx.fillStyle=c;ctx.globalAlpha=pulse;ctx.fillRect(side*28-1,3.5,2,3);ctx.globalAlpha=1;
  }
  // Eight inset charge cells. Preserve continuous fractional capture progress.
  const gap=1,cell=(32-7*gap)/8;
  for(let i=0;i<8;i++){
   const sx=-16+i*(cell+gap),fraction=Math.max(0,Math.min(1,capture*8-i));
   ctx.fillStyle="#07111f";ctx.fillRect(sx,4,cell,4);
   ctx.fillStyle=c+"40";ctx.fillRect(sx,7.5,cell,.5);
   if(fraction>0){ctx.fillStyle=c;ctx.fillRect(sx,4,cell*fraction,4);ctx.fillStyle="#e8faff99";ctx.fillRect(sx,4,cell*fraction,.6)}
  }
  // Approach lights sweep toward center while idle; lock on during capture.
  const scan=reduced||capture>0?0:18*(1-((t*.85)%1));
  ctx.fillStyle=c;ctx.globalAlpha=.65+.35*pulse;ctx.fillRect(-scan-1.4,-3,2.8,1);ctx.fillRect(scan-1.4,-3,2.8,1);ctx.globalAlpha=1;
  // Keep capture status below the station, with a readable compact HUD.
  const title=String(label).slice(0,32);
  ctx.font="600 10px monospace";ctx.textAlign="center";ctx.textBaseline="middle";
  const tw=Math.max(66,ctx.measureText(title).width+20),left=-tw/2;
  poly([[left+5,27],[-left-5,27],[-left,32],[-left,40],[left,40],[left,32]],"#081321ed",c+"70");
  ctx.fillStyle=c;ctx.fillRect(left+3,33,2,4);ctx.fillRect(-left-5,33,2,4);
  ctx.fillText(title,0,34,tw-16);
  // Full-width charge rail, including a faint idle baseline.
  ctx.fillStyle=c+"24";ctx.fillRect(left+5,42,tw-10,1.5);
  if(capture>0){ctx.fillStyle=c;ctx.fillRect(left+5,42,(tw-10)*capture,1.5)}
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