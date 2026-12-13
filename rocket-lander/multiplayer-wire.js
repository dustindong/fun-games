/* Self-contained compact snapshots: no dependency on earlier packets.
   Fixed field order is versioned by the room protocol. Preserve all values exactly. */
const RocketWire=(()=>{
 const playerKeys="id name color skin trailStyle team ready longest eliminated eliminatedAt protected x y a vx vy av score crashes contacts dead respawn up reason".split(" ");
 const stateKeys="frame target event gravity boost spectators settings overtime reason seq round matchPhase remainingMs results".split(" ");
 function pack(m){if(m.t!=="state")return m;return {t:"s",d:stateKeys.map(k=>m[k]),p:m.players.map(p=>playerKeys.map(k=>p[k]))}}
 function unpack(m){if(m?.t!=="s")return m;if(!Array.isArray(m.d)||m.d.length!==stateKeys.length||!Array.isArray(m.p)||m.p.length>8||m.p.some(p=>!Array.isArray(p)||p.length!==playerKeys.length))return null;
  const s={t:"state"};stateKeys.forEach((k,i)=>s[k]=m.d[i]);s.players=m.p.map(row=>Object.fromEntries(playerKeys.map((k,i)=>[k,row[i]])));return s}
 return {pack,unpack};
})();
// Buffer remote poses on simulation time; leave local prediction and authoritative state untouched.
function rocketRemoteBuffer(step){
 let samples=[],offset=null,cursor=null;
 function reset(){samples=[];offset=null;cursor=null}
 function push(s,now){if(samples.length&&s.frame<=samples.at(-1).frame)return;
  const time=s.frame*step*1000,observed=now-time;
  offset=offset===null?observed:Math.min(observed,offset+.25);
  samples.push({frame:s.frame,time,players:new Map(s.players.map(p=>[p.id,p]))});
  if(samples.length>12)samples.shift();
 }
 function sample(now){if(!samples.length)return null;
  const target=now-offset-85;cursor=cursor===null?target:Math.max(cursor,target);
  const time=Math.min(cursor,samples.at(-1).time);
  while(samples.length>2&&samples[1].time<=time)samples.shift();
  const a=samples[0],b=samples[1]||a,t=a===b?1:Math.max(0,Math.min(1,(time-a.time)/(b.time-a.time)));
  return {pose(id,latest,arena){const p=a.players.get(id),q=b.players.get(id);if(!p||!q||p.dead||q.dead||latest.dead||p.crashes!==latest.crashes||q.crashes!==latest.crashes)return latest;
   const span=arena.right-arena.left,dx=((q.x-p.x+span/2)%span+span)%span-span/2;
   return Math.hypot(dx,q.y-p.y)>150?latest:rocketRenderPose(p,q,t,arena)}};
 }
 return {reset,push,sample};
}
