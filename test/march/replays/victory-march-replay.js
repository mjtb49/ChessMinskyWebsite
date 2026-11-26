import assert from "node:assert/strict";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {readMarchReplay} from "../../../src/review/march/victory-march-review.js";
import {usesForbiddenMarchPipe} from "../../../src/march/routes/victory-march-route.js";

test("every published march game replays physical plies in the assembled position, including the draw clock",async()=>{
  const load=async file=>JSON.parse(await readFile(new URL(file,import.meta.url)));
  const data=await load("../../../src/data/victory-march-games.json").then(expandMarchGames);
  const pieces=await load("../../../src/data/builder-pieces.json"),stores=new Map();
  for(const [id,{definition}] of Object.entries(data.positions)) {
    const {manifest,templates,chunks}=await createCustomPosition(definition,"victory-march-probe",pieces);
    assert.equal(manifest.fiftyMoveRule,id!=="unclocked");
    assert.equal(manifest.kings.black.length,definition.states.filter(s=>s.instruction[0]==="halt").length);
    stores.set(id,new PositionStore(manifest,templates,"",chunks));
  }
  assert.deepEqual([...stores.keys()].sort(),["black","clocked","collatz-13","collatz-20","jzdec","kingless","nice-5","number-9","two-halts-left","two-halts-right","unclocked"]);
  assert.ok(data.games.some(g=>g.activationPly!==null));
  assert.ok(data.games.some(g=>g.moves.some(m=>m.role==="Register raid")));
  assert.ok(data.games.some(g=>g.position==="unclocked" && g.activationPly && g.moves.at(-1).role==="king-capture"
    && g.moves.some(m=>m.role==="victory-march")));
  const jz=data.games.find(g=>g.position==="jzdec");
  assert.equal(jz.moves.at(-1).captured,"kingsB");
  assert.equal(jz.activations.filter(a=>a.component==="JZDEC State Bottom").length,2);
  const corner=data.games.find(g=>g.id==="repeated-raids");
  assert.ok(corner.moves.filter(m=>m.role==="Register raid").length>1);
  assert.ok(corner.activations.some(a=>a.component==="Wall Bottom Left Corner"));
  assert.equal(corner.moves.at(-1).captured,"kingsB");
  const crossing=data.games.find(g=>g.id==="critical-crossing");
  for(const [id,cap] of [["jz-bypass","jzdec"],["black-input-bypass","black_input"],
    ["jz-pipe-side","jzdec"],["black-pipe-side","black_input"]]){
    const bypass=data.games.find(g=>g.id===id);
    assert.deepEqual(bypass.activations.slice(0,2).map(a=>a.source),[
      `state_caps/${cap}_state_top.txt`,`misc/${cap}_state_middle.txt`
    ]);
    assert.ok(bypass.activations.every(a=>!a.source.startsWith("state_blocks/")&&!/^misc\/pipe_[lr]_/.test(a.source)));
    assert.equal(bypass.moves.at(-1).captured,"kingsB");
  }
  assert.equal(crossing.activationPly,51);
  for(const g of [crossing,data.games.find(g=>g.id==="kingless-crossing")]){
    assert.match(g.activations[0].source,/^misc\/pipe_[lr]_/);
    assert.equal(g.activations[1].source,"misc/inc_state_middle.txt");
    assert.ok(g.activations.slice(1).every(a=>!/^misc\/pipe_[lr]_/.test(a.source)));
  }
  const kingless=data.games.filter(g=>g.position==="kingless");
  for(const id of ["collatz-20-jz-entry","collatz-20-jz-branch"]){
    const g=data.games.find(game=>game.id===id);
    assert.equal(g.activations[0].source,"state_blocks/jz.txt");
    assert.equal(g.activations[1].source,"misc/jzdec_state_middle.txt");
    const firstBand=g.moves.slice(g.activationPly-g.prefix,g.activations[1].ply-g.prefix-1);
    assert.ok(firstBand.some(m=>m.stage==="open-upper-wall"));
    assert.ok(firstBand.some(m=>m.stage==="leave-upper-wall" && m.captured==="pawnsB"));
  }
  assert.equal(kingless.length,2);
  for(const g of kingless){
    assert.equal(g.outcome,"Bishop-lock pawn captured");
    assert.equal(g.milestone.ply,g.prefix+g.moves.length);
    assert.deepEqual(g.moves.at(-1).to,g.milestone.square);
    assert.equal(g.moves.at(-1).captured,"pawnsB");
  }
  const exchange=data.games.find(g=>g.id==="pair-exchange");
  const firstAttack=exchange.moves.findIndex(m=>m.role==="Register interception");
  assert.ok(firstAttack>0);
  const [firstCapture,recapture,secondCapture]=exchange.moves.slice(firstAttack,firstAttack+3);
  assert.deepEqual([firstCapture.captured,recapture.captured,secondCapture.captured],["queensW","queensB","queensW"]);
  assert.deepEqual(recapture.to,firstCapture.to);assert.deepEqual(secondCapture.to,recapture.to);
  assert.notDeepEqual(firstCapture.from,secondCapture.from);
  const latest=exchange.activations.findLast(a=>a.ply<=exchange.prefix+firstAttack);
  const fresh=exchange.moves.slice(firstAttack+3,firstAttack+6).filter(m=>m.stage==="leave-wall");
  assert.equal(fresh.length,2,"Both new travellers leave the existing wall after the pair is taken");
  const template=stores.get(exchange.position).templates.find(t=>t.source===latest.source);
  for(const [i,m] of fresh.entries()){
    const local=m.from.map((v,j)=>v-latest.componentOrigin[j]);
    assert.equal(template.pieceMap.get(local.join()),"queensW");
    assert.ok(!exchange.moves.slice(0,firstAttack+3+2*i).some(p=>p.from.join()===m.from.join()));
  }
  const laterRegisterCaptures=exchange.moves.flatMap((move,i)=>
    i>firstAttack+2&&move.captured==="queensB"?[{move,previous:exchange.moves[i-1]}]:[]);
  assert.equal(laterRegisterCaptures.length,2,"The replacement pair takes both remaining registers");
  assert.deepEqual(laterRegisterCaptures[0].move.to,secondCapture.to);
  assert.deepEqual(laterRegisterCaptures[1].move.to,stores.get(exchange.position).manifest.markers.registerQueens[2]);
  for(const {move,previous} of laterRegisterCaptures){
    assert.equal(previous.piece,"kingsB","The available register is taken even after Black plays elsewhere");
    assert.equal(move.role,"march-register-capture");
  }
  assert.equal(exchange.moves.at(-1).captured,"kingsB");
  let interceptions=0;
  for(const record of data.games) {
    const {positions,moves}=await readMarchReplay(stores.get(record.position),data,record);
    assert.equal(positions.length,moves.length+1);
    assert.equal(record.moves[0].role,"Black deviation");
    assert.ok(record.moves.length<=data.maxPlies);
    if(record.activationPly!==null){
      assert.equal(moves[record.activationPly-1].piece,"queensW");
      assert.equal(record.activations[0].ply,record.activationPly);
      assert.ok(moves.slice(record.activationPly-1).every(m=>m.halfmoveClock<100));
      for(const m of moves.slice(record.activationPly)) if(m.piece==="queensW")
        assert.equal(await usesForbiddenMarchPipe({store:stores.get(record.position)},m.from,m.to),false,`${record.id}: ${m.from} → ${m.to}`);
      for(const [i,m] of moves.entries()) if(i>=record.activationPly && m.role==="Register interception") {
        interceptions++;
        const reply=moves[i+1];
        const retakenEscort=moves[i-1]?.captured==="queensB" && moves[i-1].to.join()===m.to.join() &&
          moves[i-2]?.role==="Register interception" && moves[i-2].to.join()===m.to.join();
        if(retakenEscort && !reply.captured)assert.equal(reply.stage,"leave-wall");
        else {
          assert.equal(reply.piece,"queensW");
          assert.equal(reply.captured,"queensB");
          assert.deepEqual(reply.to,m.to);
        }
      }
      for(const [i,activation] of record.activations.entries()) {
        const interval=moves.slice(activation.ply,record.activations[i+1]?.ply);
        const open=interval.findIndex(m=>m.stage==="open-wall"||m.stage==="open-upper-wall");
        if(open>=0) assert.ok(interval.slice(0,open).filter(m=>m.piece.endsWith("W")).length<=40);
      }
    }
    if(record.outcome==="White captured the king")assert.equal(moves.at(-1).captured,"kingsB");
    if(record.milestone)assert.equal(positions.at(-1).outcome,null);
  }
  assert.ok(interceptions>0,"Include actual register captures and immediate physical recaptures in the review.");
  const first=data.games[0];
  const badMove={...first.moves[0],halfmoveClock:-1};
  await assert.rejects(readMarchReplay(stores.get(first.position),data,{...first,moves:[badMove]}),/halfmove clock/);
  const g=kingless[0],tampered={...g,milestone:{...g.milestone,pawnOrigin:[0,0]}};
  await assert.rejects(readMarchReplay(stores.get(g.position),data,tampered),/original bishop-lock pawn/);
});
