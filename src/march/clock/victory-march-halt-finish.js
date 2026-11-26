import {checkedTransitionPath} from "../routes/victory-march-transition-path.js";

// A queen already in HALT can belong to an earlier release than the most
// recently activated clock band. Keep this physical traveller on the king
// approach even after the two clock helpers were sacrificed or left behind.
export async function finishHaltChamber(game,march,[x,y],front,offer,{isCurrent,invariants,checkpoint,acceptOn}){
  const pawn=[x+24,y+16],approach=[x+25,y+15];
  const goals=[];
  if(await game.pieceAt(...pawn)==="pawnsB")goals.push({to:pawn,reason:"Take the lowest HALT pawn to open the king’s file."});
  if(!await game.pieceAt(...approach))goals.push({to:approach,reason:"Enter the Black king’s file with the queen that left the clock gate."});
  for(const goal of goals){
    const direct=await offer(front,goal.to,"queensW","halt",goal.reason);
    if(direct)return direct;
  }
  // A HALT pawn or king can move while the clock gate is being opened. Look
  // for a safe line inside the cap to its present king if the authored
  // approach is occupied or no longer reachable in one turn.
  const [id]=game.store.manifest.overview.components.find(([i,u,v])=>u===x&&v===y&&game.store.templates[i].source==="state_caps/halt_state_top.txt");
  const t=game.store.templates[id];
  let king=t.pieces.find(p=>p[2]==="kingsB")?.slice(0,2).map((n,i)=>n+[x,y][i]);
  for(const m of game.history)if(king&&m.piece==="kingsB"&&m.from[0]===king[0]&&m.from[1]===king[1])king=m.to;
  if(king&&await game.pieceAt(...king)==="kingsB")goals.unshift({to:king,reason:"Approach the Black king in the HALT chamber."});
  const owns=at=>at[0]===front[0]&&at[1]===front[1];
  const inside=(_,at)=>at[0]>=x&&at[0]<x+t.width&&at[1]>=y&&at[1]<y+t.height;
  return checkedTransitionPath(game,march,{actors:[front],owns},goals.map(g=>({...g,stage:"halt"})),
    (from,g,via)=>offer(from,via??g.to,"queensW","halt",g.reason),isCurrent,inside,invariants,checkpoint,acceptOn);
}
