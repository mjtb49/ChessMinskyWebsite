import {SparseGame,forkMoveHistory,readHistoricalPosition} from "../../chess/game.js";
import {whitePieceAttackersAfter} from "../../strategy/white/white-mainline-continuation.js";
import {activeMarchHalt,locksNear,marchDestination} from "./victory-march-destination.js";
import {marchHistoryRevision} from "../victory-march-state.js";

const same=(a,b)=>a && b && a[0]===b[0] && a[1]===b[1];
const locate=([x,y],[a,b])=>[x+a,y+b];

// Figure 20, in template coordinates. The upper route exchanges pawns on
// ranks 12–14. The bishop on the central file remains behind its own pawns.
function landmarks(origin,above,left) {
  const at=p=>locate(origin,p);
  return above ? {
    landing:at([4,12]), landingPawn:at([5,13]), support:at([4,14]),
    first:at([5,13]), firstPawn:at([6,14]), edge:at([6,12]), exit:at([8,12]),
  } : {
    landing:at([4,4]), landingPawn:at([5,5]),
    edge:at([left?3:5,4]), exit:at([left?-1:8,4]),
  };
}

function column(at,landing,above) {
  return at[0]===landing[0] && (at[1]-landing[1])*(above?1:-1)>0;
}

// After the physical pawn captures the opened side can be traversed by
// an individual queen. Reassembling the column at this side can send its
// lead back and forth between the entrance and the waiting square.
export async function marchLockSideClosed(game,[x,y],above){
  const targets=above?[[5,13],[6,12]]:[[3,4],[5,4]];
  for(const [dx,dy] of targets)if(await game.pieceAt(x+dx,y+dy)==="pawnsB")return true;
  return false;
}

// Verify each gap. Three aligned queens separated by another wall cannot
// supply three consecutive physical moves from the same pipe.
async function formation(game,squares,landing,above) {
  const line=squares.filter(p=>column(p,landing,above))
    .sort((a,b)=>Math.abs(a[1]-landing[1])-Math.abs(b[1]-landing[1])).slice(0,3);
  if(line.length<3)return false;
  for(let i=0;i<line.length;i++)
    if(!await game.validatePattern("queensW",line[i],line[i-1]??landing,null))return false;
  return true;
}

function clone(game) {
  const probe=new SparseGame(game.store);
  probe.restore(game);
  probe.history=forkMoveHistory(game.history);
  return probe;
}

const starts=new WeakMap();

// Identify the initiation from the actual board before it. Manual exact
// play and Undo need no role tag or irreversibly stored phase.
async function beganWithThree(game,index,march,landing,above,ownsBefore) {
  const m=game.history[index];
  if(m.piece!=="queensW" || !same(m.to,landing) || !column(m.from,landing,above))return false;
  const cached=starts.get(m),revision=marchHistoryRevision(game);
  if(cached?.store===game.store && cached.revision===revision && cached.ply===march.ply)return cached.ok;
  const before=readHistoricalPosition(m);
  if(!before)return false;
  const probe=new SparseGame(game.store);
  probe.restore(before);
  const queens=[];
  for(const [key,piece] of probe.dynamic)if(piece==="queensW") {
    const at=key.split(",").map(Number);
    if(column(at,landing,above) && ownsBefore(at,index))queens.push(at);
  }
  const ok=await formation(probe,queens,landing,above);
  starts.set(m,{store:game.store,ply:march.ply,revision,ok});
  return ok;
}

export async function choosePipeAssault(game,march,{actors,ownsBefore,check,isCurrent},committed) {
  if(!actors.length)return null;
  const {locks}=marchDestination(game.store),halt=activeMarchHalt(game.store,march);
  for(const origin of locksNear(locks,actors,2)) {
    const [x,y]=origin,left=!halt || halt[0]+22<=x+4;
    if(!actors.some(p=>p[0]===x+4 || p[0]>=x+3 && p[0]<=x+6 && p[1]>=y+4 && p[1]<=y+14))continue;
    for(const above of [false,true]) {
      const p=landmarks(origin,above,left);
      if(!isCurrent())return null;
      if(committed) {
        let began=false,finished=false;
        for(let n=march.ply;n<game.history.length;n++) {
          const m=game.history[n];
          if(!began && m.piece==="queensW" && same(m.to,p.landing))
            began=await beganWithThree(game,n,march,p.landing,above,ownsBefore);
          else if(began && m.piece==="queensW" && same(m.from,p.edge) && same(m.to,p.exit)){finished=true;break;}
        }
        if(!began||finished)continue;
      } else if(!await formation(game,actors,p.landing,above)||!await marchLockSideClosed(game,origin,above))continue;
      const queue=actors.filter(at=>column(at,p.landing,above))
        .sort((a,b)=>Math.abs(a[1]-p.landing[1])-Math.abs(b[1]-p.landing[1]));
      async function offer(from,to,permittedPawn,reason) {
        if(!from || !actors.some(at=>same(at,from)) || !isCurrent())return null;
        const captured=await game.pieceAt(...to);
        if(captured && captured!=="pawnsB")return null;
        const move={from,to,piece:"queensW",captured};
        if(!await check(game,move))return null;
        // Allow only the named pawn capture. Inspect the actual hypothetical
        // Black ply and a surviving participant's legal recapture first.
        for(const attack of await whitePieceAttackersAfter(game,move)) {
          if(attack.piece!=="pawnsB" || !same(attack.from,permittedPawn))return null;
          const probe=clone(game);
          if(!(await probe.move(from,to)).ok || !(await probe.move(attack.from,to)).ok)return null;
          let answer=false;
          for(const guard of actors)if(!same(guard,from) && await check(probe,{from:guard,to,piece:"queensW",captured:"pawnsB"})){
            answer=true;break;
          }
          if(!answer)return null;
        }
        return {ok:true,move,travelling:true,inTransition:true,stage:"bishop-lock-assault",reason};
      }
      const exit=await offer(p.edge,p.exit,null,"Leave the bishop lock through the cleared flank.");
      if(exit)return exit;
      if(above) {
        const edge=await offer(p.first,p.edge,null,"Take the undefended outer pawn and clear the side of the lock.");
        if(edge)return edge;
        if(await game.pieceAt(...p.first)==="pawnsB" && !await game.pieceAt(...p.landing)) {
          // The pawn may have taken the flank queen. The support square
          // is the real recapture origin in that line.
          const recapture=await offer(p.support,p.first,p.firstPawn,"Recapture the pawn on the lock’s upper flank.");
          if(recapture)return recapture;
        }
        if(actors.some(at=>same(at,p.landing))) {
          if(!actors.some(at=>same(at,p.support))) {
            const join=await offer(queue[0],p.support,null,"Bring a second queen into position to defend the flank exchange.");
            if(join)return join;
          }
          const flank=await offer(p.landing,p.first,p.firstPawn,"Open the upper flank while the reserve queen covers the capture.");
          if(flank)return flank;
        }
      } else {
        const edge=await offer(p.landing,p.edge,null,"Take the sixth-rank pawn on the side of the lock.");
        if(edge)return edge;
      }
      const approach=await offer(queue[0],p.landing,p.landingPawn,
        "Challenge the lock pawn on the central file with wall queens ready to recapture.");
      if(approach)return approach;
    }
  }
  return null;
}
