import {currentBlackComponentCriteriaMetadata,hasCurrentBlackComponentCriteria,hasLocalAuditAttackerModel} from "../../../src/analysis/components/black-component-criteria.js";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {decodeAuditReport} from "../../../src/review/deviations/audit-report-view.js";
import {deviationReplay} from "../../../src/review/deviations/black-deviation-review.js";
import {finiteMoves} from "../../../src/chess/finite-review-board.js";
import {ABSTRACT_BLACK_PASS,scopedBlackReplies,localAuditSetup} from "../../../src/analysis/components/interior-analysis.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove} from "../../../src/analysis/components/release-invariants.js";
import {WHITE_QUEEN_RELEASE_AUDIT_VERSION,whiteQueenReleaseArrangements,whiteQueenReleaseJobs} from "../../../src/analysis/search/white-queen-release-audit.js";
import {BlackDeviationSession} from "../../../src/review/deviations/black-deviation-session.js";
import {authoredGateBishopGroups,chooseWhiteCapture,WHITE_CAPTURE_POLICY_VERSION} from "../../../src/strategy/white/white-strategy.js";
import {compileAuditWhitePolicy} from "../../../src/analysis/search/black-deviation-audit.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement} from "../../../src/analysis/components/black-component-confinement.js";

function verifyReleaseRules(report){
  assert.equal(report.releaseAuditVersion,WHITE_QUEEN_RELEASE_AUDIT_VERSION);
  assert.equal(report.whitePolicyVersion,WHITE_CAPTURE_POLICY_VERSION);
  assert.ok(hasCurrentBlackComponentCriteria(report.invariants));
  assert.ok(hasLocalAuditAttackerModel(report.attackerModel));
  assert.deepEqual(report.invariants.jzUnrestrictedCaptureSquare,[52,43]);
  for(const field of ["originalBlackImmobility","defendedGateBishopCaptureForbidden","checkedAfterEveryPly"])assert.equal(report.invariants[field],true);
}

function checkLiberation(entry,original,board){
  const {from,to,piece,captured}=entry.item.liberation,{item}=entry;
  assert.equal(piece,"queensW");assert.equal(item.potentialMovePlayed,false);
  assert.notEqual(from.join(),item.stateQueenOrigin?.join(),"State queen claimed as a liberation");
  assert.equal(original.get(from.join()),piece,"Liberation requires an original queen");
  assert.equal(board.get(from.join()),piece);
  assert.equal(board.get(to.join())??null,captured);
  const [x,y]=from,bounds={minX:x-1,maxX:x+1,minY:y-1,maxY:y+1};
  const moves=position=>finiteMoves(from,piece,position,bounds);
  assert.ok(moves(board).has(to.join()),"Claimed liberation destination must be physically legal");
  // The opening is established at setup, after a move, or before the
  // immediately required White reply which resolves a pending obligation.
  const n=item.witness.length;
  const predecessors=n?[deviationReplay(entry,n-1).board]:[original];
  if(n&&item.witness.at(-1).side==="W")predecessors.push(n===1?original:deviationReplay(entry,n-2).board);
  assert.ok(predecessors.some(previous=>previous.get(from.join())===piece&&!moves(previous).size),"Liberation requires a newly opened blockade");
}

