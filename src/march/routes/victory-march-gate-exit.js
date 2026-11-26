import {SparseGame} from "../../chess/game.js";
import {activateMarchWall,chooseMarchHoles,marchWallSector} from "./victory-march-route.js";
import {whitePieceAttackersAfter} from "../../strategy/white/white-mainline-continuation.js";

const same=(a,b)=>a[0]===b[0] && a[1]===b[1];
const key=([x,y])=>`${x},${y}`;

// The inner queen bands in the clock gate and the WHITE-input entrance
// face the gate corridor. Its pawn line can be a usable floor even when
// the isolated component has another band between that line and its edge.
export async function leaveTransitionGate(game,march,active,options) {
  const [,id,x0,y0]=march.part,t=game.store.templates[id];
  if(t.source==="transitions/crossing.txt"){
    const {leaveCrossingBand}=await import("./victory-march-crossing.js");
    return leaveCrossingBand(game,march,active,options,t);
  }
  const clock=t.source.startsWith("transitions/fifty_move_rule_gate");
  if(!clock && !/transition_entrance_[lr]_with_white_input\.txt$/.test(t.source))return null;
  const at=([x,y])=>[x0+x,y0+y];
  const piece=(x,y)=>t.pieceMap.get(key([x,y]));
  const history=game.history.slice(march.ply+1);
  const queenMove=async(from,to,stage,reason)=>{
    if(!options.isCurrent() || !active.owns(from,game.history,march.sector) || await game.pieceAt(...from)!=="queensW")return null;
    const captured=await game.pieceAt(...to);
    if(captured && captured!=="pawnsB")return null;
    const move={from,to,piece:"queensW",captured},context={travelling:true,inTransition:true};
    if(!await game.validatePattern(move.piece,from,to,captured)
      || (await whitePieceAttackersAfter(game,move)).length || !await options.accept(move,context))return null;
    return {ok:true,move,stage,reason,...context};
  };
  const sector=([x,y])=>piece(x,y)==="queensW" && marchWallSector(t,[x,y])===march.sector;
  const floor=t.pieces.filter(([x,y,p])=>p==="pawnsW" && sector([x,y+1]) && !piece(x,y-1)
    && (piece(x-1,y)==="pawnsW" || piece(x+1,y)==="pawnsW")).map(([x,y])=>at([x,y]));
  // Figure 27's five-queen column is only one file wide. The first queen
  // can sidestep from the breached right face, let the corner pawn push,
  // then pass diagonally through it into the gate below.
  const column=clock && sector([24,15]),corner=at([25,14]);
  if(column)floor.unshift(corner);
  const flankPawn=at([25,11]);
  if(column && history.some(m=>m.piece==="queensW" && m.captured==="pawnsB" && same(m.to,flankPawn))){
    const next=await activateMarchWall(game,march.part,flankPawn,active.actors,{...options,inTransition:true});
    if(next)return next;
  }
  // The gate's own open port and its vulnerable pawn stacks can be nearer
  // than a HALT waypoint. A moved state queen or gate bishop can close a
  // particular passage. Try the whole geometric route on a copy before
  // committing the first move, then reconsider it after Black actually plays.
  const corridors=clock ? [[[4,14],[4,-1]],[[22,14],[22,26],[4,26],[4,36]]] : [[[39,25],[39,42],[44,42]]];
  const paths=[...corridors];
  if(column)paths.unshift(
    [[24,14],[24,12],[22,14],[4,14],[4,-1]],
    [[24,14],[24,13],[25,13],[26,12],[25,11]],
    [[24,14],[23,13],[22,13],[22,25],[25,25],[26,26],[26,36]],
    [[24,14],[24,13],[22,13],[22,25],[23,25],[27,29],[27,36]]
  );
  for(const actor of active.actors){
    if(!active.owns(actor,game.history,march.sector))continue;
    const local=[actor[0]-x0,actor[1]-y0];
    for(const path of paths){
      const index=path.findIndex(p=>same(p,local));
      const next=index<0 ? path : path.slice(index+1);
      if(!next.length || index<0 && (!corridors.includes(path) || local[1]!==path[0][1]))continue;
      const probe=new SparseGame(game.store);
      probe.restore(game.snapshot());
      let from=actor,first=null;
      for(const square of next){
        const to=at(square),captured=await probe.pieceAt(...to),move={from,to,piece:"queensW",captured};
        if(!options.isCurrent() || captured && captured!=="pawnsB"
          || !await probe.validatePattern("queensW",from,to,captured) || (await whitePieceAttackersAfter(probe,move)).length){
          first=null;break;
        }
        first??=to;
        probe.applySparseMove(from,to,"queensW",captured);
        from=to;
      }
      if(first){
        const move=await queenMove(actor,first,"gate-exit","Follow the clear gate passage to its port or the pawn sheltering the next queen band.");
        if(move)return move;
      }
    }
  }
  for(const hole of floor){
    const [x,y]=hole;
    const opened=history.findIndex(m=>m.piece==="pawnsW" && same(m.from,hole) && same(m.to,[x,y+1]));
    if(opened===-1)continue;
    if(history.slice(opened+1).some(m=>m.piece==="queensW" && m.from[1]>y && m.to[1]<y &&
      m.from[0]+(m.from[1]-y)*Math.sign(m.to[0]-m.from[0])===x))return null;
    for(const d of [-1,1])for(let n=1;n<=4;n++){
      const from=[x+d*n,y+n];
      if(!await game.pieceAt(...from))continue;
      const move=await queenMove(from,[x-d,y-1],"leave-wall","Leave the inner queen band through its opened pawn line.");
      if(move)return move;
      break;
    }
  }
  if(history.filter(m=>m.piece.endsWith("W")).length>=40)return null;
  if(column){
    const stage=at([26,15]),vacancy=at([25,15]);
    if(active.actors.some(p=>same(p,vacancy))){
      const move=await queenMove(vacancy,stage,"clear-gate-pawn","Clear the corner pawn’s advance while keeping its diagonal exit available.");
      if(move)return move;
    }
    if(active.actors.some(p=>same(p,stage)) && active.owns(stage,game.history,march.sector)){
      const move={from:corner,to:vacancy,piece:"pawnsW",captured:null};
      if(await options.accept(move))return {ok:true,move,stage:"open-wall",reason:"Advance the corner pawn to open the five-queen column into the lower gate."};
    }
  }
  return chooseMarchHoles(game,march,floor,{...options,inTransition:true});
}
