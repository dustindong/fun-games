/* Shared arena definitions in game-world pixels. */
const RocketArenas=(()=>{
 const data={
  classic:{name:"Classic",description:"Original flight physics and full-width arena.",gravity:40,left:0,right:960,top:110,bottom:372,sky:"#080f21",horizon:"#243c57",accent:"#79e5b5",planet:"#547e9c",rocks:[]},
  lunar:{name:"Lunar",description:"Low gravity over a cratered lunar horizon.",gravity:18,left:0,right:960,top:110,bottom:372,sky:"#10131e",horizon:"#3f4658",accent:"#d1d9ec",planet:"#a2b5c9",rocks:[]},
  space:{name:"Deep Space",description:"Very low gravity. Momentum matters more than ever.",gravity:5,left:0,right:960,top:110,bottom:372,sky:"#09081c",horizon:"#27194b",accent:"#c5a6ff",planet:"#805ac3",rocks:[]},
  asteroid:{name:"Asteroid Field",description:"Dodge solid rocky obstacles while chasing platforms.",gravity:40,left:0,right:960,top:110,bottom:372,sky:"#1a111c",horizon:"#47313b",accent:"#ffbe83",planet:"#a96d50",rocks:[{x:248,y:170,w:66,h:36},{x:700,y:284,w:76,h:42},{x:495,y:365,w:54,h:30}]},
  tower:{name:"The Tower",description:"A tall, narrow flight corridor with wraparound sides.",gravity:40,left:300,right:660,top:110,bottom:372,sky:"#071c27",horizon:"#174552",accent:"#75e3ef",planet:"#398e9a",rocks:[]},
  micro:{name:"Micro Arena",description:"A compact corridor with low platforms and more close encounters.",gravity:40,left:210,right:750,top:180,bottom:385,sky:"#190e1e",horizon:"#49203c",accent:"#ff8cb9",planet:"#b9538e",rocks:[]}
 };
 function get(id){return Object.hasOwn(data,id)?data[id]:data.classic}
 function valid(id){return Object.hasOwn(data,id)?id:"classic"}
 function wrap(x,a){const span=a.right-a.left;return a.left+((x-a.left)%span+span)%span}
 function goal(a,random,chaos=false){
  const margin=chaos?112.5:77.5,min=a.left+margin,max=a.right-margin;
  function safe(x,y){return a.rocks.every(o=>Math.abs(x-o.x)>o.w/2+37.5+(chaos?75:0)+18||Math.abs(y-o.y)>o.h/2+30)}
  for(let i=0;i<100;i++){const x=min+random()*(max-min),y=a.top+random()*(a.bottom-a.top);if(safe(x,y))return {x,y}}
  for(let y=a.top;y<=a.bottom;y+=16)for(let x=min;x<=max;x+=16)if(safe(x,y))return {x,y};
  return {x:(a.left+a.right)/2,y:a.top};
 }
 return {get,valid,wrap,goal,ids:Object.keys(data)};
})();
