import {finiteBlackReplies} from "../../../chess/finite-review-board.js";
import {piecesInBounds} from "../../../chess/position-store.js";
import {victoryMarchState} from "../../../march/victory-march-state.js";
import {componentName} from "../../../ui/component-names.js";

export async function localActors(store,[ox,oy],rookOrigin=null){
  const parts=await store.componentsFor({minX:ox,maxX:ox,minY:oy,maxY:oy});
  const placed=parts.find(([,id,x,y])=>x===ox&&y===oy&&
    (rookOrigin?store.templates[id].source==="transitions/crossing.txt":store.templates[id].source.startsWith("transitions/fifty_move_rule_gate")));
  if(!placed)throw Error("The replay's local component is missing.");
  const t=store.templates[placed[1]],bounds={minX:ox,maxX:ox+t.width-1,minY:oy,maxY:oy+t.height-1};
  const originals=new Map(t.pieces.filter(([x,y,p])=>rookOrigin?
    p==="rooksB"&&x+ox===rookOrigin[0]&&y+oy===rookOrigin[1]:p.endsWith("B")).map(([x,y,p])=>[[ox+x,oy+y].join(),p]));
  if(!originals.size)throw Error("The original defenders are missing from this component.");
  return {bounds,originals,store};
}

// Include the first square beyond every ray. An enabled exterior move must
// be reported even if Black has no piece beyond the original wall.
export async function localBlackReplies(f,game){
  const actors=new Map(f.originals);
  for(const m of game.history){
    const from=m.from.join(),to=m.to.join(),actor=actors.get(from);
    actors.delete(to);
    if(actor){
      if(actor!==m.piece)throw Error("Original local Black actor changed at "+from);
      actors.delete(from);actors.set(to,actor);
    }
  }
  const b=f.bounds,padded={minX:b.minX-2,maxX:b.maxX+2,minY:b.minY-2,maxY:b.maxY+2};
  const {pieces,truncated}=await piecesInBounds(f.store,padded,game.removed,game.dynamic,4096);
  if(truncated)throw Error("Local area exceeds the board snapshot limit.");
  const board=new Map(pieces.map(([x,y,p])=>[[x,y].join(),p]));
  for(const [k,p] of actors)if(board.get(k)!==p)throw Error("Original actor missing from the surrounding board at "+k);
  const choices=finiteBlackReplies(board,b,actors.keys());
  for(const m of choices){
    const [x,y]=m.to;
    if(x<b.minX||x>b.maxX||y<b.minY||y>b.maxY)throw Error("Local Black actor can leave its component from "+m.from+" to "+m.to);
  }
  return choices;
}

export async function clockReplayActivations(game){
  const march=await victoryMarchState(game);
  return march.activations.map(({part,ply,origin})=>{
    const source=game.store.templates[part[1]].source;
    return {ply:ply+1,component:componentName(source),source,componentOrigin:part.slice(2,4),queenOrigin:origin};
  });
}

export async function clockKingWait(f,game){
  const home=f.store.manifest.kings.black[0],away=[home[0],home[1]-1];
  const [from,to]=await game.pieceAt(...home)==="kingsB"?[home,away]:[away,home];
  return {from,to,piece:"kingsB",role:"HALT king shuttle"};
}

export async function clockBlackReply(f,game,style){
  const last=game.history.at(-1);
  if(style==="recapture"&&last.piece==="queensW"&&last.captured==="bishopsB"){
    const recapture=(await localBlackReplies(f,game)).find(m=>m.piece==="pawnsB"&&m.to.join()===last.to.join());
    if(recapture)return {...recapture,role:"Clock pawn recapture"};
  }
  return clockKingWait(f,game);
}

// Reproducible sustained resistance, biased toward taking a queen and
// changing a gate while still admitting every original local actor.
export function seededClockDefense(f,seed){
  let state=seed;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const {minX,minY}=f.bounds;
  const switches=new Set([[12,26],[8,22],[10,14],[14,10],[30,18],[24,12]].map(([x,y])=>[minX+x,minY+y].join()));
  return async game=>{
    const all=await localBlackReplies(f,game),captures=all.filter(m=>m.captured==="queensW");
    const gates=all.filter(m=>switches.has(m.from.join())&&switches.has(m.to.join()));
    const choices=captures.length&&random()<0.75?captures:gates.length&&random()<0.7?gates:all;
    const black=choices[Math.floor(random()*choices.length)];
    return !black||random()<0.2?clockKingWait(f,game):black;
  };
}
