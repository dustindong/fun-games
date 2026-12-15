function matchRules(){
 const DURATION=180000,COUNTDOWN=3000,MODES=["classic","race","survival","team","chaos","king","rush","precision",...RocketModes.ids],DURATIONS=[1,3,5,10];
 const settings=(v={})=>({mode:MODES.includes(v.mode)?v.mode:"classic",arena:RocketArenas.valid(v.arena),botDifficulty:["easy","normal","hard"].includes(v.botDifficulty)?v.botDifficulty:"normal",practice:v.practice===true,minutes:DURATIONS.includes(Number(v.minutes))?Number(v.minutes):3});
 const make=()=>({phase:"lobby",round:0,startAt:0,endAt:0,settings:settings(),overtime:false,reason:""});
 function start(m,now,count){if(m.phase!=="lobby"||count<2)return false;m.round++;m.phase="countdown";m.startAt=now+COUNTDOWN;m.endAt=m.startAt+m.settings.minutes*60000;m.overtime=false;m.reason="";return true}
 function results(players,mode="classic"){
  const scores=[0,0];for(const p of players)if(p.team===0||p.team===1)scores[p.team]+=p.score;
  const rows=players.map(p=>({id:p.id,name:p.name,color:p.color,skin:p.skin,team:p.team,score:p.score,crashes:p.crashes,longest:p.longest||0,lives:Math.max(0,3-p.crashes),eliminated:!!p.eliminated,metric:mode==="rescue"?0:mode==="lava"?(p.eliminated?p.eliminatedAt:1e9+p.score):mode==="team"?scores[p.team]??0:mode==="survival"?(p.eliminated?(p.eliminatedAt||0):1e9+Math.max(0,3-p.crashes)*1e6+p.score):p.score}));
  rows.sort((a,b)=>b.metric-a.metric||b.score-a.score||a.crashes-b.crashes||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
  return rows.map(p=>({...p,rank:1+rows.filter(q=>q.metric>p.metric).length,teamScore:mode==="team"?scores[p.team]:undefined}));
 }
 function tied(rows,mode){const top=rows.filter(p=>p.rank===1);return mode==="team"?new Set(top.map(p=>p.team)).size>1:top.length>1}
 function finish(m,reason){m.phase="finished";m.reason=reason;return m.phase}
 function advance(m,now,players=[],game=null){
  if(m.phase==="countdown"&&now>=m.startAt)m.phase="playing";
  if(m.phase!=="playing")return m.phase;
  const mode=m.settings.mode,alive=players.filter(p=>!p.eliminated);
  if(players.length<2)return finish(m,"Not enough players");
  if(mode==="team"&&new Set(players.map(p=>p.team)).size<2)return finish(m,"Other team disconnected");
  if(mode==="rescue"&&(game?.saved??players.reduce((sum,p)=>sum+p.score,0))>=RocketModes.mission)return finish(m,"Crew rescued");
  if(mode==="lava"&&alive.length<=1)return finish(m,alive.length?"Last rocket flying":"No survivors");
  if(mode==="survival"&&alive.length<=1)return finish(m,"Last rocket standing");
  if(mode==="race"&&players.some(p=>p.score>=10))return finish(m,"Target reached");
  if(m.overtime&&!tied(results(players,mode),mode))return finish(m,"Sudden death");
  if(now>=m.endAt&&!m.overtime){
   if(mode==="rescue")return finish(m,"Mission incomplete");
   if(RocketModes.ids.includes(mode))return finish(m,"Time's up");
   if(mode!=="survival"&&tied(results(players,mode),mode)){m.overtime=true;m.endAt=Infinity}
   else return finish(m,"Time's up");
  }
  return m.phase;
 }
 function remaining(m,now){if(m.phase==="countdown")return Math.max(0,m.startAt-now);if(m.phase==="playing")return m.overtime?0:Math.max(0,m.endAt-now);return m.phase==="lobby"?m.settings.minutes*60000:0}
 function lobby(m){if(m.phase!=="finished")return false;m.phase="lobby";m.startAt=0;m.endAt=0;m.overtime=false;m.reason="";return true}
 return {DURATION,COUNTDOWN,MODES,DURATIONS,settings,make,start,advance,remaining,lobby,results};
}
