import {Worker,isMainThread,parentPort,workerData} from "node:worker_threads";
import {createHash} from "node:crypto";
import {mkdir, readFile, rename, writeFile} from "node:fs/promises";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {SparseGame} from "../../../src/chess/game.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {componentName} from "../../../src/ui/component-names.js";
import {isLargeMarchMachine,largeMarchDefinition,marchMachineSources,twoHaltDefinition} from "../fixtures/march-probe-machines.js";
import {chooseMarchInterference,pressWithThreeRegisters,resumeMarchInterference} from "../fixtures/march-interference.js";
import {clockRouteStart} from "../fixtures/march-clock-arrival.js";
import {readMarchGameSource} from "../fixtures/march-game-source.js";
import {marchGateAt} from "../../../src/march/victory-march-interiors.js";

// The two-state construction is small enough to replay in the browser and has
// an actual HALT chamber, all three registers and the ordinary clock pawn.
const definition = {
  name: "INC to HALT",
  states: [{name:"H",instruction:["halt"]},{name:"I",instruction:["increment","0",["H"]]}],
  start:"I",registers:[["0",0],["1",0],["2",0]],defaultInputRegister:"0",fiftyMoveRule:true,
};
const scenarios = [
  {id:"critical-crossing",title:"Critical crossing in the logic block",prefix:37,first:"guard"},
  {id:"transition",title:"Transition entrance with a closed HALT lock",prefix:85,first:"lock"},
  {id:"halt-exit",title:"Transition exit above HALT",prefix:93,first:"lock"},
  {id:"open-exit",title:"Transition exit with an open HALT lock",prefix:93,first:"wait",openLock:true},
  {id:"register-raid",title:"Transition exit under a register-queen raid",prefix:93,first:"lock",raid:true},
  {id:"repeated-raids",title:"Repeated register raids at the side wall and bottom corner",prefix:93,first:"lock",raid:true,repeatRaid:true},
  {id:"clock-gate",title:"Missed defense in the HALT clock gate",prefix:103,first:"lock"},
  {id:"halt-chamber",title:"King-capture control inside HALT",prefix:109,first:"lock"},
  {id:"halt-counterattack",title:"Register counterattack during the HALT threat",prefix:111,first:"raid"},
  {id:"unclocked-entrance",title:"Transition entrance without clock gates",prefix:53,first:"lock",unclocked:true},
  {id:"unclocked-exit",title:"HALT lock closure without clock gates",prefix:61,first:"lock",unclocked:true},
  {id:"jzdec-bottom",title:"Upper gate of the JZDEC bottom wall",prefix:39,first:"lock",machine:"jzdec"},
  {id:"pair-exchange",title:"Two register queens attack the exterior escort",prefix:39,first:"lock",machine:"jzdec",pairExchange:true},
  {id:"jz-bypass",title:"Pass the JZ block on the way to the middle wall",prefix:13,first:"lock",machine:"jzdec"},
  {id:"black-input-bypass",title:"Pass the BLACK input block on the way to the middle wall",prefix:13,first:"lock",machine:"black"},
  {id:"jz-pipe-side",title:"Leave the JZDEC top beside a pipe and bypass the JZ block",prefix:9,first:"lock",machine:"jzdec"},
  {id:"black-pipe-side",title:"Leave the BLACK state top beside a pipe and bypass the input block",prefix:9,first:"lock",machine:"black"},
  {id:"kingless-entrance",title:"Bishop-lock target in a repeating INC machine",prefix:85,first:"lock",machine:"kingless"},
  {id:"kingless-crossing",title:"Critical crossing in a repeating INC machine",prefix:37,first:"guard",machine:"kingless"},
  {id:"nice-5-logic",title:"Five-state Nice machine · logic-block descent",prefix:37,first:"guard",machine:"nice-5",interference:"logic"},
  {id:"three-register-logic",title:"Three registers enter through the logic diagonal",prefix:37,first:"guard",pressure:"logic"},
  {id:"three-register-lower",title:"Three registers enter through the register diagonals",prefix:37,first:"guard",pressure:"register"},
  {id:"nice-5-roof",title:"Five-state Nice machine · register queen blocks the ascent to the roof",prefix:37,first:"guard",machine:"nice-5",interference:"exterior",roof:true},
  {id:"number-9-register",title:"Nine-state Number game · register-block descent",prefix:13,first:"lock",machine:"number-9",interference:"register"},
  {id:"collatz-13-exterior",title:"Thirteen-state Collatz · exterior escort",prefix:13,first:"lock",machine:"collatz-13",interference:"exterior"},
  {id:"collatz-20-crossing",title:"Twenty-state Collatz · two-register counterattack in the logic block",prefix:37,first:"guard",machine:"collatz-20",interference:"logic",counterattack:true},
  {id:"collatz-20-jz-entry",title:"Twenty-state Collatz · release in the JZ entry gate",prefix:117,first:"lock",machine:"collatz-20"},
  {id:"collatz-20-jz-branch",title:"Twenty-state Collatz · release after the missed JZ branch defense",prefix:125,first:"lock",machine:"collatz-20"},
  {id:"two-halts-left",title:"Two HALT states · capture the left king",prefix:93,machine:"two-halts-left",otherKing:1},
  {id:"two-halts-right",title:"Two HALT states · capture the right king",prefix:93,machine:"two-halts-right",otherKing:0},
];
const args = process.argv.slice(2);
const gateCases=new Set(["jz-bypass","black-input-bypass","jz-pipe-side","number-9-register",
  "collatz-13-exterior","collatz-20-jz-entry","collatz-20-jz-branch"]);
