import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {deviationRegions,serializeDeviationRegions} from "../../src/analysis/components/black-deviation-regions.js";
import {areaLayerSquares,interiorAreaLayers,interiorAreaLabel,interiorScopeLabel,interiorArrangementLabel,componentReviewInteriorLayers,forEachVisibleRegionRun,interiorAreaLabelAt,paintCheckerboard,renderRegionLegend} from "../../src/ui/interior-area-view.js";

test("every component has consecutive interior names with unchanged IDs, geometry and ownership",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url),"utf8"));
  const records=templates.map(template=>({source:template.source,areas:serializeDeviationRegions(deviationRegions(template)).interiorAreas}));
  const geometry=JSON.stringify(records,(key,value)=>key==="label"?undefined:value);
  assert.equal(createHash("sha256").update(geometry).digest("hex"),"6b19cb4990db0744eaa05ea2257b2cf447742ba17ff75d110bc7150f503d2773",
    "Labels must preserve the current 56 partitions and their stable ownership metadata");
  for(const {source,areas}of records){
    const layers=interiorAreaLayers({interiorAreas:areas});
    if(!areas.length)continue;
    assert.deepEqual(layers.map(layer=>layer.label),areas.map((_,index)=>`Interior ${index+1}`),source);
    assert.deepEqual(layers.map(layer=>layer.areaId),areas.map((_,index)=>`interior-${index+1}`),source);
    for(const area of areas)assert.equal(area.label,`Interior ${area.index+1}`,source);
  }
});

test("saved descriptive names are normalized in legends, scopes and arrangements without rewriting evidence",()=>{
  const regions={interiorAreas:[{id:"interior-7",index:6,label:"Left of former Interior 5 (x <= 36)",runs:[[1,0,1]]},
    {id:"interior-5",index:4,label:"Center of former Interior 5 (36 < x < 66)",runs:[[1,37,65]]}]};
  const scope={areaId:"state_blocks/jz.txt@0,0/interior-7",label:regions.interiorAreas[0].label};
  const arrangement={id:"phase@state_blocks/jz.txt@0,0/interior-7",interiorAreaId:scope.areaId,label:`Phase; ${scope.label}`};
  const before=structuredClone({regions,scope,arrangement});
  assert.deepEqual(interiorAreaLayers(regions).map(layer=>layer.label),["Interior 5","Interior 7"]);
  assert.equal(interiorAreaLabelAt(regions,[0,1]),"Interior 7");
  assert.equal(interiorScopeLabel(scope,regions),"Interior 7");
  assert.equal(interiorArrangementLabel(arrangement,regions),"Phase; Interior 7");
  assert.equal(interiorAreaLabel({areaId:scope.areaId}),"Interior 7");
  assert.equal(interiorAreaLayers({runs:{interior:[[1,0,1]]}})[0].label,"Interior 1");
  assert.deepEqual({regions,scope,arrangement},before);
});

test("clipped region rows preserve exact visible coverage, including historical square lists",()=>{
  const bounds={minX:-2,maxX:3,minY:-1,maxY:2};
  for(const layer of [{runs:[[5,-5,10],[-1,-5,1],[0,2,8],[2,-1,0]]},
    {squares:new Set(["-3,-1","-2,-1","-1,-1","0,-1","2,0","3,0","4,0","0,2","9,5"])}]) {
    const expected=[...areaLayerSquares(layer)].map(at=>Array.isArray(at)?at:at.split(",").map(Number))
      .filter(([x,y])=>x>=bounds.minX&&x<=bounds.maxX&&y>=bounds.minY&&y<=bounds.maxY).map(at=>at.join()).sort();
    const actual=[];forEachVisibleRegionRun(layer,bounds,(y,left,right)=>{for(let x=left;x<=right;x++)actual.push(`${x},${y}`);});
    assert.deepEqual(actual.sort(),expected);
  }
});

