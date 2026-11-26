import test from "node:test";
import assert from "node:assert/strict";
import {compileBlackComponentBoundary,checkBlackComponentBoundary,blackComponentBoundaryMove,trackBlackComponentActors} from "../../../src/analysis/components/black-component-boundary.js";
import {trackReleaseInvariantActors} from "../../../src/analysis/components/release-actor-tracking.js";
import {finiteMoves,boardMove} from "../../../src/chess/finite-review-board.js";
import {ReleasePositionMap} from "../../../src/strategy/release/release-position-map.js";

const bounds={minX:0,maxX:8,minY:0,maxY:8};
const boardOf=pieces=>new Map(pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
const edge=([x,y],b)=>x<=b.minX||x>=b.maxX||y<=b.minY||y>=b.maxY;
function fixture(pieces,options={}){
  const template={source:"synthetic/component.txt",width:9,height:9,pieces},board=boardOf(pieces);
  return {board,baseline:compileBlackComponentBoundary(template,{board,...options}),history:[]};
}
const check=f=>checkBlackComponentBoundary(f.board,f);
const advance=(f,from,to)=>{const next=boardMove(f.board,from,to);f.board=next.board;f.history.push(next.move);};

test("all non-register Black kinds may target edges but fail on their actual arrival",()=>{
  for(const [piece,from]of [["pawnsB",[4,1]],["rooksB",[4,4]],["bishopsB",[4,4]],["knightsB",[2,4]],["kingsB",[1,4]]]){
    const f=fixture([[...from,piece]]),target=blackComponentBoundaryMove(f.board,from,piece,bounds);assert.ok(target);
    assert.equal(check(f).ok,true,"A legal target is permitted");assert.ok(finiteMoves(from,piece,f.board,bounds,true).has(target.to.join(",")));
    advance(f,from,target.to);const v=check(f).violations[0];
    assert.equal(v.kind,"black-piece-reached-component-boundary",piece);assert.equal(v.requiresAdjoiningGeometry,false);
    assert.equal(v.actualMovePlayed,true);assert.equal(v.threatenedMove,undefined);assert.ok(edge(v.to,bounds));
    assert.deepEqual(v.move,target);assert.deepEqual(v.owner,{source:"synthetic/component.txt",...bounds});
  }
  for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
    const piece=dx&&dy?"bishopsB":"rooksB",board=boardOf([[4,4,piece]]);
    for(const [bx,by]of dx&&dy?[[1,1],[1,-1],[-1,1],[-1,-1]]:[[1,0],[-1,0],[0,1],[0,-1]])
      if(bx!==dx||by!==dy)board.set(`${4+bx},${4+by}`,"pawnsB");
    assert.deepEqual(blackComponentBoundaryMove(board,[4,4],piece,bounds)?.to,[4+dx*4,4+dy*4]);
  }
});

test("edge occupancy alone is harmless, and rays stop at either color before the edge",()=>{
  const immobile=fixture([[0,0,"pawnsB"],[0,-1,"pawnsW"]]);assert.equal(check(immobile).ok,true);
  const movingInward=boardOf([[0,4,"rooksB"],[-1,4,"pawnsB"],[0,3,"pawnsB"],[0,5,"pawnsB"],[7,4,"pawnsW"]]);
  assert.equal(blackComponentBoundaryMove(movingInward,[0,4],"rooksB",bounds),null,"A legal interior move does not itself violate the boundary rule");
  for(const piece of ["pawnsW","pawnsB"]){
    const board=boardOf([[4,4,"rooksB"],[3,4,"pawnsB"],[4,3,"pawnsB"],[4,5,"pawnsB"],[7,4,piece]]);
    assert.equal(blackComponentBoundaryMove(board,[4,4],"rooksB",bounds),null);
    board.delete("7,4");board.set("8,4",piece);
    assert.equal(Boolean(blackComponentBoundaryMove(board,[4,4],"rooksB",bounds)),piece==="pawnsW");
  }
  const inward=fixture([[0,4,"rooksB"]]);assert.equal(check(inward).ok,true);advance(inward,[0,4],[1,4]);assert.equal(check(inward).ok,true);
  const along=fixture([[0,4,"rooksB"]]);advance(along,[0,4],[0,5]);assert.equal(check(along).violations[0].kind,"black-piece-reached-component-boundary");
});

test("pawn pushes and captures, knight jumps, and king steps use legal destinations rather than source squares",()=>{
  const pawn=boardOf([[1,5,"pawnsB"],[1,4,"pawnsW"]]);assert.equal(blackComponentBoundaryMove(pawn,[1,5],"pawnsB",bounds),null);
  pawn.set("0,4","pawnsW");assert.deepEqual(blackComponentBoundaryMove(pawn,[1,5],"pawnsB",bounds)?.to,[0,4]);
  pawn.set("0,4","pawnsB");assert.equal(blackComponentBoundaryMove(pawn,[1,5],"pawnsB",bounds),null);
  const leap=fixture([[1,4,"knightsB"]]);assert.equal(check(leap).ok,true);advance(leap,[1,4],[-1,3]);const v=check(leap).violations[0];
  assert.equal(v.requiresAdjoiningGeometry,true,"The actual exterior landing needs its own geometry");
  assert.ok(edge(v.to,bounds));
  const king=boardOf([[0,4,"kingsB"]]);for(const [x,y]of [[-1,3],[-1,4],[-1,5],[0,3],[0,5]])king.set(`${x},${y}`,"pawnsB");
  assert.equal(blackComponentBoundaryMove(king,[0,4],"kingsB",bounds),null);
});

