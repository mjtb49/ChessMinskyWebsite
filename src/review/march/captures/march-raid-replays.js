import {expandMarchGames,packMarchGames} from "../march-game-library.js";

export function packMarchRaids(report){
  const {records,...moveTable}=packMarchGames({positions:{},games:report.branches},{shareReasonPatterns:true});
  return {...report,branches:records.games,moveTable};
}

export function unpackMarchRaids(wire){
  if(!wire.moveTable)return wire;
  const {moveTable,...report}=wire;
  const {games}=expandMarchGames({...moveTable,records:{positions:{},games:report.branches}});
  return {...report,branches:games};
}

// Only the moves after Black chooses a physical raid differ from its base
// game. Restore the shared prefix before using the ordinary replay reader.
export function expandMarchRaidBranches(standard,wire) {
  const raids=unpackMarchRaids(wire);
  if(raids.runtime.strategySha256!==standard.runtime.sha256)throw Error("The raid collection belongs to a different set of standard games.");
  const games=raids.branches.map(branch=>{
    const base=standard.games.find(g=>g.id===branch.base);
    const length=branch.startPly-base?.prefix;
    if(!base || !Number.isSafeInteger(length) || length<0 || length>base.moves.length)
      throw Error("The raid continuation has no matching physical prefix.");
    return {...base,...branch,moves:[...base.moves.slice(0,length),...branch.moves]};
  });
  return {version:2,positions:standard.positions,runtime:raids.runtime,maxPlies:raids.maxPlies,games};
}

export async function fetchMarchRaidReplays(standard) {
  const response=await fetch(new URL("../../../data/march-raid-branches.json",import.meta.url));
  if(!response.ok)throw Error("The physical register raid collection could not be loaded.");
  return expandMarchRaidBranches(standard,await response.json());
}
