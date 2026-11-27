import assert from "node:assert/strict";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {proposeDeviatorWait} from "../../../src/playback/deviator-wait.js";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {usesForbiddenMarchPipe} from "../../../src/march/routes/victory-march-route.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {canContinue,crossedOpening,hasQueenGuard} from "../../../src/review/march/departures/march-exit-checks.js";

const load=async name=>JSON.parse(await readFile(new URL("../../../src/data/"+name+".json",import.meta.url)));
const [data,pieces]=await Promise.all([load("victory-march-games").then(expandMarchGames),load("builder-pieces")]);
const checkpoints=[
  ["critical-crossing","INC State Middle"],["critical-crossing","INC State Bottom"],
  ["register-raid","Wall Bottom Right Corner"],["nice-5-roof","Wall horizontal"],
  ["number-9-register","INC State Bottom",2],["collatz-13-exterior","Black Input State Middle"],
  ["collatz-13-exterior","Black Input State Bottom",2],["collatz-13-exterior","Black Input State Bottom",3],
  ["collatz-20-jz-entry","JZDEC State Middle"],["collatz-20-jz-entry","JZDEC State Bottom",2],
  ["collatz-20-jz-entry","JZDEC State Bottom",3],["kingless-crossing","INC State Middle"],
];
const key=p=>p.join(",");
let storeId,lastStore;
async function replayStore(id){
  if(storeId!==id){
    const {manifest,templates,chunks}=await createCustomPosition(data.positions[id].definition,"pair-checkpoint",pieces);
    lastStore=new PositionStore(manifest,templates,"",chunks);storeId=id;
  }
  return lastStore;
}
function trackQueens(queens,move){
  const from=key(move.from),to=key(move.to);
  if(move.captured==="queensW")queens.delete(to);
  if(move.piece==="queensW"){
    const origin=queens.get(from)??move.from;
    queens.delete(from);queens.set(to,origin);
  }
}
function native(template,a,origin){
  return template.pieceMap.get([origin[0]-a.componentOrigin[0],origin[1]-a.componentOrigin[1]].join())==="queensW";
}

