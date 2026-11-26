import {expandFourAlternatives} from "./march-four-alternatives.js";
export {packFourAlternatives as packCrossingRookGames} from "./march-four-alternatives.js";

export function crossingRookGames(four,wire){
  return expandFourAlternatives(four,wire).map(({alternative:g,record})=>{
    const captured=record.moves.slice(g.start-record.prefix).some(m=>m.piece==="rooksB"&&m.captured==="queensW");
    const crossingOrigin=[g.rookOrigin[0]-22,g.rookOrigin[1]-23];
    return {crossingOrigin,record:{...record,id:g.id??g.base+"-crossing-rook",crossingOrigin,rookOrigin:g.rookOrigin,start:g.start,
      title:g.title??"Crossing rook "+(captured?"captures the visiting queen":"guards the central passage"),
      detail:"An original Black rook makes physical moves inside the transition crossing. White continues to a Black king.",
      challengePly:g.challengePly??g.start+1}};
  });
}