function strictReplay(template,item,arrangement,{confinement=false,localActorsOnly=false,terminalKingPriority=false,guardPawnPush=false}={}){
  const context=arrangement?.context,originalPieces=item.pieces??context?.pieces??template.pieces;
  const groups=context?.parts?context.parts.flatMap(part=>authoredGateBishopGroups(part.source).map(group=>group.map(([x,y])=>[x+part.offset[0],y+part.offset[1]]))):template.gateBishopGroups??authoredGateBishopGroups(template.source);
  const originalBoard=localActorsOnly?localAuditSetup(originalPieces).originalBoard:new Map(originalPieces.map(([x,y,p])=>[`${x},${y}`,p]));
  const baseline=compileReleaseInvariants(template,{initialBoard:originalBoard,parts:context?.parts,gateBishopGroups:groups});
  let board=deviationReplay({template,item},0).board;
  let checkedPawnPushes=0;
  const setupBoard=board;
  let stateQueen=item.stateQueenOrigin??arrangement?.stateQueenOrigin??null;
  const actorLocations=releaseInvariantActorLocations(board,{baseline}),history=[];
  const confinementBaseline=confinement?compileBlackComponentConfinement(template,{board,parts:context?.parts,ownerBySquare:context?.blackActorOwners,
    originalActors:baseline.actors,actorLocations,regions:template.regions}):null;
  const confinementViolations=(allowPendingPawnCapture,blackToMove)=>confinement?checkBlackComponentConfinement(board,{baseline:confinementBaseline,history,allowPendingPawnCapture,blackToMove}).violations:[];
  const validate=(checked,ply)=>{
    if(checked.ok)return;
    const certain=checked.violations.filter(v=>!v.requiresAdjoiningGeometry);
    assert.equal(item.status,certain.length?"failure":"context-required",`Strict invariant violation in a nonfailure witness ${item.id} at ply ${ply}`);
    assert.equal(ply,item.witness.length,`Witness continues after its first forbidden invariant state ${item.id}`);
    if(certain.length)assert.ok(certain.some(v=>v.kind===item.kind),`Reported failure does not identify the strict violation ${item.id}`);
    else assert.equal(item.kind,"black-component-confinement-context-required",`Missing geometry is not a proved violation ${item.id}`);
  };
  const validateCombined=(checked,ply,allowPendingPawnCapture,blackToMove=!allowPendingPawnCapture)=>{
    const violations=[...checked.violations,...confinementViolations(allowPendingPawnCapture,blackToMove)];validate({ok:!violations.length,violations},ply);
  };
  validateCombined(checkReleaseInvariants(board,{baseline,actorLocations,history}),0,false,false);
  for(const [index,move]of item.witness.entries()){
    if(move.pass||move.kind==="pass"){
      assert.equal(move.side,"B");assert.equal(move.pass,true);assert.equal(move.kind,"pass");
      for(const field of ["from","to","captured"])assert.ok(!move[field],"An abstract pass cannot change the board");
      history.push(move);validateCombined(checkReleaseInvariants(board,{baseline,actorLocations,history}),index+1,true);continue;
    }
    if(move.kind==="wait"){
      assert.equal(move.side,"W");history.push(move);
      validateCombined(checkReleaseInvariants(board,{baseline,actorLocations,history,allowPendingKingCapture:false}),index+1,false);continue;
    }
    const checked=checkReleaseMove(board,move,{baseline,actorLocations,history,stateQueen});
    assert.ok(!checked.violations.some(v=>v.kind==="defended-gate-bishop-capture"),`A forbidden defended gate capture was actually played ${item.id}`);
    board=new Map(board);board.delete(move.from.join());board.set(move.to.join(),move.piece);history.push(move);
    if(stateQueen?.join()===move.from.join())stateQueen=move.to;
    else if(stateQueen?.join()===move.to.join())stateQueen=null;
    if(terminalKingPriority&&move.captured==="kingsB"){
      assert.equal(item.kind,"black-king-captured");assert.equal(index+1,item.witness.length);
      continue;
    }
    if(guardPawnPush&&move.side==="W"&&move.captured){
      const pawn=[move.from[0],move.from[1]+1],target=move.from.join();
      const bounds={minX:pawn[0],maxX:pawn[0],minY:move.from[1],maxY:pawn[1]};
      if(board.get(pawn.join())==="pawnsB"&&finiteMoves(pawn,"pawnsB",board,bounds).has(target)){
        checkedPawnPushes++;
        const probe=new Map(board);
        probe.delete(pawn.join());probe.set(target,"pawnsB");
        const push={from:pawn,to:move.from,piece:"pawnsB",captured:null,side:"B"};
        const after=checkReleaseInvariants(probe,{baseline,actorLocations,history:[...history,push]});
        const currentlyMobile=new Set(checked.violations.filter(v=>v.kind==="initially-immobile-black-piece-mobile").map(v=>v.origin.join()));
        assert.ok(!after.violations.some(v=>v.kind==="initially-immobile-black-piece-mobile"&&!currentlyMobile.has(v.origin.join())),
          `White's capture on ply ${index+1} enabled a pawn push releasing an original Black piece in ${item.id}`);
      }
    }
    validateCombined(checked,index+1,move.side==="B");
  }
  if(item.kind==="non-state-queen-liberated"){
    checkLiberation({template,item},originalBoard,board);
    const last=history.at(-1);
    if(last?.side==="B"&&last.piece==="bishopsB"&&last.captured==="pawnsW"){
      const stateOrigin=item.stateQueenOrigin??arrangement?.stateQueenOrigin;
      const policy=compileAuditWhitePolicy(template,setupBoard,context??null,arrangement??{stateQueenOrigin:stateOrigin});
      const reply=chooseWhiteCapture(board,last,policy,{baseline,actorLocations,history,excludedOrigins:stateOrigin?[stateOrigin]:[]});
      assert.ok(!(reply.ok&&reply.captured==="bishopsB"&&reply.to.join()===last.to.join()),"Liberation was credited before a due guardian recapture");
    }
    validateCombined(checkReleaseInvariants(board,{baseline,actorLocations,history,allowPendingKingCapture:false}),item.witness.length,false,item.witness.at(-1)?.side==="W");
  }
  if(item.kind==="defended-gate-bishop-capture"){
    assert.equal(item.proposedMovePlayed,false);assert.ok(item.proposedMove);
    assert.ok(checkReleaseMove(board,item.proposedMove,{baseline,actorLocations,history,stateQueen}).violations.some(v=>v.kind===item.kind),`Rejected capture is no longer demonstrably defended ${item.id}`);
  }
  if(item.kind==="halt-king-left-shuffle")assert.ok(checkReleaseInvariants(board,{baseline,actorLocations,history,allowPendingKingCapture:false})
    .violations.some(v=>v.kind===item.kind),`The reported HALT king departure must survive White's response ${item.id}`);
  return checkedPawnPushes;
}

