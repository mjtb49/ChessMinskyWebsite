import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {componentReviewInteriorLayers,areaLayerSquares,interiorAreaLayers} from "../dist/interior-area-view.js";
import {deviationRegions} from "../dist/black-deviation-regions.js";
import {createThroughRouteCatalogue,throughRouteBindings} from "../dist/through-route-review.js";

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

test("White deviation interiors use board coordinates rather than the storage offset",async()=>{
  const {templates}=JSON.parse(await read("dist/data/templates.json"));
  const template=templates.find(item=>item.source==="state_blocks/gate_bottom_to_top.txt");
  const catalogue={componentSource:template.source,manifest:{overview:{components:[[templates.indexOf(template),0,0]]}}};
  const layers=componentReviewInteriorLayers(catalogue,templates),original=interiorAreaLayers(deviationRegions(template));
  assert.deepEqual(layers.map(areaLayerSquares),original.map(areaLayerSquares));
  assert.equal(layers.length,2);assert.notEqual(layers[0].color,layers[1].color);
  const route=await createThroughRouteCatalogue(templates,throughRouteBindings.find(binding=>binding.source==="transitions/diagonal_merger_r.txt"));
  const source=templates.find(item=>item.source===route.componentSource),offset=route.route.sourceOffset;
  assert.deepEqual(componentReviewInteriorLayers(route,templates).map(areaLayerSquares),
    interiorAreaLayers(deviationRegions(source)).map(layer=>areaLayerSquares(layer).map(at=>at.map((value,axis)=>value-offset[axis]))));
  const html=await read("dist/white-deviation-review.html");
  assert.match(html,/id="review-interiors"/);assert.match(html,/id="review-interior-legend"/);
});
