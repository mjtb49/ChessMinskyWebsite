import test from "node:test";
import assert from "node:assert/strict";
import {savedLocalAuditOptions} from "../../tools/audits/local-audit-options.js";
import {LOCAL_AUDIT_ATTACKER_MODEL} from "../../src/analysis/components/black-component-criteria.js";

test("historical options lose queen resources and non-pipe deeper overrides while explicit new settings remain explicit",()=>{
  const old={options:{maxQueens:3,maxEdges:8192,phaseOptions:{
    "state_blocks/jz.txt":{"release-1":{maxEdges:65536}},"misc/pipe_l_leak.txt":{"release-0":{maxEdges:512,maxPlies:48}}}}};
  const migrated=savedLocalAuditOptions(old,{release:true});
  assert.equal(migrated.maxQueens,0);assert.equal(migrated.maxEdges,8192);
  assert.deepEqual(Object.keys(migrated.phaseOptions),["misc/pipe_l_leak.txt"]);
  assert.equal(old.options.maxQueens,3);assert.equal({...migrated,maxQueens:2}.maxQueens,2,"Explicit caller options remain available for the audit's rejection check");
  const current={...old,attackerModel:{...LOCAL_AUDIT_ATTACKER_MODEL},options:{...old.options,maxQueens:0}};
  assert.deepEqual(savedLocalAuditOptions(current,{release:true}),current.options,"Current-model phase budgets are retained");
});
