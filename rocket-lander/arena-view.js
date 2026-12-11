(function(){
 const main=document.querySelector("main"),btn=document.getElementById("fullscreen"),rank=document.getElementById("toggle-ranks"),arena=document.querySelector(".arena-layout");
 if(btn&&main){
  const active=()=>document.fullscreenElement===main||document.body.classList.contains("focus-mode");
  const label=()=>{btn.textContent=active()?"Exit full screen":"Full screen";btn.setAttribute("aria-pressed",String(active()))};
  btn.addEventListener("click",async()=>{
   if(document.fullscreenElement===main){await document.exitFullscreen()}
   else if(document.body.classList.contains("focus-mode"))document.body.classList.remove("focus-mode");
   else if(main.requestFullscreen){try{await main.requestFullscreen()}catch{document.body.classList.add("focus-mode")}}
   else document.body.classList.add("focus-mode");
   label();document.getElementById("field")?.focus();
  });
  document.addEventListener("fullscreenchange",label);
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&document.body.classList.contains("focus-mode")){document.body.classList.remove("focus-mode");label()}});
 }
 if(rank&&arena)rank.addEventListener("click",()=>{const hidden=arena.classList.toggle("hide-ranks");rank.textContent=hidden?"Show leaderboard":"Hide leaderboard";rank.setAttribute("aria-expanded",String(!hidden));document.getElementById("field")?.focus()});
})();