function checkEndpointLabel(item,nonStateQueens){
  // Reaching the requested queen move does not certify confinement when a
  // Black survivor still needs adjoining geometry, or when that very White
  // move violates an invariant. Such witnesses stop there without a pass.
  const uncertainConfinement=["inconclusive","context-required"].includes(item.status)&&["adjoining-context-required","black-component-confinement-context-required"].includes(item.kind)
    &&["assembly-context","white-response-confinement","white-response-invariants"].includes(item.analysis?.stage);
  const failedConfinement=item.status==="failure"&&["white-response-invariants","white-response-confinement"].includes(item.analysis?.stage);
  if(uncertainConfinement||failedConfinement||item.kind==="black-king-captured")assert.ok(nonStateQueens<=1,`Multiple queen endpoints before the recorded stop ${item.id}`);
  else if(item.kind==="non-state-queen-liberated"){assert.equal(item.status,"endpoint");assert.equal(nonStateQueens,0);}
  else assert.equal(nonStateQueens,item.status==="endpoint"?1:0,`Wrong endpoint label ${item.id}`);
}

test("the Black sandbox plays the White moves shown in every published queen-release replay",async()=>{
  const report=decodeAuditReport(JSON.parse(await readFile(new URL("../../../src/data/white-queen-release-audit.json",import.meta.url))));
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const rows=new Map(report.templates.map(row=>[row.source,row]));
  for(const {template,arrangements,regions} of whiteQueenReleaseJobs(templates,report.options)){
    const cases=rows.get(template.source).cases;
    for(const arrangement of arrangements){
      const examples=cases.filter(item=>item.arrangementId===arrangement.id&&item.witness?.some(move=>move.side==="W"));
      if(!examples.length)continue;
      const {board,setup,protectedQueenOrigins}=localAuditSetup(arrangement.context?.pieces??template.pieces,arrangement.setup);
      const policy=compileAuditWhitePolicy(template,board,arrangement.context??null,arrangement);
      const stateQueen=arrangement.stateQueenOrigin;
      const session=new BlackDeviationSession({template,arrangement:{...arrangement,setup},regions,policy,stateQueen,
        queenBudget:protectedQueenOrigins.filter(at=>board.get(at)==="queensB").length,queenStops:[stateQueen]});
      assert.deepEqual(session.board,board);
      for(const {id,witness} of examples){
        session.reset();
        for(let i=0;i<witness.length;i+=2){
          const white=witness[i];
          assert.equal(white.side,"W",id);
          // The release audit opens after a spent Black tempo. Its first
          // White move corresponds to the sandbox's explicit opening pass.
          const black=witness[i-1];
          if(black)assert.equal(black.side,"B",id);
          const result=!black||black.pass?session.pass():session.play(black.from,black.to);
          assert.ok(result.ok,`${id} ply ${i+1}: ${result.message}`);
          const actual=result.turn.white;
          assert.deepEqual([actual?.piece,actual?.from,actual?.to,actual?.captured??null],
            [white.piece,white.from,white.to,white.captured??null],`${id} ply ${i+1}: ${actual?.reason}`);
        }
      }
    }
  }
});

test("mutually guarded gate bishops can be taken by an eligible guardian while the state queen must decline",()=>{
  const template={source:"mutual-guard-replay",pieces:[[0,0,"bishopsB"],[2,2,"bishopsB"],[0,2,"queensW"],[4,4,"queensW"]],
    gateBishopGroups:[[[0,0]],[[2,2]]]};
  const item={id:"companion-only",status:"continued",stateQueenOrigin:[4,4],witness:[
    {side:"W",piece:"queensW",from:[0,2],to:[0,0],captured:"bishopsB"}]};
  assert.doesNotThrow(()=>strictReplay(template,item));
  assert.throws(()=>strictReplay(template,{...item,stateQueenOrigin:[0,2]}),/forbidden defended gate capture/);
});

