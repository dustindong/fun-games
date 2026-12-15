/* Render in device pixels; game physics stay in fixed world coordinates. */
(function(){
 function dimensions(width,height,dpr){
  if(!(width>0&&height>0))return null;
  // Pixel art does not need a native Retina-sized backing store.
  const ratio=Math.min(Math.max(1,dpr||1),1.5,Math.sqrt(1600000/(width*height)));
  return {width:Math.max(1,Math.round(width*ratio)),height:Math.max(1,Math.round(height*ratio))};
 }
 function create(canvas,W,H,FLOOR){
  const ctx=canvas.getContext("2d"),background=document.createElement("canvas"),bg=background.getContext("2d",{alpha:false});
  background.className="arena-backdrop";background.setAttribute("aria-hidden","true");canvas.before(background);
  let dirty=true,lastDpr=0,lastArena="",lastArt="",lastFrameArt="";
  const invalidate=()=>{dirty=true};
  if(typeof ResizeObserver!=="undefined")new ResizeObserver(invalidate).observe(canvas);
  window.addEventListener("resize",invalidate);document.addEventListener("fullscreenchange",invalidate);
  function paint(arena,id){
   bg.fillStyle=arena.sky;bg.fillRect(0,0,W,H);bg.imageSmoothingEnabled=false;
   if(backdropState==="ready"&&sceneOrder.includes(id))bg.drawImage(backdrops,0,sceneOrder.indexOf(id)*158,320,158,0,0,W,H);
   else if(!sceneOrder.includes(id)){
    // Cached pixel-art scenery for additional arenas; no per-frame effects or external assets.
    const rand=(()=>{let seed=Array.from(id).reduce((n,c)=>n*31+c.charCodeAt(0),17)>>>0;return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}})();
    for(let i=0;i<100;i++){bg.globalAlpha=.25+rand()*.6;bg.fillStyle=arena.accent;const size=rand()<.1?6:3;bg.fillRect(Math.floor(rand()*W/3)*3,Math.floor(rand()*H*.75/3)*3,size,size)}bg.globalAlpha=1;
    bg.fillStyle=arena.planet;for(let y=-81;y<=81;y+=3){const x=Math.floor(Math.sqrt(81*81-y*y)/3)*3;bg.fillRect(720-x,95+y,x*2+3,3)}
    bg.fillStyle=arena.horizon;for(let x=0;x<W;x+=12){const h=36+Math.floor(rand()*9)*9;bg.fillRect(x,FLOOR-h,12,h)}
    bg.globalAlpha=.35;bg.fillStyle=arena.sky;for(let x=0;x<W;x+=24)bg.fillRect(x,FLOOR-24-Math.floor(rand()*5)*6,18,12);bg.globalAlpha=1;
   }
   // Decorative landscapes are not solid; only the real collision rocks use these sprites.
   for(const o of arena.rocks){const x=o.x-o.w/2,y=o.y-o.h/2;
    if(atlasState==="ready"&&sceneOrder.includes(id))bg.drawImage(atlas,104,40,40,24,x,y,o.w,o.h);
    else if(!sceneOrder.includes(id)){bg.fillStyle=arena.horizon;bg.fillRect(x,y,o.w,o.h);bg.fillStyle=arena.accent;bg.fillRect(x,y,o.w,3);bg.globalAlpha=.25;for(let i=6;i<o.w-3;i+=12)bg.fillRect(x+i,y+6,3,Math.max(3,o.h-12));bg.globalAlpha=1;}
    else{bg.fillStyle="#786070";bg.fillRect(x,y,o.w,o.h)}
   }
   if(arena.left>0){bg.fillStyle="#050914d9";bg.fillRect(0,0,arena.left,FLOOR);bg.fillRect(arena.right,0,W-arena.right,FLOOR);bg.strokeStyle=arena.accent+"88";bg.setLineDash([5,7]);bg.beginPath();for(const x of [arena.left,arena.right]){bg.moveTo(x,0);bg.lineTo(x,FLOOR)}bg.stroke();bg.setLineDash([]);bg.font="600 10px monospace";bg.fillStyle=arena.accent;bg.textAlign="center";bg.fillText("WRAP ZONE",arena.left/2,FLOOR-16);bg.fillText("WRAP ZONE",(W+arena.right)/2,FLOOR-16)}
   bg.fillStyle="#201c30";bg.fillRect(0,FLOOR,W,H-FLOOR);bg.fillStyle="#e4b476";bg.fillRect(arena.left,FLOOR-1,arena.right-arena.left,2);
   bg.font="600 10px monospace";bg.textAlign="left";bg.fillStyle="#c5d3e7aa";bg.fillText(arena.name.toUpperCase()+"  /  G "+arena.gravity,12,15);
  }
  function needsRefresh(id){return dirty||lastDpr!==(window.devicePixelRatio||1)||lastArena!==id||lastFrameArt!==spriteState()}
  function prepare(id="classic"){
   const dpr=window.devicePixelRatio||1,arena=RocketArenas.get(id);
   if(dirty||lastDpr!==dpr){const rect=canvas.getBoundingClientRect(),size=dimensions(rect.width,rect.height,dpr);if(!size)return false;dirty=false;lastDpr=dpr;if(canvas.width!==size.width||canvas.height!==size.height){canvas.width=size.width;canvas.height=size.height}}
   const sx=canvas.width/W,sy=canvas.height/H;
   const art=atlasState+":"+backdropState;
   if(background.width!==canvas.width||background.height!==canvas.height||lastArena!==id||lastArt!==art){background.width=canvas.width;background.height=canvas.height;bg.setTransform(sx,0,0,sy,0,0);paint(arena,id);lastArena=id;lastArt=art}
   ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,canvas.width,canvas.height);ctx.setTransform(sx,0,0,sy,0,0);lastFrameArt=spriteState();
   return true;
  }
  return {prepare,needsRefresh,ctx};
 }
 // Original, pre-rendered 16-bit artwork. Two small indexed PNG sheets are
 // shared between the arena, customization preview and score displays.
 const atlas=new Image(),backdrops=new Image(),rockets=new Image(),thrusters=new Image();
 let atlasState="loading",backdropState="loading",rocketState="loading",thrusterState="loading";
 const notify=()=>window.dispatchEvent(new Event("rocket-art-ready"));
 atlas.onload=()=>{atlasState=atlas.naturalWidth===256&&atlas.naturalHeight===192?"ready":"failed";notify()};
 atlas.onerror=()=>{atlasState="failed";notify()};
 atlas.src="retro-sprites.png?v=1";
 backdrops.onload=()=>{backdropState=backdrops.naturalWidth===320&&backdrops.naturalHeight===948?"ready":"failed";notify()};
 backdrops.onerror=()=>{backdropState="failed";notify()};
 backdrops.src="retro-backdrops.png?v=1";
 rockets.onload=()=>{rocketState=rockets.naturalWidth===400&&rockets.naturalHeight===60?"ready":"failed";notify()};
 rockets.onerror=()=>{rocketState="failed";notify()};
 rockets.src="classic-rockets.png?v=1";
 thrusters.onload=()=>{thrusterState=thrusters.naturalWidth===168&&thrusters.naturalHeight===120?"ready":"failed";notify()};
 thrusters.onerror=()=>{thrusterState="failed";notify()};
 thrusters.src="classic-thrusters.png?v=1";
 const spriteState=()=>[atlasState,backdropState,rocketState,thrusterState].join(":");
 const sceneOrder=["classic","lunar","space","asteroid","tower","micro"];
 const exhaustStyles=["default","plasma","ion","crystal","rainbow","fire","neon"];
 function exhaust(g,style,t){
  if(style==="aurora"||style==="ember"){
   const palette=RocketCosmetics.trails[style],frame=Math.floor(t/75)%4;
   g.save();g.translate(0,14);
   for(const side of [-1,1]){
    const h=frame===1+side?6:0;
    g.fillStyle=palette.tip;g.fillRect(side*6-2,2,4,16+h);
    g.fillRect(side*6-1,20+h,2,3);g.fillStyle=palette.mid;g.fillRect(side*5-2,1,4,12+h);
   }
   g.fillStyle=palette.mid;g.fillRect(-4,0,8,18);g.fillRect(-2,18,4,8+frame*2);
   g.fillStyle=palette.core;g.fillRect(-2,0,4,14+frame*2);
   g.fillRect(-1,29+frame*2,2,2);g.restore();return true;
  }
  if(thrusterState!=="ready")return false;
  const i=exhaustStyles.indexOf(style);if(i<0)return false;
  const frame=cosmeticMotion?.matches?1:Math.floor(Math.max(0,t)/85)%3;
  g.save();g.imageSmoothingEnabled=false;
  g.drawImage(thrusters,i*24,frame*40,24,40,-12.5,13,25,36);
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
 function platform(ctx,p,color,progress=0){
  if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||!(p.w>0))return;
  const x=p.x-p.w/2,y=p.y,w=p.w,h=13,capture=Math.max(0,Math.min(1,Number.isFinite(progress)?progress:0));
  ctx.save();ctx.imageSmoothingEnabled=false;
  if(atlasState==="ready")ctx.drawImage(atlas,0,40,100,18,x,y,w,h);
  else{ctx.fillStyle="#573d4a";ctx.fillRect(x,y,w,h);ctx.fillStyle="#ffdf9b";ctx.fillRect(x,y,w,1.875)}
  if(!capture){
   ctx.fillStyle="#ffdb8d";ctx.fillRect(x-3,y-2,9,2);ctx.fillRect(x+w-6,y-2,9,2);
   ctx.fillRect(x-3,y,2,6);ctx.fillRect(x+w+1,y,2,6);
  }
  if(capture>0){
   const margin=w/15,bw=w-2*margin,by=y+h+4;
   ctx.fillStyle="#14182b";ctx.fillRect(x+margin,by,bw,7);
   ctx.strokeStyle="#e4b476";ctx.lineWidth=.6;ctx.strokeRect(x+margin+.3,by+.3,bw-.6,6.4);
   ctx.fillStyle=color;ctx.fillRect(x+margin+1,by+1,Math.max(0,bw-2)*capture,5);
  }
  ctx.restore();
 }
 const cosmeticMotion=window.matchMedia?.("(prefers-reduced-motion: reduce)");
 function rocket(g,skin,up,steer=0,trail="default",now=performance.now()){
  skin=RocketCosmetics.skin(skin);trail=RocketCosmetics.trail(trail);
  const hull=RocketCosmetics.rockets[skin],effect=RocketCosmetics.trails[RocketCosmetics.trail(trail)];
  const t=cosmeticMotion?.matches?0:now;
  g.save();g.translate(0,.9);g.scale(.525,.6);
  if(up&&!exhaust(g,trail,t)){g.fillStyle=effect.mid;g.fillRect(-3,11,6,15)}
  if(steer){g.fillStyle="#ffbd69";g.fillRect(steer>0?8:-14,-7,6,3)}
  if(rocketState==="ready"){
   // The transform keeps the sprite at 14.4 x 21.6 world pixels.
   // Align the nozzle to the existing animated thrust origin and rotate with the physical body.
   g.imageSmoothingEnabled=false;
   g.drawImage(rockets,hull.spriteX,0,40,60,-13.714,-19.5,27.428,36);
   if(hull.trim){
    // Pixel stripes and insignia sit inside the original silhouette.
    g.fillStyle=hull.trim;g.fillRect(-7,-12,14,2);g.fillRect(-7,-1,14,6);
    g.fillStyle=hull.main;g.fillRect(-7,4,14,2);g.fillRect(-1,-2,2,7);g.fillRect(-3,0,6,2);
    for(const x of [-11,8])g.fillRect(x,8,3,5);
   }
  }else{
   // Minimal compatibility fallback only while the image loads or if the asset fails.
   g.fillStyle=hull.main;g.fillRect(-6,-10,12,20);g.fillStyle="#e7edf4";g.beginPath();g.moveTo(0,-19);g.lineTo(7,-8);g.lineTo(-7,-8);g.closePath();g.fill();
  }
  g.restore();
 }
 window.RocketRender={create,dimensions,platform,rocket,spriteState,previewBackground,drawDigits};
})();