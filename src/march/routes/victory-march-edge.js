import {originalDeviationRegions} from "../../analysis/components/black-deviation-regions.js";
import {unmovedWallQueen} from "../victory-march-state.js";

const geometry=new WeakMap();
const k=(x,y)=>[x,y].join();

// The placement of a vertical wall, together with the direction of exit,
// distinguishes the outside perimeter from a face looking into the machine.
export function outwardWallFace(store,part,direction){
  const walls=store.manifest.overview?.walls?.filter(w=>w[0]==="v")??[];
  if(!walls.length)return false;
  const origins=walls.map(w=>w[2]);
  return part[2]===(direction<0?Math.min(...origins):Math.max(...origins));
}

export function wallHoleBreach(template,part,capture){
  if(capture?.captured!=="queensB" || !/^misc\/wall_hole_[lr]\.txt$/.test(template.source))return null;
  const [tx,ty]=capture.to;
  const cell=(a,b)=>template.pieceMap.get(k(a-part[2],b-part[3]));
  // The diagonal row of rooks meets a pawn file on the open side. Two
  // successive register attacks can remove the corner rook's pawn and
  // the flank pawn beside it. A rook taking the first register can
  // itself be taken on the pawn square below its original seat. Match
  // any of the three landings to the same original corner.
  for(const d of [-1,1])for(const [x,y] of [[tx,ty],[tx-d,ty],[tx,ty+1]]){
    if(cell(x,y)!=="rooksW" || cell(x,y-1)!=="pawnsW" || cell(x,y+1)!=="queensW" ||
        cell(x+d,y)!=="pawnsW" || cell(x-d,y+1)!=="rooksW")continue;
    return {d,front:[x,y],flank:[x+d,y],foot:[x,y-1],vacancy:[x,y+1],back:[x-d,y+1],mouth:[x+d,y-1],outside:[x+2*d,y-2]};
  }
  return null;
}

export function exitsWallHole(move,{front,back,foot,mouth,d}){
  if(move.piece!=="queensW"||!move.from)return false;
  const distance=(move.to[0]-mouth[0])*d;
  if(distance<0)return false;
  const from=p=>p[0]===move.from[0]&&p[1]===move.from[1];
  // From below the rook the queen can take a register along the lower
  // diagonal or straight through the mouth before returning to the seat.
  if(from(foot))return move.to[1]===foot[1]||move.to[1]===foot[1]-distance-1;
  return (from(front)||from(back))&&move.to[1]===mouth[1]-distance;
}

// Both the one-rank strip and the wall interrupted by a register diagonal
// have the same two straight pawn files at their ends. A queen from the
// top row can cross that face on a pawn square owned by the adjoining strip.
export function perimeterPawnFace(template,part,move){
  if(move?.captured!=="queensB")return null;
  const origin=move.from,landing=move.to,d=Math.sign(landing[0]-origin[0]);
  if(!d)return null;
  const files=template.pieces.filter(([,y,p])=>y===0&&p==="pawnsW").map(([x])=>x+part[2]);
  if(!files.length)return null;
  const x=d<0?Math.min(...files):Math.max(...files);
  if((landing[0]-x)*d<0)return null;
  const dy=Math.sign(landing[1]-origin[1]),y=origin[1]+dy*Math.abs(x-origin[0]);
  return {x,y,d,inner:[x-d,y-dy]};
}

// A corner pawn can shelter a vertical column of White pawns instead of
// a rook. Removing the corner pawn lets the column advance until its vacancy
// is alongside a native queen. That queen leaves sideways into exterior air.
export function marchSideFaces(template) {
  if(geometry.has(template))return geometry.get(template);
  const faces=new Map(),board=template.pieceMap;
  if(/_state_(?:bottom|middle)\.txt$/.test(template.source)){
    const region=originalDeviationRegions(template);
    for(const [x,y,p] of template.pieces){
      if(p!=="pawnsB" || board.has(k(x,y+1)) || board.get(k(x,y-1))!=="pawnsW" ||
          board.get(k(x,y-2))!=="pawnsW")continue;
      for(const d of [-1,1])for(let row=y-2;board.get(k(x,row))==="pawnsW";row--){
        if(board.get(k(x-d,row))!=="queensW")continue;
        const outside=[k(x+d,row),k(x+2*d,row)];
        if(outside.some(v=>board.has(v)||region.interior.has(v)||region.corridors.has(v)))continue;
        faces.set(k(x,y),{x,y,row,d});break;
      }
    }
  }
  geometry.set(template,faces);return faces;
}

export async function activateMarchSide(game,part,face,travellers,options,offer){
  const x=part[2]+face.x,top=part[3]+face.y,row=part[3]+face.row,d=face.d;
  const target=[x,top],occupant=await game.pieceAt(...target);
  if(occupant==="pawnsB") {
    for(const from of travellers){
      const result=await offer(game,from,target,options,"breach-wall","Take the corner pawn to release the side column.",true);
      if(result)return result;
    }
    return null;
  }
  if(occupant==="queensW" && travellers.some(p=>p[0]===x && p[1]===top)){
    for(const [dx,dy] of [[d,1],[0,1],[-d,1],[d,0],[d*2,2],[0,2]]){
      const result=await offer(game,target,[x+dx,top+dy],options,"clear-pawn-file","Clear the advance of the side column.",true);
      if(result)return result;
    }
    return null;
  }
  for(let y=top-1;y>=row;y--){
    if(await game.pieceAt(x,y)!=="pawnsW" || await game.pieceAt(x,y+1))continue;
    return offer(game,[x,y],[x,y+1],options,"open-side-wall","Advance the corner column until the vacancy faces the exterior.",false);
  }
  if(await game.pieceAt(x,row))return null;
  for(const dy of [0,1,-1])for(const step of [2,1]){
    const from=[x-d,row+dy],to=[x+(step-1)*d,row-(step-1)*dy];
    if(await game.pieceAt(...from)!=="queensW" || !unmovedWallQueen(game,part,from,options.lookup))continue;
    const result=await offer(game,from,to,options,"activate-wall","Activate the wall by bringing a native queen through its exterior side.",true);
    if(result)return result;
  }
  return null;
}
