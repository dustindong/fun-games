function matchRules(){
 const DURATION=180000,COUNTDOWN=3000;
 const make=()=>({phase:"lobby",round:0,startAt:0,endAt:0});
 function start(m,now,count){
  if(m.phase!=="lobby"||count<2)return false;
  m.round++;m.phase="countdown";m.startAt=now+COUNTDOWN;m.endAt=m.startAt+DURATION;return true;
 }
 function advance(m,now){
  if(m.phase==="countdown"||m.phase==="playing"){
   if(now>=m.endAt)m.phase="finished";
   else if(now>=m.startAt)m.phase="playing";
  }
  return m.phase;
 }
 function remaining(m,now){
  if(m.phase==="countdown")return Math.max(0,m.startAt-now);
  if(m.phase==="playing")return Math.max(0,m.endAt-now);
  return m.phase==="lobby"?DURATION:0;
 }
 function lobby(m){if(m.phase!=="finished")return false;m.phase="lobby";m.startAt=0;m.endAt=0;return true}
 function results(players){
  const sorted=players.map(({id,name,color,score,crashes})=>({id,name,color,score,crashes})).sort((a,b)=>b.score-a.score||a.crashes-b.crashes||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
  return sorted.map(p=>({...p,rank:1+sorted.filter(q=>q.score>p.score).length}));
 }
 return {DURATION,COUNTDOWN,make,start,advance,remaining,lobby,results};
}
