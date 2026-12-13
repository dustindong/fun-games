function rocketAudio(button){
 const key="rocket-sound-muted";let muted=false,ctx=null,master=null,loop=null,filter=null,volume=null,noise=null,scoreBuffer=null,resuming=false,level=0,frequency=0;
 try{muted=localStorage.getItem(key)==="1"}catch{}
 const Audio=window.AudioContext||window.webkitAudioContext;
 function label(){if(!button)return;button.disabled=!Audio;button.textContent=!Audio?"Sound unavailable":muted?"Sound off":"Sound on";button.setAttribute("aria-pressed",String(!muted&&!!Audio))}
 function makeNoise(){
  const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),data=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  return buffer;
 }
 function makeScore(){
  const rate=ctx.sampleRate,buffer=ctx.createBuffer(1,Math.ceil(rate*.27),rate),data=buffer.getChannelData(0);
  for(const [freq,delay,length] of [[660,0,.12],[880,.09,.16]]){const start=Math.round(delay*rate),end=Math.min(data.length,start+Math.round(length*rate));for(let i=start;i<end;i++){const t=(i-start)/rate,amp=t<.012?.001*Math.pow(180,t/.012):.18*Math.pow(.001/.18,(t-.012)/(length-.012));data[i]+=Math.sin(2*Math.PI*freq*t)*amp}}
  return buffer;
 }
 function init(){
  if(ctx||!Audio)return;
  try{
   ctx=new Audio();master=ctx.createGain();master.gain.value=muted?0:.4;master.connect(ctx.destination);
   noise=makeNoise();try{scoreBuffer=makeScore()}catch{}loop=ctx.createBufferSource();loop.buffer=noise;loop.loop=true;
   filter=ctx.createBiquadFilter();filter.type="lowpass";filter.frequency.value=500;filter.Q.value=.6;
   volume=ctx.createGain();volume.gain.value=0;loop.connect(filter);filter.connect(volume);volume.connect(master);loop.start();
  }catch{try{ctx?.close()?.catch(()=>{})}catch{}ctx=null;master=null;loop=null;filter=null;volume=null;noise=null;scoreBuffer=null}
 }
 function unlock(){
  if(muted||!Audio)return;
  init();if(ctx?.state==="suspended"&&!resuming){resuming=true;ctx.resume().catch(()=>{}).finally(()=>{resuming=false})}
 }
 function move(up=false,steer=false){
  const next=muted||document.hidden?0:up?.19:steer?.075:0,hz=up?650:1500;
  if(!ctx||!volume||!filter)return;
  if(next!==level){level=next;volume.gain.setTargetAtTime(level,ctx.currentTime,.025)}
  if(hz!==frequency){frequency=hz;filter.frequency.setTargetAtTime(hz,ctx.currentTime,.025)}
 }
 function stop(){move(false,false)}
 function explosion(strength=1){
  if(muted||document.hidden||ctx?.state!=="running"||!noise)return;
  const t=ctx.currentTime,amp=Math.max(0,Math.min(1,strength)),source=ctx.createBufferSource(),low=ctx.createBiquadFilter(),gain=ctx.createGain();
  source.buffer=noise;low.type="lowpass";low.frequency.setValueAtTime(1700,t);low.frequency.exponentialRampToValueAtTime(95,t+.4);
  gain.gain.setValueAtTime(.42*amp+.001,t);gain.gain.exponentialRampToValueAtTime(.001,t+.48);
  source.connect(low);low.connect(gain);gain.connect(master);source.start(t);source.stop(t+.5);
  const bass=ctx.createOscillator(),bassGain=ctx.createGain();bass.type="sine";bass.frequency.setValueAtTime(105,t);bass.frequency.exponentialRampToValueAtTime(35,t+.28);
  bassGain.gain.setValueAtTime(.25*amp+.001,t);bassGain.gain.exponentialRampToValueAtTime(.001,t+.3);
  bass.connect(bassGain);bassGain.connect(master);bass.start(t);bass.stop(t+.32);
  source.onended=()=>{source.disconnect();low.disconnect();gain.disconnect()};bass.onended=()=>{bass.disconnect();bassGain.disconnect()};
 }
 function tone(freq=660,delay=0,length=.1){
  if(muted||document.hidden||ctx?.state!=="running")return;
  const t=ctx.currentTime+delay,o=ctx.createOscillator(),g=ctx.createGain();o.type="sine";o.frequency.value=freq;g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.18,t+.012);g.gain.exponentialRampToValueAtTime(.001,t+length);o.connect(g);g.connect(master);o.start(t);o.stop(t+length+.01);o.onended=()=>{o.disconnect();g.disconnect()};
 }
 function score(){if(muted||document.hidden||ctx?.state!=="running")return;if(!scoreBuffer){tone(660,0,.12);tone(880,.09,.16);return}const source=ctx.createBufferSource();source.buffer=scoreBuffer;source.connect(master);source.onended=()=>source.disconnect();source.start()}
 function countdown(last=false){tone(last?880:440,0,.12)}
 function victory(){[523,659,784,1047].forEach((f,i)=>tone(f,i*.13,.22))}
 function toggle(){
  muted=!muted;try{localStorage.setItem(key,muted?"1":"0")}catch{}
  if(!muted)unlock();else stop();
  if(master&&ctx)master.gain.setTargetAtTime(muted?0:.4,ctx.currentTime,.02);
  label();
 }
 button?.addEventListener("click",toggle);
 window.addEventListener("keydown",unlock,{capture:true});window.addEventListener("pointerdown",unlock,{capture:true});
 window.addEventListener("blur",stop);document.addEventListener("visibilitychange",()=>{if(document.hidden)stop()});
 label();return {move,stop,explosion,unlock,score,countdown,victory};
}
