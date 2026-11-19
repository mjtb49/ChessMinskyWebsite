import {currentBlackComponentCriteriaMetadata,hasLocalAuditAttackerModel} from "../dist/black-component-criteria.js";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {decodeAuditReport,hasRecordedBlackComponentCriteria} from "../dist/audit-report-view.js";
import {localAuditSetup} from "../dist/interior-analysis.js";
import {SparseGame} from "../dist/game.js";
import {PositionStore} from "../dist/position-store.js";
import {WhiteStrategy,compileWhiteCapturePolicy,chooseWhiteCapture,authoredGateBishopGroups,WHITE_CAPTURE_POLICY_VERSION} from "../dist/white-strategy.js";
import {registerQueenBudget} from "../dist/black-deviation-regions.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants} from "../dist/release-invariants.js";
import {checkRecordedReleaseMove} from "../tools/replay-audit-capture.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement} from "../dist/black-component-confinement.js";

const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));

test("a real HALT rook19 setup retains original rook20 identity in the standard audit",async()=>{
  const {auditBlackDeviation}=await import("../dist/black-deviation-audit.js");
  const {BlackDeviationSession}=await import("../dist/black-deviation-session.js");
  const template=templates.find(t=>t.source==="state_caps/halt_state_top.txt"),arrangement={id:"rook-shuffled-side-open",
    setup:[["25,20",null],["25,19","rooksB"],["25,18","kingsB"],["24,19",null]]};
  // Removing this adjacent pawn is a conditional setup, not a claim that the
  // original chamber reaches it. Availability is permitted for the HALT rook;
  // an actual move out of the pair must still identify original rook25,20.
  const row=auditBlackDeviation(template,[arrangement],{maxQueens:0,maxPlies:2,maxNodes:200,maxEdges:500,maxFrontier:200,maxCases:100,probeLimit:100});
  assert.equal(row.coverage.setupFailures,0);
  const rookProbes=row.probes.filter(item=>item.witness[0]?.piece==="rooksB");
  const back=rookProbes.find(item=>item.witness[0].to.join(",")==="25,20");assert.ok(back);assert.notEqual(back.status,"failure");
  const outside=rookProbes.find(item=>item.witness[0].to.join(",")==="24,19");assert.ok(outside);assert.equal(outside.kind,"halt-rook-left-shuffle");
  assert.deepEqual(outside.analysis.violations[0].origin,[25,20]);assert.deepEqual(outside.analysis.violations[0].from,[25,19]);
  const session=new BlackDeviationSession({template,arrangement,queenBudget:0});assert.equal(session.releaseStopped,false);
  assert.equal(session.play([25,19],[25,20]).ok,true);assert.equal(session.releaseStopped,false);session.undo();
  assert.equal(session.play([25,19],[24,19]).ok,true);assert.equal(session.releaseStopped,true);
  assert.deepEqual(session.releaseStatus.analysis.violations[0].origin,[25,20]);
  assert.equal(session.releaseStatus.analysis.violations[0].kind,outside.kind);
});

