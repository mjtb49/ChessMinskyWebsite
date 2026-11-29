import {approachLowerWall,trackMarchVisitors,marchTravelState} from "./victory-march-route.js";
import {allRegistersGone,loneTravellerOptions} from "../victory-march-escort.js";
import {continueOutside} from "./victory-march-exterior.js";

const equal=(a,b)=>a?.[0]===b?.[0] && a?.[1]===b?.[1];
const blocked=reason=>({ok:false,reason});

function openedFace(game,activation){
  const {part,ply,origin}=activation,move=game.history[ply],landing=move.to;
  const step=Math.sign(landing[0]-origin[0]);
  if(!step||move.captured!=="queensB")return null;
  const faces=game.store.templates[part[1]].pieces.filter(([,y,piece])=>y===0&&piece==="pawnsW").map(([x])=>part[2]+x);
  const face=step<0?Math.min(...faces):Math.max(...faces);
  if((landing[0]-face)*step<0)return null;
  const dy=Math.sign(landing[1]-origin[1]);
  const hole=[face,origin[1]+dy*Math.abs(face-origin[0])];
  return {step,hole,inner:[face-step,hole[1]-dy],landing,ply};
}

// A register incursion can activate a vertical wall strip one rank high.
// The capture itself opens the pawn face. Clear it and send a second native
// queen through that same opening, keeping their identities across replies.
export async function marchFromSideWall(game,march,options) {
  const {part}=march,{store}=game;
  let opening=openedFace(game,march);
  if(!opening){
    // A diagonal recapture from an adjoining one-rank strip can open this
    // rank's pawn face. A later register capture inside this strip activates
    // it without crossing the face again. Keep its existing physical sortie.
    for(const previous of (march.activations??[]).slice(0,-1).reverse()){
      if(previous.part[1]!==part[1]||previous.part[2]!==part[2])continue;
      const prior=openedFace(game,previous);
      if(prior?.hole[1]===part[3]){opening=prior;break;}
    }
  }
  if(!opening)return blocked("The activated side-wall strip has no recorded pawn-face opening.");
  const {step,hole,inner,landing,ply}=opening;
  // A register can intercept a visitor beyond the perimeter strip. The new
  // queen passes through the face on her way to the recapture. Use the
  // crossed square for replacements and the actual landing for the survivor.
  const pair=trackMarchVisitors(game.history.slice(ply+1),m=>equal(m.from,inner)&&equal(m.to,hole),options.exchange,[landing],marchTravelState(game,march).guardians);
  async function tryMove(from,to,travel,reason) {
    const move={from,to,piece:"queensW",captured:null};
    if (await options.accept(move,{travelling:travel})) return {ok:true,move,stage:"side-wall",travelling:travel,reason};
    return null;
  }
  if(pair.length===1 && options.exchange?.survivors.has(pair[0].join()))options=loneTravellerOptions(game,options);
  else if (pair.length<2) {
    const soloAvailable=pair.length===1 && allRegistersGone(game);
    if(soloAvailable)options=loneTravellerOptions(game,options);
    if (pair.some(p=>equal(p,hole))) {
      const r=await tryMove(hole,[hole[0]+step,hole[1]],true,"Clear the side-wall opening while another wall queen guards it.");
      if (r) return r;
    } else if (!await game.pieceAt(...inner)) {
      const r=await tryMove([inner[0]-step,inner[1]],inner,false,"Slide a second queen along the activated wall strip to the breach.");
      if (r) return r;
    } else {
      const r=await tryMove(inner,hole,true,"Bring the second queen to the breach beside her escort.");
      if (r) return r;
    }
    if(!soloAvailable)return blocked("The side-wall breach has no safe second queen ready to join the escort.");
  }
  const walls=store.manifest.overview?.walls?.filter(w=>w[0]==="v")??[];
  if (!walls.length) return blocked("The side-wall breach needs the assembled perimeter.");
  const left=part[2]===Math.min(...walls.map(w=>w[2]));
  if (left===(step<0))
    return continueOutside(game,march,{...options,hole,travellers:pair,sideExit:step});

  return approachLowerWall(game,march,hole,pair,game.history.slice(ply+1),options);
}
