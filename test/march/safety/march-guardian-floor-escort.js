import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {marchTravellingSquares} from "../../../src/march/routes/victory-march-route.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";

const load=async name=>JSON.parse(await readFile(new URL("../../../src/data/"+name+".json",import.meta.url)));

test("an original JZ guardian can leave through a captured floor and a second queen refills her diagonal",async()=>{
  const library=expandMarchGames(await load("victory-march-games"));
  const record=library.games.find(g=>g.id==="collatz-20-jz-branch"), position=library.positions[record.position];
  const built=await createCustomPosition(position.definition,"victory-march-probe",await load("builder-pieces"));
  const store=new PositionStore(built.manifest,built.templates,"",built.chunks), game=new SparseGame(store);
  const first=record.activations[0];
  assert.equal(first.source,"state_blocks/jz.txt");
  const [x,y]=first.componentOrigin,at=(u,v)=>[x+u,y+v];
  const prefix=[...position.mainline.slice(0,record.prefix),...record.moves].slice(0,first.ply);
  for(const m of prefix)assert.ok((await game.move(m.from,m.to)).ok);
  const strategy=new WhiteStrategy(store);
  try{
    async function play(from,to) {
      const b=await game.move(from,to);
      assert.ok(b.ok,b.message);
      const w=await strategy.propose(game);
      assert.ok(w.ok,w.reason);
      assert.ok(!w.priorInvariantFailure,w.priorInvariantFailure?.reason);
      assert.ok((await strategy.play(game,w)).ok);
      return w;
    }
    const pawn=await play(at(24,52),at(23,51));
    assert.deepEqual([pawn.piece,pawn.captured,pawn.to],["queensW","pawnsB",at(23,51)]);
    const bishop=await play(at(32,34),at(31,35));
    assert.deepEqual([bishop.piece,bishop.captured,bishop.to],["queensW","bishopsB",at(31,35)]);
    const king=store.manifest.kings.black[0],away=[king[0],king[1]-1];
    const lead=await play(king,away),refill=await play(away,king),escort=await play(king,away);
    assert.deepEqual([lead.marchStage,refill.marchStage,escort.marchStage],["leave-wall","refill-floor-diagonal","leave-wall"]);
    assert.deepEqual(refill.to,bishop.from);
    assert.deepEqual(escort.from,refill.to);
    const travellers=marchTravellingSquares(game,await victoryMarchState(game));
    assert.deepEqual(new Set(travellers.map(p=>p.join())),new Set([lead.to,escort.to].map(p=>p.join())));
    assert.ok(await game.validatePattern("queensW",lead.to,escort.to,"queensW"));
  }finally{strategy.dispose();}
});
