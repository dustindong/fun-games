/* Local diagnostic harness, not an online game mode. */
(function(){
 const $=id=>document.getElementById(id);
 if(!globalThis.Box2D){$("status").textContent="Physics library did not load. Refresh and try again.";$("start").disabled=true;return}
 const E=multiplayerEngine(),arena=RocketArenas.get("classic"),clock=rocketStepClock(E.STEP),client=rocketClientPrediction(E),arrival=rocketSnapshotStats(E.STEP),remote=rocketRemoteBuffer(E.STEP),decoder=rocketSnapshotDecoder(),P=rocketPhysics();
 const renderer=RocketRender.create($("field"),E.W,E.H,E.FLOOR),g=renderer.ctx,fx=rocketEffects(),fade=rocketPlatformFade(),perf=rocketPerformance($("field").parentElement,"stress lab",true);
 let world=null,running=false,generation=0,start=0,last=0,lastSend=0,lastReport=0,queue=[],sequence=0,delivered=0,sent=0,bytes=0,baselineBytes=0,encoders=[],landingUntil=0,landingSetups=0,frames=[],cpu=[],lastDue=0,delay=80,jitter=15,players=8,mode="classic",random,prior=new Map(),guestOld=null,guestState=null,lastSnapshot=null;
 function seeded(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
 function pilot(p,i,frame){const phase=(frame+i*17)%240,angle=p.a||0;
  return {up:phase<155&&(p.y>-180||Math.cos(angle)<0),left:angle>.45||phase>175&&phase<190&&i%2===0,right:angle<-.45||phase>175&&phase<190&&i%2===1};
 }
 function setControls(disabled){for(const id of ["players","mode","delay","jitter","start"])$(id).disabled=disabled;$("stop").disabled=!disabled}
 function stop(reason="Completed"){
  if(!running)return;running=false;generation++;setControls(false);
  const elapsed=Math.max(0,(last-start)/1000),sorted=frames.slice().sort((a,b)=>a-b),avg=frames.length?frames.reduce((a,b)=>a+b,0)/frames.length:0;
  const percentile=(a,p)=>a.length?a[Math.ceil(a.length*p)-1]:0;
  const cp=cpu.slice().sort((a,b)=>a-b),net=arrival.summary(last),s=E.snapshot(world),scores=s.players.reduce((sum,p)=>sum+p.score,0),crashes=s.players.reduce((sum,p)=>sum+p.crashes,0);
  $("status").textContent=reason+" — "+elapsed.toFixed(1)+" seconds.";
  $("report").textContent=[
   players+" players · "+mode+" · simulated RTT "+delay+" ms · delay variation ±"+jitter+" ms",
   "Animation callbacks: "+frames.length+" · average "+(avg?Math.round(1000/avg):"—")+" FPS",
   "Frame intervals: p95 "+percentile(sorted,.95).toFixed(2)+" ms · max "+(sorted.at(-1)||0).toFixed(2)+" ms · >20 ms: "+frames.filter(x=>x>20).length,
   "Instrumented CPU work: p95 "+percentile(cp,.95).toFixed(2)+" ms · max "+(cp.at(-1)||0).toFixed(2)+" ms",
   "Physics steps: "+s.frame+" · scores: "+scores+" · crashes: "+crashes,
   "Simulated outbound messages: "+sent+" · JSON payload: "+(bytes/1024).toFixed(1)+" KiB · guest snapshots delivered: "+delivered,
   "Uncompressed JSON baseline: "+(baselineBytes/1024).toFixed(1)+" KiB · reduction: "+(baselineBytes?Math.round((1-bytes/baselineBytes)*100):0)+"% · scripted landing setups: "+landingSetups,
   "Guest snapshot jitter p95: "+(net.samples?net.jitter.toFixed(1)+" ms":"—")+" · longest gap: "+net.maxGap.toFixed(1)+" ms",
   "Local stress test only; not measured online latency or GPU frame presentation."
  ].join("\n");
  queue.length=0;
 }
 function run(){
  if(running)return;players=Number($("players").value);mode=$("mode").value;delay=Number($("delay").value);jitter=Number($("jitter").value);
  random=seeded(15485863);world=E.make(seeded(104729),mode,"classic");
  for(let i=0;i<players;i++)E.add(world,"bot"+i,"Bot "+(i+1),E.colors[i],RocketCosmetics.skinIds[i%RocketCosmetics.skinIds.length],i%2,RocketCosmetics.trailIds[i%RocketCosmetics.trailIds.length]);
  clock.reset();client.reset();arrival.reset();remote.reset();decoder.reset();perf.reset();encoders=Array.from({length:players-1},()=>rocketSnapshotEncoder());landingUntil=landingSetups=baselineBytes=0;fx.clear();fade.clear();prior.clear();queue=[];frames=[];cpu=[];sequence=delivered=sent=bytes=0;guestOld=guestState=lastSnapshot=null;
  start=last=lastSend=lastReport=performance.now();lastDue=start;running=true;setControls(true);$("report").textContent="Collecting a 30-second sample…";$("status").textContent="Running — keep this tab visible.";const token=++generation;requestAnimationFrame(now=>frame(now,token))
 }
 function frame(now,token){
  if(!running||token!==generation)return;const dt=Math.min(.1,Math.max(0,(now-last)/1000)),raw=now-last;last=now;if(raw>0)frames.push(raw);
  perf.begin(now);let t=performance.now(),mark=perf.mark();
  clock.advance(dt,()=>{prior.clear();const bot=world.players.get("bot0");if(world.frame%300===0&&bot.body&&!bot.dead){const x=world.target.x,y=world.target.y-P.HALF_H-1;bot.body.SetPositionAndAngle(new P.V(x/P.SCALE,y/P.SCALE),0);bot.body.SetLinearVelocity(new P.V(0,0));bot.body.SetAngularVelocity(0);bot.body.SetAwake(true);bot.x=x;bot.y=y;bot.a=bot.vx=bot.vy=0;landingUntil=world.frame+120;landingSetups++}let i=0;for(const p of world.players.values()){prior.set(p.id,{x:p.x,y:p.y,a:p.a});const k=i++===0&&world.frame<landingUntil?{}:pilot(p,i-1,world.frame);E.input(world,p.id,k)}E.step(world)});
  perf.endSection("simulation",mark);mark=perf.mark();
  if(now-lastSend>=30){
   lastSend=now;const s={...E.snapshot(world),seq:++sequence,settings:{arena:"classic",mode},matchPhase:"playing",round:1,remainingMs:Math.max(0,30000-(now-start)),spectators:[],results:[],overtime:false,reason:""};
   const packed=rocketPackSnapshot(s),base=JSON.stringify(s).length;let encoded="";for(let i=0;i<encoders.length;i++){const {message,commit}=encoders[i].prepare(packed),wire=JSON.stringify(message);commit();if(i===0)encoded=wire;sent++;bytes+=wire.length;baselineBytes+=base;perf.packet(message)}
   const due=Math.max(lastDue,now+Math.max(0,delay/2+(random()*2-1)*jitter));lastDue=due;queue.push({due,encoded});
  }
  while(queue.length&&queue[0].due<=now){
   const wire=JSON.parse(queue.shift().encoded),next=decoder.decode(wire);if(!next)continue;remote.push(next,now);guestOld=guestState;guestState=next;delivered++;arrival.record(next.frame,now);perf.packet(wire);
   const q=next.players[0];client.reconcile(q,guestOld?.players[0],next.target,now,next.settings,next.gravity,next.boost,delay);
  }
  const p0=world.players.get("bot0"),k=world.frame<landingUntil?{}:pilot(p0,0,world.frame);client.record(now,k);client.advance(dt,k);client.pose(arena);const view=remote.sample(now,arena);if(view&&guestState)for(const p of guestState.players)view.pose(p);
  perf.endSection("network",mark);mark=perf.mark();
  const s=E.snapshot(world);if(lastSnapshot){
   if(s.target.id!==lastSnapshot.target.id){fade.start(lastSnapshot.target);perf.capture()}
   for(let i=0;i<s.players.length;i++){const p=s.players[i],old=lastSnapshot.players[i];if(p.crashes>old.crashes)fx.burst(p,false);if(p.score>old.score)fx.point(p)}
  }lastSnapshot=s;fx.update(dt);fade.update(dt);
  if(renderer.prepare("classic")){
   fade.draw(g);const cap=s.players.reduce((best,p)=>p.contacts>(best?.contacts||0)?p:best,null);RocketRender.platform(g,s.target,cap?.color||"#79e5b5",(cap?.contacts||0)/E.CONTACT);
   const high=[];for(const p of s.players){if(p.dead)continue;const old=prior.get(p.id),pose=old?rocketRenderPose(old,p,clock.alpha,arena):p;if(pose.y<0){high.push({x:pose.x,y:pose.y,vy:p.vy,color:p.color,name:p.name});continue}
    if(p.up)fx.trail(p.id,pose.x,pose.y,pose.a,p.color,p.vx,p.vy,now,p.trailStyle);
    for(const dx of pose.x<18?[0,960]:pose.x>942?[0,-960]:[0]){g.save();g.translate(pose.x+dx,pose.y);g.rotate(pose.a);RocketRender.rocket(g,p.skin,p.up,0,p.trailStyle,now);g.restore()}
    g.font="600 11px sans-serif";g.textAlign="center";g.fillStyle=p.color;g.fillText(p.name,pose.x,Math.max(18,pose.y-16))
   }fx.draw(g);rocketAltitude(g,E.W,high)
  }
  perf.endSection("render",mark);mark=perf.mark();
  if(now-lastReport>=500){lastReport=now;$("status").textContent="Running — "+Math.max(0,30-(now-start)/1000).toFixed(1)+" seconds left · "+s.players.filter(p=>!p.dead).length+" rockets active"}
  perf.endSection("ui",mark);cpu.push(performance.now()-t);perf.finish(now,delay,()=>arrival.summary(now));
  if(now-start>=30000)stop();else requestAnimationFrame(next=>frame(next,token))
 }
 $("start").addEventListener("click",run);$("stop").addEventListener("click",()=>stop("Stopped early"));
 document.addEventListener("visibilitychange",()=>{if(document.hidden)stop("Interrupted — tab hidden; rerun for a valid 30-second sample")});
 renderer.prepare("classic");
})();