test("pan frames reuse the row index and never expand a long row into squares",()=>{
  let sourceReads=0;
  const runs=new Proxy(Array.from({length:10000},(_,y)=>[y,-1000000,1000000]),{
    get(target,key,receiver){if(/^\d+$/.test(String(key)))sourceReads++;return Reflect.get(target,key,receiver);}});
  const layer={runs},bounds={minX:10,maxX:30,minY:5000,maxY:5009};
  forEachVisibleRegionRun(layer,bounds,()=>{});assert.equal(sourceReads,10000);sourceReads=0;
  let calls=0;
  for(let frame=0;frame<100;frame++)forEachVisibleRegionRun(layer,{...bounds,minX:frame,maxX:frame+20},(y,left,right)=>{
    calls++;assert.equal(right-left+1,21);assert.ok(y>=5000&&y<=5009);
  });
  assert.equal(calls,1000,"Only ten visible spans are drawn in each frame");
  assert.equal(sourceReads,0,"The immutable source rows are not rescanned while panning");
});

test("pocket hover labels use the matching row and preserve area boundaries",()=>{
  const regions={interiorAreas:[{label:"Lower",runs:[[-1,-3,0],[0,-3,-1]]},{label:"Upper",runs:[[0,1,4],[1,0,4]]}]};
  assert.equal(interiorAreaLabelAt(regions,[-3,-1]),"Interior 1");
  assert.equal(interiorAreaLabelAt(regions,[1,0]),"Interior 2");
  assert.equal(interiorAreaLabelAt(regions,[0,0]),null);
  assert.equal(interiorAreaLabelAt(regions,[0,1000]),null);
});

test("legends reuse DOM on camera changes and rebuild when labels or colors change",()=>{
  let creates=0;
  const make=()=>({children:[],setAttribute(){},append(...nodes){this.children.push(...nodes);}});
  const doc={createElement(){creates++;return make();}},node={children:[],replaceChildren(...nodes){this.children=nodes;}};
  const layers=[{label:"Interior 1",color:"#e9784077"},{label:"Interior 2",color:"#b777d577"}];
  renderRegionLegend(doc,node,layers);const original=[...node.children],initialCreates=creates;
  for(let frame=0;frame<100;frame++)renderRegionLegend(doc,node,layers.map(layer=>({...layer})));
  assert.equal(creates,initialCreates);assert.deepEqual(node.children,original);
  renderRegionLegend(doc,node,[layers[0],{...layers[1],label:"Shared dual gate"}]);assert.ok(creates>initialCreates);
  const changed=[...node.children];node.replaceChildren();renderRegionLegend(doc,node,layers);
  assert.equal(node.children.length,2);assert.notDeepEqual(node.children,changed);
});

test("checkerboard uses one cached tile and one viewport fill with stable world phase",()=>{
  const tileFills=[],fills=[],translates=[],scales=[],patterns=[];let tiles=0,saves=0,restores=0;
  const tileContext={fillRect(...args){tileFills.push([this.fillStyle,...args]);}};
  const doc={createElement(tag){assert.equal(tag,"canvas");tiles++;return {getContext:()=>tileContext};}};
  const ctx={createPattern(tile,repeat){assert.equal(tile.width,2);assert.equal(tile.height,2);assert.equal(repeat,"repeat");const pattern={};patterns.push(pattern);return pattern;},
    save(){saves++;},restore(){restores++;},translate(...args){translates.push(args);},scale(...args){scales.push(args);},fillRect(...args){fills.push(args);}};
  const options={width:1920,height:1080,scale:4.5,origin:[-13.5,27],light:"#fff",dark:"#000"};
  for(let frame=0;frame<100;frame++)assert.equal(paintCheckerboard(doc,ctx,options),true);
  assert.equal(tiles,1);assert.equal(patterns.length,1);assert.equal(tileFills.length,3);assert.equal(fills.length,100);
  assert.deepEqual(translates[0],[4.5,0]);assert.deepEqual(scales[0],[4.5,4.5]);
  assert.deepEqual(fills[0],[-1,-0,1920/4.5,1080/4.5]);assert.equal(saves,restores);
  assert.equal(paintCheckerboard(doc,{},options),false,"Unsupported contexts keep the cell fallback");
});

