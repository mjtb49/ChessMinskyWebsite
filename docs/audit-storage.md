# Audit storage and reproduction

The repository contains compact review publications. Complete audit output,
search queues, checkpoints, runtime snapshots and verbose logs belong in
ignored `audit-results/` or `.tmp/`, never in a commit. This policy applies to
Git history as well as the working tree.

## Opening register relays

The 304 opening-relay cases have full physical traces, original machine
definitions, every candidate inventory and runnable snapshots in ignored
`audit-results/victory-march/opening-relay-campaign/`. The first complete
index, `index.json`, has SHA-256
`8940775fac53db5a7e4297556d2d54c2714e6bd38022e60f623d6cca51c634af`.
Each trace filename ends in its full content SHA-256. The index records
the runtime, physical game hash, first deviation ply, outcome and relative
path for each case. [Bounds and reproduction commands](march-opening-relays.md)

After the clock-pawn changes, all 304 complete run records matched their
first-run records. The comparison and final evidence paths are in
`final-index.json`, SHA-256
`6bb8a687bcdce42e61518166f7e3eb795218dd664136278fbd67ef33e035e28f`.
The frozen responder and input files are in `runtime-final/`, with probe
dependency fingerprint
`e2abe1214dc3261335315eec3da5a1d8a638bcef03c8f99e1337a6a587d55682`.
From the campaign directory run `node index-games.mjs --final` to verify
the trace hashes and compare all candidate lists and physical histories.

## Before the victory march

The 36 trace files for the 9,928 JZ and BLACK-input continuations are listed in
`audit-results/pre-march-frontiers/ee7f9560d2973db0b3331023a64757e9367d0ccc27aeeacdbcb663071a22c069.json`.
The index and each trace use their content SHA-256 as their filename. Each
line records both actual moves or the abstract Black pass, subsequent candidate
counts and the endpoint. Node v22.14.0 used the frozen source tree
`.tmp/release-frontiers-1129-c86a31d3c899/`, runtime SHA-256
`c86a31d3c89942e166c36c7972123330163463fb7ac3b754f79d0782977851e5`.
The full release inventory had SHA-256
`a7e98a958aa3fd2b5df374cb834f0ef5dcbeede2c9469f15f94fc4131729b8b6`.
Replaying the complete campaign before and after the resident-register
correction gave identical move histories for these register-free positions.
[Outcomes and counts by pocket](release-frontier-probes.md)

A fresh checkout can run the saved representatives in the compact publication.
To reproduce the full campaign, use the archived release inventory and the two
sources shown below. For the individual second-reply trace files, add
`--index=N` to the corresponding `--fork=2` command for each saved position
(JZ indices 0–19 and BLACK-input indices 0–13).

```powershell
node tools/diagnostics/probe-release-frontiers.js --source=state_blocks/jz.txt --report=compact --fork=2 --turns=14 --index=0
node tools/diagnostics/probe-release-frontiers.js --source=state_blocks/jz.txt --report=full --fork=1 --turns=14
node tools/diagnostics/probe-release-frontiers.js --source=state_blocks/jz.txt --report=full --fork=2 --turns=14
node tools/diagnostics/probe-release-frontiers.js --source=state_blocks/black_input_gate.txt --report=full --fork=1 --turns=14
node tools/diagnostics/probe-release-frontiers.js --source=state_blocks/black_input_gate.txt --report=full --fork=2 --turns=14
node tools/diagnostics/probe-release-prompt.js
```

The last command plays the assembled BLACK-input → HALT game from the opening,
with a 400-ply limit. Its 317-ply trace is in the same evidence directory under
`d6a3153a4dade4f1fe280452d48689a388e1c5ddb792b5460090b497b368079b.json`.
The Node version matches the frontier run. Its runtime SHA-256 is
`c65bd92280c892538fdd205450b5c371143a3d6bac6acca589a6637f0929ec69`
and its source tree is `.tmp/release-prompt-1129-c65bd92280c8/`.

## Physical forks at the BLACK-input prompt

The current probe starts at the actual opening, reconstructs the input prompt
and uses the viewer's programmed response for White. It checks physical
occupancy after every nonterminal deviation and response, march confinement
from activation, and any immediate Black capture of a White king after each
nonterminal White move. Undo restores the shared prompt before the next
candidate. The two short runs stop at the first native queen move, and the
two long runs follow each deviation for up to 240 Black turns.
With `--finish`, a branch still open at the bound is recorded and the command exits unsuccessfully.

```powershell
node tools/diagnostics/probe-black-input-replies.js clock 24
node tools/diagnostics/probe-black-input-replies.js bare 24
node tools/diagnostics/probe-black-input-replies.js clock 240 --finish
node tools/diagnostics/probe-black-input-replies.js bare 240 --finish
```

