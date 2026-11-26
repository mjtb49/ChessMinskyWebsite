// Review-only fault injection. Never imported by either live player.
import {machineSnapshot} from "../../../playback/abstract-machine.js";
import {SparseGame} from "../../../chess/game.js";
import {WhiteStrategy} from "../../../strategy/white/white-strategy.js";
import {proposeDeviatorWait} from "../../../playback/deviator-wait.js";
import {transitionInterior} from "../../../march/victory-march.js";
import {victoryMarchState} from "../../../march/victory-march-state.js";
import {componentName} from "../../../ui/component-names.js";

const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
export const captureBranchBudget=500;

export async function captureBranchPoints(store,position,record){
  const game=new SparseGame(store),moves=[...position.mainline.slice(0,record.prefix),...record.moves],points=[];
  const registers=(store.manifest.markers.registerQueens??[]).map(p=>[...p]);
  let stateQueen=store.manifest.markers.whiteQueenStart,inside=false;
  for(const [i,move] of moves.entries()){
    const state=move.piece==="queensW"&&same(stateQueen,move.from);
    if(state)stateQueen=move.to;
    if(move.captured==="queensW"&&same(move.to,stateQueen))stateQueen=null;
    const r=registers.findIndex(p=>same(p,move.from));
    if(move.piece==="queensB"&&r!==-1)registers[r]=move.to;
    if(move.captured==="queensB"){
      const lost=registers.findIndex(p=>same(p,move.to));
      if(lost!==-1)registers[lost]=null;
    }
    const result=await game.move(move.from,move.to);
    if(!result.ok||game.history.at(-1).piece!==move.piece||game.history.at(-1).captured!==(move.captured??null)
      ||game.halfmoves!==move.halfmoveClock)throw new Error("Invalid base game "+record.id+" at ply "+(i+1));
    if(i+1>=record.activationPly&&record.activationPly!==null&&move.piece==="queensW"&&!state){
      if(transitionInterior(store,move.to))inside=true;
      if(!inside&&!game.outcome&&registers.some(Boolean))points.push(i+1);
    }
  }
  return {game,moves,points};
}

export function captureBranchBoard(base,ply){
  const game=new SparseGame(base.store);
  game.restore(base.history[ply]?.before??base.snapshot());
  game.history=base.history.slice(0,ply);
  return game;
}

export async function injectRegisterCapture(game,index){
  const last=game.history.at(-1),positions=machineSnapshot(game.store.manifest,game.history).positions;
  const from=positions[index+1],to=last?.to;
  if(!Number.isInteger(index)||index<0||index>2||game.turn!=="B"||last?.piece!=="queensW"||same(positions[0],to)
    || !from||await game.pieceAt(...from)!=="queensB"||await game.pieceAt(...to)!=="queensW"
    ||transitionInterior(game.store,to))throw new Error("Synthetic capture requires a live original register and the last moved non-state queen outside the transition area.");
  const result=game.recordedMove(from,to,"queensB","queensW");
  if(!result.ok)throw new Error(result.message);
  return {from,to,piece:"queensB",captured:"queensW",halfmoveClock:game.halfmoves,role:"Simulated register capture",syntheticRegister:index};
}

function savedMove(game,role,reason,stage){
  const {from,to,piece,captured}=game.history.at(-1);
  return {from,to,piece,...(captured?{captured}:{}),halfmoveClock:game.halfmoves,role,reason,...(stage?{stage}:{})};
}

