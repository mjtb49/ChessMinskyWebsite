import {approachLowerWall,trackMarchVisitors,marchTravelState} from "./victory-march-route.js";
import {allRegistersGone,loneTravellerOptions} from "../victory-march-escort.js";
import {continueOutside} from "./victory-march-exterior.js";

const equal=(a,b)=>a?.[0]===b?.[0] && a?.[1]===b?.[1];
const blocked=reason=>({ok:false,reason});

// A register incursion can activate a vertical wall strip one rank high.
// The capture itself opens the pawn face. Clear it and send a second native
// queen through that same opening, keeping their identities across replies.
export async function marchFromSideWall(game,march,options) {
  const {part,ply,origin}=march, {store}=game;
  const tpl=store.templates[part[1]], activation=game.history[ply], hole=activation.to;
  const file=hole[0]-part[2];
  const faces=tpl.pieces.filter(([,y,piece])=>y===0 && piece==="pawnsW").map(([x])=>x);
  if (!faces.includes(file) || activation.captured!=="queensB") return blocked("This side-wall vacancy has no recorded register breach on a pawn face.");
  const step=file===Math.min(...faces)?-1:1;
  const originalRank=origin[1], inner=[hole[0]-step,originalRank];
  const pair=trackMarchVisitors(game.history.slice(ply+1),m=>equal(m.from,inner)&&equal(m.to,hole),options.exchange,[hole],marchTravelState(game,march).guardians);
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
