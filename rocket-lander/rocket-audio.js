function rocketAudio(button){
 const key="rocket-sound-muted";let musicMuted=false,musicVolume=.55,musicBus=null,musicSource=null,musicVoice=null,musicTrack="",wantedTrack="",musicFailedTrack="",musicBuffers=new Map(),musicPending=new Map();let muted=false,ctx=null,master=null,loop=null,filter=null,volume=null,noise=null,scoreBuffer=null,resuming=false,level=0,frequency=0;
 try{muted=localStorage.getItem(key)==="1";musicMuted=localStorage.getItem("rocket-music-muted")==="1";const v=localStorage.getItem("rocket-music-volume");if(v!==null&&Number.isFinite(Number(v)))musicVolume=Math.max(0,Math.min(1,Number(v)))}catch{}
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
   ctx=new Audio();master=ctx.createGain();master.gain.value=muted?0:.4;master.connect(ctx.destination);musicBus=ctx.createGain();musicBus.gain.value=0;musicBus.connect(ctx.destination);
   noise=makeNoise();try{scoreBuffer=makeScore()}catch{}loop=ctx.createBufferSource();loop.buffer=noise;loop.loop=true;
   filter=ctx.createBiquadFilter();filter.type="lowpass";filter.frequency.value=500;filter.Q.value=.6;
   volume=ctx.createGain();volume.gain.value=0;loop.connect(filter);filter.connect(volume);volume.connect(master);loop.start();
  }catch{try{ctx?.close()?.catch(()=>{})}catch{}ctx=null;master=null;loop=null;filter=null;volume=null;noise=null;scoreBuffer=null;musicBus=null;musicSource=null;musicVoice=null;musicTrack="";musicBuffers.clear();musicPending.clear()}
 }
 function unlock(){
  if((muted&&musicMuted)||!Audio)return;
  init();if(ctx&&(ctx.state==="suspended"||ctx.state==="interrupted")&&!resuming){resuming=true;ctx.resume().then(()=>music(wantedTrack)).catch(()=>{}).finally(()=>{resuming=false})}
 }
 // Original cinematic space score: sustained organ-like harmonics, soft keys,
 // evolving strings and a restrained pulse. Render off the real-time audio graph.
 async function renderMusic(track){
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  if(!Offline)throw Error("Offline audio unavailable");
  const rate=22050,bpm=track==="lobby"?72:track==="urgent"?96:80,beat=60/bpm,bar=4*beat,length=Math.round(rate*bar*8),tail=Math.round(rate*3);
  const o=new Offline(2,length+tail,rate),mix=o.createGain();mix.gain.value=.72;mix.connect(o.destination);
  // Quiet stereo reflections; no large impulse-response downloads.
  const wet=o.createGain();wet.gain.value=.20;
  const low=o.createBiquadFilter();low.type="lowpass";low.frequency.value=1900;wet.connect(low);
  for(const [delay,pan,amp] of [[.31,-.72,.58],[.49,.72,.44],[.79,-.36,.29],[1.13,.38,.18],[1.67,0,.10]]){
   const d=o.createDelay(2),g=o.createGain();d.delayTime.value=delay;g.gain.value=amp;low.connect(d);d.connect(g);
   if(o.createStereoPanner){const p=o.createStereoPanner();p.pan.value=pan;g.connect(p);p.connect(mix)}else g.connect(mix);
  }
  const organ=o.createPeriodicWave(new Float32Array(8),new Float32Array([0,1,.20,.31,.09,.13,.04,.06]));
  const strings=o.createPeriodicWave(new Float32Array(7),new Float32Array([0,1,.35,.17,.10,.055,.025]));
  const hz=n=>440*2**((n-69)/12);
  const chords=[
   [38,57,62,64,65],[46,57,60,65,69],[43,55,62,65,69],[36,55,60,62,67],
   [45,57,60,65,72],[43,58,62,65,69],[39,55,62,65,70],[45,55,57,62,64]
  ];
  function voice(n,t,d,amp,kind,pan=0,detune=0){
   const osc=o.createOscillator(),g=o.createGain();osc.frequency.value=hz(n);osc.detune.value=detune;
   if(kind==="organ")osc.setPeriodicWave(organ);else if(kind==="strings")osc.setPeriodicWave(strings);else osc.type="sine";
   const attack=kind==="organ"?.32:kind==="strings"?.65:kind==="bass"?.12:.014;
   const release=kind==="organ"?.75:kind==="strings"?1.1:kind==="bass"?.35:Math.min(.8,d*.45);
   const stop=t+d+release;
   g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+Math.min(attack,d*.5));
   if(kind==="keys")g.gain.exponentialRampToValueAtTime(Math.max(.0001,amp*.24),t+d);
   else g.gain.setValueAtTime(amp*.86,t+d);
   g.gain.linearRampToValueAtTime(0,stop);
   osc.connect(g);
   if(o.createStereoPanner&&pan){const p=o.createStereoPanner();p.pan.value=pan;g.connect(p);p.connect(mix);p.connect(wet)}else{g.connect(mix);g.connect(wet)}
   osc.start(t);osc.stop(stop+.01);
  }
  const urgent=track==="urgent",lobby=track==="lobby";
  for(let i=0;i<chords.length;i++){
   const c=chords[i],t=i*bar, swell=.76+.24*Math.sin(Math.PI*(i+.5)/8);
   voice(c[0],t,bar*.94,.075*swell,"bass");
   voice(c[0]+12,t,bar*.90,.037*swell,"organ");
   for(let j=1;j<c.length;j++){
    voice(c[j],t,bar*.92,(lobby?.035:.046)*swell,"organ",(j-2.5)*.24);
    if(!lobby)voice(c[j]+(j===4?12:0),t+.12,bar*.84,(urgent?.029:.019)*swell,"strings",(j-2.5)*-.33,j%2?3:-3);
   }
   // A sparse, original melodic figure, with a denser rhythmic layer in the final stretch.
   const pattern=i%2===0?[1,3,2,4]:[2,4,1,3];
   for(let j=0;j<4;j++){
    const offset=[0,1.5,2.5,3.5][j]*beat;
    voice(c[pattern[j]]+12,t+offset,beat*(j===0?.92:.65),lobby?.038:.047,"keys",j%2?.24:-.24);
   }
   if(!lobby)for(let j=0;j<(urgent?8:4);j++){
    const spacing=urgent?beat/2:beat;
    voice(c[0]+12,t+j*spacing,spacing*.40,urgent?.033:.019,"keys");
   }
   if(urgent)for(let j=0;j<4;j++)voice(c[0]-12,t+j*beat,beat*.38,.035,"bass");
  }
  const rendered=await o.startRendering(),buffer=o.createBuffer(2,length,rate);
  for(let ch=0;ch<2;ch++){
   const raw=rendered.getChannelData(ch),out=buffer.getChannelData(ch);
   for(let i=0;i<length;i++)out[i]=raw[i]+(i<tail?raw[length+i]:0);
  }
  // Wrap the reverberation tail across the loop and leave room for game sounds.
  let peak=0;for(let ch=0;ch<2;ch++){const a=buffer.getChannelData(ch);for(let i=0;i<a.length;i++)peak=Math.max(peak,Math.abs(a[i]))}
  const gain=peak>0?Math.min(2,.76/peak):1;
  for(let ch=0;ch<2;ch++){const a=buffer.getChannelData(ch);for(let i=0;i<a.length;i++)a[i]*=gain}
  return buffer;
 }
 // Portable PCM fallback: no OfflineAudioContext or optional audio nodes needed.
 async function fallbackMusic(track,context){
  const rate=22050,beat=60/(track==="lobby"?72:track==="urgent"?96:80),bar=4*beat,len=Math.round(rate*bar*8),buffer=context.createBuffer(2,len,rate),left=buffer.getChannelData(0),right=buffer.getChannelData(1);
  const chords=[[38,57,62,64,65],[46,57,60,65,69],[43,55,62,65,69],[36,55,60,62,67],[45,57,60,65,72],[43,58,62,65,69],[39,55,62,65,70],[45,55,57,62,64]];
  function voice(n,start,d,amp,kind,pan){
   const from=Math.round(start*rate),attack=kind==="key"?.018:.45,release=kind==="key"?.55:.85,count=Math.round((d+release)*rate),w=2*Math.PI*440*2**((n-69)/12)/rate;
   const l=Math.sqrt((1-pan)/2),r=Math.sqrt((1+pan)/2);
   for(let j=0;j<count;j++){
    const t=j/rate,env=Math.min(1,t/attack)*Math.max(0,Math.min(1,(d+release-t)/release))*(kind==="key"?Math.exp(-1.7*t):1);
    const phase=w*j,v=(Math.sin(phase)+(kind==="key"?.16:.27)*Math.sin(phase*2)+.11*Math.sin(phase*3))*env*amp;
    const i=(from+j)%len;left[i]+=v*l;right[i]+=v*r;
    if(kind==="key"){left[(i+Math.round(.31*rate))%len]+=v*.13;right[(i+Math.round(.49*rate))%len]+=v*.13}
   }
  }
  for(let i=0;i<8;i++){
   const c=chords[i],t=i*bar;voice(c[0],t,bar,.13,"pad",0);
   for(let j=1;j<c.length;j++)voice(c[j],t,bar*.94,.095,"pad",(j-2.5)*.28);
   for(let j=0;j<4;j++)voice(c[[1,3,2,4][j]]+12,t+j*beat,beat*.7,.09,"key",j%2?.35:-.35);
   if(track!=="lobby")for(let j=0;j<(track==="urgent"?8:4);j++){const spacing=track==="urgent"?beat/2:beat;voice(c[0]+12,t+j*spacing,spacing*.4,.055,"key",0)}
   await new Promise(resolve=>setTimeout(resolve,0));
  }
  let peak=0;for(let i=0;i<len;i++)peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
  if(!Number.isFinite(peak)||peak<.001)throw Error("Empty music buffer");
  const gain=.76/peak;for(let i=0;i<len;i++){left[i]*=gain;right[i]*=gain}return buffer;
 }
 function queueMusic(track){
  if(musicBuffers.has(track)||musicPending.has(track)||musicFailedTrack===track)return;
  const context=ctx,promise=renderMusic(track).then(buffer=>{let peak=0;for(const v of buffer.getChannelData(0))peak=Math.max(peak,Math.abs(v));if(!Number.isFinite(peak)||peak<.001)throw Error("Empty offline music buffer");return buffer}).catch(error=>{console.warn("Rocket Lander: using compatible music renderer",error);return fallbackMusic(track,context)});musicPending.set(track,promise);
  promise.then(buffer=>{if(ctx===context){musicBuffers.set(track,buffer);if(!musicMuted&&!document.hidden&&wantedTrack){if(track==="lobby")queueMusic("match");else if(track==="match")queueMusic("urgent")}}},()=>{if(ctx===context&&wantedTrack===track){musicFailedTrack=track;musicLabel()}}).finally(()=>{if(musicPending.get(track)===promise)musicPending.delete(track);if(ctx===context&&wantedTrack)music(wantedTrack)});
 }
 function retireMusic(seconds=.65){
  if(!musicSource)return;
  const source=musicSource,voice=musicVoice,t=ctx.currentTime;
  musicSource=null;musicVoice=null;musicTrack="";
  try{voice.gain.cancelScheduledValues(t);voice.gain.setTargetAtTime(0,t,Math.max(.01,seconds/4));source.stop(t+seconds);source.onended=()=>{source.disconnect();voice.disconnect()}}catch{try{source.disconnect();voice.disconnect()}catch{}}
 }
 function music(track=""){
  if(wantedTrack!==track)musicFailedTrack="";wantedTrack=track;if(!ctx||!musicBus)return;
  const audible=!!track&&!musicMuted&&!document.hidden&&ctx.state==="running";
  if(audible&&musicTrack!==track&&musicFailedTrack!==track){
   if(!musicBuffers.has(track)){if(!musicPending.has(track)){queueMusic(track);musicLabel()}}
   else{
    let source,voice;
    try{source=ctx.createBufferSource();voice=ctx.createGain();source.buffer=musicBuffers.get(track);source.loop=true;voice.gain.value=0;source.connect(voice);voice.connect(musicBus);source.start();voice.gain.setTargetAtTime(1,ctx.currentTime,.22);retireMusic(.9);musicSource=source;musicVoice=voice;musicTrack=track;musicLabel()}
    catch(error){try{source?.disconnect();voice?.disconnect()}catch{}musicFailedTrack=track;console.warn("Rocket Lander: music playback failed",error);musicLabel()}
   }
  }
  if(!audible)retireMusic(.18);
  const target=audible?musicVolume*.44:0;if(musicBus._target!==target){musicBus._target=target;musicBus.gain.setTargetAtTime(target,ctx.currentTime,.12)}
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
 const mb=document.getElementById("music-toggle"),slider=document.getElementById("music-volume");
 function musicLabel(){if(mb){mb.disabled=!Audio;mb.textContent=!Audio?"Music unavailable":musicMuted?"Music off":wantedTrack&&musicFailedTrack===wantedTrack?"Retry music":wantedTrack&&!musicSource?"Music loading…":"Music on";mb.setAttribute("aria-pressed",String(!musicMuted&&!!Audio))}if(slider)slider.value=String(Math.round(musicVolume*100))}
 // Only pages with a music control enable the independent soundtrack.
 if(!mb)musicMuted=true;
 mb?.addEventListener("click",()=>{musicMuted=wantedTrack&&musicFailedTrack===wantedTrack?false:!musicMuted;musicFailedTrack="";try{localStorage.setItem("rocket-music-muted",musicMuted?"1":"0")}catch{}if(!musicMuted)unlock();musicLabel();music(wantedTrack)});
 slider?.addEventListener("input",()=>{musicVolume=Math.max(0,Math.min(1,Number(slider.value)/100));try{localStorage.setItem("rocket-music-volume",String(musicVolume))}catch{}music(wantedTrack)});
 document.addEventListener("visibilitychange",()=>music(wantedTrack));musicLabel();
 label();return {move,stop,explosion,unlock,score,countdown,victory,music};
}
