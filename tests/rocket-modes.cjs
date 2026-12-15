// Run with node tests/rocket-modes.cjs /path/to/Box2dWeb-2.1.a.3.min.js
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
global.window=global;
const files=["arena-presets","rocket-physics","rocket-cosmetics","rocket-altitude","rocket-modes","multiplayer-engine","match-rules","multiplayer-wire"];
for(const file of [process.argv[2],...files.map(f=>path.join(__dirname,"../rocket-lander",f+".js"))]){
 vm.runInThisContext(fs.readFileSync(file,"utf8"),{filename:file});
}
const E=multiplayerEngine(),M=matchRules(),{V}=rocketPhysics();
function rng(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
function make(mode,arena="classic",count=2,seed=4){
 const s=E.make(rng(seed),mode,arena,1);
 for(let i=1;i<=count;i++)E.add(s,"cpu:"+i,"Bot "+i);
 return s;
}
const advance=(s,n)=>{for(let i=0;i<n;i++)E.step(s)};
const first=s=>s.players.get("cpu:1");
function move(p,x,y,vy=0){
 p.body.SetPositionAndAngle(new V(x/4,y/4),0);p.body.SetLinearVelocity(new V(0,vy/4));p.body.SetAngularVelocity(0);p.body.SetAwake(true);
}
const land=(p,z)=>move(p,z.x,z.y-11.3,3);
function match(s){
 const m=M.make();m.settings=M.settings({mode:s.mode,minutes:1});M.start(m,0,2);M.advance(m,3000,[...s.players.values()],s.game);return m;
}
{
 const s=make("tag");advance(s,70);const old=s.game.marked;
 const [p,q]=s.players.values();move(p,350,420);move(q,357,420);E.step(s);
 assert.notEqual(old,s.game.marked);advance(s,529);
 assert.equal(p.score+q.score,1);
 E.remove(s,s.game.marked);E.step(s);assert(s.players.has(s.game.marked));
}
{
 const s=make("lava"),m=match(s);advance(s,299);assert(!first(s).dead);
 move(first(s),100,300);advance(s,30);assert.equal([...s.players.values()].filter(p=>p.eliminated).length,1);
 assert.equal(M.advance(m,9000,[...s.players.values()],s.game),"finished");assert.equal(M.results([...s.players.values()],"lava")[0].id,first(s).id);
}
{
 const s=make("lava"),p=first(s);move(p,84,10.8);
 for(let i=0;i<60;i++){E.input(s,p.id,{up:true});E.step(s)}
 assert.equal(p.eliminated,true);assert.equal(p.reason,"Overheated");
}
{
 const s=make("lava"),p=first(s),q=s.players.get("cpu:2");
 s.frame=359;move(p,135,423);move(q,840,200);
 E.step(s);assert.equal(p.score,2);assert.equal(q.score,1);
}
{
 const s=make("fuel"),p=first(s),f=s.game.pilots[0];f.fuel=1;
 E.input(s,p.id,{up:true});advance(s,1);assert.equal(f.fuel,0);
 move(p,120,210);advance(s,1);assert.equal(p.thrust,false);
 E.input(s,p.id,{});land(p,s.target);advance(s,10);assert.equal(f.fuel,360);
 advance(s,100);assert.equal(p.score,1);
}
{
 const s=make("territory"),[p,q]=s.players.values(),z=s.game.zones[2];
 land(p,z);advance(s,180);assert.equal(z.owner,p.id);assert.equal(p.score,1);
 move(p,45,460);land(q,z);advance(s,180);assert.equal(z.owner,q.id);assert.equal(q.score,1);
 E.remove(s,q.id);assert.equal(z.owner,null);
}
{
 const s=make("rescue"),m=match(s),p=first(s);
 for(let i=0;i<3;i++){
  const b=s.game.beacon;move(p,b.x,b.y);E.step(s);assert.equal(s.game.carrier,p.id);
  land(p,s.target);advance(s,49);assert.equal(s.game.saved,i+1);assert.equal(s.game.carrier,null);
 }
 assert.equal(M.advance(m,9000,[...s.players.values()],s.game),"finished");assert.equal(m.reason,"Crew rescued");
}
{
 const s=make("rescue"),p=first(s),b=s.game.beacon;
 move(p,b.x,b.y);E.step(s);assert.equal(s.game.carrier,p.id);
 E.remove(s,p.id);assert.equal(s.game.carrier,null);
}
{
 const s=make("trick"),p=first(s);move(p,100,65);
 p.body.SetAngularVelocity(7);advance(s,57);assert.equal(RocketModes.spins(s.game.pilots[0]),1);
 land(p,s.target);advance(s,110);assert.equal(p.score,5);
}
for(const id of RocketModes.ids){
 for(const arena of RocketArenas.ids){
  const s=make(id,arena,4),enc=RocketWire.safeEncoder(),dec=RocketWire.safeDecoder();
  const m=match(s),predictor=E.predictor(arena);
  for(let i=0;i<420;i++){
   E.driveBots(s,"normal");E.step(s);
   if(i%30===0){
    const state=E.snapshot(s),q=dec.unpack(enc.pack(state));assert.deepEqual(q.target,state.target);
    if(!q.players[0].dead){predictor.reset(q.players[0],q.target,q.gravity,q.boost);predictor.tick({up:true});assert(Number.isFinite(predictor.pose().x))}
   }
  }
  const restored=E.restore(JSON.parse(JSON.stringify(E.checkpoint(s))));
  assert.deepEqual(E.snapshot(restored).target,E.snapshot(s).target);advance(restored,5);
  assert.equal(M.advance(m,64000,[...s.players.values()],s.game),"finished");
 }
 console.log(id,"passed in all arenas");
}
