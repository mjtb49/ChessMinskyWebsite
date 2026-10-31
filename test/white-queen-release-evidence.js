import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {deviationReplay} from "../dist/black-deviation-review.js";
import {finiteMoves,finiteBlackReplies} from "../dist/finite-review-board.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove} from "../dist/release-invariants.js";
import {authoredGateBishopGroups} from "../dist/white-strategy.js";

function strictReplay(template,item,arrangement){
  const context=arrangement?.context,originalPieces=item.pieces??context?.pieces??template.pieces;
  const groups=context?.parts?context.parts.flatMap(part=>authoredGateBishopGroups(part.source).map(group=>group.map(([x,y])=>[x+part.offset[0],y+part.offset[1]]))):template.gateBishopGroups??authoredGateBishopGroups(template.source);
  const baseline=compileReleaseInvariants(template,{initialBoard:new Map(originalPieces.map(([x,y,p])=>[`${x},${y}`,p])),gateBishopGroups:groups});
  let board=deviationReplay({template,item},0).board;
  const actorLocations=releaseInvariantActorLocations(board,{baseline}),history=[];
  const validate=(checked,ply)=>{
    if(checked.ok)return;
    assert.equal(item.status,"failure",`Strict invariant violation in a nonfailure witness ${item.id} at ply ${ply}`);
    assert.equal(ply,item.witness.length,`Witness continues after its first forbidden mobility/identity state ${item.id}`);
    assert.ok(checked.violations.some(v=>v.kind===item.kind),`Reported failure does not identify the strict violation ${item.id}`);
  };
  validate(checkReleaseInvariants(board,{baseline,actorLocations,history}),0);
  for(const [index,move]of item.witness.entries()){
    const checked=checkReleaseMove(board,move,{baseline,actorLocations,history});
    assert.ok(!checked.violations.some(v=>v.kind==="defended-gate-bishop-capture"),`A forbidden defended gate capture was actually played ${item.id}`);
    validate(checked,index+1);
    board=new Map(board);board.delete(move.from.join());board.set(move.to.join(),move.piece);history.push(move);
  }
  if(item.kind==="defended-gate-bishop-capture"){
    assert.equal(item.proposedMovePlayed,false);assert.ok(item.proposedMove);
    assert.ok(checkReleaseMove(board,item.proposedMove,{baseline,actorLocations,history}).violations.some(v=>v.kind===item.kind),`Rejected capture is no longer demonstrably defended ${item.id}`);
  }
}

function checkEndpointLabel(item,nonStateQueens){
  // Reaching the requested queen move does not certify confinement when a
  // Black survivor still needs adjoining geometry, or when that very White
  // move violates an invariant. Such witnesses stop there without a pass.
  const uncertainConfinement=item.status==="inconclusive"&&item.kind==="adjoining-context-required"
    &&["assembly-context","white-response-confinement"].includes(item.analysis?.stage);
  const failedConfinement=item.status==="failure"&&["white-response-invariants","white-response-confinement"].includes(item.analysis?.stage);
  if(uncertainConfinement||failedConfinement)assert.ok(nonStateQueens<=1,`Multiple queen endpoints before unresolved confinement ${item.id}`);
  else assert.equal(nonStateQueens,item.status==="endpoint"?1:0,`Wrong endpoint label ${item.id}`);
}

test("strict evidence replay distinguishes an observed invariant failure from an unsafe claimed endpoint",()=>{
  const template={source:"synthetic/invariant.txt",width:9,height:9,pieces:[[2,2,"rooksB"],[1,2,"pawnsB"],[3,2,"pawnsB"],[2,1,"pawnsB"],[2,3,"pawnsB"],[5,2,"queensW"]]};
  const item={id:"strict-example",setup:[],status:"failure",kind:"initially-immobile-black-piece-mobile",witness:[{from:[5,2],to:[3,2],piece:"queensW",captured:"pawnsB",side:"W"}]};
  assert.doesNotThrow(()=>strictReplay(template,item));
  assert.throws(()=>strictReplay(template,{...item,status:"endpoint"}),/nonfailure witness/);
  assert.doesNotThrow(()=>strictReplay(template,{...item,setup:[["3,2",null]],witness:[]}));
  assert.doesNotThrow(()=>checkEndpointLabel({id:"boundary",status:"inconclusive",kind:"adjoining-context-required",analysis:{stage:"assembly-context"}},1));
  assert.throws(()=>checkEndpointLabel({id:"unsupported",status:"inconclusive",kind:"unsupported-white-continuation"},1),/Wrong endpoint label/);
});