export async function runCaptureBranch(base,record,ply,{limit=captureBranchBudget,chain=false,sharedStrategy,verifiedPrefix=[]}={}){
  const game=captureBranchBoard(base,ply),strategy=sharedStrategy??new WhiteStrategy(game.store);
  if(strategy.store!==game.store)throw Error("The branch responder belongs to another machine.");
  const shuttles=[];
  for(const m of record.moves){
    if(!["Gate bishop","HALT king","Black wait"].includes(m.role)||m.captured)continue;
    for(const [from,to] of [[m.from,m.to],[m.to,m.from]])
      if(!shuttles.some(s=>same(s.from,from)&&same(s.to,to)))shuttles.push({from,to,piece:m.piece,role:"Black wait",reason:"Use this game's physical waiting shuttle."});
  }
  const moves=[],used=new Set();let outcome,detail,milestone,invariantFailure;
  try{
    for(const m of verifiedPrefix){
      if(m.syntheticRegister!==undefined){
        if(used.has(m.syntheticRegister)||!chain&&used.size)throw Error("A resumed trial reused an intercepted register.");
        const capture=await injectRegisterCapture(game,m.syntheticRegister);
        if(!same(capture.from,m.from)||!same(capture.to,m.to))throw Error("The historical simulated register capture changed.");
        used.add(m.syntheticRegister);
      }else{
        const played=await game.move(m.from,m.to);
        if(!played.ok)throw Error("Invalid historical continuation at ply "+(game.history.length+1)+": "+played.message);
      }
      const played=game.history.at(-1);
      if(played.piece!==m.piece||played.captured!==(m.captured??null)||game.halfmoves!==m.halfmoveClock)
        throw Error("Historical continuation piece or clock changed at ply "+game.history.length);
      moves.push(m);
    }
    for(let n=moves.length;n<limit&&!game.outcome;n++){
      if(game.turn==="B"){
        const positions=machineSnapshot(game.store.manifest,game.history).positions;
        const last=game.history.at(-1);
        const exposed=last?.piece==="queensW"&&!same(positions[0],last.to)&&!transitionInterior(game.store,last.to);
        const index=positions.slice(1).findIndex((p,i)=>p&&!used.has(i));
        if(!n || chain && index!==-1 && exposed){
          moves.push(await injectRegisterCapture(game,index));used.add(index);continue;
        }
        let attack;
        if(exposed){
          for(const ray of await game.slidingRayLimits(last.to,"queensW")){
            if(!ray.capture||!Number.isFinite(ray.distance))continue;
            const from=[last.to[0]+ray.dx*ray.distance,last.to[1]+ray.dy*ray.distance],piece=await game.pieceAt(...from);
            if(["bishopsB","pawnsB"].includes(piece)&&await game.validatePattern(piece,from,last.to,"queensW")){
              attack={from,to:last.to,role:"Gate interception",reason:"A local defender captures the visiting queen."};break;
            }
          }
        }
        if(exposed&&!attack)for(const from of positions.slice(1)){
          if(from && await game.validatePattern("queensB",from,last.to,"queensW")){
            attack={from,to:last.to,role:"Register interception",reason:"Capture the non-state queen on a legal ray."};break;
          }
        }
        let wait=attack;
        if(!wait)for(const candidate of shuttles){
          if(await game.pieceAt(...candidate.from)===candidate.piece&&!await game.pieceAt(...candidate.to)
            &&await game.validatePattern(candidate.piece,candidate.from,candidate.to,null)){wait=candidate;break;}
        }
        wait??=await proposeDeviatorWait(game);
        if(!wait?.from){outcome="Black probe exhausted";detail=wait?.reason;break;}
        const result=await game.move(wait.from,wait.to);
        if(!result.ok)throw new Error(result.message);
        moves.push(savedMove(game,wait.role??"Black wait",wait.reason));
      }else{
        const reply=await strategy.propose(game);
        if(!reply.ok){
          outcome=reply.invariantFailure?"Construction invariant violated":"White response unavailable";
          detail=reply.reason;invariantFailure=reply.invariantFailure?reply.analysis:undefined;break;
        }
        const result=await strategy.play(game,reply);
        if(!result.ok){outcome="White move rejected";detail=result.message;break;}
        moves.push({...savedMove(game,reply.role??"White response",reply.reason,reply.marchStage),...(reply.marchGate?{marchGate:reply.marchGate}:{})});
        if(reply.priorInvariantFailure)invariantFailure=reply.priorInvariantFailure.analysis;
        if(result.marchMilestone){milestone=result.marchMilestone;outcome="Bishop-lock pawn captured";break;}
      }
    }
    if(game.outcome)outcome=game.outcome.reason==="king-capture"?(game.outcome.winner==="W"?"White captured the king":"Black captured the king"):"Fifty-move draw";
    const march=await victoryMarchState(game);
    const activations=(march?.activations??[]).map(({part,ply,origin})=>({ply:ply+1,component:componentName(game.store.templates[part[1]].source),source:game.store.templates[part[1]].source,componentOrigin:part.slice(2,4),queenOrigin:origin}));
    return {outcome:outcome??"Ply budget reached",detail:detail??(outcome?"The branch ended at the recorded position.":"The branch reached its continuation limit."),
      moves,activations,...(milestone?{milestone}:{}),...(invariantFailure?{invariantFailure}:{}),simulated:used.size};
  }finally{if(!sharedStrategy)strategy.dispose();}
}
