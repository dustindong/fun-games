/* Peer transport and local prediction; host remains authoritative. */
function rocketPeerTransport(connections,perf){
 const LOW=2048,HIGH=4096,HARD=16384;
 function backlog(c){return Math.max(c?.dataChannel?.bufferedAmount||0,(c?.bufferSize||0)*1024)}
 function send(c,m){if(!c?.open)return false;try{c.send(m);perf.packet(m);return true}catch{return false}}
 function broadcast(m){
  const now=performance.now();let packet=null;
  for(const c of connections.values()){
   if(!c.joined||!c.open)continue;
   const n=backlog(c);
   const q=c.snapshotFlow||(c.snapshotFlow={level:0,last:0,skipped:0,sent:0,peak:0,healthySince:0});
   q.peak=Math.max(q.peak,n);
   if(n>=HIGH){q.level=n>=HARD?2:Math.max(1,q.level);q.healthySince=0;q.skipped++;continue}
   if(n<=LOW){if(!q.healthySince)q.healthySince=now;if(now-q.healthySince>=1000)q.level=0}
   else q.healthySince=0;
   const interval=q.level===2?120:q.level===1?60:0;
   if(now-q.last<interval){q.skipped++;continue}
   // Never encode skipped states. The next successful packet after pressure uses an independent keyframe.
   if(q.needsKeyframe&&c.makeWireEncoder){c.wireEncoder=c.makeWireEncoder();q.needsKeyframe=false}
   if(q.skipped!==q.skippedAtSend&&c.makeWireEncoder)c.wireEncoder=c.makeWireEncoder();
   const payload=c.wireEncoder?c.wireEncoder.pack(m):(packet||(packet=RocketWire.pack(m)));
   if(send(c,payload)){q.last=now;q.sent++;q.skippedAtSend=q.skipped}else{q.needsKeyframe=true;q.skipped++}
  }
 }
 function health(){let limited=0,peak=0;for(const c of connections.values()){if(!c.joined||!c.open)continue;if(c.snapshotFlow?.level||backlog(c)>=HIGH)limited++;peak=Math.max(peak,backlog(c))}return {limited,peak}}
 return {send,broadcast,health,backlog};
}
function rocketClientPrediction(E){
 const clock=rocketStepClock(E.STEP);
 let predictor=null,prior=null,correction={x:0,y:0,a:0},history=[];
 function reset(){predictor=null;prior=null;clock.reset();correction={x:0,y:0,a:0};history=[]}
 function record(now,k){const last=history.at(-1);if(!last||["left","right","up"].some(key=>last.k[key]!==k[key]))history.push({time:now,k});while(history.length>1&&history[1].time<now-1000)history.shift()}
 function inputAt(t){for(let i=history.length-1;i>=0;i--)if(history[i].time<=t)return history[i].k;return {}}
 function reconcile(q,old,target,now,settings,gravity,boost,rtt){
  if(q.dead){predictor=null;prior=null;clock.reset();return}
  const before=predictor&&old&&!old.dead?predictor.pose():null;
  if(!predictor){predictor=E.predictor(settings.arena);clock.reset()}
  predictor.reset(q,target,gravity,boost);
  const replay=Math.min(180,Math.max(0,rtt??0)),steps=Math.round(replay/(E.STEP*1000));
  for(let i=0;i<steps;i++)predictor.tick(inputAt(now-(steps-i)*E.STEP*1000));
  const after=predictor.pose();prior=after;
  const arena=RocketArenas.get(settings.arena),span=arena.right-arena.left;
  const dx=before?((before.x+correction.x-after.x+span/2)%span+span)%span-span/2:0,dy=before?before.y+correction.y-after.y:0,da=before?Math.atan2(Math.sin(before.a+correction.a-after.a),Math.cos(before.a+correction.a-after.a)):0;
  correction=Math.hypot(dx,dy)>30||Math.abs(da)>.8?{x:0,y:0,a:0}:{x:dx,y:dy,a:da};
 }
 function advance(dt,k){if(!predictor)return;clock.advance(dt,()=>{prior=predictor.pose();predictor.tick(k)});const decay=Math.exp(-dt*18);correction.x*=decay;correction.y*=decay;correction.a*=decay}
 function pose(arena){if(!predictor)return null;const current=predictor.pose(),p=prior?rocketRenderPose(prior,current,clock.alpha,arena):current;return {x:RocketArenas.wrap(p.x+correction.x,arena),y:p.y+correction.y,a:p.a+correction.a}}
 return {reset,record,reconcile,advance,pose,get active(){return !!predictor}};
}

// Arrival variation is measured against simulation time, not inferred packet loss.
function rocketSnapshotStats(step){
 let last=null,index=0,count=0,maxGap=0;
 const variation=new Float64Array(120);
 function reset(){last=null;index=0;count=0;maxGap=0}
 function record(frame,now){
  if(!Number.isFinite(frame)||!Number.isFinite(now))return;
  if(last&&frame<=last.frame)return;
  if(last){const gap=Math.max(0,now-last.now);variation[index]=Math.abs(gap-(frame-last.frame)*step*1000);index=(index+1)%variation.length;count=Math.min(count+1,variation.length);maxGap=Math.max(maxGap,gap)}
  last={frame,now}
 }
 function summary(now){
  const sorted=Array.from(variation.subarray(0,count)).sort((a,b)=>a-b);
  return {samples:count,jitter:count?sorted[Math.ceil(count*.95)-1]:null,maxGap,age:last?Math.max(0,now-last.now):null}
 }
 return {reset,record,summary};
}
