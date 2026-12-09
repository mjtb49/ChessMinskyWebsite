import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {isDeviationComponent,registerQueenBudget,deviationContext,deviationRegions,originalDeviationRegions,originalDeviationRegionSteps,classifyDeviationSquare,serializeDeviationRegions,authoredDeviationGeometry} from "../../../src/analysis/components/black-deviation-regions.js";
import {compileGateBishopEntranceGeometry} from "../../../src/strategy/white/gate-bishop-entrance.js";
import {deviationRegionLayers} from "../../../src/review/deviations/black-deviation-review.js";
import {componentLineBindings} from "../../../src/playback/component-lines.js";
import {instructionLines} from "../../../src/playback/instruction-lines.js";
import {finiteMoves,boardMove} from "../../../src/chess/finite-review-board.js";
import {whiteReleaseSafety} from "../../../src/strategy/release/white-queen-release.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
const bySource=new Map(templates.map(t=>[t.source,t]));
const regions=new Map(templates.map(t=>[t.source,deviationRegions(t)]));

test("original region caching shares only completed geometry for the same template",()=>{
  const template={source:"edited-component",width:4,height:4,pieces:[]};
  const cancelled=originalDeviationRegionSteps(template);
  assert.equal(cancelled.next().done,false);
  cancelled.return();
  const resumed=originalDeviationRegionSteps(template);
  assert.equal(resumed.next().done,false);
  // The direct request finishes while the stepped caller is paused.
  const original=originalDeviationRegions(template);
  let step=resumed.next();
  while(!step.done)step=resumed.next();
  assert.equal(step.value,original);
  assert.deepEqual(originalDeviationRegionSteps(template).next(),{done:true,value:original});
  assert.ok(original.uncertain.has("2,2"));

  const edited={...template,pieces:[[2,2,"pawnsW"]]};
  const stages=originalDeviationRegionSteps(edited);
  step=stages.next();
  while(!step.done)step=stages.next();
  assert.equal(originalDeviationRegions(edited),step.value);
  assert.equal(step.value.uncertain.has("2,2"),false);
  assert.deepEqual(deviationRegions(template,[[1,1]]).seeds,[[1,1]]);
  assert.deepEqual(originalDeviationRegions(template).seeds,[]);
});

test("single-piece templates are excluded and transition components receive no register queens",()=>{
  for(const t of templates) {
    assert.equal(isDeviationComponent(t),!t.source.startsWith("single_pieces/"));
    assert.equal(registerQueenBudget(t),t.source.startsWith("single_pieces/")||t.source.startsWith("transitions/")?0:3);
    assert.equal(deviationContext(t).excluded,!isDeviationComponent(t));
  }
});

test("HALT chamber receives all three register queens while HALT wall primitives still require assembly context",()=>{
  const halt=deviationContext("state_caps/halt_state_top.txt");
  assert.equal(halt.registerQueens,3);assert.equal(halt.kind,"halt-local");assert.equal(halt.required,false);
  assert.match(halt.notes[0],/all three Black register queens/);
  for(const source of ["misc/halt_state_middle.txt","state_caps/halt_state_bottom.txt"]){
    assert.equal(registerQueenBudget(source),3);assert.equal(deviationContext(source).required,true);
  }
});

test("JZ register-facing pockets are exterior even though the state queen can capture outward through them",()=>{
  const template=bySource.get("state_blocks/jz.txt"),r=regions.get(template.source);
  assert.ok(authoredDeviationGeometry[template.source].seeds.some(p=>p[0]===28&&p[1]===49));
  let board=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));board.set("28,49","queensW");
  assert.equal(board.get("26,51"),"pawnsB");
  assert.ok(finiteMoves([28,49],"queensW",board,r.bounds).has("26,51"));
  board=boardMove(board,[28,49],[26,51]).board;
  assert.ok(finiteMoves([26,51],"queensW",board,r.bounds).has("23,54"));
  for(const point of [[27,50],[26,51],[25,52],[24,53],[23,54],[75,50],[76,51],[77,52],[78,53],[79,54]])
    assert.equal(classifyDeviationSquare(r,point),"exterior",`${point}: outside the authored JA/JB threshold`);
  for(const point of [[28,49],[74,49]])assert.equal(classifyDeviationSquare(r,point),"entry");
  for(const point of [[28,48],[29,50],[74,48],[73,50],[48,60]])assert.equal(classifyDeviationSquare(r,point),"interior");
  // Outward geometric reachability alone cannot move an authored interface's
  // exterior boundary. Removing a critical pawn cannot move that boundary.
  for(const removed of [[[26,51]],[[76,51]],[[26,51],[76,51]]]) {
    const changed={...template,pieces:template.pieces.filter(p=>!removed.some(at=>at[0]===p[0]&&at[1]===p[1]))};
    assert.deepEqual(serializeDeviationRegions(deviationRegions(changed)),serializeDeviationRegions(r));
  }
});

