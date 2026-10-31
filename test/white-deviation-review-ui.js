import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

const read=path=>readFile(new URL(`../${path}`,import.meta.url),"utf8");

test("the old component review page and document are removed after the rename",async()=>{
  await assert.rejects(read("dist/component-review.html"),{code:"ENOENT"});
  await assert.rejects(read("docs/component-review.md"),{code:"ENOENT"});
});

test("White deviations is the canonical reviewer and live navigation distinguishes both review directions",async()=>{
  const [html,index,black]=await Promise.all([read("dist/white-deviation-review.html"),read("dist/index.html"),read("dist/black-deviation-review.html")]);
  assert.match(html,/<title>White deviation review · Minsky chess<\/title>/);
  assert.match(html,/<h1>White deviation review<\/h1>/);
  assert.match(html,/White deviations and Black's responses/);
  assert.match(html,/src="\.\/component-review-ui\.js"/);
  assert.match(html,/href="\.\/component-review\.css"/);
  assert.match(index,/href="\.\/white-deviation-review\.html"[^>]*>Review White deviations/);
  assert.doesNotMatch(index,/href="\.\/component-review\.html"/);
  assert.match(black,/href="\.\/white-deviation-review\.html"/);
  assert.match(html,/href="\.\/black-deviation-review\.html"/);
});

test("documentation links directly to the renamed White deviations page and document",async()=>{
  const [readme,overview,canonical]=await Promise.all([read("README.md"),read("docs/overview.md"),read("docs/white-deviations.md")]);
  assert.match(readme,/127\.0\.0\.1:4173\/white-deviation-review\.html/);
  assert.match(overview,/\]\(white-deviations\.md\)/);
  assert.doesNotMatch(overview,/\]\(component-review\.md\)/);
  assert.match(canonical,/^# White deviations\s/);
  assert.match(canonical,/127\.0\.0\.1:4173\/white-deviation-review\.html/);
  assert.doesNotMatch(readme,/component-review\.html/);
  assert.doesNotMatch(canonical,/component-review\.html/);
});
