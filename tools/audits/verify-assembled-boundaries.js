import {readFile,writeFile} from "node:fs/promises";
import {decodeAuditReport} from "../../src/review/deviations/audit-report-view.js";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {SparseGame} from "../../src/chess/game.js";
import {finiteMoves,inBounds} from "../../src/chess/finite-review-board.js";
import {horizontalDeviationContexts} from "../../src/analysis/search/black-deviation-audit.js";
import {whiteGuardianException} from "../../src/strategy/white/white-guardian-exceptions.js";
import {assembledPosition,immediateWhiteCaptures} from "./verify-assembled-deviations.js";

const key=p=>p.join(","),point=k=>k.split(",").map(Number);
const localPieces=new Set(["bishopsB","rooksB","kingsB"]);
const copyGame=base=>{const game=new SparseGame(base.store);game.restore(base.snapshot());game.history=[...base.history];return game;};
const world=(p,origin)=>p.map((n,i)=>n+origin[i]);

export function finiteBoundaryGame(pieces,bounds) {
  const board=new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  const nearest=(from,to,removed,dynamic,segment)=>{const dx=Math.sign(to[0]-from[0]),dy=Math.sign(to[1]-from[1]),limit=segment?Math.max(Math.abs(to[0]-from[0]),Math.abs(to[1]-from[1])):Infinity;
    let found=null;const current=new Map([...board].filter(([square])=>!removed.has(square)));for(const[square,piece]of dynamic)current.set(square,piece);
    for(const[square,piece]of current){const at=point(square),x=at[0]-from[0],y=at[1]-from[1],distance=Math.max(Math.abs(x),Math.abs(y));
      if(distance>0&&distance<limit&&x===dx*distance&&y===dy*distance&&(!found||distance<found.distance))found={piece,distance,x:at[0],y:at[1]};}
    return found;};
  const store={manifest:{bounds,kings:{white:[],black:[]}},staticPieceAt:async(x,y)=>board.get(`${x},${y}`)??null,
    firstOccupiedOnSegment:async(from,to,removed,dynamic)=>nearest(from,to,removed,dynamic,true),
    firstOccupiedOnRay:async(from,to,removed,dynamic)=>nearest(from,to,removed,dynamic,false)};
  const game=new SparseGame(store);game.turn="B";return game;
}

export function initialBoundaryMoves(template) {
  const board=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  const bounds={minX:0,minY:0,maxX:template.width-1,maxY:template.height-1},search={minX:-2,minY:-2,maxX:template.width+1,maxY:template.height+1};
  const result=[];
  for(const[x,y,piece]of template.pieces)if(localPieces.has(piece))for(const destination of finiteMoves([x,y],piece,board,search)) {
    const to=point(destination);if(!inBounds(to,bounds))result.push({side:"B",from:[x,y],to,piece,captured:board.get(destination)??null});
  }
  return result;
}

function restrictionAt(placements,from,piece) {
  for(const part of placements){const local=from.map((n,i)=>n-part.origin[i]);
    if(local[0]<0||local[1]<0||local[0]>=part.template.width||local[1]>=part.template.height)continue;
    const restriction=whiteGuardianException(part.template.source,local,piece);if(restriction)return restriction;
  }
  return null;
}
const permittedCaptures=async(game,target,placements)=>(await immediateWhiteCaptures(game,target))
  .filter(move=>!restrictionAt(placements,move.from,move.piece));

