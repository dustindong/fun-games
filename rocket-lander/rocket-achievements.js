// Shared by solo, local practice and online play. Only personal captures count.
function rocketAchievements($){
 const key="rocket-lander-achievements-v1";
 const goals=[
  ["First contact","Capture a platform","total",1],
  ["Soft touch","Earn a perfect solo capture","perfect",1],
  ["Explorer","Capture in 3 different arenas","arenas",3],
  ["High five","Score 5 in one solo flight","best",5],
  ["Veteran","Capture 25 platforms","total",25]
 ];
 const count=n=>Number.isSafeInteger(n)&&n>0?n:0;
 function read(){
  try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}
 }
 const data={total:0,best:0,perfect:0,arenas:[]};
 function merge(saved){
  for(const k of ["total","perfect","best"])data[k]=Math.max(data[k],count(saved[k]));
  data.arenas=RocketArenas.ids.filter(id=>data.arenas.includes(id)||Array.isArray(saved.arenas)&&saved.arenas.includes(id));
 }
 merge(read());
 const progress=k=>k==="arenas"?data.arenas.length:data[k];
 const node=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el};
 const panel=node("details"),summary=node("summary"),list=node("div"),note=node("p","Progress saves in this browser across solo and multiplayer.");
 panel.className="flight-log";list.className="medal-list";note.className="cosmetic-note";
 panel.append(summary,list,note);($("cosmetic-panel")||$("player-customization")).append(panel);
 const medals=goals.map(([title,goal,k,n])=>{
  const row=node("div"),badge=node("span"),copy=node("div"),meter=node("span");
  badge.className="medal";badge.setAttribute("aria-hidden","true");
  copy.append(node("strong",title),node("small",goal));
  row.append(badge,copy,meter);list.append(row);
  return {k,n,row,badge,meter};
 });
 function refresh(){
  let completed=0;
  for(const {k,n,row,badge,meter} of medals){
   const ok=progress(k)>=n;if(ok)completed++;
   row.classList.toggle("earned",ok);badge.textContent=ok?"★":"◇";
   meter.textContent=ok?"Complete":progress(k)+" / "+n;
  }
  summary.textContent="Achievements · "+completed+" / "+medals.length;
 }
 function capture(arena,score=0,perfect=false){
  merge(read());
  data.total++;data.best=Math.max(data.best,score);
  if(perfect)data.perfect=1;
  if(!data.arenas.includes(arena))data.arenas.push(arena);
  try{localStorage.setItem(key,JSON.stringify(data))}catch{note.textContent="Storage unavailable. Progress lasts for this session."}
  refresh();
 }
 window.addEventListener("storage",e=>{if(e.key===key){merge(read());refresh()}});
 refresh();
 return {capture};
}
