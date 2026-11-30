import {forkMarchGame} from "../victory-march-history.js";
import {originalMarchSquare} from "../victory-march-state.js";
import {whitePieceAttackersAfter} from "../../strategy/white/white-mainline-continuation.js";

const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];

// A root route step passed every construction check, but vacating the
// traveller's square uncovered a physical attack on a White king.
export async function freePinnedTraveller(game,witnesses,{acceptOn,isCurrent}){
  const pins=[];
  for(const pin of witnesses){
    if(!isCurrent())return null;
    const {move,attack}=pin,origin=originalMarchSquare(game,move.from,"queensW");
    if(!origin||same(origin,game.store.manifest.markers?.whiteQueenStart)||
        await game.store.pieceAt(...origin)!=="queensW")continue;
    pins.push(pin);
    // Original construction actors and register queens have their own
    // capture prescriptions. An added rook or bishop can be removed by
    // this particular pinned queen when she survives the capture.
    if(attack.piece!=="rooksB"&&attack.piece!=="bishopsB")continue;
    const source=originalMarchSquare(game,attack.from,attack.piece);
    if(source&&await game.store.pieceAt(...source)===attack.piece)continue;
    const capture={from:move.from,to:attack.from,piece:"queensW",captured:attack.piece};
    if(await acceptOn(game,capture,{travelling:true})&&!(await whitePieceAttackersAfter(game,capture)).length&&isCurrent())
      return {ok:true,...capture,role:"victory-march",marchTravel:true,marchStage:"release-pin",
        reason:"Capture the piece pinning the travelling queen to a White king."};
  }
  for(const {move,attack,context} of pins){
    const from=attack.to;
    for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
      if(!isCurrent())return null;
      if(!dx&&!dy)continue;
      const to=[from[0]+dx,from[1]+dy];
      if(!to.every(Number.isSafeInteger)||await game.pieceAt(...to))continue;
      const step={from,to,piece:"kingsW",captured:null};
      if(!await acceptOn(game,step))continue;
      const next=forkMarchGame(game);
      if(!(await next.move(from,to)).ok||!await acceptOn(next,move,context))continue;
      if((await whitePieceAttackersAfter(next,move)).length||!isCurrent())continue;
      return {ok:true,...step,role:"victory-march",marchStage:"release-pin",
        reason:"Move the White king off the pin so the travelling queen can continue her route."};
    }
  }
  return null;
}