test("Black-input finite thresholds separate the S-facing pocket from the inward route and lower gates",()=>{
  const r=regions.get("state_blocks/black_input_gate.txt");
  assert.equal(classifyDeviationSquare(r,[31,44]),"entry");
  for(let y=51;y<=79;y++)assert.equal(classifyDeviationSquare(r,[35,y]),"entry",`35,${y}`);
  for(const y of [49,50])assert.notEqual(classifyDeviationSquare(r,[35,y]),"entry",`35,${y}: author excludes these two squares from the entrance mask`);
  for(const point of [[32,44],[35,48],[35,80],[36,80],[36,79],[39,44]])assert.equal(classifyDeviationSquare(r,point),"exterior");
  for(const point of [[31,43],[30,44],[34,79],[31,33],[28,32],[27,65],[13,17]])assert.equal(classifyDeviationSquare(r,point),"interior");
  for(const point of [[35,100],[35,-100],[31,-100]])assert.equal(classifyDeviationSquare(r,point),"exterior","Finite thresholds are not rays");
});

test("browser metadata and source flags produce identical regions for every bundled component",async()=>{
  for(const t of templates) {
    const raw=JSON.parse(await readFile(new URL(`../../../data/components/${t.source}`,import.meta.url),"utf8"));
    assert.deepEqual(serializeDeviationRegions(deviationRegions({...t,flags:raw.flags})),serializeDeviationRegions(regions.get(t.source)),t.source);
  }
});

test("every authored component and instruction queen stop is interior or entry",()=>{
  const verify=(source,p)=>assert.ok(["entry","interior"].includes(classifyDeviationSquare(regions.get(source),p)),`${source}: ${p}`);
  for(const b of componentLineBindings)for(const n of Object.values(b.line.nodes))for(const e of n.edges??[])
    if(e.actor==="stateQueen"&&typeof e.to==="string")verify(b.source,b.line.squares[e.to].map((v,i)=>v+b.offset[i]));
  const states=[],components=[],parts=[];
  const specs=[["increment","inc",null],["jump if zero & decrement","jzdec","state_blocks/jz.txt"],
    ["readblack","black_input","state_blocks/black_input_gate.txt"],["halt","halt",null]];
  for(const [state,[kind,stem,core]]of specs.entries()) {
    states.push([state,0,0,0,0,0,[kind,0,[0,0]]]);
    for(const source of [`state_caps/${stem}_state_top.txt`,`misc/${stem}_state_middle.txt`,`state_caps/${stem}_state_bottom.txt`,
      ...(core?[core]:[]),...(kind!=="halt"?["state_blocks/gate_bottom_to_top.txt"]:[])]) {
      const index=templates.findIndex(t=>t.source===source),part={source,index,x:0,y:-1000*parts.length,state};
      parts.push(part);components.push([index,part.x,part.y,[state]]);
    }
  }
  for(const i of instructionLines({states,overview:{components}},templates))for(const n of Object.values(i.line.nodes))for(const e of n.edges??[])
    if(e.actor==="stateQueen"&&typeof e.to==="string") {
      const p=i.square(e.to),part=parts.find(part=>part.state===i.state[0]&&p[0]>=part.x&&p[0]<part.x+templates[part.index].width
        &&p[1]>=part.y&&p[1]<part.y+templates[part.index].height);
      assert.ok(part,`Instruction stop belongs to a component: ${i.line.id}/${e.to}`);
      verify(part.source,[p[0]-part.x,p[1]-part.y]);
    }
  for(const [source,r]of regions)for(const square of r.interior)assert.equal(r.exterior.has(square),false,`${source}: exterior re-entry at ${square}`);
});

