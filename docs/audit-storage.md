# Audit storage and reproduction

The repository contains compact review publications. Complete audit output,
search queues, checkpoints, runtime snapshots and verbose logs belong in
ignored `audit-results/` or `.tmp/`, never in a commit. This policy applies to
Git history as well as the working tree.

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

The separate Small JZDEC gate replay starts from a conditional arrival of two existing middle-wall queens. Reproduce it with `node tools/march/probes/probe-march-gate-witness.js --publish`. On ply 96, the gate pawn captures the White queen at `(51,-1356)`. Her escort recaptures, and White takes the first transition lock pawn on ply 173. The collector checks original actor confinement after every physical ply. Its 32,434-byte served record has SHA-256 `4bfe6831aa1f45bf938b71904e124584d7eb0c055b0b2c64819fc37b80dfb6b1`.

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
