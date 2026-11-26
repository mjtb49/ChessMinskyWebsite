// Reproduce an actual JZ guardian capture, then exhaust the next two Black
// turns under the current White policy. This writes diagnostic output only;
// it neither refreshes canonical audits nor proves independent remote pockets.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {finiteBlackReplies,finiteMoves,boardMove} from "../../src/chess/finite-review-board.js";
import {compileAuditWhitePolicy} from "../../src/analysis/search/black-deviation-audit.js";
import {chooseWhiteCapture,authoredGateBishopGroups} from "../../src/strategy/white/white-strategy.js";
import {localWhiteMainLineMove,whiteReleaseSafety} from "../../src/strategy/release/white-queen-release.js";
import {chooseWhiteQueenReleaseResponse} from "../../src/strategy/release/white-queen-release-response.js";
import {compileBlackComponentBoundary,checkBlackComponentBoundary} from "../../src/analysis/components/black-component-boundary.js";
import {compileGateBishopEntranceGeometry,checkBlackPieceEntrances} from "../../src/strategy/white/gate-bishop-entrance.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseMove,checkReleaseInvariants} from "../../src/analysis/components/release-invariants.js";
import {whiteQueenReleaseArrangements} from "../../src/analysis/search/white-queen-release-audit.js";
import {deviationRegions} from "../../src/analysis/components/black-deviation-regions.js";
import {verifyReleaseTail} from "../../src/analysis/search/release-tail-search.js";

const key=p=>p.join(","),inventories=new WeakMap();
export function createJzGuardianClearanceFixture(templates,{phaseId="release-20-critical-both-absent"}={}) {
  const template=templates.find(t=>t.source==="state_blocks/jz.txt");
  if(!template)throw new Error("The JZ template is required.");
  let inventory=inventories.get(templates);if(!inventory){inventory=whiteQueenReleaseArrangements(templates).get(template.source);inventories.set(templates,inventory);}
  const phase=inventory.find(p=>p.id===phaseId);if(!phase)throw new Error(`Unknown JZ phase: ${phaseId}`);
  const regions=deviationRegions(template,inventory.map(a=>a.stateQueenOrigin)),geometry=compileGateBishopEntranceGeometry({regions});
  const bounds={minX:0,minY:0,maxX:template.width-1,maxY:template.height-1},initial=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  const baseline=compileReleaseInvariants(template,{initialBoard:initial,gateBishopGroups:authoredGateBishopGroups(template.source)});
  for(const[at,piece]of phase.setup??[])if(piece)initial.set(at,piece);else initial.delete(at);
  const actorLocations=releaseInvariantActorLocations(initial,{baseline}),policy=compileAuditWhitePolicy(template,initial,null,phase);
  const boundary=compileBlackComponentBoundary(template,{board:initial,originalActors:baseline.actors,actorLocations});
  const options=node=>({template,policy,regions,baseline,actorLocations,stateQueen:node.queen,stateQueenOrigin:phase.stateQueenOrigin,history:node.history,
    continuation:node.continuation,mainLineMove:localWhiteMainLineMove(template,node.queen,node.board),limits:{maxNodes:64,maxWhiteMoves:128}});
  const violations=(node,{white=false,endpoint=false}={})=>[
    ...checkReleaseInvariants(node.board,{baseline,actorLocations,history:node.history}).violations,
    ...checkBlackPieceEntrances(node.board,{baseline:boundary,history:node.history,geometry}).violations,
    ...checkBlackComponentBoundary(node.board,{baseline:boundary,history:node.history}).violations,
    ...(white?whiteReleaseSafety(node.board,{...options(node),stateQueen:endpoint?null:node.queen}).violations:[]),
  ];
  const select=node=>{
    const last=node.history.at(-1),capture=last?.side==="B"?chooseWhiteCapture(node.board,last,policy,{history:node.history,excludedOrigins:[phase.stateQueenOrigin]}):null;
    if(capture?.ok&&(capture.authoredCaptureException||capture.piece==="queensW"||capture.captured==="kingsB"))return capture;
    return chooseWhiteQueenReleaseResponse(node.board,{...options(node),...(capture?.ok?{guardianCapture:capture}:{})}).reply;
  };
  const black=(node,move)=>{
    if(node.board.get(key(move.from))!==move.piece||!finiteMoves(move.from,move.piece,node.board,bounds,true).has(key(move.to)))throw new Error("Illegal diagnostic Black move.");
    const applied=boardMove(node.board,move.from,move.to);
    return {...node,board:applied.board,history:[...node.history,{...applied.move,side:"B"}]};
  };
  const white=(node,reply)=>{
    if(!reply?.ok||node.board.get(key(reply.from))!==reply.piece||(reply.captured??null)!==(node.board.get(key(reply.to))??null)
      ||!finiteMoves(reply.from,reply.piece,node.board,bounds,true).has(key(reply.to)))throw new Error("Unsupported or illegal diagnostic White reply.");
    const strict=checkReleaseMove(node.board,reply,{baseline,actorLocations,history:node.history});if(!strict.ok)throw new Error(JSON.stringify(strict.violations));
    const applied=boardMove(node.board,reply.from,reply.to),endpoint=reply.piece==="queensW"&&key(reply.from)!==key(node.queen);
    const next={...node,board:applied.board,history:[...node.history,{...applied.move,side:"W"}],
      queen:key(reply.from)===key(node.queen)?reply.to:node.queen,continuation:reply.release??node.continuation};
    const invalid=violations(next,{white:true,endpoint});if(invalid.length)throw new Error(JSON.stringify(invalid));
    return {node:next,endpoint,terminal:reply.captured==="kingsB"};
  };
  let root={board:initial,history:[],queen:phase.stateQueenOrigin,continuation:null};const prefixPositions=[root];
  const bishopRoute=[[62,55],[55,48],[57,46],[54,43]];
  for(let i=0;i<bishopRoute.length;i++){
    const response=white(root,select(root));if(response.endpoint||response.terminal)throw new Error("The diagnostic prefix ended earlier than expected.");root=response.node;prefixPositions.push(root);
    if(i===bishopRoute.length-1)break;
    root=black(root,{from:bishopRoute[i],to:bishopRoute[i+1],piece:"bishopsB"});prefixPositions.push(root);const invalid=violations(root);if(invalid.length)throw new Error(JSON.stringify(invalid));
  }
  const guardian=root.history.at(-1);
  if(guardian.piece!=="pawnsW"||key(guardian.from)!=="53,42"||key(guardian.to)!=="54,43")throw new Error("The current policy no longer produces the expected guardian prefix.");
  return {template,phase,regions,geometry,bounds,baseline,actorLocations,policy,boundary,root,prefixPositions,options,select,black,white,violations};
}

