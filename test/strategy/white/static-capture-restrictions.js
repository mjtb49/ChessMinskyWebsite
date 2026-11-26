import test from "node:test";
import assert from "node:assert/strict";
import {readdir, readFile} from "node:fs/promises";
import {finiteMoves} from "../../../src/chess/finite-review-board.js";
import {horizontalDeviationContexts} from "../../../src/analysis/search/black-deviation-audit.js";
import {staticCaptureRestrictions, staticCaptureRestrictionReason, pawnPushGuards} from "../../../src/strategy/white/static-capture-restrictions.js";

const {templates} = JSON.parse(await readFile(new URL("../../../src/data/templates.json", import.meta.url)));
const find = source => templates.find(t => t.source === source);

test("JZ pawn blockers and all five empty recapture destinations have separate permanent marks", () => {
  const template = find("state_blocks/jz.txt");
  const marks = staticCaptureRestrictions(template);
  for (let y = 45; y <= 49; y++) {
    const direct = marks[`77,${y}`], reply = marks[`78,${y - 1}`];
    assert.equal(direct.kind, "direct-blocker");
    assert.equal(reply.kind, "pawn-recapture");
    assert.deepEqual(reply.blocker, [77, y]);
    assert.match(staticCaptureRestrictionReason(reply), new RegExp(`pawn on \\(77,${y}\\)`));
  }
  for (const at of ["77,44", "77,50", "78,43", "78,49"]) assert.equal(marks[at], undefined);
  assert.equal(Object.keys(marks).length, 420);
  assert.equal(staticCaptureRestrictions({...template}), marks);
});

test("a diagonal recapture and the next Black pawn push open the INC and BLACK Input blockades", () => {
  for (const [source, target, recapturer, blocker, bishop] of [
    ["state_caps/inc_state_top.txt", [18, 34], [17, 35], [17, 36], [16, 35]],
    ["state_blocks/black_input_gate.txt", [39, 42], [38, 43], [38, 44], [37, 43]]
  ]) {
    const mark = staticCaptureRestrictions(find(source))[target];
    assert.deepEqual(mark, {square: target, origin: bishop, piece: "bishopsB", blocker, kind: "pawn-recapture"});
    const reason = staticCaptureRestrictionReason(mark);
    assert.ok(reason.includes(`pawn on (${recapturer}) can recapture`));
    assert.ok(reason.includes(`pawn on (${blocker}) can push`));
  }
});

test("a pawn file transmits the vacancy to any depth and stops at an empty or occupied interruption", () => {
  const file = Array.from({length: 17}, (_, rank) => [2, rank, "pawnsB"]);
  const rook = [[3, 16, "rooksB"], [3, 15, "pawnsB"], [3, 17, "pawnsB"], [4, 16, "pawnsB"]];
  const marks = staticCaptureRestrictions({pieces: [...rook, ...file]});
  const mark = marks["1,-1"];
  assert.deepEqual(mark.blocker, [2, 16]);
  assert.match(staticCaptureRestrictionReason(mark), /16 pawns on file 2, from rank 1 through 16/);
  for (const gap of [[], [[2, 7, "pawnsW"]]]) {
    const pieces = [...rook, ...file.filter(([, rank]) => rank !== 7), ...gap];
    assert.equal(staticCaptureRestrictions({pieces})["1,-1"], undefined);
  }
});

test("HALT retains direct blockers and immediate pawn recaptures for its own protected actors", () => {
  const sources = ["state_caps/halt_state_top.txt", "misc/halt_state_middle.txt", "state_caps/halt_state_bottom.txt"];
  const top = staticCaptureRestrictions(find(sources[0]));
  assert.equal(Object.keys(top).length, 9);
  assert.equal(top["25,20"], undefined);
  assert.equal(top["26,20"].kind, "direct-blocker");
  assert.equal(top["27,21"].kind, "pawn-recapture");
  const pieces = [[14, 14, "rooksB"], [14, 15, "pawnsB"], [14, 13, "pawnsB"], [15, 14, "pawnsB"],
    [13, 14, "pawnsB"], [13, 13, "pawnsB"], [13, 12, "pawnsB"]];
  for (const source of sources) {
    assert.equal(staticCaptureRestrictions({source, pieces})["12,11"], undefined);
    const part = {source, offset: [14, 10], width: 3, height: 6};
    const neighbor = {source: "ordinary", offset: [12, 10], width: 2, height: 6};
    assert.equal(staticCaptureRestrictions(neighbor, {pieces, parts: [neighbor, part]})["12,11"], undefined);
    const swapped = [{...part, source: neighbor.source}, {...neighbor, source}];
    assert.deepEqual(staticCaptureRestrictions(part, {pieces, parts: swapped})["12,11"].origin, [14, 14]);
  }
});

