import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {applyRegisterQueenAuditMove, checkRegisterQueenAuditState, chooseRegisterQueenWhiteReply, createRegisterQueenAuditModel} from "../../src/analysis/search/register-queen-audit.js";
import {decodeAuditReport} from "../../src/review/deviations/audit-report-view.js";
import {analyzeExposedSquares, EXPOSED_SQUARE_VERSION} from "../../src/strategy/white/exposed-squares.js";
import {registerQueenAuditFingerprint} from "../audits/compile-register-queen-audit.js";

const root = new URL("../../", import.meta.url);
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const [templateBytes, reportBytes, runtime] = await Promise.all([
  readFile(new URL("src/data/templates.json", root)),
  readFile(new URL("src/data/register-queen-audit.json", root)),
  registerQueenAuditFingerprint()
]);
const {templates} = JSON.parse(templateBytes);
const bySource = new Map(templates.map(template => [template.source, template]));
const emptyCounts = () => ({defended: 0, vulnerable: 0, unsafe: 0});
const byPawnCount = [emptyCounts(), emptyCounts(), emptyCounts()];
const census = [], pawnTargets = [];
let exposed = 0;
for (const template of templates) {
  const analysis = analyzeExposedSquares(template);
  const pawns = new Set(template.pieces.filter(piece => piece[2] === "pawnsB").map(([x, y]) => [x, y].join()));
  const counts = [emptyCounts(), emptyCounts(), emptyCounts()];
  assert.equal(analysis.defenses.size, analysis.exposed.size);
  for (const [square, chain] of analysis.defenses) {
    const [x, y] = chain.square;
    const attackers = [x - 1, x + 1].filter(file => pawns.has([file, y + 1].join())).length;
    assert.equal(chain.requiredDefenders, 5 + attackers, template.source + " at " + square);
    counts[attackers][chain.classification]++;
    byPawnCount[attackers][chain.classification]++;
    if (attackers) pawnTargets.push({source: template.source, square, attackers,
      classification: chain.classification, defenders: chain.defenders.map(defender => defender.from)});
  }
  census.push({source: template.source, exposed: analysis.exposed.size, byPawnCount: counts});
  exposed += analysis.exposed.size;
}

const report = decodeAuditReport(JSON.parse(reportBytes));
const replays = {templates: report.templates.length, witnesses: 0, plies: 0, white: 0, captures: 0, registerCaptures: 0, waits: 0};
const moveFields = move => [move.side, move.from, move.to, move.piece, move.captured ?? null, Boolean(move.pass)];
for (const row of report.templates) {
  const model = createRegisterQueenAuditModel(bySource.get(row.source), row.options);
  for (const witness of row.cases) {
    let state = model.root;
    replays.witnesses++;
    for (const move of [...witness.setup, ...witness.witness]) {
      const ply = witness.id + " ply " + (state.history.length + 1);
      if (move.side === "W") {
        const reply = chooseRegisterQueenWhiteReply(model, state);
        assert.ok(reply.ok, ply);
        assert.deepEqual(moveFields(reply), moveFields(move), ply);
        replays.white++;
        if (move.captured) replays.captures++;
        if (move.captured === "queensB") replays.registerCaptures++;
        if (move.pass) replays.waits++;
      }
      state = applyRegisterQueenAuditMove(model, state, move);
      assert.ok(checkRegisterQueenAuditState(model, state).ok, ply);
      replays.plies++;
    }
  }
}

const evidence = {node: process.version, classifier: EXPOSED_SQUARE_VERSION, runtime, templatesSha256: sha256(templateBytes),
  registerReportSha256: sha256(reportBytes), templates: templates.length, exposed, byPawnCount, replays, census, pawnTargets};
const bytes = JSON.stringify(evidence) + "\n", digest = sha256(bytes);
const archive = new URL("audit-results/exposed-squares/", root);
await mkdir(archive, {recursive: true});
await writeFile(new URL(digest + ".json", archive), bytes);
console.log(JSON.stringify({templates: templates.length, exposed, byPawnCount, replays, digest}));
