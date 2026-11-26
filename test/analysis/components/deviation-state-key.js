import test from "node:test";
import assert from "node:assert/strict";
import {deviationStateKey} from "../../../src/analysis/search/deviation-state-key.js";
import {auditBlackDeviation} from "../../../src/analysis/search/black-deviation-audit.js";
const actor=(piece,id)=>({piece,id});
const signature=entries=>deviationStateKey({queensUsed:0,delta:new Map(entries)});
test("local state keys ignore map order but retain original actors and captured blockers",()=>{
  const entries=[["1,1",actor("pawnsB","at:1,3")],["3,2",actor("pawnsB","at:3,3")],["0,0",null]];
  assert.equal(signature(entries),signature([...entries].reverse()));
  assert.notEqual(signature(entries),signature([["1,1",actor("pawnsB","at:3,3")],["3,2",actor("pawnsB","at:1,3")],["0,0",null]]),"Identical occupancy does not exchange original ownership");
  assert.notEqual(signature([]),signature([["0,0",null]]),"Captured original blockers remain absent");
  for(const piece of ["queensW","pawnsW","pawnsB","bishopsB","kingsB"])
    assert.notEqual(signature([["1,1",actor(piece,"at:1,1")]]),signature([["1,1",actor(piece,"at:2,2")]]));
});
test("local-only checkpoints reject old queen-inclusive or differently keyed transposition tables",()=>{
  const template={id:0,source:"Synthetic checkpoint",width:7,height:8,pieces:[[2,5,"pawnsB"],[4,5,"pawnsB"]]};
  const arrangements=[{id:"initial",setup:[]}],options={maxQueens:0,maxPlies:30,maxNodes:100,maxEdges:1,maxFrontier:100};let checkpoint;
  auditBlackDeviation(template,arrangements,options,[],{checkpoint:value=>checkpoint=value});
  assert.equal(JSON.parse(checkpoint.input)[0],"local-actors-no-register-queens/1");
  assert.throws(()=>auditBlackDeviation(template,arrangements,{...options,maxEdges:100},[],{resume:checkpoint,canonicalReserveQueens:false}),/Checkpoint inputs/);
  const old=structuredClone(checkpoint),input=JSON.parse(old.input);input[0]="strict-original-mobility/6";old.input=JSON.stringify(input);
  assert.throws(()=>auditBlackDeviation(template,arrangements,{...options,maxEdges:100},[],{resume:old}),/Checkpoint inputs/);
});
