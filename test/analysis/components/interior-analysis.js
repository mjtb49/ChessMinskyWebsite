import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {ABSTRACT_BLACK_PASS,interiorActorLocations,scopedBlackReplies,compileInteriorScope} from "../../../src/analysis/components/interior-analysis.js";
import {auditBlackDeviation,compileBlackDeviationAudit,localAuditArrangements} from "../../../src/analysis/search/black-deviation-audit.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {compileBlackComponentConfinement} from "../../../src/analysis/components/black-component-confinement.js";
import {gateGuardPawnRules} from "../../../src/analysis/components/black-deviation-obligations.js";

const bounds={minX:0,minY:0,maxX:8,maxY:8};
const scope={areaId:"lower",actors:[
  {id:"lower-bishop",origin:[2,2],start:[2,2],piece:"bishopsB",areaId:"lower"},
  {id:"upper-bishop",origin:[6,6],start:[6,6],piece:"bishopsB",areaId:"upper"},
  {id:"outside-pawn",origin:[1,7],start:[1,7],piece:"pawnsB",areaId:null},
]};

test("interior reply projection retains register queens, unassigned actors and an explicit abstract pass",()=>{
  const board=new Map([["2,2","bishopsB"],["6,6","bishopsB"],["1,7","pawnsB"],["7,1","queensB"]]);
  const replies=scopedBlackReplies(board,bounds,{scope});
  assert.ok(replies.some(move=>move.from?.join()==="2,2"));
  assert.ok(!replies.some(move=>move.from?.join()==="6,6"));
  assert.ok(replies.some(move=>move.from?.join()==="1,7"));
  assert.ok(replies.some(move=>move.piece==="queensB"));
  assert.deepEqual(replies.at(-1),ABSTRACT_BLACK_PASS);
  assert.ok(!scopedBlackReplies(board,bounds,{scope,allowBlackPass:false}).some(move=>move.pass));
});

test("scope ownership follows original identities through relocation, capture and passes",()=>{
  const history=[{side:"B",from:[6,6],to:[5,5],piece:"bishopsB",captured:null},
    {...ABSTRACT_BLACK_PASS},{side:"W",from:[4,4],to:[2,2],piece:"queensW",captured:"bishopsB"},
    {side:"B",from:[5,5],to:[2,2],piece:"bishopsB",captured:"queensW"}];
  const locations=interiorActorLocations(scope,history);
  assert.equal(locations.get("2,2"),"upper","replacement must not inherit the captured lower actor's area");
  const board=new Map([["2,2","bishopsB"],["1,7","pawnsB"]]);
  assert.ok(!scopedBlackReplies(board,bounds,{scope,history}).some(move=>move.piece==="bishopsB"));
});

test("serialized interior scope preserves original area after an authored setup relocation",()=>{
  const baseline={boundary:{actors:[{id:"at:4,4",origin:[2,2],piece:"bishopsB"}],actorLocations:new Map([["at:4,4",[4,4]]])},
    interiors:{areas:[{id:"lower",label:"Lower gate"}],actorAreas:new Map([["at:4,4","lower"]])}};
  const compiled=compileInteriorScope({}, {interiorAreaId:"lower"}, {}, {baseline});
  assert.equal(compiled.label,"Lower gate");
  assert.deepEqual(compiled.actors[0],{id:"at:4,4",origin:[2,2],start:[4,4],piece:"bishopsB",areaId:"lower"});
  assert.deepEqual(JSON.parse(JSON.stringify(compiled)),compiled);
});