function localGame(source,setup=[],markers={}) {
  const original=templates.find(t=>t.source===source),base=new Map(original.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  for(const [at,piece]of setup)if(piece===null)base.delete(at);else base.set(at,piece);
  const template={...original,pieces:[...base].map(([at,piece])=>[...at.split(",").map(Number),piece])};
  const manifest={bounds:{minX:0,minY:0,maxX:template.width-1,maxY:template.height-1},chunkSize:512,
    chunks:{"0,0":{file:"memory"}},maxComponentWidth:template.width,maxComponentHeight:template.height,lines:[],states:[],fiftyMoveRule:false,markers,
    kings:{white:template.pieces.filter(p=>p[2]==="kingsW").map(p=>p.slice(0,2)),black:template.pieces.filter(p=>p[2]==="kingsB").map(p=>p.slice(0,2))}};
  const store=new PositionStore(manifest,[template],"",{"0,0":[[0,0,0,0]]}),game=new SparseGame(store);game.turn="B";
  return {base,template,game,strategy:new WhiteStrategy(store)};
}

test("the actual Black-input reduction is stopped by its surviving displaced queen in live and offline policy",async()=>{
  const {game,template,strategy}=localGame("state_blocks/black_input_gate.txt",[["35,48","queensB"]]);
  const policy=compileWhiteCapturePolicy(template);
  for(const [from,to,guardian,original]of [
    [[35,80],[35,79],[36,78],[36,78]],
    [[37,80],[38,79],[38,78],[38,78]],
    [[36,79],[36,78],[37,77],[37,77]],
    [[35,48],[35,79],[36,78],[37,77]],
  ]) {
    assert.equal((await game.move(from,to)).ok,true);
    const reply=await strategy.propose(game);assert.equal(reply.ok,true,reply.reason);
    assert.deepEqual(reply.from,guardian);assert.deepEqual(reply.actorOrigin,original);
    const board=new Map(game.store.visiblePieces(game.store.manifest.bounds,game.removed,game.dynamic).pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
    const offline=chooseWhiteCapture(board,game.history.at(-1),policy,{history:game.history});
    assert.deepEqual(offline.from,guardian);assert.deepEqual(offline.actorOrigin,original);
    assert.equal((await strategy.play(game,reply)).ok,true);
  }
  assert.equal(await game.pieceAt(35,79),"queensW");
  assert.equal((await game.move([35,79],[34,79])).ok,false,"The Black queen was captured before it could enter the interior");
});

test("the actual HALT state queen continues from its captured pawn and legally takes the king",async()=>{
  const {game,strategy}=localGame("state_caps/halt_state_top.txt",[["24,16","queensW"],["25,19",null],["25,18","kingsB"]],{whiteQueenStart:[24,16]});
  assert.equal((await game.move([25,18],[25,19])).ok,true);
  let reply=await strategy.propose(game);assert.equal(reply.ok,true,reply.reason);
  assert.equal(reply.role,"halt-continuation");assert.deepEqual(reply.from,[24,16]);assert.deepEqual(reply.to,[25,15]);assert.equal(reply.captured,null);
  assert.equal((await strategy.play(game,reply)).ok,true);
  assert.equal((await game.move([25,19],[25,18])).ok,true);
  reply=await strategy.propose(game);assert.equal(reply.ok,true,reply.reason);
  assert.equal(reply.captured,"kingsB");assert.deepEqual(reply.actorOrigin,[24,16]);
  assert.equal((await strategy.play(game,reply)).ok,true);
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
});

function crossingGame() {
  const template=templates.find(t=>t.source==="transitions/crossing.txt");
  const origin=[127,-128],size=512,chunk="0,-1";
  const manifest={bounds:{minX:origin[0],minY:origin[1],maxX:origin[0]+template.width,maxY:origin[1]+template.height},
    chunkSize:size,chunks:{[chunk]:{file:"in-memory"}},maxComponentWidth:template.width,maxComponentHeight:template.height,
    lines:[],kings:{white:[],black:[]},markers:{},fiftyMoveRule:false};
  const store=new PositionStore(manifest,[template],"",{[chunk]:[[0,0,...origin]]});
  const game=new SparseGame(store);game.turn="B";
  return {game,strategy:new WhiteStrategy(store),point:([x,y])=>[x+origin[0],y+origin[1]]};
}

for(const [to,guardian,piece] of [
  [[22,24],[22,25],"queensW"],
])test(`crossing rook deviation to ${to} has its manuscript recapture in a translated live component`,async()=>{
  const {game,strategy,point}=crossingGame();
  assert.equal((await game.move(point([22,23]),point(to))).ok,true);
  const proposal=await strategy.propose(game);
  assert.equal(proposal.ok,true,proposal.reason);assert.deepEqual(proposal.from,point(guardian));
  assert.equal(proposal.piece,piece);assert.equal(proposal.captured,"rooksB");
  assert.equal((await strategy.play(game,proposal)).ok,true);
  assert.equal(await game.pieceAt(...point(to)),piece);
  assert.equal(game.history.length,2);
  game.undo();game.undo();
  assert.equal(await game.pieceAt(...point([22,23])),"rooksB");
  assert.equal(await game.pieceAt(...point(guardian)),piece);
});

for(const [to,stationaryPawn] of [[[23,23],[24,22]],[[21,23],[20,22]]])
test(`Crossing rook deviation to ${to} never draws the excluded pawn off ${stationaryPawn}`,async()=>{
  const {game,strategy,point}=crossingGame();
  assert.equal((await game.move(point([22,23]),point(to))).ok,true);
  const proposal=await strategy.propose(game);
  assert.equal(proposal.ok,false,"The authored exception forbids the otherwise legal pawn capture");
  assert.equal(await game.pieceAt(...point(stationaryPawn)),"pawnsW");
  assert.equal(await game.pieceAt(...point(to)),"rooksB");assert.equal(game.history.length,1);
});

test("crossing rook's harmless internal retreat is unsupported rather than an invented White move",async()=>{
  const {game,strategy,point}=crossingGame();
  assert.equal((await game.move(point([22,23]),point([22,22]))).ok,true);
  const before=game.snapshot(),proposal=await strategy.propose(game);
  assert.equal(proposal.ok,false);assert.deepEqual(game.snapshot(),before);
  assert.equal(game.history.length,1);
});

const invariantStages=new Set(["setup-invariants","black-response-invariants","white-response-invariants","white-capture-invariants"]);
const sameSquare=(a,b)=>a?.join()===b?.join();
function assertRecordedInvariant(check,witness,stage,label){
  assert.equal(check.ok,false,`${label}: the recorded invariant failure must be reproducible`);
  const certain=check.violations.filter(v=>!v.requiresAdjoiningGeometry);
  assert.equal(witness.status,certain.length?"failure":"context-required",`${label}: definite and conditional violations need distinct outcomes`);
  if(witness.kind==="halt-king-left-shuffle"&&!witness.analysis){
    assert.equal(stage,"white-response-invariants");assert.ok(check.violations.some(v=>v.kind===witness.kind&&sameSquare(v.from,witness.survivor)));return;
  }
  assert.equal(witness.analysis?.stage,stage,`${label}: the first failing stage must match the saved evidence`);
  if(certain.length)assert.ok(certain.some(v=>v.kind===witness.kind),`${label}: the saved outcome kind must match the actual violation`);
  else assert.equal(witness.kind,"black-component-confinement-context-required");
  assert.ok(witness.analysis.violations.length,`${label}: invariant failures need an inspectable actor witness`);
  const positionMatches=(actual,recorded)=>{
    if(["initially-immobile-black-piece-moved","halt-rook-left-shuffle"].includes(recorded.kind)&&recorded.to){
      // The incremental producer records the forbidden move's from/to; the
      // independent actor scan reports the actor's resulting location in from.
      // Validate both against the actual final ply instead of conflating them.
      const move=witness.witness.at(-1);
      return move?.piece===recorded.piece&&sameSquare(move.from,recorded.from)&&sameSquare(move.to,recorded.to)
        &&sameSquare(actual.from,recorded.to);
    }
    return (!recorded.from||sameSquare(actual.from,recorded.from))
      &&(!recorded.to||sameSquare(actual.to,recorded.to)||actual.destinations?.some(to=>sameSquare(to,recorded.to)));
  };
  for(const recorded of witness.analysis.violations)assert.ok(check.violations.some(actual=>actual.kind===recorded.kind&&actual.piece===recorded.piece
    &&(!recorded.origin||sameSquare(actual.origin,recorded.origin))&&positionMatches(actual,recorded)
    &&(!recorded.owner||["source","minX","maxX","minY","maxY"].every(field=>actual.owner?.[field]===recorded.owner[field]))
    &&Boolean(actual.requiresAdjoiningGeometry)===Boolean(recorded.requiresAdjoiningGeometry)
    &&(!recorded.defenders||recorded.defenders.every(defender=>actual.defenders?.some(candidate=>candidate.piece===defender.piece&&sameSquare(candidate.from,defender.from))))),
    `${label}: the recorded actor, destination and defenders must be present in the full replay check`);
}

for(const artifact of ["black-deviation-audit.json","black-deviation-deep-audit.json"])
test(`every saved deviation witness in ${artifact} replays legally and current standard evidence preserves its strict invariants`,async t=>{
  const report=decodeAuditReport(JSON.parse(await readFile(new URL(`../dist/data/${artifact}`,import.meta.url))));
  // The archive is historical evidence. Never impose the later capture policy
  // on it or run a search to replace it. Old standard files remain replayable
  // while a new collector is running; the explicit marker enables strict replay.
  const reviewedPolicy=report.whitePolicyVersion>=6&&report.whitePolicyVersion<=14;
  const strict=artifact==="black-deviation-audit.json"&&reviewedPolicy&&[6,7,8,9,10].includes(report.invariants?.version),baselines=new Map(),localOnly=report.invariants?.version>=8;
  assert.ok(report.whitePolicyVersion<=WHITE_CAPTURE_POLICY_VERSION,"Future policy evidence needs an explicitly updated replay checker");
  assert.ok((report.invariants?.version??0)<=10,"Future confinement evidence needs an explicitly updated replay checker");
  if(localOnly)assert.ok(hasLocalAuditAttackerModel(report.attackerModel),"Current local evidence declares the absence of register queens");
  if(strict){assert.ok([6,7,8,9,10].includes(report.invariants?.version),"Strict evidence must include a reviewed confinement marker");
    for(const field of ["originalBlackImmobility","defendedGateBishopCaptureForbidden","checkedAfterEveryPly"])assert.equal(report.invariants[field],true);
    const current=currentBlackComponentCriteriaMetadata();
    if(report.invariants.version===6)assert.deepEqual(report.invariants.interiors,{partitionVersion:1,
      criterion:"any-legal-target-in-another-original-interior-forbidden",ownership:"original-actor",registerQueens:"exempt"});
    const historicalPartition=report.invariants.version===7&&report.invariants.interiors?.partitionVersion===1;
    if(historicalPartition)assert.deepEqual(report.invariants.interiors,{...current.interiors,partitionVersion:1},
      "Historical v7 partition-1 evidence keeps its recorded geometry and turn-aware targets");
    assert.ok(hasRecordedBlackComponentCriteria(report.invariants),
      "Strict confinement metadata must declare the identity/source exemptions and pawn top/bottom rule");}
  let replayed=0,strictPlies=0,strictFailures=0,rejectedCandidates=0;
  for(const component of report.templates)for(const witness of component.cases) {
    const context=witness.contextId?component.contexts?.find(context=>context.id===witness.contextId):null;
    if(witness.contextId)assert.ok(context,`${component.source}: missing joined boundary context ${witness.contextId}`);
    const original=localOnly?localAuditSetup(context?.pieces??component.pieces).originalBoard:new Map((context?.pieces??component.pieces).map(([x,y,piece])=>[`${x},${y}`,piece])),base=new Map(original);
    for(const [key,piece] of witness.setup??[])if(piece===null)base.delete(key);else base.set(key,piece);
    for(const [x,y,piece] of witness.attackers??[])base.set(`${x},${y}`,piece);
    const residentQueens=[...base.values()].filter(piece=>piece==="queensB").length;
    const queenBudget=registerQueenBudget(component);
    assert.ok(residentQueens<=queenBudget,`${component.source}: resident queen budget`);
    const game=new SparseGame({manifest:{bounds:witness.bounds,kings:{white:[],black:[]}},
      staticPieceAt:async(x,y)=>base.get(`${x},${y}`)??null});
    game.turn="B";let deployed=0,stateQueenAt=witness.stateQueenOrigin??null;
    const strictBoard=strict?new Map(base):null,strictHistory=[];let invariantOptions=null,confinementBaseline=null,foundInvariantFailure=false;
    const fullCheck=({afterWhite=false,setup=false}={})=>{
      const original=checkReleaseInvariants(strictBoard,{...invariantOptions,history:strictHistory,allowPendingKingCapture:!afterWhite});
      const confined=checkBlackComponentConfinement(strictBoard,{baseline:confinementBaseline,history:strictHistory,allowPendingPawnCapture:!afterWhite,blackToMove:report.invariants.version===6||afterWhite});
      const violations=[...original.violations,...confined.violations.filter(v=>!setup||!v.requiresAdjoiningGeometry)];
      return {ok:violations.length===0,violations};
    };
    if(strict){const baselineKey=`${component.source}:${context?.id??"component"}`;
      if(!baselines.has(baselineKey)){const gateBishopGroups=context?.parts?
        context.parts.flatMap(part=>authoredGateBishopGroups(part.source).map(group=>group.map(at=>at.map((value,index)=>value+part.offset[index])))):
        component.gateBishopGroups??authoredGateBishopGroups(component.source);
        baselines.set(baselineKey,compileReleaseInvariants(component,{initialBoard:original,gateBishopGroups,parts:context?.parts}));}
      const baseline=baselines.get(baselineKey);invariantOptions={baseline,actorLocations:releaseInvariantActorLocations(strictBoard,{baseline})};
      confinementBaseline=compileBlackComponentConfinement(component,{board:strictBoard,parts:context?.parts,ownerBySquare:context?.blackActorOwners,
        originalActors:baseline.actors,actorLocations:invariantOptions.actorLocations,regions:component.regions,bounds:component.regions.bounds});
      const setup=fullCheck({afterWhite:true,setup:true});
      if(!setup.ok){assertRecordedInvariant(setup,witness,"setup-invariants",`${component.source}/${witness.id}`);
        assert.equal(witness.witness.length,0,"An invalid setup must stop before any probe is played");
        assert.equal(witness.proposedMove,undefined);foundInvariantFailure=true;strictFailures++;}
    }
    for(const [ply,move]of witness.witness.entries()) {
      const label=`${component.source} / ${witness.id} / ${move.side} ${move.from} -> ${move.to}`;
      if(strict)assert.equal(foundInvariantFailure,false,`${label}: play must stop at its first invariant failure`);
      assert.equal(game.turn,move.side,label);
      if(move.kind==="wait") {
        // Explicit local abstraction, not an asserted legal chess pass.
        assert.equal(move.side,"W",label);game.turn="B";
        if(strict){strictHistory.push(move);const after=fullCheck({afterWhite:true});
          if(!after.ok){assertRecordedInvariant(after,witness,"white-response-invariants",label);
            assert.equal(ply,witness.witness.length-1,`${label}: a failed mandatory recapture cannot be carried into another turn`);
            foundInvariantFailure=true;strictFailures++;}}
        continue;
      }
      if(move.pass||move.kind==="pass") {
        assert.equal(move.side,"B",label);assert.equal(move.pass,true,label);assert.equal(move.kind,"pass",label);
        for(const field of ["from","to","captured"])assert.ok(!move[field],`${label}: an abstract pass cannot change the board`);
        game.turn="W";
        if(strict){strictHistory.push(move);strictPlies++;const after=fullCheck();
          if(!after.ok){assertRecordedInvariant(after,witness,"black-response-invariants",label);
            assert.equal(ply,witness.witness.length-1,`${label}: no abstract turn may hide an invariant failure`);
            foundInvariantFailure=true;strictFailures++;}}
        continue;
      }
      if(move.deploy) {
        assert.equal(move.side,"B",label);assert.equal(move.piece,"queensB",label);
        assert.equal(await game.pieceAt(...move.from),null,label);
        game.dynamic.set(move.from.join(","),"queensB");deployed++;
        if(strict)strictBoard.set(move.from.join(","),"queensB");
        assert.ok(residentQueens+deployed<=queenBudget,label);
      }
      assert.equal(await game.pieceAt(...move.from),move.piece,label);
      assert.equal(await game.pieceAt(...move.to),move.captured??null,label);
      if(strict&&move.side==="W")assert.equal(checkRecordedReleaseMove(strictBoard,move,{...invariantOptions,history:strictHistory,stateQueen:stateQueenAt},report.whitePolicyVersion).ok,true,
        `${label}: an unsafe White candidate must be recorded as rejected, never included among played plies`);
      const stateQueenMoved=stateQueenAt?.join()===move.from.join();
      const result=await game.move(move.from,move.to);
      assert.equal(result.ok,true,`${label}: ${result.message}`);
      if(strict){strictBoard.delete(move.from.join(","));strictBoard.set(move.to.join(","),move.piece);strictHistory.push(move);strictPlies++;
        // The producer uses changed-square dependencies. This independent full
        // actor scan checks that no first release or captured/replaced identity
        // was missed by that incremental optimization.
        const after=fullCheck({afterWhite:move.side==="W"});
        if(!after.ok){assertRecordedInvariant(after,witness,move.side==="B"?"black-response-invariants":"white-response-invariants",label);
          assert.equal(ply,witness.witness.length-1,`${label}: no White wait or later move may hide this first failure`);
          foundInvariantFailure=true;strictFailures++;}}
      if(move.side==="W"&&!move.captured) {
        assert.equal(component.source,"state_caps/halt_state_top.txt",label);
        assert.equal(move.role,"halt-continuation",label);
        assert.deepEqual(move.from,[24,16],label);assert.deepEqual(move.to,[25,15],label);
        assert.equal(stateQueenMoved,true,label);
        assert.deepEqual(move.actorOrigin,witness.stateQueenOrigin,label);
        assert.equal(base.get(witness.stateQueenOrigin.join()),"queensW",label);
      } else if(move.side==="W")assert.ok(move.captured.endsWith("B"),label);
      if(stateQueenMoved)stateQueenAt=move.to;
      else if(stateQueenAt?.join()===move.to.join())stateQueenAt=null;
    }
    if(strict&&witness.proposedMovePlayed===false){const proposed=witness.proposedMove,label=`${component.source}/${witness.id}: unplayed White candidate`;
      assert.equal(foundInvariantFailure,false,`${label}: a candidate cannot follow an earlier actual invariant failure`);
      assert.ok(proposed);assert.equal(proposed.piece?.endsWith("W"),true);assert.equal(witness.witness.at(-1)?.side,"B");
      assert.equal(await game.pieceAt(...proposed.from),proposed.piece,label);assert.equal(await game.pieceAt(...proposed.to),proposed.captured??null,label);
      assert.equal(await game.validatePattern(proposed.piece,proposed.from,proposed.to,proposed.captured??null),true,label);
      const before=new Map(strictBoard),rejected=checkRecordedReleaseMove(strictBoard,proposed,{...invariantOptions,history:strictHistory,stateQueen:stateQueenAt},report.whitePolicyVersion);
      const stage=rejected.violations.some(v=>v.kind==="defended-gate-bishop-capture")?"white-capture-invariants":"white-response-invariants";
      assertRecordedInvariant(rejected,witness,stage,label);assert.deepEqual(strictBoard,before,"Checking a rejected move must leave the replay position unchanged");
      foundInvariantFailure=true;strictFailures++;rejectedCandidates++;
    }
    if(strict)assert.equal(foundInvariantFailure,invariantStages.has(witness.analysis?.stage)||witness.kind==="halt-king-left-shuffle",
      `${component.source}/${witness.id}: saved invariant failures must match the first actual or rejected-candidate violation`);
    if(witness.survivor)assert.ok((await game.pieceAt(...witness.survivor))?.endsWith("B"),witness.id);
    if(witness.kind==="pawn-bottom-escape"){
      assert.equal(witness.survivor[1],witness.bottomRow,witness.id);
      assert.equal(witness.bottomRow,witness.pawnOwner.minY,witness.id);
      assert.equal(await game.pieceAt(...witness.survivor),"pawnsB",witness.id);
    }
    if(/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(component.source))assert.notEqual(witness.kind,"surviving-interior-queen","Permitted pipe entries must continue");
    if(witness.terminal)assert.deepEqual(game.outcome,{result:"win",winner:witness.winner,reason:"king-capture"},
      `${component.source} / ${witness.id}: the saved terminal capture must actually finish the game`);
    replayed++;
  }
  assert.ok(replayed>0,"The report must contain actual inspectable witness sequences");
  t.diagnostic(strict?`Strict replay under recorded criteria v${report.invariants.version} (${localOnly?"current local attacker model":"historical queen-inclusive model"}): ${strictPlies} actual plies, ${strictFailures} matched invariant/confinement stops, ${rejectedCandidates} unplayed rejected candidates; White waits also settle mandatory captures.`:
    `Historical legality replay only; artifact capture policy ${report.whitePolicyVersion} predates current policy ${WHITE_CAPTURE_POLICY_VERSION}.`);
  if(artifact.includes("deep")){
    assert.equal(report.templates.length,4);
    const seeded=report.templates.flatMap(t=>t.coverage.arrangementCoverage.filter(a=>a.seedBlackTurns>0));
    assert.equal(seeded.length,2);assert.deepEqual(seeded.map(a=>a.seedBlackTurns).sort((a,b)=>a-b),[17,23]);
    assert.ok(seeded.every(a=>a.depthReached>a.seedBlackTurns&&a.continuationEdges>0),"Both formerly terminal entries receive actual continuation searches");
    const pending=report.templates.flatMap(t=>t.cases.filter(c=>c.kind==="pending-frontier"));
    assert.equal(pending.length,6);assert.ok(pending.every(c=>c.depth>=40));
    assert.ok(pending.filter(c=>c.arrangementId==="prior-interior-entry").every(c=>c.depth>=100),"Deep seeded follow-through is directly inspectable and independently replayed");
  }
});

test("the larger JZ publication accounts for each ordinary central arrangement exactly once",async()=>{
  const load=async name=>decodeAuditReport(JSON.parse(await readFile(new URL("../dist/data/"+name+".json",import.meta.url))));
  const [base,followup]=await Promise.all([load("black-deviation-audit"),load("black-deviation-local-followup")]);
  assert.equal(followup.whitePolicyVersion,13,"The archived deeper roots used policy 13");
  assert.equal(followup.baseline.fullReportSha256,"d931bd8d5d29aeda0c3c4ec74b70b2c22fa3588660f8746b18740ddb4efc3426");
  assert.equal(base.whitePolicyVersion,WHITE_CAPTURE_POLICY_VERSION);
  const central=base.templates.find(row=>row.source==="state_blocks/jz.txt").coverage.arrangementCoverage
    .filter(row=>row.interiorAreaId==="state_blocks/jz.txt@0,0/interior-5");
  const ids=rows=>rows.map(row=>row.id).sort();
  assert.equal(central.length,16);
  assert.deepEqual(ids(followup.inventory),ids(central));
  assert.deepEqual(ids(followup.attempts),ids(central));
  let closed=0,failures=0,blackTurns=0,pending=0;
  for(const attempt of followup.attempts){
    const c=attempt.row.coverage,inventory=followup.inventory.find(row=>row.id===attempt.id);
    assert.equal(inventory.testedBlackTurns,c.blackMoves);
    assert.equal(inventory.pendingPositions,c.frontierRemaining);
    assert.match(attempt.collectionRuntimeFingerprint,/^[0-9a-f]{64}$/);
    assert.deepEqual(inventory.actualLimits,attempt.requestedOptions);
    if(c.searchComplete&&!c.failures){
      assert.equal(c.frontierRemaining+c.frontierDropped,0);
      closed++;
    }
    blackTurns+=c.blackMoves;failures+=c.failures;pending+=c.frontierRemaining;
  }
  assert.equal(followup.summary.closedVariants,closed);
  assert.equal(followup.summary.failures,failures);
  assert.equal(followup.summary.blackMoves,blackTurns);
  assert.equal(followup.summary.attemptPendingPositions,pending);
});

test("saved standard outcome totals count every probe and invalid setup independently of retained examples",async()=>{
  const report=decodeAuditReport(JSON.parse(await readFile(new URL("../dist/data/black-deviation-audit.json",import.meta.url))));
  assert.ok(report.whitePolicyVersion<=WHITE_CAPTURE_POLICY_VERSION,"Saved count accounting remains checkable while prior-policy evidence awaits refresh");
  const sum=counts=>Object.values(counts??{}).reduce((total,count)=>total+count,0),totals={};
  let blackMoves=0,setupFailures=0;
  for(const component of report.templates){
    const coverage=component.coverage,label=component.source;
    assert.ok(coverage.outcomesByStatus,`${label}: current reports need complete outcome totals`);
    for(const [status,count]of Object.entries(coverage.outcomesByStatus)){
      assert.ok(Number.isSafeInteger(count)&&count>=0,`${label}/${status}: outcome counts must be nonnegative integers`);
      totals[status]=(totals[status]??0)+count;
    }
    assert.equal(sum(coverage.outcomesByStatus),coverage.blackMoves+coverage.setupFailures,`${label}: one status per tested probe or invalid setup`);
    assert.equal(sum(coverage.outcomesByKind),coverage.blackMoves,`${label}: probe-kind totals independently reconcile with tested Black moves`);
    assert.equal(coverage.outcomesByStatus.failure??0,coverage.failures,`${label}: every actual/setup failure is counted`);
    assert.equal(sum(coverage.setupFailuresByKind),coverage.setupFailures,`${label}: invalid setups are not counted as played probes`);
    blackMoves+=coverage.blackMoves;setupFailures+=coverage.setupFailures;
  }
  assert.deepEqual(report.summary.outcomesByStatus,totals);
  assert.equal(report.summary.blackMoves,blackMoves);assert.equal(report.summary.setupFailures,setupFailures);
  assert.equal(sum(report.summary.outcomesByStatus),blackMoves+setupFailures);
  assert.equal(report.summary.outcomesByStatus.failure??0,report.summary.failures);
});
