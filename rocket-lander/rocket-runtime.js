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
function rocketFrameClock(step,maxSteps=6){
 let last=null,acc=0;
 return {reset(){last=null;acc=0},tick(now,update){
  if(last===null){last=now;return 1}
  const elapsed=Math.max(0,(now-last)/1000);last=now;
  acc=Math.min(acc+elapsed,step*maxSteps);
  while(acc+1e-9>=step){update(step);acc=Math.max(0,acc-step)}
  return Math.min(1,acc/step);
 }};
}