test("external vertical entry rays include their first White cap and stop there",()=>{
  const r=regions.get("state_caps/inc_state_bottom.txt");
  for(const p of [[89,19],[90,18]])assert.equal(classifyDeviationSquare(r,p),"exterior");
  assert.equal(classifyDeviationSquare(r,[122,16]),"interior");
  assert.equal(classifyDeviationSquare(r,[132,16]),"interior","The gate bishop square remains capturable interior");
  assert.deepEqual(r.entryRays,[{x:8,y:29,direction:1},{x:52,y:9,direction:1},{x:96,y:29,direction:1},{x:140,y:9,direction:1}]);
  const board=new Map(bySource.get(r.source).pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  for(const {x,y}of r.entryRays) {
    assert.ok(board.get(`${x},${y}`).endsWith("W"));
    for(const at of [y,y+1,54,100])assert.equal(classifyDeviationSquare(r,[x,at]),"entry");
    assert.notEqual(classifyDeviationSquare(r,[x,y-1]),"entry");
    assert.equal(classifyDeviationSquare(r,[x,-100]),"exterior");
  }
  const top=regions.get("state_caps/inc_state_top.txt");
  for(const y of [-100,0,25,26,33,34,52,100])assert.equal(classifyDeviationSquare(top,[22,y]),"entry");
  for(const y of [27,28,29,30,31,32])assert.notEqual(classifyDeviationSquare(top,[22,y]),"entry","Opposed external rays do not fill the White wall gap");
  for(const [source,x]of [["state_caps/inc_state_top.txt",136],["state_blocks/black_input_gate.txt",27],
    ["state_blocks/jz.txt",48],["transitions/fifty_move_rule_gate.txt",22]])
    assert.equal(classifyDeviationSquare(regions.get(source),[x,-100]),"exterior",`${source}: internal connector creates no external ray`);
  for(const [source,point]of [["state_caps/inc_state_top.txt",[136,30]],["state_blocks/black_input_gate.txt",[27,65]],
    ["state_blocks/jz.txt",[48,60]],["transitions/fifty_move_rule_gate.txt",[22,20]]])
    assert.equal(classifyDeviationSquare(regions.get(source),point),"interior",`${source}: internal connector remains interior`);
});

test("the WHITE-input horizontal pipe begins after square 4 in both hands and joined coordinates",()=>{
  const has=(runs,x,y)=>runs.some(([row,a,b])=>row===y&&x>=a&&x<=b);
  for(const hand of ["l","r"]){
    const source=`transitions/transition_entrance_${hand}_with_white_input.txt`,template=bySource.get(source);
    const regions=serializeDeviationRegions(deviationRegions(template));
    assert.equal(classifyDeviationSquare(regions,[39,42]),"interior");
    assert.equal(regions.interiorAreas.find(area=>has(area.runs,39,42)).id,"interior-2");
    for(let x=40;x<=43;x++)assert.equal(classifyDeviationSquare(regions,[x,42]),"entry");
    const joined=compileGateBishopEntranceGeometry({components:[{source,offset:[100,200],regions}]});
    const blue=x=>joined.rows.some(row=>row.y===242&&x>=row.minX&&x<=row.maxX);
    assert.equal(blue(139),false);assert.equal(blue(140),true);
    // An archived report contains the earlier corridor. Its current overlay
    // should still show the author's revised endpoint.
    const archived={...template,regions:{...regions,runs:{...regions.runs,corridors:[[42,39,43]]}}};
    const overlay=deviationRegionLayers({template:archived}).find(layer=>layer.id==="entranceCorridors");
    assert.equal(has(overlay.runs,39,42),false);assert.equal(has(overlay.runs,40,42),true);
  }
});

test("the transition entrance pipe ends before its internal queen arrival and trapped bishop endpoints",()=>{
  const sources=["transitions/transition_entrance_r.txt","transitions/transition_entrance_l.txt",
    "transitions/transition_entrance_r_with_white_input.txt","transitions/transition_entrance_l_with_white_input.txt"];
  for(const source of sources) {
    const template=bySource.get(source),r=regions.get(source);
    assert.deepEqual(r.entryRays,[{x:22,y:10,direction:-1}],source);
    for(const y of [-100,0,9,10])assert.equal(classifyDeviationSquare(r,[22,y]),"entry",`${source}: incoming pipe ${y}`);
    for(const at of [[22,11],[22,15],[20,13],[22,25]])assert.equal(classifyDeviationSquare(r,at),"interior",`${source}: internal gate square ${at}`);
    assert.equal(classifyDeviationSquare(r,[22,35]),"entry","The outgoing diagonal keeps its separately authored corridor");
    const board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
    board.delete("22,15");board.set("20,13","bishopsB");board.set("22,11","queensW");
    const before=whiteReleaseSafety(board,{template,stateQueen:[22,11],regions:r});
    assert.ok(before.violations.some(v=>v.kind==="state-queen-capturable"&&v.from.join()==="20,13"&&v.to.join()==="22,11"),
      "The manuscript's intentional attack on Q1 must still force the state queen to move");
    for(const to of [[22,35],...(source.includes("white_input")?[[22,25]]:[])]) {
      const after=boardMove(board,[22,11],to).board;
      const gateViolations=position=>whiteReleaseSafety(position,{template,stateQueen:to,regions:r}).violations.filter(v=>
        v.kind==="state-queen-capturable"||["20,13","22,15"].includes(v.from.join()));
      // The WHITE variant's cut horizontal corridor independently needs its
      // neighboring pieces. This check certifies only the actual gate actors.
      assert.deepEqual(gateViolations(after),[],`${source}: authored forward move ${to}`);
      for(const target of finiteMoves([20,13],"bishopsB",after,r.bounds,true))
        assert.equal(classifyDeviationSquare(r,target.split(",").map(Number)),"interior",`${source}: alpha remains confined at ${target}`);
      const restored=boardMove(after,[20,13],[22,15]).board;
      assert.deepEqual(gateViolations(restored),[],`${source}: beta closes the internal gate`);
      // A changed board really threatening the incoming pipe must still fail.
      const escape=new Map(after);escape.set("23,9","bishopsB");
      assert.ok(whiteReleaseSafety(escape,{template,stateQueen:to,regions:r}).violations.some(v=>
        v.kind==="black-piece-can-reach-entrance"&&v.from.join()==="23,9"&&v.to.join()==="22,10"),
        `${source}: the real external entrance remains strictly protected`);
    }
  }
});

test("capturing a Black boundary piece cannot flood through exterior and re-enter a second chamber",()=>{
  const pieces=[];
  for(let y=1;y<=5;y++)for(let x=0;x<9;x++) {
    const room=y>=2&&y<=4&&((x>=1&&x<=3)||(x>=5&&x<=7));
    if(!room)pieces.push([x,y,y===1&&(x===2||x===6)?"pawnsB":"pawnsW"]);
  }
  const r=deviationRegions({source:"Test/separate rooms",width:9,height:7,pieces},[[2,3]]);
  assert.equal(classifyDeviationSquare(r,[2,1]),"interior");
  assert.equal(classifyDeviationSquare(r,[2,0]),"exterior");
  assert.equal(classifyDeviationSquare(r,[6,1]),"exterior");
  assert.equal(classifyDeviationSquare(r,[6,3]),"exterior");
});

test("the inclusive cap of an external entry ray cannot seed a chamber beyond a blocked pipe",()=>{
  const pieces=[];
  for(let y=0;y<7;y++)for(let x=0;x<9;x++) {
    const room=(y>=1&&y<=2&&x>=1&&x<=3)||(y>=4&&y<=5&&x>=5&&x<=7),pipe=x===4&&y!==3;
    if(!room&&!pipe)pieces.push([x,y,"pawnsW"]);
  }
  const r=deviationRegions({source:"Test/sealed pipe",width:9,height:7,pieces,flags:{pathEntrance:{north:["4,0"]}}},[[2,1]]);
  assert.equal(classifyDeviationSquare(r,[2,1]),"interior");
  for(const y of [-100,0,1,2,3])assert.equal(classifyDeviationSquare(r,[4,y]),"entry");
  for(const y of [4,5,100])assert.equal(classifyDeviationSquare(r,[4,y]),"exterior");
  assert.equal(classifyDeviationSquare(r,[6,5]),"exterior","No stop or reachable port seeds the upper chamber");
});

test("gate bishop phases preserve geometric interior and unknown routes stay explicitly uncertain",()=>{
  const template=bySource.get("state_caps/inc_state_bottom.txt");
  const moved={...template,pieces:template.pieces.map(p=>p[0]===132&&p[1]===16&&p[2]==="bishopsB"?[136,12,p[2]]:p)};
  assert.deepEqual(deviationRegions(moved).runs,regions.get(template.source).runs);
  const unknown=deviationRegions({source:"Test/no authored route",width:4,height:4,pieces:[]});
  assert.equal(unknown.complete,false);assert.equal(classifyDeviationSquare(unknown,[2,2]),"uncertain");
  assert.ok(unknown.uncertainties.length);
});

test("compact run payloads preserve coordinate classification without serializing square sets",()=>{
  for(const [source,r]of regions) {
    const compact=JSON.parse(JSON.stringify(serializeDeviationRegions(r)));
    assert.equal(compact.interior,undefined);
    assert.equal(compact.entryFiles,undefined);
    for(const p of [...authoredDeviationGeometry[source].seeds,...r.specialEntrances,
      ...r.entryRays.flatMap(ray=>[[ray.x,ray.y],[ray.x,ray.y+1000*ray.direction],[ray.x,ray.y-ray.direction]]),
      [0,0],[r.bounds.maxX,r.bounds.maxY],[-1,-1]])
      assert.equal(classifyDeviationSquare(compact,p),classifyDeviationSquare(r,p),`${source}: ${p}`);
  }
});
