import assert from "node:assert/strict";
import test from "node:test";
import {checkReleaseEscape,releaseEscapeCases} from "../../../tools/march/fixtures/march-release-escape.js";

// A clean checkout runs every successful witness shipped in the release
// publication. The local complete evidence contains an exemplar per outcome
// group, including further starts, actor replies and wall-queen origins.
const full=process.env.MARCH_RELEASE_EVIDENCE==="full";
const cases=await releaseEscapeCases(full);
assert.equal(cases.length,full?895:210);
assert.equal(new Set(cases.map(c=>c.source)).size,31);
assert.equal(cases.filter(c=>c.item.kind==="first-non-state-queen-move").length,full?449:102);
const starts=new Set(),firstMoves=new Set();
for(const {source,item} of cases){
  const move=item.liberation??item.witness.at(-1);
  starts.add([source,item.arrangementId].join("/"));
  firstMoves.add([source,move.from,move.to].join("/"));
}
assert.equal(starts.size,full?311:162);
assert.equal(firstMoves.size,full?335:177);
for(const entry of cases){
  test(`native queen escapes after ${entry.source} ${entry.item.id}`,async()=>{
    await checkReleaseEscape(entry);
  });
}
