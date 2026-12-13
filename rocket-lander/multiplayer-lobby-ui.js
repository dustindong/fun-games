/* Lobby-only presentation, separate from simulation and peer transport. */
function multiplayerLobbyUI($,setText,maxPlayers){
 const modes={classic:["Classic","Earn 1 point per platform. The player with the most points when time runs out wins."],race:["Race to 10","Be the first to capture 10 platforms. If time runs out first, the highest score wins."],survival:["Last Rocket Standing","Start with 3 lives. Each crash costs a life. Be the last rocket standing, or have the most lives (then points) at the time limit."],team:["Team Battle","Compete on one of two teams. Every captured platform adds 1 point to your team. Highest combined score wins."],chaos:["Chaos","Capture the most platforms while they move, gravity shifts and thrust is stronger."]};
 let previous="";
 const hide=(id,value)=>{const n=$(id);if(n.hidden!==value)n.hidden=value};
 const disable=(id,value)=>{const n=$(id);if(n.disabled!==value)n.disabled=value};
 function select(id,value){const n=$(id);if(document.activeElement!==n&&n.value!==value)n.value=value}
 function update(state,local,host,lifetime,myId){
  const settings=state.settings,arena=RocketArenas.get(settings.arena),players=state.players;
  const signature=JSON.stringify([host,myId,lifetime,settings,players.map(p=>[p.id,p.ready,p.color,p.skin,p.trailStyle])]);
  if(previous===signature)return;previous=signature;
  const mode=modes[settings.mode]||modes.classic;
  hide("host-settings",!host);hide("guest-settings",host);hide("player-customization",!local);
  setText("guest-settings",mode[0]+" · "+settings.minutes+" min · "+arena.name);
  setText("mode-description",mode[1]+(settings.mode==="survival"?"":" Tied leaders enter sudden death."));
  setText("arena-description",arena.description);
  if(host){select("mode-select",settings.mode);select("duration-select",String(settings.minutes));select("arena-select",settings.arena)}
  if(local){
   const skin=RocketCosmetics.skin(local.skin),tintable=skin==="classic"||skin==="delta";
   select("skin-select",skin);select("trail-select",RocketCosmetics.trail(local.trailStyle));select("color-select",local.color);
   // Fixed-color retro sprites ignore the tint picker; identity colors remain assigned.
   hide("color-option",!tintable);disable("color-select",!tintable);
   const used=new Set(players.filter(p=>p.id!==myId).map(p=>p.color));
   for(const option of $("color-select").options)option.disabled=used.has(option.value);
   disable("delta-option",lifetime<10);hide("unlock-note",lifetime>=10);
   setText("unlock-note","Delta hull unlock: "+lifetime+"/10 platforms");
  }
  hide("join-next",!!local);disable("join-next",players.length>=maxPlayers);
  hide("ready-button",!local||host);setText("ready-button",local?.ready?"Not ready":"Ready up");
  hide("start-match",!host);disable("start-match",players.length<2||!players.every(p=>p.ready));
  setText("match-copy",players.length+" players · "+players.filter(p=>p.ready).length+" ready"+(local?"":" · Spectating"));
 }
 return {update,invalidate(){previous=""}};
}