// A finite continuation diagnostic for the already-crossed actor. It checks
// actual sparse geometry and all legal one-actor destinations inside the
// complete position bounds, plus the first exterior representative on each
// unbounded ray. Other Black actors are deliberately not frozen into a proof:
// any contained result is explicitly restricted to this one-actor follow-up.
export async function traceAssembledBoundary(base,from,placements=[],{maxNodes=64,maxDepth=4,maxEdges=4096}={}) {
  const firstPiece=await base.pieceAt(...from),bounds=base.store.manifest.bounds;
  const immediate=await permittedCaptures(base,from,placements);
  if(immediate.length)return {status:"recapturable-in-assembly",capturers:immediate,followup:[],coverage:{states:0,edges:0,complete:true}};
  const queue=[{game:copyGame(base),at:from,depth:0,line:[]}],seen=new Set();let states=0,edges=0,truncated=false;
  while(queue.length&&states<maxNodes&&edges<maxEdges) {
    const node=queue.shift(),signature=JSON.stringify([node.at,[...node.game.removed].sort(),[...node.game.dynamic].sort(([a],[b])=>a.localeCompare(b))]);
    if(seen.has(signature))continue;seen.add(signature);states++;
    if(node.depth>=maxDepth){truncated=true;continue;}
    const moves=[];
    if(firstPiece==="kingsB") {
      for(const move of await node.game.legalMovesInBounds(node.at,{minX:node.at[0]-1,minY:node.at[1]-1,maxX:node.at[0]+1,maxY:node.at[1]+1},{analysis:true}))moves.push([move.x,move.y]);
    } else for(const ray of await node.game.slidingRayLimits(node.at,firstPiece)) {
      let exit=Infinity;
      if(ray.dx>0)exit=Math.min(exit,bounds.maxX-node.at[0]+1);if(ray.dx<0)exit=Math.min(exit,node.at[0]-bounds.minX+1);
      if(ray.dy>0)exit=Math.min(exit,bounds.maxY-node.at[1]+1);if(ray.dy<0)exit=Math.min(exit,node.at[1]-bounds.minY+1);
      exit=Math.max(1,exit);
      const last=Math.min(exit,ray.distance);
      // Exterior witnesses are tried first; all remaining finite destinations
      // are retained until the explicit diagnostic edge budget is reached.
      for(let n=last;n>=1;n--)moves.push([node.at[0]+n*ray.dx,node.at[1]+n*ray.dy]);
    }
    for(const to of moves){if(edges>=maxEdges){truncated=true;break;}edges++;
      const game=copyGame(node.game);game.turn="B";
      const captured=await game.pieceAt(...to),move={side:"B",from:node.at,to,piece:firstPiece,captured:captured??null};
      const result=await game.move(node.at,to);if(!result.ok)throw new Error(`Boundary continuation generated an illegal move: ${result.message}`);
      const line=[...node.line,...(node.game.turn==="W"?[{side:"W",kind:"wait",reason:"Conditional local continuation: no immediate permitted capture was available."}]:[]),move];
      if(game.outcome?.result==="win"&&game.outcome.winner==="B")return {status:"confirmed-king-capture-in-assembly",followup:line,coverage:{states,edges,complete:false}};
      const capturers=await permittedCaptures(game,to,placements);
      if(capturers.length)continue;
      if(!inBounds(to,bounds))return {status:"confirmed-escape-in-assembly",survivor:to,followup:line,coverage:{states,edges,complete:false}};
      queue.push({game,at:to,depth:node.depth+1,line});
    }
  }
  if(queue.length)truncated=true;
  return {status:truncated?"unresolved-continuation":"contained-single-actor",followup:[],coverage:{states,edges,complete:!truncated},
    limitation:truncated?"The explicit one-actor continuation budget was reached. Other Black pieces may also alter the position.":
      "Every searched continuation of this actor is captured or repeats a state. This does not exclude another Black actor unlocking it."};
}

export async function replayBoundary(fixture,entry) {
  const game=copyGame(fixture.game),origin=fixture.origin;
  for(const[square,piece]of entry.setup??[]){const at=key(world(point(square),origin));game.removed.add(at);game.dynamic.delete(at);if(piece!==null)game.dynamic.set(at,piece);}
  game.turn="B";game.outcome=null;game.rayCache.clear();let lastBlack=null;
  for(const[index,local]of entry.witness.entries()){
    if(local.kind==="wait"){game.turn="B";continue;}
    if(local.pass||local.kind==="pass"){
      if(local.side!=="B"||local.kind!=="pass"||local.pass!==true||game.turn!=="B"
        ||["from","to","piece","captured","deploy","relocate"].some(field=>Object.hasOwn(local,field)))
        return {status:"illegal-in-assembly",step:index,reason:"Malformed or out-of-turn abstract Black pass in the recorded witness."};
      // This witness assumes a turn in another component or interior. Keep
      // local occupancy and the last actual Black actor unchanged, then replay
      // White's response. It is not a legal SparseGame chess move.
      game.turn="W";continue;
    }
    const move={...local,from:world(local.from,origin),to:world(local.to,origin)};
    if(local.side==="W") {const restriction=restrictionAt(fixture.placements,move.from,move.piece);
      if(restriction)return {status:"superseded-guardian-response",step:index,reason:restriction.reason,restriction};}
    if(local.deploy){if(await game.pieceAt(...move.from))return {status:"illegal-in-assembly",step:index,reason:"Exterior deployment source is occupied in the assembled position."};game.dynamic.set(key(move.from),move.piece);}
    const source=await game.pieceAt(...move.from),target=await game.pieceAt(...move.to);
    if(source!==move.piece||(target??null)!==(move.captured??null))return {status:"illegal-in-assembly",step:index,
      reason:"The recorded source/capture occupancy differs from the actual neighboring board.",move,actualSource:source,actualTarget:target};
    const result=await game.move(move.from,move.to);
    if(!result.ok)return {status:"illegal-in-assembly",step:index,reason:result.message,move};
    if(local.side==="B")lastBlack=move;
  }
  if(!lastBlack||await game.pieceAt(...lastBlack.to)!==lastBlack.piece)return {status:"captured-in-witness"};
  return traceAssembledBoundary(game,lastBlack.to,fixture.placements);
}

