import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {BLUE_ENTRANCE_EXEMPT_ACTORS,BLUE_ENTRANCE_EXEMPT_PAWN_SOURCES,
  currentBlackComponentCriteriaMetadata,hasCurrentBlackComponentCriteria} from "../dist/black-component-criteria.js";
import {compileBlackDeviationAudit} from "../dist/black-deviation-audit.js";
import {compileWhiteQueenReleaseAudit} from "../dist/white-queen-release-audit.js";
import {BLACK_INTERIOR_PARTITION_VERSION} from "../dist/black-interior-partition.js";
const {templates}=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url)));

test("both audit formats declare the same complete current source and identity criteria",()=>{
  const expected=currentBlackComponentCriteriaMetadata();
  assert.equal(expected.version,9);
  assert.deepEqual(expected.automatedAttackers,{version:1,registerQueens:"absent",queenDeployments:false,originalImmobileQueens:"preserved"});
  assert.deepEqual(expected.exposedEntrances,{version:1,requiredSequentialDefenders:5,transitions:"excluded",topStateCaps:"south-access-only",evaluation:"independent-original-geometry",
    preserveOriginalBlackImmobility:true,checkBlackBlockerReplies:true,excludeRegisterQueenReplies:true});
  assert.deepEqual(expected.interiors,{partitionVersion:BLACK_INTERIOR_PARTITION_VERSION,
    criterion:"black-turn-legal-target-in-another-original-interior-forbidden",
    actualCrossing:"forbidden-after-every-ply",actualOccupancy:"forbidden-after-every-ply",ownership:"original-actor",registerQueens:"exempt"});
  assert.deepEqual(expected.blueEntrances.exemptOriginalActors,[
    {source:"transitions/crossing.txt",piece:"rooksB",localOrigin:[22,23]},
    {source:"transitions/bishop_lock.txt",piece:"bishopsB",localOrigin:[5,9]},
  ]);
  assert.deepEqual(expected.blueEntrances.exemptPawnSources,[
    "misc/pipe_l_leak.txt","misc/pipe_l_no_leak.txt","misc/pipe_r_leak.txt","misc/pipe_r_no_leak.txt",
  ]);
  assert.deepEqual(expected.blueEntrances.exemptOriginalArrivals,[
    {source:"state_blocks/black_input_gate.txt",piece:"pawnsB",localOrigin:[35,80],localDestination:[35,79]},
  ]);
  assert.deepEqual(expected.blueEntrances.exemptPawnSquares,[{source:"state_blocks/black_input_gate.txt",localDestination:[35,78]}]);
  for(const report of [compileBlackDeviationAudit(templates,{},()=>{},{includeSource:()=>false}),
    compileWhiteQueenReleaseAudit(templates,{},()=>{},{includeSource:()=>false})]){
    assert.equal(report.whitePolicyVersion,9,"Original exposed categories persist; actual safe captures use the current occupants of designated squares");
    assert.ok(hasCurrentBlackComponentCriteria(report.invariants));
    assert.deepEqual(report.invariants.blackInputCapture,{source:"state_blocks/black_input_gate.txt",squares:[[35,78],[35,79]],piece:"pawnsB"});
    for(const key of ["version","automatedAttackers","exposedEntrances","blueEntrances","componentEdges","interiors"])assert.deepEqual(report.invariants[key],expected[key]);
  }
});

test("metadata omission, wrong original identity, missing pipe source or all-edge pawns cannot appear current",()=>{
  for(const edit of [
    r=>r.version=4,
    r=>r.version=5,
    r=>r.version=6,
    r=>r.version=7,
    r=>r.version=8,
    r=>delete r.automatedAttackers,
    r=>r.automatedAttackers.registerQueens="present",
    r=>delete r.exposedEntrances,
    r=>r.exposedEntrances.requiredSequentialDefenders=3,
    r=>delete r.exposedEntrances.preserveOriginalBlackImmobility,
    r=>r.exposedEntrances.checkBlackBlockerReplies=false,
    r=>r.exposedEntrances.excludeRegisterQueenReplies=false,
    r=>r.blueEntrances.exemptOriginalActors.pop(),
    r=>r.blueEntrances.exemptOriginalActors[0].localOrigin=[23,23],
    r=>r.blueEntrances.exemptOriginalActors[0].piece="bishopsB",
    r=>r.blueEntrances.exemptPawnSources.pop(),
    r=>r.blueEntrances.exemptPawnSources[0]="misc/not_a_pipe.txt",
    r=>delete r.blueEntrances.exemptOriginalArrivals,
    r=>r.blueEntrances.exemptOriginalArrivals[0].localDestination=[35,78],
    r=>r.blueEntrances.exemptOriginalArrivals[0].localOrigin=[35,81],
    r=>delete r.blueEntrances.exemptPawnSquares,
    r=>r.blueEntrances.exemptPawnSquares[0].source="transitions/crossing.txt",
    r=>r.blueEntrances.exemptPawnSquares[0].localDestination=[35,79],
    r=>r.componentEdges.pawnEdges="all",
    r=>r.componentEdges.nonPawnEdges="top-and-bottom-only",
    r=>delete r.interiors,
    r=>r.interiors.partitionVersion=0,
    r=>r.interiors.partitionVersion=2,
    r=>delete r.interiors.actualCrossing,
    r=>r.interiors.actualOccupancy="after-white-only",
    r=>r.interiors.criterion="actual-arrival-forbidden",
    r=>r.interiors.ownership="current-square",
    r=>r.interiors.registerQueens="included",
  ]){const rules=currentBlackComponentCriteriaMetadata();edit(rules);assert.equal(hasCurrentBlackComponentCriteria(rules),false);}
  const reordered=currentBlackComponentCriteriaMetadata();reordered.blueEntrances.exemptOriginalActors.reverse();reordered.blueEntrances.exemptPawnSources.reverse();
  assert.equal(hasCurrentBlackComponentCriteria(reordered),true,"Array order is not an exemption's meaning");
});

test("report metadata cannot mutate the shared original-actor definitions",()=>{
  const metadata=currentBlackComponentCriteriaMetadata();
  metadata.blueEntrances.exemptOriginalActors[0].localOrigin[0]=99;
  metadata.blueEntrances.exemptPawnSources.pop();
  assert.equal(BLUE_ENTRANCE_EXEMPT_ACTORS[0].localOrigin[0],22);
  assert.equal(BLUE_ENTRANCE_EXEMPT_PAWN_SOURCES.length,4);
  assert.throws(()=>{BLUE_ENTRANCE_EXEMPT_ACTORS[0].localOrigin[0]=99;},TypeError);
  assert.ok(hasCurrentBlackComponentCriteria(currentBlackComponentCriteriaMetadata()));
});
