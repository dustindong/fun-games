/* Self-contained compact snapshots: no dependency on earlier packets.
   Fixed field order is versioned by the room protocol. Quantize only visual/physics pose fields; keep packets independently decodable. */
const RocketWire=(()=>{
 const playerKeys="id name color skin trailStyle team ready longest eliminated eliminatedAt protected x y a vx vy av score crashes contacts dead respawn up reason".split(" ");
 const stateKeys="frame target event gravity boost spectators settings overtime reason seq round matchPhase remainingMs results".split(" ");
 const precision={x:100,y:100,a:10000,vx:1000,vy:1000,av:10000,respawn:1000};
 function pack(m){if(m.t!=="state")return m;return {t:"s",d:stateKeys.map(k=>m[k]),p:m.players.map(p=>playerKeys.map(k=>{const v=p[k],scale=precision[k];return scale&&Number.isFinite(v)?Math.round(v*scale)/scale:v}))}}
 function unpack(m){if(m?.t!=="s")return m;if(!Array.isArray(m.d)||m.d.length!==stateKeys.length||!Array.isArray(m.p)||m.p.length>8||m.p.some(p=>!Array.isArray(p)||p.length!==playerKeys.length))return null;
  const s={t:"state"};stateKeys.forEach((k,i)=>s[k]=m.d[i]);s.players=m.p.map(row=>Object.fromEntries(playerKeys.map((k,i)=>[k,row[i]])));return s}
 // Reliable ordered links may reuse metadata, with periodic independent keyframes.
 function streamEncoder(){let signature="",count=0;return {pack(m){
  const full=pack(m);if(full.t!=="s")return full;
  const meta=full.p.map(row=>row.slice(0,6)),sig=JSON.stringify(meta);
  if(sig!==signature||count++%30===0){signature=sig;return full}
  return {t:"sd",d:full.d,p:full.p.map(row=>row.slice(6))};
 }}}
 function streamDecoder(){let meta=null;return {unpack(m){
  if(m?.t==="s"){const state=unpack(m);if(state)meta=m.p.map(row=>row.slice(0,6));return state}
  if(m?.t!=="sd")return unpack(m);
  if(!meta||!Array.isArray(m.p)||m.p.length!==meta.length||m.p.some(row=>!Array.isArray(row)||row.length!==playerKeys.length-6))return null;
  return unpack({t:"s",d:m.d,p:m.p.map((row,i)=>meta[i].concat(row))});
 }}}
 return {pack,unpack,streamEncoder,streamDecoder,version:"metadata-5"};
})();
// Buffer remote poses on simulation time; leave local prediction and authoritative state untouched.
function rocketRemoteBuffer(step){
 let samples=[],offset=null,cursor=null,lastArrival=null,lastTime=null,jitter=0,interval=33,buffer=85;
 function reset(){samples=[];offset=null;cursor=null;lastArrival=null;lastTime=null;jitter=0;interval=33;buffer=85}
 function push(s,now){if(samples.length&&s.frame<=samples.at(-1).frame)return;
  const time=s.frame*step*1000,observed=now-time;
  if(lastArrival!==null){const simGap=time-lastTime,arrivalGap=Math.max(0,now-lastArrival);if(simGap>0&&simGap<250){interval+=.1*(simGap-interval);jitter+=.125*(Math.abs(arrivalGap-simGap)-jitter)}}
  lastArrival=now;lastTime=time;
  const desired=Math.max(65,Math.min(180,interval*2+jitter*3));
  buffer+=(desired-buffer)*(desired>buffer?.25:.025);
  offset=offset===null?observed:Math.min(observed,offset+.25);
  samples.push({frame:s.frame,time,players:new Map(s.players.map(p=>[p.id,p]))});
  if(samples.length>12)samples.shift();
 }
 function sample(now){if(!samples.length)return null;
  const target=now-offset-buffer;cursor=cursor===null?target:Math.max(cursor,target);
  const time=Math.min(cursor,samples.at(-1).time);
  while(samples.length>2&&samples[1].time<=time)samples.shift();
  const a=samples[0],b=samples[1]||a,t=a===b?1:Math.max(0,Math.min(1,(time-a.time)/(b.time-a.time)));
  return {pose(id,latest,arena){const p=a.players.get(id),q=b.players.get(id);if(!p||!q||p.dead||q.dead||latest.dead||p.crashes!==latest.crashes||q.crashes!==latest.crashes)return latest;
   const span=arena.right-arena.left,dx=((q.x-p.x+span/2)%span+span)%span-span/2;
   return Math.hypot(dx,q.y-p.y)>150?latest:rocketRenderPose(p,q,t,arena)}};
 }
 return {reset,push,sample,get delay(){return buffer}};
}