export async function verifyAssembledBoundaries({auditReport=null,positionIds=["small-inc","small-dec","small-black-io","small-white-io","four-state-machine-fifty"]}={}) {
  const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url)));
  const report=decodeAuditReport(auditReport??JSON.parse(await readFile(new URL("../../src/data/black-deviation-audit.json",import.meta.url))));
  const sourceEntries=new Map();
  for(const template of templates){const entries=initialBoundaryMoves(template).map((move,index)=>({id:`initial-boundary-${index}`,kind:"initial-boundary-probe",setup:[],witness:[move]}));
    const saved=report.templates.find(t=>t.source===template.source);
    entries.push(...(saved?.cases??[]).filter(c=>["local-black-piece-escape","local-piece-boundary-continuation"].includes(c.kind)));
    if(entries.length)sourceEntries.set(template.source,entries);
  }
  const fixtures=new Map([...sourceEntries.keys()].map(source=>[source,[]])),positions=[];
  for(const id of positionIds){const game=await assembledPosition(id),placements=game.store.manifest.overview.components.map(([template,x,y])=>({template:game.store.templates[template],origin:[x,y]}));
    positions.push({id,initialWhiteMove:game.history.map(({piece,from,to,captured})=>({piece,from,to,captured}))});
    for(const part of placements)if(fixtures.has(part.template.source))fixtures.get(part.template.source).push({id,game,placements,origin:part.origin});
  }
  const cases=[],missing=[];
  for(const[source,entries]of sourceEntries){const template=templates.find(t=>t.source===source),places=fixtures.get(source);
    if(!places.length){const context=horizontalDeviationContexts(template,templates)[0];
      if(context){const game=finiteBoundaryGame(context.pieces,context.bounds);
        places.push({id:`joined-corridor:${source}`,game,origin:[0,0],placements:context.parts.map(part=>({template:templates.find(t=>t.source===part.source),origin:part.offset})),context});
      }else{missing.push(source);continue;}}
    for(const fixture of places)for(const entry of entries){const result=await replayBoundary(fixture,entry);cases.push({source,caseId:entry.id,kind:entry.kind,
      position:fixture.id,origin:fixture.origin,scope:fixture.context?"Concrete builder-connected horizontal chain; no complete surrounding machine.":"Actual bundled machine, with explicit recorded local setup changes when present.",
      setup:entry.setup,witness:entry.witness,...result});}
  }
  const statuses={};for(const item of cases)statuses[item.status]=(statuses[item.status]??0)+1;
  return {format:"minsky-assembled-boundary-verification/v1",scope:"Every initially legal isolated bishop/rook/king boundary move within the two-square audit rim, plus every retained boundary-continuation witness, is replayed against all matching placements in the selected small machines. Missing LEFT-WHITE placements use their concrete connected corridor. Explicit fixture setups remain conditional. Abstract Black passes and White waits are local turn assumptions, not chess moves. A surviving actor is followed with actual neighboring blockers and permitted White captures; unresolved or single-actor containment is never a global certificate.",
    summary:{positions:positions.length,sources:sourceEntries.size,cases:cases.length,statuses,missingSources:missing},positions,cases};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const report=await verifyAssembledBoundaries(),output=new URL("../../src/data/assembled-boundary-verification.json",import.meta.url),text=JSON.stringify(report,null,2)+"\n";
  if(process.argv.includes("--check")){if(await readFile(output,"utf8")!==text)throw new Error("Assembled boundary verification is stale.");}
  else await writeFile(output,text);
  console.log(JSON.stringify(report.summary));
}