test("strict evidence replay distinguishes an observed invariant failure from an unsafe claimed endpoint",()=>{
  const template={source:"synthetic/invariant.txt",width:9,height:9,pieces:[[2,2,"rooksB"],[1,2,"pawnsB"],[3,2,"pawnsB"],[2,1,"pawnsB"],[2,3,"pawnsB"],[5,2,"queensW"]]};
  const item={id:"strict-example",setup:[],status:"failure",kind:"initially-immobile-black-piece-mobile",witness:[{from:[5,2],to:[3,2],piece:"queensW",captured:"pawnsB",side:"W"}]};
  assert.doesNotThrow(()=>strictReplay(template,item));
  assert.throws(()=>strictReplay(template,{...item,status:"endpoint"}),/nonfailure witness/);
  assert.doesNotThrow(()=>strictReplay(template,{...item,setup:[["3,2",null]],witness:[]}));
  assert.doesNotThrow(()=>checkEndpointLabel({id:"boundary",status:"inconclusive",kind:"adjoining-context-required",analysis:{stage:"assembly-context"}},1));
  assert.throws(()=>checkEndpointLabel({id:"unsupported",status:"inconclusive",kind:"unsupported-white-continuation"},1),/Wrong endpoint label/);
});

test("independent replay rejects a capture that uncovers a pawn push freeing a blockaded Black bishop",()=>{
  const template={source:"synthetic/pawn-push.txt",width:6,height:6,pieces:[
    [2,3,"bishopsB"],[1,2,"pawnsB"],[3,2,"pawnsB"],[1,4,"pawnsB"],[3,4,"pawnsB"],
    [3,1,"rooksW"],[5,2,"rooksW"],[5,1,"pawnsB"]]};
  const capture=from=>({id:"capture-origin",status:"continued",witness:[{side:"W",piece:"rooksW",from,to:[5,1],captured:"pawnsB"}]});
  assert.throws(()=>strictReplay(template,capture([3,1]),null,{guardPawnPush:true}),/enabled a pawn push/);
  assert.doesNotThrow(()=>strictReplay(template,capture([5,2]),null,{guardPawnPush:true}));
});

test("release evidence independently verifies the physical destination and preceding blockade",()=>{
  const pieces=Array.from({length:9},(_,i)=>[i%3+1,Math.floor(i/3)+1,i===4?"queensW":"pawnsW"]);
  const template={source:"synthetic/queen.txt",pieces,width:6,height:6},item={id:"liberation",status:"endpoint",kind:"non-state-queen-liberated",
    liberation:{from:[2,2],to:[2,3],piece:"queensW",captured:null},potentialMovePlayed:false,
    witness:[{from:[2,3],to:[2,4],side:"W",piece:"pawnsW",captured:null}]};
  assert.doesNotThrow(()=>strictReplay(template,item));
  assert.throws(()=>strictReplay({...template,pieces:pieces.slice(1)},item),/newly opened blockade/);
  assert.throws(()=>strictReplay(template,{...item,liberation:{...item.liberation,to:[0,0]}}),/physically legal/);
  assert.throws(()=>strictReplay(template,{...item,stateQueenOrigin:[2,2]}),/State queen/);
  assert.throws(()=>checkEndpointLabel(item,1));
});

test("strict evidence replays abstract Black passes without inventing an actor or changing the board",()=>{
  const template={source:"synthetic/pass.txt",width:8,height:8,pieces:[[3,3,"queensW"]]};
  const item={id:"abstract-pass",status:"continued",witness:[{...ABSTRACT_BLACK_PASS},{side:"W",kind:"wait"}]};
  assert.doesNotThrow(()=>strictReplay(template,item,null,{confinement:true}));
  assert.throws(()=>strictReplay(template,{...item,witness:[{...ABSTRACT_BLACK_PASS,from:[1,1],to:[2,2]}]}),/cannot change the board/);
});

test("current evidence stops on actual blue arrival before a later recapture can hide it",()=>{
  const template={source:"synthetic/blue.txt",width:12,height:12,pieces:[[5,5,"knightsB"],[6,8,"queensW"]],
    regions:{bounds:{minX:0,minY:0,maxX:11,maxY:11},runs:{corridors:[[7,6,6]]},entryRays:[]}};
  const arrival={side:"B",piece:"knightsB",from:[5,5],to:[6,7],captured:null},recapture={side:"W",piece:"queensW",from:[6,8],to:[6,7],captured:"knightsB"};
  const item={id:"actual-blue",status:"failure",kind:"black-piece-on-entrance-ray",witness:[arrival]},rules={confinement:true};
  assert.doesNotThrow(()=>strictReplay(template,item,null,rules));
  assert.throws(()=>strictReplay(template,{...item,witness:[arrival,recapture]},null,rules),/continues after its first forbidden invariant/);
  assert.throws(()=>strictReplay(template,{...item,status:"endpoint",witness:[arrival,recapture]},null,rules),/nonfailure witness/);
  assert.doesNotThrow(()=>strictReplay(template,{id:"available-target",status:"endpoint",witness:[{...recapture,to:[7,8],captured:null}]},null,rules),
    "An available knight move onto blue alone does not invalidate the White endpoint");
});

