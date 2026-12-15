/* Cosmetic catalog. Never used to determine rocket collision shape or thrust force. */
const RocketCosmetics=(()=>{
 // Existing IDs retain saved color choices; every hull now shares the Classic design.
 const rockets={"retro":{"name":"Classic · Red","main":"#ee4634","spriteX":0},"classic":{"name":"Classic · Blue","main":"#398ae8","spriteX":40},"green":{"name":"Classic · Green","main":"#50d557","spriteX":80},"comet":{"name":"Classic · Orange","main":"#ff9b43","spriteX":120},"star":{"name":"Classic · Purple","main":"#a66ae9","spriteX":160},"mint":{"name":"Classic · Teal","main":"#39d0c5","spriteX":200},"pink":{"name":"Classic · Pink","main":"#ef85b5","spriteX":240},"gold":{"name":"Classic · Gold","main":"#f7d04c","spriteX":280},"white":{"name":"Classic · White","main":"#e8e8e0","spriteX":320},"black":{"name":"Classic · Black","main":"#686b83","spriteX":360}};
 Object.assign(rockets,{
  eclipse:{name:"Eclipse",main:"#f4bdff",trim:"#9329dd",spriteX:360},
  reef:{name:"Coral Reef",main:"#7ffff3",trim:"#ed534d",spriteX:200},
  royal:{name:"Royal Star",main:"#ffda72",trim:"#ff9237",spriteX:160}
 });
 const trails={
  aurora:{name:"Aurora",core:"#dffff8",mid:"#65ffd3",tip:"#5962ef"},
  ember:{name:"Solar Flare",core:"#fff9cc",mid:"#ffac56",tip:"#ff375e"},
  default:{name:"Classic",core:"#fff5b5",mid:"#ffad32",tip:"#e94723"},
  plasma:{name:"Plasma",core:"#e1ffff",mid:"#49d6ff",tip:"#168cff"},
  ion:{name:"Ion",core:"#d8ffff",mid:"#39dcff",tip:"#168bdf"},
  crystal:{name:"Crystal",core:"#f4d4ff",mid:"#c665ff",tip:"#8d38f2"},
  rainbow:{name:"Rainbow",core:"#fff6b0",mid:"#ff6aac",tip:"#4edaff"},
  fire:{name:"Fire",core:"#fff9ce",mid:"#ffb52d",tip:"#ff4c27"},
  neon:{name:"Neon",core:"#fce2ff",mid:"#ec73ff",tip:"#b861ff"}
 };
 const skinIds=Object.keys(rockets),trailIds=Object.keys(trails),motion=window.matchMedia?.("(prefers-reduced-motion: reduce)");
 const DEFAULT_SKIN="retro",DEFAULT_TRAIL="default";
 const skin=id=>skinIds.includes(id)?id:DEFAULT_SKIN,trail=id=>trailIds.includes(id)?id:DEFAULT_TRAIL;
 function particle(id,original,t=0){id=trail(id);return id==="default"?trails.default.mid:id==="rainbow"?["#ff7878","#f5cf5c","#79e5b5","#62d9e7","#c4a4ff"][Math.floor(t/55)%5]:trails[id].mid}
 const skinName=id=>rockets[skin(id)].name;
 function preview(canvas,skinId,trailId,now=performance.now()){
  if(!canvas||!canvas.isConnected)return;
  const reduced=!!motion?.matches;
  skinId=skin(skinId);trailId=trail(trailId);
  const key=[skinId,trailId,RocketRender.spriteState()].join(":");
  if(canvas.dataset.previewKey===key&&(reduced||now-Number(canvas.dataset.previewAt||0)<80))return;
  if(!canvas.getClientRects().length)return;
  if(canvas.dataset.previewKey!==key){const caption=canvas.parentElement?.querySelector("figcaption"),label=skinName(skinId)+" + "+trails[trailId].name;if(caption&&caption.textContent!==label)caption.textContent=label;const alt="Preview: "+label;if(canvas.getAttribute("aria-label")!==alt)canvas.setAttribute("aria-label",alt)}
  canvas.dataset.previewKey=key;canvas.dataset.previewAt=String(now);
  const g=canvas.getContext("2d");if(!g)return;
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,canvas.width,canvas.height);
  RocketRender.previewBackground(g,canvas.width,canvas.height);
  g.save();g.translate(canvas.width/2,canvas.height*.30);g.scale(10/3,10/3);
  RocketRender.rocket(g,skinId,true,0,trailId,reduced?0:now);
  g.restore();
 }
 return {rockets,trails,skinIds,trailIds,DEFAULT_SKIN,DEFAULT_TRAIL,skin,trail,particle,preview};
})();
