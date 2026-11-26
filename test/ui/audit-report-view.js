import test from "node:test";
import assert from "node:assert/strict";
import {COMPACT_AUDIT_FORMAT,decodeAuditReport} from "../../src/review/deviations/audit-report-view.js";
const envelope=(value,sharedData=[])=>({value,publication:{format:COMPACT_AUDIT_FORMAT,sharedData}});

test("compact audit replay data resolves nested shared values without copying every actor inventory",()=>{
  const scope={label:"Dual gate",actors:[{origin:[40,55],piece:"bishopsB"},{origin:[62,55],piece:"bishopsB"}]};
  const source=envelope([{$auditRef:0},{$auditRef:0},{$auditRef:2}],[scope,"joined",{contextId:{$auditRef:1},scope:{$auditRef:0}}]),before=structuredClone(source);
  const result=decodeAuditReport(source);
  assert.deepEqual(result.value[0],scope);assert.equal(result.value[0],result.value[1]);assert.equal(result.value[2].scope,result.value[0]);
  assert.equal(result.value[2].contextId,"joined");assert.deepEqual(source,before);
  assert.equal(decodeAuditReport(source),result);assert.equal(decodeAuditReport(result),result);
  const legacy={format:"legacy",templates:[]};assert.equal(decodeAuditReport(legacy),legacy);
});

test("compact record tables preserve missing fields, null, false, zero and original exact counters",()=>{
  const source=envelope({$auditTable:{keys:["id","failures","scope","optional","empty"],
    defaults:[{$auditAbsent:true},0,{$auditRef:0},{$auditAbsent:true},null],
    rows:[[[0,"a"],[1,123456789],[3,false]],[[0,"b"],[2,{$auditAbsent:true}],[4,""]]]}},[{label:"Interior 1"}]);
  const result=decodeAuditReport(source).value;
  assert.deepEqual(result,[{id:"a",failures:123456789,scope:{label:"Interior 1"},optional:false,empty:null},{id:"b",failures:0,empty:""}]);
  assert.equal(Object.hasOwn(result[1],"optional"),false);assert.equal(Object.hasOwn(result[1],"scope"),false);
});

test("malformed compact replay references and tables fail visibly rather than dropping evidence",()=>{
  for(const source of [
    envelope({$auditRef:1},[{}]),envelope({$auditRef:-1},[{}]),envelope({$auditRef:0,x:1},[{}]),
    envelope({$auditRef:0},[{$auditRef:1},{$auditRef:0}]),envelope({$auditAbsent:true}),
    envelope({$auditTable:{keys:["x"],defaults:[],rows:[]}}),
    envelope({$auditTable:{keys:["x"],defaults:[0],rows:[[[0,1],[0,2]]]}}),
    envelope({$auditTable:{keys:["x"],defaults:[0],rows:[[[1,1]]]}}),
    envelope({$auditTable:{keys:["x","x"],defaults:[0,0],rows:[]}}),
    envelope({$auditArrayPatch:{base:[],changes:[[0,1]]}}),
    envelope({$auditArrayPatch:{base:[0],changes:[[0,1],[0,2]]}}),
    envelope({$auditArrayPatch:{base:4,changes:[]}}),
  ])assert.throws(()=>decodeAuditReport(source),/Invalid compact audit data/);
  assert.throws(()=>decodeAuditReport({publication:{format:COMPACT_AUDIT_FORMAT}}),/missing its shared data/);
  assert.throws(()=>decodeAuditReport({publication:{format:"compact-audit-publication/v2",sharedData:[]}}),/Unsupported/);
});

test("array patches preserve shared setup geometry while replacing only the declared positions",()=>{
  const pieces=[[1,1,"queensW"],[3,2,"pawnsB"]];
  const source=envelope([{$auditRef:0},{$auditArrayPatch:{base:{$auditRef:0},changes:[[1,[3,1,"pawnsB"]]]}}],[pieces]);
  const result=decodeAuditReport(source).value;
  assert.deepEqual(result[0],pieces);assert.deepEqual(result[1],[[1,1,"queensW"],[3,1,"pawnsB"]]);
  assert.notEqual(result[0],result[1]);assert.equal(result[0][0],result[1][0]);assert.deepEqual(source.publication.sharedData[0],pieces);
});

test("interned structural arrays, dense records and tuple geometry decode without losing absent fields",()=>{
  const source=envelope({records:{$auditTable:{keys:{$auditRef:0},defaults:{$auditRef:1},rows:{$auditRef:2},dense:true}},
    pieces:{$auditTupleTable:{columns:[null,null,{$auditRef:3}],values:{$auditRef:4}}}},
    [["id","extra"],[{$auditAbsent:true},{$auditAbsent:true}],[["a",{$auditAbsent:true}],["b",null]],["pawnsW","pawnsB"],[1,2,0,3,4,1]]);
  assert.deepEqual(decodeAuditReport(source).value,{records:[{id:"a"},{id:"b",extra:null}],pieces:[[1,2,"pawnsW"],[3,4,"pawnsB"]]});
  assert.throws(()=>decodeAuditReport(envelope({$auditTupleTable:{columns:[null,["pawnsW"]],values:[1,2]}})),/dictionary index/);
  assert.throws(()=>decodeAuditReport(envelope({$auditTable:{keys:["x"],defaults:[0],rows:[[]],dense:true}})),/wrong width/);
});

test("tuple runs restore exact coordinates and reject ambiguous or overflowing geometry",()=>{
  const report=envelope({$auditTupleTable:{columns:[null,null,["pawnsB"]],runs:[[3,[2,4,0],[1,0,0]],[1,[7,8,0],[0,0,0]]]}});
  assert.deepEqual(decodeAuditReport(report).value,[[2,4,"pawnsB"],[3,4,"pawnsB"],[4,4,"pawnsB"],[7,8,"pawnsB"]]);
  for(const table of [
    {columns:[null],values:[],runs:[]},{columns:[null],runs:[[0,[1],[1]]]},{columns:[null],runs:[[2,[Number.MAX_SAFE_INTEGER],[1]]]},
  ])assert.throws(()=>decodeAuditReport(envelope({$auditTupleTable:table})),/Invalid compact audit data/);
});

test("special-node payloads may themselves be shared without dropping table or replay fields",()=>{
  const report=envelope({records:{$auditTable:{$auditRef:0}},pieces:{$auditTupleTable:{$auditRef:1}},changed:{$auditArrayPatch:{$auditRef:2}}},[
    {keys:["id","optional"],defaults:[{$auditAbsent:true},{$auditAbsent:true}],rows:[[[0,"first"]]]},
    {columns:[null,null,["pawnsB"]],values:[1,2,0]},
    {base:["before",null],changes:[[0,"after"]]},
  ]);
  assert.deepEqual(decodeAuditReport(report).value,{records:[{id:"first"}],pieces:[[1,2,"pawnsB"]],changed:["after",null]});
});
