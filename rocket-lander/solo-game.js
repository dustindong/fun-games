(function game(){
 if(!globalThis.Box2D){document.getElementById("status").textContent="Physics library could not load. Refresh to try again.";return}
 const {get:$,text:setText}=rocketDOM();
 const {W,H,FLOOR,STEP,WAIT,make,step}=engine(),render=RocketRender.create($("field"),W,H,FLOOR),g=render.ctx;
 const keys=new Set(),pointers=new Map(),map={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up"};
 const log=rocketAchievements($),fx=rocketEffects();
 const motion=window.matchMedia?.("(prefers-reduced-motion: reduce)");
 const audio=rocketAudio($("sound-toggle"));
 let skin=RocketCosmetics.DEFAULT_SKIN,trail=RocketCosmetics.DEFAULT_TRAIL;
 try{skin=RocketCosmetics.skin(localStorage.getItem("rocket-solo-skin"));trail=RocketCosmetics.trail(localStorage.getItem("rocket-solo-trail"))}catch{}
 if(!log.owned(skin))skin=RocketCosmetics.DEFAULT_SKIN;
 if(!log.owned(trail))trail=RocketCosmetics.DEFAULT_TRAIL;
 $("skin-select").value=skin;$("trail-select").value=trail;
 function updateCosmetics(){skin=RocketCosmetics.skin($("skin-select").value);trail=RocketCosmetics.trail($("trail-select").value);try{localStorage.setItem("rocket-solo-skin",skin);localStorage.setItem("rocket-solo-trail",trail)}catch{}RocketCosmetics.preview($("rocket-preview"),skin,trail)}
 let arenaId="classic",s=make(),mode="play",best=0,particles=[],lastHud=-Infinity,hudScore=-1,hudMode="";
 const clock=rocketFrameClock(STEP),fade=rocketPlatformFade(),perf=rocketPerformance($("field").parentElement,"solo");
 let lastScene="";
 let storage=null;try{storage=rocketBestStorage(localStorage)}catch{}let before={x:s.x,y:s.y,a:s.a};
 function resetClock(){clock.reset();before={x:s.x,y:s.y,a:s.a}}
 function bestKey(){return "rocket-platform-count-best-v1"+(arenaId==="classic"?"":"-"+arenaId)}
 function readBest(){best=storage?.read(bestKey())||0}
 readBest();
 function show(title,copy,button){$("overlay").hidden=false;$("headline").textContent=title;$("message").textContent=copy;$("action").textContent=button}
 function hide(){$("overlay").hidden=true}
 function clear(){audio.stop();keys.clear();pointers.clear();document.querySelectorAll("[data-key]").forEach(b=>b.classList.remove("held"))}
 function start(){clear();arenaId=RocketArenas.valid($("arena-select").value);readBest();s=make(Math.random,arenaId);$("arena-description").textContent=s.arena.description;particles=[];fx.clear();fade.clear();lastScene="";mode="play";resetClock();hide();$("field").focus();hud()}
 function pause(){if(mode==="play"){mode="paused";resetClock();clear();show("Paused","Ready when you are.","Resume")}else if(mode==="paused"){mode="play";hide();resetClock();$("field").focus()}}
 function action(){if(mode==="paused")pause();else start()}
 function save(){if(s.score>best){best=s.score;storage?.save(bestKey(),best)}}
 function hud(){
  const {vertical,drift,tilt}=RocketLanding.limit;
  const capture=s.contacts>0,holding=capture&&s.rest==="platform";
  const impact=mode==="crashed"?s.impact:s;
  const {vx,vy,a}=impact;
  setText("score",s.score.toLocaleString());setText("best",best.toLocaleString());
  setText("vertical-label",Math.abs(vy)<.5?"Vertical":vy>0?"↓ Descent":"↑ Climb");
  setText("drift-label",Math.abs(vx)<.5?"Drift":vx>0?"→ Drift":"← Drift");
  setText("speed",Math.round(Math.abs(vy)));setText("drift",Math.round(Math.abs(vx)));
  setText("angle",Math.round(Math.abs(a)*180/Math.PI)+"°");
  const complete=!capture&&s.t<s.awardUntil;
  setText("capture-label",complete?"Secured":capture&&!holding?"Paused":"Capture");
  setText("timer",complete?"100%":Math.floor(s.contacts*STEP/WAIT*100)+"%");
  $("speed").classList.toggle("danger",Math.abs(vy)>vertical);
  $("drift").classList.toggle("danger",Math.abs(vx)>drift);
  $("angle").classList.toggle("danger",Math.abs(a)>tilt);
  $("timer").classList.toggle("safe",holding||complete);
  setText("status",mode==="crashed"?"FLIGHT ENDED":mode==="paused"?"PAUSED":
   capture?(holding?"HOLD CONTACT TO SCORE":"CAPTURE PAUSED · RETURN TO THE PAD"):
   s.t<s.awardUntil?s.award:s.rest==="floor"?"LIFT OFF TO THE LANDING PLATFORM":"LAND ON THE PLATFORM");
  $("pause").disabled=!(mode==="play"||mode==="paused");setText("pause",mode==="paused"?"Resume":"Pause");
 }
 function spark(x,y,n,color){for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,v=30+Math.random()*100;particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:.5+Math.random()*.4,max:.9,color,r:2+Math.random()*2})}}
 function update(dt){
 if(mode==="play"){
 const oldScore=s.score,old=s.target;step(s,rocketControls(keys,pointers),dt);
 if(s.touchdown&&s.state==="playing")fx.touchdown(s.touchdown.x,s.touchdown.y,s.touchdown.speed);
 if(s.score!==oldScore){
  perf.capture();fade.start(old);audio.score();save();
  fx.point({x:old.x,y:old.y-20,color:s.perfectAward?"#ffdb8d":"#83efd1"},1,s.perfectAward);
  log.capture(arenaId,s.score,s.perfectAward);
 }
 if(s.thrust&&!motion?.matches&&Math.random()<.5){const dx=-Math.sin(s.a),dy=Math.cos(s.a);particles.push({x:s.x+dx*10.5,y:s.y+dy*10.5,vx:s.vx+dx*45+(Math.random()-.5)*10,vy:s.vy+dy*45,life:.22,max:.22,color:RocketCosmetics.particle(trail,"#ffa65c",performance.now()),r:.7+Math.random()*.7})}
 if(s.state==="crashed"){mode="crashed";clear();audio.explosion();save();if(!motion?.matches)spark(s.x,s.y,48,"#ff9b65");show("Crash landing",s.reason+" · Score "+s.score.toLocaleString()+"\nPress R or tap Try again to restart.","Try again")}
 }
 if(mode!=="paused"){fx.update(dt);fade.update(dt);for(const p of particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=20*dt}compactRocketItems(particles)}
 }
 function draw(alpha=1){
 const staticScene=mode==="paused"||mode==="crashed"&&!particles.length&&!fade.active;
 const key=staticScene?[mode,arenaId,s.x,s.y,s.a,s.target.x,s.target.y,s.score,skin,trail].join(":"):"";
 if(key&&lastScene===key&&!render.needsRefresh(arenaId))return;
 if(!render.prepare(arenaId))return;lastScene=key;
 fade.draw(g);RocketRender.platform(g,s.target,s.rest==="platform"?"#83efd1":"#ffcb79",s.contacts*STEP/WAIT);
 for(const p of particles){g.globalAlpha=Math.min(1,p.life/p.max);g.fillStyle=p.color;g.fillRect(Math.round(p.x-p.r*.5),Math.round(p.y-p.r*.5),Math.max(1,Math.round(p.r)),Math.max(1,Math.round(p.r)))}g.globalAlpha=1;
 const pose=mode==="play"?rocketRenderPose(before,s,alpha,s.arena):s;
 if(mode!=="crashed"&&pose.y<0){rocketAltitude(g,W,[{x:pose.x,y:pose.y,vy:s.vy,color:"#79e5b5",own:true}]);}else if(mode!=="crashed"){const span=s.arena.right-s.arena.left;for(const dx of pose.x<s.arena.left+18?[0,span]:pose.x>s.arena.right-18?[0,-span]:[0]){g.save();g.translate(pose.x+dx,pose.y);g.rotate(pose.a);
 RocketRender.rocket(g,skin,mode==="play"&&s.thrust,mode==="play"?(s.right?-1:s.left?1:0):0,trail);g.restore()}}
 fx.draw(g);
 if(mode==="play"&&s.rest!=="platform"&&s.rest!=="floor")RocketLanding.guide(g,s,s.target,s.arena,pose);
 }
 function frame(t){
  perf.begin(t);let m=perf.mark();
  const alpha=clock.tick(t,dt=>{before={x:s.x,y:s.y,a:s.a};update(dt)});perf.endSection("simulation",m);
  m=perf.mark();draw(alpha);perf.endSection("render",m);
  m=perf.mark();if(t-lastHud>=50||hudScore!==s.score||hudMode!==mode){hud();lastHud=t;hudScore=s.score;hudMode=mode}
  if($("cosmetic-panel").open)RocketCosmetics.preview($("rocket-preview"),skin,trail,t);
  audio.music(mode==="play"?"match":mode==="paused"?"lobby":"");audio.move(mode==="play"&&s.thrust,mode==="play"&&(s.left||s.right));perf.endSection("ui",m);perf.finish(t);requestAnimationFrame(frame)
 }
 addEventListener("keydown",e=>{if(e.altKey||e.ctrlKey||e.metaKey||["SELECT","INPUT","TEXTAREA"].includes(e.target?.tagName))return;if(mode==="crashed"&&e.key.toLowerCase()==="r"&&!e.repeat){e.preventDefault();start();return}if(!Object.hasOwn(map,e.key))return;e.preventDefault();if(mode==="play")keys.add(map[e.key])});
 addEventListener("keyup",e=>{if(Object.hasOwn(map,e.key))keys.delete(map[e.key])});
 addEventListener("blur",()=>{clear();if(mode==="play"&&s.rest!=="floor")pause()});document.addEventListener("visibilitychange",()=>{if(document.hidden&&mode==="play"&&s.rest!=="floor")pause()});
 for(const b of document.querySelectorAll("[data-key]")){b.addEventListener("pointerdown",e=>{e.preventDefault();if(mode==="crashed"&&b.dataset.key==="up")start();if(mode!=="play")return;b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,b.dataset.key);b.classList.add("held")});for(const event of ["pointerup","pointercancel","lostpointercapture"])b.addEventListener(event,e=>{pointers.delete(e.pointerId);if(![...pointers.values()].includes(b.dataset.key))b.classList.remove("held")})}
 $("skin-select").addEventListener("change",updateCosmetics);$("trail-select").addEventListener("change",updateCosmetics);$("arena-select").addEventListener("change",start);$("action").addEventListener("click",action);$("pause").addEventListener("click",pause);$("restart").addEventListener("click",start);start();draw();requestAnimationFrame(frame);
})();
