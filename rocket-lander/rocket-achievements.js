// Shared by solo, local practice and online play. Only personal captures count.
function rocketAchievements($){
 const key="rocket-lander-achievements-v1";
 const rewards=[
  ["First contact","Capture a platform","total",1,"trail","aurora"],
  ["Soft touch","Earn a perfect solo capture","perfect",1,"skin","eclipse"],
  ["Explorer","Capture in 3 different arenas","arenas",3,"skin","reef"],
  ["High five","Score 5 in one solo flight","best",5,"trail","ember"],
  ["Veteran","Capture 25 platforms","total",25,"skin","royal"]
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
 const owned=id=>rewards.every(([, ,k,n,,item])=>id!==item||progress(k)>=n);
 const node=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el};
 const panel=node("details"),summary=node("summary"),list=node("div"),note=node("p","Progress saves in this browser across solo and multiplayer.");
 panel.className="flight-log";list.className="medal-list";note.className="cosmetic-note";
 panel.append(summary,list,note);($("cosmetic-panel")||$("player-customization")).append(panel);
 const toast=node("div");toast.className="reward-toast";toast.setAttribute("role","status");toast.hidden=true;
 $("field").parentElement.append(toast);
 const medals=rewards.map(([title,goal,k,n,type,id])=>{
  const item=type==="skin"?RocketCosmetics.rockets[id]:RocketCosmetics.trails[id];
  const label=item.name+(type==="skin"?" rocket":" thrust"),option=new Option(item.name,id);
  $(type+"-select").add(option);
  const row=node("div"),badge=node("span"),copy=node("div"),reward=node("b",label);
  badge.className="medal";badge.setAttribute("aria-hidden","true");reward.style.color=item.mid||item.main;
  copy.append(node("strong",title),node("small",goal),reward);
  const meter=node("span");row.append(badge,copy,meter);list.append(row);
  return {id,k,n,option,row,badge,meter,label,name:item.name};
 });
 function refresh(){
  let unlocked=0;
  for(const {id,k,n,option,row,badge,meter,name} of medals){
   const ok=owned(id);if(ok)unlocked++;
   option.disabled=!ok;
   option.text=name+(ok?"":" · Locked");
   row.classList.toggle("earned",ok);badge.textContent=ok?"★":"◇";
   meter.textContent=ok?"Unlocked":Math.min(n,progress(k))+" / "+n;
  }
  summary.textContent="Achievements · "+unlocked+" / "+medals.length;
 }
 let timer;
 function capture(arena,score=0,perfect=false){
  merge(read());
  const locked=medals.filter(m=>!owned(m.id));
  data.total++;data.best=Math.max(data.best,score);
  if(perfect)data.perfect=1;
  if(!data.arenas.includes(arena))data.arenas.push(arena);
  try{localStorage.setItem(key,JSON.stringify(data))}catch{note.textContent="Storage unavailable. Rewards last for this session."}
  refresh();
  const earned=locked.filter(m=>owned(m.id));
  if(earned.length){
   toast.textContent="★ Unlocked · "+earned.map(m=>m.label).join(" + ");
   toast.hidden=false;clearTimeout(timer);timer=setTimeout(()=>toast.hidden=true,3300);
  }
 }
 window.addEventListener("storage",e=>{if(e.key===key){merge(read());refresh()}});
 refresh();
 return {owned,capture};
}
