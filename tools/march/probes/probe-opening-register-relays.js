import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {SparseGame} from "../../../src/chess/game.js";
import {findBlackKingCapture} from "../../../src/chess/king-squares.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {ProgrammedPlay} from "../../../src/playback/programmed-play.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {marchHistoryFailure} from "../../../src/march/victory-march-history.js";
import {marchLockCapture} from "../../../src/march/routes/victory-march-destination.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {choicesAfterWhite,lateFirstVacancy} from "../fixtures/march-counterplay.js";
import {presetStore} from "../../../test/helpers/march-replay.js";

const root=new URL("../../../",import.meta.url);
const read=async file=>JSON.parse(await readFile(new URL(file,root)));
const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
const key=move=>move.from+">"+move.to;
const priority={kingsW:5,queensW:4,rooksW:3,bishopsW:2,knightsW:2,pawnsW:1};
const layouts=["example-3","two-inputs","ring"];
const rules=["clock","bare"];
const profiles=["near","far","ambush","raid"];
const phases=["opening","register-away","next-instruction"];

async function assemble(layout,rule){
  const definition=layout==="example-3"?await read("data/machines/example_machine_3/example_machine_3.json"):layout==="ring"?{
    name:"Kingless R3 branch",start:"J3",defaultInputRegister:"0",registers:[["0",1],["1",2],["2",3]],
    states:[{name:"A",instruction:["increment","1",["J3"]]}, {name:"B",instruction:["readblack",["A"]]},
      {name:"J3",instruction:["jump if zero & decrement","2",["B"],["A"]]}],
  }:{
    name:"Two inputs before a branch",start:"B2",defaultInputRegister:"0",registers:[["0",2],["1",1],["2",3]],
    states:[
      {name:"B1",instruction:["readblack",["J"]]}, {name:"H1",instruction:["halt"]},
      {name:"J",instruction:["jump if zero & decrement","2",["H2"],["H1"]]},
      {name:"H2",instruction:["halt"]}, {name:"B2",instruction:["readblack",["B1"]]},
    ],
  };
  definition.fiftyMoveRule=rule==="clock";
  const position=await createCustomPosition(definition,layout+"-"+rule,await read("src/data/builder-pieces.json"));
  return {definition,store:new PositionStore(position.manifest,position.templates,"",position.chunks)};
}

async function captures(game,spent){
  const moves=[];
  const registers=machineSnapshot(game.store.manifest,game.history).positions.slice(1);
  for(const [register,from] of registers.entries()){
    if(!from||spent.has(register))continue;
    for(const ray of await game.slidingRayLimits(from,"queensB")){
      if(!ray.capture)continue;
      const to=ray.blockerSquare,captured=await game.pieceAt(...to);
      if(captured?.endsWith("W")&&await game.validatePattern("queensB",from,to,captured))
        moves.push({register,from,to,captured});
    }
  }
  return moves.sort((a,b)=>a.register-b.register||a.to[0]-b.to[0]||a.to[1]-b.to[1]);
}

// Check the prospective second attack on the position after the first
// move. Both its old square and any captured blocker can affect a ray.
async function localAmbush(game,repeats){
  const last=game.history.at(-1);
  const {eligible}=await choicesAfterWhite(game,null,{scope:"contact",localOnly:true,width:0});
  const candidates=eligible.filter(m=>m.piece!=="kingsB"||m.captured==="kingsW");
  const ranked=[],after=new SparseGame(game.store);
  for(const m of candidates){
    after.restore(game);
    after.applySparseMove(m.from,m.to,m.piece,m.captured);
    const threatens=await after.validatePattern(m.piece,m.to,last.to,last.piece);
    ranked.push({m,score:100*(priority[m.captured]??0)+30*Number(threatens)+Number(m.piece==="pawnsB")*4
      +1/(1+distance(m.to,last.to))-(repeats.get(key(m))??0)*12});
  }
  ranked.sort((a,b)=>b.score-a.score||a.m.from[0]-b.m.from[0]||a.m.from[1]-b.m.from[1]||a.m.to[0]-b.m.to[0]||a.m.to[1]-b.m.to[1]);
  return {ply:game.history.length+1,candidates,selected:ranked[0]?.m};
}

