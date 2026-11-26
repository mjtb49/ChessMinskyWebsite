import {readFile, writeFile} from "node:fs/promises";

// Extract physical moves in template coordinates. Only the small move catalogue
// ships with the responder. Passes, audit witnesses and reports stay offline.
const input = process.argv[2];
if (!input) throw new Error("Supply the path to the unopposed live replays JSON.");
const replays = JSON.parse(await readFile(input, "utf8"));
const catalogue = new Map();
const tuple = move => [...move.from, ...move.to, move.piece, move.captured ?? null];
for (const {source, history, after} of replays) {
  const moves = history.filter(move => move.side === "W" && move.from && move.to);
  if (!moves.length) continue;
  // The author supplies the continuation explicitly after the Figure 22 pawn.
  if (/transition_entrance_[lr]_with_white_input/.test(source) &&
      moves.some(move => move.to[0] === 38 && move.to[1] === 41 && move.captured === "pawnsB")) continue;
  if (after?.ok && after.piece === "queensW" && after.from && after.to) moves.push(after);
  if (!catalogue.has(source)) catalogue.set(source, new Set());
  catalogue.get(source).add(JSON.stringify(moves.map(tuple)));
}
// In Figure 27 Black can defend either fork pawn. The two replies are
// exercised by the real sandbox and translated viewer in manuscript-critical-targets.
const fork = catalogue.get("transitions/fifty_move_rule_gate.txt");
fork.add(JSON.stringify([
  [22,26,23,25,"queensW","pawnsB"], [23,25,27,29,"queensW","pawnsB"],
  [27,29,24,26,"queensW",null], [27,28,27,29,"pawnsW",null],
  [27,27,27,28,"pawnsW",null], [28,26,27,27,"queensW",null],
]));
fork.add(JSON.stringify([
  [22,26,17,21,"queensW","pawnsB"], [17,21,19,23,"queensW",null],
  [17,20,17,21,"pawnsW",null], [17,19,17,20,"pawnsW",null],
  [17,18,17,19,"pawnsW",null], [16,17,17,18,"queensW",null],
]));
// In the transition exits a gate bishop can lure the state queen off the
// usual approach just before the guard pawn advances to rank 13.
const {templates} = JSON.parse(await readFile(new URL("../../src/data/templates.json", import.meta.url), "utf8"));
for (const {source, pieces} of templates) {
  if (!source.startsWith("transitions/transition_exit") || !catalogue.has(source)) continue;
  const original = new Map(pieces.map(([x,y,piece]) => [[x,y].join(),piece]));
  for (const [bishop, guard, wall] of [[16,17,20], [28,27,24]]) {
    if (original.get([guard,15].join()) !== "pawnsB" || original.get([wall-1,9].join()) !== "pawnsB" ||
        original.get([wall,6].join()) !== "queensW") continue;
    catalogue.get(source).add(JSON.stringify([
      [bishop,14,guard,13,"queensW","pawnsB"], [guard,13,wall,10,"queensW","pawnsB"],
      [wall,10,wall-1,9,"queensW","pawnsB"], [wall,9,wall,10,"pawnsW",null],
      [wall-1,9,wall+1,9,"queensW","pawnsB"], [wall-1,8,wall-1,9,"pawnsW",null],
      [wall-1,7,wall-1,8,"pawnsW",null], [wall,6,wall-1,7,"queensW",null],
    ]));
  }
}
const sources = [...catalogue].sort(([a], [b]) => a.localeCompare(b, "en"));
const properties = sources.map(([source, routes]) =>
  `  ${JSON.stringify(source)}: [\n    ${[...routes].sort().join(",\n    ")}\n  ]`);
const output = "// Physical White routes in component coordinates. See tools/catalog/compile-white-release-routes.js.\n" +
  `export const WHITE_RELEASE_ROUTES = {\n${properties.join(",\n")}\n};\n`;
await writeFile(new URL("../../src/strategy/release/white-release-routes.js", import.meta.url), output);
console.log(`${replays.length} replays, ${sources.length} components, ${sources.reduce((n, [, routes]) => n + routes.size, 0)} distinct routes, ${Buffer.byteLength(output)} bytes.`);
