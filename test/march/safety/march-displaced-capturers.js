import assert from "node:assert/strict";
import test from "node:test";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {clearMarchCaptureObstruction} from "../../../src/march/victory-march-clearance.js";

// A horizontal queen ray and a physically replayed register sacrifice.
// Mirror and translate the board to keep the rule independent of a template.
async function position(actors,[ox,oy]=[0,0],mirror=false){
  const at=(x,y)=>[ox+(mirror?15-x:x),oy+y];
  const pieces=[[0,0,"queensW"],[0,3,"queensW"],[15,12,"kingsB"]];
  for(const {piece,from,file} of actors)pieces.push([...from,piece],[file,10,"queensB"]);
  const template={source:"test/wall",width:16,height:13,pieces:pieces.map(([x,y,p])=>[mirror?15-x:x,y,p])};
  const part=[0,0,ox,oy],chunk=[Math.floor(ox/64),Math.floor(oy/64)].join();
  const manifest={bounds:{minX:ox,minY:oy,maxX:ox+15,maxY:oy+12},maxComponentWidth:16,maxComponentHeight:13,
    chunks:{[chunk]:{file:"memory"}},chunkSize:64,lines:[],overview:{components:[[0,ox,oy]],walls:[]}};
  const game=new SparseGame(new PositionStore(manifest,[template],"",{[chunk]:[part]}));
  const play=async(from,to)=>{const r=await game.move(from,to);assert.ok(r.ok,r.message);};
  await play(at(0,0),at(0,1));
  for(const {from,file} of actors){
    await play(at(file,10),at(file,3));await play(at(...from),at(file,3));
  }
  await play(at(15,12),at(15,11));
  const from=at(0,3),to=at(12,3),rays=[[from,to]];
  const physical=async(board,m)=>await board.pieceAt(...m.from)===m.piece && !await board.pieceAt(...m.to) &&
    board.validatePattern(m.piece,m.from,m.to,null);
  const nextOn=async board=>await physical(board,{piece:"queensW",from,to})?{ok:true,move:{from,to}}:null;
  const recover=(options={})=>clearMarchCaptureObstruction(game,{ply:0},{acceptOn:physical,nextOn,isCurrent:()=>true,...options},rays);
  return {game,at,play,recover,physical};
}

for(const [origin,mirror] of [[[0,0],false],[[128,-1856],true],[[128064,8192],false]]){
  test("two displaced pawns jointly block a queen ray at "+origin,async()=>{
    const f=await position([{piece:"pawnsW",from:[3,2],file:4},{piece:"pawnsW",from:[9,2],file:8}],origin,mirror);
    const unchanged=f.game.snapshot(),n=f.game.history.length;
    const forbidden=f.at(4,4);
    assert.equal(await f.recover({acceptOn:async(b,m)=>m.to.join()!==forbidden.join()&&f.physical(b,m)}),null);
    const first=await f.recover();assert.equal(first?.stage,"clear-capture-pawn");
    assert.deepEqual(f.game.snapshot(),unchanged);assert.equal(f.game.history.length,n);
    await f.play(first.move.from,first.move.to);await f.play(f.at(15,11),f.at(15,12));
    const second=await f.recover();assert.equal(second?.stage,"clear-capture-pawn");
    assert.notDeepEqual(first.move.from,second.move.from);
    await f.play(second.move.from,second.move.to);await f.play(f.at(15,12),f.at(15,11));
    await f.play(f.at(0,3),f.at(12,3));
  });
}

for(const [name,piece,from] of [["rook","rooksW",[4,1]],["bishop","bishopsW",[2,1]],["knight","knightsW",[3,1]]]){
  test("a displaced "+name+" can clear a physical queen ray after a sacrifice",async()=>{
    const f=await position([{piece,from,file:4}],[64,-256],true);
    assert.equal(await f.recover({isCurrent:()=>false}),null);
    const step=await f.recover();assert.equal(step?.stage,"clear-capture-piece");assert.equal(step.move.piece,piece);
    await f.play(step.move.from,step.move.to);await f.play(f.at(15,11),f.at(15,12));
    await f.play(f.at(0,3),f.at(12,3));
  });
}
