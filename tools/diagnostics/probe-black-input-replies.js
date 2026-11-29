import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {SparseGame} from "../../src/chess/game.js";
import {PositionStore} from "../../src/chess/position-store.js";
import {findBlackKingCapture} from "../../src/chess/king-squares.js";
import {machineSnapshot} from "../../src/playback/abstract-machine.js";
import {blackInputDestination} from "../../src/playback/instruction-lines.js";
import {MachinePlayback} from "../../src/playback/machine-line.js";
import {playbackInputPrompt} from "../../src/playback/playback-controls.js";
import {ProgrammedPlay} from "../../src/playback/programmed-play.js";
import {victoryMarchState} from "../../src/march/victory-march-state.js";
import {marchHistoryFailure} from "../../src/march/victory-march-history.js";
import {WhiteStrategy} from "../../src/strategy/white/white-strategy.js";
import {createCustomPosition} from "../../src/viewer/custom-position.js";
import {localCandidates, registerCandidates} from "../march/fixtures/march-counterplay.js";
import {physicalProbeFingerprint} from "../march/fixtures/march-physical-fingerprint.js";

// Fork the actual input prompt. Off-ray retreats and sacrifices made here
// leave a different position from either a submitted input or an abstract pass.
const args=process.argv.slice(2),finish=args.includes("--finish");
const positional=args.filter(value=>value!=="--finish");
const [layout,turnsText,firstText,countText]=positional;
const turns=Number(turnsText??16), first=Number(firstText??0), count=Number(countText??1000);
assert.ok(["clock","bare"].includes(layout)&&positional.length<=4,"Use clock|bare [Black turns] [first candidate] [count] [--finish]");
assert.ok([turns,first,count].every(Number.isSafeInteger)&&turns>0&&first>=0&&count>0);
const root=new URL("../../",import.meta.url), directory=new URL("audit-results/black-input-prompt/",root);
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const material=await readFile(new URL("src/data/builder-pieces.json",root));
const runtime=await physicalProbeFingerprint(import.meta.url);
const machine={name:"BLACK input then HALT",start:"B",states:[
  {name:"B",instruction:["readblack",["H"]]}, {name:"H",instruction:["halt"]}],
  registers:[["0",0],["1",0],["2",0]],defaultInputRegister:"0",fiftyMoveRule:layout==="clock"};
const pos=await createCustomPosition(machine,"input-probe",JSON.parse(material));
const game=new SparseGame(new PositionStore(pos.manifest,pos.templates,"",pos.chunks));
const playback=await MachinePlayback.attach(game), white=new WhiteStrategy(game.store);
const controls=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback,whiteFor:()=>white,
  getPrompt:()=>playbackInputPrompt(playback),
  blackFor:()=>{throw Error("White departed from its programmed reply");}});
const invariants=await white.worldInvariants();
const source="state_blocks/black_input_gate.txt";
const placed=pos.manifest.overview.components.find(([i])=>pos.templates[i].source===source);
const part=[null,...placed], key=move=>move.from+">"+move.to;
const compact=({from,to,piece,captured})=>({from,to,piece,captured:captured??null});

async function openings(x){
  const locals=await localCandidates(game,[part]);
  const registers=await registerCandidates(game,[x],4,null,[x]);
  const moves=new Map(locals.map(m=>[key(m),m]));
  for(const {offeredTo,...move} of registers){
    // Here the ray intersections look for a defender of Black's queen on
    // X, which takes the geometrical role of the target in the shared probe.
    moves.set(key(move),offeredTo?{...move,alignedWithX:true}:move);
  }
  const tile=pos.templates[placed[0]],[,ox,oy]=placed;
  async function add(to){
    const move={family:"register",register:0,from:x,to,piece:"queensB",captured:await game.pieceAt(...to)};
    if(!moves.has(key(move))&&!move.captured?.endsWith("B")&&await game.validatePattern(move.piece,x,to,move.captured))
      moves.set(key(move),move);
  }
  // All destinations of the X queen inside the input block, the first
  // reachable capture on each ray, and four distances outside the block.
  for(const ray of await game.slidingRayLimits(x,"queensB")){
    for(let n=1;n<=ray.distance;n++){
      const to=[x[0]+n*ray.dx,x[1]+n*ray.dy];
      if(to[0]<ox||to[0]>=ox+tile.width||to[1]<oy||to[1]>=oy+tile.height)break;
      await add(to);
    }
    for(const n of [5,13,37,97])if(n<=ray.distance)await add([x[0]+n*ray.dx,x[1]+n*ray.dy]);
  }
  for(const value of [0,1,13])await add(blackInputDestination(playback.active.instance,value));
  return [...moves.values()];
}

