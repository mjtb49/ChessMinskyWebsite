import {MachinePlayback} from "../../../playback/machine-line.js";
import {machineSnapshot} from "../../../playback/abstract-machine.js";
import {WhiteStrategy} from "../../../strategy/white/white-strategy.js";
import {SparseGame} from "../../../chess/game.js";
import {victoryMarchState} from "../../../march/victory-march-state.js";
import {componentName} from "../../../ui/component-names.js";
import {waitingMove,registerRaid} from "./march-four-black.js";
import {matchesFourStateRecord} from "./march-four-live.js";

const same=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];

function checkRecordedMove(game,expected){
  const actual=game.history.at(-1);
  if(!actual||!same(actual.from,expected.from)||!same(actual.to,expected.to)||actual.piece!==expected.piece||
    actual.captured!==(expected.captured??null)||game.halfmoves!==expected.halfmoveClock)
    throw Error("The four-state starting history changed at ply "+game.history.length+".");
}

export async function fourStateActivations(game,isCurrent){
  const march=await victoryMarchState(game,isCurrent);
  return (march?.activations??[]).map(({part,ply,origin})=>{
    const source=game.store.templates[part[1]].source;
    return {ply:ply+1,component:componentName(source),source,componentOrigin:[part[2],part[3]],queenOrigin:origin};
  });
}

export async function playFourStateContinuation(store,position,seed,{isCurrent=()=>true,checkpoint}={}){
  const game=new SparseGame(store),playback=await MachinePlayback.attach(game);
  const strategy=new WhiteStrategy(store),moves=seed.moves.slice();
  playback.whiteIterations=seed.whiteIterations;
  const current=()=>{if(!isCurrent())throw Error("Four-state replay cancelled.");};
  let activationPly=null,detail;
  try{
    for(const m of position.mainline.slice(0,seed.prefix)){
      current();
      const next=await playback.next(null,playback.needsInput?seed.blackInput:null);
      if(!next.ok)throw Error(next.message);
      checkRecordedMove(game,m);
    }
    for(const m of moves){
      current();
      // Playing the recorded critical capture through WhiteStrategy also
      // binds her local release plan to this exact physical history.
      let result;
      if(game.turn==="W"){
        const proposal=await strategy.propose(game,{playback,isCurrent});
        if(!proposal.ok||proposal.priorInvariantFailure||!same(proposal.from,m.from)||!same(proposal.to,m.to))
          throw Error("The live response differs from the recorded critical-pawn probe at ply "+(game.history.length+1)+".");
        result=await strategy.play(game,proposal,{isCurrent});
      }else result=await game.move(m.from,m.to);
      if(!result.ok)throw Error(result.message);
      checkRecordedMove(game,m);
    }
    if(game.history.length!==seed.critical.ply||moves.at(-1)?.captured!=="pawnsB")
      throw Error("The four-state trial must reach its recorded critical pawn.");
    let stateQueen=machineSnapshot(store.manifest,game.history).positions[0];
    while(!game.outcome&&moves.length<seed.gamePlies){
      if(checkpoint)await checkpoint();
      current();
      const black=game.turn==="B";
      const raid=black&&seed.style==="register"?await registerRaid(game,activationPly,moves):null;
      const move=black?raid??await waitingMove(game,[],seed.style):await strategy.propose(game,{playback,isCurrent});
      if(!move||(!black&&(!move.ok||move.priorInvariantFailure))){
        detail=move?.priorInvariantFailure?.reason??move?.reason??"The Black waiting move was unavailable.";break;
      }
      const result=black?await game.move(move.from,move.to):await strategy.play(game,move,{isCurrent});
      current();
      if(!result.ok){detail=result.message;break;}
      const {from,to,piece,captured}=game.history.at(-1);
      moves.push({from,to,piece,...(captured?{captured}:{}),halfmoveClock:game.halfmoves,role:move.role??"White response",
        ...(move.marchStage?{stage:move.marchStage}:{}),...(move.marchGate?{marchGate:move.marchGate}:{})});
      if(piece==="queensW"){
        if(same(from,stateQueen))stateQueen=to;
        else activationPly??=game.history.length;
      }
    }
    current();
    const activations=await fourStateActivations(game,isCurrent);
    const won=game.outcome?.winner==="W"&&game.outcome.reason==="king-capture"&&moves.at(-1).captured==="kingsB";
    const outcome=won?"White captured the king":game.outcome?.reason==="fifty-move"?"Fifty-move draw":"White response unavailable";
    const matchesRecordedMoves=await matchesFourStateRecord(moves,seed);
    current();
    detail??=won?"White physically captured the Black king.":"The continuation stopped at its physical ply limit.";
    const {recordedTail,...metadata}=seed;
    return {...metadata,moves,activationPly,activations,outcome,matchesRecordedMoves,detail};
  }finally{strategy.dispose();}
}
