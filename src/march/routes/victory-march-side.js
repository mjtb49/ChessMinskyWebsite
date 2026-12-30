import {approachLowerWall,trackMarchVisitors,marchTravelState,nativeMarchQueen,sidePassage} from "./victory-march-route.js";
import {allRegistersGone,loneTravellerOptions} from "../victory-march-escort.js";
import {continueOutside} from "./victory-march-exterior.js";
import {outwardWallFace,perimeterPawnFace} from "./victory-march-edge.js";
import {horizontalWallDescent} from "./victory-march-descent.js";
import {queenAligned} from "../../chess/board-geometry.js";

const equal=(a,b)=>a?.[0]===b?.[0] && a?.[1]===b?.[1];
const blocked=reason=>({ok:false,reason});

function openedFace(game,activation){
  const {part,ply}=activation,move=game.history[ply];
  const face=perimeterPawnFace(game.store.templates[part[1]],part,move);
  return face && {step:face.d,hole:[face.x,face.y],inner:face.inner,landing:move.to,ply};
}

// A register incursion can activate a vertical wall strip one rank high.
// The capture itself opens the pawn face. Clear it and send a second native
// queen through that same opening, keeping their identities across replies.
export async function marchFromSideWall(game,march,options) {
  const {part}=march,{store}=game;
  let opening=openedFace(game,march),adjoining=false;
  if(!opening){
    // A diagonal recapture from an adjoining one-rank strip can open this
    // rank's pawn face. A later register capture inside this strip activates
    // it without crossing the face again. Keep its existing physical sortie.
    for(const previous of (march.activations??[]).slice(0,-1).reverse()){
      if(previous.part[1]!==part[1]||previous.part[2]!==part[2])continue;
      const prior=openedFace(game,previous);
      if(!prior)continue;
      const current=game.history[march.ply].to;
      if(prior.hole[1]!==part[3] && !queenAligned(current,prior.hole))continue;
      opening=prior;adjoining=true;
      // The first sortie may already have activated a lower wall. A new
      // visitor through this same aperture must look for a fresh receiving
      // file rather than trying to push the previous wall pawn again.
      const receiver=horizontalWallDescent(game,march)?.breachedReceiver(game.history.slice(prior.ply,march.ply));
      if(receiver && march.activations.some(a=>a.ply>prior.ply && a.ply<march.ply &&
          receiver.part.slice(1,4).every((v,i)=>a.part[i+1]===v))){
        opening={...prior,landing:null,ply:march.ply};
      }
      break;
    }
  }
  if(!opening)return blocked("The activated side-wall strip has no recorded pawn-face opening.");
  const {step,hole,inner,landing,ply}=opening;
  // A register can intercept a visitor beyond the perimeter strip. The new
  // queen passes through the face on her way to the recapture. Use the
  // crossed square for replacements and the actual landing for the survivor.
  // A replacement may take the next register beyond the hole in one
  // move, even after the first traveller has been intercepted elsewhere.
  const edge={x:hole[0],y:hole[1],d:step};
  const native=(at,index)=>nativeMarchQueen(game,march,at,index,options.originBefore);
  const joins=(m,i)=>sidePassage(m,edge) && (equal(m.from,inner) ||
    (m.from[0]-hole[0])*step<0 && native(m.from,ply+1+i));
  const pair=trackMarchVisitors(game.history.slice(ply+1),joins,options.exchange,landing?[landing]:[],marchTravelState(game,march).guardians);
  async function tryMove(from,to,travel,reason) {
    const move={from,to,piece:"queensW",captured:null};
    if (await options.accept(move,{travelling:travel})) return {ok:true,move,stage:"side-wall",travelling:travel,reason};
    return null;
  }
  if(pair.length===1 && options.exchange?.survivors.has(pair[0].join()))options=loneTravellerOptions(game,options);
  else if (pair.length<2) {
    const soloAvailable=pair.length===1 && allRegistersGone(game,options.exchange);
    if(soloAvailable)options=loneTravellerOptions(game,options);
    if(adjoining&&!await game.pieceAt(...hole)){
      const from=game.history[march.ply].to;
      if(native(from) && sidePassage({from,to:hole,piece:"queensW"},edge)){
        const r=await tryMove(from,hole,true,"Join the earlier side-wall breach from the newly activated strip.");
        if(r)return r;
      }
    }
    // A diagonal capture can cross several one-rank strips. Refill the
    // vacancy on the active strip when the square just inside the face
    // belongs to a different strip and is still empty.
    const seat=!adjoining && store.templates[part[1]].height===1 && inner[1]!==part[3] &&
      !await game.pieceAt(...inner)?march.origin:inner;
    if (pair.some(p=>equal(p,hole))) {
      for(const dy of [0,1,-1]){
        const r=await tryMove(hole,[hole[0]+step,hole[1]+dy],true,"Clear the side-wall opening while another wall queen guards it.");
        if(r)return r;
      }
    } else if (!await game.pieceAt(...seat)) {
      // Successive interceptions can leave several adjacent vacancies.
      // Only the first piece inside this strip can slide up to the opening.
      const end=[part[2]+(step>0?-1:store.templates[part[1]].width),seat[1]];
      const next=await store.firstOccupiedOnSegment(seat,end,game.removed,game.dynamic);
      if(next?.piece==="queensW" && native([next.x,next.y])){
        const r=await tryMove([next.x,next.y],seat,false,"Slide a native queen along the activated wall strip to the breach.");
        if(r)return r;
      }
    } else {
      const r=await tryMove(seat,hole,true,"Bring the second queen to the breach beside her escort.");
      if (r) return r;
    }
    // A diagonal row of guardians can occupy the next file behind the
    // vacancy. Another native queen can guard the lead through the same hole.
    if(!await game.pieceAt(...hole)){
      const rays=await game.slidingRayLimits(hole,"queensB",{captureType:"queensW"});
      for(const {dx,capture,blockerSquare:from} of rays){
        if(dx!==-step || !capture || !native(from))continue;
        const r=await tryMove(from,hole,true,"Bring a native queen through the open side pawn file to join the escort.");
        if(r)return r;
      }
    }
    if(!soloAvailable)return blocked("The side-wall breach has no safe second queen ready to join the escort.");
  }
  const walls=store.manifest.overview?.walls?.filter(w=>w[0]==="v")??[];
  if (!walls.length) return blocked("The side-wall breach needs the assembled perimeter.");
  if(outwardWallFace(store,part,step))
    return continueOutside(game,march,{...options,hole,travellers:pair,sideExit:step});

  return approachLowerWall(game,march,hole,pair,game.history.slice(ply+1),options);
}