for(const [id,component,visit=1] of checkpoints)test(`${id}, ${component} visit ${visit}: a native queen crosses the travellers' opening`,async()=>{
  const record=data.games.find(g=>g.id===id);
  const activation=record.activations.filter(a=>a.component===component)[visit-1];
  assert.ok(activation,"The visitors must have activated the receiving band");
  const ply=activation.ply,previous=record.activations[record.activations.indexOf(activation)-1];
  const store=await replayStore(record.position),game=new SparseGame(store),strategy=new WhiteStrategy(store);
  const template=store.templates.find(t=>t.source===activation.source),source=store.templates.find(t=>t.source===previous.source);
  const moves=data.positions[record.position].mainline.slice(0,record.prefix).concat(record.moves);
  const queens=new Map(),lastBreachPly=ply-9;
  const intercepted=moves[lastBreachPly-1].role==="Gate interception";
  const breach=lastBreachPly-(intercepted?2:0);
  assert.equal(moves[breach].stage,"breach-wall");
  if(intercepted){
    const defender=moves[breach+1],escort=moves[breach+2];
    assert.equal(defender.captured,"queensW");
    assert.deepEqual([escort.piece,escort.to,escort.captured],["queensW",moves[breach].to,defender.piece]);
  }
  const openingSequence=["clear-pawn-file","push-wall-pawn","clear-guardian","activate-wall"];
  assert.deepEqual(openingSequence.map((_,i)=>moves[lastBreachPly+2+i*2].stage),openingSequence);
  assert.equal(moves[breach].captured,"pawnsB");
  const target=moves[breach].to,rook=moves[ply-3];
  assert.deepEqual(rook.from,[target[0],target[1]-2]);
  assert.deepEqual(moves[ply-1].from,[target[0],target[1]-3]);

  try {
    for(const [i,m] of moves.slice(0,ply).entries()){
      assert.equal(await game.pieceAt(...m.from),m.piece);
      assert.equal(await game.pieceAt(...m.to),m.captured??null);
      const moved=await game.move(m.from,m.to);
      assert.ok(moved.ok,moved.message);assert.equal(game.halfmoves,m.halfmoveClock);
      trackQueens(queens,m);
      if(i!==breach)continue;
      const attacker=queens.get(key(target)),state=key(store.manifest.markers.whiteQueenStart);
      assert.ok(native(source,previous,attacker));assert.notEqual(key(attacker),state);
      let partner=null;
      for(const [at,origin] of queens){
        if(at===key(target)||key(origin)===state||!native(source,previous,origin))continue;
        const point=at.split(",").map(Number);
        if(point[1]<=target[1]||!await game.validatePattern("queensW",point,target,"queensB"))continue;
        // The partner really travelled during this specific inter-component
        // approach. A wall queen fortuitously guarding the square is insufficient.
        if(!moves.slice(previous.ply-1,i).some(m=>m.piece==="queensW"&&key(m.to)===at))continue;
        partner=origin;break;
      }
      const registers=machineSnapshot(store.manifest,game.history).positions.slice(1).filter(Boolean);
      if(partner)assert.notDeepEqual(attacker,partner);
      else if(registers.length){
        // The exposed-register recapturer can carry a handoff alone. Verify
        // her original identity and that no surviving register can take her.
        const activationMove=moves[previous.ply-1];
        assert.equal(activationMove.captured,"queensB");
        assert.deepEqual(activationMove.from,attacker);
        for(const from of registers)
          assert.equal(await game.validatePattern("queensB",from,target,"queensW"),false);
      }
    }
    const latest=await victoryMarchState(game);
    assert.equal(latest.ply,ply-1);assert.deepEqual(latest.origin,activation.queenOrigin);
    assert.equal(store.templates[latest.part[1]].source,activation.source);
    assert.deepEqual(latest.part.slice(2,4),activation.componentOrigin);
    const earlierQueens=new Set([...queens.values()].map(key));
    earlierQueens.delete(key(activation.queenOrigin));
    const openings=[{square:rook.from,direction:1}];
    // The saved Black continuation ends here. All subsequent turns are new
    // live proposals on the board resulting from the preceding physical ply.
    for(let n=1;n<=43;n++){
      const wait=await proposeDeviatorWait(game);
      assert.ok(wait.ok,wait.reason);
      if(n===1)assert.notDeepEqual([wait.from,wait.to],[moves[ply].from,moves[ply].to]);
      assert.ok((await game.move(wait.from,wait.to)).ok);assert.equal(game.outcome,null);
      const proposal=await strategy.propose(game);
      assert.ok(proposal.ok,proposal.reason);
      const origin=queens.get(key(proposal.from))??proposal.from;
      const exit=proposal.piece==="queensW"&&!earlierQueens.has(key(origin))
        &&native(template,activation,origin)&&openings.some(h=>crossedOpening(proposal,h,[...game.history,proposal]));
      const result=await strategy.play(game,proposal);
      assert.ok(result.ok,result.message);assert.equal(game.outcome,null);assert.ok(game.halfmoves<100);
      trackQueens(queens,game.history.at(-1));
      if(exit){
        assert.equal(await game.pieceAt(...proposal.to),"queensW");
        assert.equal(await usesForbiddenMarchPipe(game,proposal.from,proposal.to),false);
        assert.ok(await canContinue(game,proposal,proposal.marchGate),"The native queen has a legal onward square");
        if(component!=="Wall horizontal"&&machineSnapshot(store.manifest,game.history).positions.slice(1).some(Boolean))
          assert.ok(await hasQueenGuard(game,proposal.to),"The departing queen has a guard while the registers remain");
        return;
      }
      if(proposal.marchStage==="open-wall"||proposal.marchStage==="open-upper-wall"){
        assert.ok(n-1<=40,"White prepared the opening within forty moves of activation");
        openings.push({square:proposal.from,direction:proposal.piece==="pawnsW"?-1:1});
      }
      assert.equal((await victoryMarchState(game)).ply,latest.ply);
    }
    assert.fail("No native queen passed through the opening within the local test bound");
  }finally{strategy.dispose();}
});