test("current evidence enforces the pawn's immediate capture after both a White move and a White wait",()=>{
  const template={source:"synthetic/pawn-blue.txt",width:12,height:12,pieces:[[5,6,"pawnsB"],[4,4,"queensW"]],
    regions:{bounds:{minX:0,minY:0,maxX:11,maxY:11},runs:{corridors:[[5,5,5]]},entryRays:[]}},rules={confinement:true};
  const arrival={side:"B",piece:"pawnsB",from:[5,6],to:[5,5],captured:null},capture={side:"W",piece:"queensW",from:[4,4],to:[5,5],captured:"pawnsB"};
  assert.doesNotThrow(()=>strictReplay(template,{id:"pawn-captured",status:"endpoint",witness:[arrival,capture]},null,rules));
  for(const response of [{...capture,to:[4,3],captured:null},{side:"W",kind:"wait"}]){
    const item={id:"pawn-survives",status:"failure",kind:"black-pawn-survived-entrance",witness:[arrival,response]};
    assert.doesNotThrow(()=>strictReplay(template,item,null,rules));
    assert.throws(()=>strictReplay(template,{...item,status:"endpoint"},null,rules),/nonfailure witness/);
  }
});

test("current evidence permits available edge moves but rejects actual arrival before a later recapture",()=>{
  const template={source:"synthetic/edge.txt",width:8,height:8,pieces:[[3,3,"queensW"],[2,3,"rooksB"],[1,3,"pawnsW"],[2,2,"pawnsW"],[2,4,"pawnsW"]],
    regions:{bounds:{minX:0,minY:0,maxX:7,maxY:7},runs:{corridors:[]},entryRays:[]}},rules={confinement:true};
  const item={id:"edge-endpoint",status:"endpoint",witness:[{side:"W",piece:"queensW",from:[3,3],to:[3,4],captured:null}]};
  assert.doesNotThrow(()=>strictReplay(template,item,null,rules),"A White endpoint may expose an unplayed edge move");
  const pawns={...template,pieces:[[4,1,"pawnsB"],[4,2,"queensW"]]},arrival={side:"B",from:[4,1],to:[4,0],piece:"pawnsB",captured:null};
  const failed={id:"edge-arrival",status:"failure",kind:"black-piece-reached-component-boundary",witness:[arrival]};
  assert.doesNotThrow(()=>strictReplay(pawns,failed,null,rules));
  assert.throws(()=>strictReplay(pawns,{...failed,status:"endpoint"},null,rules),/nonfailure witness/);
  assert.throws(()=>strictReplay(pawns,{...failed,witness:[arrival,{side:"W",from:[4,2],to:[4,0],piece:"queensW",captured:"pawnsB"}]},null,rules),/continues after its first forbidden invariant/);
  assert.doesNotThrow(()=>strictReplay({...pawns,pieces:[[4,0,"pawnsB"]]},{id:"original-edge-occupant",status:"continued",witness:[]},null,rules),
    "An untouched original edge occupant is not an invented earlier Black move");
  const missing={...template,pieces:[[9,3,"pawnsB"]]};
  assert.doesNotThrow(()=>strictReplay(missing,{id:"unknown-owner",status:"context-required",kind:"black-component-confinement-context-required",witness:[]},null,rules));
});

test("current replay allows the two original blue-exempt non-pawns and all four pipe pawn sources",()=>{
  for(const [source,piece,origin,to]of [["transitions/crossing.txt","rooksB",[22,23],[23,23]],
    ["transitions/bishop_lock.txt","bishopsB",[5,9],[6,8]]]){
    const template={source,width:40,height:40,pieces:[[...origin,piece],[30,30,"queensW"]],
      regions:{bounds:{minX:0,minY:0,maxX:39,maxY:39},runs:{corridors:[[to[1],to[0],to[0]]]},entryRays:[]}};
    const item={id:source,status:"endpoint",witness:[{side:"B",piece,from:origin,to,captured:null},
      {side:"W",piece:"queensW",from:[30,30],to:[31,30],captured:null}]};
    assert.doesNotThrow(()=>strictReplay(template,item,null,{confinement:true}));
  }
  for(const source of currentBlackComponentCriteriaMetadata().blueEntrances.exemptPawnSources){
    const template={source,width:12,height:12,pieces:[[5,6,"pawnsB"],[3,3,"queensW"]],
      regions:{bounds:{minX:0,minY:0,maxX:11,maxY:11},runs:{corridors:[[5,5,5]]},entryRays:[]}};
    const item={id:source,status:"endpoint",witness:[{side:"B",piece:"pawnsB",from:[5,6],to:[5,5],captured:null},
      {side:"W",piece:"queensW",from:[3,3],to:[3,4],captured:null}]};
    assert.doesNotThrow(()=>strictReplay(template,item,null,{confinement:true}));
  }
});