export async function openingRegisterGame(store,index,profile,{maxPlies=800,inventory=false,phase="opening",startPlayback,whiteInput=1,measure=false,blackPolicy}={}){
  const game=startPlayback?.game??new SparseGame(store);
  const playback=startPlayback??await MachinePlayback.attach(game,{requireWhiteInput:true}),white=new WhiteStrategy(store);
  const controls=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback,whiteFor:()=>white,
    blackFor:()=>{throw Error("White departed from its recorded or programmed move");}});
  const spent=new Set(),attacks=[],trace=[],bandChanges=[],localTurns=[],repeats=new Map(),raidTurns=[];
  const timings=measure?{white:[],black:[]}:null;
  let maxClock=0,firstActivation,nextAttack=!blackPolicy&&profile!=="local"&&profile!=="wait",rootPly,march;
  function finish(outcome,detail){
    return {index,profile,phase,rootPly,outcome,detail,firstActivation,maxClock,plies:game.history.length,
      attacks,localTurns,...(profile==="raid"?{raidTurns}:{}),bandChanges,trace,...(timings?{timings}:{})};
  }
  async function takeWhiteKing(){
    const win=await findBlackKingCapture(game);
    if(!win)return null;
    const result=await game.move(win.from,win.to);
    if(!result.ok)throw Error(result.message);
    trace.push({from:win.from,to:win.to,piece:win.piece,captured:"kingsW",clock:game.halfmoves});
    return finish("Game ended",game.outcome);
  }
  try{
    if(game.outcome)return finish("Game ended",game.outcome);
    const setupStart=performance.now(),invariants=await white.worldInvariants();
    if(timings)timings.invariantSetupMs=performance.now()-setupStart;
    if(startPlayback){
      const checked=await invariants.inspect(game);
      if(!checked.ok)return finish("Invariant failure",checked.reason);
    }
    const initialWin=await takeWhiteKing();
    if(initialWin)return initialWin;
    while(game.history.length<maxPlies){
      if(playback.needsWhiteInput){
        const input=playback.confirmWhiteInput(whiteInput);
        if(!input.ok)return finish("Missing input",input.message);
      }
      const beginning=timings?performance.now():null;
      const action=await controls.refresh();
      if(beginning!==null&&game.turn==="B")timings.black.push(performance.now()-beginning);
      else if(beginning!==null){
        timings.white.push(performance.now()-beginning);
        if(timings.white.length===1){
          controls.invalidate();
          const restart=performance.now(),repeat=await controls.refresh();
          timings.repeatFirstMs=performance.now()-restart;
          if(key(action)!==key(repeat)||action?.ok!==repeat?.ok||action?.role!==repeat?.role)
            throw Error("Repeating the first decision changed its move or role");
        }
      }
      const black=game.turn==="B";
      let selected=null,programmedWait=false;
      if(black&&!rootPly){
        const visit=playback.chapters.at(-1)?.context;
        if(phase==="opening" || phase==="register-away"&&game.history.some(m=>m.piece==="queensB")
          ||phase==="next-instruction"&&visit?.phase==="instruction"&&visit.state!==store.manifest.startState)
          rootPly=game.history.length;
      }
      if(black&&rootPly&&nextAttack){
        const candidates=await captures(game,spent);
        if(inventory)return candidates;
        if(!spent.size)selected=candidates[index];
        else{
          const last=attacks.at(-1).selected.to;
          const order=profile==="near"?1:-1;
          selected=[...candidates].sort((a,b)=>priority[b.captured]-priority[a.captured]
            ||order*(distance(a.to,last)-distance(b.to,last))||a.register-b.register||a.to[0]-b.to[0]||a.to[1]-b.to[1])[0];
        }
        if(selected){
          if(!startPlayback&&!spent.size&&action.ok&&key(action)===key(selected))return finish("Recorded opening move");
          spent.add(selected.register);
          attacks.push({ply:game.history.length+1,candidates,selected});
        }
        nextAttack=Boolean(selected)&&spent.size<3;
      }
      const blackTurns=(game.history.length-rootPly)/2;
      if(black&&rootPly&&blackPolicy){
        const turn=await blackPolicy(game,blackTurns,march,action,white);
        if(turn?.programmedWait)programmedWait=true;
        else if(turn) {
          attacks.push({ply:game.history.length+1,...turn});
          selected=turn.selected;
        }
      }
      // An explicit physical wait in a timed sequence must not be
      // replaced by an opportunistic attack from another policy.
      const ambush=black&&rootPly&&!selected&&!programmedWait;
      if(ambush&&profile==="raid"&&blackTurns<64){
        const candidates=await captures(game,new Set()),last=game.history.at(-1).to;
        selected=[...candidates].sort((a,b)=>priority[b.captured]-priority[a.captured]
          ||distance(a.to,last)-distance(b.to,last)||a.register-b.register)[0];
        raidTurns.push({ply:game.history.length+1,candidates,selected});
      }
      if(ambush&&!selected&&((profile==="ambush"||profile==="local")&&blackTurns<36||profile==="raid"&&blackTurns<64)){
        const turn=await localAmbush(game,repeats);
        selected=turn.selected;
        if(selected)repeats.set(key(selected),(repeats.get(key(selected))??0)+1);
        localTurns.push(turn);
      }
      const input=black&&!rootPly&&playback.needsInput&&!action.endsGame;
      if(!selected&&!input&&!action?.ok)return finish(black?"Missing Black wait":"Missing White reply",action?.reason);
      const result=input?await playback.next(null,{value:"13",squareOffset:3}):
        selected?await controls.move(selected.from,selected.to):await controls.move();
      if(input)controls.invalidate();
      if(!result.ok)return finish("Move failed",result.message);
      const move=game.history.at(-1),ply=game.history.length,response=move.whiteResponse;
      trace.push({from:move.from,to:move.to,piece:move.piece,captured:move.captured,clock:game.halfmoves,
        ...(response?{role:response.role,stage:response.marchStage}:{})});
      maxClock=Math.max(maxClock,game.halfmoves);
      if(game.outcome)return finish(game.outcome.reason==="king-capture"&&game.outcome.winner==="W"?"White captured king":"Game ended",game.outcome);
      const checked=await invariants.inspect(game);
      if(!checked.ok)return finish("Invariant failure",checked.reason);
      // The local ambush and register inventories omit remote actors. A
      // physical capture takes precedence over their next move or a milestone.
      const blackWin=await takeWhiteKing();
      if(blackWin)return blackWin;
      march=await victoryMarchState(game);
      if(march?.part){
        firstActivation??=march.ply+1;
        if(bandChanges.at(-1)?.ply!==march.ply+1)bandChanges.push({ply:march.ply+1,
          component:store.templates[march.part[1]].source,placement:march.part.slice(2,4),origin:march.origin});
        const issue=await marchHistoryFailure(game,march,()=>true,invariants);
        if(issue)return finish("March safety failure",issue.reason);
        if(lateFirstVacancy(game,march,[],0))return finish("Vacancy budget exceeded");
        const milestone=marchLockCapture(game,move,ply-1);
        if(milestone)return finish("Lock pawn captured",milestone);
      }
    }
    return finish("Ply bound");
  }finally{white.dispose();}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [layout,rule,profile="near",phase="opening",select]=process.argv.slice(2);
  const preset=layout==="preset";
  const validBoard=preset ? (await read("src/data/positions.json")).positions.some(p=>p.id===rule)
    : layouts.includes(layout)&&rules.includes(rule);
  if(!validBoard||!profiles.includes(profile)||!phases.includes(phase)||select!==undefined&&!/^\d+$/.test(select))
    throw Error("Use 'preset ID' or 'example-3|two-inputs|ring clock|bare', followed by [near|far|ambush|raid] [opening|register-away|next-instruction] [first-capture index].");
  const {definition,store}=preset ? {store:await presetStore(rule)} : await assemble(layout,rule);
  const runtime=await physicalProbeFingerprint(import.meta.url),folder=new URL("audit-results/victory-march/opening-relays/"+runtime+"/",root);
  await mkdir(folder,{recursive:true});
  const openings=await openingRegisterGame(store,0,profile,{inventory:true,phase});
  if(!Array.isArray(openings))throw Error("Could not reach the root: "+JSON.stringify({...openings,trace:undefined}));
  if(!openings.length||select!==undefined&&Number(select)>=openings.length)throw Error("No such first capture at this root.");
  console.log(layout,rule,profile,phase,openings.length,"physical first captures");
  for(const index of openings.keys()){
    if(select!==undefined&&index!==Number(select))continue;
    const run=await openingRegisterGame(store,index,profile,{phase});
    const body=JSON.stringify({runtime,node:process.version,definition,layout,rule,...(preset?{stockMachine:rule}:{}),run});
    const hash=createHash("sha256").update(body).digest("hex");
    await writeFile(new URL(layout+"-"+rule+"-"+profile+"-"+phase+"-"+index+"-"+hash+".json",folder),body);
    console.log(index,run.outcome,run.plies,run.firstActivation,run.attacks.length,hash.slice(0,12),run.detail??"");
    const hasHalt=store.manifest.states.some(state=>state[6][0]==="halt");
    if(run.outcome!==(hasHalt?"White captured king":"Lock pawn captured"))process.exitCode=1;
  }
}