test("current BLACK-input pockets retain old colors while the new upper area has its own shared legend and clipped coverage",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url),"utf8"));
  const template=templates.find(t=>t.source==="state_blocks/black_input_gate.txt"),regions=deviationRegions(template);
  const layers=interiorAreaLayers(regions),byId=new Map(layers.map(layer=>[layer.areaId,layer]));
  assert.deepEqual(layers.map(layer=>layer.areaId),["interior-1","interior-2","interior-3","interior-4","interior-5","interior-6","interior-7"]);
  for(const [index,color]of ["#e9784077","#b777d577","#e5c34e77","#54b5aa77","#e77caa77","#9fb85177","#7c92db77"].entries())
    assert.equal(byId.get(`interior-${index+1}`).color,color);
  assert.equal(byId.get("interior-4").label,"Interior 4");assert.equal(byId.get("interior-7").label,"Interior 7");
  assert.equal(interiorAreaLabelAt(regions,[27,67]),byId.get("interior-4").label);
  assert.equal(interiorAreaLabelAt(regions,[27,68]),byId.get("interior-7").label);
  const visible=[];for(const layer of layers)forEachVisibleRegionRun(layer,{minX:27,maxX:27,minY:67,maxY:68},(y,left,right)=>visible.push([layer.areaId,y,left,right]));
  assert.deepEqual(visible,[["interior-4",67,27,27],["interior-7",68,27,27]]);
  assert.deepEqual(interiorAreaLayers(JSON.parse(JSON.stringify(serializeDeviationRegions(regions)))),layers,"Saved review reports and live overlays share colors and coverage");
  assert.deepEqual(componentReviewInteriorLayers({componentSource:template.source},templates),layers,"The White-deviation reviewer shares the same pockets");
});

test("current Exit cuts and both full clock chambers reach the shared overlays and hover labels",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url),"utf8"));
  const exits=templates.filter(t=>/^transitions\/transition_exit(?:_with_white_input|_r_with_white_input)?\.txt$/.test(t.source));
  assert.equal(exits.length,3);
  for(const template of exits){
    const regions=deviationRegions(template),layers=interiorAreaLayers(regions);assert.equal(layers.length,2,template.source);
    assert.ok(areaLayerSquares(layers[0]).every(([x])=>x<22),template.source);
    assert.ok(areaLayerSquares(layers[1]).every(([x])=>x>22),template.source);
    assert.ok(layers[0].color!==layers[1].color);assert.equal(interiorAreaLabelAt(regions,[22,15]),null);
  }
  for(const source of ["transitions/fifty_move_rule_gate.txt","transitions/fifty_move_rule_gate_start.txt"]){
    const template=templates.find(t=>t.source===source),regions=deviationRegions(template),layers=interiorAreaLayers(regions);
    const right=layers.find(layer=>layer.areaId==="interior-3");assert.equal(right.color,"#e5c34e77");
    assert.ok(areaLayerSquares(right).some(at=>at.join()==="30,18"),source);
    assert.ok(areaLayerSquares(right).some(at=>at.join()==="24,24"),source);
    for(const at of [[30,18],[24,24],[20,24],[19,23],[18,22],[15,26],[16,26],[17,26],[16,25],[17,25],[17,24]])
      assert.equal(interiorAreaLabelAt(regions,at),right.label);
    assert.equal(interiorAreaLabelAt(regions,[18,20]),"Interior 2");
    assert.deepEqual(interiorAreaLayers(JSON.parse(JSON.stringify(serializeDeviationRegions(regions)))),layers);
    assert.deepEqual(componentReviewInteriorLayers({componentSource:source},templates),layers);
  }
});
