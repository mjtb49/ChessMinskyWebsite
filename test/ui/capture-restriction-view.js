import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CAPTURE_RESTRICTION_COLOR,createCaptureRestrictionInspector} from "../../src/ui/capture-restriction-view.js";

function fixture() {
  const elements=new Map(),createElement=()=>({replaceChildren(...children){this.children=children;}});
  const document={createElement,getElementById(id){if(!elements.has(id))elements.set(id,createElement());return elements.get(id);}};
  const view=createCaptureRestrictionInspector({document,prefix:"test",onChange(){},onLocate(){}});
  const toggle=document.getElementById("test-restrictions"),select=document.getElementById("test-restriction-select");
  return {document,view,toggle,select};
}

test("JZ displays and explains all ten named squares without requiring a Black occupant",()=>{
  const {templates}=JSON.parse(readFileSync(new URL("../../src/data/templates.json",import.meta.url)));
  const template=templates.find(item=>item.source==="state_blocks/jz.txt");
  const {document,view,toggle,select}=fixture();
  view.setGeometry(template);toggle.checked=true;toggle.onchange();
  assert.match(document.getElementById("test-restriction-note").textContent,/Orange dashed outlines.*White may capture only Black’s king/);
  const strokes=[],ctx={save(){},restore(){},setLineDash(dash){this.dash=dash;},strokeRect(...rect){
    strokes.push({rect,color:this.strokeStyle,dash:this.dash,width:this.lineWidth});
  }};
  const scale=20, inset=scale*.18, size=scale-2*inset;
  assert.equal(CAPTURE_RESTRICTION_COLOR,"#ffb14c");
  for(const [x,start] of [[78,44],[77,45]])for(let y=start;y<start+5;y++) {
    const square=[x,y];
    assert.ok(select.children.some(option=>option.value===square.join(",")));
    view.inspect(square);
    assert.match(document.getElementById("test-restriction-details").textContent,/original.*blockad/i);
    assert.match(view.labelAt(square),/White may capture only Black’s king/);
    const before=strokes.length;
    view.paint(ctx,{minX:x,maxX:x,minY:y,maxY:y},at=>at.map(n=>n*scale),scale);
    assert.equal(strokes.length,before+1,"Exactly one inset square is visible");
    assert.deepEqual(strokes.at(-1),{
      rect:[x*scale+inset,y*scale+inset,size,size],color:CAPTURE_RESTRICTION_COLOR,dash:[2.6,1.6],width:1.6,
    });
  }
  strokes.length=0;
  view.paint(ctx,{minX:77,maxX:78,minY:45,maxY:45},at=>at.map(n=>n*scale),scale);
  assert.deepEqual(strokes.map(({rect})=>rect[0]),[77*scale+inset,78*scale+inset],"Adjacent targets each have an outline");
  view.inspect([52,43]);
  assert.match(document.getElementById("test-restriction-details").textContent,/White may capture any Black occupant here, including a defended gate bishop with the state queen/);
  assert.equal(view.labelAt([52,43]),"");
  toggle.checked=false;toggle.onchange();assert.equal(view.labelAt([78,44]),"");
  const before=strokes.length;view.paint(ctx,{minX:0,minY:0,maxX:100,maxY:100},at=>at,1);
  assert.equal(strokes.length,before);
  view.setGeometry({source:"old/summary.txt"});toggle.checked=true;toggle.onchange();
  assert.equal(select.disabled,true);
  assert.match(document.getElementById("test-restriction-note").textContent,/Original geometry is unavailable/);
  view.inspect([78,44]);assert.equal(document.getElementById("test-restriction-details").textContent,"");
});

test("each HALT component explains its pawn-push exemption when White capture restrictions are shown",()=>{
  const {templates}=JSON.parse(readFileSync(new URL("../../src/data/templates.json",import.meta.url)));
  const {document,view,toggle}=fixture();
  const note=document.getElementById("test-restriction-note"),rules=document.getElementById("test-restriction-rules");
  toggle.checked=true;toggle.onchange();
  for(const source of ["state_caps/halt_state_top.txt","misc/halt_state_middle.txt","state_caps/halt_state_bottom.txt"]) {
    view.setGeometry(templates.find(item=>item.source===source));
    assert.match(note.textContent,/HALT exempts later Black pawn pushes.*direct blockers and immediate pawn recaptures/);
    assert.match(rules.textContent,/White always takes Black’s king/);
    if(source==="state_caps/halt_state_top.txt") {
      assert.equal(view.labelAt([25,20]),"","HALT’s original rook square requires a further pawn push");
      assert.match(view.labelAt([26,20]),/White capture restriction/,"The adjacent direct blocker stays marked");
    }
  }
  view.setGeometry(templates.find(item=>item.source==="state_caps/inc_state_top.txt"));
  assert.doesNotMatch(note.textContent,/HALT/);
});

test("all three tools label the capture-restriction toggle and its panel for White",()=>{
  for(const [name,prefix] of [["black-deviation-review","deviation"],["black-deviation-sandbox","sandbox"],["white-guardian-review","guardian"]]) {
    const html=readFileSync(new URL(`../../src/${name}.html`,import.meta.url),"utf8");
    assert.match(html,new RegExp(`aria-controls="${prefix}-restriction-panel" /> White capture restrictions</label>`));
    assert.match(html,new RegExp(`id="${prefix}-restriction-heading">White capture restrictions</h2>`));
  }
});
