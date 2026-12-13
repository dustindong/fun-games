(function game(){
 if(!globalThis.Box2D){document.getElementById("status").textContent="Physics library could not load. Refresh to try again.";return}
 const {get:$,text:setText}=rocketDOM();
 const {W,H,FLOOR,STEP,LAND_SPEED,MAX_TILT,WAIT,HALF_H,make,step}=engine(),render=RocketRender.create($("field"),W,H,FLOOR),g=render.ctx;
 const keys=new Set(),pointers=new Map(),map={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up"};
 const audio=rocketAudio($("sound-toggle"));
 let skin=RocketCosmetics.DEFAULT_SKIN,trail=RocketCosmetics.DEFAULT_TRAIL;
 try{skin=RocketCosmetics.skin(localStorage.getItem("rocket-solo-skin"));trail=RocketCosmetics.trail(localStorage.getItem("rocket-solo-trail"))}catch{}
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
 function start(){clear();arenaId=RocketArenas.valid($("arena-select").value);readBest();s=make(Math.random,arenaId);$("arena-description").textContent=s.arena.description;particles=[];fade.clear();lastScene="";mode="play";resetClock();hide();$("field").focus();hud()}
 function pause(){if(mode==="play"){mode="paused";resetClock();clear();show("Paused","Ready when you are.","Resume")}else if(mode==="paused"){mode="play";hide();resetClock();$("field").focus()}}
 function action(){if(mode==="paused")pause();else start()}
 function save(){if(s.score>best){best=s.score;storage?.save(bestKey(),best)}}
 function hud(){
 const speed=Math.hypot(s.vx,s.vy),left=s.old?Math.max(0,s.old.expires-s.t):0;
 setText("score",s.score.toLocaleString());setText("best",best.toLocaleString());setText("speed",Math.round(speed));setText("angle",Math.round(Math.abs(s.a)*180/Math.PI)+"°");setText("timer",s.old?left.toFixed(1)+"s":"—");
 $("speed").classList.toggle("safe",speed<=LAND_SPEED);$("speed").classList.toggle("danger",speed>LAND_SPEED);$("angle").classList.toggle("safe",Math.abs(s.a)<=MAX_TILT);$("timer").classList.toggle("danger",!!s.old&&left<1);
 setText("status",mode==="crashed"?"FLIGHT ENDED":s.old?"PLATFORM FADING — KEEP CONTACT TO SCORE":s.award|| (s.rest==="floor"?"LIFT OFF TO THE LANDING PLATFORM":"LAND ON THE LANDING PLATFORM"));
 $("pause").disabled=!(mode==="play"||mode==="paused");setText("pause",mode==="paused"?"Resume":"Pause");
 }
 function spark(x,y,n,color){for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,v=30+Math.random()*100;particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:.5+Math.random()*.4,max:.9,color,r:2+Math.random()*2})}}
 function update(dt){
 if(mode==="play"){
 const oldScore=s.score,old=s.target;step(s,rocketControls(keys,pointers),dt);
 if(s.score!==oldScore){perf.capture();fade.start(old);audio.score();save()}
 if(s.thrust&&Math.random()<.5){const dx=-Math.sin(s.a),dy=Math.cos(s.a);particles.push({x:s.x+dx*10.5,y:s.y+dy*10.5,vx:s.vx+dx*45+(Math.random()-.5)*10,vy:s.vy+dy*45,life:.22,max:.22,color:RocketCosmetics.particle(trail,"#ffa65c",performance.now()),r:.7+Math.random()*.7})}
 if(s.state==="crashed"){mode="crashed";clear();audio.explosion();save();spark(s.x,s.y,48,"#ff9b65");show("Crash landing",s.reason+" Score: "+s.score.toLocaleString()+". Press R or tap Try again to restart.","Try again")}
 }
 if(mode!=="paused"){fade.update(dt);for(const p of particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=20*dt}compactRocketItems(particles)}
 }
 function platform(p,used){
 if(!p)return;const left=used?Math.max(0,p.expires-s.t):WAIT;RocketRender.platform(g,p,used?"#f4be36":"#79e5b5",used?1-left/WAIT:0);
 }
 function draw(alpha=1){
 const staticScene=mode==="paused"||mode==="crashed"&&!particles.length&&!fade.active;
 const key=staticScene?[mode,arenaId,s.x,s.y,s.a,s.target.x,s.target.y,s.score,skin,trail].join(":"):"";
 if(key&&lastScene===key&&!render.needsRefresh(arenaId))return;
 if(!render.prepare(arenaId))return;lastScene=key;
 fade.draw(g);if(s.old)platform(s.old,true);else platform(s.target,false);
 for(const p of particles){g.globalAlpha=Math.min(1,p.life/p.max);g.fillStyle=p.color;g.fillRect(Math.round(p.x-p.r*.5),Math.round(p.y-p.r*.5),Math.max(1,Math.round(p.r)),Math.max(1,Math.round(p.r)))}g.globalAlpha=1;
 const pose=mode==="play"?rocketRenderPose(before,s,alpha,s.arena):s;
 if(mode!=="crashed"&&pose.y<0){rocketAltitude(g,W,[{x:pose.x,y:pose.y,vy:s.vy,color:"#79e5b5",own:true}]);}else if(mode!=="crashed"){const span=s.arena.right-s.arena.left;for(const dx of pose.x<s.arena.left+18?[0,span]:pose.x>s.arena.right-18?[0,-span]:[0]){g.save();g.translate(pose.x+dx,pose.y);g.rotate(pose.a);
 RocketRender.rocket(g,skin,mode==="play"&&s.thrust,mode==="play"?(s.right?-1:s.left?1:0):0,trail);g.restore()}}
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