test("current replay permits lateral pawn captures while retaining top/bottom failures",()=>{
  const template={source:"synthetic/pawn-side.txt",width:8,height:8,pieces:[[6,4,"pawnsB"],[7,3,"knightsW"],[2,2,"queensW"]],
    regions:{bounds:{minX:0,minY:0,maxX:7,maxY:7},runs:{corridors:[]},entryRays:[]}};
  const item={id:"lateral-pawn",status:"endpoint",witness:[{side:"B",piece:"pawnsB",from:[6,4],to:[7,3],captured:"knightsW"},
    {side:"W",piece:"queensW",from:[2,2],to:[2,3],captured:null}]};
  assert.doesNotThrow(()=>strictReplay(template,item,null,{confinement:true}));
});

test("BLACK-input blue replay distinguishes the identity-specific79 square from the owner-specific78 square",()=>{
  const template={source:"state_blocks/black_input_gate.txt",width:45,height:118,pieces:[[35,80,"pawnsB"],[3,3,"queensW"]],
    regions:{bounds:{minX:0,minY:0,maxX:44,maxY:117},runs:{corridors:[[77,35,35],[78,35,35],[79,35,35]]},entryRays:[]}};
  const move=(from,to)=>({side:"B",piece:"pawnsB",from,to,captured:null}),wait={side:"W",kind:"wait"};
  const first=move([35,80],[35,79]),rules={confinement:true};
  assert.doesNotThrow(()=>strictReplay(template,{id:"permitted-arrival",status:"continued",witness:[first,wait]},null,rules));
  assert.doesNotThrow(()=>strictReplay(template,{id:"permitted-next-square",status:"continued",
    witness:[first,wait,move([35,79],[35,78]),wait]},null,rules));
  assert.doesNotThrow(()=>strictReplay(template,{id:"outside-exempt-squares",status:"failure",kind:"black-pawn-survived-entrance",
    witness:[first,wait,move([35,79],[35,78]),wait,move([35,78],[35,77]),wait]},null,rules));
  const other={...template,pieces:[[35,81,"pawnsB"],[3,3,"queensW"]]};
  assert.doesNotThrow(()=>strictReplay(other,{id:"different-original-pawn",status:"failure",kind:"black-pawn-survived-entrance",
    witness:[move([35,81],[35,80]),wait,first,wait]},null,rules));
  const recapturer={...template,pieces:[[36,79,"pawnsB"],[35,78,"knightsW"],[3,3,"queensW"]]};
  assert.doesNotThrow(()=>strictReplay(recapturer,{id:"other-owned-pawn-on78",status:"continued",
    witness:[{...move([36,79],[35,78]),captured:"knightsW"},wait]},null,rules));
});

