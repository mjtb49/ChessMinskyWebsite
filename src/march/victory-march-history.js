import {SparseGame,forkMoveHistory,historicalOccupancyFollows,privatePlaybackMove,readHistoricalPosition} from "../chess/game.js";
import {appendPieceHistory,originalPieceAt,recordPieceOrigin} from "../chess/piece-origins.js";
import {marchConfinementViolation} from "./victory-march-confinement.js";
import {marchHistoryRevision} from "./victory-march-state.js";

const checkedGames=new WeakMap();
const sameSquare=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];

// The sealed bishop lock permits one pawn to take the front queen on its
// central file. Both positions of the exchange must be safe on their own.
export function marchConfinementCheck(invariants,{onPendingRecapture,onThreatenedEscape,checkpoint}={}){
  const check=(board,changed,history,isCurrent,{lookup}={})=>marchConfinementViolation(board,changed,history,isCurrent,{
    onPendingRecapture,onThreatenedEscape,checkpoint,lookup,
    async checkRecapture(arrival,move,lookup){
      const last=arrival.history.at(-1);
      if(!last || !isCurrent() || await invariants.changedPositionViolation(arrival,[last.from,last.to],arrival.history,isCurrent,true,false,lookup))return false;
      if(await invariants.captureViolation(arrival,move,arrival.history,{isCurrent,lookup}) ||
          await invariants.actorMoveViolation(move,arrival.history))return false;
      const after=new SparseGame(arrival.store);
      after.restore(arrival);after.applySparseMove(move.from,move.to,move.piece,move.captured);
      const changed=[move.from,move.to],next=appendPieceHistory(arrival.history,move,lookup,true);
      return !await invariants.changedPositionViolation(after,changed,next.history,isCurrent,true,false,next.lookup)
        && !await marchConfinementViolation(after,changed,next.history,isCurrent,{lookup:next.lookup})
        && !await invariants.newlyEnabledPawnViolation(arrival,move,{isCurrent,lookup,afterCandidate:marchConfinementViolation})
        && isCurrent();
    }
  });
  check.readOnlyHistory=true;
  return check;
}

function checkedHistory(game){
  const state=checkedGames.get(game);
  if(state?.restoreVersion===game.historyRestoreVersion && state?.revision===marchHistoryRevision(game))return state;
}
export function pendingMarchDefense(game){return checkedHistory(game)?.pending??null;}

// Each sibling tests its own actual moves on an independent sparse board.
// Retain the shared physical history and its already checked confinement
// prefix, including a pending next-ply capture or an observed failure.
export function forkMarchGame(game){
  const branch=new SparseGame(game.store);
  branch.restore(game);
  branch.history=forkMoveHistory(game.history);
  if(game.restoredPlies)branch.restoredPlies=new WeakSet(branch.history.filter(m=>game.restoredPlies.has(m)));
  const checked=checkedHistory(game);
  if(checked&&checked.end<=branch.history.length&&
      checked.last===branch.history[checked.end-1]){
    // The branch starts its own restore generation. Editing or undoing
    // a move in either game must invalidate only that game's prefix.
    checkedGames.set(branch,{...checked,replay:null,revision:marchHistoryRevision(branch),restoreVersion:branch.historyRestoreVersion});
  }
  return branch;
}

