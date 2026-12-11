(function game(){
 const $=id=>document.getElementById(id),prefix="rocket-lander-room-v1-",pattern=/^[A-HJ-NP-Z2-9]{4}$/;
 if(!globalThis.Box2D||!globalThis.Peer){$("notice").textContent="Game libraries could not load. Refresh and try again.";return}
 const E=multiplayerEngine(),g=$("field").getContext("2d"),keys=new Set(),pointers=new Map(),connections=new Map(),keymap={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up"};
 let peer=null,hostConn=null,world=null,host=false,room="",myId="",phase="home",pending=0,state=null,previous=null,receivedAt=0,lastTick=performance.now(),acc=0,lastHud=0,session=0,lastSend=0,lastBroadcast=0,rankSignature="";
 function notice(t){$("notice").textContent=t}
 function setPhase(p){phase=p;$("home").hidden=p==="game";$("game").hidden=p!=="game";$("create").disabled=p==="connecting";$("join").disabled=p==="connecting"}
 function name(){const n=$("name").value.trim().slice(0,20);if(!n){notice("Enter your name first.");$("name").focus();return null}return n}
 function code(){const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";return Array.from(crypto.getRandomValues(new Uint8Array(4)),x=>alphabet[x%alphabet.length]).join("")}
 function url(){return location.origin+location.pathname+"?room="+room}
 function send(c,m){if(c&&c.open){try{c.send(m)}catch{}}}
 function broadcast(m){for(const c of connections.values())if(c.joined)send(c,m)}
 function controls(){const all=[...keys,...pointers.values()];return {left:all.includes("left"),right:all.includes("right"),up:all.includes("up")}}
 function sendInput(){if(phase!=="game")return;const k=controls();if(host&&world)E.input(world,myId,k);else send(hostConn,{t:"input",k})}
 function clearInput(){keys.clear();pointers.clear();for(const b of document.querySelectorAll("[data-key]"))b.classList.remove("held");sendInput()}
 function enter(){clearTimeout(pending);setPhase("game");$("room").textContent=room;$("role").textContent=host?"You are hosting · Keep this tab open":"Connected to host";history.replaceState(null,"","?room="+room);$("field").focus();notice("");$("connection").textContent="";lastTick=performance.now();acc=0;rankSignature=""}
 function leave(message=""){
  session++;clearTimeout(pending);clearInput();
  for(const c of connections.values())try{c.close()}catch{}
  connections.clear();if(peer)try{peer.destroy()}catch{}
  peer=null;hostConn=null;world=null;state=null;previous=null;host=false;myId="";room="";acc=0;
  setPhase("home");history.replaceState(null,"",location.pathname);notice(message);
 }
 function accept(m){if(!m||m.t!=="state"||!Array.isArray(m.players)||!m.target||!Number.isFinite(m.frame)||!m.players.some(p=>p.id===myId))return;if(state&&m.frame<state.frame)return;previous=state;state=m;receivedAt=performance.now();if(phase==="connecting")enter()}
 function publish(){if(!world)return;const m=E.snapshot(world);accept(m);broadcast(m)}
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
     if(world.players.size>=E.MAX){send(c,{t:"error",message:"This room is full."});setTimeout(()=>c.close(),500);return}
     const n=typeof m.name==="string"?m.name.trim().slice(0,20):"";
     if(!n||!E.add(world,c.peer,n)){send(c,{t:"error",message:"Unable to join room."});setTimeout(()=>c.close(),500);return}
     c.joined=true;clearTimeout(timer);connections.set(c.peer,c);publish();
    }else if(c.joined&&connections.get(c.peer)===c&&m.t==="input")E.input(world,c.peer,m.k);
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
   hostConn.on("data",m=>{if(session!==token)return;if(m&&m.t==="error"){leave(String(m.message||"Unable to join."));return}accept(m)});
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
  $("status").textContent=p.dead?p.reason+" · Respawning in "+p.respawn.toFixed(1)+"s":"Compete for the green platform!";
  rankRows(state.players);
  if(!host)$("connection").textContent=performance.now()-receivedAt>1500?"Waiting for host updates…":"";
 }
 function draw(){
  if(!state)return;const W=E.W,H=E.H,FLOOR=E.FLOOR;
  const bg=g.createLinearGradient(0,0,0,H);bg.addColorStop(0,"#0b142a");bg.addColorStop(1,"#233a54");g.fillStyle=bg;g.fillRect(0,0,W,H);
  g.strokeStyle="#b3c2ce12";g.lineWidth=1;for(let x=0;x<=W;x+=48){g.beginPath();g.moveTo(x,0);g.lineTo(x,FLOOR);g.stroke()}for(let y=0;y<FLOOR;y+=48){g.beginPath();g.moveTo(0,y);g.lineTo(W,y);g.stroke()}
  g.fillStyle="#8faac3";g.fillRect(0,FLOOR,W,1);
  const p=state.target,progress=Math.max(0,...state.players.map(q=>q.contacts))/E.CONTACT,x=p.x-p.w/2;
  g.save();g.globalAlpha=Math.max(.2,1-progress);g.fillStyle=progress?"#a07839":"#244b48";g.fillRect(x,p.y,p.w,9);g.fillStyle=progress?"#f4be36":"#79e5b5";g.fillRect(x,p.y-2,p.w,4);g.restore();
  g.fillStyle="#f4be36";g.fillRect(x,p.y+12,p.w*progress,3);g.fillStyle="#a5f6d0";g.font="600 11px monospace";g.textAlign="center";g.fillText("LAND HERE",p.x,p.y-12);
  const mix=host?1:Math.min(1,(performance.now()-receivedAt)/50);
  for(const q of state.players){
   if(q.dead)continue;const old=previous?.players.find(p=>p.id===q.id&&!p.dead);
   const lerp=old&&Math.abs(old.x-q.x)<W/2&&Math.hypot(old.x-q.x,old.y-q.y)<150;
   const px=lerp?old.x+(q.x-old.x)*mix:q.x,py=lerp?old.y+(q.y-old.y)*mix:q.y,angle=lerp?old.a+Math.atan2(Math.sin(q.a-old.a),Math.cos(q.a-old.a))*mix:q.a;
   for(const dx of [-W,0,W]){g.save();g.translate(px+dx,Math.max(8,py));g.rotate(angle);g.translate(0,.6);g.scale(.35,.4);
    if(q.up){g.fillStyle="#ff9b65";g.beginPath();g.moveTo(-5,12);g.lineTo(0,30);g.lineTo(5,12);g.fill()}
    g.fillStyle=q.color;g.beginPath();g.moveTo(-7,1);g.lineTo(-13,16);g.lineTo(-5,13);g.moveTo(7,1);g.lineTo(13,16);g.lineTo(5,13);g.fill();
    g.fillStyle="#e3ebf1";g.strokeStyle=q.color;g.lineWidth=2;g.beginPath();g.moveTo(0,-19);g.quadraticCurveTo(12,-7,8,10);g.lineTo(-8,10);g.quadraticCurveTo(-12,-7,0,-19);g.closePath();g.fill();g.stroke();g.fillStyle=q.color;g.beginPath();g.arc(0,-5,4,0,Math.PI*2);g.fill();g.restore()}
   g.font=q.id===myId?"700 12px sans-serif":"600 11px sans-serif";g.textAlign="center";g.fillStyle=q.color;g.fillText(q.name+(q.id===myId?" (you)":""),px,Math.max(18,py-13));
  }
 }
 function frame(now){
  const dt=Math.min(.1,Math.max(0,(now-lastTick)/1000));lastTick=now;
  if(phase==="game"){
   if(host&&world){E.input(world,myId,controls());acc+=dt;while(acc>=E.STEP){E.step(world);acc-=E.STEP}if(now-lastBroadcast>=50){lastBroadcast=now;publish()}}
   else if(now-lastSend>=50){lastSend=now;sendInput()}
   draw();if(now-lastHud>100){lastHud=now;hud()}
  }requestAnimationFrame(frame)
 }
 $("create").addEventListener("click",create);$("join").addEventListener("click",join);$("leave").addEventListener("click",()=>leave("You left the room."));
 $("copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(url());$("copy").textContent="Copied!";setTimeout(()=>$("copy").textContent="Copy invite link",1800)}catch{window.prompt("Copy invite link",url())}});
 $("code").addEventListener("keydown",e=>{if(e.key==="Enter")join()});
 addEventListener("keydown",e=>{if(phase!=="game"||e.altKey||e.ctrlKey||e.metaKey||!Object.hasOwn(keymap,e.key))return;e.preventDefault();keys.add(keymap[e.key]);sendInput()});
 addEventListener("keyup",e=>{if(Object.hasOwn(keymap,e.key)){keys.delete(keymap[e.key]);sendInput()}});
 addEventListener("blur",clearInput);document.addEventListener("visibilitychange",()=>{if(document.hidden)clearInput()});
 for(const b of document.querySelectorAll("[data-key]")){
  b.addEventListener("pointerdown",e=>{if(phase!=="game")return;e.preventDefault();b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,b.dataset.key);b.classList.add("held");sendInput()});
  for(const event of ["pointerup","pointercancel","lostpointercapture"])b.addEventListener(event,e=>{pointers.delete(e.pointerId);if(![...pointers.values()].includes(b.dataset.key))b.classList.remove("held");sendInput()})
 }
 const invite=new URLSearchParams(location.search).get("room")?.toUpperCase();if(invite&&pattern.test(invite)){$("code").value=invite;notice("Enter your name and join room "+invite+".")}
 requestAnimationFrame(frame)
})();