export function analyzeJzGuardianClearance(templates,{phaseId,maxEdges=5000,onProgress=()=>{}}={}) {
  const fixture=createJzGuardianClearanceFixture(templates,{phaseId}),failures=[];let edges=0,firstNoncaptureReply=null;
  const result=verifyReleaseTail(fixture.root,{maxBlackTurns:2,maxEdges,moves:node=>finiteBlackReplies(node.board,fixture.bounds),advance:(node,move)=>{
    edges++;if(edges%256===0)onProgress({edges});
    const afterBlack=fixture.black(node,move),invalid=fixture.violations(afterBlack);
    if(invalid.length)return {kind:"failure",node:afterBlack,violations:invalid};
    const reply=fixture.select(afterBlack);
    if(node.history.length===fixture.root.history.length&&!reply?.captured)firstNoncaptureReply??={black:move,white:reply};
    try{const response=fixture.white(afterBlack,reply);return {kind:response.endpoint?"endpoint":response.terminal?"terminal":"continue",node:response.node};}
    catch(error){return {kind:reply?.ok?"failure":"unresolved",node:afterBlack,reply,error:error.message};}
  },onLeaf:outcome=>{
    if(["failure","unresolved"].includes(outcome.kind)&&failures.length<10)failures.push({kind:outcome.kind,history:outcome.node.history,
      reply:outcome.reply,violations:outcome.violations,error:outcome.error,reason:outcome.reason});
  }});
  return {format:"jz-guardian-clearance-diagnostic/v1",source:fixture.template.source,phaseId:fixture.phase.id,criteria:{actualBlueOccupancy:true,
    pawnBlueEntryRequiresImmediateCapture:true,actualOriginalComponentBoundaryArrival:true,originalBlackImmobility:true,whiteCandidateConfinementChecked:true},
    scope:"Exact next two Black turns from one actual seven-ply current-policy prefix, within the supplied JZ fixture and stated edge budget. Every legal local Black reply is enumerated. No arbitrary register deployments, simultaneous arbitrary remote-pocket placements, entire phase, or infinite-machine proof is claimed.",
    prefix:fixture.root.history,remainingPriorCandidate:fixture.root.continuation.sequence.slice(fixture.root.continuation.cursor),firstNoncaptureReply,
    limits:{maxBlackTurns:2,maxEdges,maxPlanNodes:64},result,failures};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const args=process.argv.slice(2),configuration={};let output=path.resolve(".tmp/jz-guardian-clearance-analysis.json");
  for(let i=0;i<args.length;i+=2){if(!args[i+1])throw new Error("Every option requires a value.");
    if(args[i]==="--phase")configuration.phaseId=args[i+1];else if(args[i]==="--max-edges")configuration.maxEdges=Number(args[i+1]);
    else if(args[i]==="--output")output=path.resolve(args[i+1]);else throw new Error(`Unknown option: ${args[i]}`);}
  const templates=JSON.parse(fs.readFileSync(new URL("../../src/data/templates.json",import.meta.url))).templates;
  const report=analyzeJzGuardianClearance(templates,{...configuration,onProgress:progress=>console.log(JSON.stringify(progress))});
  fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify({phaseId:report.phaseId,result:report.result,output}));
}