test("standard audit records a pass as unchanged occupancy and can replay an abstract pass prefix",()=>{
  const template={id:1,source:"Synthetic pass",width:5,height:5,pieces:[[2,2,"pawnsB"],[2,1,"pawnsW"]]};
  const options={maxQueens:0,maxNodes:16,maxEdges:32,maxPlies:12,allowBlackPass:true,probeLimit:10};
  const row=auditBlackDeviation(template,[{id:"initial",setup:[]}],options);
  assert.equal(row.coverage.blackMoves,1);assert.equal(row.coverage.abstractBlackPasses,1);
  assert.equal(row.coverage.searchComplete,true);
  assert.deepEqual(row.probes[0].witness[0],ABSTRACT_BLACK_PASS);
  assert.equal(row.probes[0].kind,"abstract-black-pass");
  const prefix=[{...ABSTRACT_BLACK_PASS},{side:"W",kind:"wait"}];
  const resumed=auditBlackDeviation(template,[{id:"prefix",setup:[],prefix}],options);
  assert.equal(resumed.coverage.arrangementCoverage[0].seedBlackTurns,1);
  assert.equal(resumed.coverage.failures,0);
  assert.throws(()=>auditBlackDeviation(template,[{id:"prefix",setup:[],prefix}],{...options,allowBlackPass:false}),/passes are disabled/);
  for(const altered of [{kind:"wait"},{from:[2,2],to:[2,1]},{piece:"pawnsB"},{captured:"pawnsW"},{captured:null},{deploy:true}])
    assert.throws(()=>auditBlackDeviation(template,[{id:"invalid-pass",setup:[],prefix:[{...ABSTRACT_BLACK_PASS,...altered},prefix[1]]}],options),/Invalid abstract Black pass/);
});

test("production standard audits enable area isolation and Black passes by default",async()=>{
  const template={id:1,source:"Synthetic pass",width:5,height:5,pieces:[[2,2,"pawnsB"],[2,1,"pawnsW"]]};
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const report=compileBlackDeviationAudit([...templates,template],{sourceFilter:template.source,maxQueens:0,maxNodes:0,maxEdges:0});
  assert.equal(report.options.isolateInteriors,true);assert.equal(report.options.allowBlackPass,true);
  assert.equal(report.summary.abstractBlackPasses,1);
});

test("the two-gate standard pilot separates its local actors while repeating every register-queen approach",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="state_blocks/gate_bottom_to_top.txt"),inventory=localAuditArrangements(templates);
  const arrangements=[inventory.arrangements.get(template.source)[0]],stops=inventory.queenStops.get(template.source);
  const options={maxNodes:0,maxEdges:0,allowBlackPass:true};
  const joint=auditBlackDeviation(template,arrangements,options,stops);
  const split=auditBlackDeviation(template,arrangements,{...options,isolateInteriors:true},stops);
  assert.equal(split.arrangements.length,2);assert.equal(split.coverage.failures,0);
  assert.equal(new Set(split.arrangements.map(a=>a.interiorAreaId)).size,2);
  for(const projection of split.coverage.arrangementCoverage){
    assert.equal(projection.originalArrangementId,arrangements[0].id);
    assert.equal(projection.initialCandidates,joint.coverage.initialCandidates);
    assert.equal(projection.abstractBlackPasses,1);
    assert.ok(projection.initialLocalMoves<joint.coverage.initialLocalMoves);
  }
  assert.equal(split.coverage.initialLocalMoves-2,joint.coverage.initialLocalMoves-1,
    "every initial non-queen move belongs to exactly one pilot area; each projection also has its own pass");
  assert.equal(split.coverage.searchComplete,false,"exhausted continuation budgets never become a confinement proof");
});

test("every authored earlier guard push preserves its original area in setup inventories",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  let checked=0;
  for(const template of templates){
    const regions=deviationRegions(template),board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
    const before=compileBlackComponentConfinement(template,{regions,board});
    for(const guard of gateGuardPawnRules(template)){
      const from=guard.from.join(),to=guard.to.join();if(board.get(from)!=="pawnsB"||board.has(to))continue;
      const moved=new Map(board);moved.delete(from);moved.set(to,"pawnsB");
      const after=compileBlackComponentConfinement(template,{regions,board:moved});
      assert.equal(after.interiors.actorAreas.get(`at:${to}`),before.interiors.actorAreas.get(`at:${from}`),`${template.source}: ${from} -> ${to}`);
      checked++;
    }
  }
  assert.equal(checked,72);
});
