import {SparseGame} from "../../../chess/game.js";
import {componentName} from "../../../ui/component-names.js";
import {canContinue,crossedOpening,hasQueenGuard} from "./march-exit-checks.js";
import {activateMarchWall,marchWallSector,usesForbiddenMarchPipe} from "../../../march/routes/victory-march-route.js";
import {marchMoveAllowed} from "../../../march/victory-march.js";
import {victoryMarchState} from "../../../march/victory-march-state.js";

const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const check=(ok,message)=>{if(!ok)throw Error(message);};

export function verifyOutsideExit(row,replay){
  const last=replay.moves.at(-1);
  check(replay.activations[0].ply===row.activationPly && replay.white===row.white && replay.openingPly===row.openingPly &&
    same(replay.opening,row.opening) && replay.moves.length===row.plies && same(last.from,row.from) && same(last.to,row.to),
    "The live activation, opening or native departure differs from the published test.");
}

// The pair is supplied above the wall. The release, vacancy, opening and
// first native departure are physical moves on the otherwise assembled board.
export async function replayOutsideEntry(store,strategy,part,target){
  const game=new SparseGame(store),[,id,ox,oy]=part,template=store.templates[id];
  const [x,y]=target,pair=[[x,y+2],[x,y+3]];
  for(const at of pair){
    check(!await game.pieceAt(...at),"An incoming queen's starting square is occupied.");
    game.dynamic.set(at.join(),"queensW");
  }
  const king=store.manifest.kings.black[0],wait=[king,[king[0],king[1]-1]],moves=[];
  const initial=game.snapshot();
  function save(role,reason,stage,gate){
    const {from,to,piece,captured}=game.history.at(-1);
    moves.push({from,to,piece,...(captured?{captured}:{}),halfmoveClock:game.halfmoves,role,reason,
      ...(stage?{stage}:{}),...(gate?{marchGate:gate}:{})});
    check(!game.outcome && game.halfmoves<100,"The game ended before the receiving queen's departure.");
  }
  async function blackWait(){
    const n=await game.pieceAt(...king)==="kingsB"?0:1;
    const reply=await game.move(wait[n],wait[1-n]);check(reply.ok,reply.message);
    save("HALT king","Black shuttles the remote king inside its chamber.");
  }
  const invariants=await strategy.worldInvariants();
  const accept=async(move,context)=>marchMoveAllowed(game,move,await victoryMarchState(game),{...context,invariants});
  for(const stage of ["breach-wall","clear-pawn-file","push-wall-pawn","clear-guardian","activate-wall"]){
    const plan=await activateMarchWall(game,part,target,pair,{accept});
    check(plan?.stage===stage,"The receiving wall did not complete "+stage+".");
    const {from,to}=plan.move;
    if(stage==="breach-wall")check(plan.move.captured==="pawnsB" && await hasQueenGuard(game,from),"The pair did not make a guarded entry capture.");
    const played=await game.move(from,to);check(played.ok,played.message);
    save("victory-march",plan.reason,stage,plan.localGate);
    const visitor=pair.findIndex(at=>same(at,from));if(visitor>=0)pair[visitor]=to;
    if(stage!=="activate-wall")check(!(await victoryMarchState(game))?.part,"The receiver activated before a native queen moved.");
    await blackWait();
  }
  const active=await victoryMarchState(game);
  check(active?.part?.slice(1).join()===part.slice(1).join()&&same(active.origin,[x,y-3]),"The first original queen belongs to another wall.");
  const activation={ply:active.ply+1,component:componentName(template.source),componentOrigin:[ox,oy],queenOrigin:active.origin};
  const native=new Set(template.pieces.filter(([u,v,p])=>p==="queensW"&&marchWallSector(template,[u,v])===active.sector)
    .map(([u,v])=>[u+ox,v+oy].join()));
  native.delete(active.origin.join());native.add(game.history[active.ply].to.join());
  const holes=[{square:[x,y-2],direction:1,ply:0}];
  for(let white=1;white<=50;white++){
    const plan=await strategy.propose(game);check(plan.ok,plan.reason);
    const original=plan.piece==="queensW"&&native.delete(plan.from.join());
    if(original)native.add(plan.to.join());
    const played=await strategy.play(game,plan);check(played.ok,played.message);
    save(plan.role,plan.reason,plan.marchStage,plan.marchGate);
    const hole=original&&holes.find(h=>crossedOpening(plan,h,game.history));
    if(hole){
      check(await game.pieceAt(...plan.to)==="queensW" && await hasQueenGuard(game,plan.to),"The departing native queen lost her guard.");
      check(await canContinue(game,plan,plan.marchGate),"There is no outward or sideways continuation.");
      check(!await usesForbiddenMarchPipe(game,plan.from,plan.to),"The departure crossed a forbidden pipe.");
      check((await victoryMarchState(game)).ply===active.ply,"Another band activated before the first departure.");
      return {moves,positions:[initial,...game.history.slice(1).map(m=>m.before),game.snapshot()],activations:[activation],
        target:plan.to,targetLabel:"First departure",white,openingPly:hole.ply,opening:hole.square};
    }
    if(plan.piece==="pawnsW"||plan.piece==="rooksW"){
      const dir=plan.piece==="pawnsW"?-1:1;
      if(plan.from[0]===plan.to[0] && plan.to[1]===plan.from[1]-dir){
        check(white-1<=40,"The vacancy took more than 40 White moves.");
        holes.push({square:plan.from,direction:dir,ply:moves.length});
      }
    }
    check((await victoryMarchState(game)).ply===active.ply,"A different band moved before the first departure.");
    await blackWait();
  }
  throw Error("No original receiving-wall queen crossed an opening within 50 White turns.");
}
