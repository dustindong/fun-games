/* Cosmetic catalog. Never used to determine rocket collision shape or thrust force. */
const RocketCosmetics=(()=>{
 const retro={
  retro:{name:"Retro",main:"#f16b50",body:"#f4e3ca",mark:"checker"},
  mint:{name:"Mint",main:"#40b9b5",body:"#e8dfc6",mark:"stripe"},
  comet:{name:"Comet",main:"#ff9b43",body:"#fff1d7",mark:"stripe"},
  star:{name:"Star",main:"#a68af8",body:"#6548af",mark:"star"}
 };
 const trails={
  default:{name:"Default",core:"#e1ffff",mid:"#49d6ff",tip:"#168cff"},
  plasma:{name:"Plasma",core:"#f4d4ff",mid:"#c665ff",tip:"#8d38f2"},
  ion:{name:"Ion",core:"#d8ffff",mid:"#39dcff",tip:"#168bdf"},
  crystal:{name:"Crystal",core:"#e0faff",mid:"#94e6ff",tip:"#729bff"},
  rainbow:{name:"Rainbow",core:"#fff6b0",mid:"#ff6aac",tip:"#4edaff"},
  fire:{name:"Fire",core:"#fff9ce",mid:"#ffb52d",tip:"#ff4c27"},
  neon:{name:"Neon",core:"#fce2ff",mid:"#ec73ff",tip:"#b861ff"}
 };
 const skinIds=["classic","delta",...Object.keys(retro)],trailIds=Object.keys(trails),motion=window.matchMedia?.("(prefers-reduced-motion: reduce)");
 const DEFAULT_SKIN="retro",DEFAULT_TRAIL="rainbow";
 const skin=id=>skinIds.includes(id)?id:DEFAULT_SKIN,trail=id=>trailIds.includes(id)?id:DEFAULT_TRAIL;
 function particle(id,original,t=0){id=trail(id);return id==="default"?trails.default.mid:id==="rainbow"?["#ff7878","#f5cf5c","#79e5b5","#62d9e7","#c4a4ff"][Math.floor(t/55)%5]:trails[id].mid}
 function preview(canvas,color,skinId,trailId,now=performance.now()){
  if(!canvas||!canvas.isConnected||!canvas.getClientRects().length)return;
  const reduced=!!motion?.matches;
  const key=[color,skinId,trailId,RocketRender.spriteState()].join(":");
  if(canvas.dataset.previewKey===key&&(reduced||now-Number(canvas.dataset.previewAt||0)<80))return;
  canvas.dataset.previewKey=key;canvas.dataset.previewAt=String(now);
  const g=canvas.getContext("2d");if(!g)return;
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,canvas.width,canvas.height);
  g.fillStyle="#0b1525";g.fillRect(0,0,canvas.width,canvas.height);
  g.fillStyle="#49617d";for(let i=0;i<13;i++)g.fillRect((17+i*53)%canvas.width,(9+i*29)%canvas.height,1.5,1.5);
  g.save();g.translate(canvas.width/2,canvas.height*.30);g.scale(10/3,10/3);
  RocketRender.rocket(g,color,skin(skinId),true,0,trail(trailId),reduced?0:now);
  g.restore();
 }
 return {retro,trails,skinIds,trailIds,DEFAULT_SKIN,DEFAULT_TRAIL,skin,trail,particle,preview};
})();
