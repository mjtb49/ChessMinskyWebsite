import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {ReleasePositionMap,blackReleaseOccupants,releaseBoardMove} from "../../../src/strategy/release/release-position-map.js";
import {boardMove} from "../../../src/chess/finite-review-board.js";
import {auditWhiteQueenRelease,whiteQueenReleaseArrangements} from "../../../src/analysis/search/white-queen-release-audit.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";

test("forked release maps preserve native Map occupancy, insertion order and independent branches",()=>{
  let seed=7301;const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
  const input=new Map(Array.from({length:120},(_,i)=>[String(i),i])),root=new ReleasePositionMap(input);
  input.set("changed-outside",true);assert.equal(root.has("changed-outside"),false);
  const states=[[root,new Map(root)]];
  for(let step=0;step<12000;step++){
    const parent=states[random(states.length)],branch=[parent[0].fork(),new Map(parent[1])];
    for(let n=0;n<4;n++){
      const key=String(random(160)),operation=random(40);
      if(operation===0){branch[0].clear();branch[1].clear();}
      else if(operation<14)assert.equal(branch[0].delete(key),branch[1].delete(key));
      else {const value=random(8)===0?undefined:random(100);branch[0].set(key,value);branch[1].set(key,value);}
      assert.equal(branch[0].has(key),branch[1].has(key));assert.equal(branch[0].get(key),branch[1].get(key));
    }
    for(const [sparse,native]of [parent,branch]){assert.deepEqual([...sparse],[...native]);assert.equal(sparse.size,native.size);}
    states.push(branch);if(states.length>100)states.splice(1,1);
  }
});

test("release board metadata conservatively bounds every occupant independently in each fork",()=>{
  const root=new ReleasePositionMap([["-2,7","queensW"],["4,-1","knightsW"]],{trackOccupancy:true});
  const branch=root.fork(),expected={minX:-2,maxX:4,minY:-1,maxY:7};
  assert.deepEqual(root.occupiedBounds,expected);assert.equal(root.blackKingAbsent,true);
  assert.equal(root.blackQueenAbsent,true);
  branch.set("-2,7","queensB");assert.equal(branch.fork().blackQueenAbsent,false);assert.equal(root.blackQueenAbsent,true);
  branch.set("-8,12","kingsB");assert.equal(branch.blackKingAbsent,false);
  assert.deepEqual(branch.occupiedBounds,{...expected,minX:-8,maxY:12});
  branch.delete("-8,12");assert.deepEqual(root.occupiedBounds,expected);assert.equal(root.blackKingAbsent,true);
  branch.clear();branch.set("99,55","pawnsB");
  assert.deepEqual(branch.occupiedBounds,{minX:99,maxX:99,minY:55,maxY:55});assert.equal(branch.blackKingAbsent,true);
  assert.equal(branch.blackQueenAbsent,true);
  assert.equal(new ReleasePositionMap([["0,0","queensB"]],{trackOccupancy:true}).blackQueenAbsent,false);
  assert.equal(new ReleasePositionMap([["0,0","kingsB"]],{trackOccupancy:true}).blackKingAbsent,false);
  assert.equal(new ReleasePositionMap().occupiedBounds,undefined);
});

test("move copies preserve capture and vacated-square iteration order without mutating parents",()=>{
  const initial=new Map([["1,1","queensW"],["2,2","pawnsB"],["4,4","bishopsB"]]);
  let sparse=new ReleasePositionMap(initial),native=new Map(initial);
  for(const [from,to]of [[[1,1],[2,2]],[[2,2],[3,3]],[[3,3],[1,1]],[[4,4],[2,2]]]){
    const before=[...sparse],a=releaseBoardMove(sparse,from,to),b=boardMove(native,from,to);
    assert.deepEqual(a.move,b.move);assert.deepEqual([...a.board],[...b.board]);assert.deepEqual([...sparse],before);
    assert.deepEqual([...blackReleaseOccupants(a.board)],[...b.board].filter(([,piece])=>piece.endsWith("B")));
    sparse=a.board;native=b.board;
  }
});

test("Black occupant iteration retains original order for replacements, captures and reinsertions",()=>{
  const base=new ReleasePositionMap([["0,0","pawnsW"],["1,0","bishopsB"],["2,0","queensW"],["3,0","pawnsB"]]);
  const branch=base.fork();
  branch.set("2,0","pawnsB");branch.set("0,0","knightsB");
  branch.set("1,0","pawnsW");branch.set("4,0","rooksB");
  branch.delete("3,0");branch.set("3,0","bishopsB");
  for(const position of [base,branch,branch.fork(),new Map(branch)]){
    const expected=[...position].filter(([,piece])=>piece.endsWith("B"));
    assert.deepEqual([...blackReleaseOccupants(position)],expected);
  }
});

test("compact board storage preserves every searched reply, outcome and witness on a real release phase",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="transitions/transition_exit_r.txt"),arrangements=whiteQueenReleaseArrangements(templates).get(template.source);
  const regions=deviationRegions(template,arrangements.map(a=>a.stateQueenOrigin)),options={maxNodes:128,maxEdges:512,maxPlies:64};
  const compact=auditWhiteQueenRelease(template,[arrangements[0]],options,{regions,verifyKeys:true});
  const native=auditWhiteQueenRelease(template,[arrangements[0]],options,{regions,verifyKeys:true,compactBoards:false});
  assert.deepEqual(compact,native);assert.ok(compact.coverage.blackMoves>100);
});
