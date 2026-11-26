import assert from "node:assert/strict";
import test from "node:test";
import {packMarchCaptureReport,unpackMarchCaptureReport} from "../../../src/review/march/captures/march-capture-report.js";

test("four-state capture points preserve pending cases, provenance and invariant diagnostics",()=>{
  const testedRuntime={node:"22.14.0",sha256:"old"};
  const win={outcome:"White captured the king",plies:24,registers:1,testedRuntime};
  const stalled={outcome:"White response unavailable",plies:3,registers:2,
    reason:"No safe exit",invariantFailure:{ply:7,reason:"blocked"}};
  const report={outcomes:{"White captured the king":2,"White response unavailable":1},
    inventory:[{game:"one",points:[{ply:5},{ply:5,chain:true},{ply:7,...win},{ply:9,...win},
      {ply:9,chain:true,...stalled}]}]};
  const packed=packMarchCaptureReport(report);
  assert.deepEqual(packed.inventory[0].points,[5,-5,[7,0,24,1,0],[9,0,24,1,0],[-9,1,3,2,1]]);
  assert.equal(packed.annotations.length,2);
  assert.deepEqual(unpackMarchCaptureReport(JSON.parse(JSON.stringify(packed))),report);
  assert.deepEqual(unpackMarchCaptureReport({...packed,outcomes:{"White response unavailable":1,"White captured the king":2}}),report);
  const pending={outcomes:{},inventory:[{game:"pending",points:[{ply:5,reason:"Awaiting replay."}]}]};
  assert.deepEqual(unpackMarchCaptureReport(packMarchCaptureReport(pending)),pending);
  assert.equal(unpackMarchCaptureReport(report),report);
  assert.throws(()=>unpackMarchCaptureReport({...packed,pointEncoding:"unknown"}));
});
