import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {marchLockCapture} from "../../../src/march/routes/victory-march-destination.js";
import {marchHistoryFailure} from "../../../src/march/victory-march-history.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {ProgrammedPlay} from "../../../src/playback/programmed-play.js";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {replayReportedMarch, reportedMarchFixtures} from "../../../test/helpers/march-replay.js";

// Only Black is scripted. After the last attack Black uses the viewer's
// physical wait. White selects every move through the viewer's live policy.
const witnesses = [
  {
    id: "jzdec-side-wall",
    source: "reported-jzdec",
    prefix: 37,
    attacks: [
      [[-323,-1369], [371,-675]],
      [[-242,-1368], [371,-755]],
      [[1182,-1367], [-241,-1367]],
      [[-241,-1367], [369,-757]],
      [[190,40], [194,36]],
    ],
  },
  {id: "corner-return", source: "register-raid", prefix: 125, attacks: [[[-175,-1169], [327,-667]]]},
  {id: "second-corner-return", source: "register-raid", prefix: 171, attacks: [[[-256,-1170], [327,-587]]]},
  {id: "halt-cap-approach", source: "two-halts-left", prefix: 111, waitsBeforeAttack: 11,
    attacks: [[[192,23], [191,24]]]},
  {id: "open-halt-port", source: "unclocked-exit", prefix: 95,
    attacks: [null, [[-256,-1170], [327,-587]]]},
  {id: "four-state-bishops", source: "reported-four-state-clock", prefix: 65, waitsBeforeAttack: 7,
    attacks: [[[748,-2235], [749,-2234]], null, [[762,23], [763,24]]]},
  {id: "side-wall-rank-recapture", source: "nice-5-roof", prefix: 131,
    attacks: [
      [[28,50],[29,51]], [[30,62],[29,63]], [[-94,-2725],[-94,-2684]],
      [[42,48],[43,49]], [[43,49],[42,50]], [[-175,-2726],[1075,-1476]],
      [[27,51],[27,50]], [[27,50],[27,49]], [[-296,507],[-296,-2847]],
      [[31,63],[31,62]], [[31,62],[31,61]], [[-296,-2847],[1076,-1475]],
      [[25,19],[25,18]],
    ]},
  {id: "number-lock-approach", source: "number-9-register", prefix: 213,
    attacks: [
      [[771,53],[770,54]], [[683,81],[682,82]], [[1299,81],[1298,82]],
      [[2267,81],[2266,82]], [[111,53],[110,52]], [[1123,53],[1122,54]],
      [[2278,-47],[2278,-48]], [[1827,53],[1826,52]], [[463,81],[462,82]],
      [[2091,53],[2090,52]], [[947,81],[946,80]], [[1996,8],[1995,9]],
    ]},
];
const data = new URL("../../../src/data/", import.meta.url);
const json = async file => JSON.parse(await readFile(new URL(file, data), "utf8"));
const moveText = m => m.from + ">" + m.to;

async function initialBoard({source, prefix}) {
  if (Object.hasOwn(reportedMarchFixtures, source)) {
    const reference = await replayReportedMarch(reportedMarchFixtures[source], prefix);
    return {store: reference.store, reference: reference.history};
  }
  const library = expandMarchGames(await json("victory-march-games.json"));
  const record = library.games.find(g => g.id === source);
  const position = library.positions[record.position];
  const built = await createCustomPosition(position.definition, source, await json("builder-pieces.json"));
  return {store: new PositionStore(built.manifest, built.templates, "", built.chunks),
    reference: [...position.mainline.slice(0, record.prefix), ...record.moves]};
}

export async function replayRecovery(id, transcript = false) {
  const witness = witnesses.find(row => row.id === id);
  if (!witness) throw Error("Unknown recovery witness " + id);
  const {store, reference} = await initialBoard(witness);
  const game = new SparseGame(store);
  const playback = await MachinePlayback.attach(game, {requireWhiteInput: true});
  const white = new WhiteStrategy(store);
  const invariants = await white.worldInvariants();
  const controls = new ProgrammedPlay({getGame: () => game, getPlayback: () => playback, whiteFor: () => white,
    blackFor() { throw Error("White departed from the programmed line"); }});
  let firstChangedWhitePly;
  const requiredAttacks = witness.attacks.filter(Boolean).length;
  let playedAttacks = 0;
  function result(outcome, detail) {
    if (playedAttacks < requiredAttacks && ["White captured the king","Lock pawn captured"].includes(outcome)) {
      detail = outcome;
      outcome = "Game ended before the last scripted attack";
    }
    return {id: witness.id, outcome, plies: game.history.length, clock: game.halfmoves,
      firstDeviation: playback.deviation ? playback.deviation.index + 1 : null, playedAttacks, firstChangedWhitePly, detail,
      ...(transcript ? {moves: game.history.map(moveText).join("|")} : {})};
  }
  try {
    while (game.history.length < witness.prefix + 600) {
      const i = game.history.length;
      if (playback.needsWhiteInput) {
        const confirmed = playback.confirmWhiteInput(1);
        if (!confirmed.ok) return result("Input unavailable", confirmed.message);
      }
      const action = await controls.refresh();
      const black = game.turn === "B";
      const attackIndex = (i - witness.prefix) / 2 - (witness.waitsBeforeAttack ?? 0);
      const planned = black && (i < witness.prefix ? [reference[i].from, reference[i].to] : witness.attacks[attackIndex]);
      if (!planned && !action?.ok) return result(black ? "Missing Black wait" : "Missing White reply", action?.reason);
      const played = planned ? await controls.move(...planned) : await controls.move();
      if (!played.ok) return result(planned ? "Scripted Black move unavailable" : "Programmed move rejected", played.message);
      if (planned && i >= witness.prefix) playedAttacks++;
      const move = game.history.at(-1);
      if (!black && i < witness.prefix && moveText(move) !== moveText(reference[i])) firstChangedWhitePly ??= i + 1;
      if (game.outcome?.reason === "king-capture" && game.outcome.winner === "W") return result("White captured the king");
      const march = await victoryMarchState(game);
      if (march?.part) {
        if (game.halfmoves >= 100) return result("Quiet-move deadline");
        const world = await invariants.inspect(game);
        if (!world.ok) return result("Invariant failure", world.reason);
        const failure = await marchHistoryFailure(game, march, () => true, invariants);
        if (failure) return result("March safety failure", failure.reason);
        const capture = marchLockCapture(game,move,i);
        if (capture) return result("Lock pawn captured",capture);
      }
      if (game.outcome) return result("Chess game ended", game.outcome);
    }
    return result("Continuation bound");
  } finally { white.dispose(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const ids = args.filter(arg => arg !== "--transcript");
  if (ids.some(id => !witnesses.some(w => w.id === id))) throw Error("Unknown recovery witness");
  for (const witness of witnesses.filter(w => !ids.length || ids.includes(w.id))) {
    const report = await replayRecovery(witness.id, args.includes("--transcript"));
    console.log(JSON.stringify(report));
    if (!["White captured the king", "Lock pawn captured"].includes(report.outcome)) process.exitCode = 1;
  }
}
