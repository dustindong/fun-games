/* Small shared helpers for hot loops; no game state or timing changes. */
function rocketDOM(){
 const cache=new Map();
 function get(id){if(!cache.has(id))cache.set(id,document.getElementById(id));return cache.get(id)}
 function text(id,value){const node=get(id),next=String(value);if(node.textContent!==next&&!(typeof RocketArcadeHUD!=="undefined"&&RocketArcadeHUD.set(node,next)))node.textContent=next}
 return {get,text};
}
function rocketControls(keys,pointers){
 const k={left:keys.has("left"),right:keys.has("right"),up:keys.has("up")};
 for(const key of pointers.values())if(Object.hasOwn(k,key))k[key]=true;
 return k;
}
function compactRocketItems(items,limit=Infinity){
 let write=0;
 for(let i=0;i<items.length;i++)if(items[i].life>0)items[write++]=items[i];
 items.length=write;
 if(write>limit){const start=write-limit;for(let i=0;i<limit;i++)items[i]=items[start+i];items.length=limit}
}

// Render between consecutive simulation poses without changing the fixed 60 Hz physics.
// Shortest-path interpolation also keeps rotations and horizontal wrapping continuous.
function rocketRenderPose(before,after,alpha,arena){
 const t=Math.max(0,Math.min(1,alpha)),span=arena.right-arena.left;
 const dx=((after.x-before.x+span/2)%span+span)%span-span/2;
 const da=Math.atan2(Math.sin(after.a-before.a),Math.cos(after.a-before.a));
 return {x:RocketArenas.wrap(before.x+dx*t,arena),y:before.y+(after.y-before.y)*t,a:before.a+da*t};
}
// Same bounded fixed-step accumulator for solo, host and client prediction.
function rocketStepClock(step,maxSteps=6){
 let acc=0;
 return {reset(){acc=0},get alpha(){return Math.min(1,acc/step)},advance(dt,update,active=()=>true){
  acc=Math.min(acc+Math.max(0,dt),step*maxSteps);
  while(acc+1e-9>=step&&active()){update(step);acc=Math.max(0,acc-step)}
  return Math.min(1,acc/step);
 }};
}
function rocketFrameClock(step,maxSteps=6){
 const fixed=rocketStepClock(step,maxSteps);let last=null;
 return {reset(){last=null;fixed.reset()},tick(now,update){
  if(last===null){last=now;return 1}
  const elapsed=Math.max(0,(now-last)/1000);last=now;return fixed.advance(elapsed,update);
 }};
}
// Visual-only capture transition: at most one translucent pad, no new physics body.
function rocketPlatformFade(){
 const motion=window.matchMedia?.("(prefers-reduced-motion: reduce)");
 let pad=null,age=0;
 return {get active(){return !!pad},start(p){pad=p&&!motion?.matches?{x:p.x,y:p.y,w:p.w}:null;age=0},clear(){pad=null;age=0},
  update(dt){if(pad&&(age+=Math.max(0,dt))>=.18)pad=null},
  draw(g){if(!pad)return;const t=age/.18;g.save();g.globalAlpha*=.55*(1-t)*(1-t);g.translate(0,5*t);RocketRender.platform(g,pad,"#79e5b5");g.restore()}
 };
}
// Write personal bests outside the scoring frame; retain the latest pending value per arena.
function rocketBestStorage(storage){
 const pending=new Map();let scheduled=false;
 function flush(){scheduled=false;for(const [key,value] of pending){try{storage.setItem(key,String(Math.max(value,Number(storage.getItem(key))||0)))}catch{}}pending.clear()}
 function read(key){let saved=0;try{saved=Number(storage.getItem(key))||0}catch{}return Math.max(saved,pending.get(key)||0)}
 function save(key,value){pending.set(key,Math.max(value,pending.get(key)||0));if(scheduled)return;scheduled=true;if(typeof window.requestIdleCallback==="function")window.requestIdleCallback(flush,{timeout:1500});else window.setTimeout(flush,250)}
 window.addEventListener("pagehide",flush);
 document.addEventListener("visibilitychange",()=>{if(document.hidden)flush()});
 return {read,save};
}
