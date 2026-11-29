import {deviationRegions} from "../../analysis/components/black-deviation-regions.js";
import {unmovedWallQueen} from "../victory-march-state.js";

const geometry=new WeakMap();
const k=(x,y)=>[x,y].join();

export function wallHoleBreach(template,part,capture){
  if(capture?.captured!=="queensB" || !/^misc\/wall_hole_[lr]\.txt$/.test(template.source))return null;
  const [x,y]=capture.to;
  const cell=(a,b)=>template.pieceMap.get(k(a-part[2],b-part[3]));
  if(cell(x,y)!=="rooksW" || cell(x,y-1)!=="pawnsW" || cell(x,y+1)!=="queensW")return null;
  // The diagonal row of rooks meets a pawn file on the open side.
  const d=[-1,1].find(dx=>cell(x+dx,y)==="pawnsW" && cell(x-dx,y+1)==="rooksW");
  return d?{d,front:[x,y],vacancy:[x,y+1],back:[x-d,y+1],mouth:[x+d,y-1],outside:[x+2*d,y-2]}:null;
}

export function exitsWallHole(move,{front,back,mouth,d}){
  if(move.piece!=="queensW" || ![front,back].some(p=>p[0]===move.from?.[0]&&p[1]===move.from[1]))return false;
  const distance=(move.to[0]-mouth[0])*d;
  return distance>=0 && move.to[1]===mouth[1]-distance;
}

// A corner pawn can shelter a vertical column of White pawns instead of
// a rook. Removing the corner pawn lets the column advance until its vacancy
// is alongside a native queen. That queen leaves sideways into exterior air.
export function marchSideFaces(template) {
  if(geometry.has(template))return geometry.get(template);
  const faces=new Map(),board=template.pieceMap;
  if(/_state_(?:bottom|middle)\.txt$/.test(template.source)){
    const region=deviationRegions(template);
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
    if(await game.pieceAt(...from)!=="queensW" || !unmovedWallQueen(game,part,from))continue;
    const result=await offer(game,from,to,options,"activate-wall","Activate the wall by bringing a native queen through its exterior side.",true);
    if(result)return result;
  }
  return null;
}