test("an empty exterior landing needs context while an explicit capture or supplied neighbor is definite",()=>{
  const f=fixture([[4,0,"pawnsB"]]);assert.equal(check(f).ok,true);advance(f,[4,0],[4,-1]);let v=check(f).violations[0];assert.deepEqual(v.to,[4,-1]);assert.equal(v.requiresAdjoiningGeometry,true);
  const capture=fixture([[4,0,"pawnsB"],[3,-1,"pawnsW"]]);advance(capture,[4,0],[3,-1]);v=check(capture).violations[0];assert.equal(v.requiresAdjoiningGeometry,false);assert.deepEqual(v.to,[3,-1]);
  const joined=fixture([[4,0,"pawnsB"]],{parts:[{source:"home",offset:[0,0],width:9,height:9},{source:"below",offset:[0,-9],width:9,height:9}]});
  advance(joined,[4,0],[4,-1]);v=check(joined).violations[0];assert.equal(v.requiresAdjoiningGeometry,false);assert.equal(v.owner.source,"home");
});

test("ownership uses original translated components, not the enlarged joined bounding box",()=>{
  const parts=[{source:"left",offset:[-9,0],width:9,height:9},{source:"right",offset:[0,0],width:9,height:9}];
  const board=boardOf([[-5,4,"rooksB"],[-6,4,"pawnsB"],[-5,3,"pawnsB"],[-5,5,"pawnsB"]]);
  const template={source:"right",width:9,height:9,pieces:[]};
  const baseline=compileBlackComponentBoundary(template,{board,parts});
  const f={board,baseline,history:[]};assert.equal(check(f).ok,true);advance(f,[-5,4],[-1,4]);
  const v=check(f).violations.find(v=>v.piece==="rooksB");assert.deepEqual(v.to,[-1,4]);assert.equal(v.owner.minX,-9);assert.equal(v.owner.maxX,-1);assert.equal(v.owner.source,"left");
  advance(f,[-1,4],[0,4]);const moved=check(f).violations.find(v=>v.piece==="rooksB");
  assert.equal(moved.owner.source,"left");assert.deepEqual(moved.origin,[-5,4]);assert.equal(moved.requiresAdjoiningGeometry,false);
  assert.equal(moved.recordedPly,1);assert.deepEqual(moved.move.from,[-5,4]);assert.deepEqual(moved.to,[-1,4],"A later arrival cannot erase the first original-edge crossing");
});

test("authored bishop and HALT setup locations preserve original owners and explicit overlapping ownership",()=>{
  const parts=[{source:"first",offset:[0,0],width:9,height:9},{source:"second",offset:[8,0],width:9,height:9}];
  const pieces=[[9,4,"bishopsB"],[8,5,"rooksB"]],board=boardOf(pieces);
  const originalActors=[{id:"7,4",origin:[7,4],piece:"bishopsB"},{id:"8,6",origin:[8,6],piece:"rooksB"}];
  const actorLocations=new Map([["7,4",[9,4]],["8,6",[8,5]]]);
  const ownerBySquare={"7,4":{source:"first",...bounds},"8,6":{source:"second",minX:8,maxX:16,minY:0,maxY:8}};
  const baseline=compileBlackComponentBoundary({source:"second",pieces,width:9,height:9},{board,parts,originalActors,actorLocations,ownerBySquare});
  assert.equal(baseline.actors.find(a=>a.piece==="bishopsB").owner.source,"first");
  assert.equal(baseline.actors.find(a=>a.piece==="rooksB").owner.source,"second");
  assert.deepEqual(baseline.actors.find(a=>a.piece==="bishopsB").origin,[7,4]);
  const violation=checkBlackComponentBoundary(board,{baseline}).violations[0];assert.equal(violation.setup,true);assert.equal(violation.actualMovePlayed,false);
});

test("captures retire only their original actor and replacement identities retain their own component",()=>{
  const f=fixture([[4,4,"rooksB"],[4,5,"queensW"],[12,4,"rooksB"]],{parts:[{source:"first",offset:[0,0],width:9,height:9},{source:"second",offset:[9,0],width:9,height:9}]});
  advance(f,[4,5],[4,4]);advance(f,[12,4],[4,4]);
  const v=check(f).violations.filter(v=>v.piece==="rooksB");assert.equal(v.length,1);assert.deepEqual(v[0].origin,[12,4]);assert.equal(v[0].owner.source,"second");
  f.board.delete("4,4");assert.equal(check(f).violations[0].kind,"black-piece-reached-component-boundary","An earlier actual escape persists even if a later edit removes the actor");
  const missing=fixture([[4,4,"rooksB"]]);missing.board.delete("4,4");assert.equal(check(missing).violations[0].kind,"black-component-actor-identity-unknown");
});

