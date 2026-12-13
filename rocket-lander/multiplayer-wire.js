/* Compact state protocol. Metadata keyframes are reliable and periodically repeated.
   Host simulation retains full precision; only transmitted poses are quantized. */
function rocketPackSnapshot(s){
 const round=(v,n)=>Math.round(v*n)/n;
 const meta=[s.settings,s.spectators,s.players.map(p=>[p.id,p.name,p.color,p.skin,p.trailStyle,p.team])];
 const header=[s.seq,s.frame,s.round,s.matchPhase,Math.round(s.remainingMs),round(s.gravity,10000),round(s.boost,10000),s.overtime,s.reason,s.target.id,round(s.target.x,100),round(s.target.y,100),s.target.w,s.event,s.results];
 const rows=s.players.map(p=>[round(p.x,100),round(p.y,100),round(p.a,10000),round(p.vx,100),round(p.vy,100),round(p.av,10000),p.score,p.crashes,p.contacts,p.longest,p.eliminatedAt,round(p.respawn,1000),(p.ready?1:0)|(p.eliminated?2:0)|(p.protected?4:0)|(p.dead?8:0)|(p.up?16:0),p.reason]);
 return {meta,signature:JSON.stringify(meta),header,rows};
}
function rocketSnapshotEncoder(){
 let signature=null,revision=0,lastKey=-Infinity;
 return {prepare(p){
  const changed=signature!==p.signature,rev=changed?p.header[0]:revision,full=changed||p.header[0]-lastKey>=60;
  const message={t:"s",r:rev,h:p.header,p:p.rows};if(full)message.m=p.meta;
  return {message,commit(){signature=p.signature;revision=rev;if(full)lastKey=p.header[0]}};
 }};
}
function rocketSnapshotDecoder(){
 let meta=null,revision=null,last=-Infinity;
 function reset(){meta=null;revision=null;last=-Infinity}
 function decode(m){
  if(m?.t!=="s"||!Array.isArray(m.h)||m.h.length!==15||!Array.isArray(m.p)||m.p.length>8||!Number.isFinite(m.r))return null;
  const h=m.h;if(!Number.isFinite(h[0])||h[0]<=last||!Number.isFinite(h[1]))return null;
  const next=m.m??(m.r===revision?meta:null);
  if(!Array.isArray(next)||next.length!==3||!next[0]||!Array.isArray(next[1])||!Array.isArray(next[2])||next[2].length!==m.p.length)return null;
  if(next[2].some(x=>!Array.isArray(x)||x.length!==6)||m.p.some(x=>!Array.isArray(x)||x.length!==14||x.slice(0,13).some(v=>!Number.isFinite(v))))return null;
  const players=m.p.map((p,i)=>{const a=next[2][i],f=p[12];return {id:a[0],name:a[1],color:a[2],skin:a[3],trailStyle:a[4],team:a[5],x:p[0],y:p[1],a:p[2],vx:p[3],vy:p[4],av:p[5],score:p[6],crashes:p[7],contacts:p[8],longest:p[9],eliminatedAt:p[10],respawn:p[11],ready:!!(f&1),eliminated:!!(f&2),protected:!!(f&4),dead:!!(f&8),up:!!(f&16),reason:p[13]}});
  meta=next;revision=m.r;last=h[0];
  return {t:"state",seq:h[0],frame:h[1],round:h[2],matchPhase:h[3],remainingMs:h[4],gravity:h[5],boost:h[6],overtime:h[7],reason:h[8],target:{id:h[9],x:h[10],y:h[11],w:h[12]},event:h[13],results:h[14],settings:next[0],spectators:next[1],players};
 }
 return {reset,decode};
}
// Remote-only jitter buffer, approximately four simulation ticks behind the latest state.
// Never extrapolate through collisions; local prediction and authority stay unchanged.
function rocketRemoteBuffer(step){
 const interval=step*1000,history=[];let cursor=null,lastRender=null;
 function reset(){history.length=0;cursor=null;lastRender=null}
 function push(s,now){
  if(history.length&&s.frame<=history.at(-1).frame)return;
  history.push({frame:s.frame,now,players:new Map(s.players.map(p=>[p.id,p]))});
  if(history.length>16)history.shift();
 }
 function sample(now,arena){
  if(!history.length)return null;
  const latest=history.at(-1),target=Math.min(latest.frame,latest.frame+Math.max(0,now-latest.now)/interval-4);
  if(cursor===null)cursor=target;
  else{const dt=Math.max(0,Math.min(100,now-lastRender))/interval;cursor+=dt*Math.max(.85,Math.min(1.15,1+(target-cursor)*.08))}
  cursor=Math.max(history[0].frame,Math.min(latest.frame,cursor));lastRender=now;
  let before=history[0],after=latest;
  for(let i=1;i<history.length;i++)if(history[i].frame>=cursor){before=history[i-1];after=history[i];break}
  const alpha=after.frame===before.frame?1:(cursor-before.frame)/(after.frame-before.frame),span=arena.right-arena.left;
  return {pose(q){const a=before.players.get(q.id),b=after.players.get(q.id);
   if(!a||!b||a.dead||b.dead||a.crashes!==q.crashes||b.crashes!==q.crashes)return q;
   const dx=((b.x-a.x+span/2)%span+span)%span-span/2;
   return Math.hypot(dx,b.y-a.y)>150?q:rocketRenderPose(a,b,alpha,arena);
  },frame:cursor};
 }
 return {reset,push,sample};
}
