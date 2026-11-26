import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {componentReviewInteriorLayers,areaLayerSquares,interiorAreaLayers} from "../../src/ui/interior-area-view.js";
import {deviationRegions} from "../../src/analysis/components/black-deviation-regions.js";
import {createThroughRouteCatalogue,throughRouteBindings} from "../../src/review/components/through-route-review.js";

const read=path=>readFile(new URL(`../../${path}`,import.meta.url),"utf8");

test("the White deviation review has distinct overall and local example progress controls",async()=>{
  const html=await read("src/white-deviation-review.html");
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(ids.length,new Set(ids).size);
  assert.ok(ids.includes("review-progress") && ids.includes("review-example-progress"));
});

test("White deviations is the canonical reviewer and live navigation distinguishes both review directions",async()=>{
  const [html,index,black]=await Promise.all([read("src/white-deviation-review.html"),read("src/index.html"),read("src/black-deviation-review.html")]);
  assert.match(html,/<title>White deviation review · Minsky chess<\/title>/);
  assert.match(html,/<h1>White deviation review<\/h1>/);
  assert.match(html,/White deviations and Black's responses/);
  assert.match(html,/src="\.\/review\/components\/component-review-ui\.js"/);
  assert.match(html,/href="\.\/styles\/component-review\.css"/);
  assert.match(index,/href="\.\/white-deviation-review\.html"[^>]*>Review White deviations/);
  assert.match(black,/href="\.\/white-deviation-review\.html"/);
  assert.match(html,/href="\.\/black-deviation-review\.html"/);
});

test("documentation links directly to the White deviations page and document",async()=>{
  const [readme,overview,canonical]=await Promise.all([read("README.md"),read("docs/overview.md"),read("docs/white-deviations.md")]);
  assert.match(readme,/mjtb49\.github\.io\/ChessMinskyWebsite\/white-deviation-review\.html/);
  assert.match(overview,/\]\(white-deviations\.md\)/);
  assert.match(canonical,/^# White deviations\s/);
  assert.match(canonical,/mjtb49\.github\.io\/ChessMinskyWebsite\/white-deviation-review\.html/);
});

test("White deviation interiors use board coordinates rather than the storage offset",async()=>{
  const {templates}=JSON.parse(await read("src/data/templates.json"));
  const template=templates.find(item=>item.source==="state_blocks/gate_bottom_to_top.txt");
  const catalogue={componentSource:template.source,manifest:{overview:{components:[[templates.indexOf(template),0,0]]}}};
  const layers=componentReviewInteriorLayers(catalogue,templates),original=interiorAreaLayers(deviationRegions(template));
  assert.deepEqual(layers.map(areaLayerSquares),original.map(areaLayerSquares));
  assert.equal(layers.length,2);assert.notEqual(layers[0].color,layers[1].color);
  const route=await createThroughRouteCatalogue(templates,throughRouteBindings.find(binding=>binding.source==="transitions/diagonal_merger_r.txt"));
  const source=templates.find(item=>item.source===route.componentSource),offset=route.route.sourceOffset;
  assert.deepEqual(componentReviewInteriorLayers(route,templates).map(areaLayerSquares),
    interiorAreaLayers(deviationRegions(source)).map(layer=>areaLayerSquares(layer).map(at=>at.map((value,axis)=>value-offset[axis]))));
  const html=await read("src/white-deviation-review.html");
  assert.match(html,/id="review-interiors"/);assert.match(html,/id="review-interior-legend"/);
});
