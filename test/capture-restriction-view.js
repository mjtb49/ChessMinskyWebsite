import test from "node:test";
import assert from "node:assert/strict";
import {captureRestrictionReport} from "../dist/capture-restrictions.js";
import {CAPTURE_RESTRICTION_COLOR,captureRestrictionCandidateText,captureRestrictionView,paintCaptureRestrictions,createCaptureRestrictionInspector} from "../dist/capture-restriction-view.js";

function fixture(analyze){
  const elements=new Map(),make=tag=>({tagName:tag,children:[],value:"",checked:false,hidden:false,attributes:{},
    replaceChildren(...children){this.children=children;},setAttribute(name,value){this.attributes[name]=value;}});
  const element=id=>{if(!elements.has(id))elements.set(id,make("div"));return elements.get(id);};
  const document={createElement:make,getElementById:element};let renders=0;
  const view=createCaptureRestrictionInspector({document,prefix:"test",analyze,onChange:()=>renders++});
  return {view,$:name=>element(`test-${name}`),get renders(){return renders;}};
}
const report=(to=[2,2])=>({complete:true,scope:"Current finite-board checks only.",targets:[{to,piece:"bishopsB",hasRestrictions:true,summary:"Capturer-dependent checks.",candidates:[
  {from:[1,1],piece:"queensW",status:"forbidden",reason:"Vacating this origin opens the Black rook's ray.",defenders:[{from:[4,4],piece:"rooksB"}]},
  {from:[3,1],piece:"pawnsW",status:"permitted",reason:"The blocker remains in place."}]}]});
const flush=()=>new Promise(resolve=>setTimeout(resolve,0));

test("real gate diagnostics preserve the permitted alternative and Black defender identity in the panel",async t=>{
  const template={source:"state_blocks/gate_bottom_to_top.txt",width:25,height:25,pieces:[
    [18,13,"bishopsB"],[18,14,"queensW"],[17,12,"pawnsW"],[18,16,"rooksB"]]};
  const f=fixture(captureRestrictionReport);t.after(()=>f.view.destroy());
  await f.view.setPosition(template,{template,board:new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p])),targets:[[18,13]]});
  f.$("restrictions").checked=true;await f.$("restrictions").onchange();
  assert.equal(f.$("restriction-panel").hidden,false);
  assert.match(f.$("restriction-select").children[0].textContent,/^Black bishop \(18,13\).*\(2 candidates\)$/);
  const text=f.$("restriction-details").children.map(li=>li.textContent).join(" ");
  assert.match(text,/White queen \(18,14\): Forbidden/);assert.match(text,/Black rook at \(18,16\)/);
  assert.match(text,/White pawn \(17,12\): Permitted by these checks/);
  assert.match(f.$("restriction-note").textContent,/does not select White's next move/);
  f.view.inspect([18,12]);assert.match(f.$("restriction-target-note").textContent,/no occupied Black target.*No capture permission/);
});

test("hypothetical blocker replies and original immobile actors are explicit, never added to played history",()=>{
  const candidate={from:[1,0],piece:"pawnsW",status:"forbidden",reason:"This capture opens a pawn reply.",
    blackReply:{from:[1,1],to:[1,0],piece:"pawnsB"},violations:[{kind:"initially-immobile-black-piece-mobile",piece:"bishopsB",origin:[2,2],from:[2,2],to:[1,1]}]};
  const before=structuredClone(candidate),text=captureRestrictionCandidateText(candidate);
  assert.match(text,/bishop originally \(2,2\).*can reach \(1,1\)/);
  assert.match(text,/Hypothetical Black blocker reply \(1,1\).*\(1,0\).*has not been played/);assert.deepEqual(candidate,before);
});