test("all register queens are exempt and unknown nonqueen ownership is explicit",()=>{
  const f=fixture([[0,0,"queensB"],[40,40,"queensB"]]);assert.equal(check(f).ok,true);assert.equal(f.baseline.actors.length,0);
  f.board.set("20,20","queensB");assert.equal(check(f).ok,true,"A newly supplied register queen does not acquire a restricted actor identity");
  const unknown=fixture([[40,40,"pawnsB"]]),v=check(unknown).violations[0];assert.equal(v.kind,"black-component-owner-unknown");assert.equal(v.requiresAdjoiningGeometry,true);
});

test("White may restore a blocker before an actual escape, but a played escape persists after recapture",()=>{
  const f=fixture([[4,4,"rooksB"],[3,4,"pawnsB"],[4,3,"pawnsB"],[4,5,"pawnsB"],[5,4,"pawnsB"],[7,3,"bishopsW"]]);
  assert.equal(check(f).violations.some(v=>v.piece==="rooksB"),false);
  advance(f,[5,4],[5,3]);assert.equal(check(f).ok,true);
  const escaped={...f,board:new Map(f.board),history:[...f.history]};advance(escaped,[4,4],[8,4]);assert.equal(check(escaped).violations[0].actualMovePlayed,true);
  advance(escaped,[7,3],[8,4]);assert.equal(check(escaped).violations[0].recordedPly,2,"White's later capture cannot erase an actual earlier escape");
  advance(f,[7,3],[6,4]);assert.equal(check(f).ok,true,"Restoring a blocker before the escape is allowed");
});

test("optional movement observation preserves the original tracker and shared boundary witnesses",()=>{
  const f=fixture([[4,4,"rooksB"],[7,3,"bishopsW"]]);advance(f,[4,4],[8,4]);advance(f,[7,3],[8,4]);
  const plain=trackReleaseInvariantActors(f.baseline.actors,f.baseline.actorLocations,f.history),observed=[];
  const unchanged=trackReleaseInvariantActors(f.baseline.actors,f.baseline.actorLocations,f.history,{onMove:(state,move,index)=>observed.push({id:state.actor.id,from:state.at,move,index})});
  assert.deepEqual(unchanged,plain);assert.equal(observed.length,1);assert.deepEqual(observed[0].from,[4,4]);
  const trackedStates=trackBlackComponentActors(f.baseline,f.baseline.actorLocations,f.history);assert.equal(trackedStates[0].captured,true);
  assert.deepEqual(checkBlackComponentBoundary(f.board,{...f,trackedStates}),check(f));assert.deepEqual(trackedStates[0].firstBoundaryArrival.move.to,[8,4]);
});

test("local blocked rays never iterate the board and very distant edges use one sparse scan",()=>{
  const original=boardOf([[4,4,"rooksB"],[3,4,"pawnsB"],[5,4,"pawnsB"],[4,3,"pawnsB"],[4,5,"pawnsB"]]);let gets=0;
  const view={get:at=>{gets++;return original.get(at);},*[Symbol.iterator](){throw new Error("Blocked wall must not scan every piece");}};
  assert.equal(blackComponentBoundaryMove(view,[4,4],"rooksB",bounds),null);assert.equal(gets,4);
  const enormous={minX:-1000000,maxX:1000000,minY:-1000000,maxY:1000000};let scans=0;gets=0;
  const sparse={get:at=>{gets++;assert.ok(gets<20);return at==="0,0"?"rooksB":undefined;},*[Symbol.iterator](){scans++;yield ["0,0","rooksB"];}};
  assert.deepEqual(blackComponentBoundaryMove(sparse,[0,0],"rooksB",enormous)?.to,[1000000,0]);assert.equal(scans,1);
});

test("boundary witnesses agree with exhaustive legal moves on randomized positions and compact boards",()=>{
  let seed=982451653;const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
  const owner={minX:-3,maxX:3,minY:-3,maxY:3},search={minX:-8,maxX:8,minY:-8,maxY:8};let comparisons=0;
  for(const piece of ["pawnsB","rooksB","bishopsB","knightsB","kingsB"])
    for(let i=0;i<500;i++){
      const from=[random(11)-5,random(11)-5],board=new Map();
      for(let n=0;n<25;n++)board.set(`${random(17)-8},${random(17)-8}`,random(2)?"pawnsB":"pawnsW");board.set(from.join(","),piece);
      const legal=[...finiteMoves(from,piece,board,search)].filter(at=>edge(at.split(",").map(Number),owner));
      for(const position of [board,new ReleasePositionMap(board)]){
        const witness=blackComponentBoundaryMove(position,from,piece,owner);
        assert.equal(Boolean(witness),legal.length>0,`${piece} ${from} iteration ${i}`);
        if(witness)assert.ok(legal.includes(witness.to.join(",")),JSON.stringify(witness));comparisons++;
      }
    }
  assert.equal(comparisons,5000);
});
