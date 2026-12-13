/* Lobby-only presentation, separate from simulation and peer transport. */
function multiplayerLobbyUI($,setText,maxPlayers){
 const modes={classic:["Classic","Earn 1 point per platform. The player with the most points when time runs out wins."],race:["Race to 10","Be the first to capture 10 platforms. If time runs out first, the highest score wins."],survival:["Last Rocket Standing","Start with 3 lives. Each crash costs a life. Be the last rocket standing, or have the most lives (then points) at the time limit."],team:["Team Battle","Compete on one of two teams. Every captured platform adds 1 point to your team. Highest combined score wins."],chaos:["Chaos","Capture the most platforms while they move, gravity shifts and thrust is stronger."],king:["King of the Hill","Hold the same platform continuously for 3 seconds to earn a point. The platform stays in place."],rush:["Platform Rush","Capture platforms in just 0.75 seconds of contact instead of the usual 1.65 seconds."],precision:["Clean Flight","Earn 3 points for a capture without crashing since your previous capture, or 1 point otherwise."]};
 let previous="";
 const hide=(id,value)=>{const n=$(id);if(n.hidden!==value)n.hidden=value};
 const disable=(id,value)=>{const n=$(id);if(n.disabled!==value)n.disabled=value};
 function select(id,value){const n=$(id);if(document.activeElement!==n&&n.value!==value)n.value=value}
 function update(state,local,host,myId){
  const settings=state.settings,arena=RocketArenas.get(settings.arena),players=state.players,bots=players.filter(p=>p.id.startsWith("cpu:")).length,humans=players.length-bots;
  const signature=JSON.stringify([host,myId,settings,players.map(p=>[p.id,p.ready,p.skin,p.trailStyle,p.team])]);
  if(previous===signature)return;previous=signature;
  const mode=modes[settings.mode]||modes.classic;
  hide("host-settings",!host);hide("guest-settings",host);hide("player-customization",!local);hide("customization-heading",!local);
  setText("guest-settings",mode[0]+" · "+settings.minutes+" min · "+arena.name+(bots?" · "+bots+" CPU ("+(settings.botDifficulty||"normal")+")":""));
  setText("mode-description",mode[1]+(settings.mode==="survival"?"":" Tied leaders enter sudden death."));
  setText("arena-description",arena.description);
  if(host){select("mode-select",settings.mode);for(const b of document.querySelectorAll(".mode-card[data-mode]"))b.setAttribute("aria-pressed",String(b.dataset.mode===settings.mode));select("duration-select",String(settings.minutes));select("arena-select",settings.arena);select("bot-difficulty",settings.botDifficulty||"normal");const count=$("bot-count");if(count){for(const opt of count.options)opt.disabled=Number(opt.value)>maxPlayers-humans||settings.practice&&Number(opt.value)===0;count.value=String(bots)}}
  if(local){
   select("skin-select",RocketCosmetics.skin(local.skin));select("trail-select",RocketCosmetics.trail(local.trailStyle));
  }
  hide("join-next",!!local);disable("join-next",players.length>=maxPlayers);
  hide("ready-button",!local||host);setText("ready-button",local?.ready?"Not ready":"Ready up");
  hide("start-match",!host);disable("start-match",players.length<2||!players.every(p=>p.ready)||(settings.mode==="team"&&new Set(players.map(p=>p.team)).size<2));
  setText("match-copy",humans+" human"+(humans===1?"":"s")+" · "+bots+" CPU · "+players.filter(p=>p.ready).length+" ready"+(local?"":" · Spectating"));
 }
 return {update,invalidate(){previous=""}};
}
