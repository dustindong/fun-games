/* Render in device pixels; game physics stay in fixed world coordinates. */
(function(){
 function dimensions(width,height,dpr){
  if(!(width>0&&height>0))return null;
  const ratio=Math.min(Math.max(1,dpr||1),Math.sqrt(8000000/(width*height)));
  return {width:Math.max(1,Math.round(width*ratio)),height:Math.max(1,Math.round(height*ratio))};
 }
 function create(canvas,W,H,FLOOR){
  const ctx=canvas.getContext("2d"),background=document.createElement("canvas"),bg=background.getContext("2d");
  let dirty=true,lastDpr=0,lastArena="",lastArt="";
  const invalidate=()=>{dirty=true};
  if(typeof ResizeObserver!=="undefined")new ResizeObserver(invalidate).observe(canvas);
  window.addEventListener("resize",invalidate);document.addEventListener("fullscreenchange",invalidate);
  function paint(arena,id){
   bg.fillStyle=arena.sky;bg.fillRect(0,0,W,H);bg.imageSmoothingEnabled=false;
   if(backdropState==="ready")bg.drawImage(backdrops,0,Math.max(0,sceneOrder.indexOf(id))*158,320,158,0,0,W,H);
   // Decorative landscapes are not solid; only the real collision rocks use these sprites.
   for(const o of arena.rocks){const x=o.x-o.w/2,y=o.y-o.h/2;
    if(atlasState==="ready")bg.drawImage(atlas,104,40,40,24,x,y,o.w,o.h);
    else{bg.fillStyle="#786070";bg.fillRect(x,y,o.w,o.h)}
   }
   if(arena.left>0){bg.fillStyle="#050914d9";bg.fillRect(0,0,arena.left,FLOOR);bg.fillRect(arena.right,0,W-arena.right,FLOOR);bg.strokeStyle=arena.accent+"88";bg.setLineDash([5,7]);bg.beginPath();for(const x of [arena.left,arena.right]){bg.moveTo(x,0);bg.lineTo(x,FLOOR)}bg.stroke();bg.setLineDash([]);bg.font="600 10px monospace";bg.fillStyle=arena.accent;bg.textAlign="center";bg.fillText("WRAP ZONE",arena.left/2,FLOOR-16);bg.fillText("WRAP ZONE",(W+arena.right)/2,FLOOR-16)}
   bg.fillStyle="#201c30";bg.fillRect(0,FLOOR,W,H-FLOOR);bg.fillStyle="#e4b476";bg.fillRect(arena.left,FLOOR-1,arena.right-arena.left,2);
   bg.font="600 10px monospace";bg.textAlign="left";bg.fillStyle="#c5d3e7aa";bg.fillText(arena.name.toUpperCase()+"  /  G "+arena.gravity,12,15);
  }
  function prepare(id="classic"){
   const dpr=window.devicePixelRatio||1,arena=RocketArenas.get(id);
   if(dirty||lastDpr!==dpr){const rect=canvas.getBoundingClientRect(),size=dimensions(rect.width,rect.height,dpr);if(!size)return false;dirty=false;lastDpr=dpr;if(canvas.width!==size.width||canvas.height!==size.height){canvas.width=size.width;canvas.height=size.height}}
   const sx=canvas.width/W,sy=canvas.height/H;
   const art=spriteState();
   if(background.width!==canvas.width||background.height!==canvas.height||lastArena!==id||lastArt!==art){background.width=canvas.width;background.height=canvas.height;bg.setTransform(sx,0,0,sy,0,0);paint(arena,id);lastArena=id;lastArt=art}
   ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.imageSmoothingEnabled=false;ctx.drawImage(background,0,0);ctx.setTransform(sx,0,0,sy,0,0);
   return true;
  }
  return {prepare,ctx};
 }
 // Original, pre-rendered 16-bit artwork. Two small indexed PNG sheets are
 // shared between the arena, customization preview and score displays.
 const atlas=new Image(),backdrops=new Image(),tinted=new Map();
 let atlasState="loading",backdropState="loading";
 const notify=()=>window.dispatchEvent(new Event("rocket-art-ready"));
 atlas.onload=()=>{atlasState=atlas.naturalWidth===256&&atlas.naturalHeight===192?"ready":"failed";notify()};
 atlas.onerror=()=>{atlasState="failed";notify()};
 atlas.src="retro-sprites.png?v=1";
 backdrops.onload=()=>{backdropState=backdrops.naturalWidth===320&&backdrops.naturalHeight===948?"ready":"failed";notify()};
 backdrops.onerror=()=>{backdropState="failed";notify()};
 backdrops.src="retro-backdrops.png?v=1";
 const spriteState=()=>atlasState+":"+backdropState;
 const sceneOrder=["classic","lunar","space","asteroid","tower","micro"];
 const exhaustStyles=["default","plasma","ion","crystal","rainbow","fire","neon"];
 function exhaust(g,style,t){
  if(atlasState!=="ready")return false;
  const i=exhaustStyles.indexOf(style);if(i<0)return false;
  const frame=cosmeticMotion?.matches?1:Math.floor(Math.max(0,t)/85)%3;
  g.save();g.imageSmoothingEnabled=false;
  g.drawImage(atlas,i*24,70+frame*32,24,32,-12.5,10,25,39);
  g.restore();return true;
 }
 function previewBackground(g,w,h){
  g.fillStyle="#0c1227";g.fillRect(0,0,w,h);g.imageSmoothingEnabled=false;
  if(backdropState==="ready")g.drawImage(backdrops,90,0,221,158,0,0,w,h);
 }
 const digitChars="0123456789:.,%#-—+/s°OT";
 function drawDigits(canvas,value){
  if(atlasState!=="ready"||!value||value.length>32||[...value].some(ch=>!digitChars.includes(ch)))return false;
  const width=value.length*6-1;if(canvas.width!==width)canvas.width=width;if(canvas.height!==7)canvas.height=7;const g=canvas.getContext("2d");if(!g)return false;g.clearRect(0,0,width,7);
  g.imageSmoothingEnabled=false;
  [...value].forEach((ch,i)=>g.drawImage(atlas,digitChars.indexOf(ch)*6,176,5,7,i*6,0,5,7));return true;
 }
 const spriteOrder=["classic","delta","retro","mint","comet","star"];
 function hullSprite(skin,color){
  if(atlasState!=="ready"||!["classic","delta"].includes(skin)||!/^#[0-9a-f]{6}$/i.test(color))return null;
  const key=skin+":"+color;if(tinted.has(key))return tinted.get(key);
  // Preserve the original metallic shading while recoloring saturated blue accents.
  // Cache each variant once, never read pixels in the game loop again.
  try{
   const c=document.createElement("canvas");c.width=24;c.height=36;
   const g=c.getContext("2d",{willReadFrequently:true});
   g.imageSmoothingEnabled=false;g.drawImage(atlas,spriteOrder.indexOf(skin)*24,0,24,36,0,0,24,36);
   const data=g.getImageData(0,0,24,36),d=data.data;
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
  const x=p.x-p.w/2,y=p.y,w=p.w,h=13,capture=Math.max(0,Math.min(1,Number.isFinite(progress)?progress:0));
  ctx.save();ctx.imageSmoothingEnabled=false;
  if(atlasState==="ready")ctx.drawImage(atlas,0,40,100,18,x,y,w,h);
  else{ctx.fillStyle="#573d4a";ctx.fillRect(x,y,w,h);ctx.fillStyle="#ffdf9b";ctx.fillRect(x,y,w,1.875)}
  if(capture>0){
   const margin=w/15,bw=w-2*margin,by=y+h+5;
   ctx.fillStyle="#14182b";ctx.fillRect(x+margin,by,bw,5);
   ctx.strokeStyle="#e4b476";ctx.lineWidth=.6;ctx.strokeRect(x+margin+.3,by+.3,bw-.6,4.4);
   ctx.fillStyle=color;ctx.fillRect(x+margin+1,by+1,Math.max(0,bw-2)*capture,3);
  }
  ctx.restore();
 }
 const cosmeticMotion=window.matchMedia?.("(prefers-reduced-motion: reduce)");
 function rocket(g,color,skin,up,steer=0,trail="default",now=performance.now()){
  skin=RocketCosmetics.skin(skin);trail=RocketCosmetics.trail(trail);
  const retro=RocketCosmetics.retro[skin],effect=RocketCosmetics.trails[RocketCosmetics.trail(trail)];
  const t=cosmeticMotion?.matches?0:now;
  g.save();g.translate(0,.9);g.scale(.525,.6);
  if(up&&!exhaust(g,trail,t)){g.fillStyle=effect.mid;g.fillRect(-3,11,6,15)}
  if(steer){g.fillStyle="#ffbd69";g.fillRect(steer>0?8:-14,-7,6,3)}
  if(atlasState==="ready"){
   // The transform keeps the sprite at 14.4 x 21.6 world pixels.
   // Align the nozzle to the existing animated thrust origin and rotate with the physical body.
   g.imageSmoothingEnabled=false;
   const sprite=hullSprite(skin,color);
   if(sprite)g.drawImage(sprite,-13.714,-19.5,27.428,36);
   else g.drawImage(atlas,spriteOrder.indexOf(skin)*24,0,24,36,-13.714,-19.5,27.428,36);
  }else{
   // Minimal compatibility fallback only while the image loads or if the asset fails.
   g.fillStyle=retro?retro.main:color;g.fillRect(-6,-10,12,20);g.fillStyle="#e7edf4";g.beginPath();g.moveTo(0,-19);g.lineTo(7,-8);g.lineTo(-7,-8);g.closePath();g.fill();
  }
  g.restore();
 }
 window.RocketRender={create,dimensions,platform,rocket,spriteState,previewBackground,drawDigits};
})();