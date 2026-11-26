import {machineSnapshot} from "../../../playback/abstract-machine.js";

const same=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];

export async function waitingMove(game,prescribed=[],style="king") {
  const king=game.store.manifest.kings.black[0];
  const inc=game.store.manifest.overview.components.find(([i])=>game.store.templates[i].source==="state_caps/inc_state_top.txt");
  const pairs=[[king,[king[0],king[1]-1]]];
  if(inc)pairs.push([[inc[1]+16,inc[2]+40],[inc[1]+12,inc[2]+36]]);
  if(style==="bishop")pairs.reverse();
  for(const pair of pairs)for(const [from,to] of [pair,[pair[1],pair[0]]]){
    const piece=await game.pieceAt(...from);
    if(!["kingsB","bishopsB"].includes(piece)||await game.pieceAt(...to)||
        prescribed.some(m=>same(m.from,from)&&same(m.to,to)))continue;
    if(await game.validatePattern(piece,from,to,null))return {from,to,role:piece==="kingsB"?"HALT king":"Gate bishop"};
  }
  return null;
}

// After the missed critical-pawn defence, an original register can approach
// the exterior roof. Wait for the local native release before starting its
// physical capture. The extra Black error has its own labelled policy.
export async function registerRaid(game,activationPly,after) {
  if(after.some(m=>m.role==="Register roof capture"))return null;
  const roof=game.store.manifest.overview.walls.find(w=>w[0]==="h");
  if(!roof)return null;
  const rank=roof[2]+game.store.templates[roof[1]].height+7;
  const x=roof[3]+4,stage=[x,rank],target=[x,roof[2]+7];
  const registers=machineSnapshot(game.store.manifest,game.history).positions.slice(1);
  for(const from of registers){
    if(!from||await game.pieceAt(...from)!=="queensB")continue;
    if(same(from,stage)){
      if(!activationPly)return null;
      const piece=await game.pieceAt(...target);
      if(piece?.endsWith("W")&&await game.validatePattern("queensB",from,target,piece))
        return {from,to:target,role:"Register roof capture"};
      continue;
    }
    const to=from[1]===rank?stage:[from[0],rank];
    if(!await game.pieceAt(...to)&&await game.validatePattern("queensB",from,to,null))
      return {from,to,role:"Register roof approach"};
  }
  // At some register values a construction pawn blocks every original
  // register file. Stage on an open exterior file, then climb to the roof.
  for(const from of registers){
    if(!from||await game.pieceAt(...from)!=="queensB")continue;
    for(const offset of [733,779,827]){
      const staging=[roof[3]-offset,from[1]],upper=[staging[0],rank];
      if(!same(staging,from)&&!await game.pieceAt(...staging)&&
        await game.validatePattern("queensB",from,staging,null)&&
        await game.validatePattern("queensB",staging,upper,null))
        return {from,to:staging,role:"Register roof approach"};
    }
  }
  return null;
}
