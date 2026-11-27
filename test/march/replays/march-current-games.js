import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {marchMoveAllowed} from "../../../src/march/victory-march.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import {currentMarchGames} from "../../../src/review/march/games/march-current-games.js";
import {readMarchReplay} from "../../../src/review/march/march-physical-replay.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {makeMarchUpdate} from "../../../tools/march/evidence/publish-standard-games.js";

const json = async name => JSON.parse(await readFile(new URL("../../../src/data/" + name + ".json", import.meta.url)));
const digest = value => createHash("sha256").update(JSON.stringify(value) + "\n").digest("hex");

async function registerOffers(board) {
  const offers = [];
  const [, ...registers] = machineSnapshot(board.store.manifest, board.history).positions;
  for (const to of registers.filter(Boolean)) {
    const origins = [];
    for (const ray of await board.slidingRayLimits(to, "queensB")) {
      if (ray.capture) origins.push([to[0]+ray.dx*ray.distance, to[1]+ray.dy*ray.distance]);
    }
    for (const [dx,dy] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]) {
      const from = [to[0]+dx,to[1]+dy];
      if (await board.pieceAt(...from) === "knightsW") origins.push(from);
    }
    for (const from of origins) {
      const piece = await board.pieceAt(...from);
      if (piece?.endsWith("W") && await board.validatePattern(piece, from, to, "queensB"))
        offers.push({from,to,piece,captured:"queensB"});
    }
  }
  return offers;
}

test("all 30 current games replay and take permitted register offers before quiet march moves", async () => {
  const [packed, update, pieces] = await Promise.all(["victory-march-games", "march-current-games", "builder-pieces"].map(json));
  const reference = expandMarchGames(packed), current = currentMarchGames(reference, update);
  assert.equal(digest(reference), update.referenceSha256);
  assert.equal(digest(current), update.fullSha256);
  assert.deepEqual(JSON.parse(JSON.stringify(makeMarchUpdate(reference, current))), update);
  assert.equal(current.games.length, 30);
  assert.equal(current.games.filter(g => g.outcome === "White captured the king").length, 28);
  assert.equal(current.games.filter(g => g.outcome === "Bishop-lock pawn captured").length, 2);
  const stores = new Map();
  let opportunities = 0;
  for (const game of current.games) {
    const position = current.positions[game.position];
    if (!stores.has(game.position)) {
      const built = await createCustomPosition(position.definition, "victory-march-probe", pieces);
      stores.set(game.position, new PositionStore(built.manifest, built.templates, "", built.chunks));
    }
    const store = stores.get(game.position), board = new SparseGame(store);
    const replay = await readMarchReplay(store, current, game, board);
    assert.equal(replay.moves.length, game.prefix + game.moves.length);
    assert.equal(replay.moves.at(-1).captured, game.milestone ? "pawnsB" : "kingsB");
    const strategy = new WhiteStrategy(store);
    try {
      while (game.activationPly != null && board.history.length > game.activationPly) {
        const ply = board.history.length, recorded = replay.moves[ply-1];
        board.undo();
        if (board.turn !== "W") continue;
        const offers = await registerOffers(board);
        if (!offers.length) continue;
        opportunities++;
        const reply = await strategy.propose(board), at = game.id + " at ply " + ply;
        assert.ok(reply.ok, at + ": " + reply.reason);
        assert.deepEqual([reply.from,reply.to,reply.piece,reply.captured??null],
          [recorded.from,recorded.to,recorded.piece,recorded.captured??null], at);
        const march = await victoryMarchState(board), invariants = await strategy.worldInvariants();
        if (reply.captured === "queensB") {
          assert.ok(offers.some(capture => capture.from.join() === reply.from.join() && capture.to.join() === reply.to.join()), at);
          assert.ok(await marchMoveAllowed(board,reply,march,{invariants,prescribedCapture:true}), at);
          continue;
        }
        if (reply.captured) continue;
        for (const capture of offers.filter(m => m.piece === "queensW")) {
          assert.equal(await marchMoveAllowed(board,capture,march,{invariants,prescribedCapture:true}), false,
            at + " skipped the permitted queen capture " + capture.from + " to " + capture.to);
        }
      }
    } finally { strategy.dispose(); }
  }
  assert.ok(opportunities > 0);
});
