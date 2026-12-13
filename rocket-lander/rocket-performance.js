/* Optional local instrumentation. No telemetry, network requests or persistent logs. */
function rocketPerformance(stage,mode,defaultEnabled=false){
 let enabled=defaultEnabled||new URLSearchParams(location.search).get("debug")==="1",panel=null,last=null,lastReport=0,capture=false,lastCapture=null,packets=0,bytes=0,slow=0,count=0,index=0;
 const frames=new Float64Array(180),work={simulation:0,render:0,ui:0,network:0},peak={...work};
 function reset(){last=null;lastReport=0;count=0;index=0;slow=0;packets=0;bytes=0;capture=false;lastCapture=null;for(const k of Object.keys(work)){work[k]=peak[k]=0}}
 function toggle(value=!enabled){enabled=value;reset();if(enabled&&!panel){panel=document.createElement("div");panel.className="rocket-perf";panel.setAttribute("aria-label","Performance diagnostics");stage.append(panel)}if(panel){panel.hidden=!enabled;if(enabled)panel.textContent="Collecting frame timings…"}}
 function begin(now){if(!enabled)return;if(last!==null){const dt=now-last;if(dt>0&&dt<1000){frames[index]=dt;index=(index+1)%frames.length;count=Math.min(count+1,frames.length);if(dt>20)slow++;if(capture){lastCapture=dt;capture=false}}else reset()}last=now}
 function mark(){return enabled?performance.now():0}
 function endSection(key,t){if(enabled&&Object.hasOwn(work,key)){const ms=Math.max(0,performance.now()-t);work[key]+=ms}}
 function packet(message){if(enabled){packets++;try{bytes+=message instanceof ArrayBuffer||ArrayBuffer.isView(message)?message.byteLength:new TextEncoder().encode(JSON.stringify(message)).length}catch{}}}
 function finish(now,ping=null,arrival=null){if(!enabled)return;for(const k of Object.keys(work)){peak[k]=Math.max(peak[k],work[k]);work[k]=0}if(!lastReport)lastReport=now;if(now-lastReport<500||!count)return;
  if(typeof arrival==="function")arrival=arrival();
  const sorted=Array.from(frames.subarray(0,count)).sort((a,b)=>a-b),avg=sorted.reduce((a,b)=>a+b,0)/count,p95=sorted[Math.ceil(count*.95)-1],elapsed=Math.max(.001,(now-lastReport)/1000);
  panel.textContent=[mode.toUpperCase()+" / F2 to hide",Math.round(1000/avg)+" FPS · "+avg.toFixed(1)+" ms avg · "+p95.toFixed(1)+" ms p95",">20 ms: "+slow+" since enabled", "CPU peaks / sim "+peak.simulation.toFixed(1)+" · draw "+peak.render.toFixed(1)+" · UI "+peak.ui.toFixed(1)+" ms", mode==="multiplayer"||mode==="stress lab"?"Net CPU "+peak.network.toFixed(1)+" ms · "+Math.round(packets/elapsed)+" msg/s · ~"+(bytes/elapsed/1024).toFixed(1)+" KB/s · "+(ping===null?"ping —":Math.round(ping)+(mode==="stress lab"?" ms simulated RTT":" ms ping")):"",arrival?.samples?"Snapshot jitter p95 "+arrival.jitter.toFixed(1)+" ms · age "+arrival.age.toFixed(1)+" ms · longest gap "+arrival.maxGap.toFixed(1)+" ms":"",lastCapture===null?"Capture: —":"Frame after capture: "+lastCapture.toFixed(1)+" ms"].filter(Boolean).join("\n");
  packets=bytes=0;lastReport=now;for(const k of Object.keys(work))peak[k]=0;
 }
 window.addEventListener("keydown",e=>{if(e.key==="F2"&&!e.repeat){e.preventDefault();toggle()}});
 if(enabled)toggle(true);
 return {begin,mark,endSection,packet,finish,reset,capture(){if(enabled)capture=true},get enabled(){return enabled}};
}
