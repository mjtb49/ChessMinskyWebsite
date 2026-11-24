import {activateMarchWall,usesForbiddenMarchPipe} from "./victory-march-route.js";
import {findEscortedMove} from "./victory-march-escort.js";

const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];

// From the upper face at (32,72) the pair has entered BLACK input's small
// enclosed pocket. Its right wall has a Black pawn, White pawn, rook and
// native queen on file 37. The new band reaches an exterior floor at (40,45).
export async function blackInputUpperHandoff(game,march,hole,pair,options) {
  const [,id,x,y]=march.part,at=(u,v)=>[x+u,y+v];
  if(game.store.templates[id].source!=="state_blocks/black_input_gate.txt"
    ||!same(hole,at(32,72)))return null;
  const approach=at(36,79),target=at(37,80);
  if(await game.pieceAt(...target)==="pawnsB"){
    // Open the diagonal to the upper-right pawn before committing a queen
    // there. She will need the same diagonal to clear the pawn file again.
    const blocker=await game.pieceAt(...approach);
    if(blocker&&blocker!=="pawnsB"&&!pair.some(p=>same(p,approach)))return null;
    const goal=blocker==="pawnsB"?approach:target;
    const sites=[[34,74],[34,79],[34,77],[35,78],[35,79],[36,80]].map(([u,v])=>at(u,v));
    const move=await findEscortedMove(game,pair,sites,goal,{...options,
      allowedSegment:async(from,to)=>!await usesForbiddenMarchPipe(game,from,to)});
    if(!move)return null;
    const breach=same(move.to,target);
    return {ok:true,move,travelling:true,stage:breach?"breach-wall":"escort-wall",
      reason:breach?"Capture the pawn above the right-hand BLACK input wall."
        :move.captured?"Clear the diagonal to the right-hand wall.":"Bring the two queens up the guarded diagonal inside the pocket."};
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