// A Black capture can open a chamber for just one halfmove. Checking the
// position after White's recapture would miss that breach. Walk each actual
// position once, starting at the first physical native-queen move. Undo or
// replacement of a move invalidates its checked suffix.
export async function marchHistoryFailure(game,march,isCurrent=()=>true,invariants,checkpoint,lookup){
  const first=march?.activations?.[0]?.ply;
  if(!Number.isInteger(first))return null;
  const history=game.history;
  let state=checkedHistory(game);
  if(!state || state.start!==history[first] || state.end>history.length || state.last!==history[state.end-1]){
    state={start:history[first],end:first,last:history[first-1],failure:null,pending:null,
      revision:marchHistoryRevision(game),restoreVersion:game.historyRestoreVersion};
    checkedGames.set(game,state);
  }
  if(state.failure||state.end===history.length)return state.failure;
  // Opening a game partway through the march can require thousands of
  // checks. Keep one private prefix and advance its physical identities
  // after each ply. Normal play checks at most the last move of each side
  // and can use the caller's indexed history directly.
  let replay,sequence;
  // The last ply was checked on the live board. Its preceding position
  // is still useful at the next turn if these are consecutive private
  // Undo records. Take sole ownership before any asynchronous check.
  if(state.replay&&privatePlaybackMove(state.last,state.end-1)&&
      historicalOccupancyFollows(state.last,history[state.end])){
    replay=state.replay;
    const {from,to,piece,captured}=state.last;
    replay.applySparseMove(from,to,piece,captured);
  }
  state.replay=null;
  if(history.length-state.end>2){
    const prefix=history.slice(0,state.end),origins=new Map();
    for(let i=0;i<prefix.length;i++){
      if(checkpoint&&i%4096===0)await checkpoint();
      if(!isCurrent())return {ok:false,cancelled:true,reason:"Position changed."};
      recordPieceOrigin(origins,prefix[i]);
    }
    const index={matches:h=>h===prefix,originAt:(at,piece)=>originalPieceAt(origins,at,piece)};
    sequence={history:prefix,lookup:index,origins};
  }
  for(let i=state.end;i<history.length;i++){
    if(checkpoint)await checkpoint();
    if(!isCurrent())return {ok:false,cancelled:true,reason:"Position changed."};
    const m=history[i];
    if(m.captured==="kingsB")break;
    if(state.pending && !(m.piece?.endsWith("W") && m.captured===state.pending.piece && sameSquare(m.to,state.pending.target))){
      const violation={...state.pending.violation,kind:state.pending.move?"march-lock-recapture-missed":"march-interception-missed",
        reason:state.pending.move?"White left the capturing bishop-lock pawn on the entrance instead of taking it on the next ply.":
          "White left the Black piece on ("+state.pending.target+") with an escape on its next turn."};
      state.end=i+1;state.last=m;
      return state.failure={ok:false,invariantFailure:true,status:violation.kind,reason:violation.reason,
        analysis:{stage:"march-confinement",recordedPly:i+1,violations:[violation]}};
    }
    let position=game;
    if(i+1<history.length){
      // A compact Undo record omits the maps only when it verifies both
      // the preceding physical move and a consecutive checkpoint step.
      // An edited Undo position or a group boundary supplies its own maps.
      const before=readHistoricalPosition(history[i+1],replay?m:undefined);
      if(before){
        replay??=new SparseGame(game.store);
        if(before.removed)replay.restore(before);
        else{
          replay.applySparseMove(m.from,m.to,m.piece,m.captured);
          replay.turn=before.turn;replay.halfmoves=before.halfmoves;replay.outcome=before.outcome;
        }
        position=replay;
      }else{
        replay=null;
        position=new SparseGame(game.store);
        // Recorded test positions may supply only the initial snapshot.
        const start=readHistoricalPosition(history[first]);
        if(start)position.restore(start);
        for(const ply of history.slice(start?first:0,i+1))
          if(ply.from&&ply.to)position.applySparseMove(ply.from,ply.to,ply.piece,ply.captured);
      }
    }
    // An empty changed list checks the original component baselines and
    // every sparse setup difference on the activation board.
    const changed=i===first||game.restoredPlies?.has(m)?[]:[m.from,m.to].filter(Boolean);
    // Use this decision's checked blocks for the current position and the
    // shorter replay before Black moved. Keep a distinct tail for each.
    if(sequence){
      sequence.history.push(m);
      recordPieceOrigin(sequence.origins,m);
    }
    const indexed=sequence??(lookup?.matches(history) && (i+1===history.length?{history,lookup}:lookup.prefix?.(i+1,true)));
    const prefix=indexed?.history??history.slice(0,i+1);
    let pending=null;
    const check=invariants?marchConfinementCheck(invariants,{checkpoint,
      onPendingRecapture:(move,violation)=>{pending={move,violation,piece:move.captured,target:move.to};},
      onThreatenedEscape:m.piece?.endsWith("B")?(violation=>{pending={violation,piece:m.piece,target:m.to};}):null
    }):marchConfinementViolation;
    const violation=await check(position,changed,prefix,isCurrent,indexed?{lookup:indexed.lookup}:undefined);
    if(!isCurrent())return {ok:false,cancelled:true,reason:"Position changed."};
    state.end=i+1;state.last=m;state.pending=pending;
    if(position===game&&privatePlaybackMove(m,i))state.replay=replay;
    if(violation){
      return state.failure={ok:false,invariantFailure:true,status:"march-confinement-violation",reason:violation.reason,
        analysis:{stage:"march-confinement",recordedPly:i+1,violations:[violation]}};
    }
  }
  return null;
}