const quietGates=args.includes("--quiet-gates");
const only = args.find(a=>a.startsWith("--only="))?.slice(7);
const large=args.includes("--large");
const timings=args.includes("--timings");
const resume=args.includes("--resume");
const clockRoute=args.includes("--clock-route");
const workers=Number(args.find(a=>a.startsWith("--workers="))?.slice(10)??1);
const maxPlies = Number(args.find(a=>a.startsWith("--max-plies="))?.slice(12) ?? 500);
if (!Number.isSafeInteger(workers)||workers<1||workers>16||!Number.isSafeInteger(maxPlies) || maxPlies < 1 || only && !scenarios.some(s=>s.id===only)
    || only&&large || clockRoute&&(!only||quietGates||large) || args.some(a=>!a.startsWith("--only=")&&!a.startsWith("--max-plies=")&&!a.startsWith("--workers=")&&a!=="--publish"&&a!=="--large"&&a!=="--timings"&&a!=="--resume"&&a!=="--quiet-gates"&&a!=="--clock-route"))
  throw new Error("Use [--only=case-id | --large] [--max-plies=N] [--workers=N] [--publish] [--timings] [--resume] [--quiet-gates] [--clock-route --only=case-id].");
if (args.includes("--publish") && (only || large || quietGates || maxPlies!==500)) throw new Error("Publish the entire standard probe inventory.");
const root = new URL("../../../",import.meta.url);
const recordedBytes=clockRoute?await readMarchGameSource(new URL("src/data/victory-march-games.json",root)):null;
const recorded=recordedBytes&&JSON.parse(recordedBytes),sourceHash=recordedBytes&&createHash("sha256").update(recordedBytes).digest("hex");
const pieces = JSON.parse(await readFile(new URL("src/data/builder-pieces.json",root)));
const pending = [new URL(import.meta.url),new URL("src/data/builder-pieces.json",root),...marchMachineSources];
const sources=new Map();
while(pending.length) {
  const file=pending.pop(),name=file.href.slice(root.href.length);
  if(sources.has(name)) continue;
  const body=await readFile(file,"utf8");sources.set(name,body);
  if(name.endsWith(".js")) for(const match of body.matchAll(/(?:\b(?:import|export)\s+(?:[^;]*?\s+from\s*)?|\bimport\s*\()\s*["'](\.[^"']+)["']/g))
    pending.push(new URL(match[1],file));
}
const signature=createHash("sha256");
for(const name of [...sources.keys()].sort()) signature.update(name+"\0"+sources.get(name)+"\0");
const runtime={node:process.versions.node,sha256:signature.digest("hex")};
async function setup(id) {
  const fiftyMoveRule=id!=="unclocked";
  const def=id.startsWith("two-halts-")?twoHaltDefinition(Number(id==="two-halts-right")):
    await largeMarchDefinition(id)??{...definition,fiftyMoveRule};
  if(id==="jzdec") {
    def.name="JZDEC to HALT";def.start="D";
    def.states=[{name:"H",instruction:["halt"]},{name:"D",instruction:["jump if zero & decrement","0",["H"],["H"]]}];
  } else if(id==="black") {
    def.name="BLACK input to HALT";def.start="B";
    def.states=[{name:"H",instruction:["halt"]},{name:"B",instruction:["readblack",["H"]]}];
  } else if(id==="kingless") {
    def.name="Repeating INC";def.states=[{name:"I",instruction:["increment","0",["I"]]}];
  }
  const {manifest,templates,chunks} = await createCustomPosition(def,"victory-march-probe",pieces);
  const store = new PositionStore(manifest,templates,"",chunks);
  const inc = manifest.overview.components.find(p=>templates[p[0]].source==="state_caps/inc_state_top.txt");
  const king=manifest.kings.black[0];
  const lock = manifest.overview.components.filter(p=>templates[p[0]].source==="transitions/bishop_lock.txt")
    .sort((a,b)=>king ? Math.abs(a[1]+4-king[0])-Math.abs(b[1]+4-king[0]) : a[1]-b[1])[0];
  const local = (p,x,y) => [p[1]+x,p[2]+y];
  return {id,definition:def,store,mainline:[],waitingSquares:inc?[local(inc,16,40),local(inc,12,36)]:[king,[king[0],king[1]-1]],
    guardPush:inc?[local(inc,17,41),local(inc,17,40)]:null,lockClosure:[local(lock,5,9),local(lock,4,8)]};
}
const results = [];
const same = (a,b) => a?.[0]===b?.[0] && a?.[1]===b?.[1];
const record = (game,role,reason) => {
  const {from,to,piece,captured} = game.history.at(-1);
  return {from,to,piece,...(captured?{captured}:{}),halfmoveClock:game.halfmoves,role,...(reason?{reason}:{})};
};

async function blackReply(game,scenario,first,{waitingSquares,guardPush,lockClosure}) {
  const arrival=game.history.at(-1);
  if(!first && !quietGates && gateCases.has(scenario.id) && arrival?.piece==="queensW" &&
      !same(machineSnapshot(game.store.manifest,game.history).positions[0],arrival.to)){
    const [x,y]=arrival.to,parts=await game.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y});
    const gate=parts.some(p=>{
      const t=game.store.templates[p[1]],u=x-p[2],v=y-p[3];
      return u>=0&&v>=0&&u<t.width&&v<t.height&&marchGateAt(t,p,u,v);
    });
    if(gate){
      const attackers=[[x-1,y+1],[x+1,y+1]];
      for(const ray of await game.slidingRayLimits(arrival.to,"queensW")){
        if(ray.dx && ray.dy && ray.capture && Number.isFinite(ray.distance)){
          const from=[x+ray.dx*ray.distance,y+ray.dy*ray.distance];
          if(await game.pieceAt(...from)==="bishopsB")attackers.push(from);
        }
      }
      for(const from of attackers){
        const piece=await game.pieceAt(...from);
        if(["pawnsB","bishopsB"].includes(piece) && await game.validatePattern(piece,from,arrival.to,"queensW"))
          return {squares:[from,arrival.to],role:"Gate interception",reason:`A local Black ${piece==="pawnsB"?"pawn":"bishop"} captures the visiting queen at the gate.`};
      }
    }
  }
  if(scenario.otherKing!==undefined){
    const start=game.store.manifest.kings.black[scenario.otherKing], lower=[start[0],start[1]-1];
    const upper=await game.pieceAt(...start)==="kingsB";
    return {squares:upper?[start,lower]:[lower,start],role:"HALT king",
      reason:"Shuffle the king in the other HALT chamber while White attacks this branch."};
  }
  const lockName=game.store.manifest.kings.black.length?"the bishop lock above HALT":"the leftmost bishop lock";
  if(first && ["guard","lock"].includes(scenario.first)) {
    const guard = scenario.first==="guard";
    return {squares:guard?guardPush:lockClosure,role:"Black deviation",reason:guard
      ? "Push the guard pawn in the INC cap while the state queen threatens the crossing."
      : `Close ${lockName} instead of answering the state queen.`};
  }
  // Examine actual lines from the surviving register queens, including
  // positions outside the finite board drawing. Prefer a queen interception.
  const registers = machineSnapshot(game.store.manifest,game.history).positions.slice(1);
  const afterDeviation=game.history.slice(scenario.prefix);
  // In the JZDEC exchange probe two separate register queens take up stations
  // on opposite ends of a clear exterior rank before the White pair emerges.
  const ambushRank=game.store.manifest.states[0][4]-3;
  const exchange=scenario.pairExchange && afterDeviation.some(m=>m.whiteResponse?.endpoint);
  if(exchange && !afterDeviation.some(m=>m.piece==="queensB"&&m.captured)) {
    for(const from of registers.slice(0,2)) {
      if(!from || from[1]===ambushRank)continue;
      const to=[from[0],ambushRank];
      if(!await game.pieceAt(...to) && await game.validatePattern("queensB",from,to,null))
        return {squares:[from,to],role:"Register deployment",reason:"Move onto the exterior rank to attack the travelling queens from two directions."};
    }
  }
  const attacks = [], raiding = first && scenario.first==="raid" || scenario.raid
    && afterDeviation.some(m=>m.whiteResponse?.endpoint)
    && (scenario.repeatRaid || !afterDeviation.some(m=>m.piece==="queensB" && m.captured==="pawnsW"));
  let pawnTarget;
  for(const from of registers.filter(Boolean)) {
    for(const ray of await game.slidingRayLimits(from,"queensB")) {
      if(!ray.capture || !Number.isFinite(ray.distance)) continue;
      const to = [from[0]+ray.dx*ray.distance,from[1]+ray.dy*ray.distance];
      const occupant=await game.pieceAt(...to);
      if(occupant==="queensW" && (!scenario.pairExchange || to[1]===ambushRank))attacks.push([from,to]);
      else if(raiding && occupant==="pawnsW" && !pawnTarget) pawnTarget=[from,to];
    }
  }
  if(attacks.length) return {squares:attacks[0],role:"Register interception",reason:"A register queen takes a White queen on an open ray."};
  if(pawnTarget) return {squares:pawnTarget,role:"Register raid",reason:"A register queen captures a wall pawn reachable from its current square."};
  if(!scenario.openLock && !game.history.some(m=>same(m.from,lockClosure[0]) && same(m.to,lockClosure[1])))
    return {squares:lockClosure,role:"Lock closure",reason:`Close ${lockName}.`};
  for(const [from,to] of [waitingSquares,[...waitingSquares].reverse()]) {
    const piece=await game.pieceAt(...from);
    if(["bishopsB","kingsB"].includes(piece) && !await game.pieceAt(...to) && await game.validatePattern(piece,from,to,null)) {
      const bishop=piece==="bishopsB";
      return {squares:[from,to],role:bishop?"Gate bishop":"HALT king",reason:bishop?"Use the INC gate bishop for a legal waiting move.":"Shuffle the Black king inside its HALT chamber."};
    }
  }
  return null;
}

