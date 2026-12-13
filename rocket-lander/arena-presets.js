/* Shared arena definitions in game-world pixels. */
const RocketArenas=(()=>{
 const data={
  classic:{name:"Classic",description:"Original flight physics and full-width arena.",gravity:40,left:0,right:960,top:110,bottom:372,sky:"#080f21",horizon:"#243c57",accent:"#79e5b5",planet:"#547e9c",rocks:[]},
  lunar:{name:"Lunar",description:"Low gravity over a cratered lunar horizon.",gravity:18,left:0,right:960,top:110,bottom:372,sky:"#10131e",horizon:"#3f4658",accent:"#d1d9ec",planet:"#a2b5c9",rocks:[]},
  space:{name:"Deep Space",description:"Very low gravity. Momentum matters more than ever.",gravity:5,left:0,right:960,top:110,bottom:372,sky:"#09081c",horizon:"#27194b",accent:"#c5a6ff",planet:"#805ac3",rocks:[]},
  asteroid:{name:"Asteroid Field",description:"Dodge solid rocky obstacles while chasing platforms.",gravity:40,left:0,right:960,top:110,bottom:372,sky:"#1a111c",horizon:"#47313b",accent:"#ffbe83",planet:"#a96d50",rocks:[{x:248,y:170,w:66,h:36},{x:700,y:284,w:76,h:42},{x:495,y:365,w:54,h:30}]},
  tower:{name:"The Tower",description:"A tall, narrow flight corridor with wraparound sides.",gravity:40,left:300,right:660,top:110,bottom:372,sky:"#071c27",horizon:"#174552",accent:"#75e3ef",planet:"#398e9a",rocks:[]},
  micro:{name:"Micro Arena",description:"A compact corridor with low platforms and more close encounters.",gravity:40,left:210,right:750,top:180,bottom:385,sky:"#190e1e",horizon:"#49203c",accent:"#ff8cb9",planet:"#b9538e",rocks:[]},
  ice:{name:"Ice Cavern",description:"Reduced gravity and staggered frozen ledges create narrow landing approaches.",gravity:24,left:0,right:960,top:100,bottom:375,sky:"#10263b",horizon:"#315b72",accent:"#a9edff",planet:"#75b5d5",rocks:[{x:180,y:190,w:110,h:22},{x:480,y:290,w:100,h:24},{x:790,y:175,w:110,h:22}]},
  volcanic:{name:"Volcanic Planet",description:"High gravity and jagged rock formations demand decisive thrust.",gravity:52,left:0,right:960,top:130,bottom:370,sky:"#2a1018",horizon:"#6d2929",accent:"#ff9872",planet:"#cb593e",rocks:[{x:220,y:330,w:70,h:65},{x:740,y:330,w:70,h:65},{x:480,y:155,w:90,h:26}]},
  orbital:{name:"Orbital Station",description:"Low gravity and rigid station modules reward controlled momentum.",gravity:10,left:0,right:960,top:105,bottom:380,sky:"#101a2f",horizon:"#2a3958",accent:"#97f1d8",planet:"#7790b7",rocks:[{x:190,y:225,w:38,h:120},{x:480,y:130,w:140,h:24},{x:770,y:225,w:38,h:120}]},
  gauntlet:{name:"The Gauntlet",description:"A tight corridor with alternating obstacles and limited room to maneuver.",gravity:40,left:150,right:810,top:100,bottom:375,sky:"#201329",horizon:"#4b305c",accent:"#e1a7ff",planet:"#9565ae",rocks:[{x:245,y:165,w:105,h:24},{x:715,y:245,w:105,h:24},{x:245,y:340,w:105,h:24}]}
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
