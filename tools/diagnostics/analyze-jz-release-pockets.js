// Conditional pocket geometry explains why many exact positions remain. This
// is deliberately a diagnostic, not a quotient or a positive search certificate.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {finiteMoves,boardMove} from "../../src/chess/finite-review-board.js";
import {chooseWhiteCapture} from "../../src/strategy/white/white-strategy.js";
import {legalWhiteReleaseMove} from "../../src/strategy/release/white-queen-release.js";
import {classifyDeviationSquare} from "../../src/analysis/components/black-deviation-regions.js";
import {createJzGuardianClearanceFixture} from "./analyze-jz-guardian-clearance.js";

const key=p=>p.join(","),point=s=>s.split(",").map(Number),compact=({from,to,piece,captured})=>({from,to,piece,captured:captured??null});
export function analyzeJzReleasePockets(templates,{phaseId}={}){
  const f=createJzGuardianClearanceFixture(templates,{phaseId}),sample=f.prefixPositions[3],board=sample.board;
  const remaining=sample.continuation.sequence.slice(sample.continuation.cursor),scaffold=new Map(board),dynamic=new Map();
  const within=p=>p[0]>=f.bounds.minX&&p[0]<=f.bounds.maxX&&p[1]>=f.bounds.minY&&p[1]<=f.bounds.maxY;
  // Remove every nonterminal White-plan origin at once and every Black actor
  // that becomes mobile. This enlarges potential movement, but does not model
  // arbitrary guardian captures: their further wall changes remain an explicit
  // unmet obligation, witnessed below by the newly mobile Black pawn.
  for(const move of remaining.slice(0,-1)){
    const at=key(move.from),piece=scaffold.get(at);if(piece?.endsWith("B"))dynamic.set(at,piece);scaffold.delete(at);
  }
  let changed=true;
  while(changed){changed=false;for(const[at,piece]of scaffold)if(piece.endsWith("B")&&finiteMoves(point(at),piece,scaffold,f.bounds,true).size){
    dynamic.set(at,piece);scaffold.delete(at);changed=true;
  }}
  const actors=[];
  for(const[at,piece]of dynamic){
    if(piece!=="bishopsB"&&piece!=="pawnsB")continue;
    const pending=[at],seen=new Set(pending),captures=new Map(),outside=new Set(),blue=new Set();
    for(let offset=0;offset<pending.length;offset++){
      const from=pending[offset],trial=new Map(scaffold);trial.set(from,piece);
      for(const to of finiteMoves(point(from),piece,trial,f.bounds,true)){
        if(!within(point(to))){outside.add(to);continue;}
        if(classifyDeviationSquare(f.regions,point(to))==="entry")blue.add(to);
        if(scaffold.has(to)){captures.set(to,scaffold.get(to));continue;}
        if(!seen.has(to)){seen.add(to);pending.push(to);}
      }
    }
    actors.push({at,piece,quiet:[...seen],captures:[...captures],possibleOutsideTargets:[...outside],possibleBlueTargets:[...blue]});
  }
  const bishops=actors.filter(a=>a.piece==="bishopsB"),pawns=actors.filter(a=>a.piece==="pawnsB");
  const stages=[{board,queen:sample.queen}];
  for(const move of remaining.slice(0,-1)){const last=stages.at(-1),applied=boardMove(last.board,move.from,move.to);
    stages.push({board:applied.board,queen:move.piece==="queensW"?move.to:last.queen});}
  const pockets=[];
  for(const bishop of bishops){
    const planSquares=new Set(remaining.flatMap(move=>[key(move.from),key(move.to)]));
    const pawnIntersections=pawns.flatMap(pawn=>{const squares=[...pawn.quiet,...pawn.captures.map(([at])=>at)].filter(at=>bishop.quiet.includes(at));
      return squares.length?[{pawn:pawn.at,squares}]:[];});
    const stateQueenCaptures=[];
    for(const[stageIndex,stage]of stages.entries()){
      const open=new Map(stage.board);for(const at of dynamic.keys())open.delete(at);
      for(const at of bishop.quiet){if(open.has(at))continue;const trial=new Map(open);trial.set(at,"bishopsB");
        if(legalWhiteReleaseMove(trial,{from:stage.queen,to:point(at),piece:"queensW"}))stateQueenCaptures.push({stage:stageIndex,from:stage.queen,to:point(at)});
      }
    }
    const guardianModes=[];
    for(const relation of pawnIntersections){
      const pawn=pawns.find(p=>p.at===relation.pawn);
      for(const[stage,pawnAt]of pawn.quiet.entries()){
        const mode={pawn:pawn.at,pawnAt,conditionalPositions:0,guardianCounts:{},captures:[]};
        for(const bishopAt of bishop.quiet){
          if(bishopAt===pawnAt||bishopAt!==bishop.at&&bishopAt!==pawn.at&&board.has(bishopAt))continue;
          const trial=new Map(board);trial.delete(bishop.at);trial.delete(pawn.at);trial.set(pawnAt,"pawnsB");trial.set(bishopAt,"bishopsB");
          const history=[...sample.history];
          for(let i=0;i<stage;i++)history.push({from:point(pawn.quiet[i]),to:point(pawn.quiet[i+1]),piece:"pawnsB",captured:null,side:"B"});
          const last={from:point(bishop.at),to:point(bishopAt),piece:"bishopsB",captured:null,side:"B"};
          if(bishopAt!==bishop.at)history.push(last);
          // These histories identify conditional placements, not legal routes
          // or simultaneous reachable positions; White responses are queried
          // on the actual supplied occupancy of each independent placement.
          const reply=chooseWhiteCapture(trial,last,f.policy,{history,excludedOrigins:[f.phase.stateQueenOrigin]}),kind=reply.ok?reply.piece:"none";
          mode.conditionalPositions++;mode.guardianCounts[kind]=(mode.guardianCounts[kind]??0)+1;
          if(reply.ok)mode.captures.push({bishopAt,guardian:compact(reply)});
        }
        guardianModes.push(mode);
      }
    }
    const boundaryCaptures=[];
    for(const from of bishop.quiet){
      if(from!==bishop.at&&board.has(from))continue;const trial=new Map(board);trial.delete(bishop.at);trial.set(from,"bishopsB");
      const history=[...sample.history,...(from===bishop.at?[]:[{from:point(bishop.at),to:point(from),piece:"bishopsB",captured:null,side:"B"}])];
      for(const to of finiteMoves(point(from),"bishopsB",trial,f.bounds,true)){
        if(!trial.get(to)?.endsWith("W"))continue;const moved=boardMove(trial,point(from),point(to)),last={...moved.move,side:"B"};
        const reply=chooseWhiteCapture(moved.board,last,f.policy,{history:[...history,last],excludedOrigins:[f.phase.stateQueenOrigin]});
        boundaryCaptures.push({black:compact(last),guardian:reply.ok?compact(reply):null});
      }
    }
    const guardianQueenOrigins=new Set(boundaryCaptures.filter(c=>c.guardian?.piece==="queensW").map(c=>key(c.guardian.from)));
    const potentialPawnDependencies=pawns.flatMap(pawn=>{
      const queenOriginCaptures=pawn.captures.map(([at])=>at).filter(at=>guardianQueenOrigins.has(at)),bishopCaptureDefenses=[];
      for(const at of [...pawn.quiet,...pawn.captures.map(([at])=>at)])for(const[,target]of boundaryCaptures.map(c=>[c.black.from,c.black.to])){
        const from=point(at);if(target[1]===from[1]-1&&Math.abs(target[0]-from[0])===1)bishopCaptureDefenses.push({from,to:target});
      }
      return queenOriginCaptures.length||bishopCaptureDefenses.length?[{pawn:pawn.at,queenOriginCaptures,bishopCaptureDefenses}]:[];
    });
    pockets.push({bishop:bishop.at,quietSquares:bishop.quiet,domainOverlaps:bishops.filter(b=>b!==bishop&&b.quiet.some(at=>bishop.quiet.includes(at))).map(b=>b.at),
      planIntersections:[...bishop.quiet,...bishop.captures.map(([at])=>at)].filter(at=>planSquares.has(at)),pawnIntersections,stateQueenCaptures,
      guardianModes,boundaryCaptures,potentialPawnDependencies});
  }
  const pawnFrom=[53,43],beforeMoves=[...finiteMoves(pawnFrom,"pawnsB",sample.board,f.bounds,true)],afterMoves=[...finiteMoves(pawnFrom,"pawnsB",f.root.board,f.bounds,true)];
  return {format:"jz-release-pocket-diagnostic/v1",phaseId:f.phase.id,source:f.template.source,certificate:false,prunedBranches:0,
    scope:"Maximal quiet domains on one open scaffold; conditional one-bishop/one-guard-pawn placements and fixed-other-piece capture responses. Potential targets are diagnostics, not actual-arrival violations. Conditional placements are not legal full histories or a proof of simultaneous pocket independence.",
    unmetObligation:"All joint Black-actor placements and every guardian-induced wall change must preserve the remaining White policy and actual-arrival criteria. The demonstrated guardian capture releases an additional Black pawn absent from the first scaffold's mobile set. Neither disjoint bishop domains nor these pairwise checks discharge that obligation.",
    prefix:sample.history,remaining,scaffoldPieces:scaffold.size,potentiallyMobileActors:[...dynamic],actors,pockets,
    concreteCoupling:{prefix:f.root.history,blackPawn:pawnFrom,beforeMoves,afterMoves,newMoves:afterMoves.filter(at=>!beforeMoves.includes(at)),
      resolvedBy:"The actual pawn (53,43)→(53,42) interruption is handled by R(53,41)×(53,42); the ordinary quiet branch uses B(52,41)→(53,42) then Q(51,40)→(52,41). Run analyze-jz-guardian-clearance.js for all legal next-two-Black-turn coverage."}};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const args=process.argv.slice(2),options={};let output=path.resolve(".tmp/jz-release-pocket-analysis.json");
  for(let i=0;i<args.length;i+=2){if(!args[i+1])throw new Error("Every option requires a value.");
    if(args[i]==="--phase")options.phaseId=args[i+1];else if(args[i]==="--output")output=path.resolve(args[i+1]);else throw new Error(`Unknown option: ${args[i]}`);}
  const templates=JSON.parse(fs.readFileSync(new URL("../../src/data/templates.json",import.meta.url))).templates,report=analyzeJzReleasePockets(templates,options);
  fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify({phaseId:report.phaseId,mobile:report.potentiallyMobileActors.length,pockets:report.pockets.map(p=>({bishop:p.bishop,domain:p.quietSquares.length,
    overlaps:p.domainOverlaps,planIntersections:p.planIntersections,guardPawnModes:p.guardianModes.length,guardianKinds:[...new Set(p.guardianModes.flatMap(m=>Object.keys(m.guardianCounts)))],
    stateQueenCaptures:p.stateQueenCaptures.length,pawnDependencies:p.potentialPawnDependencies.length})),coupling:report.concreteCoupling.newMoves,output}));
}
