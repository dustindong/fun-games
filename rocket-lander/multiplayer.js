(function game(){
 const $=id=>document.getElementById(id),prefix="rocket-lander-room-v4-",pattern=/^[A-HJ-NP-Z2-9]{4}$/;
 if(!globalThis.Box2D||!globalThis.Peer){$("notice").textContent="Game libraries could not load. Refresh and try again.";return}
 const E=multiplayerEngine(),M=matchRules(),g=$("field").getContext("2d"),keys=new Set(),pointers=new Map(),connections=new Map(),keymap={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up"};
 const audio=rocketAudio($("sound-toggle"));
 let peer=null,hostConn=null,world=null,host=false,room="",myId="",phase="home",pending=0,state=null,previous=null,receivedAt=0,lastTick=performance.now(),acc=0,lastHud=0,session=0,lastSend=0,lastBroadcast=0,rankSignature="",prediction=null,predAcc=0,correction={x:0,y:0,a:0},inputHistory=[],rtt=null,lastPing=0,match=M.make(),finalResults=[],sequence=0,matchSignature="";
 function notice(t){$("notice").textContent=t}
 function setPhase(p){phase=p;document.body.classList.toggle("in-game",p==="game");if(p==="home"){document.body.classList.remove("focus-mode");if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});}$("home").hidden=p==="game";$("game").hidden=p!=="game";$("create").disabled=p==="connecting";$("join").disabled=p==="connecting"}
 function name(){const n=$("name").value.trim().slice(0,20);if(!n){notice("Enter your name first.");$("name").focus();return null}return n}
 function code(){const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";return Array.from(crypto.getRandomValues(new Uint8Array(4)),x=>alphabet[x%alphabet.length]).join("")}
 function url(){return location.origin+location.pathname+"?room="+room}
 function send(c,m){if(c&&c.open){try{c.send(m)}catch{}}}
 function broadcast(m){for(const c of connections.values())if(c.joined&&(c.dataChannel?.bufferedAmount||0)<4096)send(c,m)}
 function controls(){const all=[...keys,...pointers.values()];return {left:all.includes("left"),right:all.includes("right"),up:all.includes("up")}}
 function sendInput(){
  if(phase!=="game"||state?.matchPhase!=="playing")return;const k=controls(),now=performance.now();lastSend=now;
  if(host&&world)E.input(world,myId,k);else{
   const last=inputHistory.at(-1);if(!last||["left","right","up"].some(key=>last.k[key]!==k[key]))inputHistory.push({time:now,k});
   while(inputHistory.length>1&&inputHistory[1].time<now-1000)inputHistory.shift();
   send(hostConn,{t:"input",k});
  }
 }
 function inputAt(t){for(let i=inputHistory.length-1;i>=0;i--)if(inputHistory[i].time<=t)return inputHistory[i].k;return {}}
 function angleDiff(a,b){return Math.atan2(Math.sin(a-b),Math.cos(a-b))}
 function wrapDiff(a,b){return ((a-b+E.W/2)%E.W+E.W)%E.W-E.W/2}
 function reconcile(q,old,target,now){
  if(q.dead){prediction=null;predAcc=0;return}
  const before=prediction&&old&&!old.dead?prediction.pose():null;
  if(!prediction){prediction=E.predictor();predAcc=0}
  prediction.reset(q,target);
  const replay=Math.min(180,Math.max(0,rtt??0)),steps=Math.round(replay/(E.STEP*1000));
  for(let i=0;i<steps;i++)prediction.tick(inputAt(now-(steps-i)*E.STEP*1000));
  const after=prediction.pose(),dx=before?wrapDiff(before.x+correction.x,after.x):0,dy=before?before.y+correction.y-after.y:0,da=before?angleDiff(before.a+correction.a,after.a):0;
  correction=Math.hypot(dx,dy)>30||Math.abs(da)>.8?{x:0,y:0,a:0}:{x:dx,y:dy,a:da};
 }
 function predict(dt){
  if(!prediction)return;predAcc+=dt;const k=controls();
  while(predAcc>=E.STEP){prediction.tick(k);predAcc-=E.STEP}
  const decay=Math.exp(-dt*18);correction.x*=decay;correction.y*=decay;correction.a*=decay;
 }
 function clearInput(){audio.stop();keys.clear();pointers.clear();for(const b of document.querySelectorAll("[data-key]"))b.classList.remove("held");sendInput()}
 function enter(){clearTimeout(pending);setPhase("game");$("room").textContent=room;$("role").textContent=host?"You are hosting · Keep this tab open":"Connected to host";history.replaceState(null,"","?room="+room);$("field").focus();notice("");$("connection").textContent="";lastTick=performance.now();acc=0;rankSignature=""}
 function leave(message=""){
  session++;clearTimeout(pending);clearInput();
  for(const c of connections.values())try{c.close()}catch{}
  connections.clear();if(peer)try{peer.destroy()}catch{}
  peer=null;hostConn=null;world=null;state=null;previous=null;host=false;myId="";room="";acc=0;prediction=null;predAcc=0;correction={x:0,y:0,a:0};inputHistory=[];rtt=null;lastPing=0;match=M.make();finalResults=[];sequence=0;matchSignature="";
  setPhase("home");history.replaceState(null,"",location.pathname);notice(message);
 }
 function accept(m){
  if(!m||m.t!=="state"||!Array.isArray(m.players)||!m.target||!Number.isFinite(m.frame))return;const q=m.players.find(p=>p.id===myId);if(!q||!Number.isFinite(m.seq)||state&&m.seq<=state.seq)return;
  const changed=!state||state.matchPhase!==m.matchPhase||state.round!==m.round;
  if(!changed&&m.matchPhase==="playing"&&state){let own=false,other=false;for(const p of m.players){const old=state.players.find(q=>q.id===p.id);if(old&&p.crashes>old.crashes){if(p.id===myId)own=true;else other=true}}if(own||other)audio.explosion(own?1:.5)}
  previous=changed?null:state;state=m;receivedAt=performance.now();
  if(changed){clearInput();prediction=null;predAcc=0;correction={x:0,y:0,a:0};inputHistory=[];rankSignature="";matchSignature=""}
  if(!host&&m.matchPhase==="playing"){try{reconcile(q,previous?.players.find(p=>p.id===myId),m.target,receivedAt)}catch(e){prediction=null;console.warn("Local prediction unavailable",e)}}
  if(phase==="connecting")enter()
 }
 function makeSnapshot(now=performance.now()){
  return {...E.snapshot(world),seq:++sequence,round:match.round,matchPhase:match.phase,remainingMs:M.remaining(match,now),results:match.phase==="finished"?finalResults:[]};
 }
 function publish(){if(!world)return;const m=makeSnapshot();accept(m);broadcast(m)}
 function resetWorld(){
  const roster=[...world.players.values()].map(p=>({id:p.id,name:p.name}));
  world=E.make();for(const p of roster)E.add(world,p.id,p.name);
  finalResults=[];acc=0;lastTick=performance.now();clearInput();
 }
 function startMatch(){
  if(!host||!world||!M.start(match,performance.now(),world.players.size))return;
  resetWorld();publish();
 }
 function returnLobby(){
  if(!host||!world||!M.lobby(match))return;
  resetWorld();publish();
 }
 function updateMatch(now,dt){
  const before=match.phase;M.advance(match,now);
  if(before!==match.phase){
   acc=0;clearInput();
   if(match.phase==="finished")finalResults=M.results([...world.players.values()]);
   publish();
  }
  if(match.phase!=="playing")return;
  E.input(world,myId,controls());
  // Never simulate a step after the deadline or include countdown time.
  if(before==="playing")acc+=dt;
  while(acc>=E.STEP){E.step(world);acc-=E.STEP}
 }
 function clockText(ms){const seconds=Math.max(0,Math.ceil(ms/1000));return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")}
 function remainingNow(){
  if(host)return M.remaining(match,performance.now());
  if(!state)return M.DURATION;
  if(state.matchPhase==="lobby"||state.matchPhase==="finished")return state.remainingMs;
  return Math.max(0,state.remainingMs-(performance.now()-receivedAt)-Math.min(250,(rtt||0)/2));
 }
 function matchHud(){
  const mode=state.matchPhase,ms=remainingNow(),pcount=state.players.length;
  $("match-timer").textContent=mode==="countdown"?clockText(M.DURATION):clockText(ms);
  $("match-timer").classList.toggle("danger",mode==="playing"&&ms<=30000);
  $("match-stage").textContent=mode==="lobby"?"Waiting to start":mode==="countdown"?"Get ready":mode==="playing"?"Round "+state.round:"Time's up";
  $("match-overlay").hidden=mode==="playing";
  $("start-match").hidden=!(host&&mode==="lobby");
  $("start-match").disabled=pcount<2;
  $("rematch").hidden=!(host&&mode==="finished");
  $("final-ranks").hidden=mode!=="finished";
  $("match-title").textContent=mode==="lobby"?"Ready to launch?":mode==="countdown"?String(Math.max(1,Math.ceil(ms/1000))):mode==="finished"?"Time's up!":"";
  $("match-copy").textContent=mode==="lobby"?(host?(pcount<2?"Invite at least one friend to start.":pcount+" players ready. Start when everyone is here."):"Waiting for the host to start the match."):mode==="countdown"?"Get ready to fly!":"";
  const sig=JSON.stringify([mode,state.round,state.results]);
  if(mode==="finished"&&sig!==matchSignature){
   const winners=state.results.filter(p=>p.rank===1);
   $("match-copy").textContent=winners.length>1?"Tie! "+winners.map(p=>p.name).join(", ")+" · "+winners[0].score.toLocaleString()+" pts":winners.length?winners[0].name+" wins with "+winners[0].score.toLocaleString()+(winners[0].score===1?" point!":" points!"):"No finishers.";
   const rows=state.results.map(p=>{
    const row=document.createElement("div");row.className="result-row";
    const rank=document.createElement("span");rank.textContent="#"+p.rank;
    const n=document.createElement("span");n.textContent=p.name+(p.id===myId?" (you)":"");n.style.color=p.color;
    const score=document.createElement("strong");score.textContent=p.score.toLocaleString()+" pts";row.append(rank,n,score);return row;
   });$("final-ranks").replaceChildren(...rows);
  }else if(mode==="finished"){
   const winners=state.results.filter(p=>p.rank===1);
   $("match-copy").textContent=winners.length>1?"Tie! "+winners.map(p=>p.name).join(", ")+" · "+winners[0].score.toLocaleString()+" pts":winners.length?winners[0].name+" wins with "+winners[0].score.toLocaleString()+(winners[0].score===1?" point!":" points!"):"No finishers.";
  }
  matchSignature=sig;
 }
 function create(){
  if(phase!=="home")return;const n=name();if(!n)return;
  const token=++session;host=true;room=code();myId="host";setPhase("connecting");notice("Creating room…");
  try{peer=new Peer(prefix+room.toLowerCase(),{debug:0})}catch{leave("Unable to initialize online rooms.");return}
  pending=setTimeout(()=>{if(session===token&&phase==="connecting")leave("Room creation timed out. Try again.")},15000);
  peer.on("open",()=>{if(session!==token)return;try{world=E.make();E.add(world,myId,n);publish()}catch(e){console.error(e);leave("Unable to initialize physics.")}});
  peer.on("connection",c=>{
   if(session!==token){c.close();return}
   const timer=setTimeout(()=>{if(!c.joined)c.close()},8000);
   c.on("data",m=>{
    if(session!==token||!world||!m||typeof m!=="object")return;
    if(m.t==="join"&&!c.joined){
     if(match.phase!=="lobby"){send(c,{t:"error",message:"Match already in progress or finished. Ask the host to return to the lobby."});setTimeout(()=>c.close(),500);return}
     if(world.players.size>=E.MAX){send(c,{t:"error",message:"This room is full."});setTimeout(()=>c.close(),500);return}
     const n=typeof m.name==="string"?m.name.trim().slice(0,20):"";
     if(!n||!E.add(world,c.peer,n)){send(c,{t:"error",message:"Unable to join room."});setTimeout(()=>c.close(),500);return}
     c.joined=true;clearTimeout(timer);connections.set(c.peer,c);publish();
    }else if(c.joined&&connections.get(c.peer)===c){if(m.t==="input"&&match.phase==="playing"&&performance.now()<match.endAt)E.input(world,c.peer,m.k);else if(m.t==="ping"&&Number.isFinite(m.time))send(c,{t:"pong",time:m.time})}
   });
   function disconnected(){clearTimeout(timer);if(session!==token||connections.get(c.peer)!==c)return;connections.delete(c.peer);if(world){E.remove(world,c.peer);publish()}}
   c.on("close",disconnected);c.on("error",disconnected);
  });
  peer.on("error",e=>{if(session===token){if(phase==="connecting")leave("Unable to create room ("+(e.type||"network error")+"). Try again.");else $("connection").textContent="Signaling connection interrupted. Existing players may still be connected."}});
 }
 function join(){
  if(phase!=="home")return;const n=name();if(!n)return;const requested=$("code").value.trim().toUpperCase();if(!pattern.test(requested)){notice("Enter a valid four-character room code.");return}
  const token=++session;host=false;room=requested;setPhase("connecting");notice("Joining "+room+"…");
  try{peer=new Peer(undefined,{debug:0})}catch{leave("Unable to initialize online rooms.");return}
  pending=setTimeout(()=>{if(session===token&&phase==="connecting")leave("Could not reach that room. Check the code and try again.")},15000);
  peer.on("open",id=>{if(session!==token)return;myId=id;hostConn=peer.connect(prefix+room.toLowerCase(),{reliable:true});
   hostConn.on("open",()=>{if(session===token)send(hostConn,{t:"join",name:n})});
   hostConn.on("data",m=>{if(session!==token)return;if(m&&m.t==="error"){leave(String(m.message||"Unable to join."));return}if(m?.t==="pong"&&Number.isFinite(m.time)){const sample=performance.now()-m.time;if(sample>=0&&sample<5000)rtt=rtt===null?sample:rtt*.75+sample*.25;return}accept(m)});
   hostConn.on("close",()=>{if(session===token)leave("The host disconnected. Create or join another room.")});
   hostConn.on("error",()=>{if(session===token)leave("Connection to the host was lost.")});
  });
  peer.on("error",e=>{if(session===token){if(phase==="connecting")leave("Unable to join ("+(e.type||"network error")+"). Check the room code.");else $("connection").textContent="Signaling connection interrupted."}});
 }
 function rankRows(players){
  const sorted=players.slice().sort((a,b)=>b.score-a.score||a.crashes-b.crashes||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
  const signature=JSON.stringify(sorted.map(p=>[p.id,p.name,p.color,p.score,p.crashes,p.dead]));
  if(signature===rankSignature)return;rankSignature=signature;
  const rows=sorted.map((p,i)=>{
   const leading=p.score===sorted[0].score&&p.score>0,rank=1+sorted.filter(q=>q.score>p.score).length;
   const row=document.createElement("div");row.className="rank"+(leading?" leading":"");
   const n=document.createElement("span");n.textContent="#"+rank;
   const dot=document.createElement("span");dot.className="dot";dot.style.background=p.color;
   const label=document.createElement("span");label.className="player-name";label.textContent=p.name+(p.id===myId?" (you)":"");label.title=label.textContent;
   const score=document.createElement("span");score.className="score";score.textContent=p.score.toLocaleString();
   const meta=document.createElement("small");meta.textContent=(leading?(sorted.filter(q=>q.score===p.score).length>1?"Tied lead · ":"Leading · "):"")+p.crashes+" crash"+(p.crashes===1?"":"es")+(p.dead?" · Respawning":"");
   row.append(n,dot,label,score,meta);return row;
  });
  $("ranks").replaceChildren(...rows);
 }
 function hud(){
  if(!state)return;
  const p=state.players.find(p=>p.id===myId);if(!p)return;
  $("score").textContent=p.score.toLocaleString();$("position").textContent="#"+(1+state.players.filter(q=>q.score>p.score).length);
  $("progress").textContent=Math.floor(p.contacts/E.CONTACT*100)+"%";$("count").textContent=state.players.length+"/"+E.MAX;
  $("event").textContent=state.event&&state.frame-state.event.frame<240?state.event.text:"";
  $("status").textContent=state.matchPhase!=="playing"?"":p.dead?p.reason+" · Respawning in "+p.respawn.toFixed(1)+"s":"Compete for the green platform!";
  rankRows(state.matchPhase==="finished"?state.results:state.players);matchHud();
  if(!host)$("connection").textContent=performance.now()-receivedAt>1500?"Waiting for host updates…":rtt===null?"Measuring connection…":Math.round(rtt)+" ms ping";
 }
 const render=RocketRender.create($("field"),E.W,E.H,E.FLOOR);
 function draw(){
  if(!state)return;const W=E.W,H=E.H,FLOOR=E.FLOOR;
  if(!render.prepare())return;
  const p=state.target,progress=Math.max(0,...state.players.map(q=>q.contacts))/E.CONTACT,x=p.x-p.w/2;
  g.save();g.globalAlpha=Math.max(.2,1-progress);g.fillStyle=progress?"#a07839":"#244b48";g.fillRect(x,p.y,p.w,9);g.fillStyle=progress?"#f4be36":"#79e5b5";g.fillRect(x,p.y-2,p.w,4);g.restore();
  g.fillStyle="#f4be36";g.fillRect(x,p.y+12,p.w*progress,3);g.fillStyle="#a5f6d0";g.font="600 11px monospace";g.textAlign="center";g.fillText("LAND HERE",p.x,p.y-12);
  const mix=host?1:Math.min(1,(performance.now()-receivedAt)/Math.max(16,Math.min(60,((state.frame-(previous?.frame??state.frame-2))*E.STEP*1000))));
  for(const q of state.players){
   if(q.dead)continue;const old=previous?.players.find(p=>p.id===q.id&&!p.dead);
   const lerp=old&&Math.abs(old.x-q.x)<W/2&&Math.hypot(old.x-q.x,old.y-q.y)<150;
   let px=lerp?old.x+(q.x-old.x)*mix:q.x,py=lerp?old.y+(q.y-old.y)*mix:q.y,angle=lerp?old.a+angleDiff(q.a,old.a)*mix:q.a;
   const own=!host&&q.id===myId&&prediction;
   if(own){const p=prediction.pose();px=((p.x+correction.x)%W+W)%W;py=p.y+correction.y;angle=p.a+correction.a}
   for(const dx of px<12?[0,W]:px>W-12?[0,-W]:[0]){g.save();g.translate(px+dx,Math.max(8,py));g.rotate(angle);g.translate(0,.6);g.scale(.35,.4);
    if(own?controls().up:q.up){g.fillStyle="#ff9b65";g.beginPath();g.moveTo(-5,12);g.lineTo(0,30);g.lineTo(5,12);g.fill()}
    g.fillStyle=q.color;g.beginPath();g.moveTo(-7,1);g.lineTo(-13,16);g.lineTo(-5,13);g.moveTo(7,1);g.lineTo(13,16);g.lineTo(5,13);g.fill();
    g.fillStyle="#e3ebf1";g.strokeStyle=q.color;g.lineWidth=2;g.beginPath();g.moveTo(0,-19);g.quadraticCurveTo(12,-7,8,10);g.lineTo(-8,10);g.quadraticCurveTo(-12,-7,0,-19);g.closePath();g.fill();g.stroke();g.fillStyle=q.color;g.beginPath();g.arc(0,-5,4,0,Math.PI*2);g.fill();g.restore()}
   g.font=q.id===myId?"700 12px sans-serif":"600 11px sans-serif";g.textAlign="center";g.fillStyle=q.color;g.fillText(q.name+(q.id===myId?" (you)":""),px,Math.max(18,py-13));
  }
 }
 function frame(now){
  const dt=Math.min(.1,Math.max(0,(now-lastTick)/1000));lastTick=now;
  if(phase==="game"){
   if(host&&world){updateMatch(performance.now(),dt);const snapshot=makeSnapshot();accept(snapshot);if(now-lastBroadcast>=(match.phase==="playing"?30:100)){lastBroadcast=now;broadcast(snapshot)}}
   else{if(now-lastSend>=100)sendInput();if(!lastPing||now-lastPing>=1000){lastPing=now;send(hostConn,{t:"ping",time:now})}if(state?.matchPhase==="playing"&&remainingNow()>0)predict(dt)}
   const local=state?.players.find(p=>p.id===myId),active=state?.matchPhase==="playing"&&remainingNow()>0&&local&&!local.dead,k=controls();audio.move(!!active&&k.up,!!active&&(k.left||k.right));
   draw();if(now-lastHud>100){lastHud=now;hud()}
  }else audio.stop();requestAnimationFrame(frame)
 }
 $("start-match").addEventListener("click",startMatch);$("rematch").addEventListener("click",returnLobby);
 $("create").addEventListener("click",create);$("join").addEventListener("click",join);$("leave").addEventListener("click",()=>leave("You left the room."));
 $("copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(url());$("copy").textContent="Copied!";setTimeout(()=>$("copy").textContent="Copy invite link",1800)}catch{window.prompt("Copy invite link",url())}});
 $("code").addEventListener("keydown",e=>{if(e.key==="Enter")join()});
 addEventListener("keydown",e=>{if(phase!=="game"||state?.matchPhase!=="playing"||remainingNow()<=0||e.altKey||e.ctrlKey||e.metaKey||!Object.hasOwn(keymap,e.key))return;e.preventDefault();if(keys.has(keymap[e.key]))return;keys.add(keymap[e.key]);sendInput()});
 addEventListener("keyup",e=>{if(Object.hasOwn(keymap,e.key)){keys.delete(keymap[e.key]);sendInput()}});
 addEventListener("blur",clearInput);document.addEventListener("visibilitychange",()=>{if(document.hidden)clearInput()});
 for(const b of document.querySelectorAll("[data-key]")){
  b.addEventListener("pointerdown",e=>{if(phase!=="game"||state?.matchPhase!=="playing"||remainingNow()<=0)return;e.preventDefault();b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,b.dataset.key);b.classList.add("held");sendInput()});
  for(const event of ["pointerup","pointercancel","lostpointercapture"])b.addEventListener(event,e=>{pointers.delete(e.pointerId);if(![...pointers.values()].includes(b.dataset.key))b.classList.remove("held");sendInput()})
 }
 const invite=new URLSearchParams(location.search).get("room")?.toUpperCase();if(invite&&pattern.test(invite)){$("code").value=invite;notice("Enter your name and join room "+invite+".")}
 requestAnimationFrame(frame)
})();