The 95-file runnable snapshot is in
`audit-results/black-input-prompt/runtime/node_modules/b567b17963152fe9f824d511a1acfdced42108bf48fe1e4d9afb25280bc3827a/`.
The campaign used Windows x64, Node 22.14.0 and an Intel Core i7-1370P.
The full traces store the machine definition, opening history, complete
candidate inventory and every subsequent physical move and clock.
[Counts and representative lines](release-frontier-probes.md#black-deviates-at-the-input-prompt)

The four report hashes, source inventory, per-pocket counts and longest lines are in
`index-baa652b968a4232bb509568f64892f598343a6d32d6e4f0435c422a9f44a287f.json`
in `audit-results/black-input-prompt/`. The two full-game SHA-256 values are
`59707838473723b74218c9893228495e6724f45322420ab1589cddc3d508fa53` (clocked)
and `acf7c846ad3aae632e85e0d9afa11ea7c82b115c882aab49a799c5091cc8ee72` (bare).
Fixing the missing roof pawn changed only opening 89 in each layout
(`comparison-f044fa1d3c5d18edc13a635eb0222dd5768d854ddc0958edc3bb3eefa89e3925.json`).
With the subsequent perimeter escort fix, all four runs matched every candidate,
move and clock. The comparison also verified every short trace against its full game
(`comparison-4f99fd92e5d12a121cccf3ab1137bc79f455a38bfdd3285b8d02149cdef095a8.json`).

The local response timings, browser transfer logs and preceding published
transfer table are in the `measurements/` subdirectory. Its manifest SHA-256 is
`ae501fdfc16e42dc29d9b2dd87f1c428b7df9db0dcc39f8bfec30a345eb6c38f`.
To time the split-escort game, copy the archived `time-input-diversion.mjs` into
`.tmp/` and run `node .tmp/time-input-diversion.mjs 59707838473723b74218c9893228495e6724f45322420ab1589cddc3d508fa53 67`
in the working checkout. The sampler verifies every White move. The three-run
series has SHA-256 `c187d5a8ef3d8da3b1797c64f73f7b8b000cb78bfc62d8a2f866ded1fa567202`.

The capture-last-mover and immediate pawn-recapture variants have their own
input inventories and frozen runners. [Alternative Black replies and full roof replays](#black-input-roof-after-a-register-sacrifice)

## March evidence

The sustained-counterplay probes store each local release or remote-pressure
trace in ignored storage. The compact report lists the per-template and
per-pocket counts, trace inventory hashes, runtime fingerprints, limits and
the locations of supplemental campaigns. [Sustained counterplay results](march-pressure-results.md)

The [victory march replay collection](victory-march.md) contains 30 physical games on 11 machine definitions, up to 20 states. White captured a Black king in 28 games and the first transition bishop-lock pawn in both kingless games. The bound is 500 plies after the chosen Black deviation. Seven games include a local gate defender capturing an arriving queen. The larger-machine register challenges retain the waiting move used to identify White's intended ray, Black's actual interference, and White's reply.

Rebuild the standard games with `npm run probe:march -- --workers=6 --resume --publish`. The collector writes complete moves under `audit-results/victory-march/`. The compact publication is the source for both the physical replay and its eligible capture points. Use `--only=<case-id>` to run a single case. [Standard games](../src/data/victory-march-games.json)

The complete 30-game collection has SHA-256
`7adeea6d423725a458f7ffccd8a7b650dcffe67ee5f0723e6a6799b8c281f837`.
It includes all three counterplay games on the 20-state Collatz False test
board with White input on R1.

The separate [register-offer probes](march-counterplay.md#register-offers-to-travelling-queens) record per-root counts, bounds, commands and hashes for 328 branches, including eight additional gallery roots. Full traces are in `audit-results/victory-march/counterplay/`.

The reviewer serves one physical history per game and Black policy. Deep links to removed continuations report that the replay is unavailable. The previous publication, its inventories and its documentation are preserved only in ignored local storage. The SHA-256 of the 28-file inventory is `745d2728e70e04e76969a9604968ec6dec1de909dcafb81aed6b8c07a6f7d393`. Its path is `audit-results/victory-march/replaced-publications/<SHA-256>/inventory.json`.

The replaced standard and sacrifice continuations, their capture indexes
and the corresponding replay sources are also preserved locally in
`audit-results/retired-march-2026-11-27/`.

The seven bottom-corner raids use their named games up to the first bottom-wall activation. Each raid continues to king capture within 260 plies. Run `node tools/march/probes/probe-march-raid-branches.js --publish` to collect the physical games and `node tools/march/evidence/test-march-captures.js --raids --workers=4 --publish` for interceptions. [Raid publication](../src/data/march-raid-branches.json)

The recorded Small JZDEC gate witness starts from a conditional arrival of two existing middle-wall queens. On ply 96, the gate pawn captures the White queen at `(51,-1356)`. Her escort recaptures, and White takes the first transition lock pawn on ply 173. The 32,434-byte served record has SHA-256 `4bfe6831aa1f45bf938b71904e124584d7eb0c055b0b2c64819fc37b80dfb6b1`. The gate capture reviewer uses this recorded prefix for its published branches.

To play the same setup with the current responder, run `node tools/march/probes/probe-march-gate-witness.js`. At the ordinary clock of 3 on ply 13, White now shifts the vacancy from `(28,-1320)` to `(28,-1319)`. The physical gate interception and escort recapture still occur on plies 96 and 97. White takes the same original lock pawn on `(21,65)` on ply 181. The current full replay is `audit-results/victory-march/b6592b996f6595900dd273dada0dd4961d9706911aa713ce0285f2da4f46577f.json`. The collector checks original actor confinement after every physical ply.

The second Small JZDEC game runs from the original board through a physical pawn interception at (139, −1356) to the first lock capture on ply 267. Reproduce it with `node tools/march/probes/probe-march-stock-gate.js --publish`. The verified 30,352-byte publication has SHA-256 `56c0c4d89d43a073f275e689669454ea7105a93abeb9277a4347fa1c08dba10b`. [Small JZDEC gate games](victory-march.md#the-defended-small-jzdec-gate)

All 173 single-register and both three-register gate trials reached the first original bishop-lock pawn. The longest continuation used 222 of the allowed 500 plies. The 14,107-byte result is `src/data/gate-capture-tests.json`, SHA-256 `254e23462c2af597356e99cdbc5a2926ee3f17b3286c64ca84e77db4e972b88a`. Three branches used a different safe queen recapture and were played again. Full traces are in `audit-results/march-capture-branches/22.14.0/<row runtime SHA-256>/`. The input hash `5de7661ab4ed5a316f8f92d737515ce4132efc345e7ae72e23d073c4d80523cd` covers the stock game followed by the conditional game. The frozen starting boards and collector are in `.tmp/gate-capture-snapshot/e2af26ef2d9f074ac9e5b3aab1cd4d2815f9d70830c960ad17ca7d2fffb7f1c8/`. [Small JZDEC capture trials](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=gate-captures)

The [first-departure inventory](march-component-escapes.md) gives the source
release witnesses, reproduction commands and the location of the full
activation-to-exit results in ignored local storage.

The first-departure reviewer ships 895 activation seeds in
`src/data/march-first-exit-seeds.json`. Its 193,225-byte index shares pocket identifiers and release endpoints. Expanding it reproduces all 895 original records byte for byte, archived at `audit-results/march-first-exits/seeds-8d5072913777bc0eb83bd2b9fc0b76b83cc21c54bf6d1f215a9435ca3be015d1.json`. The 182 distinct setups share seven
machine definitions and a dictionary of physical release moves. The viewer
rebuilds the selected board and plays the live responder in a worker.
Regenerate the seeds with `node tools/march/evidence/publish-march-exits.js` and the path to
the hash-named full first-departure result. [Replay first departures](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=exits)

The outside-activation reviewer stores the setups and endpoints for 105
incoming queen pairs in 26,303 bytes. Its worker reconstructs the visiting
pair, native activation and first native departure. The first-departure
report gives the per-component counts, publication hash and full local
archive. [Arrivals from outside](march-component-escapes.md#arrivals-from-outside)

Simulated register captures have a 500-ply continuation limit. The capture
collector stores one complete continuation per distinct physical prefix,
shuttle repertoire and single- or successive-capture setting in
`audit-results/march-capture-branches/<Node version>/<runtime SHA-256>/`.
The served inventories record eligible source plies, measured outcomes and
unmeasured cases. A test with no recorded outcome can be run in the reviewer.
The report records both the source publication hash and the responder hash.
Use `node tools/march/evidence/test-march-captures.js --workers=8 --publish` for the standard
games, `--four` for four-state games, `--raids` for corner raids and `--gates` for the stock Small JZDEC gate games.
`--publish-available` publishes completed checkpoints alongside the remaining
capture points. Use `--finish-pending --publish` to continue an incomplete
inventory on the same physical source. Completed rows keep the runtime that
originally measured them. `--finish-pending --available` writes a progress
snapshot under `.tmp/` without replacing the served baseline. Once the complete source collection has been measured,
`--retest-unresolved --publish` reruns failed outcomes and recorded invariant
violations. Add `--retest-trace-issues=<trace-audit-file>` to replay every game, interception ply and capture mode flagged by an independent clock or pipe audit of that same publication. Successful rows keep their original measured provenance unless the audit selected them for a fresh run. The
report's `runtime` applies to rows without a `testedRuntime` override.
`previousReportSha256` identifies the archived full baseline publication.
[Capture evidence](victory-march.md#simulated-register-captures)

To update trials after a change to the final HALT clock traversal, run
`node tools/march/evidence/scan-march-clock-arrivals.js` against the previous publication.
The resulting file under `audit-results/march-clock-arrivals/<sha256>.json`
identifies the first physical contact with the HALT lock in each affected
continuation. After updating the physical games, use the collection's usual
capture-runner flags with `--refresh-physical-source --resume-clock=<file> --publish`.
The runner matches the complete starting setup, ordered waiting moves,
played prefix and interception mode. For matches, it checks and replays
each old move, including its piece identities, synthetic register number
and clock. It runs the current responder from the turn before first contact.
A changed input key starts a new trial at its original interception point.
The compact report records the contact inventory's SHA-256. Each resumed
full checkpoint records the earlier runtime, replayed length and contact ply.
Run `node tools/march/evidence/scan-march-clock-arrivals.js --check-marked-route` on the
new publications to check the five marked squares and descent into HALT
in both physical games and simulated continuations. The checker follows
original queens on the board and recognizes an earlier mandatory king
capture. Its per-game and per-interception findings are saved in the same
clock-arrival archive.

## Crossing rook replies in the reviewer

The four R1 crossing-rook continuations are published against the full four-state gallery digest. Each entry supplies its physical base game and rook moves. The reviewer can branch at a legal move of the original crossing rook and play White's reply.

```sh
node tools/march/probes/probe-march-crossing-rook.js --publish
node tools/march/probes/probe-march-crossing-rook.js --review-choices=four-state-machine-ply-153-rook-patrol
```

[Crossing-rook games](../src/data/march-crossing-rooks.json) · [Crossing-rook tests](../test/march/routes/march-crossing-rook.js)

## Register-queen capture inventories

Each inventory identifies the physical source, eligible ply and outcome
of each measured simulated register interception. These continuations have
a limit of 500 plies. A kingless game reaches its milestone when White
captures the first original transition bishop-lock pawn.

| Source games | King captures | Lock-pawn captures | Unmeasured trials |
| --- | ---: | ---: | ---: |
| [Standard games](../src/data/march-capture-tests.json) | 1,125 | 61 | 0 |
| [Four-state R1](../src/data/four-state-capture-tests.json) | 464 | 0 | 8,422 |
| [Four-state guarded entrances](../src/data/four-state-guarded-capture-tests.json) | 18 | 0 | 0 |
| [Bottom-corner raids](../src/data/raid-capture-tests.json) | 342 | 0 | 0 |
| [Opening sacrifices](../src/data/sacrifice-capture-tests.json) | 671 | 347 | 0 |
| [Larger-machine obstructions](../src/data/varied-capture-tests.json) | 150 | 0 | 0 |
| [Small JZDEC gates](../src/data/gate-capture-tests.json) | 0 | 175 | 0 |

Across these seven collections, none of the 3,353 measured trials recorded
a safety violation. The 8,422 remaining four-state trials can be played
individually in the reviewer. [Four-state coverage](four-state-march.md#interceptions-during-the-march)

The independent crossing geometry inventory can be reproduced with
`node tools/march/probes/probe-march-crossing-geometry.js`. The full result is saved in
`.tmp/march-approach-inventory.json`, SHA-256
`d2f6910702e8ff3876c3bf2c0d99887702a7239ee25acc321643f713480e38c3`
(9,474,112 bytes, Node 22.14.0). The previous three-machine inventory is
preserved at `audit-results/victory-march/84374bd4233fd8f3bea97d8da37d499f84888578f103d430f46a70963c1dcca6.json`.
The [march notes](victory-march.md) give the results for all 4,218 crossings
and 16,872 sectors across nine machines. A positional argument such as
`collatz-20` runs one board and saves a separate file in `.tmp/`.

The opening-sacrifice collection contains 11 physical games, including three from the Small BLACK I/O board. Run `node tools/march/probes/probe-march-register-sacrifices.js --publish` to build the physical games. Run `node tools/march/evidence/test-march-captures.js --sacrifices --workers=5 --publish` for the eligible simulated captures. [Physical offers](../src/data/march-opening-sacrifices.json) · [Capture trials](../src/data/sacrifice-capture-tests.json)

## Local Black replies at the HALT clock

Six clock defenses start at a verified breach on the current R1 board. The compact report identifies the full four-state evidence and its own full move archive. The reviewer also allows the reader to play legal clock-bishop moves, pawn defenses or king waits from these positions. Each selected reply runs the live strategy. The limit is 100 White turns after the chosen Black defense.

```sh
node tools/march/probes/probe-halt-clock-defenses.js --publish
node tools/march/probes/probe-halt-clock-pair-witnesses.js --finish
node tools/march/probes/probe-halt-chamber.js
```

[HALT clock publication](../src/data/march-halt-clock.json) · [Clock controls](victory-march.md#play-a-local-defense-at-the-halt-clock)

## Checking recorded march traces

The clock and pipe checker reads each saved branch, its actual source prefix and its recorded generator version. The result includes every affected game, injection ply and capture mode, individual offending moves and counts of intervals without direct vacancy evidence. Each result is stored under `audit-results/march-capture-checks/<SHA-256>.json`. The trace-set digest covers the exact saved files. [Measured clocks and vacancy bounds](victory-march.md#checking-the-clocks-and-queen-paths)

```powershell
node tools/march/evidence/check-march-capture-traces.js --physical-only --replay --check-recaptures --check-gate-bishops
node tools/march/evidence/check-march-capture-traces.js --complete --replay --check-recaptures --check-gate-bishops
node tools/march/evidence/scan-march-clock-arrivals.js standard raids gates four guarded sacrifices varied --check-marked-route
```

Use the `sourceSha256` or physical evidence digest recorded in the publication to match local traces to the games being checked. A previous board's counts and outcomes cannot be carried across a program change. The trace checker reports missing branches and distinguishes physical moves from simulated interceptions. The Small JZDEC gate collection retains its independent complete checks for 175 trials.

## Evidence available in a fresh checkout

Publications retain exact aggregate, component and pocket counts; complete
phase/setup inventories; effective limits; policy and runtime provenance;
unresolved-case identifiers; and small representative replay examples across
components, pockets and outcomes. Every retained failure witness remains
available. The GUI obtains totals from coverage metadata, independently of the
smaller sample of histories.

Repeated immutable metadata and inventory rows are stored using lossless shared
values and record tables. `decodeAuditReport` restores the ordinary data
structures. Header hashes and archive paths are directly readable. A fresh
checkout can display totals, regions, explanations and representative moves
without the ignored full records.

## Current publications

The main viewer's optional green capture overlay compiles the shared signed
reviews with `npm run web:reviews`. Format 2 shares identical capture rows
across signatures. All 29,974 rows under the 143 signatures were compared
with the preceding publication, including their order and move details.
The packed file contains 4,818 distinct rows and has SHA-256
`009aced02b8bfb89ecd79f270a85fa382b833641ef6047745826f7feb3e55639`.
The JZDEC bottom rook changes the signatures of seven arrangements. Rechecking
their 3,672 permitted capture rows reproduced every target and its ordered
capturers. The preceding packed overlay is archived in
`audit-results/jzdec-bottom-rook/prior/capture-redesign-overlay-f3039927d1b35ae0ad2788250a50da7e2ee42b3853847c7506aecd1f978813d1.json`.
The preceding expanded publication is archived locally at
`audit-results/capture-overlay/fbdfab5a0e76c410e3c0d922d6e38019a0cdb28065f285450f1e2ef0bb7a7f20.json`.

| Audit | Scope and evidence |
| --- | --- |
| [Ordinary confinement](black-deviation-results.md) | Local Black actors and passes. The standard run covers 52 components. |
| [Central JZ confinement](black-deviation-local-followup.md) | Larger searches of the sixteen central-pocket configurations at the policy and bounds recorded there. |
| [White queen release](white-queen-release-results.md) | One current result per authored setup. After the first state-queen capture of a Black pawn, physical Black replies come from its original interior. |
| [Register attacks](register-queen-audit.md) | Three outside queens and enabled local pawns, with radius 15 and the author's 26-half-move horizon. |
| [Extended pipe crossings](black-deviations.md#extended-pipe-crossing-runs) | Author-designated archive. The four crossings retain their recorded evidence and scope. |

`publication.archivePath` identifies the full local JSON. Use
`publication.originalReportHash` to verify the exact file bytes.
`publication.fullEvidenceSha256` identifies the canonical evidence used by
the full reproduction checks. A source-selective refresh records its
provenance separately from those deterministic results.

| Full local evidence | SHA-256 |
| --- | --- |
| Ordinary confinement | `537495506a7d979c5059b22a7b61297a4f82f809808407c1ff6a8cb09fed3636` |
| Central JZ confinement | `0a728de1a87900da30cbc1de857e5a32f41c31bbb9008cd333a883fc6139e52b` |
| Register attacks | `7201511e1e8f4f668836fe64d3954c325401118c86cdc80cb568333c541f819e` |

After the WHITE entrance shortcut, the ordinary confinement audit reproduced
both entrance rows, each with 5,041 Black turns. The register audit excludes
transition components. Both safety collectors use synchronous capture rules.
The publications record the collection runtime and full request and result
hashes for all 52 ordinary components, all 30 register roots and all 16
central JZ searches. Each hash in the table identifies the full local report.

The queen-release publication covers 371 authored starts. All 27 JZDEC State
Bottom starts were searched again with the White rook on `(265,39)`.
The other 344 starts retain their measured results and native checkpoint
hashes. These include the ten starts per hand from the WHITE-input
transition entrance refresh. The compact publication records each start's
collection runtime, input hash and full phase result hash. The current
totals, bounds and full evidence SHA-256 appear in the
[queen-release results](white-queen-release-results.md).
A full `audit:release:check` recomputes every start using the installed runtime.
[Release publication](../src/data/white-queen-release-audit.json)

## Original exposed-square designations

The viewer computes each designation from the original component template.
The 2026-11-27 census counted all 15,550 exposed squares in the 56 shipped
templates. [Definitions and examples](exposed-squares.md)

The corrected `data/components/state_caps/jzdec_state_bottom.txt` has
SHA-256 `4a7c6f07dc4d2f5b0611f68993dfd36787f98ea91ad7971cd8a8fe4f1af92279`.
Run `npm run web:data` to regenerate the expanded and packed templates,
builder catalogue and preset placements. Run `npm run verify` to compare
the generated boards with the six exact reference positions.

| Original Black pawn attackers | Required White defenders | Defended | Vulnerable | Unsafe |
| ---: | ---: | ---: | ---: | ---: |
| 0 | 5 | 13,110 | 2,130 | 0 |
| 1 | 6 | 137 | 101 | 3 |
| 2 | 7 | 4 | 65 | 0 |

Replacing the JZDEC State Bottom pawn on `(265,39)` with a rook removed two
exposed squares, added one, and changed the defender order on three
continuing targets. The exact before-and-after assignments are archived in
`audit-results/exposed-squares/dafedbc2b11f9850fe570702e57050c9190d407523c4798494a7f0af8c549e4f.json`.
The following counts are per template in each row.
The other 42 templates have no exposed target attacked by two pawns.

| Templates | Defended with seven | Vulnerable |
| --- | ---: | ---: |
| JZDEC State Bottom | 0 | 10 |
| INC State Bottom, BLACK Input State Bottom, JZ | 0 | 6 |
| BLACK Input Gate | 0 | 3 |
| Left wall hole, right wall hole, bottom-to-top gate | 0 | 2 |
| Top-left wall corner, top-right wall corner | 0 | 1 |
| Pipe-L and Pipe-R with leaks | 1 | 7 |
| Pipe-L and Pipe-R without leaks | 1 | 6 |

The current register responder reproduced all 672 White decisions in the
139 published register witnesses, including 226 register captures. All 1,361
stored plies passed the physical replay checks. The register inventory
contains 1,599,703 checked Black turns. Of those, 80,000 were measured
again on the corrected JZDEC bottom cap. Its search found zero failures
and had 2,681 positions pending at the turn limit. The other 29 components
retain their original measurements and bounds. [Register audit](register-queen-audit.md)

Run `node --test test/analysis/registers/exposed-squares.js` for the
classification regressions. In a fresh checkout,
`node tools/diagnostics/verify-exposed-defenses.js` reproduces the census
and replays the retained register witnesses. The run used Node 22.14.0,
classifier version 4 and register runtime
`ad04b241b6b91453f9246fc46d7a24666d1f1e74729995416e735ffab2174264`.
The per-template counts, pawn-attacked targets, ordered defenders and replay
totals are in `audit-results/exposed-squares/21061197f9b27c60af7fa85f58f201c4287dbe0825fa839fe9bf5adfcbf0b4c5.json`.
The census with the pawn on `(265,39)` is in the same directory under SHA-256
`41137f079497e23e17d0973fcebcf00fbde2667d5b555a6c8ed49840a82430ed`.

## Reproduce a collection

```powershell
npm run audit:black:check
npm run audit:release:check
npm run audit:register:check
```

These commands run the ordinary audits and compare full evidence, including
unsampled rows, with the corresponding publication. The release check
bypasses saved phase checkpoints. Use the corresponding commands without
`:check` to collect and publish a fresh inventory. Use
`npm run audit:black:report` to render the saved standard report. See the
[deviation guide](black-deviations.md#commands) for worker options and
single-source diagnostics.

Module paths and source bytes contribute to runtime fingerprints. Moving a
module changes the fingerprint used for new collections and checkpoints.
The victory-march and four-state collectors also hash machine definition
filenames, so renaming an input changes their next collection fingerprint.
The checks print both the recorded and installed runtime identities when a
fresh collection reproduces the complete evidence digest. The comparison
retains geometry, search options, counters and witnesses. The published
reports and their original collection hashes remain available after a move.
To resume an existing runtime-bound checkpoint, use the checkout and Node
version that produced it. The extended pipe archive retains its separate
rules on resumption.

Preserve full records under ignored `audit-results/` before replacing the
public file. Keep temporary filtered probes and checkpoints there or in
`.tmp/`. To compact a complete local report:

```powershell
node tools/audits/publish-audit-report.js --input audit-results/<full-report>.json --output src/data/<public-report>.json
```

The publisher records the full digest and the samples it retained. Use
repeatable `--extra-case-id` arguments to retain particular witnesses.
Keep the current policy, geometry and unresolved inventory visible in the
public report. General audit commands do not authorize extended pipe testing.

## Physical obstructions on larger machines

An obstruction branches at the first different Black move in a named standard game. The physical publication identifies that turn, the register and both squares. Run `node tools/march/probes/probe-march-varied-blocks.js` to play the available cases and `node tools/march/evidence/test-march-captures.js --varied --publish` for their eligible interceptions. [Physical branches](../src/data/march-varied-blocks.json) · [Interception results](../src/data/varied-capture-tests.json)

## Four-state march gallery

The full R1 publication is `audit-results/victory-march/four-interiors-40036d9da2562c3c30632d1f3e59007b326dc8f94ba9a0d415c7ab1575b5e746.json` (6,584,142 bytes). Node 22.14.0 played all 440 short probes and all 361 long games with responder fingerprint `9438f7628c66bdbc50723f3090d8122f437e54af06a6efa745d03693bbbeff91`. The compact publication includes 216 games and a row for each placed interior. The 145 remaining histories are reproducible from the portable seeds. Both clock settings use Black input 7 and two WHITE increments on R1. [Per-board counts, search limits and reproduction](four-state-march.md)

| Current file | Bytes | SHA-256 |
| --- | ---: | --- |
| [Four-state gallery](../src/data/march-four-interiors.json) | 1,029,199 | `a584f5e868ea1233f1babe486b20821e0ddcc6cb1169b06e424c05b93c579c85` |
| [Four-state seeds](../src/data/march-four-seeds.json) | 11,321 | `6cb79679466b20248b974c86cee2c62dc13a7312bf3e2c00642b415d2c6336b3` |

The bishop, crossing-rook, HALT-clock and simulated-capture publications identify the R1 gallery used for their own results. The Pages build compares both board definitions to the authoring program and checks the digest on each dependent report. Optional full evidence files must match the published SHA-256 before the reviewer reads their games.

The current four crossing-rook games are archived under
`audit-results/victory-march/crossing-rook/e4aa9071526762bb38660875815291432991dec6fadbc8c31333726285370d07.json`.
The six HALT-clock games are under
`audit-results/victory-march/halt-clock/0b6e38891564a33b5fe5dc9226e090dd4beb14b7e5cf0a2cc66aff8cf3dd304f.json`.
On these boards 84 HALT-chamber continuations ended in king capture within
eight plies. The 51 prescribed two-bishop sequences each received both White
replies. Their full evidence digests are
`505c39e4d50f978edea826bc6d7f2e78cb1d68704cfcb25f4c1252da4491d848`
and `c55e4f867730c71efba5777be134aabea5d1ca2dfb1b4edfea6cd0ec1152c7a0`.

## March counterplay

The [victory-march counterplay workflow](march-counterplay.md) writes its
complete branch inventories and physical witnesses under
`audit-results/victory-march/counterplay/`. Each filename includes the
SHA-256 of its contents. The report identifies the source replay, strategy
runtime, original component placements, selected Black moves and the
termination reason for each continuation.

The 39-run assembled counterplay index has SHA-256
`989f9180c24f3d1813197bd77298b241c92af8dee757b45dae39fdfd3c5bd521`.
The [counterplay report](march-counterplay.md#measured-campaign) lists the
observed outcomes, limits and scope of each run.

The activation sweeps use the shipped physical release seeds. The two-reply
indexes in `audit-results/victory-march/counterplay/releases/` are
`38d2f551b7fca41c213ddde4a2218228665d9e341944b7a2340c29415431fb2d.json`
for all 895 sampled seeds and
`458286b39ce4a9468d18d29be85c104da8bf95eae12fb28fcb8f8d93be093a3d.json`
for all generated choices at 31 representative seeds.
The complete first-move index in the same directory is
`campaign-e1f6ad034699a5de63971700ad8e2692268fcbf1b7e8bd46af52b01c883d6078.json`.
Its 31 template indexes cover 37,878 Black moves and 37,878 physical White
replies. The filenames identify the SHA-256 of the exact JSON bytes.
[Per-template results and input hashes](march-counterplay.md#conditional-release-results)

## All 895 conditional releases

The November 29 campaign starts from every case in `src/data/march-first-exit-seeds.json`, SHA-256 `311895d2bd2a0a1b3794d42f00898a56ae51fdf4fe9163943064648cc5655b08`. The indexes preserve the conditional setup, original pocket, selected physical Black moves, programmed White replies, clocks and endpoint. Full traces are in ignored `audit-results/victory-march/counterplay/releases/`. The component and pocket counts are also available in the [tracked release table](march-pressure-results.md#release-positions).

The 92-ply reset index is `all-895-5364b945399496b546fd775859d5f68efba3e39afddd3c01c5557ce2530d5712.json`. Node 22.14.0 replayed every physical move and verified the piece, capture, clock and terminal king against the game engine. The replay counts for each template are in `physical-92-9fbcefde7ce5b6462b42b5f48dce0669d265a100db4b4b7e6d5f0938850118c2.json`. Both filenames contain the SHA-256 of their JSON bytes. The full index also gives the number of resets due, missed resets, physical plies and endpoints per original pocket.

The previous index `all-895-e0d8c3fa56328c5a69ea32940b3280f5cb84e4c2f4853e36b418eb063d9bfe19.json` preserves all original traces on frozen responder `bf0e501bd59ee4555df738353f06126cc0d92548b86ddba75f54d327018db756`. Two templates had reached the new clock threshold. All 18 left WHITE-input entrance and 15 WHITE-input exit starts were freshly selected on frozen responder `b9b41b3d9fb8e54279bb9a33eb54bb701ea6e1d93a36c8fb46ef2927468a0f14`, saved under `.tmp/release-reset-92/node_modules/` by its hash. These two runs changed one continuation each. The remaining 29 template inventories retain their original selection and were physically replayed with the new responder's board engine.

To repeat the physical check from the saved evidence, copy `5dfe158d491db3d25e5af580100e0899b90bca18b134ffdfa8f5d0292ccf89fa.mjs.source` from the releases directory to `.tmp/reset92-physical.mjs` and run `node .tmp/reset92-physical.mjs`. The per-pocket verification and index writer is saved alongside it as `ce6cfe529449140551dd11f072d344391f21e25f83bf214ccfd4711e191f28b0.mjs.source`. Run a `.tmp/` copy with the current left entrance, exit and 102-pocket inventory hashes as its three arguments.

To reproduce the 31 component inventories, run the following from the repository root in PowerShell. It selects all indexed releases once. Before the physical waits, Black uses capture priority in JZ and pawn priority in the other templates.

```powershell
$sources = node --input-type=module -e "import fs from 'node:fs'; import {expandExitSeeds} from './src/review/march/departures/march-exit-seeds.js'; const data=expandExitSeeds(JSON.parse(fs.readFileSync('src/data/march-first-exit-seeds.json'))); for (const s of new Set(data.cases.map(r=>r.source))) console.log(s);"
foreach ($source in $sources) {
  $policy = 'pawns'
  $depth = 100
  $tail = 220
  if ($source -like '*_state_top.txt') { $depth = 24; $tail = 276 }
  if ($source -eq 'state_blocks/jz.txt') { $policy = 'capture'; $depth = 32 }
  node tools/march/probes/probe-march-release-counterplay.js --cases=all "--source=$source" "--policy=$policy" "--depth=$depth" "--tail=$tail"
  if ($LASTEXITCODE -ne 0) { throw "Release probe failed for $source" }
}
```

## Clock resets and White king safety

The release check restored every original setup from the 895-case inventory above, played its 224,660 recorded plies, and searched for a physical capture of any White king at each of the 112,330 Black turns. Every position contained a White king. Black had no immediate winning capture, and both clock-due White turns reset to zero. The full per-template counts and input inventory hashes are in `audit-results/victory-march/counterplay/releases/royal-check-a376ba96a5a5b5f57e9377574e15ddb78c89270a09c7e35f29ae276adbee6572.json`.

The conditional pin collection uses two White kings, one wall reserve and one exterior clock pawn. Black stages a slider on a ray through the exterior pawn towards the second king. It tests eight directions, two compatible Black piece types per direction, attacker distances 3 and 6, king distances 4 and 7, and presence or absence of a second blocker two squares toward the attacker. Four independent White turns per board start at clocks 92, 93, 98 and 99. The 128 boards and 512 responses are saved in the same directory as `royal-pins-a5c330770e49adfc53246aa4485532fb166070b894593f17c86be287bdbba2c4.json`. These are constructed tactical positions. The independent game replays above use recorded release positions.

| Attack line | Positions | Positions where the exterior push loses a king | Exterior pushes | Reserve pushes | Register captures | Other captures |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| File | 32 | 0 | 128 | 0 | 0 | 0 |
| Rank | 32 | 16 | 64 | 64 | 0 | 0 |
| Diagonal | 64 | 32 | 96 | 128 | 16 | 16 |

Both checks used Node v22.14.0. Their reports include the release probe's source fingerprint and the pin report records each physical response. Copy `bc1fcb40ec3754133267b47251eba4fab2bdcb35a24ad04200a2e0c4857a2cbb.mjs.source` and `354ef4173ba6435f6bb4fafcfcf71f269c180b7eb6322a2b7583d1a5774ee005.mjs.source` from the releases directory into `.tmp/` with the names `reset-priority-royal.mjs` and `reset-priority-pin-sweep.mjs`. Run each with `node`. The tracked regressions also test a register sacrifice that pins one possible capturer, with and without an alternate defender. [March safety tests](../test/march/safety/victory-march-safety.js)

On the left entrance and exit positions where the clock actually reached 93, the warm median for `WhiteStrategy.propose` was 192 ms and 179 ms respectively. With the same boards at clock zero, the medians were 204 ms and 188 ms. Each measurement used ten calls following the first proposal on the fork. Node 22.14.0 ran on Windows x64 with a Core i7-1370P alongside the repository tests. These timings measure strategy calculation on the two positions. The timing record is `reset-timings-94534a0a2e439e458db7dd1d8c101fc74d93188077af8ed68eec6451df215964.json`. Copy `5c4fccb71d9ae82f92009788ec72c466cd52c3f97175b0ab07fda4dd7f892689.mjs.source` from the releases directory to `.tmp/reset-priority-warm.mjs` and run it with `node` to repeat the measurements.

## Pawn pressure through the state walls

The ten November 29 inventories used Node 22.14.0, frozen physical checker
`f6ac031016dc141eba8dcc2241ceeabbd68571d1209b8f357afa4384dd1567a3` and
release seeds with SHA-256 `311895d2bd2a0a1b3794d42f00898a56ae51fdf4fe9163943064648cc5655b08`.
The combined index is `audit-results/victory-march/counterplay/releases/campaign-3558cc39b63f48cf5c02bc43974f4619c0a2f7dcfbc5b2a1ea647ae4b8a22ab4.json`.
Each component index identifies the full trace by SHA-256 for every conditional release, including its pocket, physical moves, clock and endpoint.

| Component | Index SHA-256 |
| --- | --- |
| INC State Top | `611499fcd833f87ed16025b7a85eacd525ae828bb22cef8120796c4bf2bae266` |
| JZDEC State Top | `27d51d9341cc1004b69273018a9d0ee7bbecc0edc7ec5aa24f80baff1116d114` |
| BLACK Input State Top | `9816fd1b4a139e6dce8a995085a65b952390d0ab97a55aa7e92f20348354a39c` |
| INC State Middle | `c8f8848539a9a22e7289ff6cba073a753ef294e2ec3c1d16f6f610bf666b9286` |
| JZDEC State Middle | `20daf7407d6684eb079dae5c67051fb5ea3d0e733584da533d019c785c81881b` |
| BLACK Input State Middle | `4e59e2ab3f02c0ef85b4149c4f29e35631957505b2835903d6dad006426b090d` |
| INC State Bottom | `30789d03720bcd7df5cffbb708bf7ba4d8fc09fa90e13baaafca1e9cc3d8f03f` |
| JZDEC State Bottom | `5de1a45baf1e2c137815d883e46b119ab3bce39c8729705ac5bc525e28274faa` |
| BLACK Input State Bottom | `73fa3a13a31b68541d7380f707b6634ef4ddb03c1e912e2e6ed07a362a565855` |
| BLACK Input Gate | `08d5695e05bee017aec3791771f43b7b5e0dd9a3196c0541c587f9bced336990` |

```powershell
foreach ($cap in 'inc','jzdec','black_input') {
  node tools/march/probes/probe-march-release-counterplay.js --cases=all "--source=state_caps/${cap}_state_top.txt" --policy=pawns --depth=24 --tail=276
  node tools/march/probes/probe-march-release-counterplay.js --cases=all "--source=misc/${cap}_state_middle.txt" --policy=pawns --depth=100 --tail=220
  node tools/march/probes/probe-march-release-counterplay.js --cases=all "--source=state_caps/${cap}_state_bottom.txt" --policy=pawns --depth=100 --tail=220
}
node tools/march/probes/probe-march-release-counterplay.js --cases=all --source=state_blocks/black_input_gate.txt --policy=pawns --depth=100 --tail=220
```

## Seeded clock and chamber defense

The compact [counterplay results](march-pressure-results.md#pressure-at-the-halt-clock-and-in-its-chamber) give the terminal counts, original actor interiors and clocks. The full JSON files under `audit-results/victory-march/halt-clock/` contain the physical moves for every seed, game prefix, options, runtime fingerprint and individual collector hashes. The campaign used Node v22.14.0 and a frozen four-state collection fingerprint of `84c6607eff7eb14244c17bdd11639d68d0e100faccfe155993b04e929abc89a6`.

```sh
node tools/march/probes/probe-halt-clock-defenses.js --deviation=189 --seed=5005 --seeds=60
node tools/march/probes/probe-halt-clock-defenses.js --deviation=493 --seed=3751 --seeds=60
node tools/march/probes/probe-halt-clock-defenses.js --deviation=189 --seed=1001 --seeds=36 --turns=120 --chamber
node tools/march/probes/probe-halt-clock-defenses.js --deviation=493 --seed=4001 --seeds=36 --turns=120 --chamber
```

| Deviation | Clock-only evidence SHA-256 | Joint clock and chamber evidence SHA-256 |
| --- | --- | --- |
| Ply 189 | `9ed29c45fe1cf6915e966e31b5269143152738de74f50ac4afdc976c644c2d96` | `932b75a1bc8799dbe58b03334628cdc4058b25009b68ee258b1c6d548249f173` |
| Ply 493 | `e1e25ab0e9e49114510c6ba2d7488b848e7704991a71de56848e1fdf82b5224b` | `5d70149c692043ad4236941f9b42b76c051b5678b4d143c676affc604abefd29` |

Each digest is also its JSON filename.

The two supplementary lookahead runs used four-state fingerprint `beab8798f55ecd7aaaabac391b6d29d7b052e6533584f1e3808804eaa7b5433a`. The lower-gate line is `13c26576acefeff784390e7b232d04738e93d5e44a376049111f07f6aafd1b6c` and the cross-gate continuations are `6f9f0fc7863d1a6d10de956f90e8f8535d0c1f15711acf98d2e18be6d260f635` in the same folder.

```sh
node tools/march/probes/probe-halt-clock-defenses.js --deviation=189 --resist=lowerFirst --turns=100
node tools/march/probes/probe-halt-clock-defenses.js --deviation=493 --cross-gates --turns=100
```

## March reviewer clock coverage

The Node v22.14.0 inventory checked 4,324 recorded lines, including the full continuations for all seven capture collections and the 145 optional four-state games. Across 489,242 White decisions after native activation, the largest incoming clock was 81. The 445 lines ending before activation contribute zero eligible turns. No published gallery move required a replacement for the 92-ply target.

| Recorded games | Lines | White march turns | Highest incoming clock |
| --- | ---: | ---: | ---: |
| Stock, raid, gate, four-state, sacrifice, varied, bishop, clock and rook gallery, including the first-deviation and optional records | 866 | 32,110 | 81 |
| Single and chained register captures | 3,353 | 455,861 | 81 |
| Outside activations | 105 | 1,271 | 77 |

The inventory is `audit-results/victory-march/clock92-gallery/e1e8175e8d845090687aaba872553108ea1138108aa04ca7b01df8bb5d6640de.json`. It includes per-collection counts, source digests and a digest covering every retained capture trace. To repeat this read-only scan, copy `229bab3a5d5f5a19efe4f6d53a6e553b9472a74b3cbaccd52e6a866d5050c6d0.mjs.source` from the same directory to `.tmp/clock92-gallery.mjs` and run `node .tmp/clock92-gallery.mjs`.

Running `node tools/march/probes/probe-march-outside-entries.js` with the 92-ply selector physically reproduced all 105 outside activations. The full move and clock archive matched its published SHA-256 `6ceab824ee5a47b1bb54239ba1ed2cda4481e5748001141f00aa9f8125a9ca8b`.

The first-departure worker also physically replayed all 895 release seeds. Every departure matched its published endpoint. The 25,865 plies included 12,485 post-activation White turns, with a highest incoming clock of 83. The per-game trace digests and source hashes are in `40b31ec097f1e791085fa1d52f4c7f7e84479da000633c3a049894a36efe1923.json` in the same directory. To repeat, copy `59a237e2b67482cdf79ee980666c4f056c66a32e648b411e834d5ff51f9ca3e2.mjs.source` to `.tmp/clock92-first-exit.mjs` and run `node .tmp/clock92-first-exit.mjs`.

## Ordinary moves under clock pressure

Run `node tools/march/probes/probe-march-reset-priorities.js` for all six collections. The ordinary reply uses the actual clock, which peaked at 71 in the sample. The independent physical forks use clocks 91, 92, 93, 98 and 99. Each checks the played move, resulting clock, originally unsafe register exposures, fixed restrictions and any immediate Black king capture after a due reply. The one conditional Small JZDEC witness uses its published two-queen starting board. [Per-collection results and bounds](march-pressure-results.md#does-clock-pressure-displace-an-existing-capture-or-pawn-move)

Node v22.14.0 read the six frozen collection sources at probe fingerprint `d28564b003ae2a595dd296aa075edd05ef12902a511802403c3925ee2425d820`. The full index is `audit-results/victory-march/clock-priorities/ae47113c081d78a6f299a4400f536257f1da6e017f7dbe2b2dc7af6fdb568131.json`. Each collection's full JSON is in the same directory under its SHA-256 and contains each source game digest, sampled prefix, actual clock, ordinary proposal and all five physical replies. The earlier `b4a29b96a8fc` run produced the same physical choices in all 3,500 forks. The register recapture role label changed on 19 sampled positions.

To repeat the defender-order check, add `--standing-interceptions` to the command. On Node v22.14.0, fingerprint `8e28d5363884167192705555389d13bf8d6561063770cbe27ba569965d1bbe0f` screened all 700 rows for each surviving register's original capture, including captures before march activation. Its index is `800f1784309417571decdd1dee176c6ba89b7f79df4e5306cac75eb90b0a6cf8.json` in the same directory. All 29 admitted rows retained their ordinary response and all five fork moves. The final defender policy changed the role label on 76 forks.

## Longer conditional release probes

All campaigns used Node v22.14.0. The 102-pocket and WHITE-input exit replays used the 92-ply responder `b9b41b3d9fb8e54279bb9a33eb54bb701ea6e1d93a36c8fb46ef2927468a0f14`. The ordinary transition exit and JZ inventories used `f6ac031016dc141eba8dcc2241ceeabbd68571d1209b8f357afa4384dd1567a3`. Each inventory and its full per-start evidence are stored under `audit-results/victory-march/counterplay/releases/<sha256>.json`. The files contain the original seed, selected and omitted physical candidates, both sides' played moves, clocks, endpoints and search limits. [Results](march-pressure-results.md#sustained-attacks-from-conditional-releases)

```sh
node tools/march/probes/probe-march-release-counterplay.js --cases=pockets --policy=pawns --depth=100 --tail=220
node tools/march/probes/probe-march-release-counterplay.js --cases=all --source=transitions/transition_exit.txt --policy=pawns --depth=100 --tail=220
node tools/march/probes/probe-march-release-counterplay.js --cases=all --source=transitions/transition_exit_with_white_input.txt --policy=pawns --depth=100 --tail=220
node tools/march/probes/probe-march-release-counterplay.js --cases=all --source=state_blocks/jz.txt --policy=capture --depth=32 --tail=220
```

| Release inventory | Full evidence SHA-256 |
| --- | --- |
| One representative from each of the 102 original pockets or uncommitted setups, 92-ply reset target | `72bf7eb1d66993f7afda7e37e6ff0e9ff44d089262f766e8ea6fa551f3c32873` |
| Ordinary transition exit | `28e28461335ab76b5f011bb94311c4af03f41bd0c5e11735119997824543d992` |
| WHITE-input transition exit, 92-ply reset target | `714915a2cfd4ea7a5b07980e36e1ab027c2413bee46e45af870bd879b844d843` |
| All 176 JZ releases, one CLI shard per seed | `7fdf3c13624b128bafc32a29b54a32f48c39983b9c9cde3a2bc63f975f286964` |

The 102-pocket verification is `pockets-92-1cccac77568f0e30c23573468db6afdf9df0c7cb16cdb47a82d1280e8d1c8f23.json`. The previous index `7a775efe32a344b2ae3447b05adadaf83f5c1533d4544f41053a0fab03aed07d` preserves the earlier clock decisions. The exploratory index `71c750b0faba61cbebe3e54bf00c19b29b9ebf8695f59a35b7234cd72ff1ff28` retains the four missing-reply witnesses. Its beginning and ending fingerprints differ because the working tree changed during that run. Subsequent campaigns reassembled the positions on frozen trees.

The JZ index records each `--seed=ID` invocation of the all-cases command, its start and end fingerprint, trace digest and endpoint. Its longest trace is `2bdc468f20f5c35fe613a7d1466cefa6fa4828f4adefd3aa902f56ab088927df`. The previous 176-case run also reached king capture in every game, but its import graph changed during collection. Its inventory is `a40f79ce5d6e5f132186d815eb8677f3726a50c3e015fc2e65d73e37b0933b95`.

Three additional release runs completed on the earlier stable fingerprint `5f643cd23ba5368d3392bd21933c48eb27c7b408808b41832deac4253c7e0cd7`. Six pawn-priority challenges and four waits left all 102 pocket representatives at the continuation bound after 2,040 plies, with a highest clock of 22 (`0fdd5d618ed201305956988c0b417c43fb91cc6ef3ce19d9df4943ec8222b126`). With 90 pawn-priority turns followed by up to 240 waits, all nine JZ pocket or uncommitted representatives reached the king in 3,326 plies, with a highest clock of 75 (`c34c8a785699b83f3dc4acd07521c4ae6fca710c058a9e2c78fe93295c7ca45b`). All 36 ordinary clock releases reached the king with 90 pawn-priority turns followed by up to 200 waits in 4,112 plies, with a highest clock of 31 (`aaaf981cbcabaeb0a2fe5476d9b27892585fc46633988a888996fb2b4609f77f`).

### Eighteen additional release templates

Use the all-cases transition-exit command above with each source below. The probes used ordinary assembled geometry, 100 pawn-priority Black turns and up to 220 physical waits. Across 205 distinct releases, White captured the king in every game, playing 25,808 plies in total. The longest game used 344 plies and the highest quiet clock was 93.

The 18-source index is `9715e876aae1db6fa4aa446cd7551580890c64cda1331c3f941f0d6aec4f4eb6`. It records each source's runtime, original pocket counts, witnesses and previous index. The left WHITE-input entrance and the separate WHITE-input exit above were replayed on Node v22.14.0 at fingerprint `b9b41b3d9fb8e54279bb9a33eb54bb701ea6e1d93a36c8fb46ef2927468a0f14`. The other 17 sources never reached the new target in the retained games. The right WHITE-input entrance uses the repaired lock responder `feeeb142d05320a66c776ba6735aee728704c4da0972574f7eb03c1ee6036d91`. The remaining 16 use `f6ac031016dc141eba8dcc2241ceeabbd68571d1209b8f357afa4384dd1567a3`. The previous index retains the five original lock-recovery witnesses and both earlier entrance inventories.

| Source | King captures | Actual plies | Inventory SHA-256 |
| --- | ---: | ---: | --- |
| `misc/pipe_l_leak.txt` | 4 | 1,330 | `32635e9c75461a0d523bb20908128c7a82fc8d2a29cecf590e120b2664f74e61` |
| `misc/pipe_r_leak.txt` | 4 | 700 | `3ff5161aa141147ccec19a5bb8b803bd09dd9463424f867d8a89afec5bdb5364` |
| `state_blocks/gate_bottom_to_top.txt` | 21 | 5,240 | `8e683b51609124756222cd78b11e8c445e2a9123d9536aa16a2cb6574bd6b015` |
| `transitions/diagonal_merger_l.txt` | 6 | 352 | `56d463cc2de6537f5943f27ec3533968d026a8214244a62ecdda699de27d15e6` |
| `transitions/diagonal_merger_r.txt` | 6 | 984 | `b1b5394d977b76f35c6b7f96f089be1ca14dfe231493b51d8680b5b5acb71479` |
| `transitions/diagonal_turn_l.txt` | 6 | 404 | `bd777fff83c143af0e1807553246921c1daa36bda505c2f1d91973d3ce18e781` |
| `transitions/diagonal_turn_r.txt` | 6 | 408 | `7037fdf58a3d46bf0234bf7b9c2ff5c866f7420349dbca01041dae657a991514` |
| `transitions/fifty_move_rule_gate_start.txt` | 29 | 2,782 | `ed524dd0cc22aae6939622163b16bdc9d0dc560841374e10ab02b6931972a9fc` |
| `transitions/fifty_move_rule_gate.txt` | 36 | 4,112 | `c34039346f7c4ffe0d235e0c25c53b2848ee15096f690294004853381cae0ec1` |
| `transitions/transition_entrance_l_with_white_input.txt` | 18 | 2,162 | `e29b964a9359ba53b11352d13dda399ae842312459935c00a4d79cc0a73c3cef` |
| `transitions/transition_entrance_l.txt` | 6 | 334 | `be77068b7af5154a95545d54775b54467fee60f80d81547bd3ca267057755dae` |
| `transitions/transition_entrance_r_with_white_input.txt` | 18 | 1,908 | `0fdb1d10f2948ce2c09e90e7f938ce197b05a635283c64840fa5f30d931b8f23` |
| `transitions/transition_entrance_r.txt` | 6 | 328 | `f05de77b2763beb4ed05e323ef9d8b4734cf5054ddbdef911a93679ada3ba907` |
| `transitions/transition_exit_l_with_white_input.txt` | 6 | 668 | `40be290c8a2efb733bc64ea4e90f92ef1f014e0a6494afb7b89b33c6ae469ca8` |
| `transitions/transition_exit_l.txt` | 6 | 972 | `9a90b4291e2c7ded5c760c8e69f50c4c3ea0be1e452722334589d24fe5d56d33` |
| `transitions/transition_exit_r_with_white_input.txt` | 15 | 2,058 | `07211c804dcd953d44373313a70153586690e61afefdfe70fff51623f453e0be` |
| `transitions/transition_exit_r.txt` | 6 | 222 | `78c86d4b8ad2601f621a8a32c678ebde4c67ab6f09b0a2ec1d088e851a836a30` |
| `transitions/transition_exit_start_with_white_input.txt` | 6 | 844 | `2d5a8e6f74c2e64d8b9a088eadd3b9b70d9e5f3882b1967d2c1ffbfa37357406` |

## Late register forks

The 48 frozen November 29 late-game register and chamber traces are under
`audit-results/victory-march/register-forks/d1dbd033ec71cd8d2fde837e7cb1ccc71cbbcff1c58aeb4de4a8d060e1339653/`.
The directory name is the physical probe/runtime fingerprint. The trace
inventory `inventory-5a6bb8194a0f79ac7ec447d8c08eada283190093404ce2612087b4a02cf6613d.json`
has the SHA-256 in its filename. It includes individual trace and source
hashes, per-root outcomes and original-pocket counts. The frozen working
copy is in `.tmp/nov29-register-fork-march/node_modules/frozen/`.

After the accompanying construction, playback and responder changes, the
48 complete traces were reproduced at runtime
`31e906c6355d029a19833dd2e81c8ec0d25de20a716a007b5e34701ab8e4b63c`.
Its sibling directory under `audit-results/victory-march/register-forks/`
contains all traces, four timing records and
`comparison-8d0b19d2a1f2274c074c3ec83a194fffacef7e972bf057606e19d7bec5f1dbf2.json`.
The comparison SHA-256 is in the filename. Its inventory pairs each trace
with the first run and records the hashes of the four timing files.

The first physical failure is retained under the same parent directory at
`3e728900ceb7dea7313268498112b63c8b5ffff0193f4b8c937036f909b688bb/nice-5-roof-131-chamber-94884eafcc32792611c1cefb29d4f9bd54547dc8e0b70ebc4eff51ed252b6306.json`.
Run `node tools/march/probes/probe-march-recovery.js side-wall-rank-recapture`
for the corrected from-start response, or
`node tools/march/probes/probe-march-register-forks.js` for the full campaign.
[Bounds and outcomes](march-counterplay.md#register-forks-and-chamber-defenses)

## Enforce size limits

The agent preparing a commit checks the working tree, stages the intended
files, and checks their staged sizes. Run the staged check again before pushing.

```powershell
npm run check:size:worktree
npm run check:size
```

`check:size` reads the actual staged blobs and the size policy from the index.
A smaller working copy cannot conceal a large staged file. Audit/log files are
limited to **3 MiB each and 6 MiB combined**, including unchanged tracked
files. Other new blobs are limited to **5 MiB**. An essential-data exception
requires an explicit path, size and rationale in
`tools/repository-size-policy.json`; bulk audit output cannot receive one.

If an unpublished commit contains oversized results, amend it before pushing.
A later deletion leaves its large blobs reachable in Git history. Inspect
`origin/main..HEAD` before a push. Do not increase limits, discard essential
policies or rewrite existing upstream history to evade this rule.

## Register lookahead and branching campaign

The eight continuation shards for the 112 six-turn branches are in `audit-results/victory-march/register-extended-tails/`. The index SHA-256 is `d3b5741e8bb07adcbbbf8df1ca50f6a58727f930f235d1093cee95e2aea7c25d`. It pairs each original trace with its extension hashes and records matched prefixes and additional plies. Use the branching command with the final table's bounds. For identical shards append `--first-offset=N --first-count=C`, using (N,C) = (0,3), (3,2) for `black-pipe-side`, (0,2), (2,2), (4,2) for Collatz and (0,3), (3,3), (6,3) for the clocked four-state game. [Full branch outcomes](march-counterplay.md#comparison-of-black-replies)

The post-repair comparison retained 35 traces in `audit-results/victory-march/register-lookahead-final/` with index SHA-256 `28b315748a8aee0c718523293e7702fc1b76282e1a2e40d0ef3714c7b53e68de`. Each row identifies its trace, runtime, ply count, outcome and comparison with the first run. The source snapshot is `.tmp/march-release-1129-f6ac031016dc/`.

The BLACK-input release-16 handoff also has a full trace in `audit-results/victory-march/counterplay/releases/293393a53c0e8526c46944193b5d416d85b523e56d686699af4b1bbfda9250b7.json` with SHA-256 matching the filename. Run `node tools/march/probes/probe-march-release-counterplay.js --seed=41:release-16:before-capture:first-non-state-queen-move --policy=pawns --depth=100 --tail=220`. The inventory hash is `9634bed2d9bc3694cb5c93c6aa2a7f97950cee4c8826c165b5cc20cd019e9857`. [Receiving-wall outcome](march-counterplay.md#a-replacement-on-the-receiving-wall)

The November 29 campaign retained its 35 complete traces and index in ignored `audit-results/victory-march/register-lookahead-campaign/`. The index SHA-256 is `e98788e57da64b281b4c958d3d9c0156fbaeae016dfdfec966a7da08bdd60366`. Each trace is named with its SHA-256, seed, bounds and runtime are recorded inside, and the index includes per-root and per-pocket inventories. The frozen source tree is in `.tmp/march-register-lookahead-20261129/node_modules/frozen/`. The two probes write new traces under `audit-results/victory-march/register-lookahead/` and `audit-results/victory-march/counterplay/`, respectively. [Bounds, outcomes and reproduction commands](march-counterplay.md#black-chooses-after-previewing-whites-reply)

## White-deviation physical replies

The ten-preset probe used Node 22.14.0. Its three result shards and the runnable input files are in `audit-results/white-deviations/2026-11-29/physical-replies/`. SHA-256 of `index.json` is `0debda9399bd15f3affa464d84b80f2a290c9e8af099bb9de87cc6fb47631f2e`. The 535-file `runtime-files.json` has SHA-256 `5ff72dd2fcd3e152b2f57cf269285b52ff888bfa7792b73d643cc3b0bafdd869`. Each line contains the White departures, actual Black moves, captured material and decision reasons. The replay checked the whole position before each Black decision, physically played that move, undid it and repeated it. All three frozen output files matched the worktree replay byte for byte. [Per-machine bounds and counts](white-deviations.md#physical-checks-across-the-ten-presets)

Replaying all 80 games after the input and perimeter-escort repairs again reproduced
the three shard hashes. The 535-file worktree inventory has SHA-256
`f229acd617590b949a5ba7a024bffb925af93334b2f890162d87a6ba848d78c0`.
The file `recheck-db0dbf9c385d86a434a545e939994450f72fbf9bd7c28470726338b18b0d87d1.json`
in the same archive records the changed sources and the 160 verified replies.

From the archive's `runtime/` directory, run these three commands to reproduce the shards in its `.tmp/` directory.

```powershell
node .tmp/nov29-black-response-probes.mjs small-inc small-dec small-white-io small-black-io
node .tmp/nov29-black-response-probes.mjs four-state-machine four-state-machine-fifty collatz collatz-false
node .tmp/nov29-black-response-probes.mjs universal game-simulator
```

## Mixed deviations and rewinds on the ten presets

The November 29 run used Node 22.14.0 on Windows. Every preset supplied
four main-line prefixes of 65, 112, 157 and 194 legal plies. Black departed
first at the odd lengths and White at the even lengths. Each preset produced
44 retained physical plies after the prefixes and 20 further physical
responder departures that were undone. The prescribed move and reason
matched on all 200 rewinds. All 40 lines completed five response cycles,
with zero unsupported replies or unavailable waits.

Replaying all ten result files after optimizing Black's register-pawn and
bishop checks reproduced the frozen files byte for byte, including each
move, capture, reason and responder departure.

| Preset | WHITE counts confirmed | BLACK inputs played | Reserved offsets rejected and retried |
| --- | ---: | ---: | ---: |
| Collatz False | 4 | 0 | 0 |
| Collatz True | 0 | 4 | 1 |
| Four-state with clock | 0 | 2 | 0 |
| Four-state without clock | 1 | 3 | 0 |
| Halting Game Simulator | 4 | 0 | 0 |
| Small BLACK I/O | 0 | 6 | 1 |
| Small JZDEC | 0 | 0 | 0 |
| Small INC | 0 | 0 | 0 |
| Small WHITE I/O | 4 | 0 | 0 |
| Universal | 0 | 0 | 0 |
| Total | 13 | 15 | 2 |

In Small BLACK I/O after 65 plies, Black moved a register queen from
`(-476,-1269)` to `(-476,-1274)`. White's queen on `(8,-401)` had a
programmed pawn capture on `(5,-404)`. Moving it only to `(7,-402)`
put both players into manual play. Undo restored the capture. In Small
WHITE I/O after 112 plies, White moved its queen from `(136,40)` to
`(136,34)`. Moving a register queen instead of the prescribed Black
bishop from `(23,70)` to `(22,69)` also entered manual play. The subsequent
cycles alternated prescribed dummy moves and further departures by the
first deviator. These five-cycle replays check adherence and physical
responses up to the stated horizon.

The full traces, runner and source tree are in
`audit-results/white-deviations/2026-11-29/branch-rewinds/`. The SHA-256
of `index.json` is `7278f9ae3d7ca4616b39c53534ac78431c290f331347045d97fc2b7d8d4c9636`.
It records the source commit and SHA-256 for each runtime override and
preset result. Run the following commands from the archive's `runtime/`
directory.

```powershell
node .tmp/deviation-branch-rewinds.mjs small-inc small-dec small-black-io small-white-io four-state-machine
node .tmp/deviation-branch-rewinds.mjs four-state-machine-fifty game-simulator collatz-false collatz universal
```

## Browser timings for the first programmed replies

The main-viewer benchmark used Node 22.14.0 and Chrome 158.0.8127.88 on
Windows with the final Pages build served locally under a repository
subpath. It played 18 first physical replies across Small INC, Four-state
and the Halting Game Simulator. Six more fresh profiles repeated the
largest machine after the other validation jobs finished. Black closed
the original bishop lock on the opening state-queen departure. White
continued the appropriate local pawn release after the first register
departure. The server measured completed response bodies across the page
and its workers. Warm recalculations reused the same board.
[Per-machine results, bounds and timing definitions](lazy-generation.md#first-programmed-replies-after-a-deviation)

Two controlled comparisons used the same Game Simulator position. In the
first, 24 alternating pairs compared the old and optimized Black calculations
after warming the responders. In the second, three pairs built fresh defense
indexes and selected the same move with the synchronous and cooperative
paths. The ordered-rule comparison with the previous implementation checked
59,735 rules in ten presets, including 32,335 for the Game Simulator and
25,202 for Universal. The index records the remaining preset counts.

The full results, previous Black responder, runnable browser probe and
frozen build are in ignored
`audit-results/viewer/first-replies-2026-11-29/cooperative-final/`.
The SHA-256 of `index.json` is
`4e315c90c4338f4fffb53be893ff360676d055f58bbf902e271fb195e3cfd280`.
The index identifies the runtime manifest and all four result files by
SHA-256. Run these from the archive's `runtime/` directory. Each sample
uses its own temporary browser profile.

```powershell
node .tmp/viewer-first-reply-bench.mjs --label=opening
node .tmp/viewer-first-reply-bench.mjs --label=quiet game-simulator:B game-simulator:W
node .tmp/viewer-first-reply-bench.mjs --paired --label=paired game-simulator:B
node .tmp/viewer-first-reply-bench.mjs --cooperative --label=sliced game-simulator:B
```

## Direct defenses against the march

The [direct-defense report](march-final-defenses.md) gives the two reproduction
commands and per-game results. Each writes the complete candidate lists and
physical continuations under `audit-results/victory-march/final-defenses/<runtime>/`.
The frozen runtime for the reported results is
`a4b9423864f49081c6886b3cc147d66b0f5148ff37156527fa6e617a991ad3a9`.
Its source and game inputs are preserved at
`.tmp/final-defense-runtimes/node_modules/<runtime>/`.

| Local evidence in the runtime's results directory | SHA-256 |
| --- | --- |
| `index.json`, 109 roots near the ending | `f3d77788045d082bdcc48c1f01191c4b5adc441acdb8ab3538b9892d8dc07635` |
| `index-activation.json`, 16 activation or midpoint roots | `5fd0a364969ecc5f7a52df2cdbcd34cfbbbd82151b39c75d13398b8e361bdbb0` |
| `comparison.json`, both runs of all 125 roots | `bc71038eff3254d9c475aaca6c0d01fe7225a81289686a9c9c1cdabc2b837bb5` |

The independent reruns matched every candidate list, physical reply, clock and
ending. The 109-root and 16-root runs took 193 and 326 seconds respectively,
each using four Node 22.14.0 processes on Windows x64 (Intel Core i7-1370P).
Full traces are named with their game ID, root ply and SHA-256.


## Victory march clock denial

Run the clock-denial probe from the repository root. With no game argument it plays all ten starting games or conditional releases. The shorter command reconstructs the two high-clock conditional releases from the shipped seeds and the live responder.

```sh
node tools/march/probes/probe-march-clock-denial.js
node tools/march/probes/probe-march-clock-denial.js release-entrance release-exit
node --test test/march/clock/victory-march-clock-denial.js test/march/safety/victory-march-safety.js
```

Full candidates, moves, clocks and outcomes are stored under `audit-results/victory-march/clock-denial/<runtime>/`. Per-game filenames include the starting ply, profile and SHA-256 of the trace. Each trace records every White turn starting at or above the 92-halfmove threshold, its actual move and the resulting clock. Timing files also record the Node version, platform, processor and elapsed time for each continuation.

The campaign with king and register priority at the 92-halfmove threshold used Node v22.14.0 on Windows x64 with an Intel Core i7-1370P. The retained source snapshot is in `.tmp/clock-denial-frozen/node_modules/fb7b3450f4a2575135f841014663c346518466374783ac61839f6d11f88e12b3/`. Each probe checks the physical responder and probe source fingerprint on startup and completion.

The inventory of 66 verified trace hashes is `campaign-4f20a11e6268a797ca38ca4819ab0dee7297905173bcb5d5793619579b422ad9.json` in the matching runtime directory. The ten offline cases took 545.94 seconds elapsed with four processes. The exit blockade from ply 228 provokes a reserve push at ply 232 and ends in a physical king capture after 198 plies. Its trace SHA-256 is `ca9328ec96a3ef959e5374309d509f23e5286968185add8527d3b8a4af347107`. The kingless crossing reserve profile from ply 85 reaches its lock pawn after 136 plies under `a1aa31339fd77a6503595a7e41d9aaf011307b3db70feb8c93cc90dd950c6296`.

The earlier 92-halfmove inventory under runtime `705064895f0f5f9ef2efaacd1c7aa3f8246a9009ff9cb0ef051eeef2e866d54c` has SHA-256 `8d88d643f4fb35fa74ab5063a2589a04b593c545ebdb95a0720697044b0a3ae0`. The intermediate register-priority run under `50ec1675dd35f2e8f0c553b574b3fad5946c1497bb0b0711c145e59e7dee1bcf` has inventory `bed878262c1446c2062c4f06376f42e1716dec4db1817c6c1e0bf70e6f4db46b`. All three runs returned the same physical moves and clocks across 66 reports.

The superseded 96-halfmove campaign remains in its original runtime directory `ccad2050b4bef3f44dd2471bc058e02492be748446a28dbd5491361f7513b143`, with inventory SHA-256 `3b70aa6756891d05ceba8f383b59f1ce425f2ee989c6d748645d7b6b6cadb93d`.

The pre-fix WHITE-input exit witnesses remain in the runtime directory `6cfcbafe78e52b343d571cd4ccb55543f28a8e3bb59ab34449ca41730e274e00`. The blockade from ply 222 has SHA-256 `d8e5f98f905ca644961c326690f7031613202950cef115d58d0f9d9607da89a0`. The blockade from ply 232 has SHA-256 `3eb245ecac5e5deee22d3fbaf25e21235bdc35d5cf92d231f8c9ffd4887a17e2`. Both traces stop at 99 quiet halfmoves before White can play the missed reserve push. [Results and search bounds](march-counterplay.md#attacks-on-the-clock-pawn)

## All second replies at the clock fork

Run `node tools/march/probes/probe-march-clock-forks.js --all-seconds` to reconstruct all eight roots from the shipped files. Append positional game names to select a subset. The flag plays every second candidate, checks immediate Black king captures on all resulting nonterminal boards, then selects third challenges and follows them for up to 220 further Black waits. [Search bounds, counts and examples](march-counterplay.md#all-second-replies-at-the-clock-fork)

The eight content-addressed traces are in `audit-results/victory-march/clock-second-replies/38affec1a46d0f287ae3bd005434829e25cc73921f37abf6d39fb9f8faa4091a/`. Its index has SHA-256 `c8180d1542f186ce7f4789de9f739e4c159979119cacd36077998a4145734d84` and records the input hashes. The four Node v22.14.0 processes ran on Windows x64 in 585.615 seconds under concurrent test load. The frozen source is in `.tmp/clock-forks-frozen/node_modules/<runtime>/`. The blocked-exit trace has SHA-256 `c496fcecbae67cf362b57574bc94716e8b85b775beca7070d8d09ce1718e7c20` and the reported four-state trace has SHA-256 `6ba36c8665fb659695b52c4c45bc756fc3e034d373278c0eabec826faa3c948c`.

The first repeat with physical waits directly after the second move is under `635fc02513924bcd8276f3cb6ff161260965828b8e6e2519f3cc582c51375301`, with index SHA-256 `0860efb6180488284d4fc26df2bbc73e4658689ce1325ec0607ef6cd9b933f75`. The earlier clock-fork index below retains the original 50 second selections.

After the input-response, activation and march-route repairs, a second complete run took 445.899 seconds on the same machine. Its frozen runtime is `158b73d25c473865be5a476edd52031226c009d8ff493ab8e8a2be4fd6e1b3c0` and its index SHA-256 is `e7dd78a07838289ded87055869d1d53d40b2ec3fa6aca1877fca909ce089f8f2`. All eight records matched the preceding three-turn run in every field except the runtime identifier, including every second and third candidate, every physical reply, every clock observation and all continuation endpoints.

The BLACK-input upper-wall correction was replayed on frozen runtime `f02b57ddce1740437c070c4ac194df2e3c7f296534b54bd44100fccbf60c30e0` in 502.388 seconds. Its index SHA-256 is `0e6beb0248629f59af7c5e6d72935a766fd539963e6da92b15fba9b21b935808`. All 4,221 second moves and replies, the first responses, all due-clock observations, all third-move inventories, outcomes and line lengths matched. Eight later WHITE-input exit tails used the newly available opposite diagonal. On those branches White passed through the existing vacancy on `(335,72)` and left the opposite roof pawn on `(339,72)`. The other 31 tails matched in full.

The later replacement-escort correction applies when queens depart through the upper face of a left or right wall-hole component. A geometry check on Node v22.14.0, Windows x64, inspected all 1,542 setup plies for the eight clock roots and 23,178 plies across their 4,897 saved branch histories, including repeated prefixes. It also inspected 31,133 plies across all 102 BLACK-input conditional histories and 1,212 plies across the four complete input-opening 89 histories below, including setup. Every board contained wall-hole components. Across both orientations there were zero White rook departures from a wall-hole upper opening and zero White queen crossings of one. All 66 recorded upper-face queen departures belonged to other components. The checker, both pressure prefixes rebuilt on the frozen runtime above, and the report are in `audit-results/victory-march/wall-hole-clock-ownership/`. The report `clock-conditional-wall-hole-identity.json` has SHA-256 `3ff88af480b951c6e52b880e178e7a72b7c0e982180a54de4f01604ee50e8e48`. Copy the directory's files into `.tmp/` and run `node .tmp/check-clock-wall-hole-identity.mjs`.

An independent pre-march BLACK-input control tried all 109 physical prompt candidates on each layout. After the opening it preferred a capture of the state queen, then a capture of the last White mover, then a physical wait. On each layout the 16-Black-turn limit yielded 106 physical wall-queen activations and three valid input selections in 1,021 plies. Both runs ended within 20 plies and included two Black recaptures of the last White pawn. The clocked trace is `audit-results/black-input-capture-last/88e2cc1a41605df7613f744e7c07142f11f9a98397c06503d18d6bd3db3f776d.json` and the unclocked trace is `b79f66964b5ce30fa47654682d4240bbca53458b16c23bd39b8449146aa3bd3e.json` in the same directory. From `audit-results/black-input-capture-last/runtime/node_modules/b40c7c2eab5af2260d3952997fd33870a6ad4f07916c6b24dc7be865280989dc/` run `node .tmp/input-capture-last.mjs clock 16` and `node .tmp/input-capture-last.mjs bare 16`. The runner SHA-256 is `cc2b677e8493574d6c503b01e30ebd62e8d99cf815efbae3112612b306f09f35`. The campaign index SHA-256 is `d10dfda52a0a8c004c1d9a8d0a98dbc3899f65de92c1e394a298d7ba05ddff4d` and covers all 95 frozen files and both reports. The runs used Node v22.14.0 on Windows x64.

## BLACK-input roof after a register sacrifice

On the BLACK-to-HALT machine, opening 89 moves R1 from X to local `(35,71)`. The full-game bound was 240 Black turns from the input prompt. Four runs played both the clocked and bare layouts. After the mandatory White pawn capture, Black either attacked the tracked state queen when possible and otherwise waited, or first used the original pawn on `(34,72)` to recapture the White guardian. The initial vacancy and all subsequent activations retained their original ownership and 40-move budget.

| Black's second turn | Without clock | With clock | First upper departure after activation |
| --- | ---: | ---: | ---: |
| Ordinary state-queen attack or wait | 242 plies to king capture | 318 plies to king capture | 4 White moves |
| Immediate pawn recapture | 222 plies to king capture | 298 plies to king capture | 3 White moves |

All four games peaked at 67 quiet halfmoves. The ordinary full-game records are under `audit-results/black-input-prompt/`, with SHA-256 `592f7ea3669e593aec5e6588f9b231af16cbe17a133e3b5b12b1724b272d0575` (bare) and `0d0b05f7a7167f1452e878193071ec600bffccc45d2fa1015205bb182c2f87d3` (clocked). Run `node tools/diagnostics/probe-black-input-replies.js bare 240 89 1 --finish` or substitute `clock`. The original seven-ply failure is retained under SHA-256 `249be3903dd346b0fdb2023f627495396be8d029e13ca72bf29e811b2e69656f`.

The same correction passed all 102 conditional BLACK-input release games under `node tools/march/probes/probe-march-release-counterplay.js --cases=all --source=state_blocks/black_input_gate.txt --policy=capture --depth=8 --tail=292`. One attacking move was selected per turn. All ended in White king capture within 252–360 plies. Black and White each played 14,981 plies. The seven original interiors, in order, contributed 17, 18, 10, 6, 10, 6 and 7 games. The other 28 began before the state queen's first capture. The source fingerprint is `ceeaf784229182d9775b731d66254786e1ce5e6ed68036f0baca1c466f5d079f`. The full inventory SHA-256 in `audit-results/victory-march/counterplay/releases/` is `a038cfb48d3c6e245e3a1adfe6ac4162479c8cfbdd2b368c1b57f07d220f6505`.

The independent pawn recaptures are in `audit-results/black-input-roof-final/`, SHA-256 `0632808c3f21e0c50402028f0cdabeaac2f19347c145ee9a3541f5868a4de902` (bare) and `2dff2ebc019cd28714ffbe0517e66d779720ef0da0cd4df7c7a631d9361d0a07` (clocked). From `runtime/node_modules/ae1683e2b9f26ee36defa0687cce842da72f44be53fdaa9e5eff058211a1d870/` within that directory, run `node .tmp/input-roof-recapture.js bare 240 89 1 --finish` or substitute `clock`. The 95-file source and trace index has SHA-256 `50bdd681acb84bae68c6107030fbe64d86ee21f4de52a9788681d85b6a7b1d6a` and records Node v22.14.0 on Windows x64. [March policy](victory-march.md#recorded-games)

## Counterplay on the clock reset turn

Run the first command for all eight clock-fork roots, or select games with positional arguments. These tests reconstruct their starting boards from shipped material. The four clock-conditioned roots carry a `conditioned` tag in their traces. The four physical deadline roots record every preparation move. [Per-board and per-pocket results](march-counterplay.md#counterplay-on-the-turn-a-reset-comes-due)

```sh
node tools/march/probes/probe-march-clock-forks.js
node tools/march/probes/probe-march-clock-forks.js release-entrance release-exit
node tools/march/probes/probe-march-clock-forks.js reported-four-state-clock clock-gate two-halts-right kingless-crossing
```

The eight full records are in `audit-results/victory-march/clock-forks/e9d2d1f1036a53fae11a9761deca58a10b563aef62fc322cad2d22e167ddac6e/`. Their index has SHA-256 `9ed94a40d51548678a79849de0841b0cbf7e563d423ad209237c202486f7ce17`. It includes the input files and hashes and each report's content-addressed filename. The blocked exit trace has SHA-256 `4aa6da44132a77e745fc42cc3a33cf67ffbf780132d7547429949e9802edf4c6`. The reported four-state trace has SHA-256 `528b3b2f7254683755e8624c3be5ab672176dd99c530c07a1c8feafa409ef900`. Four Node v22.14.0 processes on Windows x64 ran the offline checks in 793.00 seconds under concurrent test load. Frozen source and data are in `.tmp/clock-forks-frozen/node_modules/<runtime>/`.

The preceding full run under `b6451ffc501acc977335574ac333dcafc086b2c665a17621de2b0b473daf8301` has index SHA-256 `dcb84eab300d66aeddfa98fc351f96b1992109a8fe936b279278b33c15d596c4`. All eight candidate lists, observations, move traces and endpoints matched. The final defender-order adjustment was checked separately on every due decision in the eight fork roots and the 66 clock-denial lines. All 532 fork observations (501 distinct) and 12 denial observations repeated the original physical moves. None had a pending traveller interception. The verification source is `.tmp/replay-due-clock.mjs` within the final frozen runtime `601facbf17fb6cd203cadeafd2090368831e7fc6cbf05796561e082399e94ffb`. From there run `node .tmp/replay-due-clock.mjs <absolute trace directory>` against either full set. The five comparison reports, per-pocket inventory, verifier hash and counts are in the eight-root result directory under `defender-order-replay/`. Its `index.json` has SHA-256 `57a0301fc52168f8087c48349122f45f86904282f9b2720a4024736a5d84b28a`.

## Coordinated register attacks after march activation

Run the following from the repository root to replay every supported preparation. The 189 physical lines and the empty inventory on the ninth board use the shipped seeds. Every report includes the original capture and staging possibilities, the later direct captures, the programmed moves and both runtime fingerprints. [Per-board and per-pocket results](march-opening-relays.md#coordinated-register-attacks-after-march-activation)

```sh
node tools/march/probes/probe-march-register-batteries.js --all
node tools/march/probes/probe-march-register-batteries.js --plan=6 nice-5-logic
```

The complete reports are in `audit-results/victory-march/register-batteries/<runtime>/`. The original failing responder has runtime `303eef03904a55cc50d001542660181bd98defeba3164cf1bc9d7eee2bfcfda5` and index SHA-256 `ae371ffee87e99b431c3f060ec5bfd2044ee49d262b4fe7ac884563c795057b6`. The index lists all 37 missing replies and their zero-based preparation numbers.

The final runtime, including the surviving traveller's perimeter exit, is `6d8c7c27d51f7bf34b3655d14c21c46afb02f53e730341319c0fab1d3c93e61b`. Its index has SHA-256 `95cdbe2b36481d15d3a6cb61f120673392b19730ed01a54dbbf11b0060ddb883`. All nine seeds, settings, preparation inventories, subsequent candidates, physical moves, clocks and outcomes matched the preceding BLACK-input upper-wall runtime `550e510dc347fa99a5e043e2882c74661862553df6f74e431094198824017140`. The comparison has SHA-256 `50c85c9f42908cdaf9caf37b4fcf50c66d01d1f746347dae2590fd29b2f9fece`. The preceding index has SHA-256 `25e9133596586e35b39d55ced09f4af16bbef03d092d9146c9c06a9c71a7d3fd`, including all 27 BLACK-input games in report `ef01d98008d227ead20ccf96d7a912d87c8bdc963710c82088906a7fc0100f5a`. Its comparison with runtime `d79bf6b63187db6c4e3ea03704ced2b6a57cdc10b938b17e8e86a9e823843aa2` has SHA-256 `0ff822356373a75761de52ef824a2d234beabf150423a80898238ded2741659b`, with index `098af6da2e81bcb8b31e7ffab74f1f8e31f78d11bcd0709416a09ae04d36eb31`. The first repaired run under `b9e4e6e7a80436ad5eed3ae5d4c182ab27c9ac9f2ae3232c9c246fe50c147366` also matched, with index `fe3b2831e91e47e2e62d672863f63a75cd4767e1ae1ca943bbf82da4c9795b6d`. The source snapshots are in `.tmp/register-batteries-frozen/node_modules/<runtime>/`. The runs used three Node v22.14.0 processes on Windows x64 with V8 12.4.254.21-node.22 and an Intel Core i7-1370P.

The opposite-roof regression starts at ply 147 of reported JZDEC. To repeat the programmed continuation, run `node --test --test-name-pattern "replacement queens follow" test/march/routes/victory-march-perimeter-diagonal.js`. The physical histories, clocks and programmed decisions are in the `surviving-upper-roof/` subdirectory of each runtime, named by SHA-256. The preceding trace is `ba757dd3b356bc879984371316e4856555947c63a02135c2e305e75cb575c9ca` and the final trace is `55ff24324313e6b702b74a9c34d0bd884b5f371d52a328f6d97de30f56c14de2`. They diverge on ply 177 and reach the same lock pawn on plies 249 and 223, respectively.

## Repeated local actor probes

The 88 local pursuit traces are in ignored `audit-results/victory-march/local-pursuit/078e582a2e3d914314018be3b3d90b61684d7d01935db810b82bc8762cbf041c/`. Each filename is the SHA-256 of its JSON bytes. The SHA-256 of the verified inventory is `0c22f9ddb338b38bed99f40de167fda73c24c5e3b54df57080ef70cb403e034e` (filename prefix `index-`). The collection used Node v22.14.0 on Windows x64 and gallery SHA-256 `b94e3cbdfdb56d97977ba114075aba8d94589fc2fa300acd55a4b79a80d6c1a8`. The 99-file source and input snapshot is in `.tmp/local-pursuit-frozen/node_modules/<runtime>/`. The index records each source board, starting ply, seed, outcome, trace hash and length. Each trace includes its originating game fingerprint, every candidate list, both sides' physical choices and halfmove clocks. [Per-game and per-pocket outcomes](march-pressure-results.md#repeated-moves-by-one-local-black-actor)

Run from the repository root or the frozen snapshot. The arguments are the gallery ID, completed starting plies, maximum challenging turns, maximum subsequent physical waits and seeds.

After the perimeter upper-exit identity correction, the ownership scan of all 88 full physical histories was archived in the same directory as `perimeter-identity-scan-2e25a8aecef93d5cd995cc9e75c06193af7679d51349994032ad949866c7ee87.json`. The scan records all 552 original band activations, including those in gallery prefixes. None belonged to either perimeter wall-hole template. The Collatz 20 command below selects all 12 histories with a recorded upper-wall departure. On runtime `b7d67bc8817ed7adc13299124f6d7c6da97bb251e5028c55e033936e0366643a` these 12 replays matched every candidate, move, clock and outcome over 1,962 plies. Their paired trace hashes are in that runtime's directory under `upper-exit-replay-d7216e19e19de2bb1fadfba3131703d6ad6e58ec729deeac058f63f2a5342e1a.json`. The local scan and comparison can be repeated with `node .tmp/local-pursuit-scan-upper-identity.mjs` and `node .tmp/local-pursuit-verify-upper-identity.mjs` in the working checkout.

```powershell
node tools/march/probes/probe-march-local-pursuit.js black-input-bypass 111,255 48 190 20,21,22,23
node tools/march/probes/probe-march-local-pursuit.js collatz-20-jz-entry 161,365,405 48 215 20,21,22,23
node tools/march/probes/probe-march-local-pursuit.js jzdec-bottom 119,173 48 140 20,21,22,23
node tools/march/probes/probe-march-local-pursuit.js kingless-crossing 155,175,181 40 130 20,21,22,23,24,25,26,27
node tools/march/probes/probe-march-local-pursuit.js nice-5-roof 163,239 48 170 20,21,22,23
node tools/march/probes/probe-march-local-pursuit.js number-9-register 151,221,299 48 175 20,21,22,23
node tools/march/probes/probe-march-local-pursuit.js two-halts-right 149,177 48 140 20,21,22,23
node tools/march/probes/probe-march-local-pursuit.js unclocked-exit 91,99 48 130 20,21,22,23
```

The original failure was preserved in the same parent directory under runtime `390cc97029ce49c1965e3a25e4bc2742974523de88005d210c0deee8b26c8a29`, trace `4bc7d0958770cb13f40fdb3c3e3aacf7bff6cf2e92a454072b68e15933e036b9`. The repaired kingless trace is `c29031cb4cbdb909fb0e921d1bbee311ead23fb1838f19377d32aa7c21d569af`. The two INC-pocket queen captures in Number are in `a0da3567c91b77e482c8495c1c74454cd585dc1e791beef584594162d1df6813` and the 438-ply Collatz continuation is `d2fd0500752a1153b1bd3c69a0db5308d54ffdcf3b33535e99be47ca9ade3a59`. After the BLACK-input upper-wall fix, all 88 candidate inventories, physical traces, clocks and endpoints matched the preceding runtime `5600634895c1655c509838dafbce67fa99bd4050dda317c3ce5ac9802eee4840`, inventory SHA-256 `9430197693547cd2f1d4860121674f5cc82d4e604721035df27eb700be51ddaa`.
