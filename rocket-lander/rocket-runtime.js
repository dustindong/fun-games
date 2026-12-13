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
