import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {assembledPosition,immediateWhiteCaptures,verifyAssembledIntrusions,ASSEMBLED_INTRUSION_FORMAT} from "../tools/verify-assembled-intrusions.js";
import {PositionStore} from "../dist/position-store.js";
import {SparseGame} from "../dist/game.js";
import {WhiteStrategy} from "../dist/white-strategy.js";

test("assembled recapture inspection finds every piece type and rejects blocked or backward captures",async()=>{
  const pieces=[[10,10,"pawnsB"],[1,1,"bishopsW"],[10,1,"queensW"],[11,9,"pawnsW"],
    [9,10,"kingsW"],[12,11,"knightsW"],[10,19,"rooksW"],[19,19,"queensW"],
    [9,11,"pawnsW"],[1,19,"queensW"],[12,10,"pawnsB"],[19,10,"rooksW"]];
  const template={source:"Test/assembled captures",width:20,height:20,pieces};
  const manifest={bounds:{minX:0,minY:0,maxX:19,maxY:19},chunkSize:64,maxComponentWidth:20,maxComponentHeight:20,
    chunks:{"0,0":{file:"memory"}},lines:[],registerRays:{},states:[]};
  const game=new SparseGame(new PositionStore(manifest,[template],"",{"0,0":[[0,0,0,0]]}));
  assert.deepEqual((await immediateWhiteCaptures(game,[10,10])).map(m=>m.from),
    [[1,1],[10,1],[11,9],[9,10],[12,11],[10,19],[19,19]]);
});

for(const x of [17,101])test(`INC top guard pawn ${x},41 needs no immediate White response in the assembled small-inc position`,async()=>{
  const game=await assembledPosition("small-inc");
  assert.equal(game.turn,"B");assert.equal(game.history.length,1);
  assert.deepEqual(game.history[0].from,[154,79]);assert.deepEqual(game.history[0].to,[172,79]);
  const part=game.store.manifest.overview.components.find(p=>game.store.templates[p[0]].source==="State Caps/INC State Top.txt");
  const from=[part[1]+x,part[2]+41],to=[part[1]+x,part[2]+40];
  const result=await game.move(from,to);assert.equal(result.ok,true,result.message);
  assert.equal(await game.pieceAt(...to),"pawnsB");
  assert.deepEqual(await immediateWhiteCaptures(game,to),[],"Adjacent assembled components do not supply a legal recapturer");
  const before=game.snapshot(),history=[...game.history];
  const response=await new WhiteStrategy(game.store,[]).propose(game);
  assert.equal(response.ok,false);assert.equal(response.deferred,true,response.reason);
  assert.match(response.reason,/No immediate White response is needed/);
  assert.match(response.reason,/state queen reaches the gate/);
  assert.equal(response.obligation.kind,"gate-guard-pawn-push");
  assert.deepEqual(game.snapshot(),before);assert.deepEqual(game.history,history);
});

test("assembled pawn findings explicitly distinguish immediate recapture from escape or victory",async()=>{
  const report=JSON.parse(await readFile(new URL("../dist/data/assembled-pawn-intrusions.json",import.meta.url),"utf8"));
  assert.equal(report.format,ASSEMBLED_INTRUSION_FORMAT);
  assert.match(report.conclusion,/not an immediate failure/);
  assert.match(report.conclusion,/only a surviving bottom exit/i);
  assert.equal(report.summary.statuses["unrecapturable-in-assembly"]??0,0);
  assert.equal(report.summary.statuses["deferred-gate-guard"],66);
  for(const x of [17,101])assert.ok(report.cases.some(c=>c.position==="small-inc" && c.source==="State Caps/INC State Top.txt"
    && c.localMove.from.join()===`${x},41` && c.localMove.to.join()===`${x},40` && c.status==="deferred-gate-guard"));
  assert.deepEqual(report,await verifyAssembledIntrusions(),"Saved report tracks actual assembled geometry and obligation classification");
});