test("the current inventory covers each authored release start once and every retained witness replays",async t=>{
  const report=decodeAuditReport(JSON.parse(await readFile(new URL("../../../src/data/white-queen-release-audit.json",import.meta.url))));
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const authored=whiteQueenReleaseArrangements(templates);
  assert.deepEqual(report.templates.map(row=>row.source),[...authored.keys()]);
  assert.match(report.collectionRuntime.fingerprint,/^[0-9a-f]{64}$/);
  assert.match(report.collectionRuntime.node,/^\d+\.\d+\.\d+/);
  assert.equal(report.retention.allUnresolved,false);assert.equal(report.retention.allPendingPositions,false);
  verifyReleaseRules(report);
  const rules={confinement:true,localActorsOnly:true,terminalKingPriority:true,guardPawnPush:true};
  const sampled=report.publication?.format==="compact-audit-publication/v1";
  const representedCount=(actual,expected,label)=>sampled?assert.ok(actual<=expected,`${label}: published examples cannot exceed the exact recorded total`):assert.equal(actual,expected,label);
  let unresolved=0,allUnresolved=0,examples=0,endpoints=0,candidates=0,pendingReplies=0,jzEmptyLiberations=0,checkedPawnPushes=0;
  for(const template of report.templates){
    const stats=new Map(template.coverage.arrangementCoverage.map(phase=>[phase.id,phase])),ids=new Set();
    assert.deepEqual([...stats.keys()],(authored.get(template.source)??[]).map(a=>a.id));
    assert.deepEqual(template.arrangements.map(a=>a.id),[...stats.keys()]);
    for(const item of template.cases){
      const {board}=deviationReplay({template,item},item.witness.length);examples++;
      assert.ok(!ids.has(item.id),`Duplicate example ${item.id}`);ids.add(item.id);
      const initial=deviationReplay({template,item},0).board;
      checkedPawnPushes+=strictReplay(template,item,template.arrangements.find(a=>a.id===item.arrangementId),rules);
      const identities=new Map([...initial].map(([at,piece])=>[at,`${piece}@${at}`]));
      const stateIdentity=`queensW@${item.stateQueenOrigin?.join()}`;
      let nonStateQueens=0,firstPawn=null;
      const scopedActors=new Set(item.interiorScope?.actors.map(a=>a.piece+"@"+a.start.join()));
      for(const [index,move]of item.witness.entries()){
        if(index)assert.notEqual(move.side,item.witness[index-1].side,`Nonalternating witness ${item.id}`);
        if(move.kind==="wait"||move.pass)continue;
        const actor=identities.get(move.from.join());
        assert.ok(actor,`Missing original actor ${item.id}`);
        if(firstPawn&&move.side==="B"&&item.interiorScope)assert.ok(scopedActors.has(actor),"Black moved an actor from outside the critical pawn's original interior");
        if(!firstPawn&&actor===stateIdentity&&move.captured==="pawnsB")firstPawn={square:move.to,ply:index+1};
        if(move.piece==="queensW"&&actor!==stateIdentity){
          assert.ok(actor.startsWith("queensW@"),`Endpoint is not an original queen ${item.id}`);
          nonStateQueens++;assert.equal(index,item.witness.length-1,`Play beyond the requested endpoint ${item.id}`);
        }
        identities.delete(move.from.join());identities.set(move.to.join(),actor);
      }
      if(firstPawn){
        assert.deepEqual(item.criticalPawn.square,firstPawn.square);
        assert.equal(item.criticalPawn.ply,firstPawn.ply);
        if(item.criticalPawn.areaId){
          assert.equal(item.interiorScope.strictOriginalActors,true);
          assert.equal(item.interiorScope.areaId,item.criticalPawn.areaId);
          const pawn=item.interiorScope.actors.find(actor=>actor.id===item.criticalPawn.actorId);
          assert.equal(pawn?.piece,"pawnsB");
          assert.deepEqual(pawn.origin,item.criticalPawn.origin);
        }
      }else assert.equal(item.criticalPawn,undefined);
      checkEndpointLabel(item,nonStateQueens);
      if(item.kind==="non-state-queen-liberated"){
        const at=item.liberation.from.join();
        assert.equal(identities.get(at),`queensW@${at}`,`Replacement queen labelled liberated ${item.id}`);
        if(template.source==="state_blocks/jz.txt"&&item.interiorScope?.areaId?.endsWith("/interior-5")&&item.liberation.captured===null)jzEmptyLiberations++;
      }
      if(item.status==="endpoint")endpoints++;
      if(item.arrangementId&&["inconclusive","context-required","choice-required","unsupported-policy"].includes(item.status))unresolved+=item.occurrences;
      assert.ok(item.witness.length<=(stats.get(item.arrangementId)?.effectiveOptions??report.options).maxPlies,`Ply limit ${item.id}`);
      if(item.pendingBlackReplyCursor){
        assert.equal(item.pendingRepliesTested,false);
        const all=scopedBlackReplies(board,item.bounds,{scope:item.interiorScope,history:item.witness,allowBlackPass:Boolean(item.allowBlackPass),registerQueens:!rules.localActorsOnly,
          protectedQueenOrigins:rules.localActorsOnly?localAuditSetup(item.pieces??template.pieces).protectedQueenOrigins:[]}),cursor=item.pendingBlackReplyCursor;
        assert.equal(all.length,cursor.total);assert.ok(cursor.offset>=0&&cursor.offset<=cursor.total);
        const moves=all.slice(cursor.offset);assert.deepEqual(moves[0],item.analysis.nextUntestedBlackReply);
        for(const move of moves){
          if(move.pass){assert.deepEqual(move,ABSTRACT_BLACK_PASS);pendingReplies++;continue;}
          assert.equal(board.get(move.from.join()),move.piece);assert.equal(board.get(move.to.join())??null,move.captured??null);
          assert.ok(finiteMoves(move.from,move.piece,board,item.bounds,true).has(move.to.join()),`Illegal untested reply ${item.id}`);
          pendingReplies++;
        }
      }
    }
    for(const phase of stats.values()){
      const areas=Object.values(phase.byReleaseInterior);
      for(const field of ["blackMoves","abstractBlackPasses"])assert.equal(areas.reduce((n,a)=>n+a[field],0),phase[field],phase.id);
      for(const field of ["outcomesByStatus","outcomesByKind"]){
        const counts={};
        for(const area of areas)for(const [kind,count] of Object.entries(area[field]))counts[kind]=(counts[kind]??0)+count;
        assert.deepEqual(counts,phase[field],phase.id);
      }
      const cases=template.cases.filter(item=>item.arrangementId===phase.id);
      representedCount(cases.filter(item=>item.status==="inconclusive").reduce((n,item)=>n+item.occurrences,0),phase.inconclusive,phase.id);
      if(phase.unresolved!==undefined)representedCount(cases.filter(item=>["inconclusive","context-required","choice-required","unsupported-policy"].includes(item.status)).reduce((n,item)=>n+item.occurrences,0),phase.unresolved,phase.id);
      for(const [status,count]of Object.entries(phase.outcomesByStatus??{}))representedCount(cases.filter(item=>item.status===status).reduce((n,item)=>n+item.occurrences,0),count,`${phase.id}/${status}`);
      representedCount(cases.filter(item=>item.kind==="pending-frontier").reduce((n,item)=>n+item.occurrences,0),phase.pendingPositions,phase.id);
      allUnresolved+=phase.unresolved??phase.inconclusive;
      if(phase.knownPendingReplies!==undefined)assert.ok(cases.reduce((n,item)=>n+(item.pendingBlackReplyCursor?item.pendingBlackReplyCursor.total-item.pendingBlackReplyCursor.offset:0),0)<=phase.knownPendingReplies);
      assert.equal(phase.depthCoverage.reduce((n,depth)=>n+depth.testedReplies,0),phase.blackMoves);
      assert.ok(phase.rootRepliesTested<=phase.rootRepliesTotal);
    }
    for(const arrangement of template.arrangements){
      if(!arrangement.candidateWhiteSequence)continue;
      const item={...arrangement,pieces:arrangement.context?.pieces,witness:arrangement.candidateWhiteSequence};
      deviationReplay({template,item},item.witness.length);candidates++;
      // White-only previews are proposed plans, not played adversarial lines
      // or certificates of current confinement. Actual witnesses above check
      // all current rules at setup and after every actual ply.
      strictReplay(template,item,arrangement);
      let queen=arrangement.stateQueenOrigin;
      for(const [index,move]of item.witness.entries())if(move.piece==="queensW"){
        if(move.from.join()===queen?.join())queen=move.to;
        else assert.equal(index,item.witness.length-1,"Candidate continues after its non-state queen endpoint");
      }
    }
  }
  representedCount(unresolved,report.summary.unresolved??report.summary.inconclusive,"All unresolved representatives");
  assert.equal(allUnresolved,report.summary.unresolved??report.summary.inconclusive,"Every phase remains in the exact aggregate inventory, including phases without a published witness");
  assert.equal(allUnresolved,report.summary.pendingPositions+report.summary.unresolvedBranchStops);
  assert.ok(jzEmptyLiberations>0,"The published JZ Interior 5 examples should include a queen newly able to move to an empty square");
  assert.ok(examples>0&&endpoints>0&&candidates>0);
  // These are artifact integrity checks. Reconstructing the displayed pending
  // replies does not add them to tested coverage or run their continuations.
  t.diagnostic(JSON.stringify({examples,endpoints,candidates,checkedPawnPushes,reconstructedUntestedReplies:pendingReplies,representedUnresolved:unresolved,allUnresolved,strictEveryPlyInvariants:true,recordedConfinementEveryPly:rules.confinement,localOnlyAttackerModel:Boolean(rules.localActorsOnly)}));
});