test("capturing the protected bishop cannot release it and an initially mobile piece supplies no marks", () => {
  const bishop = [2, 2, "bishopsB"];
  const pawns = [[1, 1], [1, 3], [3, 1], [3, 3]].map(at => [...at, "pawnsB"]);
  const marks = staticCaptureRestrictions({pieces: [bishop, ...pawns]});
  assert.equal(marks["2,2"], undefined);
  assert.equal(marks["4,2"].kind, "pawn-recapture");
  assert.deepEqual(staticCaptureRestrictions({pieces: [bishop, ...pawns.slice(1)]}), {});
});

test("a joined corridor completes an edge blockade and exposes its translated pawn recapture", () => {
  const entrance = find("transitions/transition_entrance_r_with_white_input.txt");
  const connector = find("transitions/horizontal_white_input_connector.txt");
  const [joined] = horizontalDeviationContexts(entrance, templates);
  const [shifted] = horizontalDeviationContexts(connector, templates);
  const mark = staticCaptureRestrictions(entrance, joined)["41,40"];
  assert.equal(staticCaptureRestrictions(entrance)["41,40"], undefined);
  const translated = staticCaptureRestrictions(connector, shifted)["-3,10"];
  assert.equal(translated.kind, mark.kind);
  for (const field of ["square", "blocker", "origin"]) {
    assert.deepEqual(translated[field], [mark[field][0] - 44, mark[field][1] - 30]);
  }
});

test("every marked source square has an original blockade witness on the physical board", async () => {
  const root = new URL("../../../data/components/", import.meta.url);
  const sources = (await readdir(root, {recursive: true})).filter(name => name.endsWith(".txt"));
  let total = 0, empty = 0, markedComponents = 0;
  const witnessDepths = {};
  for (const name of sources) {
    const source = name.replaceAll("\\", "/");
    const {startingPosition} = JSON.parse(await readFile(new URL(source, root)));
    const pieces = Object.entries(startingPosition).map(([id, p]) => [...id.split(",").map(Number), p]);
    const board = new Map(Object.entries(startingPosition));
    const marks = staticCaptureRestrictions({source, pieces});
    // Remove each possible blocker beside each trapped original. The ordinary
    // chess move generator independently identifies every vacancy that frees it.
    const expectedGuards = [];
    for (const [x, y, piece] of pieces) {
      if (!piece.endsWith("B") || piece === "pawnsB") continue;
      if (source === "state_caps/halt_state_top.txt" && piece === "rooksB" && x === 25 && y === 20) continue;
      const bounds = {minX: x - 3, maxX: x + 3, minY: y - 3, maxY: y + 3};
      if (finiteMoves([x, y], piece, board, bounds).size) continue;
      for (let file = x - 2; file <= x + 2; file++) for (let rank = y - 2; rank <= y + 2; rank++) {
        if (file === x && rank === y) continue;
        const at = [file, rank].join(), blocker = board.get(at);
        if (!blocker?.endsWith("B")) continue;
        board.delete(at);
        if (finiteMoves([x, y], piece, board, bounds).has(at)) expectedGuards.push([file, rank - 1, x, y, piece].join());
        board.set(at, blocker);
      }
    }
    const indexedGuards = Object.entries(pawnPushGuards({source, pieces}))
      .flatMap(([origin, actors]) => actors.map(actor => [origin, ...actor].join()));
    assert.deepEqual(indexedGuards.sort(), expectedGuards.sort(), source);
    const entries = Object.entries(marks);
    if (entries.length) markedComponents++;
    if (find(source)) assert.deepEqual(marks, staticCaptureRestrictions(find(source)), source);
    for (const [id, {square, origin, piece, blocker, kind}] of entries) {
      const bounds = {minX: origin[0] - 3, maxX: origin[0] + 3,
        minY: Math.min(origin[1] - 3, square[1]), maxY: origin[1] + 3};
      assert.equal(finiteMoves(origin, piece, board, bounds).size, 0);
      const original = board.get(id), at = blocker.join(",");
      if (!original) empty++;
      board.set(id, "knightsW");
      let depth = 0;
      if (kind === "pawn-recapture") {
        let next = id;
        for (let rank = square[1] + 1; rank <= blocker[1]; rank++) {
          const pawn = [blocker[0], rank];
          assert.equal(board.get(pawn.join(",")), "pawnsB");
          assert.ok(finiteMoves(pawn, "pawnsB", board, bounds).has(next), `${source}: ${pawn} to ${next}`);
          board.set(next, "pawnsB");
          next = pawn.join(",");
          board.delete(next);
          depth++;
        }
      }
      witnessDepths[depth] = (witnessDepths[depth] ?? 0) + 1;
      assert.equal(board.get(origin.join(",")), piece);
      assert.ok(finiteMoves(origin, piece, board, bounds).has(at), `${source} at ${id}`);
      if (kind === "pawn-recapture") board.set(at, "pawnsB");
      if (original) board.set(id, original); else board.delete(id);
    }
    total += entries.length;
  }
  assert.deepEqual({sources: sources.length, markedComponents, total, empty},
    {sources: 57, markedComponents: 32, total: 5800, empty: 2351});
  assert.deepEqual(witnessDepths, {0: 2547, 1: 2801, 2: 448, 3: 2, 4: 2});
});
