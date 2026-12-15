(function(){
 const main=document.querySelector("main"),btn=document.getElementById("fullscreen"),rank=document.getElementById("toggle-ranks"),arena=document.querySelector(".arena-layout");
 if(btn&&main){
  const quick=main.querySelector(".deck-size");
  const active=()=>document.fullscreenElement===main||document.body.classList.contains("focus-mode");
  const label=()=>{btn.textContent=active()?"Exit full screen":"Full screen";btn.setAttribute("aria-pressed",String(active()));
   if(quick){quick.textContent=active()?"×":"⛶";quick.title=btn.textContent;quick.setAttribute("aria-label",btn.textContent);quick.setAttribute("aria-pressed",String(active()))}
  };
  quick?.addEventListener("click",()=>btn.click());
  const frame=()=>{label();main.scrollTop=0;document.getElementById("field")?.focus({preventScroll:true})};
  btn.addEventListener("click",async()=>{
   if(document.fullscreenElement===main){await document.exitFullscreen()}
   else if(document.body.classList.contains("focus-mode"))document.body.classList.remove("focus-mode");
   else if(main.requestFullscreen){try{await main.requestFullscreen()}catch{document.body.classList.add("focus-mode")}}
   else document.body.classList.add("focus-mode");
   frame();
  });
  document.addEventListener("fullscreenchange",frame);
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&document.body.classList.contains("focus-mode")){document.body.classList.remove("focus-mode");label()}});
 }
 // Keep the arena in view when the keyboard closes, the device turns or the lobby ends.
 const deck=main?.querySelector(".deck"),game=document.getElementById("game");
 const compact=matchMedia("(orientation:landscape) and (any-pointer:coarse), (orientation:landscape) and (max-width:799px), (max-height:540px)");
 const align=()=>{
  main.classList.toggle("short-deck",compact.matches);
  if(!deck||game&&!game.classList.contains("in-round"))return;
  if(matchMedia("(any-pointer:coarse), (max-height:540px)").matches)
   requestAnimationFrame(()=>deck.scrollIntoView({block:"nearest",behavior:"instant"}));
 };
 compact.addEventListener("change",align);
 align();
 if(game)new MutationObserver(align).observe(game,{attributes:true,attributeFilter:["data-phase"]});
 matchMedia("(orientation: landscape)").addEventListener("change",align);
 if(rank&&arena)rank.addEventListener("click",()=>{const hidden=arena.classList.toggle("hide-ranks");rank.textContent=hidden?"Show leaderboard":"Hide leaderboard";rank.setAttribute("aria-expanded",String(!hidden));document.getElementById("field")?.focus()});
})();
