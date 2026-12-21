import {rayBoxRange} from "../chess/position-store.js";
import {completePublishedRayGroups} from "../chess/published-ray-chunks.js";
import {editKeysOnLine} from "../chess/sparse-lines.js";

const directions = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const isSlider = piece => piece === "bishopsB" || piece === "rooksB" || piece === "queensB";

function localSliderBoxes(template) {
  const boxes = [null,null];
  function include(x,y,piece) {
    for (const i of piece === "queensB" ? [0,1] : [Number(piece === "bishopsB")]) {
      const box = boxes[i];
      if (!box) boxes[i] = [x,y,x,y];
      else {
        box[0] = Math.min(box[0],x); box[1] = Math.min(box[1],y);
        box[2] = Math.max(box[2],x); box[3] = Math.max(box[3],y);
      }
    }
  }
  for (const [x,y,piece] of template.pieces) if (isSlider(piece)) include(x,y,piece);
  // An editor can also have materialized and edited the point lookup. Include
  // those pieces without forcing every template's lazy map into memory.
  const material = Object.getOwnPropertyDescriptor(template,"pieceMap")?.value;
  if (material) for (const [square,piece] of material) if (isSlider(piece)) {
    const [x,y] = square.split(",").map(Number);
    include(x,y,piece);
  }
  return boxes;
}

export async function marchSliderBoxes(board,isCurrent) {
  const {store} = board;
  if (typeof store.firstOccupiedOnRay !== "function") return null;
  const groups = await completePublishedRayGroups(store);
  if (!groups || !isCurrent()) return null;
  const local = store.templates.map(localSliderBoxes);
  // Generated pieces need not have finite placement origins. Keep the
  // ordinary full rays if a generated line can supply a Black slider.
  for (const id of new Set((store.manifest.lines ?? []).map(line => line[0])))
    if (!local[id] || local[id].some(Boolean)) return null;
  const boxes = [[],[]];
  for (const group of groups.values()) for (const [id,x,y,u,v] of group) {
    if (!local[id]) return null;
    for (const [i,material] of local[id].entries()) if (material) {
      const box = [x+material[0],y+material[1],u+material[2],v+material[3]];
      if (!box.every(Number.isSafeInteger)) return null;
      boxes[i].push(box);
    }
  }
  return boxes;
}

// Bound only the search for the specific hostile slider. The ordinary board
// query still resolves the first physical blocker, including all intervening
// material, pipe masks, joins and sparse edits. A short empty ray is never
// installed in the game's unrestricted ray cache.
export async function marchSliderCandidates(board,at,boxes,isCurrent) {
  const ends = [];
  for (const [i,direction] of directions.entries()) {
    let farthest = 0;
    for (const box of boxes[Number(i >= 4)]) {
      if (![box[0]-at[0],box[1]-at[1],box[2]-at[0],box[3]-at[1]].every(Number.isSafeInteger)) return null;
      const range = rayBoxRange(at,direction,1,Infinity,...box);
      if (range) farthest = Math.max(farthest,range[1]);
    }
    // A moved slider can lie outside every placement. Recheck only edits
    // on this line when a large replay has a sparse index. Use the actual
    // piece and direction even when a sibling fork supplied the key.
    const edits=editKeysOnLine(board.dynamic,at,direction)??board.dynamic.keys();
    for(const square of edits){
      const piece=board.dynamic.get(square);
      if(piece!=="queensB"&&piece!==(i>=4?"bishopsB":"rooksB"))continue;
      const [x,y]=board.store.coordinatesOf(square),dx=x-at[0],dy=y-at[1];
      if(!Number.isSafeInteger(dx)||!Number.isSafeInteger(dy))return null;
      const distance=direction[0]?dx*direction[0]:dy*direction[1];
      if(distance>farthest&&dx===distance*direction[0]&&dy===distance*direction[1])farthest=distance;
    }
    if (!farthest) { ends.push(null); continue; }
    const exclusive = farthest+1, end = at.map((v,j) => v+direction[j]*exclusive);
    if (!Number.isSafeInteger(exclusive) || !end.every(Number.isSafeInteger)) return null;
    ends.push(end);
  }
  const hits = await Promise.all(ends.map(async (end,i) => {
    if (!end || !isCurrent()) return null;
    const blocker = await board.store.firstOccupiedOnRay(at,end,board.removed,board.dynamic);
    if (!blocker?.piece.endsWith("B") || !isCurrent()) return null;
    const from = [blocker.x,blocker.y], piece = await board.pieceAt(...from);
    return piece === "queensB" || piece === (i >= 4 ? "bishopsB" : "rooksB") ? [from,piece] : null;
  }));
  return isCurrent() ? hits.filter(Boolean) : null;
}
