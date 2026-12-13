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
 // Binary deltas retain JSON keyframes and uncommon fields.
 const numeric=[1,5,6,7,8,9,10,11,12,13,15],flags=[0,2,4,14,16],scales=[1,100,100,10000,1000,1000,10000,1,1,1,1000];
 function binaryEncode(m){
  if(m?.t!=="sd")return m;
  const rows=m.p,header=new TextEncoder().encode(JSON.stringify([m.d,rows.map(row=>[row[3],row[17]])]));
  if(header.length>65535)return m;
  const values=rows.map(row=>numeric.map((k,i)=>Math.round(row[k]*scales[i])));
  if(rows.some((row,j)=>numeric.some((k,i)=>typeof row[k]!=="number"||!Number.isFinite(row[k])||values[j][i]<-2147483648||values[j][i]>2147483647||Math.abs(values[j][i]/scales[i]-row[k])>1e-9)||flags.some(k=>typeof row[k]!=="boolean")))return m;
  const out=[82,54,rows.length,header.length&255,header.length>>8];
  for(const b of header)out.push(b);
  for(let j=0;j<rows.length;j++){out.push(flags.reduce((n,k,i)=>n|(rows[j][k]?1<<i:0),0));for(const v of values[j]){let u=((v<<1)^(v>>31))>>>0;while(u>=128){out.push((u&127)|128);u>>>=7}out.push(u)}}
  return Uint8Array.from(out).buffer;
 }
 function binaryDecode(m){
  if(!(m instanceof ArrayBuffer)&&!ArrayBuffer.isView(m))return m;
  try{
   const b=m instanceof ArrayBuffer?new Uint8Array(m):new Uint8Array(m.buffer,m.byteOffset,m.byteLength);
   if(b.length<5||b[0]!==82||b[1]!==54||b[2]>8)return null;
   const len=b[3]+256*b[4];let p=5+len;if(p>b.length)return null;
   const [d,tail]=JSON.parse(new TextDecoder().decode(b.subarray(5,p)));if(!Array.isArray(tail)||tail.length!==b[2]||tail.some(t=>!Array.isArray(t)||t.length!==2))return null;
   const rows=[];
   for(let j=0;j<b[2];j++){if(p>=b.length)return null;const row=Array(18),mask=b[p++];flags.forEach((k,i)=>row[k]=!!(mask&(1<<i)));for(let i=0;i<numeric.length;i++){let u=0,done=false;for(let shift=0;shift<=28;shift+=7){if(p>=b.length)return null;const v=b[p++];if(shift===28&&(v&240))return null;u|=(v&127)<<shift;if(!(v&128)){done=true;break}}if(!done)return null;row[numeric[i]]=((u>>>1)^-(u&1))/scales[i]}[row[3],row[17]]=tail[j];rows.push(row)}
   return p===b.length?{t:"sd",d,p:rows}:null;
  }catch{return null}
 }
 function binaryEncoder(){const e=streamEncoder();return {pack:m=>binaryEncode(e.pack(m))}}
 function binaryDecoder(){const d=streamDecoder();return {unpack:m=>d.unpack(binaryDecode(m))}}
 function safeEncoder(){let signature="",generation=0;const e=binaryEncoder();return {pack(m){
  const full=pack(m);if(full.t!=="s")return full;
  const sig=JSON.stringify(full.p.map(row=>row.slice(0,6)));
  if(sig!==signature){signature=sig;generation++}
  const packet=e.pack(m);
  if(packet instanceof ArrayBuffer){const out=new Uint8Array(packet.byteLength+5);out[0]=88;new DataView(out.buffer).setUint32(1,generation);out.set(new Uint8Array(packet),5);return out.buffer}
  return {...packet,g:generation};
 }}}
 function safeDecoder(){let generation=null;const d=binaryDecoder();return {unpack(m){
  if(m instanceof ArrayBuffer||ArrayBuffer.isView(m)){
   const b=m instanceof ArrayBuffer?new Uint8Array(m):new Uint8Array(m.buffer,m.byteOffset,m.byteLength);
   if(b[0]!==88)return d.unpack(m);
   if(b.length<10||new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(1)!==generation)return null;
   return d.unpack(b.subarray(5));
  }
  if(m?.t==="s"&&Number.isInteger(m.g)){const state=d.unpack(m);if(state)generation=m.g;return state}
  if(m?.t==="sd"&&Number.isInteger(m.g)&&m.g!==generation)return null;
  return d.unpack(m);
 }}}
 return {pack,unpack,streamEncoder,streamDecoder,binaryEncoder,binaryDecoder,safeEncoder,safeDecoder,version:"binary-8"};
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
  return {held:cursor>=samples.at(-1).time,pose(id,latest,arena){const p=a.players.get(id),q=b.players.get(id);if(!p||!q||p.dead||q.dead||latest.dead||p.crashes!==latest.crashes||q.crashes!==latest.crashes)return latest;
   const span=arena.right-arena.left,dx=((q.x-p.x+span/2)%span+span)%span-span/2;
   return Math.hypot(dx,q.y-p.y)>150?latest:rocketRenderPose(p,q,t,arena)}};
 }
 return {reset,push,sample,get delay(){return buffer}};
}
