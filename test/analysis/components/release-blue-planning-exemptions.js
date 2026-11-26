import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {whiteReleaseSafety} from "../../../src/strategy/release/white-queen-release.js";
import {compileReleaseInvariants} from "../../../src/analysis/components/release-invariants.js";
import {authoredGateBishopGroups} from "../../../src/strategy/white/white-strategy.js";
import {BLUE_ENTRANCE_EXEMPT_ACTORS} from "../../../src/analysis/components/black-component-criteria.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {boardMove,finiteMoves} from "../../../src/chess/finite-review-board.js";

const boardOf=pieces=>new Map(pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
const blueFrom=(result,from)=>result.violations.filter(v=>v.kind==="black-piece-can-reach-entrance"&&v.from.join()===from.join());

test("planner safety honors both actual original named actors in the real component geometry",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  for(const rule of BLUE_ENTRANCE_EXEMPT_ACTORS){
    const template=templates.find(t=>t.source===rule.source),board=boardOf(template.pieces),regions=deviationRegions(template);
    const baseline=compileReleaseInvariants(template,{gateBishopGroups:authoredGateBishopGroups(template.source)});
    const options={template,regions,baseline,stateQueen:null};
    const historical=whiteReleaseSafety(board,{...options,baseline:{...baseline,blueEntranceExemptActors:[]}});
    assert.ok(blueFrom(historical,rule.localOrigin).length,"The regression must expose a real formerly rejected blue target");
    assert.deepEqual(blueFrom(whiteReleaseSafety(board,options),rule.localOrigin),[]);
    const to=blueFrom(historical,rule.localOrigin)[0].to;
    assert.ok(finiteMoves(rule.localOrigin,rule.piece,board,regions.bounds,true).has(to.join()));
    const moved=boardMove(board,rule.localOrigin,to),history=[{...moved.move,side:"B"}];
    assert.deepEqual(blueFrom(whiteReleaseSafety(moved.board,{...options,history}),to),[]);
    const threatened=whiteReleaseSafety(board,{...options,stateQueen:to});
    assert.ok(threatened.violations.some(v=>v.kind==="state-queen-capturable"&&v.from.join()===rule.localOrigin.join()),"Blue exemption never waives state-queen safety");
  }
});

test("planner preserves joined original offsets and explicit setup locations without exempting replacements",()=>{
  for(const rule of BLUE_ENTRANCE_EXEMPT_ACTORS){
    const offset=[60,40],origin=rule.localOrigin.map((n,i)=>n+offset[i]),start=[origin[0]+2,origin[1]+2],next=[start[0]+1,start[1]+(rule.piece==="bishopsB"?1:0)];
    const other=[origin[0]-2,origin[1]-2],original=boardOf([[...origin,rule.piece],[...other,rule.piece]]);
    const template={source:"joined/test",width:140,height:100,pieces:[...original].map(([at,piece])=>[...at.split(",").map(Number),piece])};
    const baseline=compileReleaseInvariants(template,{initialBoard:original,parts:[{source:rule.source,offset}]});
    assert.deepEqual(baseline.blueEntranceExemptActors.map(a=>a.origin),[origin]);
    const board=new Map(original);board.delete(origin.join());board.set(start.join(),rule.piece);
    const options={template,baseline,actorLocations:new Map([[origin.join(),start]]),stateQueen:null,
      regions:{bounds:{minX:0,maxX:139,minY:0,maxY:99},corridors:new Set([next.join()])}};
    assert.deepEqual(blueFrom(whiteReleaseSafety(board,options),start),[]);
    const moved=boardMove(board,start,next);
    assert.deepEqual(blueFrom(whiteReleaseSafety(moved.board,{...options,history:[{...moved.move,side:"B"}]}),next),[]);
    const replacement=new Map(original);replacement.delete(other.join());
    const history=[{from:[origin[0],origin[1]+1],to:origin,piece:"queensW",captured:rule.piece,side:"W"},
      {from:other,to:origin,piece:rule.piece,captured:"queensW",side:"B"}];
    const target=[origin[0]+1,origin[1]+(rule.piece==="bishopsB"?1:0)];
    const result=whiteReleaseSafety(replacement,{template,baseline,history,stateQueen:null,regions:{bounds:options.regions.bounds,corridors:new Set([target.join()])}});
    assert.ok(blueFrom(result,origin).length,"A same-kind replacement must retain blue restrictions");
  }
});

test("named blue planning exemption retains missing-neighbor geometry diagnostics",()=>{
  const rule=BLUE_ENTRANCE_EXEMPT_ACTORS[0],template={source:rule.source,width:30,height:30,pieces:[[...rule.localOrigin,rule.piece]]};
  const result=whiteReleaseSafety(boardOf(template.pieces),{template,stateQueen:null,regions:{bounds:{minX:0,maxX:29,minY:0,maxY:29},entryRays:[{x:22,y:23,direction:1}]}});
  assert.equal(blueFrom(result,rule.localOrigin).length,0);
  assert.ok(result.violations.some(v=>v.kind==="black-piece-needs-neighbor-context"&&v.to.join()==="22,30"),"An exempt blue target outside the supplied board still needs its actual geometry");
});
