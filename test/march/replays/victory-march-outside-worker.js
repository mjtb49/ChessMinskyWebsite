import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";

test("the outside replay worker reconstructs the first published pair arrival and native departure",async t=>{
  const data=JSON.parse(await readFile(new URL("../../../src/data/march-outside-activations.json",import.meta.url)));
  const row=data.cases[0],messages=[];
  t.mock.method(globalThis,"fetch",async url=>new Response(await readFile(url)));
  globalThis.self={postMessage:value=>messages.push(structuredClone(value))};
  try{
    await import("../../../src/review/march/departures/march-outside-worker.js");
    await self.onmessage({data:structuredClone({row,definition:data.positions[row.position].definition})});
    assert.equal(messages.length,1);
    const {error,replay}=messages[0];
    assert.equal(error,undefined);
    assert.equal(replay.positions.length,row.plies+1);
    assert.deepEqual(replay.moves.at(-1).to,row.to);
    assert.equal(replay.activations[0].ply,row.activationPly);
    assert.equal(replay.moves[0].stage,"breach-wall");
    assert.equal(replay.positions[0].dynamic.size,2);
  }finally{delete globalThis.self;}
});
