import {readFile,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {PositionStore,piecesInBounds} from "../../src/chess/position-store.js";
import {SparseGame} from "../../src/chess/game.js";
import {MachinePlayback} from "../../src/playback/machine-line.js";
import {finiteMoves} from "../../src/chess/finite-review-board.js";
import {whiteGeometryFingerprint} from "../../src/strategy/white/white-strategy.js";
import {classifyBlackPawnObligation} from "../../src/analysis/components/black-deviation-obligations.js";

export const ASSEMBLED_DEVIATION_FORMAT="minsky-assembled-pawn-deviations/v1";
const key=p=>p.slice(0,2).join(","),point=k=>k.split(",").map(Number);
const knightSteps=[[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];

export async function assembledPosition(id) {
  const root=new URL(`../../src/data/positions/${id}/`,import.meta.url);
  const manifest=JSON.parse(await readFile(new URL("manifest.json",root),"utf8"));
  const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url),"utf8"));
  const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks).map(async([key,item])=>
    [key,JSON.parse(await readFile(new URL(item.file,root),"utf8"))])));
  const game=new SparseGame(new PositionStore(manifest,templates,"",chunks));
  const playback=await MachinePlayback.attach(game);
  const result=await playback.next();
  if(!result.ok || game.turn!=="B")throw new Error(`Cannot reach the first Black turn in ${id}: ${result.message}`);
  return game;
}

// Exhaustive for immediate legal captures of this occupied target: sliders,
// pawns, and kings occur on the eight nearest-piece rays; knights have eight
// fixed origins. This checks the actual assembled sparse board, not policies.
export async function immediateWhiteCaptures(game,target) {
  const captured=await game.pieceAt(...target);if(!captured?.endsWith("B"))return [];
  const candidates=new Map();
  for(const ray of await game.slidingRayLimits(target,"queensB")) {
    if(!ray.capture || !Number.isFinite(ray.distance))continue;
    const from=[target[0]+ray.dx*ray.distance,target[1]+ray.dy*ray.distance];
    const piece=await game.pieceAt(...from);
    if(piece?.endsWith("W"))candidates.set(key(from),{from,to:[...target],piece,captured});
  }
  for(const [dx,dy] of knightSteps) {
    const from=[target[0]+dx,target[1]+dy];
    if(await game.pieceAt(...from)==="knightsW")candidates.set(key(from),{from,to:[...target],piece:"knightsW",captured});
  }
  const legal=[];
  for(const move of candidates.values())if(await game.validatePattern(move.piece,move.from,move.to,captured))legal.push(move);
  return legal.sort((a,b)=>a.from[1]-b.from[1]||a.from[0]-b.from[0]);
}

function localCapturer(board,target,bounds) {
  const targetKey=key(target);
  for(const [from,piece] of board)if(piece.endsWith("W")) {
    const at=point(from),dx=Math.abs(at[0]-target[0]),dy=Math.abs(at[1]-target[1]);
    if(dx!==0 && dy!==0 && dx!==dy && dx*dy!==2)continue;
    if(finiteMoves(at,piece,board,bounds).has(targetKey))return true;
  }
  return false;
}

function initialUnrecapturablePawns(template) {
  const board=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  const bounds={minX:-1,minY:-1,maxX:template.width,maxY:template.height},moves=[];
  for(const [x,y,piece] of template.pieces)if(piece==="pawnsB") {
    const from=[x,y],fromKey=key(from);
    for(const toKey of finiteMoves(from,piece,board,bounds)) {
      const to=point(toKey),captured=board.get(toKey)??null;
      board.delete(fromKey);board.set(toKey,piece);
      if(!localCapturer(board,to,bounds))moves.push({from,to,piece,captured});
      board.set(fromKey,piece);if(captured)board.set(toKey,captured);else board.delete(toKey);
    }
  }
  return moves;
}

export async function verifyAssembledDeviations(ids=["small-inc","small-dec","small-black-io","small-white-io","four-state-machine-fifty"]) {
  const sources=new Set(),positions=[],cases=[];
  for(const id of ids) {
    const base=await assembledPosition(id),initialWhiteMove=base.history.map(({from,to,piece,captured})=>({from,to,piece,captured}));
    const inspected=[];
    for(const part of base.store.manifest.overview?.components??[]) {
      const template=base.store.templates[part[0]];if(sources.has(template.source))continue;
      sources.add(template.source);
      const localMoves=initialUnrecapturablePawns(template);
      const localBounds={minX:part[1],minY:part[2],maxX:part[1]+template.width-1,maxY:part[2]+template.height-1};
      const {pieces}=await piecesInBounds(base.store,localBounds,base.removed,base.dynamic,Infinity);
      const localBoard=new Map(pieces
        .map(([x,y,piece])=>[`${x-part[1]},${y-part[2]}`,piece]));
      inspected.push({source:template.source,origin:part.slice(1,3),geometryFingerprint:whiteGeometryFingerprint(template),isolatedPawnCases:localMoves.length});
      for(const local of localMoves) {
        const world=p=>[p[0]+part[1],p[1]+part[2]],from=world(local.from),to=world(local.to);
        const game=new SparseGame(base.store);game.restore(base.snapshot());game.history=[...base.history];
        const result=await game.move(from,to);
        const capturers=result.ok?await immediateWhiteCaptures(game,to):[];
        const obligation=classifyBlackPawnObligation(template,local,{boardBefore:localBoard,
          history:base.history.map(m=>({...m,from:[m.from[0]-part[1],m.from[1]-part[2]],to:[m.to[0]-part[1],m.to[1]-part[2]]}))});
        cases.push({position:id,source:template.source,origin:part.slice(1,3),localMove:local,
          move:{from,to,piece:local.piece,captured:result.ok?game.history.at(-1).captured:null},
          status:!result.ok?"illegal-in-assembly":obligation?"deferred-gate-guard":capturers.length?"recapturable-in-assembly":"continuation-required",
          ...(obligation?{obligation}:{}),
          ...(result.ok?{}:{reason:result.message}),capturers});
      }
    }
    positions.push({id,initialWhiteMove,components:inspected});
  }
  const statuses={};for(const item of cases)statuses[item.status]=(statuses[item.status]??0)+1;
  return {format:ASSEMBLED_DEVIATION_FORMAT,
    scope:"One representative placement per template source in the selected bundled small machines, after its first legal authored White move. Only initially legal isolated Black pawn moves without any local White recapture are inspected. No extra queens or later arrangements are assumed.",
    conclusion:"This diagnostic checks immediate recapture availability and deferred gate-guard obligations after the first authored White move. It does not test blue-square or original-component-edge arrival criteria and does not certify pawn containment or queen release. A deferred guard push matters when the state queen reaches its gate; other unrecapturable moves require continuation analysis in the current component audits.",
    summary:{positions:positions.length,templates:sources.size,cases:cases.length,statuses},positions,cases};
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const output=new URL("../../src/data/assembled-pawn-deviations.json",import.meta.url);
  const report=await verifyAssembledDeviations();
  const contents=JSON.stringify(report,null,2)+"\n";
  if(process.argv.includes("--check")) {
    if(await readFile(output,"utf8")!==contents)throw new Error("Assembled pawn findings are stale; run tools/audits/verify-assembled-deviations.js.");
  } else await writeFile(output,contents);
  console.log(JSON.stringify(report.summary));
}
