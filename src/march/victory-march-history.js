import {SparseGame,readHistoricalPosition} from "../chess/game.js";
import {marchConfinementViolation} from "./victory-march-confinement.js";

const checkedGames=new WeakMap();
const sameSquare=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];

// The sealed bishop lock permits one pawn to take the front queen on its
// central file. Both positions of the exchange must be safe on their own.
export function marchConfinementCheck(invariants,{onPendingRecapture,onThreatenedEscape,checkpoint}={}){
  return (board,changed,history,isCurrent,{lookup}={})=>marchConfinementViolation(board,changed,history,isCurrent,{
    onPendingRecapture,onThreatenedEscape,checkpoint,lookup,
    async checkRecapture(arrival,move){
      const last=arrival.history.at(-1);
      if(!last || !isCurrent() || await invariants.changedPositionViolation(arrival,[last.from,last.to],arrival.history,isCurrent))return false;
      if(await invariants.captureViolation(arrival,move,arrival.history,{isCurrent}) ||
          await invariants.actorMoveViolation(move,arrival.history))return false;
      const after=new SparseGame(arrival.store);
      after.restore(arrival.snapshot());after.applySparseMove(move.from,move.to,move.piece,move.captured);
      const changed=[move.from,move.to],afterHistory=[...arrival.history,move];
      return !await invariants.changedPositionViolation(after,changed,afterHistory,isCurrent)
        && !await marchConfinementViolation(after,changed,afterHistory,isCurrent)
        && !await invariants.newlyEnabledPawnViolation(arrival,move,{isCurrent,afterCandidate:marchConfinementViolation})
        && isCurrent();
    }
  });
}

export function pendingMarchDefense(game){return checkedGames.get(game)?.pending??null;}

// Each sibling tests its own actual moves on an independent sparse board.
// Retain the shared physical history and its already checked confinement
// prefix, including a pending next-ply capture or an observed failure.
export function forkMarchGame(game){
  const branch=new SparseGame(game.store);
  branch.restore(game);
  branch.history=game.history.slice();
  if(game.restoredPlies)branch.restoredPlies=new WeakSet(branch.history.filter(m=>game.restoredPlies.has(m)));
  const checked=checkedGames.get(game);
  if(checked&&checked.restoreVersion===game.historyRestoreVersion&&checked.end<=branch.history.length&&
      checked.last===branch.history[checked.end-1]){
    // The branch starts its own restore generation. Editing or undoing
    // a move in either game must invalidate only that game's prefix.
    checkedGames.set(branch,{...checked,restoreVersion:branch.historyRestoreVersion});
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
  let state=checkedGames.get(game);
  if(!state || state.start!==history[first] || state.end>history.length || state.last!==history[state.end-1] ||
      state.restoreVersion!==game.historyRestoreVersion){
    state={start:history[first],end:first,last:history[first-1],failure:null,pending:null,restoreVersion:game.historyRestoreVersion};
    checkedGames.set(game,state);
  }
  if(state.failure)return state.failure;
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
      position=new SparseGame(game.store);
      // Reconstruct from the compact physical checkpoint. Accessing the
      // public Undo maps here would expose them on every earlier move.
      const before=readHistoricalPosition(history[i+1]);
      if(before)position.restore(before);
      else{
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
    // The final physical ply shares the decision's verified board and
    // origin map. Earlier positions still have their own shorter prefix.
    const current=i+1===history.length && lookup?.matches(history);
    const prefix=current?history:history.slice(0,i+1);
    let pending=null;
    const check=invariants?marchConfinementCheck(invariants,{checkpoint,
      onPendingRecapture:(move,violation)=>{pending={move,violation,piece:move.captured,target:move.to};},
      onThreatenedEscape:m.piece?.endsWith("B")?(violation=>{pending={violation,piece:m.piece,target:m.to};}):null
    }):marchConfinementViolation;
    const violation=await check(position,changed,prefix,isCurrent,current?{lookup}:undefined);
    if(!isCurrent())return {ok:false,cancelled:true,reason:"Position changed."};
    state.end=i+1;state.last=m;state.pending=pending;
    if(violation){
      return state.failure={ok:false,invariantFailure:true,status:"march-confinement-violation",reason:violation.reason,
        analysis:{stage:"march-confinement",recordedPly:i+1,violations:[violation]}};
    }
  }
  return null;
}
