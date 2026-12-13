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
 // Clean Neon: orthographic-style beveled deck inspired by the concept board.
 // The lit top edge remains the exact contact plane; the body is solid.
 function platform(ctx,p,color,progress=0){
  if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||!(p.w>0))return;
  const x=p.x-p.w/2,y=p.y,w=p.w,h=10.4,capture=Math.max(0,Math.min(1,Number.isFinite(progress)?progress:0));
  ctx.save();ctx.translate(x,y);ctx.scale(w/60,1);
  function poly(points,fill,stroke,line=.5){ctx.beginPath();ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke()}}
  // A shallow top panel in perspective with a thick, luminous front fascia.
  ctx.fillStyle="#1c9cff0e";ctx.fillRect(-3,-2,66,14);
  ctx.fillStyle="#10243e";ctx.fillRect(0,0,60,h);
  poly([[0,1],[60,1],[60,8],[57,10.4],[3,10.4],[0,8]],"#092242","#268dff");
  poly([[0,5],[60,5],[60,8],[57,9.2],[3,9.2],[0,8]],"#1558a5",null);
  poly([[0,5],[6,0],[54,0],[60,5],[56,6],[4,6]],"#2a3854","#53cfff",.8);
  poly([[4,4.8],[8,.8],[52,.8],[56,4.8],[53,5.2],[7,5.2]],"#1b2943","#435e83",.35);
  ctx.strokeStyle="#62769a80";ctx.lineWidth=.35;ctx.beginPath();ctx.moveTo(21,1);ctx.lineTo(19,4.8);ctx.moveTo(39,1);ctx.lineTo(41,4.8);ctx.stroke();
  poly([[0,5],[4,6],[56,6],[60,5],[60,7],[56,8],[4,8],[0,7]],"#24a9ff",null);
  ctx.strokeStyle="#c5faff";ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(0,5.5);ctx.lineTo(4,6.8);ctx.lineTo(56,6.8);ctx.lineTo(60,5.5);ctx.stroke();
  if(capture>0){ctx.fillStyle="#091426";ctx.fillRect(4,h+4,52,4);ctx.strokeStyle="#659bc4";ctx.lineWidth=.6;ctx.strokeRect(4.3,h+4.3,51.4,3.4);ctx.fillStyle=color;ctx.fillRect(5,h+5,50*capture,2)}
  ctx.restore();
 }
 const cosmeticMotion=window.matchMedia?.("(prefers-reduced-motion: reduce)");
 function rocket(g,color,skin,up,steer=0,trail="default",now=performance.now()){
  skin=RocketCosmetics.skin(skin);trail=RocketCosmetics.trail(trail);
  const retro=RocketCosmetics.retro[skin],effect=RocketCosmetics.trails[RocketCosmetics.trail(trail)];
  const t=cosmeticMotion?.matches?0:now;
  g.save();g.translate(0,.6);g.scale(.35,.4);
  if(up){
   const length=27+Math.sin(t/38)*4;
   const flame=g.createLinearGradient(0,10,0,trail==="default"?31:34);flame.addColorStop(0,effect.core);flame.addColorStop(.35,effect.mid);flame.addColorStop(1,effect.tip+"00");
   g.fillStyle=flame;g.beginPath();g.moveTo(-5,11);g.lineTo(0,length);g.lineTo(5,11);g.fill();
   if(trail==="rainbow"){for(let i=0;i<5;i++){g.fillStyle=["#ff6d76","#ffce65","#7ee4a5","#52d9ff","#b58bff"][i];g.globalAlpha=.85-i*.12;g.fillRect(-2+i*.5,13+i*2.8,4-i*.5,3)}g.globalAlpha=1}
   if(trail==="ion"||trail==="crystal"){g.fillStyle=effect.mid;for(let i=0;i<3;i++){const y=18+(i*5+t/45)%15,x=(i%2?1:-1)*(4+i);if(trail==="ion")g.fillRect(x,y,1.5,2);else{g.beginPath();g.moveTo(x,y-2);g.lineTo(x+2,y);g.lineTo(x,y+3);g.lineTo(x-2,y);g.closePath();g.fill()}}}
   if(trail==="neon"){g.strokeStyle=effect.mid;g.lineWidth=1;for(let i=0;i<3;i++){g.beginPath();g.ellipse(0,15+i*5,4-i*.65,1.4,0,0,Math.PI*2);g.stroke()}}
   if(trail==="fire"||trail==="plasma"){g.fillStyle=effect.core;g.beginPath();g.moveTo(-2,12);g.lineTo(0,length-6);g.lineTo(2,12);g.fill()}
  }
  if(steer){g.fillStyle="#ffba78";g.beginPath();g.moveTo(steer*7,-8);g.lineTo(steer*15,-7);g.lineTo(steer*7,-3);g.fill()}
  const accent=retro?retro.main:color;
  g.fillStyle=accent;g.beginPath();g.moveTo(-7,1);g.lineTo(-13,16);g.lineTo(-5,13);g.moveTo(7,1);g.lineTo(13,16);g.lineTo(5,13);g.fill();
  const shell=g.createLinearGradient(-10,0,10,0);shell.addColorStop(0,retro?retro.main:"#819ab4");shell.addColorStop(.48,retro?retro.body:"#f4f9ff");shell.addColorStop(1,retro?retro.body:"#a8bfd3");g.fillStyle=shell;g.strokeStyle=accent;g.lineWidth=2;g.beginPath();g.moveTo(0,-19);
  if(skin==="delta"){g.lineTo(11,12);g.lineTo(-11,12)}else{g.quadraticCurveTo(12,-7,8,10);g.lineTo(-8,10);g.quadraticCurveTo(-12,-7,0,-19)}g.closePath();g.fill();g.stroke();
  if(retro){g.save();g.clip();g.fillStyle=accent;g.fillRect(-10,-20,20,9);g.fillRect(-10,4,20,2.5);
   if(retro.mark==="checker"){for(let i=0;i<6;i++)for(let j=0;j<2;j++)if((i+j)%2===0)g.fillRect(-9+i*3,3+j*2,3,2)}
   if(retro.mark==="star"){g.fillStyle="#ffd875";g.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?2:4;const x=Math.cos(a)*r,y=4+Math.sin(a)*r;i?g.lineTo(x,y):g.moveTo(x,y)}g.closePath();g.fill()}
   g.restore()}
  g.fillStyle="#20334c";g.beginPath();g.arc(0,-5,4.8,0,Math.PI*2);g.fill();g.fillStyle=retro?"#9ae0f9":color;g.beginPath();g.arc(-.6,-5.7,3.1,0,Math.PI*2);g.fill();g.restore()
 }
 window.RocketRender={create,dimensions,platform,rocket};
})();