test("joined fixtures check original neighboring Black actors and retain composite guardian identities",async t=>{
  const template={source:"misc/main.txt",width:10,height:6,pieces:[[8,1,"rooksW"]]},pieces=[...template.pieces,
    [12,2,"bishopsB"],[11,1,"pawnsB"],[11,3,"pawnsB"],[13,1,"pawnsB"],[13,3,"pawnsB"]];
  const context={pieces,bounds:{minX:0,minY:0,maxX:15,maxY:5},parts:[{source:template.source,width:10,height:6,offset:[0,0]},
    {source:"misc/neighbor.txt",width:6,height:6,offset:[10,0]}]};
  let input;const f=fixture(async options=>{input=options;return captureRestrictionReport(options);});t.after(()=>f.view.destroy());
  await f.view.setPosition(template,{template,context,board:new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p])),targets:[[11,1]]});
  f.$("restrictions").checked=true;await f.$("restrictions").onchange();
  assert.ok(input.baseline.immobileActors.some(actor=>actor.origin.join()==="12,2"));
  assert.deepEqual(input.actorLocations.get("12,2"),[12,2]);assert.ok(input.policy.actors.some(actor=>actor.origin.join()==="8,1"));
  const target=f.view.view.targets.get("11,1"),candidate=target.candidates[0];
  assert.equal(candidate.status,"forbidden");assert.ok(candidate.violations.some(v=>v.origin?.join()==="12,2"));
  assert.match(f.$("restriction-details").children[0].textContent,/bishop.*\(12,2\)/);
});

test("restriction paint clips occupied targets, adds only inset dashed strokes and retains exposure fills",()=>{
  const r=report();r.targets.push({to:[1000,1000],piece:"pawnsB",hasRestrictions:true,candidates:[]},
    {to:[3,2],piece:"pawnsB",hasRestrictions:false,candidates:[]});
  const strokes=[],dashes=[],ctx={save(){},restore(){},setLineDash(value){dashes.push(value);},strokeRect(...rect){strokes.push({rect,color:this.strokeStyle});},fillRect(){assert.fail("Restrictions must not recolor exposed squares");}};
  paintCaptureRestrictions(ctx,captureRestrictionView(r),{minX:0,maxX:4,minY:0,maxY:4},([x,y])=>[x*20,y*20],20);
  assert.deepEqual(strokes,[{rect:[43.6,43.6,12.8,12.8],color:CAPTURE_RESTRICTION_COLOR}]);assert.ok(dashes[0].every(n=>n>0));
});

test("inspection and camera redraws reuse a position result; replacing or disabling cancels stale work",async t=>{
  const jobs=[],calls=[],f=fixture(input=>{calls.push(input);return new Promise(resolve=>jobs.push(resolve));});t.after(()=>f.view.destroy());
  const board=new Map([["2,2","bishopsB"]]);await f.view.setPosition(1,{template:{source:"fixture"},board});assert.equal(calls.length,0);
  f.$("restrictions").checked=true;const old=f.$("restrictions").onchange();await flush();
  assert.equal(calls.length,1);assert.notEqual(calls[0].board,board,"The asynchronous report receives a position snapshot");
  const next=f.view.setPosition(2,{template:{source:"fixture"},board:new Map([["4,4","bishopsB"]])});await flush();
  assert.equal(calls[0].isCurrent(),false);jobs[0](report());await old;assert.equal(f.view.view,null);
  jobs[1](report([4,4]));await next;assert.ok(f.view.view.targets.has("4,4"));
  for(let i=0;i<100;i++){f.view.inspect([4,4]);f.view.labelAt([4,4]);f.view.paint({save(){},restore(){},setLineDash(){},strokeRect(){}},{minX:0,maxX:8,minY:0,maxY:8},at=>at,10);}
  assert.equal(calls.length,2);
  f.$("restrictions").checked=false;await f.$("restrictions").onchange();f.$("restrictions").checked=true;await f.$("restrictions").onchange();assert.equal(calls.length,2);
  const pending=f.view.setPosition(3,{template:{source:"fixture"},board});await flush();f.view.destroy();assert.equal(calls[2].isCurrent(),false);
  jobs[2](report());await pending;assert.equal(f.view.view,null,"A destroyed view ignores its pending answer");
});
