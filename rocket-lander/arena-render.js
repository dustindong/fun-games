/* Render in device pixels; game physics stay in fixed world coordinates. */
(function(){
 function dimensions(width,height,dpr){
  if(!(width>0&&height>0))return null;
  const ratio=Math.min(Math.max(1,dpr||1),Math.sqrt(8000000/(width*height)));
  return {width:Math.max(1,Math.round(width*ratio)),height:Math.max(1,Math.round(height*ratio))};
 }
 // Camera works in world coordinates only; no physics or network state changes.
 function camera(W,H,subjects=[],enabled=true,prior=null,dt=1/60){
  const fit={x:0,y:0,zoom:1};
  if(!enabled||!subjects.length)return fit;
  let left=W,right=0,top=H,bottom=0,valid=0;
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  for(const p of subjects){
   if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
   const rx=p.rx??25,ry=p.ry??30;
   left=Math.min(left,clamp(p.x-rx,0,W));right=Math.max(right,clamp(p.x+rx,0,W));
   top=Math.min(top,clamp(p.y-ry,0,H));bottom=Math.max(bottom,clamp(p.y+ry,0,H));valid++;
  }
  if(!valid)return fit;
  const target=Math.max(1,Math.min(1.18,W/Math.max(1,right-left),H/Math.max(1,bottom-top)));
  // Pull back immediately when needed to keep subjects in frame; ease in.
  const blend=1-Math.exp(-Math.max(0,Math.min(.1,dt))*10);
  const zoom=prior?Math.min(target,prior.zoom+(target-prior.zoom)*blend):target;
  const vw=W/zoom,vh=H/zoom;
  const minX=Math.max(0,right-vw),maxX=Math.min(left,W-vw);
  const minY=Math.max(0,bottom-vh),maxY=Math.min(top,H-vh);
  const tx=clamp((left+right-vw)/2,minX,maxX),ty=clamp((top+bottom-vh)/2,minY,maxY);
  const x=prior?clamp(prior.x+(tx-prior.x)*blend,minX,maxX):tx;
  const y=prior?clamp(prior.y+(ty-prior.y)*blend,minY,maxY):ty;
  return {x,y,zoom};
 }
 function create(canvas,W,H,FLOOR){
  const ctx=canvas.getContext("2d"),background=document.createElement("canvas"),bg=background.getContext("2d");
  let dirty=true,lastDpr=0,lastArena="",stars=[],view=null,lastViewTime=0;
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
  function prepare(id="classic",subjects=[]){
   const dpr=window.devicePixelRatio||1,arena=RocketArenas.get(id);
   if(dirty||lastDpr!==dpr){const rect=canvas.getBoundingClientRect(),size=dimensions(rect.width,rect.height,dpr);if(!size)return false;dirty=false;lastDpr=dpr;if(canvas.width!==size.width||canvas.height!==size.height){canvas.width=size.width;canvas.height=size.height}}
   const sx=canvas.width/W,sy=canvas.height/H;
   if(background.width!==canvas.width||background.height!==canvas.height||lastArena!==id){background.width=canvas.width;background.height=canvas.height;bg.setTransform(sx,0,0,sy,0,0);paint(arena);lastArena=id}
   const now=performance.now(),dt=lastViewTime?(now-lastViewTime)/1000:1/60;
   view=camera(W,H,subjects,canvas.dataset.zoom!=="fit",view,dt);lastViewTime=now;
   ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;
   ctx.drawImage(background,view.x*sx,view.y*sy,canvas.width/view.zoom,canvas.height/view.zoom,0,0,canvas.width,canvas.height);
   ctx.setTransform(sx*view.zoom,0,0,sy*view.zoom,-view.x*sx*view.zoom,-view.y*sy*view.zoom);
   if(!reduced){const t=performance.now()/1000;ctx.save();ctx.fillStyle="#e1efff";for(const p of stars){ctx.globalAlpha=.18+.12*Math.sin(t+p.x);const x=(p.x+t*.8)%W;if(x>=arena.left&&x<=arena.right)ctx.fillRect(x,p.y,p.r,p.r)}ctx.restore()}
   return true;
  }
  function screen(){ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)}
  function screenX(x){return Math.max(0,Math.min(W-0.001,(x-(view?.x||0))*(view?.zoom||1)))}
  return {prepare,ctx,screen,screenX,zoom:()=>view?.zoom||1};
 }
 // Actual raster artwork extracted from the approved platform and rocket concepts.
 // One small transparent WebP atlas, loaded once; gameplay geometry remains unchanged.
 const atlas=new Image(),tinted=new Map();
 let atlasState="loading";
 atlas.onload=()=>{atlasState=atlas.naturalWidth===384&&atlas.naturalHeight===122?"ready":"failed"};
 atlas.onerror=()=>{atlasState="failed"};
 atlas.src="rocket-sprite-atlas.webp?v=1";
 const exhaustAtlas=new Image();
 let exhaustState="loading";
 exhaustAtlas.onload=()=>{exhaustState=exhaustAtlas.naturalWidth===392&&exhaustAtlas.naturalHeight===112?"ready":"failed"};
 exhaustAtlas.onerror=()=>{exhaustState="failed"};
 exhaustAtlas.src="thrust-atlas.webp?v=1";
 const spriteState=()=>atlasState+":"+exhaustState;
 const exhaustStyles=["default","plasma","ion","crystal","rainbow","fire","neon"];
 function exhaust(g,style,t){
  if(exhaustState!=="ready")return false;
  const index=exhaustStyles.indexOf(style);
  if(index<0)return false;
  const reduced=!!cosmeticMotion?.matches;
  const pulse=reduced?0:Math.sin(t/47),flutter=reduced?0:Math.sin(t/23);
  const width=(style==="neon"?25:22)*(1+.05*flutter),height=37+3*pulse;
  g.save();g.imageSmoothingEnabled=true;g.imageSmoothingQuality="high";
  // The source is already luminous, transparent artwork. Keep it behind the hull.
  g.globalAlpha=.94+.06*pulse;
  g.drawImage(exhaustAtlas,index*56,0,56,112,-width/2,10,width,height);
  g.restore();return true;
 }
 const spriteOrder=["classic","delta","retro","mint","comet","star"];
 function hullSprite(skin,color){
  if(atlasState!=="ready"||!["classic","delta"].includes(skin)||!/^#[0-9a-f]{6}$/i.test(color))return null;
  const key=skin+":"+color;if(tinted.has(key))return tinted.get(key);
  // Preserve the original metallic shading while recoloring saturated blue accents.
  // Cache each variant once, never read pixels in the game loop again.
  try{
   const c=document.createElement("canvas");c.width=64;c.height=88;
   const g=c.getContext("2d",{willReadFrequently:true});
   g.drawImage(atlas,spriteOrder.indexOf(skin)*64,0,64,88,0,0,64,88);
   const data=g.getImageData(0,0,64,88),d=data.data;
   const target=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
   for(let i=0;i<d.length;i+=4){
    if(!d[i+3])continue;
    const r=d[i],green=d[i+1],blue=d[i+2],saturation=Math.max(0,Math.min(1,(blue-r-18)/65));
    if(saturation===0||blue<green-6)continue;
    const max=Math.max(r,green,blue),light=max/255,shade=light*.95;
    for(let j=0;j<3;j++)d[i+j]=Math.round(d[i+j]*(1-saturation)+Math.min(255,target[j]*shade+max*.07)*saturation);
   }
   g.putImageData(data,0,0);
   if(tinted.size>=16)tinted.delete(tinted.keys().next().value);
   tinted.set(key,c);return c;
  }catch{return null}
 }
 function platform(ctx,p,color,progress=0){
  if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||!(p.w>0))return;
  const x=p.x-p.w/2,y=p.y,w=p.w,h=10.4,capture=Math.max(0,Math.min(1,Number.isFinite(progress)?progress:0));
  ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
  if(atlasState==="ready")ctx.drawImage(atlas,0,88,172,34,x,y,w,h);
  else{ctx.fillStyle="#263f60";ctx.fillRect(x,y,w,h);ctx.fillStyle="#66deff";ctx.fillRect(x,y,w,1.5)}
  if(capture>0){
   const margin=w/15,bw=w-2*margin,by=y+h+4;
   ctx.fillStyle="#091426";ctx.fillRect(x+margin,by,bw,4);
   ctx.strokeStyle="#659bc4";ctx.lineWidth=.6;ctx.strokeRect(x+margin+.3,by+.3,bw-.6,3.4);
   ctx.fillStyle=color;ctx.fillRect(x+margin+1,by+1,Math.max(0,bw-2)*capture,2);
  }
  ctx.restore();
 }
 const cosmeticMotion=window.matchMedia?.("(prefers-reduced-motion: reduce)");
 function rocket(g,color,skin,up,steer=0,trail="default",now=performance.now()){
  skin=RocketCosmetics.skin(skin);trail=RocketCosmetics.trail(trail);
  const retro=RocketCosmetics.retro[skin],effect=RocketCosmetics.trails[RocketCosmetics.trail(trail)];
  const t=cosmeticMotion?.matches?0:now;
  g.save();g.translate(0,.6);g.scale(.35,.4);
  if(up&&!exhaust(g,trail,t)){
   const length=27+Math.sin(t/38)*4;
   const flame=g.createLinearGradient(0,10,0,trail==="default"?31:34);flame.addColorStop(0,effect.core);flame.addColorStop(.35,effect.mid);flame.addColorStop(1,effect.tip+"00");
   g.fillStyle=flame;g.beginPath();g.moveTo(-5,11);g.lineTo(0,length);g.lineTo(5,11);g.fill();
   if(trail==="rainbow"){for(let i=0;i<5;i++){g.fillStyle=["#ff6d76","#ffce65","#7ee4a5","#52d9ff","#b58bff"][i];g.globalAlpha=.85-i*.12;g.fillRect(-2+i*.5,13+i*2.8,4-i*.5,3)}g.globalAlpha=1}
   if(trail==="ion"||trail==="crystal"){g.fillStyle=effect.mid;for(let i=0;i<3;i++){const y=18+(i*5+t/45)%15,x=(i%2?1:-1)*(4+i);if(trail==="ion")g.fillRect(x,y,1.5,2);else{g.beginPath();g.moveTo(x,y-2);g.lineTo(x+2,y);g.lineTo(x,y+3);g.lineTo(x-2,y);g.closePath();g.fill()}}}
   if(trail==="neon"){g.strokeStyle=effect.mid;g.lineWidth=1;for(let i=0;i<3;i++){g.beginPath();g.ellipse(0,15+i*5,4-i*.65,1.4,0,0,Math.PI*2);g.stroke()}}
   if(trail==="fire"||trail==="plasma"){g.fillStyle=effect.core;g.beginPath();g.moveTo(-2,12);g.lineTo(0,length-6);g.lineTo(2,12);g.fill()}
  }
  if(steer){g.fillStyle="#ffba78";g.beginPath();g.moveTo(steer*7,-8);g.lineTo(steer*15,-7);g.lineTo(steer*7,-3);g.fill()}
  if(atlasState==="ready"){
   // The existing transform uses .35 x .4; destination keeps the original 9.6 x 14.4 world-unit hull.
   // Align the nozzle to the existing animated thrust origin and rotate with the physical body.
   g.imageSmoothingEnabled=true;g.imageSmoothingQuality="high";
   const sprite=hullSprite(skin,color);
   if(sprite)g.drawImage(sprite,-13.714,-19.5,27.428,36);
   else g.drawImage(atlas,spriteOrder.indexOf(skin)*64,0,64,88,-13.714,-19.5,27.428,36);
  }else{
   // Minimal compatibility fallback only while the image loads or if the asset fails.
   g.fillStyle=retro?retro.main:color;g.fillRect(-6,-10,12,20);g.fillStyle="#e7edf4";g.beginPath();g.moveTo(0,-19);g.lineTo(7,-8);g.lineTo(-7,-8);g.closePath();g.fill();
  }
  g.restore();
 }
 window.RocketRender={create,dimensions,camera,platform,rocket,spriteState};
})();