test("current evidence permits an off-turn target removed by White and rejects a surviving target after White waits",()=>{
  const template={source:"synthetic/turn-aware-evidence.txt",width:12,height:10,
    pieces:[[3,4,"rooksB"],[5,4,"pawnsW"],[5,6,"queensW"]],
    regions:{source:"synthetic/turn-aware-evidence.txt",bounds:{minX:0,minY:0,maxX:11,maxY:9},entryRays:[],corridors:new Set(),
      interiorAreas:[{id:"left",gateBishopGroups:[],runs:[[4,2,5]]},{id:"right",gateBishopGroups:[],runs:[[4,6,9]]}]}},rules={confinement:true};
  const black={side:"B",from:[3,4],to:[5,4],piece:"rooksB",captured:"pawnsW"};
  const white={side:"W",from:[5,6],to:[5,4],piece:"queensW",captured:"rooksB"};
  assert.doesNotThrow(()=>strictReplay(template,{id:"off-turn-captured",status:"endpoint",witness:[black,white]},null,rules));
  const waiting={id:"off-turn-survives",status:"failure",kind:"black-piece-can-reach-other-interior",witness:[black,{side:"W",kind:"wait"}]};
  assert.doesNotThrow(()=>strictReplay(template,waiting,null,rules));
  assert.throws(()=>strictReplay(template,{...waiting,status:"continued"},null,rules),/nonfailure witness/);
  const initiallyOpen={...template,pieces:[[5,4,"rooksB"],[5,6,"queensW"]]};
  const immediate={id:"white-to-move-initial-target",status:"endpoint",witness:[white]};
  assert.doesNotThrow(()=>strictReplay(initiallyOpen,immediate,null,rules),"A release phase begins with White's prescribed turn.");
});