async function branch(opening,start){
  const line=[],row={opening,outcome:"turn bound",line};
  for(let turn=0;turn<turns;turn++){
    let black=opening;
    if(turn){
      // Strike the tracked state queen whenever a local actor or a register
      // can do so. Otherwise give White a physical waiting move.
      const state=machineSnapshot(pos.manifest,game.history).positions[0];
      const moves=[...await localCandidates(game,[part]),...await registerCandidates(game,[],0,null,[])];
      black=moves.find(move=>move.captured==="queensW"&&String(move.to)===String(state));
    }
    const result=black?await controls.move(black.from,black.to):await controls.move();
    assert.ok(result.ok,result.message);
    line.push({...compact(game.history.at(-1)),clock:game.halfmoves});
    if(!turn&&!playback.paused){row.outcome="accepted input";break;}
    assert.equal(controls.evaluate().firstDeviator,"B");
    if(game.outcome){row.outcome=game.outcome.reason;row.winner=game.outcome.winner;break;}
    const blackCheck=await invariants.inspect(game);
    if(!blackCheck.ok){row.outcome="Black ply invariant";row.reason=blackCheck.reason;break;}
    const active=await victoryMarchState(game);
    if(active?.part){
      const issue=await marchHistoryFailure(game,active,()=>true,invariants);
      if(issue){row.outcome="Black march invariant";row.reason=issue.reason;break;}
    }
    const action=await controls.refresh();
    if(!action.ok){row.outcome="missing White reply";row.reason=action.reason;break;}
    assert.ok(!action.priorInvariantFailure,action.priorInvariantFailure?.reason);
    const played=await controls.move();
    assert.ok(played.ok,played.message);
    line.push({...compact(game.history.at(-1)),clock:game.halfmoves,role:action.role,stage:action.marchStage,reason:action.reason});
    if(game.outcome){row.outcome=game.outcome.reason;row.winner=game.outcome.winner;break;}
    const whiteCheck=await invariants.inspect(game);
    if(!whiteCheck.ok){row.outcome="White ply invariant";row.reason=whiteCheck.reason;break;}
    const winning=await findBlackKingCapture(game);
    if(winning){row.outcome="Black can take White king";row.witness=compact(winning);break;}
    const march=await victoryMarchState(game);
    if(march?.part){
      const issue=await marchHistoryFailure(game,march,()=>true,invariants);
      if(issue){row.outcome="march invariant";row.reason=issue.reason;break;}
      row.firstQueenPly??=march.activations[0].ply+1;
      if(!finish){row.outcome="queen moved";break;}
    }
  }
  while(game.history.length>start)assert.ok(game.undo());
  controls.invalidate();await playback.prepare();
  assert.ok(playback.needsInput&&!playback.paused);
  return row;
}

try{
  while(!playback.needsInput&&game.history.length<250)assert.ok((await playback.next()).ok);
  assert.ok(playback.needsInput);
  const start=game.history.length,x=playback.active.instance.square("X");
  const moves=await openings(x);
  assert.ok(first<moves.length,"First candidate is outside the inventory");
  assert.equal(new Set(moves.map(key)).size,moves.length);
  const prefix=game.history.map(compact),branches=[];
  for(let index=first;index<Math.min(moves.length,first+count);index++){
    const row=await branch(moves[index],start);
    branches.push(row);
    console.log(index,row.outcome,row.line.length,row.reason??"");
  }
  assert.equal(runtime,await physicalProbeFingerprint(import.meta.url),"Probe dependency changed during the run");
  const bytes=JSON.stringify({node:process.version,runtime,material:digest(material),machine,source,
    turns,first,count,endpoint:finish?"finish":"release",x,placement:placed.slice(1,3),prefix,moves,branches});
  const hash=digest(bytes);
  await mkdir(directory,{recursive:true});
  await writeFile(new URL(hash+".json",directory),bytes);
  console.log("Input prompt",moves.length,"candidates",hash);
  const reachedTarget=row=>row.outcome==="accepted input" ||
    (row.outcome==="king-capture" && row.winner==="W") ||
    (!finish && (row.outcome==="queen moved" || row.outcome==="turn bound"));
  const unfinished=branches.filter(row=>!reachedTarget(row));
  if(unfinished.length){
    console.error(unfinished.length+" branches missed the requested endpoint.");
    process.exitCode=1;
  }
}finally{white.dispose();}
