# Audit storage and reproduction

## December 30 large machines

[March results](victory-march.md#december-30-counterplay) and
[browser timings](simulator-response-time.md#late-game-checks) used
Node 22.14.0 on Windows. The local root is `.tmp/dec29/`. Each run log
lists the game hashes in the snapshot's
`audit-results/victory-march/large-games/` directory. The second batch
ended early. Its logs include the last unfinished game. Only completed
lines enter the totals.

| File under the local root | Snapshot | SHA-256 |
| --- | --- | --- |
| heavy101U-game.log | s101 | `dacf34bad126717f03485ec224b1d4661c05f33cec499cdbd5504cfd0cf626f2` |
| heavy101S-game.log | s101 | `024e22734ee93d855160025f2020daa1883e1c7f624c8acb3d181de4d68322f9` |
| endure140U-game.log | s140 | `5b65eb6414a0d18ecdd3979f5fd3928cbe40338ebaf9456fc184dcf8194646ad` |
| endure140S-game.log | s144 | `2d8517a6d07b31f6a582c3bf92d935c10be2d471d8319134144b22054b3a8733` |
| chrome153-994159.json | s151 | `a292fe1207f547f0a6f60de89eed585adb07f07668e210b10336e18c125c9f4f` |
| chrome153-918457.json | s151 | `380a217dff311ab47e8befb43338425302598f1dd4ef752ea8ffd24bf060f022` |
| transfer168.log | s168 | `ed4a327f640dacbdbe497cc5f39940b5724347d9fde115105ccaf849db8b6e19` |

For the first batch, run the following local probe in `s101`. For the
second, use `s140` for Universal and `s144` for the Simulator. The two
limits after the sample select attacks and additional plies. The final
arguments set WHITE, BLACK, the input offset and the recorded extension setting.
The full second-batch commands include the games outside the results.

```sh
node tools/march/probes/probe-stress.js universal sample/32/71521751/1070000/825000/new 128 26500 3 38201927177321 5 1
node tools/march/probes/probe-stress.js game-simulator sample/32/71521752/1070000/825000/new 128 26500 3 38201927177321 5 1
node tools/march/probes/probe-stress.js universal sample/32/39575198/1495000/1100000/endurance 164 30400 4 125679135679333 7 1
node tools/march/probes/probe-stress.js game-simulator sample/32/39575199/1495000/1100000/endurance 164 30400 4 125679135679333 7 1
```

The current regression suite and download check work without the local
snapshots. Run these commands from the repository root.

```sh
node --test test/strategy/black/lock-selection.js test/playback/white-deviator-route.js test/playback/deviator-wait.js test/march/routes/large-preset-march.js
npm run build:pages
node tools/web/measure-viewer.js --built --all-presets --exposures
```

## December 21 large machines

See the [campaign handoff](large-machine-handoff.md) for reproduction,
limits, pending runs and follow-up. Local evidence lives in ignored
`.tmp/dec21/`. Check `inputs32.json` and `return52.json` for opening
lists and notes. Snapshot directories contain individual hashed games
under `audit-results/victory-march/large-games/`. Browser samples use
`real50-*.json`, with separate CPU profiles under `prof50-*`.
The latest campaign inventory is incomplete. Selected SHA-256 digests
follow.

| Local file | SHA-256 |
| --- | --- |
| return52.json | bc8b6fb5185d2e347c2b3f42977cc6ed42fc6b9c078cc2275af8a515b497d08f |
| deep50.json | 7ad525ea30a3edd69c64deb6c3975eb92108634d69b1316a7e4e8af4358262a9 |
| clock46first.jsonl | f46728b73ca83011adea9999045ed46e95900d087e5717173b5bfd5aa26aa6a6 |
| clock46both.jsonl | 37849fc2c386ec251e04385095febc95df3cdfedccd66dbb383040eaad994d08 |

## December 20 large machines

The [campaign handoff](large-machine-handoff.md) records commands, limits,
snapshot names and unfinished checks. The ignored `.tmp/dec20/` directory holds
the input lists in `handoff-parameters.json`, logs and numbered source snapshots.
Each snapshot's `audit-results/victory-march/large-games/` stores games under
the runtime fingerprint with the content SHA-256 in the filename.
The early inventory `.tmp/dec20/early.json` has SHA-256
`76e49f2b5829e8cf62e43d0fc519553968b8a677df050e09edd8bcf33ad86f55`.
The original assembly index is `.tmp/dec20/assembly-index-before.js.txt`,
SHA-256 `fdaab83b06f227098d44c76ef461feb5ae67b15dec2d97245f7b28ed40e60670`.
Keep snapshots and full histories local. Do not copy them into the test tree.

The repository contains compact review publications. Complete audit output,
search queues, checkpoints, runtime snapshots and verbose logs belong in
ignored `audit-results/` or `.tmp/`, never in a commit. This policy applies to
Git history as well as the working tree.

## December 10 billion-piece playback

A controlled Node 22.14.0 probe kept the board bounds, local pieces and physical Black opening fixed while varying a remote horizontal rank from 1 to 1,000,000,000 to 1,000,000,000,000 Black pawns. A single finite line and a one-pawn template represented the rank. The probe checked both endpoints, the midpoint, adjacent empty squares and the first blockers seen from both ends. With the played Black pawn move identified as the first departure, the actual `ProgrammedPlay` and `WhiteStrategy` produced and played the same BLACK Input guardian recapture at all three sizes. Adding a local reachable Black king to each version gave the same physical White queen capture of that king.

| Programmed preview and physical move | Static square lookups | Cache misses | Segment queries | Ray queries | Distinct placement chunks |
|---|---:|---:|---:|---:|---:|
| Mandatory pawn recapture | 310 | 69 | 27 | 8 | 1 |
| King capture | 215 | 66 | 28 | 8 | 1 |

These call counts were identical at all three sizes within each fixture. The decisions made zero point reads on the remote pawns. This isolates the length of one remote generated rank on a short synthetic history. Additional intersecting geometry, many distinct placements and long march histories have separate costs. The probe used in-memory placement data and collected operation counts. Copy `remote-rank/dec10-remote-rank.mjs` from the December 10 archive to `.tmp/` and run `node .tmp/dec10-remote-rank.mjs`. Its complete `remote-rank/scale-*.json` record has SHA-256 `2c714434c1e21d7205e04f6b781211343e1b218d7ff34ca190e5d419cac380b4`.

The ignored directory `audit-results/dec10-billion-playback/` holds the
input, test and timing evidence. The paired Node 22.14.0 comparison against
`f81455b` is `playback-d7798725322ac7ebb969f2dee4f491a0c0d8795a2c951668a66e2f65f8072c73.json`.
It lists both input hashes and all nine retained timings for each machine.
Copy `dec10-playback-bench.mjs` to `.tmp/` in this checkout and run it
with Node. The script checks the decoded registers, state and queen
positions at eight prefixes per machine, plus the evaluation after Undo.
[Measurements](validation.md#december-10-billion-piece-checks)

The six late local inventories and their comparison are indexed by
`census-463ddb158b4c4b667ab05d86a916ab641aa854d3146b9755ed8051e46a552992.json`.
The updated snapshot is under `runtime/node_modules/4a3d8edb48a9c0e5739849fc100468e5fb43cc6fa9449e270bdcec3901c5d9dd/`
in the same directory. It contains the canonical source and complete traces.
The baseline comparison used the [December 9 snapshot](#generated-seeds-192-through-207-and-viewer-history).
Run these commands from either snapshot for the Black inventories, and from
the updated snapshot for the White first and second moves.

```sh
node tools/march/probes/probe-component-first-replies.js universal 60011,60019,60111 4 23 5
node tools/march/probes/probe-component-first-replies.js game-simulator 60011,60019,60111 1 23 5
node tools/diagnostics/probe-white-queen-departures.js universal game-simulator --plies=60018,60110 --input=23,5
```

For the six local departures played through king capture, `late-terminal/index.json` in the December 10 archive has SHA-256 `b00525c398bd1d16362c648906b54c706701c3685dcc874d9499eed9dfc5f5f0`. It includes the commands to run from the updated snapshot, each Black departure and White reply, the inputs, the census and terminal record hashes, and the winner. The full terminal records are in the snapshot's `audit-results/victory-march/component-starts/abc9fbebd725a7b60d35861f8d2cb0b1eeecab2935847c1c83e628a8e971e772/`. The terminal and inventory probes use different entry files in the same frozen source tree. [Six games and their 800-ply bound](march-component-starts.md#returning-to-inc-and-jz-after-60000-plies)

In the updated snapshot's `audit-results/white-queen-departures/`, the Universal
record has SHA-256 `8364205bfd535cbc8a7e643604e502c93021e9969f1aa09a5b29227801d9f1f5`
and the Simulator record `10af143af06c1bfa55ef667a7216b1daf29a656824e158a2ee269df7ee6677f5`.
At plies 60,018 and 60,110, Universal had 17 and 17 first departures with 184
and 182 second moves. The Simulator had 11 and 17 first departures with 101
and 181 second moves. Black played a physical response in all 710 cases.
The probes sampled distances 1, 3, 8 and 21 and the final two reachable
squares on each queen ray. They checked the immediate physical winning
reply on each resulting board and recovered the original position after Undo.
[Bounds for Black's departures](march-component-starts.md#returning-to-inc-and-jz-after-60000-plies)

The packed Simulator's three physical input-distance games are in
`input-distance-74666adacf9ba923b92c26f0c20f203605b4f86e51cd72e20a47d002b17993cd.json`
under `audit-results/dec10-billion-playback/`. Copy `dec10-distance.mjs`
from there to `.tmp/`, build Pages, and run `node .tmp/dec10-distance.mjs`.
The runner checks the archived prefix one physical ply at a time. It
then checks each submitted value, the R1 return, the local pawn departure
after Undo and the physical king capture within 500 further plies.
[Input grid and browser timings](validation.md#input-distance-on-the-assembled-simulator)

The 12 acceptance logs and their digest list are under `acceptance/` in
the same archive. The list has SHA-256
`a3273d7cb1c5b38b0fc6936417c83ba71accc496c8d2e595fa1926c773aa54e4`.
It includes the 2,555-test TAP output, the build, construction and assembled
checks, packed downloads and both browsers' six-GUI and 13-collection logs.
The SHA-256 of the sorted packed-site path and file digest list is
`03b4f3021d5edfab7e41b06dabd7da193ef72f03f3cfd6470fa32851472632c8`.

The eight sequential Chrome 158.0.8127.108 games are indexed in
`serial-9c777ba3d39e0549f0e4c213855477a78eb0c1e4aa40a094ed4930c1c3fb1c39.json`.
The pooled summary is
`pooled-f59477acb975b844cac01941b6ef73fed0e303409d27f866caa8ffc34b2d4d51.json`.
Each sample records the physical ply, move role, timing, largest timer
gap and geometry transfers. The full baseline site is in
`baseline/node_modules/f81455b/` under the same archive. To replay a
fresh trial, copy `dec10-packed-game.mjs` to `.tmp/`, build Pages and
run `node .tmp/dec10-packed-game.mjs game-simulator repeat`. Substitute
`universal` for the other preset or append `--baseline` for the previous
site. The archive also contains the serial driver and pooling script.
The earlier Universal comparison with other tests active is in
`universal-before-9ebf2c8f42ac8b457ffe479853fb528f3618e051d1208306eee3e445452fa349.json`
and `universal-after-f4de4de948214d131d1fca538c3ba8bda95b6313fa480544d702681506ef0a04.json`.
[Timing table and bounds](validation.md#repeated-browser-timing-after-a-black-departure)

## Generated seeds 192 through 207 and viewer history

The Node v22.14.0 index in `audit-results/dec09-followup-history/` is
`generated-1d71d0fd861d69ba3acde54edfc33859370a4998412368ad353202012f55a6d8.json`.
It lists every generated run by seed, clock and SHA-256, the original
280-ply failure, and the repaired king capture. The index includes all
bounded main-line cases and the per-pocket Black candidate counts.
The source and records are under `runtime/node_modules/` in that directory.
The generated-machine driver and its dependencies have fingerprint
`a9315e1ba1d46f70dd4a764c9c31d99c84d89e72a8b779cd8dbe97330efd640f`.
Run the following inside that snapshot. The first four commands write
hash-named traces under its `audit-results/generated-machines/` directory.
The last two write the sampled trees under its `audit-results/victory-march/`
directory. [Physical outcomes](generated-machine-checks.md#seeds-192-through-207)

```sh
node tools/diagnostics/probe-generated-machines.js line 192 208 4500
node tools/diagnostics/probe-generated-machines.js distant 192 200
node tools/diagnostics/probe-generated-machines.js ambush 192 196
node tools/diagnostics/probe-generated-machines.js late-raid 193 194
node tools/march/probes/probe-march-counterplay.js --game=clock-gate --ply=stages --depth=2 --width=1 --tail=4
node tools/march/probes/probe-march-counterplay.js --game=reported-four-state-clock --ply=227 --depth=3 --width=1 --tail=5 --offers=travellers
```

In the clock-gate replay the 16 stage roots examined 247 of 2,154 Black
candidate occurrences. Seventeen leaves ended in king capture and 168
reached the continuation bound. The four-state register root examined
135 of 2,323 candidates and reached 103 continuation bounds. The saved
trees include the actual White reply and each physical wait.

The same index identifies the Chrome 158.0.8127.108 history-panel benchmark
and its raw timings. Copy `carryon-history-benchmark.mjs` to the checkout's
`.tmp/` directory and run it with Node. It compares the renderer from commit
`f839170` with the current renderer on identical synthetic move arrays under
the viewer stylesheet. The normal browser regression also checks scrolling in
1,000-, 239,338- and 10,000,000-ply histories without allocating their
offscreen entries. [Browser regression](../tools/web/check-browser-guis.js)

The final packed Universal replay is in the same directory under
`universal-browser-7cac901cda65c3fa5594c6033ebd47762f4372ff50f161e9d1c11caa1efaf896.json`.
It checked the 19,119-ply main line and all 174 subsequent plies against
the recorded distant-register game. The 34 scheduled history checks completed.
Across the full replay Chrome fetched 94 distinct placement chunks
(61,921 encoded bytes) and one ray index (2,470 encoded bytes). Copy
`carryon-universal-browser.mjs` to `.tmp/` and run it with Node after
building the Pages site. [Both large-machine timings](validation.md#december-9-follow-up)

The frozen Simulator census repeated all 139 first deviations and the three
recorded continuations at plies 239,339, 239,341 and 239,343 after Black
submitted input 23 with offset 5. Every physical move, actor, capture and
outcome matched the earlier inventory. The comparison and both trace hashes
are in `postinput-579258d454cc4966bbbf6afaa541dbe4f02eb401f28bcdf8a9e70ebf07d06759.json`
in the same directory. To reproduce it, run
`node tools/march/probes/probe-component-first-replies.js game-simulator 239339,239341,239343 1 23 5`
inside the snapshot.

The construction, test-suite, browser and counterplay logs are indexed by
`acceptance/manifest-ea38589357729b579f46c3789944ce91433d3c77284c2dca1f91ad3cb7d0ef0b.json`.
Its packed-site SHA-256 is
`42acdd9c599bf5d239fbde34ab589fe0ca49cb7f3a2772da49d6e6d3b2761a2e`,
computed over the sorted relative filenames and their content hashes.

## BLACK input departures from the stock presets

The later paired R1 latency check on the 239,337-ply Simulator fork is in
`audit-results/dec09-register-response-history/`. Its manifest SHA-256 is
`f1f64a1c1c1328317f01fa1bce8c0492b8c2e9017a9091bbab79f22c3f256538`.
It indexes the before/after Node CPU profiles, the two packed Chrome
measurements, the prior accepted trace, physical input specifications and
the offset-5 Four-State Fifty king-capture replay. The full-history
control requested translated rows on every live register-coverage check.
The ordinary browser path and the control both replayed eight replies and
verified the physical pawn recapture after Undo.

```sh
node tools/diagnostics/benchmark-preset-march.js --built --starts --verify-undo audit-results/dec09-register-response-history/deep-prompt-spec.json
node tools/diagnostics/benchmark-preset-march.js --built --starts --verify-undo audit-results/dec09-register-response-history/register-offset5-spec.json
```

The six stock presets with a BLACK state supplied twelve actual roots.
The [positions, moves and search bounds](black-input-march-starts.md)
identify the state queen on the two different gate squares. The 680
distinct first departures include every enumerated local Black actor and
the specified register captures and nearby arrivals. All 31 sampled full
games reached their physical endpoint. Two simulator lines also ran before
and after the confinement change.

The 12 first-reply inventories are under
`audit-results/victory-march/black-input-starts/`. The 33 terminal game
records are under `audit-results/victory-march/component-starts/`. Each
record includes the Node version, runtime fingerprint, inputs, physical
prefix, checked moves and outcomes. The local index
`audit-results/victory-march/black-input-starts/manifest-64d90d3b6ade0c5c.txt`
lists the 45 exact paths and their individual SHA-256 values. Its SHA-256
is `64d90d3b6ade0c5cf09ca35164c64b156c6bec7fed6f927ced7eaa138b83e116`.
The 239,317-ply entry census has SHA-256
`7479cebe986fffe8de7b42e736f2d7d8d3329518390fb2d75f7544155b5fa052`,
and the 239,337-ply prompt census has SHA-256
`d38e3c96b09b9e3156a707c22fb5d9949deaea579b1e3f63aea5ed0392510586`.

The six consecutive White replies with physical Black waits are stored in
ignored `.tmp/black-response-dec9/`. They time the live responder from a
cold strategy instance on the already constructed board.

| File in that directory | SHA-256 |
| --- | --- |
| `timing-late-entry/times.json` | `2c393c0c166aa5afbea320a6ac5b9b0014bb8ea8a77dac818ff5e2bf0a4e6449` |
| `verified-warm-entry/times.json` (same six replies with scoped traveller and invariant queries) | `03c14a2004a81dd423a930b5b3dee84e2a10a3852d5825ed8dec8e04530e3bcb` |
| `profile-late-entry/times.json` (six CPU profiles alongside this index) | `d95c6cc38a2a5ab7a9e7061b9d9eb47de0dd5a199285f14f56671ea78e596ca6` |
| `paired-transport-fallback-entry/times.json` (scope reuse disabled by the diagnostic loader) | `848499b1fc3d1c9a1c417019487113916c982beecddc4b2f1727475d398848cb` |
| `paired-transport-scope-entry/times.json` (same diagnostic using the stock strategy) | `8ac65a9b2ac1bfd6e898ba46ce8c20c58cc327d9a8d07d860452f05e6ebc53f1` |
| `profile-adopted/times.json` (adopted and foreground-only histories on the same board) | `d0b78f38afecc39b21e2a7fe56638d908939f156f2dd6cc1f095bc989c432b32` |
| `profile-adopted-after/times.json` (decision-scoped intermediate candidate checks) | `e443afff6943e763c36fe931d38f059d3374c9a01db89de9d0466599c16bb11f` |
| `timing-late-prompt/times.json` | `67e426627eb2e0b40fc8f2debb4325aa3e9c6f396bbbb3dc087d96c15f6f83d7` |
| `profile-late/0.cpuprofile` (original entry-bishop reply) | `16663ab50ff89c971f2326b956ef6122afc3ec115d3150091ca3f953aa75d63e` |
| `game-simulator-root.json` (validated entry prefix) | `2c27ca0b18913928322a11a26a9ae82b78f653c4d717e9ea5598a9f67244e345` |
| `game-simulator-prompt.json` (prompt prefix) | `91ecdb96fad9fd78f08e3c95fe14aa1c7fd50e32d1ab748f6f3b2233715a1f09` |

The paired Node diagnostic alternated the order of two responders for
eight consecutive White turns after the 239,317-ply entry-bishop departure.
One had adopted the independently checked 239,104-ply prefix, the other
checked its history on the first foreground decision. Both chose the
same moves and reasons. For White turns three through eight, reusing the
checked board for intermediate candidates changed the adopted median
from 741 to 605 ms. The foreground-only medians were 273 and 247 ms.
One new adopted measurement took 2,344 ms elapsed and 531 ms process
CPU under concurrent load. Per-turn V8 profiles are stored beside the
corresponding timing file. The ignored driver is `profile-adopted.mjs`.

```sh
node tools/diagnostics/probe-black-input-starts.js game-simulator
node tools/diagnostics/probe-black-input-starts.js game-simulator --prompt
node tools/march/probes/probe-march-component-starts.js game-simulator 239317 143299,-48 143300,-49 ambush 1 17 3 800
node tools/march/probes/probe-march-component-starts.js game-simulator 239337 143298,-79 143294,-83 raid 1 17 3 800
```

## Large-preset camera and pointer controls

In Chrome 158 on Windows, the camera probe alternated the old and new
renderers in four runs (old, new, new, old). Each run sampled 30 keyboard
pans per preset at sprite scale, local overview and Fit after 12 warm-up
frames. Each row below uses 60 paint samples and 58 frame intervals per
renderer at Fit. No pan at any of the three scales requested a new
programmed decision.

| Preset | Median paint, old → new (ms) | p95 paint, old → new (ms) | p95 frame interval, old → new (ms) |
| --- | ---: | ---: | ---: |
| Universal Minsky Machine | 22.5 → 4.3 | 27.8 → 5.5 | 50.1 → 16.8 |
| Halting Game Simulator | 27.7 → 4.5 | 32.3 → 7.0 | 50.1 → 33.3 |

Across 18 before-and-after views, label contents, order and projected
positions agreed. The comparisons included device pixel ratios 1 and 2,
resize, state highlight changes and an empty view near the maximum safe
integer coordinate. On both presets the displayed square under a held
mouse drag stayed fixed through Q, wheel up, E and wheel down.

Chrome played the recorded main line, made each departure by board clicks,
let the opponent play automatically, and checked that Undo followed by Move
replayed the same physical move, capture, clock and preview. Universal
departures followed plies 24 and 418 for White, and 45 and 739 for Black.
Simulator departures followed plies 36 and 470 for White, and 93 and 641
for Black. Edge repeated the four earlier departures. The later Black
departures took 3,021 ms (Universal) and 2,813 ms (Simulator) from the
first preview request to its result in Chrome on a shared test host.
Requesting those previews again after Undo took 151 and 174 ms. These
are user-visible latencies and include dispatch and waiting.

The ignored directory `audit-results/dec10-viewer-gestures/` contains
the before/after source snapshots, input drivers, raw frames, pixel
comparisons, and the final packed Chrome and Edge logs. Its index is
`index-0ecd8bfc4a4eaf8afef5bf71cd9559e062434bef30748471a7c7e01f7233aaef.json`
(SHA-256 in the filename). To repeat the camera comparison run
`node .tmp/dec10-viewer-gestures.mjs --camera` from each archived
`node_modules/runtime/` directory. From the project root, copy the saved
drivers to `.tmp/` and run `node .tmp/dec10-viewer-gestures.mjs --games`
with and without `--late` and `node .tmp/dec10-viewer-image-control.mjs`.
The image control reads the reference renderer from commit `f81455b`.
Both packed browsers passed all six GUIs and 13 march collections using
`node tools/web/check-browser-guis.js --built`, with `CHROME_PATH` selecting Edge.

## December 9 browser replays and register probes

The final cache-disabled Chrome runs, case inputs, per-move samples, registered source comparisons and full test log are in `audit-results/dec09-browser-march/`. The SHA-256 of their index is `39a700a30c6196bd0cade6a17aa31ee56aed7df23dfbdb3ebfd369620ddc4786` (file `index-<SHA-256>.json`). It records the 1,052-file build digest `51b3034d8b24c814510561223cc0bab95f5c53c8b5b72a1b7df3020349355c52`. The preceding comparison index in the same directory has SHA-256 `eef3d700744f6da7e44913606765a51216b91cb4288cc64b019e72a0cd16453d`. The guard differential used repository base `55826a2b514612cec51bc2fcd31f2e67e055b950`. All 112 physical White decisions at the 14 component forks matched the prior browser run by mover, departure, landing, capture, role and march stage. The two cold controls also reproduced all 16 prepared Simulator replies. [Per-game and per-component results](validation.md#browser-time-for-a-programmed-white-response)

An independent control test ran the source viewer in Chrome 158.0.8127.108
with a fresh profile and playback legality enabled. On Halting Game
Simulator, it submitted WHITE count 1, made 25 Next State jumps and used
Move for the plies around 2,048 and 2,560. At 2,049 it used Undo twice
and replayed both moves. Each move landed on the previewed square, and
the preview text, history row and side to move matched on replay.
The White strategy and invariant modules were first requested at 2,048.
The live action remained the recorded main line, with no deviation alert.
The initial background check completed in 1,899 ms. The repeated check
at 2,048 discarded the replaced move in 33 ms and the check at 2,560
accepted the replayed branch in 3,416 ms. These are elapsed times for
background jobs with other processes running. The ignored reproduction
script is `.tmp/black-response-dec9/checkpoint-controls.mjs`, and the
full record beside it is `checkpoint-controls.json`, SHA-256
`5662c786a101891fcdd335725c38a2a2e14e1bc1341212df555c2916b539ee34`.

The browser march driver opens a fresh Chrome profile at the Pages project URL, disables the network cache, recomputes each White preview and compares both sides' physical moves and captures with the saved game. For a first-departure case it instead plays the given physical main-line prefix, checks the tracked queen and its original placement, then plays the specified Black move and requests physical White responses and Black waits. The default first-departure horizon is eight White turns.

```sh
node tools/diagnostics/benchmark-preset-march.js --built --samples TRACE.json
node tools/diagnostics/benchmark-preset-march.js --built --starts CASES.json
node tools/diagnostics/benchmark-preset-march.js --built --starts --cold-history CASES.json
node tools/diagnostics/benchmark-march-setup.js --built
node tools/march/probes/probe-march-recovery.js
```

For example, the following `CASES.json` tests the same local INC bishop capture on two differently sized boards and the later R1 capture on the Simulator. The first-departure driver verifies the state queen's physical square and the named placement before moving Black. The `--cold-history` option measures the cost when the responder first sees the complete history at the fork.

```json
[
  {"id":"small-inc","rootPly":9,"source":"state_caps/inc_state_top.txt","queen":[154,40],"from":[146,40],"to":[147,41],"whiteInput":2,"blackInput":17},
  {"id":"game-simulator","rootPly":9,"source":"state_caps/inc_state_top.txt","queen":[66022,23],"from":[66014,23],"to":[66015,24],"whiteInput":2,"blackInput":17},
  {"id":"game-simulator","rootPly":239337,"source":"state_blocks/black_input_gate.txt","queen":[143294,-83],"from":[143298,-79],"to":[143294,-83],"whiteInput":1,"blackInput":13}
]
```

In the 191-ply Simulator register-raid control, retaining decoded placement hashes and their compact verified bodies prevented refetching evicted tiles. The intermediate uncached-body build made 2,291 placement requests for 655,226 gzip bytes. With body retention it made 123 requests for 55,861 bytes. With physical chunk envelopes it made 51 requests for 32,173 bytes, plus a single 2,955-byte ray index. All three reached the same physical win. The corresponding Universal control requested 41 placement bodies for 20,772 bytes and one 2,470-byte ray index. These are geometry transfers inside the replay, excluding code, manifests and other assets.

Two independent differentials checked work skipped by the responder. The escort-route checker found the same 4,839 routes and 3,353 unreachable cases across 8,192 trials. It issued 45,517 long ray checks, down from 160,274. The gate-guard checker compared all 72 authored guard moves in two physical bishop phases, three translations and 64 history variants, including a capture outside the component. All 27,648 decisions matched, with 1,512 eligible deferrals. On a synthetic 239,317-move history, classifying the guard push without copying every earlier move into local coordinates took a median of 30 ms over five Node runs, down from 155 ms. The regressions retain the distant-capture, guard-displacement and substituted-bishop cases.

The two small additional register probes used Node 22.14.0, one worker, three register queens, an outside halo of two, radius 15, the 26-actual-half-move horizon and limits of 96 nodes and 768 edges per component. Both exhausted the edge budget at the first node, having tested 768 of 2,306 initial candidates at BLACK Input and 768 of 1,929 at HALT State Top. Neither reached the horizon. White made 338 and 133 physical moves respectively and waited on the other branches. BLACK Input had 355 pending positions and HALT had 134. The ignored full reports are `audit-results/dec09-black-input-registers-252038509f81fc2ceab619af47fc6c3e26a21978e50cf2edef5cf652aa99c1db.json` and `audit-results/dec09-halt-registers-db513fc76857349d5333ed104b571ec0ad20cfdae977c5da56a586796542795a.json`. Their file names contain their SHA-256 digests.

```sh
node tools/audits/compile-register-queen-audit.js --workers 1 --source state_blocks/black_input_gate.txt --max-nodes 96 --max-edges 768 --output .tmp/dec09-black-input-registers.json
node tools/audits/compile-register-queen-audit.js --workers 1 --source state_caps/halt_state_top.txt --max-nodes 96 --max-edges 768 --output .tmp/dec09-halt-registers.json
```

### Additional JZDEC and START clock departures

In the first 18,000 physical plies on each large machine with WHITE count 3, we selected the first visited START clock and JZDEC State Top for a fresh local census. Each run checked every local first departure, the actual White reply and Black's next physical king capture. The four selected terminal lines used a limit of 800 additional plies. All four ended with a Black king capture for White. The six records live under `audit-results/victory-march/component-starts/`. Their runtime directories and full SHA-256 digests are indexed in `audit-results/dec09-browser-march/extra-roots-3197d36d4b5600816c78c92e99cee24fe2c3bc10e04fdd660076ad2dc8895e8d.json`. [Per-interior counts](march-component-starts.md#additional-jzdec-and-start-clock-departures)

```sh
node tools/march/probes/probe-component-first-replies.js universal 1,9 3 17 3
node tools/march/probes/probe-component-first-replies.js game-simulator 1,309 3 17 3
node tools/march/probes/probe-march-component-starts.js universal 1 44952,50 44953,51 raid 3 17 3 800
node tools/march/probes/probe-march-component-starts.js game-simulator 1 66028,50 66029,51 far 3 17 3 800
node tools/march/probes/probe-march-component-starts.js universal 9 44762,8 44763,9 ambush 3 17 3 800
node tools/march/probes/probe-march-component-starts.js game-simulator 309 66102,8 66103,9 local 3 17 3 800
```

## December 10 editable Simulator histories

The eight-reply BLACK-input comparisons, the 239,337-ply Undo recording
control, the original failing regression and 207 passing targeted tests are
in `audit-results/dec10-simulator-history/`. Its manifest SHA-256 is
`cdda7131361dbd2b4d8f0927ed0d44997035a9125028edff9bca43d2be026afa`.
The manifest identifies both working versions of the paired comparison,
the final game and invariant source, runtime, host, physical fork and raw
CPU profiles. Each pair compares all eight recorded White decisions,
explanations and Black waits. The final pair reversed the order of board
construction on the shared host. The separate recording check compares
the current game with `f81455b9c488cf751fc8be8f15efb2092b43cc13`.
Its per-iteration heap deltas include the previous iteration's allocations
and do not establish per-board memory consumption.

To repeat the paired result, place the archived
`dec10-history-accepted-pair.mjs` next to the retained
`.tmp/black-response-dec9/game-simulator-root.json` and run
`node --max-old-space-size=7000 .tmp/black-response-dec9/dec10-history-accepted-pair.mjs`.
[Measurements and search bounds](black-input-march-starts.md#editing-and-replaying-a-deep-simulator-history)

## December 9 preset downloads


The cold-entry comparison with the full status formatter removed from the
live machine's imports is in `audit-results/dec09-cold-playback-transfer/`.
Its `manifest.txt` SHA-256 is
`4cb50179df6f32b958ddcda67f73b62dbe5c1d5871ea138d0a8ed966159c476a`.
It indexes the before and after transfer counts, the final ten-preset
run, the build log, the 70 focused tests and the packed module hashes.

Chrome 158.0.8127.108 on Windows opened the Pages build at its project
subpath in a fresh profile with the network cache disabled and a 1280 × 800
window. The final build reached a playable first preview and a subsequent
physical move on all ten presets. The run measured all same-origin
response bodies for each switch and move. The manifest is part of the switch
total. These switches reuse the loaded viewer and component templates.
[Per-preset transfer sizes and times](lazy-generation.md#reproduce-the-measurement)

The final 1,052-file build has SHA-256
`51b3034d8b24c814510561223cc0bab95f5c53c8b5b72a1b7df3020349355c52`.
The 1,052-file build before the foreground history comparison changed has SHA-256
`44fbc537f6e858dd72e62e3e925add21d326a0ba4b96722956fcd5e4957f0db4`.
The 1,051-file build before those checks transferred 89,165 gzip bytes at
startup and has fingerprint
`759a33b7621dbcb3f3b2d3bd87e66d0e627fe29d858ad6767c5482e4889b7b62`.
The earlier component-catalogue build had 1,050 files and fingerprint
`5188808ee9f0471311e9ed2afd8583d849f4216fbf3e054939692eca2188d531`.
Each fingerprint covers JSON of the sorted relative paths and file hashes.
Node 22.14.0
reconstructed all four published compact manifests field for field with the
built runtime. The check also verified format 1 compatibility and an
unavailable compact URL for each, decoded 145 run chunks and 149 column
chunks, and checked the 38 ordinary chunks. The two ray indexes matched all
669 sets of placement-origin bounds and the hashes of all 300 indexed chunks.

The following files are under ignored `audit-results/large-preset-downloads-dec9/`.

| File | SHA-256 |
| --- | --- |
| `accepted/all-transfers.txt` | `4fc9bc5db2d52b487bd77ac27ae2a02b62db8657c4e6e09e90d0d92934b1e4ef` |
| `accepted/representations.json` | `84c3946f335b7a10ede040ff42e4b13f9b12e783a27de6bdba1a705c381fb0f7` |
| `check-accepted.mjs` | `d986977546066bbe5bb67b42517cb86ef0d964698ebd107f623a89738bb14e9e` |
| `accepted/six-pages.txt` | `4ff453795ef82b626de534da36a4394997b79f91e8054def0125da1d906be166` |
| `accepted/navigation.txt` | `f62c9cb78042adc40304c793388ddeaf5e91c7fe2f7027ba4857b2a8ca1da79e` |
| `accepted/transitions.txt` (ten presets and individual decision samples) | `6fb4fc66c4891d299e8c823ff8f08874a1bf857976ac7b8be88feba2cda54112` |
| `final-live/all-transfers.txt` | `ec1c3a0520cc8f4940f6cf00e0f40f4330f108e7d082ece84755083992eafb93` |
| `final-live/representations.json` | `27786765b2d1cce18a90f3803e4524aaba8a2b4b8e602ff07a126d46f2e115dc` |
| `check-final-live.mjs` | `1d9a6ea7e3a5a0bb7307b917fdea852fbd8abc91fe789d71ca5229710ac8989e` |
| `final-live/six-pages.txt` | `6d8c3f8f23e67b7e7ee25b5580b495ca42e1185010f5c53dfb98c7ec2401d1ac` |
| `final-live/navigation.txt` | `d24dbe162928bfa4823e0b19a5e0e43b746a6d19b5f4f1ded9e5d824155411a7` |
| `final-live/transitions.txt` (DevTools command timeout) | `976924df8f9b4848bb75b2a711ad19e15cc916b421781e506df331eee2caa363` |
| `final-live/transitions-retry.txt` (Small BLACK I/O hidden-tab timeout) | `e77ee964bc8bd568e48ccd83d1cd3b484859f961302b6a9e6797092872295500` |
| `final-website/all-transfers.txt` | `b5fcaad3d1affbce017fa192ab083afada434e4c8d652d0f8e701ba68954b88f` |
| `final-website/representations.json` | `632eacb50da52da59c95d87eb3fd0506bb932a6daa5dce9a9d6deafceeab9b4c` |
| `check-final-website.mjs` | `561439249d736bd821a2a21ec12cc4e71e49d9a6debb6545b83e1d06f21a328a` |
| `final-website/six-pages.txt` | `4ff453795ef82b626de534da36a4394997b79f91e8054def0125da1d906be166` |
| `final-website/navigation.txt` | `32de18eb03c52e9292db9c6fc90edbfae5cf865de22549cb0de96612d48d63d9` |
| `final-website/transitions.txt` (ten presets) | `7874b3db034e13de03821c42d4bfc0b73a70893cd7123df5abf03108dda3f904` |
| `final-website/transitions-first.txt` (hidden-tab timeout) | `c00126897c4cbd6e0680e7859e34fb6a0fed70669498f5ef06809390acb662e6` |
| `final-catalogue/all-transfers.txt` | `7fbd594fac1a8dc80df0315b797e5cbb67fcc46d2d74cc012dbe857ad60e311e` |
| `final-catalogue/representations.json` | `149a34717aedfb55ff18129401afd50b804d124dd73530508701773822501618` |
| `check-final-catalogue.mjs` | `c2831d99abfb215a2614b326af3d5f7d118787c921d105904476b9c76fa69c2b` |
| `all-transfers.txt` (before the catalogue split) | `7c9237218fd7bc9bff2bb75ae38f44e26672f7e5a2feb61957104e3adb6966a6` |
| `browser.txt` (preceding timing run) | `b15bb1077f9ff1375a085e606e265a12ec561fb80531114685b23fdbfc46e94e` |
| `representations.json` | `74feabcf6f8ddfe1197f3bad1b6f42c415cce59535d1d737ada0dfabc562e268` |
| `check-publication.mjs` (local full comparison) | `733bd13de23754661bce3d53fee4362e5820f98e51fce27c33ae4742be01f99f` |

```sh
npm run build:pages
node tools/web/measure-viewer.js --built --all-presets
node tools/web/check-browser-guis.js --built
node tools/web/probe-state-navigation.js --built
node tools/web/probe-viewer-transitions.js --built --samples
node --test test/tooling/pages-placement.js test/tooling/pages-ray-chunks.js test/tooling/pages-viewer-manifest.js
```

## Long histories at the Simulator BLACK input

The physical prefix reaches Black to move in the Simulator's BLACK-input
gate after 239,317 plies with WHITE count 1. Node 22.14.0 on Windows replayed
that prefix and checked the history after each of 54 physical Black branches,
undoing the branch between checks. All 54 remained within the world invariant
at that ply. The cold check took 20.63 seconds in the fully loaded Node
fixture on the shared host. Branch checks took a median of 17.1 ms, a 95th
percentile of 79.7 ms and a maximum of 145.2 ms. At 2,048 plies the same
fixture took 1.47 seconds with the revised checker and 5.59 seconds with
the preceding checker. Both accepted the entire prefix.

An independent comparison used 80 seeded boards with legal moves, inserted
setup edits and Undo. The two checkers agreed in full on 1,911 checks after
1,875 physical moves, including 58 immobile-piece violations, 15 static
capture restrictions and one defended gate-bishop capture. Separately, a
four-state regression verifies an original White queen and Black bishop completing
132 legal shuttle plies, then tests a constructed exchange of bishop identities
between the INC and BLACK-input pockets. The original bishop's return is
safe. The same-kind replacement occupies a foreign pocket.

Chrome 158.0.8127.108 also played the 239,317-ply main line and the bishop
capture from (143278, −22) to (143279, −21). The invariant replay took
4,117 ms through that Black ply and 55 ms through the next two plies. Both
checks used the real board. In that profile, taken before the separate
confinement change, the first proposed march activation spent another
52,358 ms in its confinement callback. The full replies took 57,457 and
54,415 ms. The Node timings above measure the historical checks.

Full records and drivers are in ignored `audit-results/world-invariant-history-dec9/`.
Run `node audit-results/world-invariant-history-dec9/measure.mjs` for the
54 branches, pass `2048 --paired` for the shorter paired run, or run
`node audit-results/world-invariant-history-dec9/parity.mjs` for the seeded
comparison. The long result has SHA-256
`e16eddfebe8b2383c80ee93660db379dca34340ba6e7fa0d545a4c58a4975b58`,
the paired result `81cecd663e8f78fb5cc3ece1ad57ad779ce226dc942a0c85e97533ffa53e131b`,
the parity record `70e26b429775f492198dff56ae7574fcddccfd381d213a4609321eebc221d333`
and the physical root `2c27ca0b18913928322a11a26a9ae82b78f653c4d717e9ea5598a9f67244e345`.

## Original region and partition equivalence

The original region and interior-partition comparison used all 56 templates
from `src/data/templates.json` (SHA-256
`39fe3379fe0b9a98920bc040af94a9708ed0c955709ba934081caeb382fe84e2`).
The reference was the complete source tree from
`55826a2b514612cec51bc2fcd31f2e67e055b950`. Direct, stepped and cached
construction produced identical serialized regions, including Set iteration
order. The 90 interiors covered 12,630 squares in 3,790 runs. All 7,091
original Black actor ownership entries and all 178,716 square lookups
through a one-square halo matched.

On Windows x64, Node 22.14.0, Intel i7-1370P, seven alternating full-catalog
passes had median cold region times of 433.48 ms before and 255.76 ms after.
Partition construction from known interiors took 269.74 ms before and
106.96 ms after. Cold stepped construction of all 56 regions took
259.96 ms. With every template cached, a 56-template sweep took 0.00505 ms
through the direct interface or 0.00788 ms through generators, amortized
over 1,000 sweeps per sample. These timings cover geometry construction
and cache retrieval.

The ignored `audit-results/region-partition-dec09/` contains the reference
under `source/node_modules/runtime/`, the measured module hashes, individual
template signatures, timing samples and driver. Run
`node audit-results/region-partition-dec09/measure.mjs` from the repository
root. The sweep JSON has SHA-256
`98ac3cd1b383533c4e6cb0e8f6c424b8ff0559ac221013c4a0faa2d3e38475a1`.

## December 9 large-machine counterplay

The deadline runs used Node 22.14.0 on Windows x64. Both JSON records contain
the main-line prefix, every candidate and each actual reply. The frozen
source and resulting files are in the ignored
`audit-results/victory-march/dec09-large-forks/source/node_modules/runtime/`.
Within that snapshot the records are under
`audit-results/victory-march/late-clock-gates/`. The dependency fingerprint
is `40f9c1d6d32f9219b6e6f4b5f95b3b1deb83d0349c1d585c78f32065de49f14a`.

| Machine | SHA-256 of deadline JSON |
| --- | --- |
| Universal | `8012b4cea39d317bdf0aaafc52dbc5ea0a995269177f2c3cf4ec1d8a8334efed` |
| Halting Game Simulator | `cce80691cef46f53f280893e55d9a40fc71df3bdeb99cc4b46c99a9055199599` |

```sh
node tools/diagnostics/probe-late-clock-gates.js universal 697 797 1097 1397
node tools/diagnostics/probe-late-clock-gates.js game-simulator 697 797 1097 1397
```

The 36 terminal quiet-start games are in `audit-results/quiet-register-starts/`,
under runtime `95b537a826130b41bb41499a0a31ce6d4686d8e16525b21a4eeeade1a110c35a`
for the raids and `b8807b3da7e4dcf0b5ade8d6f86aa8bf059ea64ea16eaa9edd5cf572672ef5a3`
for the ambushes. File names include the machine ID and the full SHA-256.

| Machine | Raid JSON SHA-256 | Ambush JSON SHA-256 |
| --- | --- | --- |
| Universal | `10c7d27ba64bdd39ac8533304f3fe45e36748ef920090b8c6f128f868b9b7f1e` | `fb6ccb659894dc9c5659f836925b971a9be8a6e931c068c70a516a3a6e55528b` |
| Simulator | `68964c04306593e5124812ed279703b1004c6d049c93873d96e13d0f8d1c3e62` | `0eee8c4a884306a50f2c0de4bf5eb9360e6e1b589dffa79cb177694d5d5b8aa7` |

The 24 later raid replays are in `audit-results/victory-march/dec09-large-forks/`.
Their timing records identify the input trace, register, threat or retreat,
terminal ply and time per White decision. The SHA-256 values are
`2256512e75e8d5b89b449cc375edc27a58b3a35202d51c3d890d97ef99c84d7d`
for Universal and `0c3754129ec443a7eca0421fe5cd4daf795496c3a10754e84ed871b34410f822`
for the Simulator. The same directory contains the local replay and summary
drivers, which use repository-relative imports when copied to `.tmp/`.
The five direct Simulator games and the five re-runs are under
`audit-results/victory-march/opening-relays/`. Their complete file names
and runtime fingerprints are in `dec09-large-forks/relays-7502cd76eaeb63b8a57c83e6a8665e4028b5c501c6291125adce3926bc6655bd.json`
under `audit-results/victory-march/`. All five pairs matched in every
candidate, physical move and clock reading.

```sh
node tools/diagnostics/probe-quiet-register-starts.js universal game-simulator --plies=677,781 --reply=raid
node tools/diagnostics/probe-quiet-register-starts.js universal game-simulator --plies=891 --reply=ambush
node tools/march/probes/probe-opening-register-relays.js preset game-simulator raid next-instruction
node --test --test-name-pattern=8192 test/march/routes/victory-march-geometry.js
```

The two later 12-game ambush records use Node 22.14.0 on Windows x64,
with physical runtime fingerprint
`0d6ca4a3627acc9d2ddbb684e408d7ca1a8908909b5f68c9104004d0af53dd71`.
Their full JSON is under that directory name in `audit-results/quiet-register-starts/`.
The Universal SHA-256 is `e9929f4af9a5e28d8d19542b2d27be2f9a4f1795b897c71bf959adb9dca5fd3c`
and the Simulator SHA-256 is `d4728c03b4d19dbdeb4bd1c8569617b344ef39dd6bf9b93ba553938d21ddbe5b`.
Independent inspection checked both hashes against the file contents,
each final move and its victim, and all 24 recorded Black king-capture
audits. The inspected inventory and its driver are in
`audit-results/victory-march/dec09-large-forks/`. The inventory is
`deep-d95c807616c4bd7f60fb2768c3873a1e942d6ec010dfc6d2bcc756a681bdab28.json`.

```sh
node tools/diagnostics/probe-quiet-register-starts.js universal --plies=2001,4001 --reply=ambush
node tools/diagnostics/probe-quiet-register-starts.js game-simulator --plies=2001,4001 --reply=ambush
```

## Delayed register captures and traveller offers

The December 2 runs used Node 22.14.0 on Windows x64, starting at
`3190d7e`. Full game records, comparisons and drivers are in
`audit-results/victory-march/delayed-raids/`. The final physical runtime
is `67871422386966a197262b2e933db39405587c0d789e603ff7a4e99f61e8cc2c`.
Its `snapshot/` contains the changed source files relative to the base
checkout and a complete dependency manifest with SHA-256
`062a72388b4547b3dd19e69504147ba7bf71417d8a0f1abb77ecff136a20dc69`.
The 24 integrated game records matched every candidate, selected move,
clock and result of the frozen run at
`684711d9f52b5de759abe57612bbc27113ee7aa984f9558ca69c22e2ef53cf1c`.
The index is
`inventory-2a18c539de014337dea38d34300a782d5d50b568e70fc9f3a5b33f15f5b4fb03.json`.
It also identifies the 12 independent traveller inventories and both full
sets of newly discovered offers.
The original review game library has SHA-256
`b94e3cbdfdb56d97977ba114075aba8d94589fc2fa300acd55a4b79a80d6c1a8`.

Run `node tools/march/probes/probe-march-delayed-raids.js` for the
three schedules. To repeat the traveller comparison, copy
`delayed-offer-inventory.mjs` to `.tmp/` and pass the replay IDs from
the inventory. It reads the former candidate generator from `3190d7e`.
Run the archived `delayed-offer-replay.mjs` from the same directory
with arguments `reported-four-state-clock black-input-bypass` to play
every changed candidate through the 320-wait limit. Each result filename
contains the SHA-256 of its full record.
The 640-board square-by-square comparison is archived as
`delayed-offer-grid.mjs` and
`grid-add5f634facf45ee6af0e5e28ff1de106fb2fb62af97f12dccab05a06a760faa.json`.
Copy the driver to `.tmp/` before invoking it with Node.
The eight recovery transcripts from `node tools/march/probes/probe-march-recovery.js --transcript`
have SHA-256 `2c1954f1ec9657a71876882c405f302d8a4b8247835f954277b4e6aff2c6e64f`.
The four-state and BLACK-input withdrawal reruns are in
`audit-results/victory-march/register-withdrawals/68673d787b51d13ccd9b5459fae17874cccd0b6f445ca95e7e10f27cf0d04832/`.
Their respective hashes are
`8598abe54ae347792e3d418341421120ba1d9e8c1f55b472a9b4c9fb2d6d6d79`
and `ce4e6a2029d1b8b619bc4f778fa74fd888f30ae2cc50cb5ebaddc462a9fc1e4e`.
Run `node tools/march/probes/probe-march-register-withdrawals.js reported-four-state-clock black-input-bypass`.
[Games, bounds and corrected offers](march-delayed-raids.md)

## Quiet register starts and long playback

These December 2 runs began at revision `3190d7e` on Windows x64 with
Node 22.14.0. The 120 quiet-start games and the 144 generated-machine
records are indexed in
`audit-results/clock-input-limits/inventory-efa0bb6da5b42e05c22a7c2f9114ad4f7e556f4bdab9375ea4ab1eaa86bf29fb.json`.
It lists both runs of each game, the physical-runtime fingerprints and
SHA-256 filenames under `audit-results/quiet-register-starts/` and
`audit-results/generated-machines/`. Every pair reproduced the same
physical moves, candidates, clocks and ending. The quiet-start replay also
checked the invariants immediately after Black's first quiet move.
[Quiet moves and withdrawals](march-opening-relays.md#quiet-register-moves-before-the-first-capture) · [Generated seeds and commands](generated-machine-checks.md#generated-seeds-112-through-143)

After the final exposure optimization, a third run matched every physical
record in the 120 quiet-start games and 32 generated-machine opening raids
and ambushes. The release index is
`audit-results/clock-input-limits/release-0fa03ad73e45133ab05166626774e0e22e1fde83161bf5af4fbf40fec3671435.json`.
It records the source fingerprints, test and verification logs, all 152
replay files and the Pages tree digest
`1c573a8c48dcc1b1b6ff11b3079831f405a9b1882c5b15b985e849b82b655574`.
The full suite passed 2,495 tests with four test workers. Reproduce it
with `node tools/repository/run-tests.js --test-concurrency=4`.
`npm run verify:full` also verified the six reference positions and ten
machine counts.

The independent register-audit reruns used the published
three-queen, radius-15, 26-half-move options. Both component records
matched the full archived publication in every field and all nine retained
witnesses. The two full results are under `audit-results/clock-input-limits/`
in `register-5d6e835c77ed0d5f7e3e2dc95a7db74e1fafc1e14968f770261bba6d14e77343.json`
and `register-629d3559bf5e31d94aff4df717974da9eb984efe485a1c77d28921a0bc3087a4.json`.
The runtime fingerprint is `0afe4254fab1ae1dd17dd1e74b82759b3d07f735529da1a677da9dcdfbf8dc9c`.

| Component | Initial candidates | Black turns | Failures | Pending positions | Spatial-context stops | Horizon-safe continuations | Radius exclusions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| INC bottom | 8,295 | 80,000 | 0 | 2,231 | 0 | 0 | 11,559 |
| Right wall hole | 220 | 60,767 | 0 | 12,250 | 2,427 | 6,849 | 2,014 |

Both searches remained inconclusive. To repeat them, copy the archived
`dec2b-register-check.mjs` into `.tmp/`, then run it with Node and
argument `state_caps/inc_state_bottom.txt` or `misc/wall_hole_r.txt`.

The original-exposure shortcut also ran against the full classifier on
768 generated boards, with ordinary access, south-only top access and
excluded transition components. Across 59,299 component and halo squares
the shortcut ruled out 39,265. The full classification identified 95
defended and 17,206 vulnerable squares, all of which remained eligible.
Another 2,733 eligible squares had no original exposure. These small boards
exercised 1,474 White-piece removals during the approach closure. No
synthetic original target in this sample was classified unsafe.
The layouts, classifications and ordered defenders are in
`classifier-6b3bfbe8af4a1a4198951252e65128387048a5efad269a984ad7749ac4b22ef9.json`
under `audit-results/clock-input-limits/`. Copy the archived
`dec2b-exposure-property.mjs` to `.tmp/` and run it with Node.

The same evidence directory contains 96 games close to the exact-coordinate
limit in `edge-643c1aec04e88569fede9f0de374ed4f6c7dc6b89d1e373a7418710e2a4913ca.json`
and eight games that reached the limit in
`edge-1434b72354389a350be1bafb70fbb887921221b1f7b2dbbcc2a204c43b80b99d.json`.
The commands are `node .tmp/dec2b-limit.mjs final` and
`node .tmp/dec2b-exhaust-manual.mjs final` after copying the drivers
there. The clock-pawn timing samples and the 104,317 physical main-line
plies are in `timings-9c07d31a04437e30ce9e9cb0dc1a91aadb4e64715629cdc69dbe75df337a1e3b.json`.
The state-visit measurements are in
`visits-7d88e01fe6e796e0c0498434ef875106c9e99ba1ff088a7805bae8ad65814110.json`.
Copy the archived `dec2b-old-clock.mjs`, `dec2b-clock.mjs` and
`dec2b-visits.mjs` to `.tmp/` and run the latter two with Node. The
timings alternate the order of the two lookups for 31 batches of 16
queries, after eight warmups per implementation. The visit benchmark also
compares the full boundary list after Undo.
[Clock and visit timings](lazy-generation.md#main-viewer-download) · [Register inputs](generated-machine-checks.md#playing-up-to-the-exact-coordinate-limit)

## Conditional inputs and register raids

The Windows x64 checks used Node 22.14.0, starting at revision
`fabde4c`. The 300 nested input games, including every physical move,
are stored under `audit-results/continued-play/` in
`nested-inputs-f7aacfc69c6f67cecb20a73f0c1d087fa9fcb8e81c8b0ed582fbb4b474343392.json`.
All move digests and counters match the initial run. The same directory
contains the ten-preset register comparison
`register-edges-05772969a6025c09a5be52af099f7c62b276073ff7f42bb349cd062b5be1d3fb.json`.
Copy the archived `cont-input-forks.mjs` and `cont-register-edges.mjs`
into `.tmp/` and run each with Node. The latter computes the intersections
and coordinate bounds with integer arithmetic and checks each legal R1
residue. The count includes evaluations of reserved and blocked offsets.
[Input values, forks and outcomes](generated-machine-checks.md#replaying-both-players-input-choices-after-undo)

The eight seed-83 invariant checks are in
`positive-loop-0d9303ca5b77577c06a7c93ba847efe02d8f5619e7f916ffd0eaaff7ec0b7916.json`.
To repeat them, copy `cont-white-loop.mjs` to `.tmp/` and pass the
directory containing the archived generated-machine records as its argument.

The 288 paired source and result files for generated seeds 64–111 are
indexed in `audit-results/continued-play/generated-df3760dcb468e400c6bad52e4f7cb4effb12a4e296f8138436066f35c8ac8da7.json`.
The original and repaired runs are under `audit-results/generated-machines/`
in directories `74480b03910fccbd059e7fbe33bba61413ef26af2fd335ce0f7c01cbb6b27337`
and `694520cead022e363a5e74fc173c724159670e383965fe46dd85739a1b9fcd5e`.
Every paired run agreed on its moves, attack candidates, clocks and
outcome. The index includes all late roots and per-pocket counts.
[Commands, bounds and replay examples](generated-machine-checks.md#generated-seeds-64-through-111)

Two independent queen-release reruns matched the saved counts and all
unsampled replays. BLACK-input release-18 checked 524,288 Black replies
and JZ release-6 checked 308,295. Run
`node tools/audits/compile-white-queen-release-audit.js --check-start state_blocks/black_input_gate.txt release-18`
or pass `state_blocks/jz.txt release-6` for JZ. The assembled-boundary
check also reproduced all 56 placements where the local move was illegal
in the assembly. The assembled pawn check reproduced all 66 deferred
gate-guard outcomes across five boards.

The 48,001-ply Small WHITE I/O benchmark compared the saved state of
every confirmed WHITE input on the original and copied chapters after a
physical Black deviation. The data are in
`fork-timings-9ca76f4dc60a63eb6b7d18f2bdaff708e1f1ebf1e4b9c92d2cfcf012c9b0ea08.json`.
Each side of the comparison took 36 timed samples after four warmups,
alternating execution order. To repeat it, extract revision `fabde4c`
under `.tmp/continue-base/`, copy the archived `cont-fork-timings.mjs`
into `.tmp/` and run it with Node.

The final Pages tree has digest
`e2c00d4cf9c07e840c46ef5c15fb597535e529e8b4c3608058e1d1ddf4c3d26e`.
The 24 test, build and timing logs are indexed in
`audit-results/continued-play/release-90fc0b584333aaf530a1d67fb4ea9de1ff1ab621e3118b45e5b91a3413120ac4.json`.
The integrated suite passed 2,491 cases. The final stylesheet and built
assets passed the 78 focused UI and link tests, plus all 19 page and
collection checks in each of Chrome and Edge. The index includes both
browsers' logs and all 1,010 sustained browser decision samples.
Rebuild with `npm run build:pages`, then run
`node tools/web/check-browser-guis.js --built`,
`node tools/web/measure-viewer.js --built --all-presets` and
`node tools/web/probe-viewer-transitions.js --built --samples`.

The six computation-only march traces replay branch 65 from BLACK-input
witness `fcb94a339837acc49324deda85e5bae03d8ac32a2f174261d05663032bddb027`.
The two idle-march logs in the index identify each raw timing file by hash.
To repeat the alternating comparison, copy `cont-paired-march.mjs` to
`.tmp/` and run it in a fresh Node process with argument `original` or
`current`, using the same baseline directory as the chapter-copy test.
[Browser and strategy timings](lazy-generation.md#main-viewer-download)

## Late White state-queen departures

The Windows x64 survey used Node 22.14.0, base revision `3190d7e`
and the same approved capture catalogue on both runtimes. Full records,
including the checked main lines, every tried queen landing, each actual
Black decision and its reason, are under `audit-results/late-white-departures/`.
The original dependency fingerprint was
`6ab9e5b7805b55b1aa7cb5755aadb7034b9b91e9bb1a3c912155c413e5a96ea3`
and the revised Black responder's was
`edfbd4a2520b340ed85e70ee76b2760d1deb2ec588103cc90fc967720a391af4`.
The dependency fingerprint includes the diagnostic's ray-radius option.

The paired inventory is
`inventory-f4dade2cb840cf7435bc31c763a8be6c56a289aeb9ef392ab9fd55c34c4f6cbc.json`.
Every physical record and reason matched. The integrated clock and playback
rerun from ply 210 is in
`integrated-62ec72fba9f51606cde96a42921a428b2dde43e86efe9f57c3cd0e29374f2639.json`.
It checked 363 first deviations and 7,347 second queen moves, with 637
queen captures. Its runtime fingerprint was
`e3ba57b888fd0ed70777b2a548fb57ee61a3b1809ebb3d3d7f87207a274f1ea8`.
The 12 paired Black response timing traces, clock-gate release log,
focused regressions and reproduction drivers are indexed in
`checks-dd5dd94b6528babba69736bede98e5655a17f8f54cde64fbea40808f836a182e.json`.
The timing driver takes a revision label, preset and even main-line ply.
Its original and revised sources are in `.tmp/new-deviation-dec02/` and
`.tmp/new-deviation-dec02-release/`. Copy the archived driver to
`.tmp/new-black-timing.mjs` to use these snapshots.

```powershell
$presets = 'small-inc','small-dec','small-black-io','small-white-io','four-state-machine','four-state-machine-fifty','collatz','collatz-false','universal','game-simulator'
node tools/diagnostics/probe-white-queen-departures.js @presets --plies=210,420,782,1250 --input=117623871,17 --ray-radius=12
```

Separately, every authored queen-release start in both clock templates
reproduced its recorded bounds, phase counts and unsampled examples.
The table counts Black replies by the original pocket of the first pawn
taken by the state queen. The search also checks replies before that
capture while all original local actors are eligible.

| Clock template | Starts | Before first pawn | Interior 1 | Interior 2 | Interior 3 | Total Black replies | White moves |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ordinary | 11 | 2,783 | 129,628 | 21,475 | 59,686 | 213,572 | 204,396 |
| START | 9 | 2,763 | 129,628 | 11,859 | 59,151 | 203,401 | 194,669 |

Both searches reached 27 plies. Each had five exits requiring adjoining
geometry and zero pending positions or played failures. Together they
included 83,119 abstract Black passes, 114,586 White queen liberations
and 33,804 first physical moves by those queens.

```powershell
foreach ($i in 0..10) { node tools/audits/compile-white-queen-release-audit.js --check-start transitions/fifty_move_rule_gate.txt "release-$i" }
foreach ($i in 0..8) { node tools/audits/compile-white-queen-release-audit.js --check-start transitions/fifty_move_rule_gate_start.txt "release-$i" }
```

[Late queen games, pocket counts and response timing](late-white-departures.md) · [Queen-release scope](white-queen-release-results.md)

## Short Simulator games and response times

The ignored `audit-results/simulator-subsecond/` directory holds the browser
drivers, exact input trace hashes, per-ply decisions, timings, Node CPU
profiles and compact campaign indexes for the [Simulator response-time
study](simulator-response-time.md). The 13 recorded games share prefixes.
Each per-game file records its own prefix, Black's departure, both input
values and the exact physical trace it used under `audit-results/victory-march/`.
The 20,000-ply test uses the first 20,000 stored moves of the 239,343-ply
BLACK Input prefix. Search output and raw timing records remain local.

The final evidence inventory is `simulator-subsecond/evidence-index-integrated.json`,
SHA-256 `0c077a79cd1281bfe5552a7c59d27ebf4fca8dc707f5e2ccb71147a26d96c564`.
It lists 220 reports and drivers, 57 logs and the 38 changed runtime, tool
and test files relative to revision `73cc7ef32ab7bd1e21b3daaf60503ddfd97c7ae1`.
The source snapshot is under `simulator-subsecond/snapshots/60530fee637defdcb0db1ac81ad18a9ec948537ca4d86ce8caf10f2bcd8f9166/node_modules/runtime/`.
The 21 final Chrome records share measured-module fingerprint
`7e1b1d886aca1d250b04ca93560ce51048c77ddb32811a790bfc6bde30860109`.
The validation logs include the 2,567 passing repository tests, full
construction verification, six GUI checks and all 13 march collections in
both Chrome and Edge, and the ten-preset transfer measurement.

The final 18-run Chrome timing aggregate is
`simulator-subsecond/campaign-summary-integrated.json`, SHA-256
`c2b688ff25028d1a67526446a66c324b2f2638c9c67a40227f724d0624926bc0`.
It references all individual trial hashes, original trace hashes, measured
plies and the exact local inputs. The separate full-game Chrome records
begin `fullfork-91-integrated-` and `longfork-15991-integrated-`.
The three fresh Chrome sessions for the vacancy shift at ply 105 are in
`ply105-packed-4babbb23f443e4fb815e59b303b7d1fe9507fe2a7845f7e7787cb83d7af629d1.json`
under `simulator-subsecond/`, with SHA-256
`4babbb23f443e4fb815e59b303b7d1fe9507fe2a7845f7e7787cb83d7af629d1`.
The record includes each decision's timing, resource sizes, repeat previews
and forced recomputations. The third session's CPU profile is
`ply105-cold-chrome.cpuprofile`. After building Pages, copy the archived
`short-sim-packed.mjs` and `ply105-packed.mjs` into `.tmp/` and run
`node .tmp/ply105-packed.mjs`.

The visible 641-ply native and throttled trials are under
`early-sim-browser/integrated-native-641-run-` and
`early-sim-browser/integrated-throttled-641-run-`, with respective SHA-256
`3c0980707faf724580531045647035d80a987b2c9fd72c56abbb74711387b5c7` and
`e639eb74c3c66a863d9055d53a2b5a0db02233b21908f866d8e4b8703e1c1ea0`.

The quiet R2 departure after 15,991 Simulator plies previously stopped at
ply 16,089. The final Node replay reproduced all 96 moves leading to that
position, then played to the physical capture of the Black king at ply
16,337. All 345 programmed plies after Black's departure matched the first
complete handoff replay square for square. On the shared Windows host
(Node 22.14.0), the 173 White decisions had a median of 82 ms, p95 of
640 ms and maximum of 2,646 ms at the first response. The 33,300-square
diagonal flight took 2,261 ms. Its previous 5,594 ms included evaluating
long, obstructed approaches to other locks. For a route with two legs
longer than 512 squares, the planner now checks the last two squares
before the target for an obstruction before inspecting the distant segment.
The SHA-256 of the full physical records under `simulator-subsecond/` are
`6b60ac4f270c2fa0b5fb78631d9ee1f690695e45d8a6080128ef6c9cadb41b77`
(final) and `4ab4616c17393a59161a6520b8ba3fe9759764695b4cc3469c9c59ffee569c32`
(before this timing change).

Four further probes started after the alignment at ply 16,093 or the landing
at 16,095. Each replay matched the original 16 programmed plies square for
square and matched their recorded roles and march stages. White then won all
four continuations inside the additional 600-half-move limit. Every chosen
move had a legal movement pattern, source piece and capture on its actual
board. Each game had just the original crossing activation at `(35068,33381)`.

| Black intervention | First White reply | Additional plies after original horizon | Physical White win at ply | First White decision | Later White median / p95 |
| --- | --- | ---: | ---: | ---: | ---: |
| After alignment, crossing pawn takes a queen on `(35086,33398)` | Guardian queen takes pawn | 229 | 16,339 | 6,983 ms | 62 / 288 ms |
| After alignment, register takes a pawn on `(143371,-220428)` | Queen takes exposed register | 155 | 16,265 | 9,981 ms | 102 / 546 ms |
| After arrival, exit bishop takes a pawn on `(1789,105)` | Guardian takes bishop | 185 | 16,297 | 10,381 ms | 59 / 219 ms |
| After arrival, register takes a pawn on `(143371,-220428)` | Queen takes exposed register | 155 | 16,267 | 8,276 ms | 63 / 480 ms |

These are serial Node 22.14.0 measurements on a shared Windows host. Timing
began at the programmed request, after restoring the 16,000-ply physical
prefix and playing Black's intervention. Each branch created a fresh White
strategy without the viewer's background history checkpoints. Its first
decision therefore includes validating the restored history. The later
median and p95 exclude that first decision. All four winning moves were
queen captures of the Black king. The initial 16-ply evidence has SHA-256
`f5142e0e82262ab23aaa2d882946398f07dd6ebf3389482c17c2f924b23008c0`.
The 788-ply extended evidence index has SHA-256
`7e58a165839b79da8407f666e2e906b22f72eb7dfbd7046f51fefef42637f248`
and its driver/runtime fingerprint is
`2ac9165516a0209fbdb75ac5d5e205bd69baa8a9ea12345fa9ee949a0f8d6d6f`.
It identifies every per-branch summary and physical journal.

On the two local-capture branches the penultimate Black decision originally
took 9,054 and 10,479 ms. Rechecking the same moves after the Black wait
change took 1,376 and 1,266 ms on the first request. Same-position repeats
took 72–199 ms. Both register waits and both following king captures
matched. The four previous physical Black waits also matched. The comparison
has SHA-256 `02f729a4c4316e61c726c78b179640579483eca354320d148a8a381e8c27eebc`.

Copy the archived scripts from `simulator-subsecond/diagonal-probe-sources/`
to `.tmp/`. Run `node .tmp/longfork-remote-gate.mjs` and
`node .tmp/diagonal-counterplay.mjs` for the original probe,
`node --max-old-space-size=2048 .tmp/diagonal-counterplay-extended.mjs replay`
for the longer games with a fresh evidence label, and
`node .tmp/diagonal-counterplay-final-waits.mjs` for the two final waits.
The stock-template regression checks both diagonal directions, occupied lower
landing squares and a physical obstruction midway down the preferred route.
[Mirrored handoff regression](../test/march/routes/victory-march-transition-diagonal.js)

On the packed Simulator, the first White guardian recapture at ply 235
downloaded 8 placement chunks (2,069 encoded bytes), down from 41 (14,031
bytes). At ply 7,333 it downloaded 9 (4,164 bytes), down from 40 (13,793
bytes). Both physical recaptures and clock resets matched. On seven additional
initial or edited positions, the indexed and unrestricted searches returned
the same five complete confinement violations and two clear results. Reversing
the order of two edits changed the first reported violation in both searches.
The 32-file index with comparison runs, scripts and reproduction commands is
`simulator-subsecond/confinement-loads/index.json`, SHA-256
`a23f06b51b714ba27dfe78734f09735f55a1fb07cd5bbd587d7e7cc42e67a1ee`.
The seven-position witness comparison has SHA-256
`cc2f02b195dd6204e47b5a2af11c2c8f84c11570a9af9d05d751dd963699e6ef`.

The first exposed-register recapture at ply 7,421 took 1,195 ms in the
campaign and 537 and 548 ms on two fresh uninstrumented reruns. Two profiles
and a separate server trace cover the same physical move. All 22 server
responses together transferred 66,449 encoded body bytes, including the
worker's 113-byte exposure record. The local [ply-7,421 evidence index](../audit-results/simulator-subsecond/register7421/index.json)
has SHA-256 `e00943eab02864480ceea2613134584cd212e288a063652d2b685514d7870461`.

The local [two-preset camera index](../audit-results/simulator-subsecond/both-preset-camera/index.json)
has SHA-256 `f563fb2143e629ec680197fe05dc7e0b2056af5111ef0577c2b8e900642b34bb`.
It contains the packed-viewer driver, both runs, frame intervals, requests
and programmed-action counters for all eight camera views.

The [final Black waiting-move comparison](../audit-results/simulator-subsecond/final-black-wait/index.json)
has SHA-256 `b53e121e83bbc5658af5bfd658068fa00886b7f78e47b28b59f9264639afa4f5`.
At ply 16,336 the search tested the same 180 move patterns and chose the
same register wait, with 96 physical rays instead of 376. At ply 4,454 both
versions used 24 rays. White captured the king on the following move in
both games. The local index contains both code snapshots and replay commands.

The first 18-run index, before pruning physically unreachable transition
bends, has SHA-256 `ec2ebae1759f3a0509db4023c2f6112e7bfc59603d12d3229f6d4218ec411810`.
The corresponding index after checking the first legs has SHA-256
`2846d8656465edd1da8fa230c2835626d4571088834603122c2e3b22963c9016`.
The two matched shift-vacancy records are
`fork-15991-final-dc8d39ebc7acc236e24b90c50dc7e31032d177fc88d485650bc886b4f6eee8d3.json`
and `fork-15991-verified-35b1bd4c4f632fa415e1430087c5b22336d93b87412ca30b30707e0fcb8e2005.json`.
The stock reachability regression and both actors' physical moves are in
[the regression test](../test/march/routes/victory-march-blocked-bends.js).
An additional 490-ply sample from the earlier copy of that diagonal turn
has SHA-256 `05176bfceb82f43a2e8b786314c1898ce476f2d3a977225241840b83e1d8dfa9`.

The escort comparison is indexed by `victory-march/short-simulator-escort/index.json`,
SHA-256 `e9dc92efa53994c0a733d6bfa6b258277148b408ff582a7059dfbd640d79e679`.
The release-worker comparison is indexed by `victory-march/short-simulator-release/index.json`,
SHA-256 `7a876dec264341e134306355ef72cf18d5d596303e613e413193b4ca22fc2003`.
The original ply-235 guardian profiles are indexed by `simulator-subsecond/guardian235/index.json`,
SHA-256 `7274528ed8ae9d45149836b659b8a5e81af4e4b15956a3d8ef2084fe961eecd2`.
[Visible clicks, Undo, throttled CPU and worker transfer](simulator-cold-deviations.md)

To repeat the browser campaign from the project root, copy the archived
`short-sim-*.mjs` drivers to `.tmp/`, build the site, and use a new run
label. The label keeps trials from overwriting earlier records.

```powershell
npm run build:pages
node .tmp/short-sim-batch.mjs new-trial
node .tmp/short-sim-summary.mjs new-trial
node .tmp/short-sim-packed.mjs longfork new-trial 15991
node .tmp/short-sim-packed.mjs fullfork new-trial 91
node .tmp/short-sim-packed.mjs deepinput new-trial
node tools/diagnostics/benchmark-preset-march.js audit-results/simulator-subsecond/jz-start.json --starts --verify-undo --built --max-ms=1000
node tools/march/probes/probe-component-first-replies.js game-simulator 37,219,235,7335 2 17 3
node tools/march/probes/probe-component-first-replies.js game-simulator 91,641,15991 1 23 5
```

The four-root first-reply census has SHA-256
`d6e9213438cfc4f96bcef94b4c366b385146790e7b9b0ca888ab3db1fa105afa`.
The three-root census at 91, 641 and 15,991 has SHA-256
`c421b1931eaaa5bb84a0c4e2a4b991f61348ab934ce55da80853de929f00d88b`.
It checked the actual Black ply, White's played reply and the resulting
position on every admitted deviation. After 37, 219, 235 and 7,335 plies
there were 44, 63, 47 and 38 safe physical replies respectively. Each of the
last three roots also admitted one recorded main-line continuation.

## Early Simulator Black replies

The Node 22.14.0 records and replay scripts are under
`audit-results/white-queen-departures/dec10-early-black/`. The comparison
substituted the four Black strategy and review modules from commit `73cc7ef`
while holding the remaining checkout constant. The revised four-file map
`sources.json` has SHA-256 `a1b5d69a72ad2b6ac981fd2b23f78f900d2cb3bb5694322630d4caddb3d536a5`.

| File | Contents | SHA-256 |
| --- | --- | --- |
| `accepted-pair.json` | 20 fresh Node processes, each with a legal incoming deviation and four played/undone replies | `7d90aaff5b0e2c8d8b659f4863af20d385a0a433d16f99fb4c5008763116e5fd` |
| `catalogues.json` | Full reviewer and live-policy digests for 30 phase, 11 through-route and 25 inventory catalogues | `0e6357dd11c94e598f7d75d54d08e0ec0649bd1dd8787d76087a5cd4121f2df9` |
| `retained-5e96b05f…ad8904.json` | 209 played Black replies and their physical White departures | `5e96b05f98b586fb8725953e639f42bfbd4fecccd543e9321818020e01ad8904` |
| `landing-counts.json` | First and second White landings by component and pocket | `68b48302df017298d7989ce9dcba44d648fb35bf42a14511db6511f98fede7f9` |

Copy the archived `early-black-*.mjs` scripts to `.tmp/black-response-dec9/`.
Run the following from the repository root. For the comparison, alternate
baseline and revised in fresh processes five times per position. The
standalone tracked profiler also accepts either coordinate pair.

```powershell
node .tmp/black-response-dec9/early-black-baseline.mjs
node .tmp/black-response-dec9/early-black-catalogues.mjs
node .tmp/black-response-dec9/early-black-pair.mjs baseline game-simulator 4 66028,50
node .tmp/black-response-dec9/early-black-pair.mjs revised game-simulator 4 66028,50
node .tmp/black-response-dec9/early-black-pair.mjs baseline game-simulator 40 65926,-220346
node .tmp/black-response-dec9/early-black-pair.mjs revised game-simulator 40 65926,-220346
node .tmp/black-response-dec9/early-black-retained.mjs
node .tmp/black-response-dec9/early-black-pockets.mjs
node tools/diagnostics/profile-black-response.js game-simulator 4 4 66028,50
```

[Component and pocket counts, timings and bounds](late-white-departures.md#early-simulator-replies-after-white-deviates)

On the packed Universal site, Chrome 158.0.8127.108 replayed the retained
INC State Top Interior 5 bishop raid from ply 709. All 793 physical plies
matched, including White's 42 replies through king capture. Median, 95th
percentile and maximum reply times were 16.3, 200.8 and 345.5 ms. The
maximum came on the immediate queen recapture at ply 711. A separate fresh
profile played 4,096 main-line plies and matched the reference moves for
both sides. Programmed previews over both sides took 0.1, 0.3 and 83.8 ms
at those same three points, with the maximum on the first move. The two
profiles ran sequentially while other host checks were active.
The complete-game and main-line sample files in this archive have SHA-256
`1779367d6e0b57a43464f4c38cee2812a708deccab44e8feae0466462b087203` and
`126f2086a4642b173089f781440927175340ba2512559a74d3cfd2e593942c92`.
Run `node tools/diagnostics/benchmark-preset-march.js --built --samples`
with the stock Universal ply-709 raid record
`b897c44b7f9ea920dc01a17b98836cffca08b64e61ce568d5e1701d9970737c2`
from `audit-results/victory-march/component-starts/`. For the longer
prefix, run the archived `early-black-universal-mainline.mjs` from
`.tmp/black-response-dec9/`.

## White king and pawn departures

The 28 complete records and ten repeated post-sacrifice reports are under
`audit-results/white-side-moves/399bb8f916daef86526925564dbf2a62c9a66c5835e49196b2fca129761942be/`.
The index SHA-256 is `e5d89f142c51b67972ed45d3c8fdef385790a4863292e386b8f2ee0c154a416e`.
The runtime used Windows x64, Node 22.14.0, base revision `fabde4c`
and the original-lock-bishop repair. The index pairs the two schedules
with their physical traces, the earlier mixed-schedule files and the ten
previous sacrifice reports. Each filename contains its SHA-256 digest.
[Bounds, counts and sample games](white-piece-departures.md)

After integrating the playback fork changes, all 28 complete records
matched, including all 14,713 White decisions, Black replies, clocks
and endpoints. The paired index under runtime
`d14d778c3a211680a43d7fbd58c5108aaec37dacc2238b7977b510ecb8559502`
has SHA-256 `37a2a3322d5f86f66e23b048e7a5631aa0af2036504c7d36988597de06bc6798`.

```powershell
$boards = 'small-inc','small-dec','small-black-io','small-white-io','four-state-machine','four-state-machine-fifty','collatz','collatz-false','universal','game-simulator','halt-clock','halt-bare','two-halt-clock','two-halt-bare'
node tools/diagnostics/probe-white-side-moves.js @boards
node tools/diagnostics/probe-white-side-moves.js --sheltered @boards
```

## Position editor assets

The December 2 Pages build moved the editor form and its desktop and mobile
field layouts to first use. These are HTTP response-body sizes in bytes.
The before and after builds share the same playback and navigation changes.

| Initially requested file | Before | After | Before gzip | After gzip |
| --- | ---: | ---: | ---: | ---: |
| Main HTML | 21,749 | 18,440 | 5,078 | 4,483 |
| Shared stylesheet | 21,896 | 19,899 | 5,327 | 4,994 |
| Main viewer script | 60,468 | 60,482 | 21,737 | 21,743 |

The first editor action requests a 2,763-byte form (831 gzip) and a
2,036-byte stylesheet (715 gzip). Chrome 158.0.8127.88 on Windows x64
ran the source and Pages versions. Both recovered from a failed form
request, discarded a stale copy after a preset switch, and opened the
newly selected machine on retry. Both saved and reopened a two-state
custom machine, switched to one-column fields at 390 CSS pixels and
handled cancelled and confirmed deletion.

Run `node tools/web/probe-viewer-replacements.js --built` for the
first-use and retry regression. The two complete browser results and the
creation, editing and deletion probe are in `audit-results/editor-assets/`.
The index SHA-256 is `b5089fb7618dd4148661f3a2182af5b341fe22acf1587a405ed49850e12539ef`.
Copy the archived `nav-lazy-editor.mjs` to `.tmp/` and run it with Node,
including `--built` for the Pages site.

The large-program editing and board interaction probes used Chrome
158.0.8127.88 on Windows x64 with Node 22.14.0. The viewer advanced
through 970 plies across ten presets and timed 960 visible programmed
decisions. A separate gallery sweep sought to four points in 34 replays
from nine collections spanning 8,530 recorded plies, including shared
prefixes. The guide comparison matched all 11,700 target and state
combinations. [Editor timings](state-machines.md#main-viewer)

Run `node tools/web/probe-viewer-transitions.js` for automatic play and
tab changes and `node tools/web/probe-viewer-replacements.js` for
destination renaming and deletion during a copy of the largest preset.
The per-machine results, runtime hashes and four additional drivers live
in `audit-results/viewer-december-interactions/`. The index SHA-256 is
`777364f442eb81a55ee671ffa16a6e44c5a60f9d53fb0a3e4fa0dc426fdbb577`.
Copy the drivers to `.tmp/` before running them with Node. The guide
comparison uses the original revision recorded in `results.json` as its
Git reference.

## Placement downloads and cold register responses

The December 2, 2026 measurements used a Windows x64 i7-1370P host, Node
22.14.0 and Chrome 158.0.8127.88. The indexed files are in the ignored
`audit-results/placement-and-response-checks/` directory, with SHA-256
`e16132c1dc6ffb39474fe50cce05303049f7a8caa3c822dc99f27278cca40e0f`
for the index. It records source and build digests against base `b0fef8a`,
the actual response bodies used in the stock-game comparison, per-preset
timings, browser move samples and comparison drivers. An archived driver can
be copied to its original path in `.tmp/` to resolve its repository imports.
[Transfer sizes and latency measurements](lazy-generation.md#main-viewer-download)

The Pages build round-tripped 2,623,296 placement tuples and their ordering.
Gzipping each selected chunk once uses 163,223 bytes across the presets,
compared with 1,000,488 for the previous selection. Five interleaved
decode runs on each of three machines checked every tuple again. The
exposure comparison started six workers per template on four templates,
alternating the published data and the fallback. All 24 results agreed on
every classification, required defender count and ordered defender square.
The full build checked all 15,550 entries. A separate replay checked 139
witnesses and 1,361 plies, including 226 register captures. Its result digest
is `5e896325f1bb5be82c214cded81ce7dbcae6b9cf306059ce40844203a4bad9e0`.

A second comparison loaded all ten machines through the built viewer's loaders,
then repeated every request with all optimized assets returning HTTP 404. Both
paths reconstructed all 332 chunks in order. The selected encodings were 149
column tables, 145 run tables and 38 ordinary chunks. The built worker also
reproduced all 70,179 ordered defenders across the 30 classified templates.
The other 26 templates required zero exposure downloads. The independent
driver and output are named `independent-pages-comparison.mjs` and
`independent-pages-comparison.json` in the archive. A seeded round-trip test
covered another 77,321 placements in 1,600 generated cases, including empty
chunks, overlapping components, negative strides and safe-integer extremes.

The 30 standard games replayed at a limit of 500 plies from the deviation.
The saved result SHA-256 is
`d4fc2c03cf36f2c315b08a855c58396ce4fc48e87116fc0ed90cd5bfa7c7e372`,
with physical runtime
`17630f8840dbd6106ac5923b7b5fb49e18d0b0873c2332444a810bf61d935141`.
The machine, prefix, outcome and every played move matched the gallery.
On two four-state presets, five browser games reached king capture at plies
139, 297, 73, 181 and 121. Across 358 timed White decisions, the median
was 12.2 ms, the 95th percentile 80.2 ms and the slowest cold release
781.9 ms. These measurements include concurrent stress-test load.

On the two multi-HALT machines, swapping which clock gate Black attacked
gave 3,796 two-turn continuations and 54 longer lines ending in White
king capture. At 97 quiet halfmoves, 32 king-screen openings on three
machines reached their expected endpoints. Alternating local and register
captures yielded 710 two-turn continuations at three roots. Among the 18
extended games, White captured 12 kings and six original lock pawns.
On the conditioned kingless crossing, 36 of 45 first moves reached the
lock pawn at once. The second-turn inventory reached 76 lock pawns with
75 open branches. Six selected longer lines all reached the lock pawn.
The index contains the complete outcome and move records. A separate
edited-board check exposed a remote White king to a rook. All four report
writers retained Black's winning move and returned a failing exit status.

```sh
npm run build:pages
node tools/web/measure-viewer.js --built --all-presets --exposures
node tools/diagnostics/benchmark-march-setup.js --built
node tools/diagnostics/verify-exposed-defenses.js
node tools/march/probes/probe-victory-march.js --workers=4 --timings
node tools/march/probes/probe-march-bishop-defenses.js
node tools/march/probes/probe-halt-gate-switches.js two-halts-left two-halts-right
node tools/march/probes/probe-march-king-screens.js --deadline two-halts-right clock-gate kingless-crossing
node tools/march/probes/probe-march-mixed-captures.js --extend=3 reported-jzdec pair-exchange two-halts-right
node tools/march/probes/probe-march-clock-forks.js --all-seconds kingless-crossing
```

## First queen-release worker

Chrome 158.0.8127.88 on Windows x64 compared the first physical queen
release on five four-state branches under Node 22.14.0. Each branch ran
twice per worker with the HTTP cache cleared before navigation, after a
600 ms settling interval at the deviation. Counts include page and worker
requests between the start of decision selection and receipt of its result.
Chrome reported transfer sizes of 82,221 and 77,511 bytes, respectively,
including its 300-byte allowance per network response. The compressed
body totals exclude that allowance and revalidated body bytes.
[Decision times and outcomes](lazy-generation.md#first-programmed-replies-after-a-deviation)

Run `node tools/diagnostics/benchmark-march-bishop.js --browser --built`
for a physical replay and a check of the published module requests. The
five-game runner, profiles, comparison drivers, worker modules and runtime
hashes are in `audit-results/viewer-december-release-worker/`. The
SHA-256 of `index.json` is
`62154c9ceb2d6221d1ae30b7f2593dbd9efaa7691bcd22640ecbdefecd8fbb60`.
Copy the archived drivers to `.tmp/` to run `node .tmp/nav-chrome-march.mjs --built`.
To repeat the alternating comparison, copy the built site to
`.tmp/gui-bundle-copy/`. In that copy's `strategy/white/` directory,
use the archived original worker as `white-continuation-worker.js` and
the published worker as `gui-experimental-release.js`. Run
`node .tmp/gui-hybrid-release.mjs`.

## Worker failures and interrupted decisions

The December 2 packed Pages site passed the Chrome 158.0.8127.88 browser
suite on Windows x64, including six interfaces, all 14 march collections,
physical replays and saved links. The ten-preset runs completed 59 state
jumps, 25 rewind/replay comparisons, 16 input submissions and 40 pauses
during an actual ply. The hidden-tab and resize run reached plies 96–99
on each machine. Its 963 visible decisions had per-machine median times
of 0.6–12.6 ms and 95th percentiles of 1.0–32.0 ms with concurrent probes.

At 120 ms network latency and 512 kB/s download, a held decision after
a completed ply previously disabled Undo and the machine picker. Both
manual Move and automatic play now permit Undo during this calculation.
Late replies left the restored ply and preview intact. The browser also
switched to Small JZDEC during a held decision and rejected an obsolete
WHITE count. The replacement probe at 4× CPU throttling exercised delayed
form and machine requests, a failed replacement, and two distinct Black
input moves from ply 37.

The source and packed original-exposure workers returned identical
classifications, defender requirements and ordered chains on all 667
BLACK-input squares. Fault cases covered a missing published asset,
corrupt bytes, a rejected fetch and unavailable WebCrypto. Removing one
original piece bypassed the asset lookup and yielded the same 666 squares
in both versions. The release planner returned the entrance move
`(22,11) → (23,10)` with and without a worker, after a failed request and
after cancelling a stale reply. A deliberately silent worker hit its
100 ms test timeout, and the next request used a fresh worker.

Run `node tools/web/check-browser-guis.js --built` and the four
`tools/web/probe-*.js` scripts with `--built`. Add `--slow-network`
to `probe-viewer-replacements.js`. The two fault-injection drivers and
full logs are in `audit-results/viewer-december-interruptions/`.
Copy the drivers to `.tmp/` before invoking them with Node 22.14.0.
Run `gui-worker-faults.mjs` with and without `--built` and
`gui-slow-check.mjs --built`. The archive index SHA-256 is
`b527d5cecf418ca736df5690a174639823dd54e105da726331e03a3f57892b6f`.

Edge 158.0.4370.45 passed the same six-interface Pages suite, including
all 14 march collections. Set `CHROME_PATH` to `msedge.exe` and run
`node tools/web/check-browser-guis.js --built` to reproduce it. In
Firefox 161.0 (build 20261118180411), the Small INC opening move and
Undo restored the exact preview and history. Switching to Small JZDEC
then produced its own opening move. Firefox returned the expected 667
BLACK-input exposure squares and the entrance queen move, and played the
Small JZDEC gate review from ply 188 to 189 and back. The two logs and
the WebDriver BiDi driver are in `audit-results/viewer-december-cross-browser/`.
Copy the driver to `.tmp/` and run `node .tmp/gui-firefox-bidi.mjs`
with Firefox installed on Windows. The index SHA-256 is
`3a0456fd16329cd5f657291385565f27ff6678f82c5a5ed67eea96767c16e7c7`.

## Pausing playback and copying a position

On all ten presets at revision `3190d7e`, State → displayed a disabled
Play button during the jump. All 20 attempts to pause ran to the next
state or input prompt instead, reaching plies 37–96. During ordinary
automatic play another 20 attempted pauses cancelled the move whose
legality check was underway. The repaired viewer finishes that move,
turns off both automatic sides and displays the next preview.

The browser probe pauses during the first and fourth checks after any
required WHITE confirmation. It uses both the button and Space and
verifies the physical move list and next preview after Undo and replay.
Run `node tools/web/probe-state-interruptions.js --built` after building
Pages. The seven copy-enabled presets also exported the clicked position
and game after one physical move. All 14 exports retained their SHA-256
digests across 54,490,088 bytes. Collatz False, Universal and the Halting
Game Simulator retained the piece-count limit.

The original browser click handlers took 16.2 ms median and 55.9 ms
maximum. After moving the built-in template handoff and worker startup,
the final Chrome run measured 0.2 ms median and 0.8 ms maximum. These
are synchronous click times. The worker and test clipboard took 97.1 ms
median to finish the export and digest, and up to 847.3 ms on Collatz.
The test substitutes an in-page clipboard sink and checks every output.
The shared runtime also retains the expanded-template path for custom stores.

Chrome 158.0.8127.88 and Edge 158.0.4370.45 each passed the 40 interruption
cases and all 19 page and collection checks on Windows x64. All ten
original State → history digests matched through 4,697 plies and 25
rewinds. The 19 sandbox and guardian arrangements also matched their
original transcripts. The full logs and drivers are indexed under
`audit-results/playback-interruptions/` in
`index-db6311051c7a226516e70755e83ef1e4982c0f1b5a53ec090fabadec54faa770.json`.
The Pages tree digest is
`1c573a8c48dcc1b1b6ff11b3079831f405a9b1882c5b15b985e849b82b655574`.
To reproduce the exports, copy the archived `nav-export-transport.mjs`
to `.tmp/` and run `node .tmp/nav-export-transport.mjs --built`.
The final network and playback timing runs started after other Node
processes used under two CPU seconds during a four-second sample.
[Download and playback measurements](lazy-generation.md#main-viewer-download)

## Original White control before a register capture

The complete classifier from `3190d7e` and an independent physical
attack test both agreed with the live exclusion on all 178,716 squares
in the 56 stock templates and their one-square halos. The new check
ruled out 116,308 squares, of which 10,616 were in the halo. It retained
62,408 possibilities. The original classifier marked 15,550 of those
exposed, including 766 in the halo. The other 46,858 still required the
full lookup. All 11,918 squares on the next outer ring fell outside the
screen. The comparison used Node 22.14.0 on Windows x64.

The per-template inventories and full run hashes are under
`audit-results/exposure-prefilter/`. The index is
`index-594dbe8d12747d0af2f5dea629592f363f8acc1a4fc6d4e1391199b4518f579b.json`.
Copy the archived `verify-exposure-prefilter.mjs` to `.tmp/` and run
`node .tmp/verify-exposure-prefilter.mjs 0 1` for the whole catalogue.
[Original exposure and live capture policy](exposed-squares.md)

Five browser games exercised the original four-state bishop defense and
the clocked and unclocked local and register replies below. Each played
every physical move and compared every White choice to the saved game.
The quiet run timed 358 White decisions after the first Black departure.

| Published game | Physical plies | Timed White decisions | Captured king |
| --- | ---: | ---: | --- |
| Unclocked entrance bishop | 139 | 35 | (25,18) |
| Unclocked departure after ply 1 | 297 | 148 | (25,19) |
| Unclocked register after ply 23 | 73 | 25 | (25,19) |
| Clocked departure after ply 1 | 181 | 90 | (25,19) |
| Clocked register after ply 1 | 121 | 60 | (25,18) |

The paired runs loaded a fresh page for each unclocked ply-1 departure
and alternated the physical lookup from revision `3190d7e` with the
new lookup, keeping the rest of the Pages runtime fixed. Every original
run sent the JZDEC State Bottom catalogue to the classifier worker at
ply 221. The new original-control check settled that square locally in
all three paired runs. In the separate quiet run the move took 37.5 ms.
To repeat from the playback-interruptions archive, copy
`nav-chrome-march.mjs` to `.tmp/` and run
`node .tmp/nav-chrome-march.mjs --built` for the five games or add
`--paired` for the six alternating runs.
[Complete timing index](#pausing-playback-and-copying-a-position)

## Whole-state navigation

On December 2, Chrome 158.0.8127.88 for Windows x64 ran the same 59 State →
jumps across all ten presets. Each run also submitted eight BLACK values of
117,623,871 and eight WHITE counts of two, including submissions after Undo.
Across the 25 rewinds and replays, the move list, next preview, current
state and input prompt matched. Rerunning the campaign twice each before
and after batching the intermediate visual work produced the same ten
physical history and readout digests.

| Preset | State jumps | Physical plies in jumps | Input submissions | Rewinds and replays |
| --- | ---: | ---: | ---: | ---: |
| Small INC | 6 | 592 | 0 | 3 |
| Small JZDEC | 6 | 592 | 0 | 3 |
| Small BLACK | 5 | 231 | 2 | 1 |
| Small WHITE | 6 | 588 | 4 | 3 |
| Four-state, clock off | 6 | 318 | 2 | 2 |
| Four-state, clock on | 6 | 390 | 2 | 2 |
| Collatz True | 6 | 390 | 2 | 2 |
| Collatz False | 6 | 414 | 2 | 3 |
| Universal | 6 | 592 | 0 | 3 |
| Halting Game Simulator | 6 | 590 | 2 | 3 |
| **Total** | **59** | **4,697** | **16** | **25** |

The two earlier source runs recorded 4,797 move-counter updates each.
The two revised runs recorded 100 each. Their median state-jump times were
21.5 and 20.2 ms, compared with 166.0 and 138.2 ms before the change.
The 95th percentiles were 442.8 and 468.3 ms, previously 896.7 and
954.7 ms. The longest observed delay between scheduled browser callbacks
during a jump fell from 216.6–221.6 ms to 55.2–59.1 ms. The four runs
used fresh profiles served locally with Node 22.14.0. Each jump retained
its input handling, physical move checks and resulting preview.

A separate browser test switched between components during asynchronous
loading in the guardian inspector and Black sandbox. In each GUI it opened
19 arrangements across ten components. The inspector checked 316 actor
filter and coverage-mode combinations, cycling away from and back to each
selected piece. All 76 coordinate searches reached their requested targets.
The sandbox played 55 explicit passes and reproduced their responses
through Undo and Redo. In HALT top arrangement 5 the first pass ended
the game when White captured the Black king. The other 18 arrangements
played three passes each.

The integrated Pages build reproduced all ten history digests and both
complete reviewer transcripts. With other repository checks running,
its 59 jumps took 43.1 ms median, 525.2 ms at the 95th percentile and
874.9 ms at the maximum. A real board click interrupted a jump during
ply 7. The history stopped at 7, a new jump reached ply 96 and State ←
returned to 0. Pressing Down while the next programmed decision was still
pending left that history at 0. The earlier interrupted preset, editor,
14-collection review and simulator tab-switch tests also passed.

Use `node tools/web/probe-state-navigation.js` for the source viewer or
add `--built` for Pages. Complete browser transcripts, source fingerprints
and the review-switching driver are kept under `audit-results/state-navigation/`.
The SHA-256 of their index is
`1cd5608236ba2a2b6d62d96cacb21758927b36ab12b49072735a2ca806a6ca0d`
(`index-<SHA-256>.json`).
To repeat the two review checks, copy the archived `nav-review-switch.mjs`
to `.tmp/` and run it with Node.

## Late machines and exterior board geometry

The December 2 runs used Windows x64, Node 22.14.0 and base revision
`dcebb80`. Full machine traces are under `audit-results/generated-machines/`.
The 128 extended lines came from runtime
`c7c50d3b6e96b32f12ae4d24f8e5ef63e90aa5d00a518c2f4a03d0a04ac44611`.
The 128 late-attack records, including the 34 boards with attacks, used
`0a271abd54b463c1e93ecc7e76dfc8106a5b0ee4ffe4354490f78e773e05dcb2`.
These records include the played moves, alternatives and clock. The
comparison checked all 128 earlier main-line prefixes and every branch
from an initial 100-game attack sample. The per-board comparison index
is `generated-lines-and-raids-e0807a7dad3293a0dd00fa2ea800c0c728e5ac6473b1c50d116cc7014c6185b5.json`
under `audit-results/late-machine-checks/`. The identifier in each filename
is the SHA-256 digest of its contents.
[Bounds and reproduced moves](generated-machine-checks.md#extending-the-34-bounded-main-lines)

The same evidence directory contains the 144 near-limit BLACK-input games
(`large-input-7ebb73c4ea9fadb06225d3967c0ac3c63689425f348e99ff8da7e61930b9a535.json`)
and the integer geometry comparison
(`ray-oracle-47ada7aa637e16a64a7582ae184475cff225998037f9eee6463b354293142995.json`).
To repeat these checks, copy `next-large-inputs.mjs` and `next-ray-oracle.mjs`
from that archive to `.tmp/` and run each with Node. The all-direction
regressions for highlights on fractional viewport boundaries run through
the public board and sandbox APIs with `node --test test/chess/exterior-move-rays.js`.
The 9,936-window comparison uses the archived `next-viewport-oracle.mjs`
driver in the same way. Its result has SHA-256
`7ceaba5417a2dfefb31ee10204e9de2ae80a0e487857c08fed29bd4da4ac0254`.
The ordinary confinement audit matched its saved full evidence on all
356,247 Black turns, with 32,096 pending positions. Reproduce it with
`node tools/audits/compile-black-deviation-audit.js --check --workers 2`.

The final desktop browser, release, construction and suite log index is
`release-18d66dc8c90e9442b73b2da984c3c9c448a1d387d7247fd7163a67d2348640ab.json`
in the same directory. It records the Pages build tree digest
`d34f547949781e337df286942e5644eff417dd7815a42fadaf1eec2fe94fbdfd`.
Chrome and Edge each passed six GUI and 13 march collection checks.
Chrome additionally measured 974 foreground decisions across all ten presets.
The index also lists the three fresh-process timing samples for the
170-ply BLACK-input game, collected with the
[archived timing driver](#viewer-check-after-the-kingless-lock-pawn-safety-change).
[Download and timing measurements](lazy-generation.md#main-viewer-download)

## Replacing a position during loading

The throttled Chrome probe switched from Small INC to the Halting Game
Simulator while the copy editor was opening, then replaced a pending
Universal manifest with Small WHITE I/O. It also replaced a partially
prepared simulator with a manifest that failed. In each case the last
playable machine retained its preview and input. At the BLACK prompt on
ply 37, the two submissions on either side of Undo sent the register from
(122, −70) to (4704955832, −4704955780) and (1031, −979). The march
reviewer switched through all 14 collection options while earlier requests
remained pending. The selected gate game stayed at ply 173 and stepping
back saved ply 172 in its URL. The browser used fourfold CPU throttling.

On the 521-state simulator, three paired Node runs per implementation
played 24,000 physical plies, evaluated adherence every twelfth ply,
repeated the final evaluation 256 times and checked 256 Undos. All six
runs produced the same digest. The following measurements are medians of
the three run medians. The forward column covers the final 128 samples.

| Adherence evaluation | Forward (ms) | Same position (ms) | Undo (ms) |
| --- | ---: | ---: | ---: |
| Scan full history | 0.498 | 0.348 | 0.341 |
| Reuse retained move prefixes | 0.009 | 0.0004 | 0.0008 |

Across all ten presets and both first deviators, all 1,240 evaluations of
the 40 mixed-deviation games matched the previous algorithm. All 200
physical responder departures and rewinds reproduced the earlier full
traces byte for byte. [Original replay bounds](#mixed-deviations-and-rewinds-on-the-ten-presets)

`node tools/web/probe-viewer-replacements.js` repeats the browser probe.
Use `--built` for the Pages build. Timings, full traces, Node benchmark
sources and source fingerprints are in `audit-results/viewer-replacements/`.
The source and built runs passed on Chrome 158.0.8127.88 for Windows x64.
The SHA-256 of their index is
`aed3075b779e48ea95de37aaab84080c7e009368e42430b19a8156add0f5578d`
(`checks-<SHA-256>.json`).
To repeat the Node runs, copy the three archived scripts into `.tmp/`
under their original names, run `node .tmp/ui-next-evaluate.mjs before`
and repeat with `after`. Pass the ten preset IDs to
`node .tmp/ui-next-rewinds.mjs` for the mixed-deviation comparisons.

## Longer White continuations and BLACK input waits

The [post-sacrifice follow-up](sacrifice-waits.md) used Node v22.14.0 on
Windows x64. Full records are in ignored `audit-results/late-black-responses/`
under `inputs/`, `stock/`, `variants/` and `before/`. Every JSON filename
contains the SHA-256 of its bytes. The field-by-field comparison, reported
counts, component/pocket partitions and unresolved positions are indexed in
`index-30c18fa03872177b1588532e12f322afc9e0df00c4c4429acefb91975457fb17.json`.
All 3,520 stock lines matched the pre-fix run through their final move and
counter. The older 4,080 short decisions (including all 28 earlier Small
BLACK stops) also matched their previous moves, reasons and outcomes.
Their paired reports are in `historical-f9c1d5950565904d827c5f03d76ac31e6e413a30258b33496f3e28af3931dec7.json`.

The integrated ray geometry and shared continuation candidate generator
reproduced every candidate, move, outcome, reason and counter in all 26
reports (three departure inventories, ten short runs and 13 sustained
runs). The final dependency fingerprints and trace pairs are in
`integrated/index-c173236717d12b3504acab31e376b6d2aede3fe5de8a647b3c15ba2c1087df7a.json`.

The frozen replay sources are in `.tmp/late-black-responder-final/`. The
departure fingerprint is `19cdb8d529b038d02928f8b9d13ec4f56de455b4cc6b4b81d8a6352cadb7a9bf`
and the continuation fingerprint is `8ccca8566aff3da5b8cce7489adc403fc2ec1f221b49834aca3ef5ec4d41c44e`.
Use the [ten saved departure inputs](#post-sacrifice-continuations-and-additional-joint-searches)
for the stock runs. The following commands show a fresh Small BLACK run and
the three numerical variants. Pass a generated departure report to each
follow-up. The filename comes from the printed hash.

```powershell
node tools/diagnostics/probe-white-queen-departures.js small-black-io
$plies = '24,26,28,30,32,34,36,38,40,62,64,126,128,136,138,164'
foreach ($inputPair in '0,0','7,17','1000000000000,39') {
  node tools/diagnostics/probe-white-queen-departures.js small-black-io "--plies=$plies" "--input=$inputPair"
}
node tools/diagnostics/probe-sacrifice-continuations.js --follow audit-results/white-queen-departures/<hash>.json
node --test --test-name-pattern="next HALT chamber|forward lock closure needs" test/strategy/black/machine-strategy.js
```

## Generated machines and long playback

The 416 generated-machine records are under
`audit-results/generated-machines/922189bb0cda14f06bcd083ff59a094677c8d0c8afeaba11e22c70e454c6a30c/`.
The directory name is the dependency fingerprint of the frozen run at
`.tmp/further-campaign-runtime/`. Each file carries its own content hash.
The per-seed index, counts by machine size and pocket, samples and open
inventory are in
`audit-results/further-machine-checks/generated-a86470a9e5db2b6c421ce601e70e688f527bf46892a7a0ad08906825e777e36a.json`.
After the escort optimization, the complete records for all 416 games
matched the earlier run. The new dependency fingerprint is
`e36d545c2da4f924ab81d1aa4bef115cc512f2bfc7801d0d772c463a92fe6351`
under `audit-results/generated-machines/`. The paired files are indexed
in `audit-results/further-machine-checks/generated-release-0c9e224f32a999d3cc58414b3b6d5bf1b2833165f6590f4bc3a0630ab130b4a7.json`.
After the final viewer optimization, every dependency used by these games
and by the battery and withdrawal probes matched its tested source after
line-ending normalization. The 96-, 98- and 98-file comparisons are in
`audit-results/further-machine-checks/march-dependencies-d349ac06b539cbd98fb61dd1b622ab01ad0dd799630ee219a5e7e20dfe791084.json`.
[Counts, limits and commands](generated-machine-checks.md)

The generated-machine runs, exact-integer input checks, and long-playback
comparisons used Node 22.14.0 on Windows x64. The original implementation
for the playback comparison is commit `5aa74b54970cb235533d77d9ab1a2ab6abe9fe0c`.
Raw timing samples from the six 12,000-ply simulator runs are in
`audit-results/further-machine-checks/timings-f93984596b34d2ed1244a3866c855cd1f0f9bcaaa36dfb3629693e91d5f20a35.json`.
The filename includes its SHA-256. The runner decoded every twelfth
position, repeated the last position 32 times, and checked a further 192
positions after Undo. The late-game statistic uses the last 100 forward
samples of each run. Three pairs alternated versions on the same host.
To repeat, copy `further-measure.mjs` from that directory to `.tmp/`, with
the original `src/` and `test/helpers/` under `.tmp/further-prefix-baseline/`.
Run `node .tmp/further-measure.mjs baseline game-simulator` and repeat with
`current`.

The same archive holds `further-black-limit.js` and `further-input-limits.log`.
Copy the script to `.tmp/` and run it with Node to compare the accepted
BLACK-input squares and register values against independent integer
arithmetic at the board-coordinate limit on all six presets containing
a BLACK instruction. All 1,308 tests agreed, including the 768 physically
representable destinations and their decoded values.

The older coordinated-register campaign was rebuilt on all nine boards,
including the board with no preparation. Every generated plan, later candidate,
clock, checked move and outcome matched the saved 189 lines across 23,286
plies. Both full evidence paths for each board are indexed in
`audit-results/further-machine-checks/batteries-bd865aa30c3487e6db2856a8de6ccb356915e2a267656e9385bf060f85854457.json`.
The 189 games reproduced the same candidates and physical histories again
after the two-pair escort optimization. White reached 142 king captures and
47 original lock pawns. The paired final trace hashes are in the same
directory under `batteries-release-d934c966040e0d6ff02ca579a8c45cc08f7d5857fbe092a59d3a29ae7af9ecab.json`.
[Coordinated attacks and reproduction](march-opening-relays.md#coordinated-register-attacks-after-march-activation)

The integrated Pages build with the escort and history changes was checked
with Node 22.14.0, Chrome 158.0.8127.88 and Edge 158.0.4370.45 on Windows
x64. Both browsers passed all six GUIs and all 13 march collections.
`audit-results/further-machine-checks/release-checks-f737f3e3768930a27c7a84c9d5be8ae02042b4dbb37baebba740979612c93b68.json`
identifies the build fingerprint and the individual logs by SHA-256. These
include the 2,456-test suite, all six exact construction fixtures and ten
count fixtures, the seven historical march recoveries, and the complete
per-preset download and decision samples. The four-state and Collatz False
repeats used fresh browser profiles. The command for the decision samples is
`node tools/web/probe-viewer-transitions.js --built --samples`. Add
`--only=four-state-machine` or `--only=collatz-false` for the individual runs.

The final build's four-worker suite passed all 2,458 tests, with no skips
or cancellations. Chrome and Edge each passed the 19 GUI and collection
checks again. In the ten-preset Chrome run, 968 foreground decisions had
a median of 0.5 ms, a 95th percentile of 14.4 ms and a maximum of 65.3 ms.
Another 33 crossed or began in a hidden tab. The cold Small INC preview
transferred 89,987 gzip bytes in 31 requests, and playing its first move
needed zero additional bytes. All per-preset samples, transfer counts, GUI
and test logs and the hash of the 995-file build are indexed in
`audit-results/further-machine-checks/overlay-checks-dea2f415fc0d63741814ffbdc724684a246e4e4e483b59d8f66a6736f141457b.json`.
[Measurements and commands](lazy-generation.md#main-viewer-download)

## Joint interiors and state-queen departures

The December 2 evidence is in `audit-results/deviation-sweep-20261202/`.
The SHA-256 of `index.json` is
`a1c1cdcb43028912f7005bbbd648d3bea47d08c6c9d40dd01b8b92d9147c416d`.
Each entry identifies its full report by content hash. The joint Black
search and ordinary published digest check used Node 22.14.0 on Windows and
runtime `cf9410a0dfdfd6687d1743c8ab26078f6993816fda2a930a8116c657578851b9`.
The final integrated worktree also reproduced the ordinary digest on runtime
`3f20d33ed3bb23698f3e40c3c6dcd8d52cca287c16476674b0f1bfc1e59f2d48`.
The seven local files under `joint/` contain all eight components' arrangement
inventories, bounds, counts, pending work and representative ply sequences.
[Component totals](validation.md#black-deviations-across-several-interiors)

Each entry below is the number of pending positions in arrangement order,
starting with arrangement 0. JZ arrangements 8–15 repeat the counts for 0–7.

| Component | Positions pending per arrangement |
| --- | --- |
| JZ, 0–7 and 8–15 | 14,398 · 14,205 · 15,183 · 14,263 · 14,055 · 14,823 · 14,543 · 14,279 |
| BLACK input | 11,705 · 11,499 · 11,488 · 11,705 · 11,355 · 11,057 · 10,874 · 11,058 |
| Fifty-move gate | 2,979 · 2,321 · 2,440 · 2,951 · 2,451 |
| START | 2,520 · 2,919 · 3,036 · 2,478 |
| WHITE-input entrance, each hand | 4,003 · 3,925 · 4,610 |
| HALT top | 0 in all six |
| HALT middle | 0 in its single, context-dependent setup |

Reproduce the joint runs with each source selector in the loop. The
ordinary check recomputes the original per-pocket model.

```powershell
foreach ($source in 'jz.txt','black_input_gate.txt','fifty_move_rule_gate','transition_entrance_l_with_white_input.txt','transition_entrance_r_with_white_input.txt','halt_state_top.txt','halt_state_middle.txt') {
  node tools/audits/compile-black-deviation-audit.js --joint-interiors --source $source
}
node tools/audits/compile-black-deviation-audit.js --check --workers 2
node tools/diagnostics/probe-white-queen-departures.js small-inc small-dec small-black-io small-white-io four-state-machine four-state-machine-fifty collatz collatz-false universal game-simulator
```

The [White departure sweep](white-deviations.md#two-successive-state-queen-departures)
retains each checked prefix, both branch moves and every decision reason
in `white/` and `white-before/`. The paired runtimes are
`01157af648af0cc273ce2e80277fe45fe5a5e2eec7713d66dc049b2288351b19`
before the two physical checks and
`12dfc4ded2729f9f7eda2436c6461f52436264293ab1fdf98accef0e93b1bd29`
after them. A third run using the updated position store has runtime
`4ddf6370801401ba457b5bb4267b9b9649afd9ef5190a5a1dc08577b9c591397`
and its traces are in `integrated/`. Every move, resulting capture,
manual stop and reason matched across the three runs.
The source snapshots are in `.tmp/dec02-deviation-final/`,
`.tmp/dec02-response-pawns/` and `.tmp/dec02-response-integrated/`.
Run `node .tmp/dec02-strategy-speed.mjs` from the working checkout for the
[paired response timings](lazy-generation.md#first-programmed-replies-after-a-deviation).
The SHA-256 of its full 27-pair timing record is
`072a893bc161f3f52ebbfa43d27c917ede76edaf7be4b8d7fec1077738e16a59`.

## Register withdrawals and distant queen rays

The 18 complete register-withdrawal reports and their index are stored under
`audit-results/victory-march/register-withdrawals/f810b5b07db44fa11b2ddab1ff48db9fc0efe703244590251b8a87b4920f1794/`.
The directory name is the SHA-256 of the physical responder, construction
material and probe dependency inventory. The index SHA-256 is
`6c3ae82679ad79be3741b79d376e91b0711d41346cd8ca2c8dd2fa55f8cfda73`.
Each report filename includes its own SHA-256. The index identifies its seed,
starting ply, referee bounds and candidate counts. The inputs include the
two reported move transcripts and the gallery with SHA-256
`b94e3cbdfdb56d97977ba114075aba8d94589fc2fa300acd55a4b79a80d6c1a8`.
Node v22.14.0 played 45,232 physical plies across the independent first-move
sweep and selected longer lines. Full eligible inventories, decisions and
replay traces for all 18 roots agree with the run preceding the distant-ray
fixes, archived under sibling directory
`688fc9a85463774b9e40f28488be3d244275567f0e0e44f38651be61a98055b9/`.
Its index SHA-256 is `25240fa93f80c458ee0047901835a2ec4cadb7f463111e480332b17a250a8988`.

The final replay after changing the order of the two escort checks is in
sibling directory `e957b43f36c624b332afac557c1076a27abc1a2f7ee41dcabd9c3d3c276e1505/`,
index SHA-256 `de6789842e83d28dd853ad85f4b58cc978bba4acbe8778062a84ef4b155cf9d9`.
All 18 reports matched the preceding run in every field apart from the
runtime fingerprint, including all 45,232 physical plies and the candidate
lists at each fork.

The follow-up selected the other 88 surviving moves on the same 18 boards.
All 421 longer lines reached physical king capture. The two first-move
selections are disjoint and their union contains all 135 surviving moves.
Full traces and per-root counts are under
`audit-results/victory-march/register-withdrawals-remaining/be4d8c9654547c1dddd4c1dd44e423091c50f856ae78f2a2638894af3446bb4e/`.
The index SHA-256 is
`e10df391718ec5b526a893fe6c9edf699faa8903dbd0c421079cd6209bdf5aba`.
The comparison used Node v22.14.0 on Windows x64, with a frozen copy of
the probe and physical responder under
`.tmp/remaining-registers-dec02/node_modules/campaign/`.
[Counts by starting position and original Black pocket](march-register-withdrawals.md#all-remaining-surviving-register-moves)

After the escort guard and bend-length corrections, both campaigns ran
again on frozen runtime
`1119c0736a84c1dda0ac2a1722b16ffa40d4973d57a95b11215a0803a923cf73`.
All 638 longer games, their candidate lists, moves, clocks and endpoints
matched the earlier runs. The 7,062 first replies also matched on both
sweeps. Under each campaign's directory, the runtime's `recheck-` index
lists the paired reports. Its SHA-256 is
`525915522728594f242eaae0af4181b6ccdbef0eaede0b003ea4fd273823d0b9`
for `register-withdrawals` and
`86492135804be8de55d8fe0084a90dc7ad9803041011d11cd8bbf95d66c39ac3`
for `register-withdrawals-remaining`. The tested source is in
`.tmp/remaining-registers-dec02/node_modules/integrated/`.

The same evidence directory's parent holds the independent long-bend and
segment check. Its result has SHA-256
`f6091f99f4ac1dc99e13fa78bc17346cbe85362a5b4a4a8726e758ccfdb9c0e0`.
To repeat with the local frozen sources, copy
`geometry.mjs-8ebeb487cf456b7744a86fb074347cdcb16e3ab94ef4df94c160095a86d3a73e.source`
to `.tmp/remaining-registers-dec02/geometry.mjs` and run it with Node.
The ordinary geometry test includes the rejected guarded move and the
accepted near-diagonal as physical escort regressions.

The separate before-and-after reunion timings, query counts and checked
replay moves are archived in `audit-results/victory-march/escort-reunions/`
as `paired-reunion-profile-399218ba015a963ae607a14a661a252f53837b8f39e98a4040626ae61e837e79.json`.
The filename includes its SHA-256. The four-state regression bounds segment
queries on a fresh game after restoring its escort identities with Undo.
[Reunion results](march-escort-reunions.md#when-two-pairs-need-their-guards-back)

Run the probe with optional game IDs to select individual starting positions.
The geometry regression checks 5,292 distant pipe and gate intersections
against exact expected results in addition to the two original witnesses.
[Bounds, counts and example games](march-register-withdrawals.md)

```powershell
node tools/march/probes/probe-march-register-withdrawals.js
node tools/march/probes/probe-march-register-withdrawals.js --remaining
node tools/march/probes/probe-march-register-withdrawals.js kingless-after-exchange collatz-20-jz-entry
node --test test/march/routes/victory-march-geometry.js
node --test --test-name-pattern="Undo restores" test/march/replays/four-state-clock-register-march.js
node --test --test-name-pattern="earlier recapturer" test/march/routes/victory-march-perimeter-diagonal.js
```

## Capture overlay work during a programmed decision

Chrome 158.0.8127.88 on Windows sampled the viewer CPU every 500 µs while
the green capture overlay was enabled. On four-state, decisions at plies
33 and 53 took 219.1 and 58.3 ms. The overlay's geometry matching accounted
for 178.2 and 28.5 ms of sampled time, respectively. On Collatz False, a
306.8 ms decision while pausing at ply 96 included 251.1 ms in the same
geometry matcher.

The viewer now gives a pending programmed move priority and resumes overlay
work when the move is ready. The matching code used by the overlay and
the responder indexes each loaded catalogue's fixed geometry. A fresh comparison applies the saved arrangement,
checks the current approval and matches actual pieces and pawn identities.
In fresh profiles of the integrated Pages build, the two four-state decisions
took 24.1 and 22.5 ms. On Collatz False, the live, paused and replayed
decisions at plies 96–97 took 21.9–43.4 ms. No CPU sample in those windows
contained the capture-overlay matcher. The respective maxima across all
foreground decisions were 59.2 and 43.4 ms. Profiling adds overhead and
other local processes can affect elapsed time.

On Node 22.14.0, all 66 catalogues matched the previous board reconstruction
in both their signed window and a cropped window. The 314 representative
comparisons covered 751,223 occupied squares. Their combined reconstruction
time was 1,208 ms with the previous algorithm, 129 ms on the first traversal
using the index and 83 ms when each comparison was immediately repeated.
The [regressions](../test/strategy/black/machine-strategy.js) exercise moves,
Undo, edited positions, signed-pawn identities and approval revocation.

The four complete CPU profiles, browser timing samples, comparison scripts
and source/build hashes are in
`audit-results/viewer-transitions/overlay-profile-49bd38ab2f4160b6da244f5613af3058edf6e1ffae3f2e11324dcb86e3a363fc.json`.
Its filename includes the SHA-256. To repeat the two GUI workloads, run
`node tools/web/probe-viewer-transitions.js --built --only=four-state-machine --samples`
and repeat with `--only=collatz-false`. For CPU sampling, run the archived
`viewer-profile-generate.mjs` from `.tmp/` in this checkout, then use
`node .tmp/viewer-profile-instrument.mjs --built --only=four-state-machine`
and repeat with Collatz False.

## Sustained viewer playback and interrupted lookups

On December 2, Chrome 158.0.8127.88 on Windows used a fresh profile and
the gzip Pages preview at a repository subpath. The measured build's 995
files had SHA-256 `136d77992087f35ce24fb514469ac8e29a963a0b30b041dfefd3343b27e2a2cf`
over sorted relative paths and file hashes. The local archive includes the
complete source and built browser transcripts, all decision samples, first-move
and transfer measurements, and the 89 targeted regression results. Its
filename includes the SHA-256 of the file.

`audit-results/viewer-transitions/chromium-6298efa404c7cd1462797a5f926d02800fba76220f9d3e02ce1960303ad6c83c.json`

The sampled built session played 971 forward plies over ten presets. Each
then passed Pause, Undo and physical replay with the same next preview.
The probe switched to another tab during an animation on each preset,
accepted input through the controls, and resized the page to 390 × 844,
844 × 390 and 1280 × 800. Separate runs of White-only and Black-only play
preserved the selected side. A delayed placement lookup overlapped editor
dismissal, an empty exterior view and preset replacement. One injected
calculation failure verified that changing machines retires the old alert
even at the same ply.

| Preset | Forward plies | Foreground decisions | Median (ms) | 95th percentile (ms) |
| --- | ---: | ---: | ---: | ---: |
| Small INC | 100 | 100 | 0.1 | 0.2 |
| Small DEC | 98 | 98 | 0.2 | 0.4 |
| Small BLACK input | 98 | 98 | 0.2 | 0.3 |
| Small WHITE input | 96 | 96 | 0.2 | 0.4 |
| Four-state | 96 | 96 | 0.7 | 17.5 |
| Four-state with fifty-move gates | 97 | 97 | 1.3 | 27.8 |
| Collatz | 96 | 96 | 1.05 | 21.3 |
| Collatz False | 96 | 96 | 10.45 | 34.5 |
| Universal | 97 | 97 | 1.2 | 23.3 |
| Halting Game Simulator | 97 | 97 | 1.1 | 27.1 |

Decision timing starts when the first client requests a fresh preview and
ends when it is ready. Repeated reads of a cached or pending decision
contribute no new sample. The foreground median was 0.7 ms and the 95th
percentile was 23 ms. The longest sample was 849.1 ms at Universal ply 27.
The archive retains the 33 additional decisions that began or finished in
a background tab. Timing includes elapsed browser work, including scheduling.

Two fresh isolated Universal runs through plies 97 and 98 did not reproduce
the delay at ply 27. The source server took 0.9 ms there with a 52.2 ms
maximum, and the later integrated Pages build took 11.8 ms there with a
34.3 ms maximum. The cause of the original outlier remains undetermined.
The same archive directory retains both complete transcripts, named
`universal-outlier-da4bd90b218b3531cb6774a0ba4c2afc6ed03e994a0da7c089ee7022592ddc32.log`
and `universal-outlier-built-f15f96f064c1920c013643ebae43b2c1685ed349d73f9745b5055fecca7c05df.log`.

```sh
npm run build:pages
node tools/web/probe-viewer-transitions.js --built --samples
node tools/web/probe-viewer-transitions.js --built --only=universal --samples
node tools/web/measure-viewer.js --built --all-presets
```

## December 2 Pages build and browser measurements

The full Node suite passed 2,443 tests in two workers. Its TAP log is in
`audit-results/dec02-repository/dec02-final-suite.log`, SHA-256
`73bb850e27d43d0f30af2ec7f6ba05e3abae288eaf5bc72ca0db734f859ecc80`.
`npm run verify:full` reproduced the construction counts up to
2,106,382,126 pieces. The assembly-index check reproduced all 1,948 lock
targets on Universal and 2,520 on the simulator. The same directory holds
`dec02-verify.log` and `dec02-settled-assembly.log`. Running
`node tools/diagnostics/verify-exposed-defenses.js` checked 15,550 exposed
squares in 56 templates and replayed all 139 saved register witnesses.
The SHA-256 of the full JSON in `audit-results/exposed-squares/` is
`efc003b0884f155ca4c76609de717e4d8848728184571d0dc753d112a373776c`.

The final Pages artifact contained 995 files. Its SHA-256 over sorted relative
paths and file hashes was
`0f458f2b4cb32e583f9abbc0f1ec4d47163e90dabb785afab9c2d86528b8e8f0`.
Chrome 158.0.8127.88 exercised all six published pages and 13 march
collections. One fresh profile measured transfer and first-move latency on
each of the ten presets. The march probes timed one physical interception
and cold confinement setup on three machines. The local archive includes
those logs, the Node replay, seven attachment samples per tested preset
and version, and hashes of the original log files.

`audit-results/dec02-repository/pages-viewer-221a0bfef5f00f9cd9757ef7ee237f7f814ba628a9ee42c2e9afeacbd87b9a92.json`

The archive filename includes the SHA-256 of its bytes. Run the following
commands from the repository root to reproduce the measurements on the current
checkout. [Results and conditions](lazy-generation.md#main-viewer-download)

```sh
npm ci --ignore-scripts
npm run build:pages
node tools/web/check-browser-guis.js --built
node tools/web/measure-viewer.js --built --all-presets
node tools/diagnostics/benchmark-march-bishop.js
node tools/diagnostics/benchmark-march-bishop.js --browser --built
node tools/diagnostics/benchmark-march-setup.js --built
```

## Viewer ray queries on the ten presets

The December 2 comparison used the tracked state queen, three register
queens and six component centres in each original starting position. It
tested both a 37-square move segment and a segment one placement chunk
long in all eight slider directions. The original and current stores
returned identical first blockers in all 1,600 queries. The local JSON
records every segment, first blocker, runtime fingerprint and timing sample.
Its filename includes the SHA-256.

`audit-results/viewer-rays-dec02-3793bea626f5a1fa5624281d0fb61fc69d05dc3b5e67ac25960516f88b467348.json`

Run `node .tmp/viewer-20261202-rays.mjs` with the retained comparison
module `.tmp/viewer-20261202-store-old.mjs` to repeat these queries.
The portable regressions run with `node --test test/chess/position-store.js test/ui/ui-interactions.js`.
[Timing and coverage](lazy-generation.md#browser-queries)

A second test compared the sparse ray query with a square-by-square walk on
3,840 seeded segments across the same ten presets. It included component
placements, chunk edges, pipe anchors, simulated captures and replacement
pieces. The walk made 105,941 point reads and matched the first blocker or
empty result on every segment.
There were 3,167 blocked rays, including 1,570 whose first blocker lay beyond
eight squares, and 673 empty rays. To repeat, copy `dec02-ray-oracle.mjs`
from `audit-results/dec02-repository/` to `.tmp/` and run it with Node.
The per-preset counts in `dec02-ray-oracle.log` in that evidence directory
have SHA-256 `ec58a01a05cca14c8218eedf526f868a4447433c7bc2ce703b3ef7b64ac7ea06`.

The December 9 comparison retained 160 ray queries per preset and checked
an additional 768 seeded segments per preset, including sparse removals and
replacement knights. The independent square walk used the previous store's
point lookup for 212,987 reads. Of 7,680 segments, 6,318 had blockers,
including 3,244 beyond the first eight squares. All first hits and all
1,362 empty results matched. Universal had 603 blocked and 165 empty
segments. The Simulator had 614 blocked and 154 empty segments. A separate
test read the actual compact Pages manifests, verified chunk data and
per-chunk origin bounds from a local build. Its 384 rays per large preset
included 37-square segments and segments spanning one or three placement
chunks. The previous canonical store matched every hit (332 on Universal,
335 on the Simulator) and every empty result (52 and 49 respectively).

The two large-machine playback runs checked 4,096 physical main-line plies
each, timing the programmed preview and the move separately. Universal
visited 35 distinct states. The Simulator visited six and chose two
iterations at its WHITE input. The first equivalent recorded edge was
used on both machines. Neither reached a terminal or BLACK input in this
window. Node 22.14.0 on Windows ran under concurrent test load.

The local scripts and baseline store are in
`audit-results/dec09-position-rays/`. Copy its five `.mjs` files to `.tmp/`
and run the commands below from the repository root.

```sh
node .tmp/dec09-ray-oracle.mjs
node .tmp/dec09-resident-ray-compare.mjs
node .tmp/dec09-large-playback.mjs
npm run build:pages
node .tmp/dec09-published-ray-comparison.mjs
node --test test/chess/position-store.js test/chess/exterior-move-rays.js
```

The per-preset oracle inventory is `dec09-position-rays/oracle.log`
under `audit-results/`, SHA-256 `3266783fe3f2b3e52853b25822175618edd03932e0cabbe7883abced9475555b`.
The same directory contains `published-rays.log`, SHA-256
`e3d52fe068017018e6c0306999423027ae3a02f2e13317c21eb07919ff072e14`.
The alternating geometry measurements are in
`audit-results/viewer-resident-rays-dec09-7fa9e8d0701727d907a3352a21f282598fd18a59c69f2ff1aac5c98fe2d748b5.json`.
The playback timings and matching physical move digests from both runs are in
`audit-results/large-playback-dec09-6c4a9425f20dec630b6111f1a1a594703aca0890b7c0cccbf5cfa514ce6aa7dc.json`
and `audit-results/large-playback-dec09-022e455eb53acd40a515b403b02975e9493a617b7aa40d6d0c4eb1472930392e.json`.
Each JSON filename contains its SHA-256. [Measured latency](lazy-generation.md#browser-queries)

## Opening register relays

### December 2 preset and release checks

The 67 stock-preset relay games ran on Node 22.14.0. Their 6,225
physical plies, candidate registers, local attacks and final positions
are in `audit-results/victory-march/opening-relays/` under the runtime
hash in each index entry. The checked index is
`audit-results/dec02-repository/opening-relays-6c84ce03ac9622a2990554cbb63ce9ddd18b07f4aae5c06a176e14222450898d.json`.
The filename includes its SHA-256. [Presets, command lines and bounds](march-opening-relays.md#register-raids-on-the-ten-viewer-presets)

The final responder replayed all 67 games under runtime SHA-256
`41ec12b8a9af51d0f787ae84942842f54c104adf1f8d919f56e864db71241f24`.
All candidate inventories, selected actions, physical moves, activations,
clocks and endings matched the initial collection. The 20 final main-line
histories also matched. The comparison lists the two evidence paths for
each raid and the main-line digests in
`audit-results/dec02-repository/settled-replays-7f7207928dce5401a858801406c34b8d20c79d11265630e029e849c53f2d8b2d.json`.

The final capture-first and pawn-first release campaigns used the 895
shipped seeds and runtime `2810341191469f1212ea20e07cbe9e9816ee1664707bc3931e472ae6c45ce96b`.
All 895 capture-first and 102 pawn-first branches reached the requested
continuation bound after 10,740 and 2,448 physical plies respectively.
Each index in `audit-results/victory-march/counterplay/releases/` names
the full trace for each seed. The SHA-256 values below are also the
filenames of the final and preceding JSON indices.

| Policy | Final index | Preceding index |
| --- | --- | --- |
| Capture first | `7a9d82cf47d8c2101018a8ccad5180db3dc8c419c67ee819fded0642e8141976` | `9079950f4e652c7c670a0779bcaf930937243cba818e318be19e6e595cf648f7` |
| Pawn first | `68d2de18ed2d91a54d27c656fcbffae8a60ecef7c8fb6e2ef9e0f0296058bc2f` | `cd9ba5e7683583111789014ad09a1b04829a4aa53417fd26e0befce4bb511c79` |

The preceding runtime was `fde951557e29896ffb6e659820e7b374d701b4aee7dce1b1e8f59d1a40bd25a6`.
All 997 paired reports matched in every field apart from the runtime
fingerprint. The full comparisons, named `dec02-prefix-comparison-<sha256>.json`
in the same directory, have digests `e8e104252a2365034ecf04d4a2e775949f060568823833a580956b1171daa7c3`
and `bae1a2c2f884128d1b69b8668880addb91b6ecf806767011e4522f9ab1c6c56a`
respectively. [Counts by component and release scope](march-component-escapes.md#coverage-by-component-and-release-interior)

```sh
node tools/march/probes/probe-march-release-counterplay.js --cases=all --policy=capture --depth=4 --tail=2
node tools/march/probes/probe-march-release-counterplay.js --cases=pockets --policy=pawns --depth=8 --tail=4
```

The main-line comparison used two input and branch-order profiles on all
ten presets, with up to 1,200 plies per profile. It checked the complete
sparse position after each of 19,590 plies against trusted playback,
repeated 145 moves after Undo, and restored every starting position.
Six runs captured a king and fourteen reached the ply limit. The move
digests also matched the preceding implementation in every run.
Node version, per-preset plies, input counts, register values and hashes are
in `audit-results/dec02-repository/mainline-2cb2f4229e4a1444d98d671ad1d5c5f477e0375c1a89eb5a899c531bb1ae4e57.json`.
To repeat with the local runner, copy `dec02-mainline.mjs` from that
directory to `.tmp/` and run `node .tmp/dec02-mainline.mjs`.

### Original six boards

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

## Starting HALT clock raids

The [sixteen games from four clock marks](march-halt-chambers.md#returning-to-the-starting-halt-clock)
ran on Windows x64, Node 22.14.0. The final clock source SHA-256 was
`75936b32af8808bb77417f2230d72dc01613e1a576f460a46729d6e61c9ce847`.
The probe dependency fingerprint was
`7d05cf305f5658b6bc22237b9eabf221f09cd9eec487de800acba227e906081e`.
Full sources, inputs, and records are in ignored
`audit-results/dec09-followup-deviations/clock-verified/node_modules/runtime/`.
The enclosing archive's `starting-halt-583ff1f4bcbf0f103c644e9efd2f2c65120cb3c54f1b6d47a31c23cda3f92592.json`
uses its SHA-256 as its filename. It pairs each verified record with the
preceding implementation and identifies the played clearance ply. Every
candidate list and physical history matched across those final two versions.
The three earlier failures ended in White king captures at plies 331
(eight-state, one ply before the fork), 369 (eight-state, three plies)
and 131 (three-state, three plies, R2).

From the frozen runtime directory these commands reproduce all 16 games.
The arguments select the program, main-line plies and zero-based register.
The tracked generated-machine command reproduces the eight-state opening
from a fresh checkout.

```powershell
node audit-results/dec09-followup-deviations/start-halt.mjs original/1/0 original/3/0 original/5/0 original/7/0
foreach ($ply in 1,3,5,7) {node audit-results/dec09-followup-deviations/start-halt.mjs "short/$ply/0" "short/$ply/1" "short/$ply/2"}
node tools/diagnostics/probe-generated-machines.js distant 192 193
```

## December 9 deviation replays

The ten [White-departure inventories](white-deviations.md#two-successive-state-queen-departures)
and both [compact release-frontier probes](release-frontier-probes.md#second-replies-from-the-compact-local-frontier)
ran on Windows x64, Node 22.14.0. Their source and complete traces are in
ignored `audit-results/dec09-followup-deviations/node_modules/runtime/`.
The comparison index in the enclosing archive has SHA-256
`b7bf1aeb36eb07e7cbef6340ff37e86acd9a2cfa0861eec9eb6ba559fc08bc80`.
It identifies both generations of every report, the dependency fingerprints,
the counts by preset and pocket, and representative one-turn releases.
All 12,970 White-departure decisions and all 5,794 Black/White rounds in
the two-ply-fork release continuations matched their saved moves. The
new release files also retain the individual 36 first-turn endpoints.
From the project directory, rerun the ten-preset departure command
[above](#joint-interiors-and-state-queen-departures) and the two release commands below.

```powershell
node tools/diagnostics/probe-release-frontiers.js --source=state_blocks/jz.txt --report=compact --fork=2 --turns=18
node tools/diagnostics/probe-release-frontiers.js --source=state_blocks/black_input_gate.txt --report=compact --fork=2 --turns=18
```

The same archive's `integrated/node_modules/runtime/` contains the separate
rerun of all 34 full frontier representatives and the assembled input prompt.
The [four full probe commands and prompt control](#before-the-victory-march)
reproduced 9,926 releases, two local input stops, and the 317-ply game.
Every move, candidate count and stop in the saved continuations matched.
The full comparison index has SHA-256
`16e2763dfcc9a8766174d7d51aa91da1995cbc43b13c77a098470074e19ea6c7`.
It identifies the current five records, the 37 earlier records, and the
outcomes of all 120 first turns that closed before a second fork.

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

## BLACK-input departures on S and on the return

The repeated-input and JB-barrier machines start with registers (11, 2, 5).
From the repository root, run each command with both `clock` and `bare`,
and with both `--setup=repeat` and `--setup=barrier`.

```sh
node tools/diagnostics/probe-black-input-replies.js clock 280 --setup=repeat --finish
node tools/diagnostics/probe-black-input-replies.js clock 280 --setup=repeat --s-squares --finish
node tools/diagnostics/probe-black-input-replies.js clock 300 --setup=repeat --return --finish
```

All full reports are content-addressed under `audit-results/black-input-variations/traces/`.
Each report identifies its machine, root history, candidates, White replies,
clock readings and endpoints. The original 95-file frozen runners are under
`runtime/node_modules/<runtime>/` in the same archive. The prompt and S sweeps used
`23150c7ef7eed24714a05befd3e83afcaab70feb9711a86fbb461c34f225a71d`,
source inventory `85bce8e5de29ec4c0811ecfd667df038781bd5efae4514d9c2de6c9444cfc384`.
The return sweep used `1575167a48287e537d0f8e9da4f1dc6a7d71c3ef1e7568c75beed181be4b9b09`,
source inventory `c112d908f8d52c79a7e2ad76fcd3b2018be215b09809f7622253eb6c65da8eb2`.
These runs used Node 22.14.0 on Windows x64 with an Intel Core i7-1370P.
[Results, physical examples and bounds](release-frontier-probes.md#repeated-input-reserved-squares-and-the-return-to-r1)

The comparison index `index-49bfe43b82d634de62dc4d3671a499a9c7a3a61d84cbb47787d21e69421aef84.json`
records all twelve trace hashes, per-pocket outcomes, physical ply counts and
overlap between inventories. For the independent 444 accepted games, use
`accepted/index-bdba8ad8e97dedde69e04a3c0b06d4c5ad0c45d3bbd063f46119c40e1a118f9c.json`.
From the snapshot `1078ddd554ebe734973e9ec0c9a0bd030304f6ff005c4667e5815ff159e99906`,
run `node .tmp/check-accepted-s-games.mjs <input>` for each input hash in that index.
All four resulting files matched the working-checkout replay byte for byte.
The same snapshot, source inventory
`9c6136d5402f4290cf6c99dbfc6ceede56e5ecc04f1e63405d39a0f4d17469f8`,
also repeated all twelve deviation inventories after the lock-pawn safety
change. Every opening, reply, physical move, clock and outcome matched across
196,412 post-fork plies. The paired trace hashes are in
`index-4e8b09630ca650829803e9d7941dbfecca556b117d3db96836da535d8a5c2977.json`.

After the march began protecting pieces that screen White's king, all twelve
input traces were independently replayed. Each board contained one White
king. Across 98,436 Black moves and 97,068 nonterminal White moves, no
completed move left that king under attack. The other 908 White moves ended
the game by capturing a Black king. The scan checked every capture and
clock, including at the control leaves.

The responder also recomputed the longest winning line from each
original local pocket or register category in each inventory. All 98 games
reproduced the same White decisions, captures, clocks and king wins across
23,792 plies. After the 98/99-ply clock handling, king-safety changes and
exterior route pruning, the four responder replays and four physical scans
reproduced the previous eight reports byte for byte. The final 96-file
runtime is `3565a43ecdc89bff6be1b5ee61cde1c78d6acd76bf98f615674da5bba17e4993`,
source inventory `184c8c61606f79d4a58c31094bc45e74ee60b911bd953abb1cf7dd20267cec4c`.
The final index is
`checks/screened-8f1b92184e73214f4359a86c7b3886017d9b039914f5c72d5ad705eb4c74b5c4.json`.
The preceding pin and screening comparisons are retained in the same
directory under index hashes `43acfb3bcfc926181e693970d81f19822b1664d87dcce7ad7f93845076c9b045`
and `f1626573f836497a6783b221d5e921955b9d10a6c573eade2fd6887b76db4926`.
Copy the archived `checks/scan-input-ply-threats.mjs` and
`checks/replay-input-representatives.mjs` into the snapshot's `.tmp/`.
From the checkout, run each script with the arguments `repeat clock`,
`repeat bare`, `barrier clock` and `barrier bare` against the saved traces.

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

## Switches between HALT chambers

Both collectors ran on Windows x64 with Node 22.14.0 and an Intel Core i7-1370P. Each trace filename ends in its SHA-256. The runnable source snapshots under each collection's `runtime/node_modules/<runtime>/` include the input material. Full files stay in ignored storage. [Per-chamber counts, openings and examples](march-halt-chambers.md)

The 24 chamber trees live under `audit-results/victory-march/halt-chamber-switches/2a9b9b18ff873a78bc572c1827a0097be25e2c95a4bf51ae14b5d5f5b972ea53/`. The index SHA-256 is `bc4b1516a899d364f592320aa2a11c18d637f7694a191ddb2741798e2633cd49`. The 90-file source inventory has SHA-256 `3ac11ea874ef90ef956965bdc95f7b61c6e121cfda560f5396aec8dc9d23a5ca`. The records store the full physical preparation, board fingerprint, parent of each fork, native Black move, programmed White response and both clocks. Black can use any HALT cap on every turn until White physically captures a king. The bound was eight Black turns and 12,000 expanded nodes per root.

```sh
node tools/march/probes/probe-halt-chamber-switches.js
node tools/march/probes/probe-halt-chamber-switches.js --earlier=1 2-0-bare-rook 2-1-clock-shuttle 3-0-clock-rook 3-2-bare-shuttle
```

The clocked and bare shards ran concurrently in approximately 175 and 141 seconds respectively. Independent working-tree replays of the clocked two-HALT right-hand rook preparation and the earlier unclocked three-HALT right-hand shuttle reproduced all 1,950 Black/White pairs byte for byte. Their trace SHA-256 values are `712d1514beba2e5c10d088e54ccf2abf583568c40a589d48ed825b1ddd31f08f` and `c4881cafcbc29c359b9ad9548a450780545fe47a5c45996f14d8f89aa8f78a2b`.

The separate control `node tools/march/probes/probe-halt-chamber.js --check-review` also reproduced all 84 selectable single-chamber endings in the existing six review games. Its full report is `audit-results/victory-march/halt-clock/93c4c8c3aa4e2c0fddf43d7208ebcda8de98da4f3822cf5a37ea9c40982166b4.json`.

The two-gate trees are in `audit-results/victory-march/halt-gate-switches/ae90c6d9c89010b7b29fc242bdae9b004d9a4a4e5e34ebd4c06f0ee6a1d57bc3/`. The index SHA-256 is `c8909c14d4133f6d257efdcb74a4fc4c8ecf580d3538f4e5b7dbf3a7583d481a`, and the 99-file runtime inventory has SHA-256 `3b62657b75afeb0f5172ba2d5e0b79f5b58e83e1465821f7f4cd04e192001e3f`. Each of the four traces includes all eligible first and second moves at the corresponding root, every actual White response, both clock values and the 13 or 14 selected longer lines. Run `node tools/march/probes/probe-halt-gate-switches.js` for both gallery boards. An optional positional game name, `two-halts-left` or `two-halts-right`, selects one.

After the check-evasion repair, a replay inspected each position immediately after Black moved and before White could respond. It found zero direct attacks on a White king over 2,288 chamber preparation plies by Black, 15,026 Black tree moves, 296 gate preparation plies by Black, 3,972 Black gate-tree moves and 980 Black moves in longer gate lines. The `audit-results/victory-march/halt-check-evasion/` directory contains report SHA-256 `b1ae8cc8fb686f25827ca223aa82fd9d94c3812d59060a28107f2755675dbc51` and its runner. Copy the runner into `.tmp/` and run `node .tmp/scan-final-halt-threat.mjs` to repeat the physical check.

The complementary replay checks the actual board after White moves. It found zero winning Black replies on 2,312 chamber preparation moves, 2,344 nonterminal chamber-tree moves, 300 gate preparation moves, 3,972 gate-tree moves and 926 nonterminal longer gate moves. The remaining 12,736 White moves in the two trees and longer lines captured a Black king. The same directory contains report SHA-256 `585cde8b410775a2955b963a9e38faac9e24b587b005b1000a61e4159e4191a3` and the runner. Copy it into `.tmp/` and run `node .tmp/check-halt-after-white-kings.mjs` against the frozen chamber and gate traces.

The opening control used the original two- and three-HALT machine definitions for every initial register branch, with the clock enabled and disabled. It reconstructed each unedited starting board, played White's first programmed move and enumerated the local HALT actors with `localBlackReplies`. Across ten boards all 26 native replies were king steps. None threatened a White king or allowed White an immediate king capture. After the viewer played White's programmed response, no Black actor could capture any White king. Report `early-f079c9dd01707f6143a4a92c4fbc0b10755eb1f7eee8a0237df869e8c1aafd44.json` and its runner are in `audit-results/victory-march/halt-check-evasion/`. Copy the runner into `.tmp/` and run `node .tmp/check-early-halt-deviations.mjs`.

## Viewer check after the kingless lock-pawn safety change

The build that introduced direct rook-check evasion, three fresh Chromium timing profiles and 19 passing GUI checks are under `audit-results/victory-march/kingless-clock-viewer/`. The index SHA-256 is `8b71410ca677e3003c3890486196b68aa48ac73275bbc7d3cf3465b8e5943429`. It records matching source and built hashes for the four changed modules. The preceding milestone-only build is retained under index `28f8226839d5c32fa111c2d5c76084ddd3d5aba3b68807c1d246353474060611`. Reproduce the browser measurements with `npm run build:pages`, `node tools/web/measure-viewer.js --built --all-presets` and `node tools/web/check-browser-guis.js --built`. [Measurement conditions and results](lazy-generation.md#main-viewer-download)

On November 30, the Pages build with the clock deadline and exterior pin corrections passed all 19 Chromium checks. Its timing and validation index is `audit-results/black-input-variations/measurements/30e3d08afd79c1420b3d95c6f6470b3bbdf089ead3923791daaa6d33747cfffe.json`. It contains the build and suite log hashes, matching source and built hashes for all eight changed live modules, the two browser transfer logs, hardware and the six raw Node timing sample hashes. The final full suite ran `npm test -- --test-concurrency=4` on Node 22.14.0, Windows x64, and passed all 2,436 tests. The large construction verification reproduced six exact positions and ten piece-count fixtures.

For the decision timings, replay BLACK-input trace `fcb94a339837acc49324deda85e5bae03d8ac32a2f174261d05663032bddb027`, branch 65. This is the clocked BLACK-to-JZDEC game against an R2 attack. Inside each frozen input runtime run `node .tmp/time-input-diversion.mjs fcb94a339837acc49324deda85e5bae03d8ac32a2f174261d05663032bddb027 65` in a fresh process. The input trace resides under `audit-results/black-input-prompt/` within each snapshot. The archived timing driver has SHA-256 `23b336bb2f0e2129f6298269bfc09f9e0c54ce3125a6151924b0b05100f11239`. Three runs per version used baseline `23150c7ef7eed24714a05befd3e83afcaab70feb9711a86fbb461c34f225a71d` and final `3565a43ecdc89bff6be1b5ee61cde1c78d6acd76bf98f615674da5bba17e4993` on the same Core i7-1370P. [Measured calculation times](lazy-generation.md#main-viewer-download)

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
`audit-results/victory-march/crossing-rook/18e09bbe1f3784de16d6ae65285ecbb96033c567e8d3184736baf7257ba07c3b.json`.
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

## Quiet register threats and the final unclocked lock

The frozen December 2 runs used Node 22.14.0 on Windows x64, with the
physical game library at SHA-256
`b94e3cbdfdb56d97977ba114075aba8d94589fc2fa300acd55a4b79a80d6c1a8`.
The 30 full quiet-deployment reports for the 15 positions and both clock
settings are under `audit-results/victory-march/king-screens/` in runtime
`ba8a0db82213543697a6a25a476d965b9768dcb219a11706de40ae592dd8509c`.
The complete inventory has SHA-256
`f05b457b9409a934d812dc2581075e06e620ecdd5e5203d4165ecf8633d5c90c`
(`index-<SHA-256>.json`). It records all openings, endpoints, clocks and
local move counts. The 48 corrected register-fork traces are in
`audit-results/victory-march/register-forks/18577229867f291b7de62d56bc8ef95df97d114d683aeed0800d4aa6af70c389/`.
The index SHA-256 is `322b486dc7b2976f56633b90c45c1f838ceaca7c0383672e84d3a911e6f57c7f`.
It pairs every corrected trace with its previous full evidence.

After repairing the final unclocked lock, all 48 register-fork games and
all 336 quiet-deployment games were repeated. Replacing only the recorded
runtime fingerprint reproduced the 78 full report files byte for byte.
The register-fork runtime was `b93011244bf02e531b6839298d711221144e948c1171fed2861904e661fee19c`
and the quiet-deployment runtime was `4d31e8d45ad6c5d4ea0606efba11f358154f100661aa5aa51f51c80f2a471907`.
Each directory is named for its runtime. The file pairs are in
`audit-results/victory-march/king-screens/clocked-halt-comparison-9f050a5b8fc328f620ae160ff24d6a52f92cb840f1d2eb6eb9f20a7c805875c0.json`.
The five changed runtime sources are in the same directory in
`runtime-on-fabde4c-1fe2fa6fe3b47eacde383c1e2aaa392d5da9e21b37a17d7f0b4466348bf481f0.zip`.
Overlay the archive on a checkout of `fabde4c` to recreate the frozen runtime.

An independent oracle compared the register's candidate stations and
threatened pieces against exhaustive integer-square scans of 160 small
boards. Across 3,572,160 station checks it matched all 30,443 candidates,
including 10,334 multiple threats. Its driver and result are archived in
`audit-results/victory-march/king-screens/` as `forkshield-oracle.mjs` and
`forkshield-oracle-e7e8ca70e4ec2fcf3f50a429dfb0c71a8ea27942dc3f598cc538bf4b23a2413d.json`.
Copy the driver to `.tmp/` before invoking it with Node.

All 29 unclocked surveys, including the ten initial missing-response
witnesses, are under `audit-results/victory-march/counterplay/`. The paired
index is `unclocked-halt-67bfafed328ab09f7f59626c6d15453781b7161376da741f42b66d41f5595c2f.json`.
It records runtime and source hashes, every root, and all local counts.
The earlier 180-wait survey used runtime
`5ddd81dc94feaae2528bc14dc63a62da1b8c670d8afa00bba64dc2239ed675cd`.
The two final surveys used
`2eacb841926f4d488bd047be56d01c9a717bb13e96ae54a8626bb02bce2b0675`.
[Results, scope and example games](march-quiet-threats.md)

```sh
node tools/march/probes/probe-march-register-forks.js
node tools/march/probes/probe-march-king-screens.js
node tools/march/probes/probe-march-king-screens.js --deadline
node tools/march/probes/probe-march-counterplay.js --game=unclocked-entrance,unclocked-exit --ply=stages --depth=2 --width=1 --tail=320 --offers=travellers
node tools/march/probes/probe-march-counterplay.js --game=unclocked-entrance --ply=87,91 --depth=1 --width=all --tail=320 --offers=travellers
node tools/march/probes/probe-march-counterplay.js --game=unclocked-exit --ply=95,99,103 --depth=1 --width=all --tail=320 --offers=travellers
node tools/march/probes/probe-march-recovery.js open-halt-port
```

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

## Third and fourth clock forks

Run `node tools/march/probes/probe-march-clock-forks.js --all-thirds` from the checkout. Optional game IDs select a subset. The 28 opening pairs are physical Black moves from the preceding second-reply inventory. The runner reconstructs White's replies, uses the same finite geometry for all later moves and checks whether Black can take a White king at each nonterminal boundary. The two-HALT root has no surviving opening in this selection. [Board and pocket counts](march-counterplay.md#third-and-fourth-attacks-after-a-clock-reset)

The eight content-addressed records are in `audit-results/victory-march/clock-third-replies/824176d34cc5fa03ef61ef6048d8013fdd9d4579b71b98545ecf92365261dc67/`. The index SHA-256 is `0dbf852786dc6d085c7ccd4bb0a6ca9ff34f88c86116477017762d0285e0bd14`. It gives source asset hashes and each trace filename. The two Windows x64 workers used Node v22.14.0 on an Intel Core i7-1370P and ran for 374.638 seconds. The matching source and inputs are in `.tmp/clock-thirds-frozen/node_modules/<runtime>/`. The records retain the placement of each local candidate, every played move, its quiet clock and the outcome.

The comparison against the previous frozen second-reply inventory reproduced all 2,017 third candidates and the 39 previously played physical replies. The placement-specific counts, representative fourth attacks and comparison results are under `summary-fe4c755d06aa07157ac72893b015e17de4115b2a71997e0a5c0750225e86b71f.json` in the same directory. Run its `summarize.mjs` with that directory as the argument, from the repository root, to verify the hashes and recompute the counts.

With the direct rook-check response, all eight root files repeated the entire earlier search, including the same replies, clocks, early endpoints and 56 long continuations. This repeat used frozen runtime `33d076f94e3a6fcfeeabe6fc29518ddd9904e27b570fc10b9604c87676947f4c` in the same `clock-third-replies/` archive. Its index SHA-256 is `b852ee252bd27e78c06f23daa81b6cf0ebdb3e5795f6ab3bfa7bf17beff37772` and the verified per-pocket summary has SHA-256 `a0226b527c1a6a69df37492c3ffcb9034bd0924d4af48b9c6225f74bed9f8c9c`.

Run `node tools/march/probes/probe-march-clock-forks.js --clock-limits` to repeat each first Black action on the same board with the pre-move clock set to 0, 90, 91, 92, 97 and 98. The Black move then updates the real clock. Capturing or pushing a pawn gives White a clock of zero. A quiet Black move gives White a clock of 1, 91, 92, 93, 98 or 99. Each branch plays one White response, checks the physical board and records any immediate capture of a White king.

The deadline-search repair finished all eight roots on frozen runtime `40fed05de38692ff9792f4bb3c1b9e2e7a5186b5fff41670430222770f384763`. The eight results under `audit-results/victory-march/clock-limits/<runtime>/` have index SHA-256 `206afb0a2ef6d0046bb5913f54f81a5e89cc2c6869050ac51795a5a7808900dd` and summary SHA-256 `da673e769ca6fe85183549b5c735d26429b33949ac22313af19c9fab7e6b6b41`. The two Node v22.14.0 workers on Windows x64 took 618.599 seconds under concurrent load. The 2,628 move pairs from seven completed roots of the direct-check matrix matched every field of the new results apart from the runtime fingerprint. The earlier four-state sweep was stopped after the slow deadline decision was isolated. The repaired sweep completed all 1,122 four-state move pairs. [Counts and endpoints](march-counterplay.md#clock-decisions-on-either-side-of-92)

The `time-comparison/` subdirectory contains the seven-root comparison, runners and logs under index SHA-256 `f736efc8e7c74ddd7f6e4e04c95e46779ce23d35f698489ba472d41d27fda681`. On the four-state witness, the same full White decision at clocks 98 and 99 took 151,634 and 137,261 ms before the repair, then 344 and 226 ms afterward. The ordinary 92 decision ran first in each process and took 1,552 and 1,213 ms. These are individual measurements under load. From the preceding screening-square snapshot or the repaired `.tmp/clock-limits-frozen/node_modules/<runtime>/` snapshot, run `node .tmp/one-hard-clock-deadline.mjs 91 97 98`. Its arguments are the clocks before Black's quiet bishop move.

Five physical boards from the retained clock-denial games had an ordinary quiet White continuation and no push from the outside or an opened wall. With White's clock conditioned to 99, the strict search found no safe reset in 149 ms in 20-state Collatz at ply 140, 39/35 ms in the kingless crossing at plies 54/88 and 139/88 ms in Nice 5 at plies 54/86. Their physical clocks were 5, 5/39 and 5/37 respectively. The probe kept the first such position per game and root, and allowed ten seconds per strict search. Other positions and machines can take longer. The runner `locate-physical-clock-denial.mjs` and its log are in `time-comparison/`. Run the copy in the repaired snapshot's `.tmp/` from the repository root to read the original denial traces.

The subsequent screening-square policy repeated the pre-Black clock of 92 on all eight roots. The 625 complete candidate records and outcomes and all 501 due-clock observations matched the earlier second-reply sweep. The records and verification runner are in `audit-results/victory-march/clock-first-replies/9c6683ec41089606dd0637b771fb41c49730912070bf6151d631834362fd639c/`. Its index SHA-256 is `81bf5355a5ccfb384f2ca19ab747952dccd780848d9b9bd89996655ecaa7c194`. The 112-file snapshot is in `.tmp/clock-forks-final-nov30/node_modules/<runtime>/`. Two Node v22.14.0 workers on Windows x64 took 179.469 seconds under concurrent load. To reproduce only this comparison, run `node tools/march/probes/clock-sweep-once.mjs <prior-second-reply-directory> <output-directory> <runtime> release-entrance release-exit reported-four-state-clock clock-gate kingless-crossing two-halts-right` there, using absolute directories and the prior runtime `f02b57ddce1740437c070c4ac194df2e3c7f296534b54bd44100fccbf60c30e0` from the second-reply archive.

### Edited king on the lock-pawn capture

On the stock kingless crossing the marching queen takes the original lock pawn on ply 195. The edited control adds a White king on `(3,82)` and a Black rook on `(5,82)` behind the screening queen on `(4,82)`. With no safe alternative check, capturing the pawn exposed the king. With the milestone protected, Black could still take the screening queen and threaten the king directly. The current responder protects the milestone, checks the alternate move and responds to the direct attack. If a Black knight on `(6,83)` guards the rook, a safe king step is available. The 16-Black-turn bound was enough to reach the same original lock pawn under all four tested continuations. The rook that stays put, the unguarded rook taking the screening queen and the knight-guarded rook all led to the lock pawn on ply 203. The rook retreat to `(5,83)` led to the pawn on ply 201.

From the corresponding `.tmp/clock-thirds-frozen/node_modules/<runtime>/` directory run `node .tmp/clock-pin-lines.mjs`. The runner and four-line results are also in `audit-results/victory-march/clock-edited-king/`. All three snapshots use the same runner, SHA-256 `650aaa8f23311f7cf7a35759108dcbf2573c7e9cf6f09619339e56e546a79b3b`.

| Physical policy | Runtime | Four-line result SHA-256 |
| --- | --- | --- |
| Before lock-pawn checks | `824176d34cc5fa03ef61ef6048d8013fdd9d4579b71b98545ecf92365261dc67` | `d985a26448825e68ea4fac0aa1a093de0b1cd30096d80dcbddaae63ed7956fd6` |
| Protected milestone | `6e1368598c9b969c54bdd6bf58c34703093d0a6c46d2eb02474412f68d97c407` | `6aac5009e863095bc0a470eecc917fd00d4efafadc3137026b0e6e748d60c701` |
| Protected milestone and king evasion | `33d076f94e3a6fcfeeabe6fc29518ddd9904e27b570fc10b9604c87676947f4c` | `c2e61c73c6d8b7c26b473d964f379656604ba8b6ea146a34f56d40151aca79f3` |

### Screening a White king during a quiet march

The `kingless-crossing` control at ply 192 adds a White king on `(3,183)` and a Black rook on `(5,183)`. The preceding policy moved the queen from `(4,183)` to `(4,82)`, allowing the rook to take the White king. The repaired continuation shifts a second White queen from `(1,185)` to `(2,185)`. Black takes the screening queen and the second queen recaptures the rook. White takes the original lock pawn on ply 199. The regression replays the losing move and the repaired continuation from the same position. Run `node --test test/march/safety/counterplay-probe.js` for this game and the 24 move checks across all eight king rays.

A one-reply study looked at the final 30 plies of `kingless-crossing`, `clock-gate` and `jzdec-bottom`. On each nonterminal White queen move, it tried adding a White king and a Black rook or bishop on opposite sides of the queen. Of 272 placements, 190 required occupied squares, 19 already had a king under attack and 23 left the recorded move safe or unavailable. On the remaining 40, the recorded move would give Black an immediate physical king capture. The screening-square responder chose a safe reply in 12/30 crossing positions and 2/5 on each HALT board. It reported a blocked route in the other 24. These positions require edited material. The full report for this responder is `8f71329661ae7fdb8e9ecbd60c7f280e5051bbe8528d17e49c167aecd6d614cf` under `audit-results/victory-march/edited-king-screens/`. To reproduce, copy that directory's driver `5fda0a5a73589da7e19cd82fb9c2fa7859dd9af15f32fa57f70a73a700846735.mjs` into `.tmp/` and run it there with Node from the checkout root. The report records the three source intervals, the test squares and each decision.

With the pin response available on frozen runtime `0aa73d4d61c936c737d0eeddf7685d3de11c9df2793be2875b50cc58b2189f40`, White found a safe physical reply on all 40 edited boards. The six-shard index is `55af872949f5252fd44ddfe9f0ced446612b4fc55dccfa4bb617343926bba91f` in the same directory. Each shard records the actual square and clock, the recorded move that exposed the king, the alternative reply and its calculation time. These are single White decisions. The guarded-bishop example in HALT can still obstruct a later move. [Pin and clock rules](victory-march.md#clock-reserves-after-a-wall-opens)

After pruning impossible solo routes, all 40 move choices and explanations matched the previous six shards. The final six-shard index is `e9f432adc4193556169f711f14d6dd4af82ae6fc8e55f3d3a458993775199f39`, under the same directory, for runtime `3565a43ecdc89bff6be1b5ee61cde1c78d6acd76bf98f615674da5bba17e4993`. Each trace names its content-addressed driver. Copy that driver to `.tmp/` and run it from the checkout root with the runtime identifier and a shard number from 0 through 5. The six files partition the same 40 edited boards by ordinal.

At ply 169 of the Small crossing, the stock traveller went from `(−47,195)` to `(3,195)` using 2,606 segment queries under both policies. Placing a White king on `(−47,196)` and a Black rook on `(−47,194)` pinned that traveller. Both policies captured the rook. The earlier one issued 1,203,116 segment queries, including 110 roof targets on each of 14 proposed clearance boards. The final policy issued 6,025 queries. The initial timing runs took 28.14 s and 0.434 s respectively. A second comparison ran each frozen policy in its own Node process during concurrent repository tests and took 335.15 s and 4.56 s. Counts matched on both runs. Node 22.14.0, Windows x64, Intel Core i7-1370P. The operation count, decision, timing samples and driver are archived in `edited-king-screens/measurements/index-0fdc17c608edfba995cf60e8707dd7f71d3df316f2df53629965ff0a0fcdad15.json` under `audit-results/victory-march/`. To reproduce, copy the indexed driver into `.tmp/` and pass the path from that directory to the frozen `src/strategy/white/white-strategy.js` under `audit-results/black-input-variations/runtime/node_modules/<runtime>/`.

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

## Local and register captures on consecutive Black turns

The assembled probe replays each source game, selects the root, computes Black's new capture inventory after White's actual reply and follows selected pairs through a longer game. These commands reproduce the three inventories. [Search bounds, roots and original pockets](march-mixed-captures.md)

```powershell
node tools/march/probes/probe-march-mixed-captures.js
node tools/march/probes/probe-march-mixed-captures.js --extend=16 reported-jzdec black-pipe-side collatz-20-jz-branch two-halts-right
node tools/march/probes/probe-march-mixed-captures.js --interceptions --extend=3
```

Traces are stored under `audit-results/victory-march/mixed-captures/<runtime>/` as `<game>-<SHA-256>.json`. They contain every first- and second-turn candidate, selection, physical move, clock, endpoint, and the input fingerprints. The run used Node 22.14.0 on Windows x64 with an Intel Core i7-1370P. The 112-file frozen sources for the original twelve roots and the four denser repeats are in `.tmp/mixed-captures-frozen/node_modules/<runtime>/`. Their runtimes are `74132b3ff969a2fb727e8286b9ab66044913a28a269f1524b343071f14fce9fd` and `879a9d21f066d5a14e30cf85c22700663c005c04e7da70127e651beb3028392e`. All four repeated sweeps and 32 overlapping extended games matched. The interception run uses the frozen copy at `.tmp/mixed-interceptions-frozen/node_modules/source/` with runtime `3e5ff760405aa789368db7cc2ba24d78b77c3d6adaa528b2ae09eb8236e36cb8`.

The combined 37-root inventory is `index-58fbaa2b4e39f2dcede5a3224d4a22eecc588e2fa4cc9b97917785d0882d935a.json` in the campaign directory. It lists every retained root's trace hash, the four superseded narrow hashes, the search bounds in each trace, and the counts by pocket. With the lock-pawn safety check in place, the kingless crossing's 168 two-turn branches and six full games from ply 161 again matched every candidate, move, and clock. Its new trace SHA-256 is `2649ce8e3a9c82faec177b526c5587096713096526ee3a3a2b173c502af0a67b` and the comparison has SHA-256 `fa7b6c5482e76aec78532c662617fa60cfcfb9d51bf847e513b66accc4aeea3e`. The corresponding frozen mixed-capture runtime is `f0d2da1794b799a1826c825c6686ccde49b0e3a265dfb0affc00cb4358a198d4`.

An independent replay reconstructed the last White decision in all 46 lock-pawn games. The updated live selector chose the same physical capture in each case, and every resulting board left Black without a capture of a White king. Its report SHA-256 is `a6ed03f423cfe49815212f9589e995777ed9b9ce965d2e3838296c158d7d6bb0`. Copy `verification/check-mixed-endpoints.mjs` from the campaign directory into `.tmp/` and pass the 37-root inventory hash to reproduce the check.

The scan of existing attacks at the start of White's turn is `pending-king-scan-24fed0a58798de8104e6dfa30745397d8e98acb5a16a9c43698d6044af949452.json` in the same directory. To reproduce it, copy `verification/check-mixed-pending-kings.mjs` into `.tmp/` and run `node .tmp/check-mixed-pending-kings.mjs`. It replays each physical move, verifies the occupant taken and the clock, and uses the live king-capture selector on the board before White's response. The file records the selector and checker hashes, root inventories, prefix counts and zero available captures across 50,239 boards.

Replay after White's move yielded 49,952 nonterminal boards across the same 37 roots after sharing move prefixes. Black had an immediate king capture on zero of them. The remaining 287 boards were terminal physical captures of a Black king. The checker also matched each of the 46 milestone captures to its original lock pawn and confirmed that all 10,798 two-turn cutoffs were still open. Report `after-white-king-scan-3430f1814bcfceeac5d9cb736609015a39e93da7e820178e587b5ba638c64c0e.json` records the input, source and checker hashes. Copy `verification/check-mixed-after-white-kings.mjs` into `.tmp/` and run `node .tmp/check-mixed-after-white-kings.mjs`.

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

### Exterior escort reunions and December counterplay

The December 2 runs used Node 22.14.0 on Windows x64, with a frozen copy of
the probe inputs and physical responder under
`.tmp/dec02-march-frozen/node_modules/campaign/`. Each full JSON filename in
`audit-results/victory-march/` includes the SHA-256 of its bytes.
Inventory `dec02-counterplay-b1c16a5fa884047038c600ba153ce255183f2e2327bc854dc890515071703565.json`
has the SHA-256 in its filename. It records the checker fingerprint, settings,
root, source game and path for all 95 reports. Three original failing seeds on each of
BLACK and JZDEC are retained under `local-pursuit/eaf74fe0136a8e5ffd604d7bde9fbc8bc6fe6303c71659b80c7e2f39215cc09f/`.
Representative failures are `d66b56d994690ff1d8832a2a711d8f6e49912e3acde6ddfcd65a216226a87d68`
and `7d6cc5fe2eb35cfd2f3c4db471cf033d030bb34718f1789844950bda6d33053d`.
[Counts by game and pocket](march-escort-reunions.md)

The subsequent kingless lock-pawn priority check affects a quiet escort
reunion only on a board without HALT. Rerunning all 16 kingless reports
matched the original candidate lists, selections, physical moves, clocks,
previews and all 83 endpoints. The paired-trace inventory is
`audit-results/victory-march/dec02-kingless-recheck-540e68a79e4057611d9730700afd000c96687d92b8e0b787c26f964cc7c40f1f.json`,
with the SHA-256 in its filename. The independent stock regression recorded
the reachable lock pawn on ply 231.

The two conditional release campaigns used the first seed in each of 31
templates. Their full indices and 62 witnesses are in
`audit-results/victory-march/counterplay/releases/`. The pawn-priority
index SHA-256 is `0d6ce139aa36b0b468e7ae4be888a7ba00c0ce3e7a984e922a3c24017b44e585`
and the capture-priority index SHA-256 is `06a72efdb46f3d879eba1d9cbc78bb80fd630a63d0686e9817b1e8669a29777f`.
Both used checker `57ba28cd6b0210d947d429d5258311e6c161e64acf88cbe136e30d451cda7d7d`
and the shipped activation inventory `311895d2bd2a0a1b3794d42f00898a56ae51fdf4fe9163943064648cc5655b08`.

Run these commands from the repository root.

```powershell
node tools/march/probes/probe-march-escort-reunions.js
node tools/march/probes/probe-march-release-counterplay.js --cases=representative --policy=pawns --depth=12 --tail=320
node tools/march/probes/probe-march-release-counterplay.js --cases=representative --policy=capture --depth=32 --tail=300
node tools/march/probes/probe-march-local-pursuit.js black-pipe-side 135,235 60 160 47,48,49,50,51,52,53,54
node tools/march/probes/probe-march-local-pursuit.js jz-pipe-side 135,235 60 200 47,48,49,50,51,52,53,54
node tools/march/probes/probe-march-local-pursuit.js collatz-13-exterior 133,237 60 200 47,48,49
node tools/march/probes/probe-march-local-pursuit.js three-register-logic 131,219 60 180 47,48,49
node tools/march/probes/probe-march-local-pursuit.js reported-jzdec 121,151 60 200 47,48,49
node tools/march/probes/probe-march-local-pursuit.js kingless-crossing 137,171 60 150 47,48,49
node tools/march/probes/probe-march-local-pursuit.js two-halts-left 143,169 52 128 47,48,49,50
node tools/march/probes/probe-march-register-lookahead.js --turns=27 black-input-bypass collatz-20-jz-branch three-register-lower number-9-register two-halts-left kingless-crossing
node tools/march/probes/probe-march-register-lookahead.js --turns=47 reported-four-state-clock reported-jzdec pair-exchange jz-bypass register-raid repeated-raids
node tools/march/probes/probe-march-counterplay.js --game=clock-gate,unclocked-exit,kingless-entrance --depth=2 --width=1 --tail=180 --radius=5 --offers=travellers
node tools/march/probes/probe-march-counterplay.js --game=halt-counterattack,open-exit,halt-exit --depth=2 --width=all --tail=130 --radius=3 --offers=travellers --first-count=8
node tools/march/probes/probe-march-counterplay.js --game=reported-four-state-clock --ply=227 --depth=3 --width=1 --tail=175 --radius=5 --offers=travellers
node tools/march/probes/probe-march-counterplay.js --game=number-9-register --ply=251 --depth=2 --width=all --first-offset=7 --first-count=10 --tail=185 --radius=6 --offers=travellers
node tools/march/probes/probe-march-counterplay.js --game=kingless-crossing --ply=179 --depth=2 --width=all --first-offset=6 --first-count=10 --tail=190 --radius=6 --offers=travellers
node tools/march/probes/probe-march-final-defenses.js pair-exchange two-halts-right
```
## Post-sacrifice continuations and additional joint searches

The [post-sacrifice and joint results](deviation-continuations.md) use Node
22.14.0. The full before/after White traces and 15 joint Black reports are
in `audit-results/deviation-continuations-20261202/{before,after,recheck,joint}/`.
Each filename contains the full SHA-256 of its contents. The same directory's
`index.json` has SHA-256
`4e768cfdbfe82f04824256e85c06715e027131d5fce464816fae42033f28d393`.
It identifies every preset's input, responder and result hashes, exact
stops, and each component's runtime, bounds and pending arrangement counts.
The White run after the wait fix used
`ee3ad2e9d112fa03018c76086cd900864a382c5a564330db6f79c5e80fd4554d`.
The earlier run already included physical rechecking of a due certified move
and exposed the four extra manual stops addressed by the wait fix.
After cancellation checks were added, responder
`0da0f87ab92ab36d9c1aeb0c32e53bd67552b581ca38537c342d0f4f70ba6e41`
reproduced every branch, reason, move and stop on all ten presets.
The geometry-cache replay matched all 4,080 decisions. Its full traces are indexed in `context/index-9ce37c4fd9e771a181c7c53d67643e246ef4d974a70c5d9b68ae4876ce549929.json` in the same archive.

On a fresh checkout, generate the input White departures and replay their
accepted sacrifices with the following commands. In an existing evidence
directory, pass the ten result files from the chosen departure run.

```powershell
$presets = (Get-ChildItem src/data/positions -Directory).Name
node tools/diagnostics/probe-white-queen-departures.js @presets
$departures = (Get-ChildItem audit-results/white-queen-departures/*.json).FullName
node tools/diagnostics/probe-sacrifice-continuations.js @departures
```

For joint Black runs, supply each component's source from the results table.
The following command reproduces the bottom-to-top gate. All 15 runs used
the same ordinary budgets and the filtered compiler only reports the selected
source.

```powershell
node tools/audits/compile-black-deviation-audit.js --joint-interiors --source state_blocks/gate_bottom_to_top.txt
```

## Generated and joint deviation samples

The full Node 22.14.0 evidence is in `audit-results/deviations-20261202/`.
The 240-record index has SHA-256
`18254976ae9153597e8015d83dfb668504e22480caa09320a59cf311367bcc00`.
It covers 224 generated machine/profile records, ten state-queen departure
reports, two sacrifice continuation reports and four joint reports for five
components. Each raw filename contains its full content hash.

| Collection | Runtime SHA-256 |
| --- | --- |
| Generated machines, initial sweep | `a807415a4bc7bde63be8f8f0d0f8f5505db9555fe334be84a655f9c6295c82c1` |
| Generated machines, escort fix | `0929a557371d57b81866da6d274ede4c492171f992faf2fcde4a5891d9f08b44` |
| State-queen departures | `6989cdb210c5e285405a06a9909a307e9140fde1f4e4ae17dff3b05d85b6ee04` |
| Post-sacrifice replies | `9c5bc5f296a53dea5ad342cac66585965582c2b55abb2787d1261f13494e9f3b` |
| Joint Black confinement | `510085e65a8c1e979863e2140f91c6015d6d5e8c6800bd9a168af206a71a7d97` |

After the escort fix, all 128 generated raid, distant, ambush and late-raid
records reproduced their definitions and entire runs, including their
candidate lists, moves, clocks and endpoints. The separate comparison index
in the same directory has SHA-256
`d4e1a15a4bca34c9152ecee2f84cc570047cf424c66f3b1fe469ffa1b4f80b16`.
The records retain their measured runtime identities. The joint runs used
geometry and flags SHA-256 `4bb9b105d787cf872e4d259799d137e2f54caa88f9fa7dc0b809c1ad34180777`.

The generated program checks use the following seed ranges, with both clock
settings in every range. The last two arguments of a range are its first
seed and exclusive upper bound. The line survey also supplies a ply limit.
[Generated program outcomes](generated-machine-checks.md#generated-seeds-144-through-191)

```powershell
node tools/diagnostics/probe-generated-machines.js line 144 192 4500
node tools/diagnostics/probe-generated-machines.js raid 144 160
node tools/diagnostics/probe-generated-machines.js distant 144 160
node tools/diagnostics/probe-generated-machines.js ambush 144 168
node tools/diagnostics/probe-generated-machines.js late-raid 144 152
$trace = Get-ChildItem audit-results/generated-machines -Recurse -Filter 'line-149-1-*.json' | Select-Object -First 1
node tools/diagnostics/benchmark-terminal-history.js $trace.FullName
```

For the [joint Black probes](deviation-continuations.md#alternating-local-attackers-in-the-input-clock-and-jz-blocks),
run the following source filters. Each run writes its selected component
counts to standard output. The two clock templates share the first filter.

```powershell
foreach ($source in 'fifty_move_rule_gate','black_input_gate.txt','state_blocks/jz.txt','transition_entrance_l_with_white_input') {
  node tools/audits/compile-black-deviation-audit.js --joint-interiors --source $source --max-plies 48 --max-nodes 160 --max-edges 3500 --max-frontier 6000
}
$presets = (Get-ChildItem src/data/positions -Directory).Name
node tools/diagnostics/probe-white-queen-departures.js @presets --plies=2,12,22,44,74,114,168,242,306,416 --ray-radius=7
```

Feed the two result files for Small BLACK and the clocked four-state machine
from the state-queen departure command into
`node tools/diagnostics/probe-sacrifice-continuations.js FILE1 FILE2`.

## Escort routes under sustained attacks

The [release-prefix sweeps](#counterplay-from-physical-release-positions)
use the same frozen source.

The [345 physical march games and pocket counts](march-pressure-results.md#escort-routes-under-sustained-attacks)
use the frozen responder and checker in
`audit-results/victory-march/escort-direction-final/source/node_modules/runtime/`. Run the reproduction commands from that directory.
The 165 original JSON records in the same archive's
`source/audit-results/victory-march/{local-pursuit,register-lookahead,register-batteries}/` contain the root, original placement,
available moves, selected attacks, physical plies, clocks and endpoints. The ordered path and SHA-256 index
is `audit-results/victory-march/escort-direction-final/evidence-index.json`,
SHA-256 `b614dc8b6ca8e991bc26126b4c777b936d41c1d7a126d2e9076ebedfb5508f83`.
All 28 commands completed on Windows x64, Node 22.14.0, Intel Core i7-1370P.

| Probe | Runtime SHA-256 | Attacking turns and subsequent wait limit |
| --- | --- | --- |
| Local pursuit | `0f68530dfa37a691b340a381e061efce76f28014265e9b6903c334b81a394d3b` | 42 + 220 or 240, or 64 + 255 |
| Register lookahead | `ad161cd9931a57cd4b1a81c93a7d5d834aaad8db90883bd8904d764ff8793895` | 32 + 260, radius four around the White move, one candidate per family plus up to two off-center candidates |
| Two-register preparations | `dba2874e98b3c556e2251b230cb09f3c5e256aafb0dc45c480099dc7fb8e4951` | 20 + 240, all 189 qualifying preparatory move and attack pairs across nine roots |

The lookahead and battery commands below run all their declared roots. The latter found no two-register preparation at the lower three-register root. The local runs use eight seeds per root. Each seed pursues an original local actor near the active band or the preceding move and can continue following it after White moves away.

```powershell
node tools/march/probes/probe-march-register-lookahead.js --turns=32
node tools/march/probes/probe-march-register-batteries.js --all
node tools/march/probes/probe-march-local-pursuit.js reported-jzdec 135,147,165 42 220 301,302,303,304,305,306,307,308
node tools/march/probes/probe-march-local-pursuit.js reported-four-state-clock 153,185,227 42 220 301,302,303,304,305,306,307,308
node tools/march/probes/probe-march-local-pursuit.js kingless-crossing 109,119 42 220 301,302,303,304,305,306,307,308
node tools/march/probes/probe-march-local-pursuit.js collatz-20-jz-branch 183,235 42 240 301,302,303,304,305,306,307,308
node tools/march/probes/probe-march-local-pursuit.js number-9-register 169,213,225 64 255 311,312,313,314,315,316,317,318
node tools/march/probes/probe-march-local-pursuit.js two-halts-right 111,149,177 64 255 311,312,313,314,315,316,317,318
node tools/march/probes/probe-march-local-pursuit.js black-input-bypass 31,135 64 255 311,312,313,314,315,316,317,318
```

The separate clock comparison uses `node tools/march/probes/probe-march-reset-priorities.js standard gates four` on the same frozen source. It samples the first distinct move of each capture, pawn or quiet group on each active line and deduplicates common prefixes within each collection. The runtime SHA-256 is `09ce39f134e0dc0661f92ae58bac40778c256f060e04385f0d1019b976baa9cf`. The original files are in the archive's `source/audit-results/victory-march/clock-priorities/`, named by these hashes.

| Collection | Game records | Sampled positions | Clock or priority failures | SHA-256 |
| --- | ---: | ---: | ---: | --- |
| Standard | 29 | 305 | 0 | `a123611ba0a3b8ca0e448974bd6f9d236cef8102e7f964549a6db9e7d1347c41` |
| Gates | 2 | 13 | 0 | `24c2f05352372e5ecfd56271ae84e925ae777583d21fa027f8eb175c22769e11` |
| Four-state | 16 | 141 | 0 | `0eca1af7d439496f7b5be9cc269ae1b4cb967f28b09763603344e3e13c521057` |

## Prepositioned registers and assembled boundaries

The December 2 supplement is in `audit-results/register-boundary-pressure-dec02/`.
It contains a frozen source tree, both versions of the assembled-guard
diagnostic, the seven conditional register setups, five machines' individual
boundary and pawn reports, and a replay of every retained register witness.
The collectors ran with Node 22.14.0 on Windows x64. The register runtime
fingerprint is `90d9153e14d505bc74bdd0e467c6c2a95d02cca69a6fcb5e4dfd2851313a2013`.
The templates SHA-256 is `39fe3379fe0b9a98920bc040af94a9708ed0c955709ba934081caeb382fe84e2`.
`register.json` has SHA-256 `8a57a9a8bc30dd1e35fb99e4e1241ff91d416d718d952119952be952180fae12`
and `replay.json` has SHA-256 `293c519c8ea70312234322a211f0bd8a7f57ec07938d31f333856c57d58174b8`.
The 30-file evidence inventory, `index.json`, has SHA-256
`1404e854788056d45c6183ec7f2114e06f2dec6c8ece181a7507b60ee97e5730`.
Its hashes include the original source-file manifest, old and corrected
assembled results, and `pocket-counts.json` with the register pawn origins
and assembled classifications by component and interior.

Run these commands from the archive directory to reproduce the collection and
its full witness checks.

```sh
node run-register.mjs
node replay.mjs
node run-boundary.mjs four-state-machine collatz collatz-false universal game-simulator
node count-origins.mjs
node index.mjs
```

In a fresh checkout, write the desired `initialQueens` into an ignored
options file using the component coordinates in the register results. This
example runs the BLACK-input gate with two prepositioned queens and one in
reserve using the ordinary limits. For the other rows substitute their
component source and queen coordinates.

```sh
node --input-type=module -e "import {mkdir,writeFile} from 'node:fs/promises'; await mkdir('.tmp',{recursive:true}); await writeFile('.tmp/register-start.json',JSON.stringify({initialQueens:[[45,41],[45,79]]}));"
node tools/audits/compile-register-queen-audit.js --source state_blocks/black_input_gate.txt --options-file .tmp/register-start.json --workers 1 --output .tmp/register-pressure.json
```

Both assembled collectors accept individual presets. Run each preset
separately so one machine's placements cannot stand in for another's.

```sh
node --input-type=module -e "import {verifyAssembledBoundaries} from './tools/audits/verify-assembled-boundaries.js'; import {verifyAssembledDeviations} from './tools/audits/verify-assembled-deviations.js'; for (const id of ['four-state-machine','collatz','collatz-false','universal','game-simulator']) console.log(id,(await verifyAssembledBoundaries({positionIds:[id]})).summary,(await verifyAssembledDeviations([id])).summary);"
```

The records give counts and examples for both analyses.
[Register attacks](register-queen-audit.md#prepositioned-register-attacks-december-2-2026)
· [Assembled checks](black-deviations.md#assembled-guard-and-boundary-checks-december-2-2026)

## Counterplay from physical release positions

The [release results](march-release-pressure.md) use Node 22.14.0 on Windows
x64. Run the commands from `audit-results/victory-march/escort-direction-final/source/node_modules/runtime/`.
The archive's `source/audit-results/victory-march/counterplay/releases/` contains the three
indexes and all 1,028 referenced witness files. Each filename is its content
SHA-256 plus `.json`. All three indexes have matching initial and final
runtime SHA-256 `426c2f409f8841c5d754678908a50cb747f05a5aae3806ee3e1d70293b743532`.
The 895 conditional release seeds have SHA-256
`311895d2bd2a0a1b3794d42f00898a56ae51fdf4fe9163943064648cc5655b08`.

| Index | SHA-256 |
| --- | --- |
| Every generated opening at one seed per template | `087b345a81e5d78bbcafade139f6880c5d9193fc13204b30a624917e981e30b9` |
| Pawn pressure at one seed per release scope | `96ff1b2f18717dcd0a5f011b47fdd505ef6141866a635b9300eaa10c06e6e2b4` |
| Capture pressure for 11 turns at every seed | `9ed80ebaab756ad7ef2547e33fd3b7032833b829b053a788991404011eafd6aa` |

The verified count file is
`audit-results/victory-march/escort-direction-final/release-counts-a7686350b8bcc1bcddf018f32a36eeb4d5d3c2f7c83cfc71dab07a0a0cb44a2f.json`.
It retains candidate and played counts by original attacker pocket for each
campaign separately, and matches each outcome to its recorded move list.
The physical examples in the report have witness filenames beginning with
`5b89544d` (right leaking pipe), `164e56c4` (JZDEC bottom),
`f961f933` (BLACK-input bottom), `c75f342d` (left WHITE-input entrance)
and `4f811130` (right WHITE-input entrance).

```sh
node tools/march/probes/probe-march-release-counterplay.js --cases=representative --width=all --depth=1 --tail=2
node tools/march/probes/probe-march-release-counterplay.js --cases=pockets --policy=pawns --depth=12 --tail=280
node tools/march/probes/probe-march-release-counterplay.js --cases=all --policy=capture --depth=11 --tail=0
```

## INC and JZ component starts on the two largest presets

The [48-root census and 32 terminal games](march-component-starts.md) used the stock Universal and Simulator manifests, templates and placement chunks on Windows x64, Node 22.14.0, Intel Core i7-1370P. The census includes 2,604 actual local Black departures and 41 matching main-line moves. The terminal games contain 7,692 post-prefix physical plies. Four further replays checked every programmed White move against its archived trace after exterior routing changed.

The local archive is `audit-results/victory-march/component-starts/`. The SHA-256 of `inc-jz-summary/index.json`, the ordered list of 51 relative paths and complete content hashes, is `a90121af284b06cf568fd63c118d314d3f308556f67865487f0d5d394bff4599`. It covers four first-reply inventories, 32 terminal JSON traces, two 6,000-ply scout inventories, the scout, batch, summary and profiler sources, four after-change full replay timings and profiling records. Each probe JSON stores the Node version, a source fingerprint collected when writing the record, its preset and physical prefix. Terminal traces also store the input choices, candidate inventory, played sequence, Black attacks and White roles, activation changes, clocks and outcome. The 32 terminal probes span several working-tree source revisions. The four final replay comparisons constrain the post-change behavior.

Use the [documented physical CLI and exact roots](march-component-starts.md#reproduction-and-limits) to generate fresh records. To regenerate the timing comparison from the saved evidence, copy `inc-jz-summary/profile.mjs` to `.tmp/dec09-march-component-profile.mjs` in the same checkout and run:

```powershell
node .tmp/dec09-march-component-profile.mjs "game-simulator_9_66014,23_66015,24_wait" 225
node .tmp/dec09-march-component-profile.mjs "universal_17_44938,-111315_44939,-111314_wait" 267
node .tmp/dec09-march-component-profile.mjs "game-simulator_9_66014,23_66015,24_wait" 0
```

The zero argument compares the entire recorded game and writes per-White-turn timings. Wall-clock measurements and their hashes depend on hardware, engine state and concurrent work.

## Late register attacks on the two largest presets

The [72 terminal games and 122 clock-deadline replies](march-opening-relays.md#late-register-attacks-on-the-universal-machine-and-halting-game-simulator) ran from the original viewer preset manifests, templates and placement chunks on Windows x64, Node 22.14.0, Intel Core i7-1370P. Their archive is `audit-results/victory-march/large-preset-late/`. The 12 immutable JSON records in its `source/audit-results/` contain the main-line prefixes, candidate inventories, selected moves, physical traces and clock values. The SHA-256 of their ordered path and digest list, `evidence-index.json`, is `6e863c71ccc16181bc69ede14c71d295a4d38f74a6fa27e8b84a0535ff8b66d5`.

| Probe | Frozen runtime SHA-256 | Original records |
| --- | --- | --- |
| Quiet register starts and continuation | `95b537a826130b41bb41499a0a31ce6d4686d8e16525b21a4eeeade1a110c35a` | Ten records in `quiet-register-starts/<runtime>/` |
| All contact replies at the four clock deadlines | `063a554583b9608d6a4752fa33c65cfdb89460ef90db636ba34d8ce4e80de6a1` | Two records in `victory-march/late-clock-gates/` |

Use the commands below from `source/node_modules/runtime/` in this archive, or from the checkout containing the same runtime. They write new replays under the working runtime's own `audit-results/`. Each original deadline record covers both roots. Its content SHA-256 is `83bf9a6370652a6832ffef08e062bf0e0ab124913777fb320a26e409a1e9910d` for Universal and `2727842f19cbec4f427f73f2d03123fc85e890467cee242483c2d352ea73baf1` for the Simulator.

```powershell
foreach ($preset in 'universal','game-simulator') {
  foreach ($ply in 239,479) {
    node --max-old-space-size=1536 tools/diagnostics/probe-quiet-register-starts.js $preset "--plies=$ply" --reply=ambush
  }
  foreach ($ply in 359,599) {
    node --max-old-space-size=1536 tools/diagnostics/probe-quiet-register-starts.js $preset "--plies=$ply" --reply=raid
  }
  node --max-old-space-size=1536 tools/diagnostics/probe-quiet-register-starts.js $preset --plies=497,597 --reply=raid
  node --max-old-space-size=1200 tools/diagnostics/probe-late-clock-gates.js $preset 497 597
}
```

The `large-preset-late`, `escort-direction-final` and preliminary `escort-direction-check` archives each keep their frozen code, tests, fixtures and inputs under `source/node_modules/runtime/`, which Node excludes from automatic test discovery. Their original evidence stays under `source/audit-results/`. The relocation preserved executable and fixture contents, including the release seeds. The relocated Universal deadline probe reproduced its recorded SHA-256.

### Register-first departures and HALT-clock timing

The six register openings and timing comparisons are archived under
`audit-results/victory-march/deep-clock-route/`. The SHA-256 of its
35-entry `index.json` is `2ad62860000adf97e115caba1bc7df3cbf399ad10c5ae1006419cd7a71680725`.
The alternating Node comparison verified 260 files in each frozen source under `source/node_modules/`. The three march sources in its baseline came from Git revision `f81455b9c488cf751fc8be8f15efb2092b43cc13`. The remaining files match byte for byte. Run `node --max-old-space-size=4096 .tmp/dec10-clock-pair.mjs` to repeat the paired measurement from the checkout. The packed Chrome baseline and final timing records have SHA-256 `a7b6119730ed93cc1b125c7440d9bf09c5991d36f25b2f2133509ca5a6307e62` and `521e843ab7f459c1b6ffa18658c769b6892f568f2b031323b7760924efb39b8f`. The paired Node record is `a01e7477ad3df8ce00483b263377aa00164df5006b8bedebed593bb7e6a6f601`.

### Later INC, JZ, JZDEC and post-input Simulator departures

The ignored directory `audit-results/victory-march/deep-local-starts/` holds the selection scripts, coordinates, input settings, pocket inventories and an index of the full physical records. Each indexed trace under `audit-results/victory-march/component-starts/` names its source fingerprint and content SHA-256. The Windows host ran Node 22.14.0 with other tests active. The index records fingerprints before and after each probe. During the original Universal 19,119 far game, the three-root Simulator BLACK-input inventory and its 239,343 far game, the working source changed before the final fingerprint was recorded. A frozen snapshot subsequently reproduced the entire three-root inventory. The final Pages build independently reproduced both games through physical king capture, matching all 87 programmed White moves in each. [Repeat evidence](#generated-seeds-192-through-207-and-viewer-history) · [First-reply counts, terminal games and timings](march-component-starts.md#departures-after-8611-to-23019-main-line-plies)

```sh
node tools/march/probes/probe-component-first-replies.js universal 8611,9511,19119 4 23 5
node tools/march/probes/probe-component-first-replies.js game-simulator 10911,16211,23019 4 23 5
node tools/march/probes/probe-component-first-replies.js game-simulator 7323,7327,7331 4 23 5
node tools/march/probes/probe-component-first-replies.js game-simulator 239339,239341,239343 1 23 5
node tools/march/probes/probe-march-component-starts.js universal 8611 238,19 235,22 raid 4 23 5 800
node tools/march/probes/probe-march-component-starts.js game-simulator 239339 143286,-94 143287,-93 raid 1 23 5 800
node tools/march/probes/probe-march-component-starts.js game-simulator 239343 143281,-109 143281,-110 far 1 23 5 800
```

For timing reproduction, copy the archived `new-forks-postinput-replay.mjs` to `.tmp/` and run it with Node against the indexed far game. Add `--profile=projected` to collect CPU samples at the register capture and HALT-clock escort. The archived `new-forks-browser.mjs`, also run from `.tmp/`, measures the packed site after `npm run build:pages`. It validates each move in batches and prepares the same main-line checkpoints as the viewer.

The SHA-256 of the 48-entry `deep-local-starts/index.json` is `e05543a00e18d846854ea0736e0685998b4abf2c12dd0b5e69e2259cbaf602b1`. Its packed Chrome 158.0.8127.108 report is `browser-49c65841441c7fb6518036d5fcdc9edfcebe7171e4275ac933810011e70f4cd8.json`. The built march module SHA-256 was `5745aa6f868d42c18c46f79ba2d405526a5ed08a16a26b7d14764ba68a3ebe34`. The stock trace spans 239,343 main-line plies and 174 further physical plies. [Browser decision times and transfers](march-component-starts.md#simulator-black-input-after-accepting-23)
