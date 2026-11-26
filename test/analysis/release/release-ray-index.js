import test from "node:test";
import assert from "node:assert/strict";
import {ReleasePositionMap,releaseBoardMove} from "../../../src/strategy/release/release-position-map.js";
import {nearestReleaseRayPieces} from "../../../src/strategy/release/release-ray-index.js";
import {chooseNewlyFreedWhiteQueen} from "../../../src/strategy/release/white-queen-release.js";

// Independent copy of the former full-board scan, including arbitrary exterior
// coordinates and Map's occupancy order. Compare the actual nearest pieces,
// not just the queens that might later survive the policy's safety checks.
function scan(board,to){
  const nearest=new Map();
  for(const [at,piece]of board){
    const from=at.split(",").map(Number),dx=from[0]-to[0],dy=from[1]-to[1],n=Math.max(Math.abs(dx),Math.abs(dy));
    if(!n||dx!==0&&dy!==0&&Math.abs(dx)!==Math.abs(dy))continue;
    const direction=`${Math.sign(dx)},${Math.sign(dy)}`,old=nearest.get(direction);
    if(!old||n<old.distance)nearest.set(direction,{from,piece,distance:n});
  }
  return nearest;
}
const ordered=nearest=>[...nearest].sort(([a],[b])=>a.localeCompare(b));
const check=(board,to)=>assert.deepEqual(ordered(nearestReleaseRayPieces(board,to)),ordered(scan(board,to)),JSON.stringify(to));

test("indexed rays preserve captures, overrides, returns and pieces beyond the component boundary",()=>{
  let board=new ReleasePositionMap([["0,0","queensW"],["1,1","pawnsB"],["3,3","bishopsB"],
    ["-5,5","queensW"],["0,-1000000000000","pawnsW"],["1000000000000,0","queensB"],["-4,0","pawnsW"]]);
  const root=board;
  for(const [from,to]of [[[0,0],[1,1]],[[1,1],[2,2]],[[2,2],[0,0]],[[3,3],[1,1]]]){
    board=releaseBoardMove(board,from,to).board;
    for(const target of [[0,0],[1,1],[2,2],[0,5],[-4,0],[1000000000000,1000000000000]])check(board,target);
    check(root,[0,0]);
  }
  board.set("-4,0","queensB");check(board,[0,0]);
  board.delete("-4,0");board.set("-4,0","queensW");check(board,[0,0]);
  board.clear();board.set("1000000000000,1000000000000","queensW");check(board,[0,0]);
});

test("random branch edits give the same eight nearest rays as the original full scan",()=>{
  let seed=94625;const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
  const pieces=["queensW","pawnsW","bishopsB","pawnsB","rooksW",undefined],entries=new Map();
  for(let i=0;i<1200;i++)entries.set(`${random(81)-40},${random(81)-40}`,pieces[random(pieces.length)]);
  const root=new ReleasePositionMap(entries),states=[root];
  for(let step=0;step<2400;step++){
    const parent=states[random(states.length)],board=parent.fork();
    for(let edit=0;edit<5;edit++){
      const at=`${random(101)-50},${random(101)-50}`;
      if(random(3)===0)board.delete(at);else board.set(at,pieces[random(pieces.length)]);
    }
    if(step%179===0)board.clear();
    for(let q=0;q<3;q++)check(board,[random(111)-55,random(111)-55]);
    check(parent,[0,0]);states.push(board);if(states.length>30)states.splice(1,1);
  }
});

test("forks share one lazy baseline index while generic and extreme-coordinate boards retain the exact scan",()=>{
  const board=new ReleasePositionMap([["2,2","queensW"],["4,4","pawnsW"],["-2,2","queensW"]]);
  let enumerations=0;const iterator=board.base[Symbol.iterator].bind(board.base);
  board.base[Symbol.iterator]=function*(){enumerations++;yield* iterator();};
  nearestReleaseRayPieces(board,[0,0]);
  const branch=board.fork();branch.delete("2,2");branch.set("1,1","bishopsB");
  nearestReleaseRayPieces(branch,[0,0]);nearestReleaseRayPieces(board,[1,1]);
  assert.equal(enumerations,1,"baseline geometry is built once and reused by descendant positions");
  for(const entries of [
    [["9007199254740991,9007199254740990","queensW"],["-9007199254740991,-9007199254740990","pawnsB"]],
    [["01,1","pawnsW"],["1,1","queensW"],["2,2","pawnsB"]],
  ])for(const b of [new Map(entries),new ReleasePositionMap(entries)]){
    check(b,[0,0]);check(b,[9007199254740991,9007199254740991]);
  }
});

test("indexed discovery preserves the selected original wall queen and endpoint safety result",()=>{
  const template={source:"test/indexed-release.txt",width:8,height:8,
    pieces:[[4,2,"queensW"],[2,2,"queensW"],[3,3,"pawnsW"]]},
    history=[{from:[3,3],to:[3,4],piece:"pawnsW",captured:null}],
    board=new ReleasePositionMap(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  board.delete("3,3");board.set("3,4","pawnsW");
  const options={template,history},indexed=chooseNewlyFreedWhiteQueen(board,options),native=chooseNewlyFreedWhiteQueen(new Map(board),options);
  assert.equal(indexed.ok,true);assert.deepEqual(indexed.from,[2,2]);assert.deepEqual(indexed.to,[3,3]);assert.deepEqual(indexed,native);
});