test("every retained release witness and candidate replays legally to its stated endpoint or limitation",async t=>{
  const report=JSON.parse(await readFile(new URL("../dist/data/white-queen-release-audit.json",import.meta.url)));
  assert.equal(report.retention.allUnresolved,false);assert.equal(report.retention.allPendingPositions,false);
  const strict=report.invariants?.version===1;
  if(strict){assert.equal(report.invariants.originalBlackImmobility,true);assert.equal(report.invariants.defendedGateBishopCaptureForbidden,true);assert.equal(report.invariants.checkedAfterEveryPly,true);}
  let unresolved=0,examples=0,endpoints=0,candidates=0,pendingReplies=0;
  for(const template of report.templates){
    const stats=new Map(template.coverage.arrangementCoverage.map(phase=>[phase.id,phase])),ids=new Set();
    for(const item of template.cases){
      const {board}=deviationReplay({template,item},item.witness.length);examples++;
      assert.ok(!ids.has(item.id),`Duplicate example ${item.id}`);ids.add(item.id);
      const initial=deviationReplay({template,item},0).board;
      if(strict)strictReplay(template,item,template.arrangements.find(a=>a.id===item.arrangementId));
      const identities=new Map([...initial].map(([at,piece])=>[at,`${piece}@${at}`]));
      const stateIdentity=`queensW@${item.stateQueenOrigin?.join()}`;
      let nonStateQueens=0;
      for(const [index,move]of item.witness.entries()){
        if(index)assert.notEqual(move.side,item.witness[index-1].side,`Nonalternating witness ${item.id}`);
        const actor=identities.get(move.from.join());
        assert.ok(actor,`Missing original actor ${item.id}`);
        if(move.piece==="queensW"&&actor!==stateIdentity){
          assert.ok(actor.startsWith("queensW@"),`Endpoint is not an original queen ${item.id}`);
          nonStateQueens++;assert.equal(index,item.witness.length-1,`Play beyond the requested endpoint ${item.id}`);
        }
        identities.delete(move.from.join());identities.set(move.to.join(),actor);
      }
      checkEndpointLabel(item,nonStateQueens);
      if(item.status==="endpoint")endpoints++;
      if(item.status==="inconclusive")unresolved+=item.occurrences;
      assert.ok(item.witness.length<=(stats.get(item.arrangementId)?.effectiveOptions??report.options).maxPlies,`Ply limit ${item.id}`);
      if(item.pendingBlackReplyCursor){
        assert.equal(item.pendingRepliesTested,false);
        const all=finiteBlackReplies(board,item.bounds),cursor=item.pendingBlackReplyCursor;
        assert.equal(all.length,cursor.total);assert.ok(cursor.offset>=0&&cursor.offset<=cursor.total);
        const moves=all.slice(cursor.offset);assert.deepEqual(moves[0],item.analysis.nextUntestedBlackReply);
        for(const move of moves){
          assert.equal(board.get(move.from.join()),move.piece);assert.equal(board.get(move.to.join())??null,move.captured??null);
          assert.ok(finiteMoves(move.from,move.piece,board,item.bounds,true).has(move.to.join()),`Illegal untested reply ${item.id}`);
          pendingReplies++;
        }
      }
    }
    for(const phase of stats.values()){
      const cases=template.cases.filter(item=>item.arrangementId===phase.id);
      assert.equal(cases.filter(item=>item.status==="inconclusive").reduce((n,item)=>n+item.occurrences,0),phase.inconclusive);
      assert.equal(cases.filter(item=>item.kind==="pending-frontier").reduce((n,item)=>n+item.occurrences,0),phase.pendingPositions);
      if(phase.knownPendingReplies!==undefined)assert.ok(cases.reduce((n,item)=>n+(item.pendingBlackReplyCursor?item.pendingBlackReplyCursor.total-item.pendingBlackReplyCursor.offset:0),0)<=phase.knownPendingReplies);
      assert.equal(phase.depthCoverage.reduce((n,depth)=>n+depth.testedReplies,0),phase.blackMoves);
      assert.ok(phase.rootRepliesTested<=phase.rootRepliesTotal);
    }
    for(const arrangement of template.arrangements){
      if(!arrangement.candidateWhiteSequence)continue;
      const item={...arrangement,pieces:arrangement.context?.pieces,witness:arrangement.candidateWhiteSequence};
      deviationReplay({template,item},item.witness.length);candidates++;
      if(strict)strictReplay(template,item,arrangement);
      let queen=arrangement.stateQueenOrigin;
      for(const [index,move]of item.witness.entries())if(move.piece==="queensW"){
        if(move.from.join()===queen?.join())queen=move.to;
        else assert.equal(index,item.witness.length-1,"Candidate continues after its non-state queen endpoint");
      }
    }
  }
  assert.equal(unresolved,report.summary.inconclusive);
  assert.equal(unresolved,report.summary.pendingPositions+report.summary.unresolvedBranchStops);
  assert.ok(examples>0&&endpoints>0&&candidates>0);
  // These are artifact integrity checks. Reconstructing the displayed pending
  // replies does not add them to tested coverage or run their continuations.
  t.diagnostic(JSON.stringify({examples,endpoints,candidates,reconstructedUntestedReplies:pendingReplies,unresolved,strictEveryPlyInvariants:strict}));
});
