(function game(){
 const {get:$,text:setText}=rocketDOM(),prefix="rocket-lander-room-v15-",pattern=/^[A-HJ-NP-Z2-9]{4}$/;
 if(!globalThis.Box2D){$("notice").textContent="Game libraries could not load. Refresh and try again.";return}
 const E=multiplayerEngine(),M=matchRules(),g=$("field").getContext("2d"),keys=new Set(),pointers=new Map(),connections=new Map(),keymap={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up"};
 const audio=rocketAudio($("sound-toggle")),fx=rocketEffects(),fade=rocketPlatformFade(),lobbyUI=multiplayerLobbyUI($,setText,E.MAX),motion=window.matchMedia?.("(prefers-reduced-motion: reduce)");let lastBeep="";
 const perf=rocketPerformance($("field").parentElement,"multiplayer"),hostClock=rocketStepClock(E.STEP),client=rocketClientPrediction(E),arrival=rocketSnapshotStats(E.STEP),remote=rocketRemoteBuffer(E.STEP),{send,broadcast,health,backlog}=rocketPeerTransport(connections,perf);
 let sceneKey="",lobbySceneKey="";
 const INPUT_TIMEOUT=750,RECONNECT_MS=20000;let staleInput=false,signalRetry=0,retryAt=0,retryUntil=0,resumeKey="",guestConnect=null;const reserved=new Map(),expired=new Set();let roomPolicy={locked:false,spectators:true},moderationSignature="";const removedPeers=new Set();let migrationCheckpoint=null,lastCheckpointAt=0,migrationNominee=null,nomineeAckAt=0,claim=null,claimAt=0,migrated=false,migrationWait=0;const migratedSlots=new Set(),migrationProofs=new Map();let migrationEpoch=0,hostIdentity="host",signalLostAt=0,recoveryBannerUntil=0,guestHoldUntil=0;
 async function resumeProof(key){if(typeof key!=="string"||! /^[a-f0-9]{32}$/.test(key))return "";try{const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(key));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("")}catch{return ""}}
 let practice=false;let peer=null,hostConn=null,world=null,host=false,room="",myId="",phase="home",pending=0,state=null,previous=null,receivedAt=0,lastTick=performance.now(),lastHud=0,session=0,lastSend=0,lastBroadcast=0,rankSignature="",rtt=null,lastPing=0,match=M.make(),finalResults=[],sequence=0,matchSignature="",rankKey="",rankedCache=[];
 const resumeStorage="rocket-lander-resume-v1";
 function readResume(){try{return JSON.parse(sessionStorage.getItem(resumeStorage)||"null")}catch{return null}}
 function saveResume(){if(!host&&resumeKey&&myId)try{sessionStorage.setItem(resumeStorage,JSON.stringify({room,id:myId,key:resumeKey,name:$("name").value.trim().slice(0,20),watch:$("watch-only").checked}))}catch{}}
 function clearResume(){try{sessionStorage.removeItem(resumeStorage)}catch{}}
 function notice(t){$("notice").textContent=t}
 function setPhase(p){phase=p;document.body.classList.toggle("in-game",p==="game");if(p==="home"){document.body.classList.remove("focus-mode");if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});}$("home").hidden=p==="game";$("game").hidden=p!=="game";$("create").disabled=p==="connecting";$("join").disabled=p==="connecting";$("practice").disabled=p==="connecting"}
 function name(){const n=$("name").value.trim().slice(0,20);if(!n){notice("Enter your name first.");$("name").focus();return null}return n}
 function code(){const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";return Array.from(crypto.getRandomValues(new Uint8Array(4)),x=>alphabet[x%alphabet.length]).join("")}
 function url(){return location.origin+location.pathname+"?room="+room}
 function controls(){return rocketControls(keys,pointers)}
 function captureFrames(){return state?.settings?.mode==="rush"?45:state?.settings?.mode==="king"?180:E.CONTACT}
 function abilityRemaining(){return Math.max(0,((state?.settings?.abilityReady?.[myId]||0)-(state?.frame||0))/60)}
 function useAbility(type){if(!playing()||!state?.settings?.powers||!localPlayer()||localPlayer().dead||localPlayer().eliminated||abilityRemaining()>0||!["boost","brake","shield"].includes(type))return;if(host){if(E.ability(world,myId,type))publish()}else if(!lastAbilityRequest||performance.now()-lastAbilityRequest>=250){lastAbilityRequest=performance.now();send(hostConn,{t:"ability",ability:type})}}
 function abilityHud(){const panel=$("ability-deck");if(!panel)return;const visible=!!state?.settings?.powers&&state?.matchPhase==="playing"&&!!localPlayer();panel.hidden=!visible;if(!visible)return;const seconds=abilityRemaining(),ready=playing()&&!localPlayer().dead&&!localPlayer().eliminated&&seconds<=0;setText("ability-status",seconds>0?"Recharging · "+Math.ceil(seconds)+"s":ready?"Ability ready":"Abilities paused");for(const b of panel.querySelectorAll("[data-ability]"))b.disabled=!ready;}
 function playing(){return !migrationWait&&!guestHoldUntil&&!staleInput&&!signalLostAt&&state?.matchPhase==="playing"&&(state.overtime||remainingNow()>0)}
 let playersById=new Map(),previousById=new Map(),capturingPlayer=null,hostBefore=new Map();
 function localPlayer(){return playersById.get(myId)}
 function sendInput(){
  if(phase!=="game"||state?.matchPhase!=="playing"||!localPlayer()||localPlayer().eliminated)return;const k=playing()?controls():{},now=performance.now();lastSend=now;
  if(host&&world)E.input(world,myId,k);else{
   client.record(now,k);
   send(hostConn,{t:"input",k});
  }
 }
 function wrapDiff(a,b){const arena=RocketArenas.get(state?.settings?.arena),w=arena.right-arena.left;return ((a-b+w/2)%w+w)%w-w/2}
 function clearInput(){audio.stop();keys.clear();const captured=[...pointers.keys()];pointers.clear();for(const b of document.querySelectorAll("[data-key]")){b.classList.remove("held");for(const id of captured)try{if(b.hasPointerCapture(id))b.releasePointerCapture(id)}catch{}}sendInput()}
 function enter(){clearTimeout(pending);setPhase("game");$("room").textContent=practice?"LOCAL":room;$("role").textContent=practice?"Offline practice · CPU opponents":host?"You are hosting · Keep this tab open":"Connected to host";$("copy").hidden=practice;history.replaceState(null,"",practice?location.pathname:"?room="+room);$("field").focus();notice("");$("connection").textContent="";lastTick=performance.now();hostClock.reset();sceneKey="";rankSignature="";rankKey="";lobbyUI.invalidate()}
 function leave(message=""){
  launchUntil=scoreUntil=lastAbilityRequest=0;announcedRound=-1;
  clearResume();session++;clearTimeout(pending);staleInput=false;signalRetry=0;retryAt=retryUntil=0;resumeKey="";guestConnect=null;reserved.clear();expired.clear();removedPeers.clear();roomPolicy={locked:false,spectators:true};moderationSignature="";migrationCheckpoint=null;lastCheckpointAt=0;migrationNominee=null;nomineeAckAt=0;migrated=false;migrationWait=0;claimAt=0;migratedSlots.clear();migrationProofs.clear();migrationEpoch=0;hostIdentity="host";signalLostAt=0;recoveryBannerUntil=guestHoldUntil=0;if(claim){const old=claim;claim=null;try{old.destroy()}catch{}}clearInput();hostBefore.clear();client.reset();
  for(const c of connections.values())try{c.close()}catch{}
  connections.clear();if(peer)try{peer.destroy()}catch{}
  peer=null;hostConn=null;world=null;state=null;previous=null;playersById=new Map();previousById=new Map();capturingPlayer=null;host=false;practice=false;myId="";room="";hostClock.reset();client.reset();arrival.reset();remote.reset();sceneKey="";rtt=null;lastPing=0;match=M.make();finalResults=[];sequence=0;matchSignature="";rankKey="";rankedCache=[];lobbyUI.invalidate();fx.clear();fade.clear();
  setPhase("home");history.replaceState(null,"",location.pathname);notice(message);
 }
 let launchUntil=0,scoreUntil=0,scoreDelta=0,announcedRound=-1,lastAbilityRequest=0;
 function arcadeFeedback(now){
  const banner=$("launch-banner");if(banner){banner.hidden=!(playing()&&now<launchUntil);if(!banner.hidden)banner.textContent="LIFTOFF!"}
  const score=$("score-feedback");if(score){score.hidden=now>=scoreUntil||state?.matchPhase!=="playing"||!playing();if(!score.hidden)score.textContent="+"+scoreDelta+" POINT"+(scoreDelta===1?"":"S")}
 }
 function accept(m){
  if(!m||m.t!=="state"||!Array.isArray(m.players)||!m.target||!Number.isFinite(m.frame))return;const q=m.players.find(p=>p.id===myId);if((!q&&!m.spectators?.some(p=>p.id===myId))||!Number.isFinite(m.seq)||state&&m.seq<=state.seq)return;
  const changed=!state||state.matchPhase!==m.matchPhase||state.round!==m.round;
  if(!changed&&m.matchPhase==="playing"&&m.settings?.powers){const a=m.settings.abilityReady?.[myId]||0,b=state.settings?.abilityReady?.[myId]||0;if(a>b||a<b&&a<=m.frame)audio.ability()}
  if(!host&&migrationCheckpoint&&(migrationCheckpoint.packet.match.round!==m.round||migrationCheckpoint.packet.match.phase!==m.matchPhase))migrationCheckpoint=null;
  if(state&&state.round===m.round&&state.matchPhase==="playing"&&(m.matchPhase==="playing"||m.matchPhase==="finished")){let own=false,other=false;for(const p of m.players){const old=playersById.get(p.id);if(!old)continue;if(p.crashes>old.crashes){fx.burst(p,p.id===myId);if(p.id===myId){own=true;clearInput()}else other=true}if(p.score>old.score){fx.point(p,p.score-old.score);if(p.id===myId){audio.score();scoreDelta=p.score-old.score;scoreUntil=performance.now()+1100;}}}if(own||other)audio.explosion(own?1:.5)}
  if(!changed&&m.matchPhase==="playing"&&state.target.id!==m.target.id){perf.capture();fade.start(state.target)}
  if(changed){fade.clear();lastBeep="";if(m.matchPhase!=="finished")fx.clear();if(m.matchPhase==="finished"&&state?.matchPhase==="playing"&&m.results.some(p=>p.id===myId&&p.rank===1)){audio.victory()}if(m.matchPhase==="playing"&&state?.matchPhase==="countdown"&&announcedRound!==m.round){announcedRound=m.round;launchUntil=performance.now()+950;audio.countdown(true)}}
  previous=changed?null:state;previousById=changed?new Map():playersById;
  playersById=new Map();capturingPlayer=null;
  for(const p of m.players){playersById.set(p.id,p);if(!p.dead&&p.contacts>0&&(!capturingPlayer||p.contacts>capturingPlayer.contacts))capturingPlayer=p}
  state=m;receivedAt=performance.now();retryAt=retryUntil=0;if(claim){const old=claim;claim=null;try{old.destroy()}catch{}}if(staleInput){staleInput=false;client.reset();remote.reset();}
  lobbySceneKey=m.matchPhase==="lobby"?JSON.stringify([m.settings.arena,m.target,m.players.map(q=>[q.id,q.x,q.y,q.a,q.skin,q.name,q.color,q.dead])]):"";
  if(changed){arrival.reset();remote.reset();clearInput();client.reset();hostBefore.clear();sceneKey="";rankSignature="";matchSignature="";rankKey="";lobbyUI.invalidate()}
  if(!host&&m.matchPhase==="playing"){if(perf.enabled)arrival.record(m.frame,receivedAt);else arrival.reset()}
  if(!host&&m.matchPhase==="playing")remote.push(m,receivedAt);
  if(!host&&q&&m.matchPhase==="playing"){const t=perf.mark();try{client.reconcile(q,previousById.get(myId),m.target,receivedAt,m.settings,m.gravity,m.boost,rtt)}catch(e){client.reset();console.warn("Local prediction unavailable",e)}perf.endSection("network",t)}
  if(phase==="connecting"){saveResume();enter()}
 }
 function makeSnapshot(now=performance.now()){
  return {...E.snapshot(world),spectators:[...connections.values(),...Array.from(reserved.values(),r=>r.c)].filter(c=>c.spectator).map(c=>({id:c.peer,name:c.name})),settings:{...match.settings,locked:roomPolicy.locked,spectatorsAllowed:roomPolicy.spectators,...(match.settings.powers?{abilityReady:Object.fromEntries([...world.players.values()].map(p=>[p.id,p.abilityReady||0])),powerOrb:world.powerOrb}:{})},overtime:match.overtime,reason:match.reason,seq:++sequence,round:match.round,matchPhase:match.phase,remainingMs:M.remaining(match,now),results:match.phase==="finished"?finalResults:[]};
 }
 // Keep a bounded, independent recovery checkpoint on each capable guest.
 function distributeCheckpoint(now=performance.now(),force=false){
  if(!host||!world||migrationWait||signalLostAt||typeof E.checkpoint!=="function"||(!force&&now-lastCheckpointAt<1000))return;
  lastCheckpointAt=now;
  const recipients=[...connections.values()].filter(c=>c.joined&&c.open&&c.migration&&c.proof&&!c.spectator&&backlog(c)<2048);
  if(!recipients.length)return;
  const eligible=recipients.map(c=>c.peer).sort();
  const nominee=eligible[0]||null;if(nominee!==migrationNominee){migrationNominee=nominee;nomineeAckAt=0}
  const packet={t:"migration-checkpoint",version:2,room,seq:sequence,nominee,epoch:migrationEpoch,hostId:myId,policy:{...roomPolicy},removed:[...removedPeers].slice(0,256),proofs:Object.fromEntries([...connections.values()].filter(c=>c.joined&&c.migration&&c.proof&&!c.spectator).map(c=>[c.peer,c.proof])),physics:E.checkpoint(world),match:{phase:match.phase,round:match.round,settings:{...match.settings},remainingMs:M.remaining(match,now),overtime:match.overtime,reason:match.reason,results:finalResults},roster:[...connections.values()].filter(c=>c.joined&&c.migration&&c.proof&&!c.spectator).map(c=>c.peer).sort()};
  for(const c of recipients)send(c,packet);
 }
 function receiveCheckpoint(m){
  if(m.version!==2||!Number.isSafeInteger(m.epoch)||m.epoch< migrationEpoch||typeof m.hostId!=="string"||!m.proofs||m.room!==room||!Number.isSafeInteger(m.seq)||m.seq<0||migrationCheckpoint&&m.seq<=migrationCheckpoint.packet.seq||!m.physics||!Array.isArray(m.physics.players)||m.physics.players.length>E.MAX||!m.physics.players.some(p=>p.id===myId)||!m.match||!["lobby","countdown","playing","finished"].includes(m.match.phase)||!Number.isFinite(m.match.remainingMs)||!Array.isArray(m.roster)||m.roster.length>E.MAX||!m.roster.includes(myId))return;
  if(typeof m.nominee!=="string"||!m.roster.includes(m.nominee)||!m.roster.every(id=>typeof id==="string"&&/^[a-f0-9]{64}$/.test(m.proofs[id]||"")))return;
  migrationEpoch=m.epoch;hostIdentity=m.hostId;
  migrationCheckpoint={packet:m,receivedAt:performance.now()};
  if(m.nominee===myId)send(hostConn,{t:"migration-ack",seq:m.seq});
 }
 function publish(){if(!world||signalLostAt)return;const m=makeSnapshot();accept(m);broadcast(m);distributeCheckpoint(performance.now(),true)}
 function resetWorld(){
  hostBefore.clear();client.reset();
  const roster=[...world.players.values()];
  world=E.make(Math.random,match.settings.mode,match.settings.arena);for(let i=0;i<roster.length;i++){const p=roster[i];E.add(world,p.id,p.name,p.color,p.skin,p.team,p.trailStyle);world.players.get(p.id).ready=p.id===myId||isBot(p.id);}
  finalResults=[];hostClock.reset();lastTick=performance.now();clearInput();
 }
 function isBot(id){return typeof id==="string"&&id.startsWith("cpu:")}
 function botCount(){return [...(world?.players.values()||[])].filter(p=>isBot(p.id)).length}
 function setBots(count){
  if(!host||!world||match.phase!=="lobby"||migrationWait||signalLostAt)return;
  const bots=[...world.players.values()].filter(p=>isBot(p.id)),humans=world.players.size-bots.length;
  count=Math.max(practice?1:0,Math.min(E.MAX-humans,Math.floor(Number(count)||0)));
  while(bots.length>count){E.remove(world,bots.pop().id)}
  for(let i=1;bots.length<count&&i<=E.MAX;i++){const id="cpu:"+i;if(world.players.has(id))continue;if(E.add(world,id,"CPU "+i,undefined,undefined,balancedTeam())){const p=world.players.get(id);p.ready=true;bots.push(p)}}
  publish();
 }
 function practiceRoom(){
  if(phase!=="home")return;
  const n=$("name").value.trim().slice(0,20)||"Pilot";$("name").value=n;
  clearResume();session++;host=true;practice=true;room="LOCAL";myId="host";match=M.make();match.settings=M.settings({practice:true});
  setPhase("connecting");
  try{world=E.make();E.add(world,myId,n);world.players.get(myId).ready=true;setBots(3)}catch(e){console.error(e);leave("Unable to initialize practice physics.")}
 }
 function startMatch(){
  if(!host||!world||migrationWait||signalLostAt||[...reserved.values()].some(r=>!r.c.spectator)||(match.settings.mode==="team"&&new Set([...world.players.values()].map(p=>p.team)).size<2)||![...world.players.values()].every(p=>p.ready)||!M.start(match,performance.now(),world.players.size))return;
  resetWorld();publish();
 }
 function balancedTeam(){const count=[0,0];for(const p of world.players.values())count[p.team===1?1:0]++;return count[0]<=count[1]?0:1}
 function removeGuest(id){
  if(!host||!world||id===myId||migrationWait)return;
  const c=connections.get(id),r=reserved.get(id);if(!c&&!r&&!world.players.has(id))return;
  const label=world.players.get(id)?.name||c?.name||r?.c?.name||"player";
  if(practice&&isBot(id)&&botCount()<=1)return;if(!isBot(id)&&!window.confirm("Remove "+label+" from this room?"))return;
  if(!isBot(id))removedPeers.add(id);if(removedPeers.size>256)removedPeers.delete(removedPeers.values().next().value);
  connections.delete(id);reserved.delete(id);migratedSlots.delete(id);migrationProofs.delete(id);E.remove(world,id);
  if(c){send(c,{t:"error",message:"The host removed you from this room."});setTimeout(()=>{try{c.close()}catch{}},300)}
  publish();
 }
 function cancelMatch(){
  if(!host||!world||migrationWait||!["playing","countdown"].includes(match.phase)||!window.confirm("Cancel this match and return everyone to the lobby?"))return;
  Object.assign(match,{phase:"lobby",startAt:0,endAt:0,overtime:false,reason:""});resetWorld();publish();
 }
 function moderationHud(){
  const panel=$("room-management");if(!panel)return;panel.hidden=!host;if(!host||!world)return;$("room-lock").parentElement.hidden=practice;$("room-spectators").parentElement.hidden=practice;
  $("room-lock").checked=roomPolicy.locked;$("room-spectators").checked=roomPolicy.spectators;
  $("cancel-match").hidden=!["playing","countdown"].includes(match.phase);
  const rows=[...world.players.values()].map(p=>({id:p.id,name:p.name,team:p.team,player:true})).concat([...connections.values(),...Array.from(reserved.values(),r=>r.c)].filter(c=>c.spectator).map(c=>({id:c.peer,name:c.name,player:false})));
  const sig=JSON.stringify([match.phase,match.settings.mode,myId,rows,Array.from(reserved.keys()),migrationWait>0]);if(sig===moderationSignature)return;moderationSignature=sig;
  const list=$("manage-players");list.replaceChildren();
  for(const p of rows){const row=document.createElement("div");row.className="manage-row";const name=document.createElement("span");name.textContent=p.name+(p.id===myId?" (host)":reserved.has(p.id)?" (reconnecting)":p.player?"":" (spectator)");row.append(name);
   if(p.player&&match.settings.mode==="team"&&match.phase==="lobby"){const team=document.createElement("select");team.setAttribute("aria-label","Team for "+p.name);for(const [i,label] of ["Blue","Orange"].entries()){const o=document.createElement("option");o.value=i;o.textContent=label;team.append(o)}team.value=String(p.team);team.disabled=!!migrationWait;team.addEventListener("change",()=>{if(host&&match.phase==="lobby"&&!migrationWait&&world.players.has(p.id)){world.players.get(p.id).team=Number(team.value)===1?1:0;publish()}});row.append(team)}
   if(p.id!==myId){const b=document.createElement("button");b.textContent="Remove";b.disabled=!!migrationWait;b.setAttribute("aria-label","Remove "+p.name);b.addEventListener("click",()=>removeGuest(p.id));row.append(b)}list.append(row)}
 }
 function returnLobby(){
  if(!host||!world||migrationWait||signalLostAt||!M.lobby(match))return;
  resetWorld();publish();
 }
 function updateMatch(now,dt){
  const before=match.phase;M.advance(match,now,[...world.players.values()]);
  if(before!==match.phase){hostClock.reset();clearInput();if(match.phase==="finished")finishMatch();else publish()}
  if(match.phase!=="playing")return;
  E.input(world,myId,controls());
  for(const c of connections.values())if(!c.spectator&&performance.now()-(c.lastInputAt||0)>INPUT_TIMEOUT&&!c.inputExpired){E.input(world,c.peer,{});c.inputExpired=true}
  hostClock.advance(before==="playing"?dt:0,()=>{
   hostBefore.clear();for(const p of world.players.values())if(!p.dead)hostBefore.set(p.id,{x:p.x,y:p.y,a:p.a});
   E.driveBots(world,match.settings.botDifficulty,match.settings.powers);E.step(world,match.settings.powers);
   if(match.settings.mode==="race"||match.settings.mode==="survival"||match.overtime){M.advance(match,now,[...world.players.values()]);if(match.phase==="finished")finishMatch()}
  },()=>match.phase==="playing");
 }
 function finishMatch(){finalResults=M.results(E.snapshot(world).players,match.settings.mode);clearInput();publish()}
 function lobbyAction(type,value){
  if(migrationWait||guestHoldUntil||staleInput||state?.matchPhase!=="lobby"||(!localPlayer()&&type!=="play"))return;
  if(host){applyLobby(myId,type,value);publish()}else send(hostConn,{t:"lobby",action:type,value})
 }
 function changeCosmetic(type,id){
  if(state?.matchPhase!=="lobby"||!localPlayer())return;
  RocketCosmetics.preview($("rocket-preview"),$("skin-select").value,$("trail-select").value);
  lobbyAction(type,$(id).value);
 }
 function applyLobby(id,type,value){
  if(match.phase!=="lobby")return;const p=world.players.get(id);if(!p)return;
  if(type==="ready")p.ready=value===true;
  if(type==="skin"&&RocketCosmetics.skinIds.includes(value))p.skin=value;
  if(type==="trail"&&RocketCosmetics.trailIds.includes(value))p.trailStyle=value;
 }
 function changeSettings(){
  if(!host||migrationWait||signalLostAt||match.phase!=="lobby")return;
  match.settings=M.settings({mode:$("mode-select").value,minutes:$("duration-select").value,arena:$("arena-select").value,powers:$("powers-select")?.checked===true,botDifficulty:$("bot-difficulty").value,practice});
  resetWorld();
  publish()
 }
 function clockText(ms){const seconds=Math.max(0,Math.ceil(ms/1000));return Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")}
 function remainingNow(){
  if(!host&&(guestHoldUntil||retryUntil||staleInput)&&state)return state.remainingMs;
  if(host)return M.remaining(match,performance.now());
  if(!state)return M.DURATION;
  if(state.overtime)return 0;
  if(state.matchPhase==="lobby"||state.matchPhase==="finished")return state.remainingMs;
  return Math.max(0,state.remainingMs-(performance.now()-receivedAt)-Math.min(250,(rtt||0)/2));
 }
 // Awards are derived from the authoritative final results, not client-side estimates.
 function renderAwards(rows){
  const panel=$("match-awards");if(!panel)return;panel.replaceChildren();
  if(!rows.length)return;
  const maxScore=Math.max(...rows.map(p=>p.score)),minCrashes=Math.min(...rows.map(p=>p.crashes)),maxCrashes=Math.max(...rows.map(p=>p.crashes)),longest=Math.max(...rows.map(p=>p.longest||0));
  const awards=[
   ["Top scorer",maxScore>0?rows.filter(p=>p.score===maxScore):[],maxScore+" pts"],
   ["Cleanest flight",rows.filter(p=>p.crashes===minCrashes),minCrashes+" crashes"],
   ["Endurance pilot",longest>0?rows.filter(p=>(p.longest||0)===longest):[],Math.floor(longest/60)+"s"],
   ["Crash king",maxCrashes>0?rows.filter(p=>p.crashes===maxCrashes):[],maxCrashes+" crashes"]
  ];
  for(const [title,winners,value] of awards){if(!winners.length)continue;const card=document.createElement("div");card.className="award-card";const label=document.createElement("span");label.className="label";label.textContent=title;const names=document.createElement("strong");names.textContent=winners.map(p=>p.name+(p.id===myId?" (you)":"")).join(", ");const detail=document.createElement("small");detail.textContent=value+(winners.length>1?" · Shared award":"");card.append(label,names,detail);panel.append(card)}
 }
 function renderMatchSummary(rows){
  const panel=$("match-summary");if(!panel)return;
  const total=rows.reduce((a,p)=>a+p.score,0),crashes=rows.reduce((a,p)=>a+p.crashes,0),mine=rows.find(p=>p.id===myId);
  panel.textContent=rows.length+" pilots · "+total+" total points · "+crashes+" crashes"+(mine?" · Your rank #"+mine.rank:"");
 }
 function matchHud(){
  const mode=state.matchPhase,ms=remainingNow(),local=localPlayer(),settings=state.settings;
  setText("match-timer",state.overtime&&mode==="playing"?"OT":mode==="countdown"?clockText(settings.minutes*60000):clockText(ms));
  $("match-timer").classList.toggle("danger",mode==="playing"&&ms<=30000);
  setText("match-stage",mode==="lobby"?"Waiting to start":mode==="countdown"?"Get ready":mode==="playing"?(state.overtime?"Sudden death":"Round "+state.round):"Finished");
  $("match-overlay").hidden=mode==="playing";$("match-overlay").dataset.phase=mode;$("lobby-settings").hidden=mode!=="lobby";
  setText("arena-name",RocketArenas.get(settings.arena).name);
  if(mode==="lobby")lobbyUI.update(state,local,host,myId);
  else {
   $("join-next").hidden=true;$("ready-button").hidden=true;$("start-match").hidden=true;
  }
  $("rematch").hidden=!(host&&mode==="finished");$("final-ranks").hidden=mode!=="finished";if($("post-match"))$("post-match").hidden=mode!=="finished";
  setText("match-title",mode==="lobby"?"Ready to launch?":mode==="countdown"?String(Math.max(1,Math.ceil(ms/1000))):mode==="finished"?state.reason:"");
  if(mode==="countdown")setText("match-copy","Get ready to fly!");
  const beep=mode==="countdown"?"start-"+Math.ceil(ms/1000):mode==="playing"&&!state.overtime&&ms<=10000&&ms>0?"end-"+Math.ceil(ms/1000):"";
  if(beep&&beep!==lastBeep){audio.countdown();lastBeep=beep}
  const sig=mode==="finished"?JSON.stringify([state.round,state.results]):"";
  if(mode==="finished"){
   const winners=state.results.filter(p=>p.rank===1);$("match-overlay").dataset.outcome=winners.some(p=>p.id===myId)?"winner":"results";
   setText("match-copy",winners.length?(settings.mode==="team"?(new Set(winners.map(p=>p.team)).size>1?"Teams tied":"Team "+(winners[0].team===0?"Blue":"Orange")+" wins")+" · "+winners[0].teamScore+" pts":winners.map(p=>p.name).join(", ")+(winners.length>1?" tie!":" wins!")+" · "+winners[0].score+" pts"):"No finishers.");
   if(sig!==matchSignature){
    renderAwards(state.results);renderMatchSummary(state.results);
    const rows=state.results.map(p=>{const row=document.createElement("div");row.className="result-row";const rank=document.createElement("span");rank.textContent="#"+p.rank;const n=document.createElement("span");n.textContent=p.name+(p.id===myId?" (you)":"")+" · "+p.crashes+" crashes · "+Math.floor(p.longest/60)+"s survival";n.style.color=p.color;n.title=n.textContent;const score=document.createElement("strong");score.textContent=p.score+" pts";row.append(rank,n,score);RocketArcadeHUD.paint(score);return row});$("final-ranks").replaceChildren(...rows)
   }
  }
  matchSignature=sig;
 }
 function create(){
  if(phase!=="home")return;if(!globalThis.Peer){notice("Online connection library unavailable. Practice is still available.");return}const n=name();if(!n)return;
  const token=++session;host=true;room=code();myId="host";setPhase("connecting");notice("Creating room…");
  try{peer=new Peer(prefix+room.toLowerCase(),{debug:0})}catch{leave("Unable to initialize online rooms.");return}
  pending=setTimeout(()=>{if(session===token&&phase==="connecting")leave("Room creation timed out. Try again.")},15000);
  peer.on("open",()=>{if(session!==token||world)return;try{world=E.make();E.add(world,myId,n);world.players.get(myId).ready=true;publish()}catch(e){console.error(e);leave("Unable to initialize physics.")}});
  bindHost(peer,token);
 }
 function bindHost(server,token){
  server.on("connection",c=>{
   if(session!==token){c.close();return}
   const timer=setTimeout(()=>{if(!c.joined)c.close()},8000);
   c.on("data",async m=>{
    if(session!==token||!world||!m||typeof m!=="object")return;
    perf.packet(m);
    if(m.t==="join"&&!c.joined){
     if(c.joining)return;c.joining=true;
     const proof=await resumeProof(m.resume);if(session!==token||!world||!c.open)return;c.proof=proof;
     const n=typeof m.name==="string"?m.name.trim().slice(0,20):"";
     if(isBot(c.peer)||c.peer==="host"){send(c,{t:"error",message:"Reserved player identity."});setTimeout(()=>c.close(),300);return}
     if(removedPeers.has(c.peer)){send(c,{t:"error",message:"The host removed you from this room."});setTimeout(()=>c.close(),300);return}
     const active=connections.get(c.peer);if(active&&active.resume&&m.resume===active.resume){connections.delete(c.peer);reserved.set(c.peer,{c:active,until:performance.now()+RECONNECT_MS});E.input(world,c.peer,{});try{active.close()}catch{}}
     if(expired.has(c.peer)){send(c,{t:"error",message:"Your reconnect window expired. Join again to spectate or play in the next round."});setTimeout(()=>c.close(),500);return}
     const saved=reserved.get(c.peer);if(migratedSlots.has(c.peer)&&world.players.has(c.peer)&&!connections.has(c.peer)){if(!proof||migrationProofs.get(c.peer)!==proof){send(c,{t:"error",message:"Unable to verify recovered player identity."});setTimeout(()=>c.close(),500);return}const p=world.players.get(c.peer);migrationProofs.delete(c.peer);migratedSlots.delete(c.peer);c.name=p.name;c.spectator=false;c.resume=typeof m.resume==="string"&&/^[a-f0-9]{32}$/.test(m.resume)?m.resume:"";}else if(saved){if(saved.until<performance.now()||m.resume!==saved.c.resume){send(c,{t:"error",message:"Unable to resume this session."});setTimeout(()=>c.close(),500);return}reserved.delete(c.peer);c.name=saved.c.name;c.spectator=saved.c.spectator;c.resume=saved.c.resume;}else{
     if(roomPolicy.locked){send(c,{t:"error",message:"This room is locked to new players."});setTimeout(()=>c.close(),300);return}
     if(!n||connections.has(c.peer)||connections.size+reserved.size>=16){send(c,{t:"error",message:"Room unavailable or full."});setTimeout(()=>c.close(),500);return}
     c.name=n;c.spectator=m.watch===true||match.phase!=="lobby"||world.players.size>=E.MAX;
     if(c.spectator&&!roomPolicy.spectators){send(c,{t:"error",message:"Spectators are not allowed in this room."});setTimeout(()=>c.close(),300);return}
     if(!c.spectator&&!E.add(world,c.peer,n,undefined,undefined,balancedTeam())){send(c,{t:"error",message:"Unable to join."});setTimeout(()=>c.close(),500);return}
     c.resume=typeof m.resume==="string"&&/^[a-f0-9]{32}$/.test(m.resume)?m.resume:"";}
     c.migration=m.migration===1;c.makeWireEncoder=m.wire===8?RocketWire.safeEncoder:m.wire===6?RocketWire.binaryEncoder:m.wire===5?RocketWire.streamEncoder:null;c.wireEncoder=c.makeWireEncoder?c.makeWireEncoder():null;c.joined=true;c.lastInputAt=performance.now();c.inputExpired=false;clearTimeout(timer);connections.set(c.peer,c);if(migrated){send(c,{t:"migration-resumed",room,epoch:migrationEpoch});send(c,{t:"migration-status",room,epoch:migrationEpoch,waiting:!!migrationWait})}publish();
    }else if(c.joined&&connections.get(c.peer)===c){if(m.t==="migration-ack"){if(c.peer===migrationNominee&&Number.isSafeInteger(m.seq)&&m.seq<=sequence&&m.seq>=0)nomineeAckAt=performance.now()}else if(m.t==="leave"){c.resume="";c.close()}else if(m.t==="ability"&&match.settings.powers&&!migrationWait&&!signalLostAt&&!c.spectator&&match.phase==="playing"&&(match.overtime||performance.now()<match.endAt)){if(E.ability(world,c.peer,m.ability))publish()}else if(m.t==="input"&&!migrationWait&&!signalLostAt&&!c.spectator&&match.phase==="playing"&&(match.overtime||performance.now()<match.endAt)){c.lastInputAt=performance.now();c.inputExpired=false;E.input(world,c.peer,m.k)}else if(m.t==="lobby"&&!migrationWait&&!signalLostAt){if(c.spectator&&m.action==="play"&&match.phase==="lobby"&&E.add(world,c.peer,c.name,undefined,undefined,balancedTeam())){c.spectator=false;publish()}else if(!c.spectator){applyLobby(c.peer,m.action,m.value);publish()}}else if(m.t==="ping"&&Number.isFinite(m.time))send(c,{t:"pong",time:m.time})}
   });
   function disconnected(){clearTimeout(timer);if(session!==token||connections.get(c.peer)!==c)return;connections.delete(c.peer);if(world){E.input(world,c.peer,{});if(c.resume){reserved.set(c.peer,{c,until:performance.now()+RECONNECT_MS});}else E.remove(world,c.peer);publish()}}
   c.on("close",disconnected);c.on("error",disconnected);
  });
  server.on("error",e=>{if(session===token){if(e.type==="unavailable-id"&&host){leave("The room address is no longer available.");return}if(phase==="connecting")leave("Unable to create room ("+(e.type||"network error")+"). Try again.");else $("connection").textContent="Signaling connection interrupted. Existing players may still be connected."}});
 }
 function join(){if(!globalThis.Peer){notice("Online connection library unavailable. Practice is still available.");return}
  if(phase!=="home")return;const n=name();if(!n)return;const requested=$("code").value.trim().toUpperCase();if(!pattern.test(requested)){notice("Enter a valid four-character room code.");return}
  const saved=readResume(),resuming=saved?.room===requested&&typeof saved.id==="string"&&/^[a-f0-9]{32}$/.test(saved.key||"");
  const token=++session;host=false;resumeKey=resuming?saved.key:Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("");room=requested;setPhase("connecting");notice("Joining "+room+"…");
  try{peer=new Peer(resuming?saved.id:undefined,{debug:0})}catch{leave("Unable to initialize online rooms.");return}
  pending=setTimeout(()=>{if(session===token&&phase==="connecting")leave("Could not reach that room. Check the code and try again.")},15000);
  guestConnect=()=>{if(session!==token||!peer||peer.disconnected||peer.destroyed)return;const conn=peer.connect(prefix+room.toLowerCase(),{reliable:true});hostConn=conn;const wireDecoder=RocketWire.safeDecoder();
   conn.on("open",()=>{if(session===token&&hostConn===conn)send(conn,{t:"join",wire:8,migration:1,resume:resumeKey,name:n,watch:$("watch-only").checked})});
   conn.on("data",m=>{if(session!==token||hostConn!==conn)return;perf.packet(m);if(m?.t==="migration-status"&&m.room===room&&m.epoch===migrationEpoch){const was=guestHoldUntil;guestHoldUntil=m.waiting?performance.now()+12000:0;if(guestHoldUntil&&!was)clearInput();if(was&&!guestHoldUntil)recoveryBannerUntil=performance.now()+4000;return}if(m?.t==="migration-resumed"&&m.room===room&&Number.isSafeInteger(m.epoch)&&m.epoch>migrationEpoch){migrationEpoch=m.epoch;recoveryBannerUntil=performance.now()+4000;state=null;previous=null;playersById.clear();previousById.clear();client.reset();remote.reset();migrationCheckpoint=null;return}if(m?.t==="migration-checkpoint"){receiveCheckpoint(m);return}if(m?.t==="room-closed"){leave("The host ended the room. Create or join another room.");return}if(m&&m.t==="error"){leave(String(m.message||"Unable to join."));return}if(m?.t==="pong"&&Number.isFinite(m.time)){const sample=performance.now()-m.time;if(sample>=0&&sample<5000)rtt=rtt===null?sample:rtt*.75+sample*.25;return}accept(wireDecoder.unpack(m))});
   function retry(){if(session!==token||hostConn!==conn)return;if(phase!=="game"){leave("Connection to the host was lost.");return}hostConn=null;staleInput=true;clearInput();client.reset();remote.reset();if(!retryUntil)retryUntil=performance.now()+RECONNECT_MS;retryAt=performance.now()+1000;try{conn.close()}catch{}}
   conn.on("close",retry);conn.on("error",retry);
  };const joiningPeer=peer;peer.on("open",id=>{if(session!==token||host||peer!==joiningPeer)return;myId=id;if(!hostConn&&(!retryUntil||performance.now()<retryUntil))guestConnect?.()});
  peer.on("error",e=>{if(session===token&&!host&&peer===joiningPeer){if(phase==="connecting")leave("Unable to join ("+(e.type||"network error")+"). Check the room code.");else $("connection").textContent="Signaling connection interrupted."}});
 }
 // Claim the existing room address through PeerJS; never promote before it is granted.
 function attemptTakeover(now){
  const cp=migrationCheckpoint?.packet;
  if(host||claim||!retryUntil||now<claimAt||now-receivedAt<6000||!cp||!cp.roster.includes(myId)||now-receivedAt<6000+(cp.nominee===myId?0:4000+cp.roster.indexOf(myId)*1000)||performance.now()-migrationCheckpoint.receivedAt>25000||typeof E.restore!=="function")return;
  claimAt=now+4000;const token=session;let candidate;
  try{candidate=new Peer(prefix+room.toLowerCase(),{debug:0})}catch{return}
  claim=candidate;
  const abandon=()=>{if(claim!==candidate)return;claim=null;try{candidate.destroy()}catch{}};
  candidate.on("error",abandon);
  setTimeout(abandon,3500);
  candidate.on("open",()=>{
   if(claim!==candidate||session!==token||host||!retryUntil){abandon();return}
   let restored;try{restored=E.restore(cp.physics)}catch{abandon();return}
   claim=null;const oldPeer=peer;const oldConn=hostConn;hostConn=null;peer=candidate;host=true;guestConnect=null;
   try{oldConn?.close();oldPeer?.destroy()}catch{}
   world=restored;roomPolicy={locked:cp.policy?.locked===true,spectators:cp.policy?.spectators!==false};for(const id of Array.isArray(cp.removed)?cp.removed.slice(0,256):[])if(typeof id==="string")removedPeers.add(id);migrationEpoch=cp.epoch+1;hostIdentity=myId;E.remove(world,cp.hostId);
   for(const p of world.players.values())if(p.id!==myId&&!isBot(p.id)){if(cp.roster.includes(p.id)&&cp.proofs[p.id]){migratedSlots.add(p.id);migrationProofs.set(p.id,cp.proofs[p.id])}else E.remove(world,p.id)}
   const n=performance.now(),m=cp.match;match=M.make();Object.assign(match,{phase:m.phase,round:m.round,settings:M.settings(m.settings),overtime:!!m.overtime,reason:m.reason||"",startAt:n+Math.max(0,m.remainingMs),endAt:m.overtime?Infinity:n+Math.max(0,m.remainingMs)+(m.phase==="countdown"?m.settings.minutes*60000:0)});
   finalResults=Array.isArray(m.results)?m.results:[];sequence=cp.seq;state=null;previous=null;playersById.clear();previousById.clear();retryUntil=retryAt=0;staleInput=false;migrated=true;migrationWait=n+8000;recoveryBannerUntil=n+4000;clearResume();hostClock.reset();client.reset();remote.reset();clearInput();bindHost(candidate,token);
   setText("role","You are hosting · Room recovered");setText("connection","Host changed · waiting for players");publish();
  });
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
 function recoveryHud(now){
  const panel=$("recovery-overlay");if(!panel)return;
  let title="",copy="",seconds=null;
  if(host&&signalLostAt){title="Connection interrupted";copy="The host is reconnecting to the room service.";seconds=Math.max(0,Math.ceil((signalLostAt+15000-now)/1000))}
  else if(host&&migrationWait){title="Restoring the match";copy="You are the new host. Waiting for remaining players.";seconds=Math.max(0,Math.ceil((migrationWait-now)/1000))}
  else if(!host&&retryUntil){title=claim?"Recovering the room":"Reconnecting to host";copy=claim?"Attempting to take over as host.":"Waiting for the host or a backup player. Controls are paused.";seconds=Math.max(0,Math.ceil((retryUntil-now)/1000))}
  else if(!host&&guestHoldUntil){title="Restoring the match";copy="A new host is ready. Waiting for remaining players."}
  else if(!host&&staleInput){title="Connection unstable";copy="Controls are paused until updates resume."}
  panel.hidden=!title;setText("recovery-title",title);setText("recovery-copy",copy);setText("recovery-time",seconds===null?"":seconds+"s remaining");
  const banner=$("recovery-banner");if(banner){banner.hidden=!!title||now>=recoveryBannerUntil;setText("recovery-banner",host?"Room recovered · You are the host":"Room recovered · Connected to the new host")}
  const matchOverlay=$("match-overlay");if(title&&matchOverlay)matchOverlay.hidden=true;
 }
 function syncFlightControls(){const p=localPlayer(),active=phase==="game"&&playing()&&!!p&&!p.dead&&!p.eliminated;$("game").classList.toggle("flight-active",phase==="game"&&state?.matchPhase==="playing"&&!!p);if(!active&&(keys.size||pointers.size))clearInput();for(const b of document.querySelectorAll(".mobile-flight [data-key]"))if(b.disabled===!!active)b.disabled=!active;}
 function hud(){
  syncFlightControls();moderationHud();arcadeFeedback(performance.now());abilityHud();
  if(!state){recoveryHud(performance.now());return;}
  const p=localPlayer();
  $("game").classList.toggle("spectator-view",!p);
  // Rank order depends on scoring/identity, not position, velocity or survival-frame counters.
  const key=JSON.stringify([state.settings.mode,state.players.map(q=>[q.id,q.name,q.color,q.skin,q.team,q.score,q.crashes,q.eliminated,q.eliminatedAt])]);
  if(key!==rankKey){rankKey=key;rankedCache=M.results(state.players,state.settings.mode)}
  const ranked=rankedCache;
  setText("score",p?p.score.toLocaleString():"—");setText("position",p?"#"+(ranked.find(q=>q.id===myId)?.rank||1):"—");
  setText("progress",p?Math.floor(p.contacts/captureFrames()*100)+"%":"—");setText("count",state.players.length+"/"+E.MAX);
  setText("event",state.event&&state.frame-state.event.frame<240?state.event.text:"");
  setText("status",state.matchPhase!=="playing"?"":!p?"Spectating":p.eliminated?"Eliminated · Watch the remaining rockets":p.dead?p.reason+" · Respawning in "+p.respawn.toFixed(1)+"s":"Compete for the landing platform!");
  rankRows(ranked);setText("spectator-count",state.spectators.length+" watching");matchHud();recoveryHud(performance.now());
  if(host){const flow=health();setText("connection",practice?"Local practice · No network required":migrationWait?"Host changed · waiting for players":flow.limited?"Network congestion · adapting "+flow.limited+" connection"+(flow.limited===1?"":"s"):migrationNominee&&performance.now()-nomineeAckAt<3000&&nomineeAckAt>0?"Backup host ready":migrationNominee?"Preparing backup host…":"")}else{const age=performance.now()-receivedAt;setText("connection",retryUntil?"Reconnecting to host… "+Math.max(0,Math.ceil((retryUntil-performance.now())/1000))+"s":age>1500?"Connection interrupted · waiting for host":age>500?"Connection unstable · controls paused":rtt===null?"Measuring connection…":(rtt<100?"Good":rtt<200?"Fair":"Poor")+" connection · "+Math.round(rtt)+" ms ping")}
 }
 const render=RocketRender.create($("field"),E.W,E.H,E.FLOOR);
 function draw(now){
  if(!state)return;const W=E.W,H=E.H,FLOOR=E.FLOOR;
  const arena=RocketArenas.get(state.settings.arena),span=arena.right-arena.left;
  const key=lobbySceneKey;
  if(key&&key===sceneKey&&!render.needsRefresh(state.settings.arena))return;
  if(!render.prepare(state.settings.arena))return;sceneKey=key;
  const p=state.target,capturer=capturingPlayer,progress=(capturer?.contacts||0)/captureFrames();
  g.save();g.translate(fx.offset(),fx.offset());
  fade.draw(g);RocketRender.platform(g,p,capturer?.color||"#79e5b5",progress);
  const orb=state.settings?.powerOrb;if(state.settings?.powers&&orb&&Number.isFinite(orb.x)&&Number.isFinite(orb.y)){g.save();g.translate(orb.x,orb.y);g.fillStyle="#132b3a";g.strokeStyle="#9fffe0";g.lineWidth=2;g.beginPath();g.arc(0,0,13,0,Math.PI*2);g.fill();g.stroke();g.fillStyle="#9fffe0";g.beginPath();g.moveTo(2,-9);g.lineTo(-6,2);g.lineTo(0,2);g.lineTo(-2,9);g.lineTo(7,-3);g.lineTo(1,-3);g.closePath();g.fill();g.restore()}
  const mix=state.matchPhase==="lobby"?1:host?hostClock.alpha:Math.max(0,Math.min(1,(now-receivedAt)/Math.max(16,Math.min(60,((state.frame-(previous?.frame??state.frame-2))*E.STEP*1000)))));
  const altitude=[],input=controls(),active=playing(),buffered=!host&&active?remote.sample(now):null;
  for(const q of state.players){
   if(q.dead)continue;const prior=host?hostBefore.get(q.id):previousById.get(q.id),old=prior&&!prior.dead?prior:undefined;
   const lerp=old&&Math.hypot(wrapDiff(q.x,old.x),q.y-old.y)<150;
   const pose=buffered?buffered.pose(q.id,q,arena):lerp?rocketRenderPose(old,q,mix,arena):q;
   let px=pose.x,py=pose.y,angle=pose.a;
   const own=!host&&q.id===myId&&client.active;
   if(own){const p=client.pose(arena);px=p.x;py=p.y;angle=p.a}
   py=Math.max(-ROCKET_MAX_ALTITUDE,py);
   if(py<0){altitude.push({x:px,y:py,vy:q.vy,color:q.color,name:q.name+(q.id===myId?" (you)":""),own:q.id===myId});continue}
   if((own?input.up:q.up)&&active)fx.trail(q.id,px,py,angle,q.color,q.vx,q.vy,now,q.trailStyle);
   if(q.protected&&active){g.strokeStyle=q.color;g.globalAlpha=.5;g.beginPath();g.arc(px,py,14.25,0,Math.PI*2);g.stroke();g.globalAlpha=1}
   for(const dx of px<arena.left+18?[0,span]:px>arena.right-18?[0,-span]:[0]){g.save();g.translate(px+dx,py);g.rotate(angle);RocketRender.rocket(g,q.skin,own?input.up:q.up,0,q.trailStyle,now);g.restore()}
   g.font=q.id===myId?"700 12px sans-serif":"600 11px sans-serif";g.textAlign="center";g.fillStyle=q.color;g.fillText(q.name+(q.id===myId?" (you)":""),px,Math.max(18,py-16));
  }
  fx.draw(g);g.restore();rocketAltitude(g,W,altitude);
  if(active&&!state.overtime&&remainingNow()<=10000){g.save();g.strokeStyle="#ffab75";g.globalAlpha=motion?.matches?.45:.3+.2*Math.sin(now/130);g.lineWidth=2;g.strokeRect(arena.left+1,1,span-2,H-2);g.restore()}
 }
 function frame(now){
  perf.begin(now);let t=perf.mark();
  const elapsed=Math.max(0,now-lastTick),dt=Math.min(.1,elapsed/1000);lastTick=now;
  audio.music(phase!=="game"||staleInput||migrationWait||guestHoldUntil||signalLostAt?"":state?.matchPhase==="finished"?"":state?.matchPhase==="playing"?(state.overtime||remainingNow()<=30000?"urgent":"match"):"lobby");
  if(phase==="game"){
   if(host&&peer?.disconnected){if(!signalLostAt)signalLostAt=now;if(now-signalLostAt>15000){leave("Room signaling was lost. This host can no longer continue.");requestAnimationFrame(frame);return}}else signalLostAt=0;
   if(peer?.disconnected&&!peer.destroyed&&now-signalRetry>5000){signalRetry=now;try{peer.reconnect()}catch{}}
   if(host&&world){
    for(const [id,r] of reserved)if(now>=r.until){reserved.delete(id);expired.add(id);if(expired.size>256)expired.delete(expired.values().next().value);E.remove(world,id);publish()}
    if(migrationWait&&(now>=migrationWait||!migratedSlots.size)){for(const id of migratedSlots)E.remove(world,id);migratedSlots.clear();migrationProofs.clear();migrationWait=0;hostClock.reset();recoveryBannerUntil=now+4000;for(const c of connections.values())send(c,{t:"migration-status",room,epoch:migrationEpoch,waiting:false});publish()}
    if(!migrationWait&&(practice||(peer?.open&&!peer.disconnected&&!peer.destroyed))){updateMatch(performance.now(),dt)}else{hostClock.reset();if(match.phase==="playing"&&!match.overtime)match.endAt+=elapsed;else if(match.phase==="countdown"){match.startAt+=elapsed;match.endAt+=elapsed}}perf.endSection("simulation",t);t=perf.mark();
    const due=!signalLostAt&&now-lastBroadcast>=(match.phase==="playing"?30:150);
    // Keep the same network cadence, but skip duplicate local snapshots on high-refresh displays.
    if(due||(!signalLostAt&&match.phase==="playing"&&world.frame!==state?.frame)){
     const snapshot=makeSnapshot();accept(snapshot);if(due){lastBroadcast=now;broadcast(snapshot);distributeCheckpoint(now)}
    }
    perf.endSection("network",t);
   }
   else{if(guestHoldUntil&&now>=guestHoldUntil)guestHoldUntil=0;if(!retryUntil&&now-receivedAt>5000){const old=hostConn;hostConn=null;staleInput=true;clearInput();client.reset();remote.reset();retryUntil=now+RECONNECT_MS;retryAt=now;try{old?.close()}catch{}}if(retryUntil)attemptTakeover(now);if(retryUntil&&now>=retryUntil){leave("Unable to reconnect to the host.");requestAnimationFrame(frame);return}if(retryAt&&now>=retryAt){retryAt=now+5000;if(!hostConn?.open||now-receivedAt>5000){const old=hostConn;hostConn=null;try{old?.close()}catch{}try{guestConnect?.()}catch{}}}if(now-receivedAt>500&&!staleInput){staleInput=true;clearInput();client.reset()}if(now-lastSend>=100)sendInput();if(!lastPing||now-lastPing>=1000){lastPing=now;send(hostConn,{t:"ping",time:now})}perf.endSection("network",t);t=perf.mark();if(playing()&&now-receivedAt<500)client.advance(dt,controls());perf.endSection("simulation",t)}
   const local=localPlayer(),active=playing()&&local&&!local.dead&&!staleInput,k=controls();audio.move(!!active&&k.up,!!active&&(k.left||k.right));
   t=perf.mark();fx.update(dt);fade.update(dt);draw(now);perf.endSection("render",t);t=perf.mark();if(state?.matchPhase==="lobby"&&local)RocketCosmetics.preview($("rocket-preview"),$("skin-select").value,$("trail-select").value,now);if(now-lastHud>100){lastHud=now;hud()}perf.endSection("ui",t);
  }else audio.stop();perf.finish(now,rtt,!host&&perf.enabled&&state?.matchPhase==="playing"?()=>arrival.summary(now):null);requestAnimationFrame(frame)
 }
 $("lobby-settings").addEventListener("focusout",()=>lobbyUI.invalidate());
 $("mode-select").addEventListener("change",changeSettings);$("duration-select").addEventListener("change",changeSettings);$("arena-select").addEventListener("change",changeSettings);$("powers-select")?.addEventListener("change",changeSettings);for(const b of document.querySelectorAll("[data-ability]"))b.addEventListener("click",()=>{useAbility(b.dataset.ability);$("field").focus({preventScroll:true})});$("join-next").addEventListener("click",()=>lobbyAction("play",true));$("ready-button").addEventListener("click",()=>lobbyAction("ready",!localPlayer()?.ready));$("skin-select").addEventListener("change",()=>changeCosmetic("skin","skin-select"));$("trail-select").addEventListener("change",()=>changeCosmetic("trail","trail-select"));
 $("start-match").addEventListener("click",startMatch);$("rematch").addEventListener("click",returnLobby);
 $("room-lock")?.addEventListener("change",e=>{if(host&&world){roomPolicy.locked=e.target.checked;publish()}});$("room-spectators")?.addEventListener("change",e=>{if(host&&world){roomPolicy.spectators=e.target.checked;publish()}});$("cancel-match")?.addEventListener("click",cancelMatch);
 $("practice").addEventListener("click",practiceRoom);$("bot-count").addEventListener("change",e=>setBots(e.target.value));$("bot-difficulty").addEventListener("change",changeSettings);$("create").addEventListener("click",create);$("join").addEventListener("click",join);$("leave").addEventListener("click",()=>{if(host){for(const c of connections.values())send(c,{t:"room-closed"});leave(practice?"Practice ended.":"You ended the room.")}else{send(hostConn,{t:"leave"});leave("You left the room.")}});
 $("copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(url());$("copy").textContent="Copied!";setTimeout(()=>$("copy").textContent="Copy invite link",1800)}catch{window.prompt("Copy invite link",url())}});
 $("code").addEventListener("keydown",e=>{if(e.key==="Enter")join()});
 addEventListener("keydown",e=>{if(!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!["SELECT","INPUT","TEXTAREA","BUTTON"].includes(e.target?.tagName)&&phase==="game"&&state?.settings?.powers&&playing()&&["1","2","3"].includes(e.key)){e.preventDefault();useAbility({1:"boost",2:"brake",3:"shield"}[e.key])}});
 addEventListener("keydown",e=>{if(phase!=="game"||staleInput||!playing()||!localPlayer()||localPlayer().dead||["SELECT","INPUT","TEXTAREA"].includes(e.target?.tagName)||e.altKey||e.ctrlKey||e.metaKey||!Object.hasOwn(keymap,e.key))return;e.preventDefault();if(keys.has(keymap[e.key]))return;keys.add(keymap[e.key]);sendInput()});
 addEventListener("keyup",e=>{if(Object.hasOwn(keymap,e.key)){keys.delete(keymap[e.key]);sendInput()}});
 addEventListener("blur",clearInput);addEventListener("pagehide",clearInput);screen.orientation?.addEventListener?.("change",clearInput);document.addEventListener("visibilitychange",()=>{if(document.hidden)clearInput()});
 for(const b of document.querySelectorAll("[data-key]")){
  b.addEventListener("pointerdown",e=>{if(phase!=="game"||staleInput||!playing()||!localPlayer()||localPlayer().dead)return;e.preventDefault();try{b.setPointerCapture(e.pointerId)}catch{}pointers.set(e.pointerId,b.dataset.key);b.classList.add("held");sendInput()});
  b.addEventListener("contextmenu",e=>e.preventDefault());
  for(const event of ["pointerup","pointercancel","lostpointercapture"])b.addEventListener(event,e=>{pointers.delete(e.pointerId);if(![...pointers.values()].includes(b.dataset.key))b.classList.remove("held");sendInput()})
 }
 const invite=new URLSearchParams(location.search).get("room")?.toUpperCase();if(invite&&pattern.test(invite)){$("code").value=invite;const saved=readResume();if(saved?.room===invite&&typeof saved.name==="string"&&saved.name.trim()){$("name").value=saved.name;$("watch-only").checked=!!saved.watch;notice("Rejoining room "+invite+"…");join()}else notice("Enter your name and join room "+invite+".")}
 requestAnimationFrame(frame)
})();
