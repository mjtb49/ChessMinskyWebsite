import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {SparseGame} from "../dist/game.js";
import {PositionStore} from "../dist/position-store.js";
import {WhiteStrategy,compileWhiteCapturePolicy,chooseWhiteCapture,authoredGateBishopGroups,WHITE_CAPTURE_POLICY_VERSION} from "../dist/white-strategy.js";
import {registerQueenBudget} from "../dist/black-deviation-regions.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove} from "../dist/release-invariants.js";

const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));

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
  assert.equal(witness.status,"failure",`${label}: an invariant violation cannot be called defended or inconclusive`);
  assert.equal(witness.analysis?.stage,stage,`${label}: the first failing stage must match the saved evidence`);
  assert.ok(check.violations.some(v=>v.kind===witness.kind),`${label}: the saved outcome kind must match the actual violation`);
  assert.ok(witness.analysis.violations.length,`${label}: invariant failures need an inspectable actor witness`);
  for(const recorded of witness.analysis.violations)assert.ok(check.violations.some(actual=>actual.kind===recorded.kind&&actual.piece===recorded.piece
    &&(!recorded.origin||sameSquare(actual.origin,recorded.origin))&&(!recorded.from||sameSquare(actual.from,recorded.from))
    &&(!recorded.to||sameSquare(actual.to,recorded.to)||actual.destinations?.some(to=>sameSquare(to,recorded.to)))
    &&(!recorded.defenders||recorded.defenders.every(defender=>actual.defenders?.some(candidate=>candidate.piece===defender.piece&&sameSquare(candidate.from,defender.from))))),
    `${label}: the recorded actor, destination and defenders must be present in the full replay check`);
}

for(const artifact of ["black-deviation-audit.json","black-deviation-deep-audit.json"])
test(`every saved deviation witness in ${artifact} replays legally and current standard evidence preserves its strict invariants`,async t=>{
  const report=JSON.parse(await readFile(new URL(`../dist/data/${artifact}`,import.meta.url)));
  // The archive is historical evidence. Never impose the later capture policy
  // on it or run a search to replace it. Old standard files remain replayable
  // while a new collector is running; the explicit marker enables strict replay.
  const strict=artifact==="black-deviation-audit.json"&&Boolean(report.invariants),baselines=new Map();
  if(strict){assert.equal(report.whitePolicyVersion,WHITE_CAPTURE_POLICY_VERSION);assert.equal(report.invariants.version,1);
    for(const field of ["originalBlackImmobility","defendedGateBishopCaptureForbidden","checkedAfterEveryPly"])assert.equal(report.invariants[field],true);}
  let replayed=0,strictPlies=0,strictFailures=0,rejectedCandidates=0;
  for(const component of report.templates)for(const witness of component.cases) {
    const context=witness.contextId?component.contexts?.find(context=>context.id===witness.contextId):null;
    if(witness.contextId)assert.ok(context,`${component.source}: missing joined boundary context ${witness.contextId}`);
    const original=new Map((context?.pieces??component.pieces).map(([x,y,piece])=>[`${x},${y}`,piece])),base=new Map(original);
    for(const [key,piece] of witness.setup??[])if(piece===null)base.delete(key);else base.set(key,piece);
    for(const [x,y,piece] of witness.attackers??[])base.set(`${x},${y}`,piece);
    const residentQueens=[...base.values()].filter(piece=>piece==="queensB").length;
    const queenBudget=registerQueenBudget(component);
    assert.ok(residentQueens<=queenBudget,`${component.source}: resident queen budget`);
    const game=new SparseGame({manifest:{bounds:witness.bounds,kings:{white:[],black:[]}},
      staticPieceAt:async(x,y)=>base.get(`${x},${y}`)??null});
    game.turn="B";let deployed=0,stateQueenAt=witness.stateQueenOrigin??null;
    const strictBoard=strict?new Map(base):null,strictHistory=[];let invariantOptions=null,foundInvariantFailure=false;
    if(strict){const baselineKey=`${component.source}:${context?.id??"component"}`;
      if(!baselines.has(baselineKey)){const gateBishopGroups=context?.parts?
        context.parts.flatMap(part=>authoredGateBishopGroups(part.source).map(group=>group.map(at=>at.map((value,index)=>value+part.offset[index])))):
        component.gateBishopGroups??authoredGateBishopGroups(component.source);
        baselines.set(baselineKey,compileReleaseInvariants(component,{initialBoard:original,gateBishopGroups}));}
      const baseline=baselines.get(baselineKey);invariantOptions={baseline,actorLocations:releaseInvariantActorLocations(strictBoard,{baseline})};
      const setup=checkReleaseInvariants(strictBoard,invariantOptions);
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
        assert.equal(move.side,"W",label);game.turn="B";continue;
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
      if(strict&&move.side==="W")assert.equal(checkReleaseMove(strictBoard,move,{...invariantOptions,history:strictHistory}).ok,true,
        `${label}: an unsafe White candidate must be recorded as rejected, never included among played plies`);
      const stateQueenMoved=stateQueenAt?.join()===move.from.join();
      const result=await game.move(move.from,move.to);
      assert.equal(result.ok,true,`${label}: ${result.message}`);
      if(strict){strictBoard.delete(move.from.join(","));strictBoard.set(move.to.join(","),move.piece);strictHistory.push(move);strictPlies++;
        // The producer uses changed-square dependencies. This independent full
        // actor scan checks that no first release or captured/replaced identity
        // was missed by that incremental optimization.
        const after=checkReleaseInvariants(strictBoard,{...invariantOptions,history:strictHistory});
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
      const before=new Map(strictBoard),rejected=checkReleaseMove(strictBoard,proposed,{...invariantOptions,history:strictHistory});
      const stage=rejected.violations.some(v=>v.kind==="defended-gate-bishop-capture")?"white-capture-invariants":"white-response-invariants";
      assertRecordedInvariant(rejected,witness,stage,label);assert.deepEqual(strictBoard,before,"Checking a rejected move must leave the replay position unchanged");
      foundInvariantFailure=true;strictFailures++;rejectedCandidates++;
    }
    if(strict)assert.equal(foundInvariantFailure,invariantStages.has(witness.analysis?.stage),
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
  t.diagnostic(strict?`Strict replay: ${strictPlies} actual plies, ${strictFailures} matched invariant failures, ${rejectedCandidates} unplayed rejected candidates.`:
    "Historical legality replay only; this artifact has no current-standard strict invariant marker.");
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
