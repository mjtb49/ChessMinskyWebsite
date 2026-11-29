import assert from "node:assert/strict";
import test from "node:test";
import {CaptureReview} from "../../../src/review/components/capture-review.js";
import {MachineStrategy} from "../../../src/strategy/black/machine-strategy.js";
import {loadReviewedStrategy} from "../../../src/strategy/black/reviewed-strategy-loader.js";

test("the Black responder accepts a review bundle read as a Node buffer",()=>{
  const fingerprint="c".repeat(64), review=JSON.parse(new CaptureReview(fingerprint).export());
  const bytes=Buffer.from(JSON.stringify({format:"minsky-component-review-bundle/v1",reviews:[review]}));
  const strategy=new MachineStrategy({templates:[]},bytes);
  assert.equal(strategy.reviews.get(fingerprint).fingerprint,fingerprint);
});

test("the viewer shares requested approvals and falls back to the full bundle on a stale asset", async t => {
  const first = "a".repeat(64), second = "b".repeat(64);
  const firstFile = "1".repeat(64)+".json", secondFile = "2".repeat(64)+".json";
  const review = fingerprint => JSON.parse(new CaptureReview(fingerprint).export());
  const bundle = (...entries) => JSON.stringify({format: "minsky-component-review-bundle/v1", reviews: entries});
  const requests = [];
  globalThis.document = {baseURI: "https://example.org/project/"};
  t.after(() => { delete globalThis.document; });
  t.mock.method(globalThis, "fetch", async url => {
    const filename = String(url).split("/").at(-1);
    requests.push(filename);
    const bodies = {
      "index.json": JSON.stringify({[first]: firstFile, [second]: secondFile}),
      [firstFile]: bundle(review(first)),
      "component-redesign-reviews.json": bundle(review(first), review(second)),
    };
    return {ok: Object.hasOwn(bodies, filename), text: async () => bodies[filename]};
  });
  const {approvals} = await loadReviewedStrategy();
  assert.deepEqual(requests, ["index.json"]);
  const [one, again] = await Promise.all([approvals.get(first), approvals.get(first)]);
  assert.equal(one.fingerprint, first);
  assert.equal(one, again);
  assert.equal(await approvals.get("unknown"), undefined);
  assert.equal((await approvals.get(second)).fingerprint, second);
  assert.deepEqual(requests, ["index.json", firstFile, secondFile, "component-redesign-reviews.json"]);
});
