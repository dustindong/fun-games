(function game(){
 const {get:$,text:setText}=rocketDOM(),prefix="rocket-lander-room-v12-",pattern=/^[A-HJ-NP-Z2-9]{4}$/;
 if(!globalThis.Box2D||!globalThis.Peer){$("notice").textContent="Game libraries could not load. Refresh and try again.";return}
 const E=multiplayerEngine(),M=matchRules(),g=$("field").getContext("2d"),keys=new Set(),pointers=new Map(),connections=new Map(),keymap={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up"};
 const audio=rocketAudio($("sound-toggle")),fx=rocketEffects();let lastBeep="",lifetime=0;try{lifetime=Number(localStorage.getItem("rocket-lifetime-captures"))||0}catch{}
 let peer=null,hostConn=null,world=null,host=false,room="",myId="",phase="home",pending=0,state=null,previous=null,receivedAt=0,lastTick=performance.now(),acc=0,lastHud=0,session=0,lastSend=0,lastBroadcast=0,rankSignature="",prediction=null,predAcc=0,correction={x:0,y:0,a:0},inputHistory=[],rtt=null,lastPing=0,match=M.make(),finalResults=[],sequence=0,matchSignature="";
 function notice(t){$("notice").textContent=t}
 function setPhase(p){phase=p;document.body.classList.toggle("in-game",p==="game");if(p==="home"){document.body.classList.remove("focus-mode");if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});}$("home").hidden=p==="game";$("game").hidden=p!=="game";$("create").disabled=p==="connecting";$("join").disabled=p==="connecting"}
 function name(){const n=$("name").value.trim().slice(0,20);if(!n){notice("Enter your name first.");$("name").focus();return null}return n}
 function code(){const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";return Array.from(crypto.getRandomValues(new Uint8Array(4)),x=>alphabet[x%alphabet.length]).join("")}
 function url(){return location.origin+location.pathname+"?room="+room}
 function send(c,m){if(c&&c.open){try{c.send(m)}catch{}}}
 function broadcast(m){for(const c of connections.values())if(c.joined&&(c.dataChannel?.bufferedAmount||0)<4096)send(c,m)}
 function controls(){return rocketControls(keys,pointers)}
 function playing(){return state?.matchPhase==="playing"&&(state.overtime||remainingNow()>0)}
 let playersById=new Map(),previousById=new Map(),capturingPlayer=null;
 function localPlayer(){return playersById.get(myId)}
 function sendInput(){
  if(phase!=="game"||!playing()||!localPlayer()||localPlayer().eliminated)return;const k=controls(),now=performance.now();lastSend=now;
  if(host&&world)E.input(world,myId,k);else{
   const last=inputHistory.at(-1);if(!last||["left","right","up"].some(key=>last.k[key]!==k[key]))inputHistory.push({time:now,k});
   while(inputHistory.length>1&&inputHistory[1].time<now-1000)inputHistory.shift();
   send(hostConn,{t:"input",k});
  }
 }
 function inputAt(t){for(let i=inputHistory.length-1;i>=0;i--)if(inputHistory[i].time<=t)return inputHistory[i].k;return {}}
 function angleDiff(a,b){return Math.atan2(Math.sin(a-b),Math.cos(a-b))}
 function wrapDiff(a,b){const arena=RocketArenas.get(state?.settings?.arena),w=arena.right-arena.left;return ((a-b+w/2)%w+w)%w-w/2}
 function reconcile(q,old,target,now){
  if(q.dead){prediction=null;predAcc=0;return}
  const before=prediction&&old&&!old.dead?prediction.pose():null;
  if(!prediction){prediction=E.predictor(state.settings.arena);predAcc=0}
  prediction.reset(q,target,state.gravity,state.boost);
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
  peer=null;hostConn=null;world=null;state=null;previous=null;playersById=new Map();previousById=new Map();capturingPlayer=null;host=false;myId="";room="";acc=0;prediction=null;predAcc=0;correction={x:0,y:0,a:0};inputHistory=[];rtt=null;lastPing=0;match=M.make();finalResults=[];sequence=0;matchSignature="";
  setPhase("home");history.replaceState(null,"",location.pathname);notice(message);
 }
 function accept(m){
  if(!m||m.t!=="state"||!Array.isArray(m.players)||!m.target||!Number.isFinite(m.frame))return;const q=m.players.find(p=>p.id===myId);if((!q&&!m.spectators?.some(p=>p.id===myId))||!Number.isFinite(m.seq)||state&&m.seq<=state.seq)return;
  const changed=!state||state.matchPhase!==m.matchPhase||state.round!==m.round;
  if(state&&state.round===m.round&&state.matchPhase==="playing"&&(m.matchPhase==="playing"||m.matchPhase==="finished")){let own=false,other=false;for(const p of m.players){const old=playersById.get(p.id);if(!old)continue;if(p.crashes>old.crashes){fx.burst(p,p.id===myId);if(p.id===myId)own=true;else other=true}if(p.score>old.score){fx.point(p);if(p.id===myId){audio.score();lifetime+=p.score-old.score;try{localStorage.setItem("rocket-lifetime-captures",String(lifetime))}catch{}}}}if(own||other)audio.explosion(own?1:.5)}
  if(changed){lastBeep="";if(m.matchPhase!=="finished")fx.clear();if(m.matchPhase==="finished"&&state?.matchPhase==="playing"&&m.results.some(p=>p.id===myId&&p.rank===1)){audio.victory()}if(m.matchPhase==="playing")audio.countdown(true)}
  previous=changed?null:state;previousById=changed?new Map():playersById;
  playersById=new Map();capturingPlayer=null;
  for(const p of m.players){playersById.set(p.id,p);if(!p.dead&&p.contacts>0&&(!capturingPlayer||p.contacts>capturingPlayer.contacts))capturingPlayer=p}
  state=m;receivedAt=performance.now();
  if(changed){clearInput();prediction=null;predAcc=0;correction={x:0,y:0,a:0};inputHistory=[];rankSignature="";matchSignature=""}
  if(!host&&q&&m.matchPhase==="playing"){try{reconcile(q,previousById.get(myId),m.target,receivedAt)}catch(e){prediction=null;console.warn("Local prediction unavailable",e)}}
  if(phase==="connecting")enter()
 }
 function makeSnapshot(now=performance.now()){
  return {...E.snapshot(world),spectators:[...connections.values()].filter(c=>c.spectator).map(c=>({id:c.peer,name:c.name})),settings:{...match.settings},overtime:match.overtime,reason:match.reason,seq:++sequence,round:match.round,matchPhase:match.phase,remainingMs:M.remaining(match,now),results:match.phase==="finished"?finalResults:[]};
 }
 function publish(){if(!world)return;const m=makeSnapshot();accept(m);broadcast(m)}
 function resetWorld(){
  const roster=[...world.players.values()];
  world=E.make(Math.random,match.settings.mode,match.settings.arena);for(let i=0;i<roster.length;i++){const p=roster[i];E.add(world,p.id,p.name,p.color,p.skin,i%2,p.trailStyle);world.players.get(p.id).ready=p.id===myId;}
  finalResults=[];acc=0;lastTick=performance.now();clearInput();
 }
 function startMatch(){
  if(!host||!world||![...world.players.values()].every(p=>p.ready)||!M.start(match,performance.now(),world.players.size))return;
  resetWorld();publish();
 }
 function returnLobby(){
  if(!host||!world||!M.lobby(match))return;
  resetWorld();publish();
 }
 function updateMatch(now,dt){
  const before=match.phase;M.advance(match,now,[...world.players.values()]);
  if(before!==match.phase){acc=0;clearInput();if(match.phase==="finished")finishMatch();else publish()}
  if(match.phase!=="playing")return;
  E.input(world,myId,controls());
  if(before==="playing")acc+=dt;
  while(acc>=E.STEP&&match.phase==="playing"){
   E.step(world);acc-=E.STEP;
   if(match.settings.mode==="race"||match.settings.mode==="survival"||match.overtime){M.advance(match,now,[...world.players.values()]);if(match.phase==="finished")finishMatch()}
  }
 }
 function finishMatch(){finalResults=M.results(E.snapshot(world).players,match.settings.mode);clearInput();publish()}
 function lobbyAction(type,value){
  if(state?.matchPhase!=="lobby"||(!localPlayer()&&type!=="play"))return;
  if(host){applyLobby(myId,type,value);publish()}else send(hostConn,{t:"lobby",action:type,value})
 }
 function applyLobby(id,type,value){
  if(match.phase!=="lobby")return;const p=world.players.get(id);if(!p)return;
  if(type==="ready")p.ready=value===true;
  if(type==="color"&&E.colors.includes(value)&&![...world.players.values()].some(q=>q.id!==id&&q.color===value))p.color=value;
  if(type==="skin"&&RocketCosmetics.skinIds.includes(value))p.skin=value;
  if(type==="trail"&&RocketCosmetics.trailIds.includes(value))p.trailStyle=value;
 }
 function changeSettings(){
  if(!host||match.phase!=="lobby")return;
  match.settings=M.settings({mode:$("mode-select").value,minutes:$("duration-select").value,arena:$("arena-select").value});
  resetWorld();
  publish()
 }
 function clockText(ms){const seconds=Math.max(0,Math.ceil(ms/1000));return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")}
 function remainingNow(){
  if(host)return M.remaining(match,performance.now());
  if(!state)return M.DURATION;
  if(state.overtime)return 0;
  if(state.matchPhase==="lobby"||state.matchPhase==="finished")return state.remainingMs;
  return Math.max(0,state.remainingMs-(performance.now()-receivedAt)-Math.min(250,(rtt||0)/2));
 }
 function matchHud(){
  const mode=state.matchPhase,ms=remainingNow(),pcount=state.players.length,local=localPlayer(),settings=state.settings;
  setText("match-timer",state.overtime&&mode==="playing"?"OT":mode==="countdown"?clockText(settings.minutes*60000):clockText(ms));
  $("match-timer").classList.toggle("danger",mode==="playing"&&ms<=30000);
  setText("match-stage",mode==="lobby"?"Waiting to start":mode==="countdown"?"Get ready":mode==="playing"?(state.overtime?"Sudden death":"Round "+state.round):"Finished");
  $("match-overlay").hidden=mode==="playing";$("lobby-settings").hidden=mode!=="lobby";
  $("mode-select").disabled=!host;$("duration-select").disabled=!host;$("arena-select").disabled=!host;
  if(document.activeElement!==$("mode-select"))$("mode-select").value=settings.mode;
  if(document.activeElement!==$("duration-select"))$("duration-select").value=String(settings.minutes);
  if(document.activeElement!==$("arena-select"))$("arena-select").value=settings.arena;
  const arena=RocketArenas.get(settings.arena);if($("arena-description").textContent!==arena.description)setText("arena-description",arena.description);
  setText("arena-name",arena.name);
  $("join-next").hidden=!!local||mode!=="lobby";$("join-next").disabled=pcount>=E.MAX;
  $("ready-button").hidden=!local||mode!=="lobby"||host;setText("ready-button",local?.ready?"Not ready":"Ready up");
  $("color-select").disabled=!local;$("skin-select").disabled=!local;$("trail-select").disabled=!local;
  for(const option of $("color-select").options)option.disabled=state.players.some(p=>p.id!==myId&&p.color===option.value);
  if(local&&document.activeElement!==$("color-select"))$("color-select").value=local.color;
  if(local&&document.activeElement!==$("skin-select"))$("skin-select").value=RocketCosmetics.skin(local.skin);
  if(local&&document.activeElement!==$("trail-select"))$("trail-select").value=RocketCosmetics.trail(local.trailStyle);
  $("delta-option").disabled=lifetime<10;
  setText("unlock-note",lifetime<10?"Delta hull unlock: "+lifetime+"/10 platforms":"Delta hull unlocked");
  $("start-match").hidden=!(host&&mode==="lobby");$("start-match").disabled=pcount<2||!state.players.every(p=>p.ready);
  $("rematch").hidden=!(host&&mode==="finished");$("final-ranks").hidden=mode!=="finished";
  setText("match-title",mode==="lobby"?"Ready to launch?":mode==="countdown"?String(Math.max(1,Math.ceil(ms/1000))):mode==="finished"?state.reason:"");
  const descriptions={classic:"Earn 1 point per platform. The player with the most points when time runs out wins.",race:"Be the first to capture 10 platforms. If time runs out first, the highest score wins.",survival:"Start with 3 lives. Each crash costs a life. Be the last rocket standing, or have the most lives (then points) at the time limit.",team:"Compete on one of two teams. Every captured platform adds 1 point to your team. Highest combined score wins.",chaos:"Capture the most platforms while they move, gravity shifts and thrust is stronger."};
  const description=descriptions[settings.mode]+(settings.mode==="survival"?"":" Tied leaders enter sudden death.");
  if($("mode-description").textContent!==description)setText("mode-description",description);
  setText("match-copy",mode==="lobby"?(pcount+" players · "+state.players.filter(p=>p.ready).length+" ready"+(local?"":" · Spectating")):mode==="countdown"?"Get ready to fly!":"");
  const beep=mode==="countdown"?"start-"+Math.ceil(ms/1000):mode==="playing"&&!state.overtime&&ms<=10000&&ms>0?"end-"+Math.ceil(ms/1000):"";
  if(beep&&beep!==lastBeep){audio.countdown();lastBeep=beep}
  const sig=JSON.stringify([mode,state.round,state.results]);
  if(mode==="finished"){
   const winners=state.results.filter(p=>p.rank===1);
   setText("match-copy",winners.length?(settings.mode==="team"?"Team "+(winners[0].team===0?"Blue":"Orange")+" wins · "+winners[0].teamScore+" pts":winners.map(p=>p.name).join(", ")+(winners.length>1?" tie!":" wins!")+" · "+winners[0].score+" pts"):"No finishers.");
   if(sig!==matchSignature){
    const rows=state.results.map(p=>{const row=document.createElement("div");row.className="result-row";const rank=document.createElement("span");rank.textContent="#"+p.rank;const n=document.createElement("span");n.textContent=p.name+(p.id===myId?" (you)":"")+" · "+p.crashes+" crashes · "+Math.floor(p.longest/60)+"s survival";n.style.color=p.color;n.title=n.textContent;const score=document.createElement("strong");score.textContent=p.score+" pts";row.append(rank,n,score);RocketArcadeHUD.paint(score);return row});$("final-ranks").replaceChildren(...rows)
   }
  }
  matchSignature=sig;
 }
 function create(){
  if(phase!=="home")return;const n=name();if(!n)return;
  const token=++session;host=true;room=code();myId="host";setPhase("connecting");notice("Creating room…");
  try{peer=new Peer(prefix+room.toLowerCase(),{debug:0})}catch{leave("Unable to initialize online rooms.");return}
  pending=setTimeout(()=>{if(session===token&&phase==="connecting")leave("Room creation timed out. Try again.")},15000);
  peer.on("open",()=>{if(session!==token)return;try{world=E.make();E.add(world,myId,n);world.players.get(myId).ready=true;publish()}catch(e){console.error(e);leave("Unable to initialize physics.")}});
  peer.on("connection",c=>{
   if(session!==token){c.close();return}
   const timer=setTimeout(()=>{if(!c.joined)c.close()},8000);
   c.on("data",m=>{
    if(session!==token||!world||!m||typeof m!=="object")return;
    if(m.t==="join"&&!c.joined){
     const n=typeof m.name==="string"?m.name.trim().slice(0,20):"";
     if(!n||connections.size>=16){send(c,{t:"error",message:"Room unavailable or full."});setTimeout(()=>c.close(),500);return}
     c.name=n;c.spectator=m.watch===true||match.phase!=="lobby"||world.players.size>=E.MAX;
     if(!c.spectator&&!E.add(world,c.peer,n)){send(c,{t:"error",message:"Unable to join."});setTimeout(()=>c.close(),500);return}
     c.joined=true;clearTimeout(timer);connections.set(c.peer,c);publish();
    }else if(c.joined&&connections.get(c.peer)===c){if(m.t==="input"&&!c.spectator&&match.phase==="playing"&&performance.now()<match.endAt)E.input(world,c.peer,m.k);else if(m.t==="lobby"){if(c.spectator&&m.action==="play"&&match.phase==="lobby"&&E.add(world,c.peer,c.name)){c.spectator=false;publish()}else if(!c.spectator){applyLobby(c.peer,m.action,m.value);publish()}}else if(m.t==="ping"&&Number.isFinite(m.time))send(c,{t:"pong",time:m.time})}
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
   hostConn.on("open",()=>{if(session===token)send(hostConn,{t:"join",name:n,watch:$("watch-only").checked})});
   hostConn.on("data",m=>{if(session!==token)return;if(m&&m.t==="error"){leave(String(m.message||"Unable to join."));return}if(m?.t==="pong"&&Number.isFinite(m.time)){const sample=performance.now()-m.time;if(sample>=0&&sample<5000)rtt=rtt===null?sample:rtt*.75+sample*.25;return}accept(m)});
   hostConn.on("close",()=>{if(session===token)leave("The host disconnected. Create or join another room.")});
   hostConn.on("error",()=>{if(session===token)leave("Connection to the host was lost.")});
  });
  peer.on("error",e=>{if(session===token){if(phase==="connecting")leave("Unable to join ("+(e.type||"network error")+"). Check the room code.");else $("connection").textContent="Signaling connection interrupted."}});
 }
 function rankRows(ranked){
  const sorted=state.matchPhase==="finished"?state.results:ranked.map(p=>({...playersById.get(p.id),...p}));
  const signature=JSON.stringify(sorted.map(p=>[p.id,p.name,p.color,p.score,p.crashes,p.dead,p.ready,p.rank,p.teamScore,p.eliminated]));
  if(signature===rankSignature)return;rankSignature=signature;
  const rows=sorted.map((p,i)=>{
   const leading=p.rank===1&&p.score>0,rank=p.rank;
   const row=document.createElement("div");row.className="rank"+(leading?" leading":"");
   const n=document.createElement("span");n.textContent="#"+rank;
   const dot=document.createElement("span");dot.className="dot";dot.style.background=p.color;
   const label=document.createElement("span");label.className="player-name";label.textContent=p.name+(p.id===myId?" (you)":"");label.title=label.textContent;
   const score=document.createElement("span");score.className="score";score.textContent=state.settings.mode==="team"?p.teamScore+" team":p.score.toLocaleString();
   const meta=document.createElement("small");meta.textContent=state.matchPhase==="lobby"?(p.ready?"Ready":"Not ready"):(state.settings.mode==="survival"?p.lives+" lives · ":state.settings.mode==="team"?(p.team===0?"Blue · ":"Orange · "):"")+(leading?(sorted.filter(q=>q.score===p.score).length>1?"Tied lead · ":"Leading · "):"")+p.crashes+" crash"+(p.crashes===1?"":"es")+(p.eliminated?" · Eliminated":p.dead?" · Respawning":"");
   row.append(n,dot,label,score,meta);RocketArcadeHUD.paint(score);return row;
  });
  $("ranks").replaceChildren(...rows);
 }
 function hud(){
  if(!state)return;
  const p=localPlayer(),ranked=M.results(state.players,state.settings.mode);
  setText("score",p?p.score.toLocaleString():"—");setText("position",p?"#"+(ranked.find(q=>q.id===myId)?.rank||1):"—");
  setText("progress",p?Math.floor(p.contacts/E.CONTACT*100)+"%":"—");setText("count",state.players.length+"/"+E.MAX);
  setText("event",state.event&&state.frame-state.event.frame<240?state.event.text:"");
  setText("status",state.matchPhase!=="playing"?"":!p?"Spectating":p.eliminated?"Eliminated · Watch the remaining rockets":p.dead?p.reason+" · Respawning in "+p.respawn.toFixed(1)+"s":"Compete for the landing platform!");
  rankRows(ranked);setText("spectator-count",state.spectators.length+" watching");matchHud();
  if(!host)setText("connection",performance.now()-receivedAt>1500?"Waiting for host updates…":rtt===null?"Measuring connection…":Math.round(rtt)+" ms ping");
 }
 const render=RocketRender.create($("field"),E.W,E.H,E.FLOOR);
 function draw(){
  if(!state)return;const W=E.W,H=E.H,FLOOR=E.FLOOR;
  const arena=RocketArenas.get(state.settings.arena),span=arena.right-arena.left;
  if(!render.prepare(state.settings.arena))return;
  const p=state.target,capturer=capturingPlayer,progress=(capturer?.contacts||0)/E.CONTACT;
  g.save();g.translate(fx.offset(),fx.offset());
  RocketRender.platform(g,p,capturer?.color||"#79e5b5",progress);
  const mix=host?1:Math.min(1,(performance.now()-receivedAt)/Math.max(16,Math.min(60,((state.frame-(previous?.frame??state.frame-2))*E.STEP*1000))));
  const altitude=[],input=controls(),active=playing();
  for(const q of state.players){
   if(q.dead)continue;const prior=previousById.get(q.id),old=prior&&!prior.dead?prior:undefined;
   const lerp=old&&Math.abs(old.x-q.x)<span/2&&Math.hypot(old.x-q.x,old.y-q.y)<150;
   let px=lerp?old.x+(q.x-old.x)*mix:q.x,py=lerp?old.y+(q.y-old.y)*mix:q.y,angle=lerp?old.a+angleDiff(q.a,old.a)*mix:q.a;
   const own=!host&&q.id===myId&&prediction;
   if(own){const p=prediction.pose();px=RocketArenas.wrap(p.x+correction.x,arena);py=p.y+correction.y;angle=p.a+correction.a}
   py=Math.max(-ROCKET_MAX_ALTITUDE,py);
   if(py<0){altitude.push({x:px,y:py,vy:q.vy,color:q.color,name:q.name+(q.id===myId?" (you)":""),own:q.id===myId});continue}
   if((own?input.up:q.up)&&active)fx.trail(q.id,px,py,angle,q.color,q.vx,q.vy,performance.now(),q.trailStyle);
   if(q.protected&&active){g.strokeStyle=q.color;g.globalAlpha=.5;g.beginPath();g.arc(px,py,14.25,0,Math.PI*2);g.stroke();g.globalAlpha=1}
   for(const dx of px<arena.left+18?[0,span]:px>arena.right-18?[0,-span]:[0]){g.save();g.translate(px+dx,py);g.rotate(angle);RocketRender.rocket(g,q.color,q.skin,own?input.up:q.up,0,q.trailStyle);g.restore()}
   g.font=q.id===myId?"700 12px sans-serif":"600 11px sans-serif";g.textAlign="center";g.fillStyle=q.color;g.fillText(q.name+(q.id===myId?" (you)":""),px,Math.max(18,py-16));
  }
  fx.draw(g);g.restore();rocketAltitude(g,W,altitude);
  if(active&&!state.overtime&&remainingNow()<=10000){g.save();g.strokeStyle="#ffab75";g.globalAlpha=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches?.45:.3+.2*Math.sin(performance.now()/130);g.lineWidth=2;g.strokeRect(arena.left+1,1,span-2,H-2);g.restore()}
 }
 function frame(now){
  const dt=Math.min(.1,Math.max(0,(now-lastTick)/1000));lastTick=now;
  if(phase==="game"){
   if(host&&world){
    updateMatch(performance.now(),dt);
    const due=now-lastBroadcast>=(match.phase==="playing"?30:150);
    // Keep the same network cadence, but skip duplicate local snapshots on high-refresh displays.
    if(due||(match.phase==="playing"&&world.frame!==state?.frame)){
     const snapshot=makeSnapshot();accept(snapshot);if(due){lastBroadcast=now;broadcast(snapshot)}
    }
   }
   else{if(now-lastSend>=100)sendInput();if(!lastPing||now-lastPing>=1000){lastPing=now;send(hostConn,{t:"ping",time:now})}if(playing()&&now-receivedAt<500)predict(dt)}
   const local=localPlayer(),active=playing()&&local&&!local.dead,k=controls();audio.move(!!active&&k.up,!!active&&(k.left||k.right));
   fx.update(dt);draw();if(state?.matchPhase==="lobby"&&local)RocketCosmetics.preview($("rocket-preview"),$("color-select").value,$("skin-select").value,$("trail-select").value,now);if(now-lastHud>100){lastHud=now;hud()}
  }else audio.stop();requestAnimationFrame(frame)
 }
 $("mode-select").addEventListener("change",changeSettings);$("duration-select").addEventListener("change",changeSettings);$("arena-select").addEventListener("change",changeSettings);$("join-next").addEventListener("click",()=>lobbyAction("play",true));$("ready-button").addEventListener("click",()=>lobbyAction("ready",!localPlayer()?.ready));$("color-select").addEventListener("change",()=>lobbyAction("color",$("color-select").value));$("skin-select").addEventListener("change",()=>{if($("skin-select").value!=="delta"||lifetime>=10)lobbyAction("skin",$("skin-select").value)});$("trail-select").addEventListener("change",()=>lobbyAction("trail",$("trail-select").value));
 $("start-match").addEventListener("click",startMatch);$("rematch").addEventListener("click",returnLobby);
 $("create").addEventListener("click",create);$("join").addEventListener("click",join);$("leave").addEventListener("click",()=>leave("You left the room."));
 $("copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(url());$("copy").textContent="Copied!";setTimeout(()=>$("copy").textContent="Copy invite link",1800)}catch{window.prompt("Copy invite link",url())}});
 $("code").addEventListener("keydown",e=>{if(e.key==="Enter")join()});
 addEventListener("keydown",e=>{if(phase!=="game"||!playing()||!localPlayer()||localPlayer().dead||e.altKey||e.ctrlKey||e.metaKey||!Object.hasOwn(keymap,e.key))return;e.preventDefault();if(keys.has(keymap[e.key]))return;keys.add(keymap[e.key]);sendInput()});
 addEventListener("keyup",e=>{if(Object.hasOwn(keymap,e.key)){keys.delete(keymap[e.key]);sendInput()}});
 addEventListener("blur",clearInput);document.addEventListener("visibilitychange",()=>{if(document.hidden)clearInput()});
 for(const b of document.querySelectorAll("[data-key]")){
  b.addEventListener("pointerdown",e=>{if(phase!=="game"||!playing()||!localPlayer()||localPlayer().dead)return;e.preventDefault();b.setPointerCapture(e.pointerId);pointers.set(e.pointerId,b.dataset.key);b.classList.add("held");sendInput()});
  for(const event of ["pointerup","pointercancel","lostpointercapture"])b.addEventListener(event,e=>{pointers.delete(e.pointerId);if(![...pointers.values()].includes(b.dataset.key))b.classList.remove("held");sendInput()})
 }
 const invite=new URLSearchParams(location.search).get("room")?.toUpperCase();if(invite&&pattern.test(invite)){$("code").value=invite;notice("Enter your name and join room "+invite+".")}
 requestAnimationFrame(frame)
})();