async function run(scenario,fixture) {
  const {store,mainline}=fixture;
  const game = new SparseGame(store);
  const playback = await MachinePlayback.attach(game);
  const strategy = new WhiteStrategy(store);
  const decisions = [];
  const row = {id:scenario.id,title:scenario.title,position:fixture.id,prefix:scenario.prefix,moves:[],activationPly:null};
  for(let i=0;i<scenario.prefix;i++) {
    const step = await playback.next();
    if(!step.ok) throw new Error(step.message);
    mainline[i] ??= record(game,"Main line",step.move.edge.text);
  }
  const prescribed = playback.choices;
  if(clockRoute){
    const original=recorded.games.find(g=>g.id===scenario.id),position=recorded.positions[original.position];
    const contact=clockRouteStart(store,position,original);
    if(contact===null)throw Error("This game never used a clock route.");
    const registers=machineSnapshot(store.manifest,game.history).positions.slice(1);
    for(const m of original.moves.slice(0,contact-original.prefix)){
      const played=await game.move(m.from,m.to),last=game.history.at(-1);
      if(!played.ok||last.piece!==m.piece||last.captured!==(m.captured??null)||game.halfmoves!==m.halfmoveClock)
        throw Error("The recorded position changed before clock contact in "+original.id);
      if(m.piece.endsWith("W"))last.whiteResponse={role:m.role,endpoint:game.history.length===original.activationPly,marchStage:m.stage};
      row.moves.push(m);
    }
    resumeMarchInterference(game,scenario,row.moves,registers);
    row.resumedAfter=contact;
  }
  for(let n=row.moves.length;n<maxPlies&&!game.outcome;n++) {
    if(game.turn==="B") {
      const ordinary=await blackReply(game,scenario,n===0,fixture);
      let challenge=null;
      if(n>0 && scenario.pressure)challenge=await pressWithThreeRegisters(game,scenario,ordinary,strategy,fixture);
      else if(n>0 && scenario.interference && ordinary?.role!=="Gate interception")challenge=await chooseMarchInterference(game,scenario,ordinary,strategy,fixture);
      const reply=challenge??ordinary;
      if(!reply) {row.outcome="Black probe exhausted";row.detail="The selected register, lock and gate-bishop replies are unavailable.";break;}
      if(n===0 && prescribed.some(m=>same(m.from,reply.squares[0])&&same(m.to,reply.squares[1])))
        throw new Error("The selected Black deviation matches the main line.");
      const moved = await game.move(...reply.squares);
      if(!moved.ok) throw new Error(`${scenario.id} at ply ${game.history.length+1}: ${moved.message}`);
      row.moves.push({...record(game,n===0?"Black deviation":reply.role,reply.reason),
        ...(reply.interference?{interference:reply.interference}:{})});
    } else {
      const start = timings ? performance.now() : 0;
      const reply = await strategy.propose(game,{playback});
      if(timings) decisions.push({ply:game.history.length+1,ms:performance.now()-start});
      if(!reply.ok) {
        row.outcome=reply.invariantFailure?"Construction invariant violated":"White response unavailable";
        row.detail=reply.reason;
        if(reply.invariantFailure)row.invariantFailure=reply.analysis;
        break;
      }
      const moved = await strategy.play(game,reply);
      if(!moved.ok) {row.outcome="White move rejected";row.detail=moved.message;break;}
      const challenge=row.moves.at(-1)?.interference;
      if(challenge)challenge.alternative={from:reply.from,to:reply.to};
      row.moves.push({...record(game,reply.role??"White response",reply.reason),...(reply.marchStage?{stage:reply.marchStage}:{}),
        ...(reply.marchGate?{marchGate:reply.marchGate}:{})});
      if(reply.priorInvariantFailure)row.invariantFailure=reply.priorInvariantFailure.analysis;
      if(moved.marchMilestone) {
        row.milestone=moved.marchMilestone;
        row.outcome="Bishop-lock pawn captured";
        row.detail=`The machine has no HALT state. On ply ${row.milestone.ply}, White captured an original bishop-lock pawn on (${row.milestone.square.join(", ")}). Its starting square was (${row.milestone.pawnOrigin.join(", ")}). The chess position remains live.`;
        break;
      }
    }
    if(process.env.MARCH_TRACE) console.error(scenario.id,game.history.length,row.moves.at(-1).role,row.moves.at(-1).from,row.moves.at(-1).to);
  }
  strategy.dispose();
  const march=await victoryMarchState(game);
  row.activations=(march?.activations??[]).map(({part,ply,origin})=>({
    ply:ply+1,component:componentName(store.templates[part[1]].source),source:store.templates[part[1]].source,componentOrigin:[part[2],part[3]],queenOrigin:origin,
  }));
  row.activationPly=row.activations[0]?.ply??null;
  if(timings && row.activationPly!==null) {
    const march=decisions.filter(sample=>sample.ply>row.activationPly).sort((a,b)=>a.ms-b.ms);
    if(march.length) {
      const median=(march[Math.floor((march.length-1)/2)].ms+march[Math.floor(march.length/2)].ms)/2;
      const p95=march[Math.ceil(.95*march.length)-1];
      const slowest=march.at(-1);
      console.log(`${scenario.id} after activation (${march.length} White decisions): median ${median.toFixed(1)} ms, p95 ${p95.ms.toFixed(1)} ms, max ${slowest.ms.toFixed(1)} ms at ply ${slowest.ply}.`);
    }
  }
  if(game.outcome) {
    row.outcome=game.outcome.reason==="king-capture" ? (game.outcome.winner==="W"?"White captured the king":"Black captured the king") : "Fifty-move draw";
    row.detail=game.outcome.reason==="king-capture" ? "The last physical ply captured the opposing king." : "The clock reached 100 halfmoves.";
  }
  row.outcome ??= "Ply budget reached";
  row.detail ??= `The probe stopped at ${maxPlies} physical plies after the deviation.`;
  console.log(`${scenario.id}: ${row.outcome} after ${row.moves.length} deviation plies, first activation ${row.activationPly??"none"}. ${row.detail}`);
  return row;
}
const fixtures={},positions={};
async function playCase(scenario){
  const id=scenario.machine??(scenario.unclocked?"unclocked":"clocked");
  const fixture=fixtures[id]??=await setup(id);
  const game=await run(scenario,fixture);
  return {game,position:{definition:fixture.definition,mainline:fixture.mainline.slice(0,scenario.prefix)},runtime};
}
if(!isMainThread){
  parentPort.postMessage(await playCase(scenarios.find(s=>s.id===workerData.id)));
}else{
const active=scenarios.filter(s=>(!only||s.id===only)&&(!large||isLargeMarchMachine(s.machine))&&(!quietGates||gateCases.has(s.id)));
const cacheRoot=new URL("audit-results/victory-march/cases/",root);
let next=0;
async function collect(){
  while(next<active.length){
    const index=next++,scenario=active[index];
    let entry;
    const caseFile=hash=>new URL(`${hash}/${maxPlies}-${scenario.id}${quietGates?"-quiet":""}${clockRoute?"-clock-"+sourceHash:""}.json`,cacheRoot);
    if(resume){
      try {entry=JSON.parse(await readFile(caseFile(runtime.sha256),"utf8"));}
      catch(error){if(error.code!=="ENOENT")throw error;}
      if(entry?.runtime.sha256===runtime.sha256 && entry?.runtime.node===runtime.node && entry?.game?.id===scenario.id){
        results[index]=entry;console.log(`${scenario.id}: retained ${entry.game.outcome}.`);continue;
      }
    }
    if(workers===1)entry=await playCase(scenario);
    else entry=await new Promise((resolve,reject)=>{
      const worker=new Worker(new URL(import.meta.url),{workerData:{id:scenario.id},argv:args});
      worker.once("message",resolve);worker.once("error",reject);
      worker.once("exit",code=>{if(code)reject(Error("Game worker exited with code "+code));});
    });
    results[index]=entry;
    const path=caseFile(entry.runtime.sha256);
    await mkdir(new URL(".",path),{recursive:true});
    const temp=new URL(path.href+"."+process.pid+".tmp");
    await writeFile(temp,JSON.stringify(entry));await rename(temp,path);
  }
}
await Promise.all(Array.from({length:workers},collect));
for(const {game,position} of results){
  if(!positions[game.position]||positions[game.position].mainline.length<position.mainline.length)positions[game.position]=position;
}
const data={version:2,runtime,maxPlies,positions,games:results.map(r=>r.game)};
const file = args.includes("--publish") ? "src/data/victory-march-games.json" : `.tmp/victory-march-${only??(large?"large":"games")}${quietGates?"-quiet":""}.json`;
await mkdir(new URL(".tmp/",root),{recursive:true});
const path = new URL(file,root);
let publication=data;
if(args.includes("--publish")) {
  if(results.some(entry=>entry.runtime.sha256!==runtime.sha256))throw new Error("The strategy changed during collection. Rerun with --resume to publish matching cases.");
  const {packMarchGames,marchGameSourceText}=await import("../../../src/review/march/march-game-library.js");
  const dir=new URL("audit-results/victory-march/",root);
  await mkdir(dir,{recursive:true});
  const archive=async bytes=>{
    const digest=createHash("sha256").update(bytes).digest("hex");
    await writeFile(new URL(digest+".json",dir),bytes);
  };
  const previous = await readFile(path).catch(error=>{if(error.code!=="ENOENT")throw error;});
  if(previous) {
    await archive(previous);
    const full=marchGameSourceText(JSON.parse(previous));
    if(full)await archive(full);
  }
  await archive(JSON.stringify(data)+"\n");
  publication=packMarchGames(data,{shareReasonPatterns:true});
}
await writeFile(path,JSON.stringify(publication)+"\n");
console.log(file);
}
