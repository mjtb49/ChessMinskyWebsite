import {crossesMarchInterior} from "../victory-march-interiors.js";
import {activateMarchWall,usesForbiddenMarchPipe} from "./victory-march-route.js";
import {findEscortedMove,liveMarchRegisters} from "../victory-march-escort.js";

const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];

// From the upper face at (32,72) the pair has entered BLACK input's small
// enclosed pocket. Its right wall has a Black pawn, White pawn, rook and
// native queen on file 37. The new band reaches an exterior floor at (40,45).
export async function blackInputUpperHandoff(game,march,hole,pair,options) {
  const [,id,x,y]=march.part,at=(u,v)=>[x+u,y+v];
  if(!options.localGate||game.store.templates[id].source!=="state_blocks/black_input_gate.txt"
    ||!same(hole,at(32,72)))return null;
  const approach=at(36,79),target=at(37,80);
  const occupant=await game.pieceAt(...target);
  const contested=occupant==="queensB"&&liveMarchRegisters(game,options.exchange)?.has(target.join())&&
    game.history.some(m=>m.piece==="queensW"&&m.captured==="pawnsB"&&same(m.to,target));
  if(occupant==="pawnsB"||contested){
    // Open the diagonal to the upper-right pawn before committing a queen
    // there. She will need the same diagonal to clear the pawn file again.
    const blocker=await game.pieceAt(...approach);
    if(blocker&&blocker!=="pawnsB"&&!pair.some(p=>same(p,approach)))return null;
    const sites=[[34,74],[34,79],[34,77],[35,78],[35,79],[36,80]].map(([u,v])=>at(u,v));
    const route={...options,allowedSegment:async(from,to)=>!crossesMarchInterior(game.store,from,to,options.localGate)&&!await usesForbiddenMarchPipe(game,from,to)};
    let move=await findEscortedMove(game,pair,sites,blocker==="pawnsB"?approach:target,route);
    if(!move){
      // A White pawn that captured before activation can still occupy one of
      // the staging files. Test the remaining intersections between this
      // opening and the receiving wall, with the same guard and pipe checks.
      const pocket=[];
      for(let v=hole[1];v<=target[1];v++)for(let u=hole[0];u<=target[0];u++)pocket.push([u,v]);
      move=await findEscortedMove(game,pair,pocket,blocker==="pawnsB"?approach:target,route);
    }
    const blockingPawn=at(34,79);
    if(!move&&await game.pieceAt(...blockingPawn)==="pawnsB"&&
      game.history.some(m=>m.piece==="pawnsB"&&m.captured==="queensW"&&same(m.to,blockingPawn)))
      move=await findEscortedMove(game,pair,sites,blockingPawn,route);
    // A gate pawn may take the first visitor. Its recapture vacates a
    // horizontal route beside the undefended wall pawn. The survivor
    // can reach it without taking its defended neighbour on file 36.
    if(!move&&blocker==="pawnsB"&&pair.length===1&&options.exchange?.survivors.has(pair[0].join()))
      move=await findEscortedMove(game,pair,[...sites,at(35,80)],target,route);
    if(!move)return null;
    const breach=same(move.to,target);
    return {ok:true,move,travelling:true,stage:breach?"breach-wall":"escort-wall",
      reason:breach?"Clear the black piece above the right-hand BLACK input wall."
        :move.captured?"Clear the diagonal to the right-hand wall.":"Approach the right-hand wall along the guarded diagonal."};
  }
  if(pair.some(p=>same(p,target))){
    for(const to of [approach,at(35,78),at(34,77),at(36,80)]){
      const move={piece:"queensW",from:target,to,captured:null};
      if(!await game.pieceAt(...to)&&await game.validatePattern(move.piece,target,to,null)
        &&await options.accept(move,{travelling:true})&&options.isCurrent())
        return {ok:true,move,travelling:true,stage:"clear-pawn-file",
          reason:"Retreat along the open diagonal so the right wall's pawn can advance."};
    }
  }
  return activateMarchWall(game,march.part,target,pair,options);
}
