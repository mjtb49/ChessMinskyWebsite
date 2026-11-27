# Audit storage and reproduction

The repository contains compact review publications. Complete audit output,
search queues, checkpoints, runtime snapshots and verbose logs belong in
ignored `audit-results/` or `.tmp/`, never in a commit. This policy applies to
Git history as well as the working tree.

The [victory march replay collection](victory-march.md) contains 30 physical games on 11 machine definitions, up to 20 states. White captured a Black king in 28 games and the first transition bishop-lock pawn in both kingless games. The bound is 500 plies after the chosen Black deviation. Seven games include a local gate defender capturing an arriving queen. The larger-machine register challenges retain the waiting move used to identify White's intended ray, Black's actual interference, and White's reply.

Rebuild the current 30 games with `npm run probe:march -- --workers=6 --resume --publish`. The collector writes the full run to `.tmp/victory-march-games.json` and saves each case under `audit-results/victory-march/cases/`. To publish an already collected full run, use `node tools/march/evidence/publish-standard-games.js`. The publisher archives the exact source bytes under `audit-results/victory-march/<fullSha256>.json` and verifies that [the update](../src/data/march-current-games.json) reconstructs that SHA-256. Its `runtime` identifies the responder and its `referenceSha256` identifies the shared reference. Use `--only=<case-id>`, `--large` or `--quiet-gates` with the collector for a smaller local run.

On 2026-11-27 all 30 standard cases ran on Node 22.14.0 with responder fingerprint `93147b83ff4ca5afaf90379685d4989081638598f906166aa4951da7c79dc28c`. The 14,142-byte update has SHA-256 `fc239fce13af0a44662a5a1c3758eb4f9c392a75b40cfe8cff9bb97af33fdb6e` and changes 12 games relative to the shared reference. It reconstructs the full 1,228,033-byte run in `audit-results/victory-march/1833dede6d150c009e16f1b7f0929b7d54f2adf12e11c7d5fd6c505bd20e76ec.json`. All 30 histories match those before the JZDEC bottom rook correction, archived under SHA-256 `801d630c149c5c754df7ac978f1745fe431c948a106b4d6a03f43d77c6cd582d`.

The separate [register-offer probes](march-counterplay.md#register-offers-to-travelling-queens) record per-root counts, bounds, commands and hashes for 328 branches, including eight additional gallery roots. Full traces are in `audit-results/victory-march/counterplay/`.

The [reference library](../src/data/victory-march-games.json) supplies the original physical prefixes for register-capture trials, alternative interpositions and archived links. Its 177,930 bytes have SHA-256 `3c1470243a87df28095d4d57e657bf38bc430cbf6302bd9d08f2b39678437f7a`. It expands to 1,232,584 source bytes at `audit-results/victory-march/f67860bb5ff1ea4d87d18442a5257d8e0281a9d34b708af3908659723527c054.json`. The 24 clock continuations in that reference identify their recorded responder in `testedRuntime` and last reused ply in `resumedAfter`. To replay those clock continuations with today's responder, run `node tools/march/evidence/refresh-clock-march-games.js`. It writes a separate local comparison under `.tmp/clock-publication/`. The `--publish` option also saves its compact, hash-named copy in the local archive.

The reviewer offers seven bottom-corner register raids. Each uses its named game's physical prefix through the first bottom-wall activation. Reproduce the seven suffixes with `node tools/march/probes/probe-march-raid-branches.js --publish`. All seven continued to king capture within 260 plies. The 23,175-byte report has SHA-256 `bd060c7139dae08c23729de8e09053ed6cb7db9b9368d22951bb5ed5f165332e`. Its lossless move dictionary reconstructs the full physical record archived at `audit-results/victory-march/396193c4527d901330eb60429150aa9fe9e9da0c7ef4cb806ca640b499fbed93.json`. The report records the canonical base collection hash, responder fingerprint, collector digest and activation coordinates. `node tools/march/probes/probe-march-raid-branches.js --expand` reconstructs the complete games. `node tools/march/evidence/test-march-captures.js --raids --workers=4 --publish` plays the eligible simulated captures.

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

For sustained local resistance in the final HALT clock, run
`node tools/march/probes/probe-halt-clock-defenses.js --deviation=493 --seeds=96`.
This starts at the first physical HALT-lock breach, samples only legal original
local actors and a physical king wait, and records the entire continuation for
each seed. Seeds 1–96 all reached the five marked squares, exited through the
bottom pipe and captured a king within 22–74 further plies. The 125-White-turn
limit was never reached. The full 3,320-ply sample is saved under
`audit-results/victory-march/halt-clock/aaf31a1369d62e57c96f0e112cc06db5127ce9da1748dac774b6133bcab51197.json`
(Node 22.14.0, runtime `1058764f43704ce1d50713b715a781347fae0500792df1a833dc58d647d266e9`).
Use `--seed=N --seeds=1` to replay one variation.

The first reference also offers 48 sustained variations from deviation
189, using `--deviation=189 --seeds=48`. All 48 reached the king, in
22–56 plies apiece. The 1,614-ply sample is stored alongside the others
as `9889230bf412eb0384b8738a78aaf700acba2da5c9e464502bdcffcade5b53a0.json`.

The same probe with `--seeds=24` starts after previous releases in the
four-state HALT clock. All 72 games visited the five marked squares, left
through the bottom and captured the king. The two 497 prefixes reach the lock
on different plies and give identical continuations for each of the 24 seeds.
The archives below are in the same `halt-clock/` directory.

| `--deviation` | First HALT-lock capture | Continuation plies | Full sample SHA-256 |
| --- | ---: | ---: | --- |
| `497` | 555 | 26–54 | `33d86139c5226b7e5ab18f00928c88c74b2f9e1fe24584c5696d9f6f8d9340e2` |
| `497-register` | 533 | 26–54 | `a298c11088fb85c40f70959a899f08bbb4eba22a15305ec66aae70ca18c370f0` |
| `505-register` | 541 | 26–48 | `0255aadecf9f7dfec1c0b66105f95c1307a5e4609c68d0341dc3b314cfc42751` |

Two additional HALT-clock probes use deterministic Black replies. Both start
from a physical four-state lock breach, use Node 22.14.0 and store their full
move histories in `audit-results/victory-march/halt-clock/<sha256>.json`.
Reproduce a run with `node tools/march/probes/probe-halt-clock-defenses.js --deviation=189 --resist=upperFirst`
or `node tools/march/probes/probe-halt-clock-defenses.js --deviation=189 --cross-gates`.
The table gives the starting deviation and opening for each run.

| Four-state deviation | Opening | Replies evaluated | Sustained defense SHA-256 | Two-turn combinations | Two-turn defense SHA-256 |
| --- | --- | ---: | --- | ---: | --- |
| `189` | `upperFirst` | 476 | `98438bacf3b4ad013cac8c4980ca9bf3667d804664c3683bfe6e24f389264ca5` | 20 | `c3b55019a6a05ff771dc5a5b648a543e748eddf7fd305b3825edb690f3e23c25` |
| `493` | `lowerFirst` | 143 | `4b0fb612a9363cd45b89ec00eb1de57975cafd7df4e86a09cfb4adf3bdc07eb7` | 20 | `fe49de8a4377e99e897ff947b9ee9ad914d6096cb564e45bc10455b747050fd0` |
| `497` | `upperGuard` | 170 | `697d0be442ef5824c3395234d37c96c15614248f562e6b83ab75e3fdacc23d3f` | 8 | `85b7aa0865ea51865eb1234269e92010f5e5cc3ad04a6163b8869ebf8c5fcc96` |
| `497-register` | `centerFirst` | 213 | `90f6d870c885fa2eaae91f0c569a852666c77b376ea7729fc371d201afc3c63c` | 8 | `cbd67468bb6cf891917575ea4358448a6f9b855a7907bdea848f736b4d9b6ea7` |
| `505-register` | `lowerGuard` | 156 | `ec3d3f98bbf866679813fa1171ba367ade6531e7df62b93a3b5291b3a64180ec` | 12 | `bb714f735c7723868a2c0a7bf968b95b1c4fd1ce0dc2dae27258208bb82d6495` |

The sustained defender physically tried all available original local moves
and one remote king wait before choosing its move. After its specified
opening it preferred to delay White's next marked square, retain its bishops,
capture a queen, block the lane and move the opposite gate. The five chosen
lines took 16–31 White turns to reach the king. The two-turn probe branches
immediately after White captures a critical pawn in the upper or lower gate.
Black first moves the opposite guard pawn, switches the opposite bishop or
switches the central bishop, when legal. Next it chooses a bishop switch,
an alternate bishop move, a guard-pawn move or a king wait in the attacked
gate. The continuation takes each offered guard-pawn recapture and otherwise
waits with the king. All 68 combinations passed the five marked squares,
exited downward and ended in physical king capture within 42 White turns.
Each run allowed 100 White turns. Other multi-turn defenses remain open.

For the transition crossing rook, `node tools/march/probes/probe-march-crossing-rook.js --departures`
tests all original rook moves and a king wait along the unclocked approach.
Add `--clocked` for the other four-state crossing placement. `--publish` plays the four physical
rook challenges through king capture and updates the small reviewer suffixes.
The full moves, departure inventories and bounded multi-turn search results are
kept in `audit-results/victory-march/crossing-rook/`. These tests use the rook
in `transitions/crossing.txt`. The 6,646-byte reviewer supplement expands
against the four-state game library. All four complete physical branches are in
`665b792816cd558857da7a4c7819d3a9017bff9c0d5d4ed9ba3a60ab38d0415c.json`
in the crossing-rook archive.

At unclocked ply 209, the upper-band tree branches on every legal move by the
original rook and a physical king wait. Each child starts with the same board
and checked history as its siblings. All subsequent plies receive their own
checks, even if two different Black lines later reach the same position.
The search stops after a physical capture of the rook or a king, or when an
original queen of this crossing's lower band physically moves for the first
time. The depth and position limits count unfinished continuations separately.
Run `node tools/march/probes/probe-march-crossing-rook.js --start=209 --depth=7 --limit=10000`
or `node tools/march/probes/probe-march-crossing-rook.js --start=209 --depth=16 --limit=3000`.

The following searches used responder `39e9fd82624e4f684fac48927964b4db96e55978e53d0473abd04279c5edc3ab`. Every tested Black move received a valid White reply. For the clocked start, add `--clocked --start=243` to the probe command.

| Start | Black turns | Histories expanded | Rook moves | King waits | Rook captures | Open at depth | Full evidence SHA-256 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Unclocked, ply 209 | 5 | 50 | 345 | 50 | 245 | 101 | `6d9cda871c6d6a1cfdf07db149a25a610c6113670c5f2913ec50a6587aafad59` |
| Clocked, ply 243 | 5 | 79 | 518 | 79 | 354 | 165 | `83a95f8d7f89354749d6cb7ffa19ab1013a6443642aa1f8cc424ea8d49b8d05b` |
| Unclocked, ply 209 | 7 | 525 | 3,892 | 525 | 2,563 | 1,330 | `a405c3a521f03e7abb539cc4f96c72c0f3c0cb3ac06336cdc9b5631a701515dc` |

None of these three searches reached its node limit. Replaying the twelve earlier five-turn clocked obstructions retained all 60 scheduled Black moves. In each game White captured a king between plies 411 and 417 after Black switched to the physical king wait. The full games are in `0a742a6fd089747bd1ae6756c43de69a8b31c3ccc93809e99485e9c0552099df.json`.

The 16-turn search from unclocked ply 209 expanded 3,000 histories. It played
24,740 legal rook moves and 3,000 physical king waits. White had a valid reply
to all 27,740 moves. The tree closed 15,307 lines by rook capture and 2,707 by
the first physical move of a native in this crossing's lower band. It left
6,703 continuations at the depth limit and another 24 prefixes at the node
limit. The full result is `911daed607fd9198c1897b4a48c5a6921a3ffca06f2a763673bc08df022d5967.json`.

The 150 retained unclocked obstruction histories are in `17c2e621d0140fc7e70a32c9c4f2daef38108a0d7c1dd0924727cd7ba4d61348.json`. Under the same responder, 137 histories ended earlier in capture of the rook or king and 11 scheduled Black moves became illegal. The remaining two histories received valid White moves at their original stopping points. Both finished in physical king capture when Black continued waiting. The comparison is `42f2c493bd9128b6cf1d5e771028fb247ba2365c6e7ba834b0d16be4db95976d.json`. The two complete continuations are `ce7ca18763b0c4017208d3e6a387e09d97fb41967a1767fed435c063054dc294.json` and `f62ed6f302d1384d05c5fd21ef65d4e7a388c287b1be54ea54ef3f3b222834c8.json`. An individual scheduled line can be replayed with `--start=209 --line='[[23,23],[23,22],null]'`, where each pair is a local rook destination and `null` is the physical king wait.

## Crossing rook replies in the reviewer

The four reference games offer 396 physical moves by the original crossing
rook and 58 king waits. Every one received its prescribed White reply and
led to a physical Black king capture with the subsequent king shuttles.
The 14 full shards and per-game counts are indexed in
`audit-results/victory-march/crossing-rook/9c159ed74a8f4ff4cbbef3d8957717166ce8ca1a9c5ae72b667363f8b00a31a4.json`.
They used Node 22.14.0, physical source
`665b792816cd558857da7a4c7819d3a9017bff9c0d5d4ed9ba3a60ab38d0415c`
and responder `39e9fd82624e4f684fac48927964b4db96e55978e53d0473abd04279c5edc3ab`.
Run `node tools/march/evidence/check-march-local-replies.js rook 9c159ed74a8f4ff4cbbef3d8957717166ce8ca1a9c5ae72b667363f8b00a31a4`
to compare every first move with the GUI and legally replay all 25,518
continuation plies. Each individual branch allowed 180 Black turns.
To collect fresh games, run
`node tools/march/probes/probe-march-crossing-rook.js --review-choices=four-state-machine-ply-153-rook-patrol`.
The remaining reference IDs are `four-state-machine-ply-153-crossing-rook`,
`four-state-machine-fifty-ply-189-crossing-rook` and
`four-state-machine-ply-153-rook-escape`. The collector accepts
`--from` and `--count` to split a reference's choices.

The third crossing game retains its original Black rook when the lower wall
activates on ply 231. From that actual position, a complete four-Black-turn
tree expanded 88 physical histories, tested 679 rook moves and 88 king waits
and counted 393 rook captures. All 767 replies preserved the checked
invariants. There were 287 lines at the depth limit and none at the node
limit. Reproduce with
`node tools/march/probes/probe-march-crossing-rook.js --after-handoff --tree-only --depth=4 --limit=200`.
The full result is
`f75292e1b9096ebc3a9627f88517e3a244f50c179ad10346377431cdcf540d25.json`.

`node tools/march/probes/probe-march-crossing-rook.js --after-handoff --lines-only`
tests each of the seven initial rook moves and the king wait against five
subsequent rook routes. White took the rook and a king in all 40 games.
The full moves are in
`414c5b43cfe8e67596696631d5386ab96e2864d7ff211e58d9daf266227ce9ae.json`.
With `--after-handoff --late-attacks`, Black patrols until the queen leaves
the lower wall, takes a first bishop-lock pawn or enters HALT. It then attacks
one of the two lower corners. White took the rook and king in all six games.
A seventh Black rook patrolled continuously through the king capture on ply
297, making 33 consecutive moves. The seven full traces are in
`bfe2dd8b15422a07283d0b76cfc027407bf76d3f9b8cd30d3c609b6f1b895580.json`.
All three checks used the patrol source
`665b792816cd558857da7a4c7819d3a9017bff9c0d5d4ed9ba3a60ab38d0415c`
and responder `8ad0751cd58abc16b8a589982d84020813ec5124ef56b6d0f4f03d2a33a62c64`.
Both sets of complete games retain every physical move in the crossing-rook archive.

## Register-queen capture inventories

The standard capture report has SHA-256 `0ef916e297c5e0c9f04a2667424685cb63a3847062667caa678aca2b05977d39` (97,849 bytes). Across 1,197 trials White captured a king 1,136 times and the first lock pawn in the 61 kingless cases. The continuations took 6–334 plies. The 1,195 distinct input positions and capture settings include a three-register interception on ply 173 of the 20-state JZ entry. White sent replacements through an already open diagonal after both early visitors were lost, then captured the king in 322 continuation plies.

The corner-raid report has SHA-256 `494dda6db806662c7466a5ed849afba72fe8a4dc4694505d4fb3413eaff8a337` (26,028 bytes). White captured a king in all 336 trials, after 100–334 continuation plies. Each row identifies the responder that measured its continuation.

The independent crossing geometry inventory can be reproduced with
`node tools/march/probes/probe-march-crossing-geometry.js`. The full result is saved in
`.tmp/march-approach-inventory.json`, SHA-256
`e4051237f6ccf7af458f995bdd39e374e500288d56fa3583b637ff1833dc812c`
(8,975,133 bytes, Node 22.14.0). The previous three-machine inventory is
preserved at `audit-results/victory-march/84374bd4233fd8f3bea97d8da37d499f84888578f103d430f46a70963c1dcca6.json`.
The [march notes](victory-march.md) give the results for all 3,997 crossings
and 15,988 sectors across nine machines. A positional argument such as
`collatz-20` runs one board and saves a separate file in `.tmp/`.

The register-sacrifice gallery contains 11 physical games. Three start on the original Small BLACK I/O board and eight branch from the standard games at a wall opening. Rebuild it with `node tools/march/probes/probe-march-register-sacrifices.js --publish`. The current 11 games use responder `261ea1730ebfa5660e6ce31b6974d0f174857c36502afe01d90602e53d731545`. The 17,875-byte update `src/data/march-current-sacrifices.json` (SHA-256 `3ff6199eb8eb4c86db0a564f770349956ecf60bb5b5dfefba70a17fc6e27b9a9`) changes nine of them. Combined with the shared reference, it reconstructs the 416,564-byte full collection in `audit-results/victory-march/sacrifices/b6831eb00c6ee741ff33c5af9754874c67887253d081d64cc9d00ab5cb96cd84.json`. All 11 histories match the prior full collection, SHA-256 `351f34facc8dad7e5cf23f9819494ac77fb9a66bf9c1041cb26b3b9b851d7198`. The 62,425-byte shared reference in `src/data/march-opening-sacrifices.json` (SHA-256 `d39fb375b4ee183ed9e47b0448ca7613c2668c962d70d3615d5cd17b28cf12fa`) also reconstructs the exact 73,015 bytes of the original trial source, SHA-256 `206d0071f65589e0c38b07d2ddb241385862609d3e4d50ab7b331ecfce4c23db`. Its full per-case histories are in `audit-results/victory-march/sacrifices/5b94f4785750445612fb641f0ff42e17067f200ff9e8152cd0314d4ea9cc6198/`. The 1,057 simulated interception points use 884 distinct continuations. Reproduce them with `node tools/march/evidence/test-march-captures.js --sacrifices --workers=5 --publish`. [Inspect the physical offers and recaptures](victory-march.md#register-sacrifices-at-an-opening)

All 1,046 single-interception and 11 successive-interception tests finished. White captured a king in 727 histories and the first original lock pawn in 330. The continuations took 10–334 plies. The 16,775-byte served result `src/data/sacrifice-capture-tests.json` has SHA-256 `e388d6c18d1dff8109aacb1ce6d2b620ba62580d0590fda00f4a7ee94c249552`. Under `audit-results/march-capture-branches/22.14.0/`, the 727 king-capture trials use responder `ee3e44ea136d671971aaf3c77d47a862b160f2c894c34da212f87fa78c4d7106` and the 330 kingless trials use `8fbba27889a0391e5bde83130f5ccb1b929af22ddefa77c1beed13d0ef1396af`. Each resumed checkpoint includes its physical prefix provenance. [Replay the successive capture at the INC crossing](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=sacrifice-captures&game=three-register-logic-exit-offer&case=111-chain)

## Local Black replies at the HALT clock

The six-reference inventory is in
`audit-results/victory-march/halt-clock/92ba374e9063ac5e6df1f263751bc210bf61e896d07e4fcb58164abec1f64040.json`.
Its six SHA-256 entries identify the full physical continuations. Across 219
Black turns, the reviewer offered 3,328 bishop moves, 382 pawn moves and 219
king waits. All 3,929 branches physically crossed the five marks in order,
exited through the bottom and captured a Black king. Legal replay covered
136,632 continuation plies. The longest branch took 92. [Per-reference counts by original pocket and piece](victory-march.md#play-a-local-defense-at-the-halt-clock)

Run `node tools/march/evidence/check-march-local-replies.js clock 92ba374e9063ac5e6df1f263751bc210bf61e896d07e4fcb58164abec1f64040`
with the local archive to compare every saved choice with the reviewer, check
original actor ownership and physically replay every branch. To generate
fresh shards, run `node tools/march/probes/probe-halt-clock-defenses.js --deviation=189 --reference=halt-clock-recapture --style=recapture --continue`.
Use `--style=wait` for the other five. Their deviation and reference pairs are
`493 / halt-clock-wait`, `497 / halt-clock-497`, `497-register / halt-clock-497-register`,
`505-register / halt-clock-505-register` and `189 / halt-clock-opposite-gates`.
The verifier also accepts the resulting shard hashes as separate arguments.

Node 22.14.0 ran all six references with responder
`1058764f43704ce1d50713b715a781347fae0500792df1a833dc58d647d266e9`.

The reviewer also offers 51 named two-move bishop lines. Run
`node tools/march/probes/probe-halt-clock-pair-witnesses.js --finish` to play them with
the live responder. Both Black moves were physically played in all 51.
Each line ended with the five marked squares, bottom exit and a king
capture. They took 1,996 continuation plies in total, ranging from 16 to
58 per line. The complete record in the same directory is
`f37189285ffe0957af64e0ef3dbd3b666751564bcfbecba8c193c0691fa40177.json`,
from Node 22.14.0 and responder
`098847e281b325195b73665229cdc66776c1f1d29a6784510aad8b64982dfa14`.

Run `node tools/march/probes/probe-halt-clock-pair-witnesses.js --finish --third` to test
every local third move and one physical king wait after each named pair.
Black shuttles the king on subsequent turns. The 975 choices comprised 838
bishop moves, 86 pawn moves and 51 king waits. All passed the five marks,
bottom exit and physical king capture. The longest continuation from the
third move was 54 plies. The complete transcripts are in
`b3a1f3ab19727948a2d692beaf58360d5bfbfa3ef6508479c00705968ed220e0.json`
in the same directory. The physical replay and original-pocket totals are in
`1d6ac736441b8491285b27f25a2f28f4e55b983427284ed9d2630a679d586c2f.json`.
The targeted-lookup run on responder `1058764f43704ce1d50713b715a781347fae0500792df1a833dc58d647d266e9`
reproduced all 975 continuations move for move. Its shielding-pawn file is
`f27c12a5f98dcc10a86f0d3fbc2ec2ddb5464577bd5726bc07e051daf30af99e.json`
and its other bishop lines are in
`76e5d835a166344f52adcebd858095bccc615b611727a607b66884d39be1b9e1.json`.

| Reference | Bishop pairs | Interior 1 | Interior 2 | Interior 3 | King waits | Third choices | Continuation plies |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Both guard pawns recapture | 12 | 82 | 74 | 72 | 12 | 240 | 9,324 |
| Both bishops hold their gates | 12 | 82 | 76 | 72 | 12 | 242 | 9,352 |
| Ply 497, king wait | 3 | 10 | 5 | 18 | 3 | 36 | 924 |
| Ply 497, register raid | 3 | 10 | 5 | 18 | 3 | 36 | 924 |
| Ply 505, register raid | 11 | 83 | 75 | 66 | 11 | 235 | 6,178 |
| Upper bishop recloses while the lower gate attacks | 10 | 0 | 74 | 102 | 10 | 186 | 3,472 |
| **All six** | 51 | 267 | 309 | 348 | 51 | 975 | 30,174 |

The six-reference two-turn inventory is
`7b8bfa3abb9c3109bcad6554cecc7bc6ba01aff3f07bc22da5c6a867f8b2a696.json`
in the same directory. Run each of the six single-move commands above with
`--depth=2` in place of `--continue`. The node budget of 10,000 per
reference was sufficient in every case. The verifier reconstructs the legal
second choices from every played first move and White response, tracks each
defender's original pocket and reconciles those counts with the live probe.
Run `node tools/march/evidence/check-march-local-replies.js clock-pairs 7b8bfa3abb9c3109bcad6554cecc7bc6ba01aff3f07bc22da5c6a867f8b2a696`.
Across the two turns there were 451 physical king captures and
73,369 branches open at the depth limit. All 77,705 Black moves received a
programmed White response. The full index retains the six report hashes,
source fingerprints and counts by piece, pocket and reference.
The six review games share their starting histories with the four-state
collection. Each runs in a fresh checkout and can reconstruct legal local
alternatives in a worker. The three-bishop defense uses the `upperFirst`
line above. The viewer plays the first selected Black move and White’s reply.
An optional second Black move can be chosen from that position. For a named
bishop pair, the next-move selector instead shows the board after both
White replies and offers Black's legal third moves. The selected extra
move is followed by physical king waits.
[Open the games and their per-pocket counts](victory-march.md#play-a-local-defense-at-the-halt-clock)

Run `node tools/march/probes/probe-halt-chamber.js` to enumerate every move of every
surviving original Black actor in the HALT chamber from the fifth mark in
each reference. The roots were plies 407, 607, 611, 589, 601 and 377 in
reviewer order. Each tree expanded nine Black positions, with 12 king moves,
six rook moves and four pawn moves. Each produced 14 physical king captures
within eight plies. All six trees closed before either limit of eight Black
turns or 3,000 expanded positions per root. The 84 complete terminal lines
and runtime fingerprints are in
`33f8771bedf57f2a8f7910be7149cc814916fbfe6c31202182282b66945bd38a.json`.
Run `node tools/march/probes/probe-halt-chamber.js --check-review` to compare all 84
reviewer choices with their physical trees. The comparison is recorded in
`5ac7fbf0084724c5f26fc172dcc3ee769f9752301a0ab282168c129532f3291e.json`.

Rebuild all six clock references with `node tools/march/probes/probe-halt-clock-defenses.js --publish`.
The 7,416-byte supplement has SHA-256
`a3436d4b85dcb24f847469361730a910b8cbf794fda131450b1c3ca26a48200b`.
The complete 51,161-byte continuations are in
`audit-results/victory-march/halt-clock/1f943b3bee55ae9a7e4396943ee043aa008fb46fc2839192c533ff088cd773b9.json`.

## Checking recorded march traces

The clock and pipe checker reads each saved branch, its actual source prefix and its recorded generator version. The result includes every affected game, injection ply and capture mode, individual offending moves and counts of intervals without direct vacancy evidence. Each result is stored under `audit-results/march-capture-checks/<SHA-256>.json`. The trace-set digest covers the exact saved files. [Measured clocks and vacancy bounds](victory-march.md#checking-the-clocks-and-queen-paths)

```powershell
node tools/march/evidence/check-march-capture-traces.js --physical-only --replay --check-recaptures --check-gate-bishops
node tools/march/evidence/check-march-capture-traces.js --complete --replay --check-recaptures --check-gate-bishops
node tools/march/evidence/scan-march-clock-arrivals.js standard raids gates four guarded sacrifices varied --check-marked-route
```

The six archived physical galleries used by this trace check contain 275 games and 99,383 plies. The nine guarded-entrance trials reuse four-state source games. Physical verification uses the tracked publications, including the labelled manual pawn continuation in Small BLACK I/O. The seven simulated collections replayed 4,798,242 plies across 11,796 branches, including their opening prefixes. These checks read the ignored continuation archive. Running without `--complete` reports outstanding cases. Both forms exit unsuccessfully on a recorded violation.

| Collection | Simulated replay and duties SHA-256 | Source-game replay and duties SHA-256 |
| --- | --- | --- |
| Standard | `af5d0befea8b64cd300594a58d277e93f252733bae8b3859ebc1346f5805044c` | `a859b5b667e167c53a79d00ebb16aace7355cfb824d3730f653fb7b3ede473b3` |
| Bottom-corner raids | `7ce343de0989dee5180c11b22400f67db93e12e9902604997ea3d3b44da65104` | `2cd67cc568f85efd674a1cf35d8b113366f54ccc886a8c9375849b2d32c61725` |
| Small JZDEC gates | `5d633100eff4d9a5c643cacfe7d425ccace6194fa0d90d30100c55f9b3873ae4` | `f3b7fdb71ed7c8291e6f7f71fd6e27f1548c6f83f46d8560667c705954ed4f8a` |
| Four-state games | `63756848102843bc2ea4f248061ea72593cb16178d2b6ab001864f69f1802739` | `9f4fbcc2f5c3b03944ab67e6f6af8964a1fee4137d4d6bb0e18d8ba5dad0e170` |
| Four-state guarded entrances | `773340dd55b2e693e7a8ad614ed5a64be052a4dd59371f9d304d40dfc56597ce` | `910fdba2e4459ffb5948ef473aaed646f11a07bd0f89454eb2f63420ccd4a511` |
| Opening sacrifices | `f9a44782f34a826343aa7baec26c0227bd9d22700ff41f4a35b9a42a7ad54579` | `dd74e3b5878f7e84478dbb554caef027e71dffdb114a2b3f6a08f2f8156dc72b` |
| Additional physical blocks | `10b6ff147cfaccc69419305583d744848c7c5a31c5cefde7b07dcfff70fca02c` | `9b91134f9d4aab83bf2200c4c981d0d2463cc8e35786fca86892fb84ce7facb8` |

The gate-bishop check inspects all eight rays from the original White state queen on each active White turn. A visible original mobile gate bishop triggers the full live capture decision. On 24,235 turns in the six physical galleries and 941,973 turns after a simulated intervention, the state queen had no visible original mobile gate bishop. The replay checks found no change to a prescribed register recapturer. Small BLACK I/O separately exercises a register that remains on its interception square through another Black move. [Physical delayed exchange](../test/march/replays/march-stock-black-sacrifices.js)

Across the seven simulated collections, all 7,323 branches reaching the final HALT clock visited the five marks, covered the critical vacancy before advancing its pawn where needed, exited through the lower pipe and captured a Black king. No Black bishop moved inside that clock after first contact in these particular branches. The local defense collection separately plays bishop switches. The independent marked-route reports are in `audit-results/march-clock-arrivals/<SHA-256>.json`.

| Collection | HALT-clock branches | Marked-route SHA-256 |
| --- | ---: | --- |
| Standard | 1,134 | `0fefc2268fcd9beb59a0519fa7b59ce5dcdee2ce51fefaed28a186a09082cfb5` |
| Bottom-corner raids | 336 | `77e6c32afd76cd4cf92b567e9399b26d4590e190561303b69090eb1014afd051` |
| Small JZDEC gates | 0 | `efc55aa213fa957a840bf6760d65561e567da9a9cae194fda1dad0bcfc789379` |
| Four-state games | 4,956 | `b199daf9612c8ba2fea1548fd8244c87db49298ec36ef90550c7faec50dcabbe` |
| Four-state guarded entrances | 4 | `ce4786f69ce78facdd3aa202c587ee612ab8fe44926a3203152989663903aac2` |
| Opening sacrifices | 727 | `f452d7cb643cdcbf7dff54435b5144f44b20e2c2565b73de3781884173a28266` |
| Additional physical blocks | 166 | `a2301fe0c496990c1561de029f573030d92c4ef71831960aeb2c30a58ebd438d` |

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

The nine alternate physical obstructions on larger boards are reproducible
with `node --test test/march/replays/march-varied-physical-blocks.js`. The full validated
continuations, source and responder fingerprints, and generator digests are in
`audit-results/victory-march/varied-physical/370987cbba12bee82ac44bb51e8aac1182a3ff72e27df221c12a9fcdf93dd20c.json`.

The reviewer reconstructs the nine variants from their original games plus
the 21,708-byte `src/data/march-varied-blocks.json`, SHA-256
`7dc12a73824886da596aee7b1b58b95c1c306151d1dc4b7b42c2c872970c5824`. Its `fullSha256`
identifies the unabridged physical publication in the same archive directory.
The existing capture forks use that exact physical publication. To run
the same nine interpositions against the current responder, use
`node tools/march/probes/probe-march-varied-blocks.js`. On Node 22.14.0
all nine reached king capture within 257 plies after the interposition
under the 360-ply limit. The responder fingerprint was
`092b18334203a358b9a288fac4de58dd34f8540b1e8356c1e63d2320d8acac72`.
The full result is in
`audit-results/victory-march/varied-physical/ef8e399eb7f1466d68f78d835dcf6da8e61e015fcf039d24f4439fa10d48f2b8.json`.
The 25,424-byte current comparison at `.tmp/march-varied-blocks.json` has
SHA-256 `8df3b22db7b53a6b1801d014c634ff15220f1b293b7b73ff620f343839daabde`.
Run `node tools/march/evidence/test-march-captures.js --varied --publish` to regenerate the
capture forks after each variant diverges. The runner preserves per-test
histories under the Node version and responder digest in
`audit-results/march-capture-branches/`. Verify them with
`node tools/march/evidence/check-march-capture-traces.js varied --complete --replay --check-recaptures --check-gate-bishops`.
The 166 complete results were produced with Node 22.14.0 and responder
`e45100fea2865f2e9a7c5bbfcb2cc0cff11da6379784e2d956ae1b9f2d45e7b1`.
The 3,781-byte capture report has SHA-256
`4a5ef80375b5730e2b2faeee253acd00df5f45dc3ba6d8ab951e2b671f55a173`.
The verified replay audit is
`audit-results/march-capture-checks/10b6ff147cfaccc69419305583d744848c7c5a31c5cefde7b07dcfff70fca02c.json`.

## Four-state march gallery

The [four-state collection](four-state-march.md) stores the full physical
branches, main-line runs and short deviation probes under
`audit-results/victory-march/four-interiors-<sha256>.json`. The
`runtime.fullEvidenceSha256` field in `src/data/march-four-interiors.json`
gives the exact digest and archive filename for the displayed collection.
The full physical branch archive for the two four-state constructions has
SHA-256 `195eac9e300b6409f5a6e961837560ae384f5e3d1dd0274f05f38b3925acdfe1`.
It contains 361 long physical trials, 440 short probes and both main-line
prefixes. Each long trial carries the responder fingerprint used for it.
The 1,022,773-byte review collection has SHA-256
`ac1d572855f8e444adbfcdcfadc32d4a8a5f82e6ce4abeec979ce1fd2c632ab8`.
It shares individual moves among 216 full games, including quiet replies
and original-register attacks, and exposes every short probe and placed
pocket. The `prefixEvidenceSha256` field identifies the source of preceding
physical moves. Each clock continuation records where the live responder
resumed. All 206 trials that reached the HALT clock followed its five marked
squares and exited on its central file before king capture.

Node 22.14.0 replayed the 20 games whose first native activation was in a
clock away from HALT, starting at that activation with responder and
collector fingerprint `a15cdb63fdbcccc00bfb88d750ebba3cbe18071e8291e7c0b8972e3d56d6fd04`.
All ten king waits, one bishop wait and nine register raids ended in king
capture. Eight king-wait games used shorter approaches, saving 120 plies
in total. Seven are among the 216 served records. The eighth, starting
at ply 99, plays from its updated portable seed. The release collector
and publisher commands are in the [four-state gallery guide](four-state-march.md).

The on-demand index `src/data/march-four-seeds.json` is 11,417 bytes,
SHA-256 `22e1ce7e162bc0a130f3ef00c92427c149309a56a7ba4ef24ce646f35cd33ee3`.
It indexes 145 existing critical-pawn probes by position, Black policy and
first deviation, and stores a digest of the physical moves for each.
The collector rebuilds it on publication. To rebuild just the index from
the matching local archive, run `node tools/march/fixtures/four-state-live-seeds.js --publish`.
To verify it from a fresh checkout, run `node tools/march/fixtures/four-state-live-seeds.js`.
The 65 unclocked and 80 clocked live games exercised 114 original-register
raids, 23 king waits and eight bishop waits. All reached a Black king in
17,072 deviation plies altogether. The 144 matching live records and the
independently verified recorded option for clocked ply 391 reproduce all
145 original physical histories. [Both queen moves at the right diagonal turn](four-state-march.md)

Node 22.14.0 recorded the per-game move digest, branch length, physical
outcome and live comparison in `audit-results/victory-march/four-state-live-<sha256>.json`.
Each shard recorded source fingerprint
`eeefa8169cc4a863480d0c0c11276a8fc3fcedc98a4f0df9f66faaf23bc3a7a9`
before and after its run.

| Reproduction argument | Games | Full verification SHA-256 |
| --- | ---: | --- |
| `--shard=0/4` | 37 | `12bdc8597ffe54c92a0e3447a8c57db475a74e741363cb13f3767ee211a3d821` |
| `--shard=1/4` | 36 | `a4615af78bca86478d65a1387cbb5f22e584807a82d70b4cdea93c48b2e4b4cb` |
| `--shard=2/4` | 36 | `bba5a6626efa482fadbfeec9b1c6190a6a70ce1514c90b86af3f3727252f9f0d` |
| `--shard=3/4` | 36 | `63c9480e68e9a40c497cbceee1ad5394f4c1faac023b4e839f9f014f2b1bdf17` |

`node tools/march/evidence/scan-march-clock-arrivals.js full-four --check-marked-route --replay-full`
replayed all 128,809 physical plies. After the first native activation,
22,050 White queen moves passed the forbidden-pipe check. The highest quiet
clock was 81 halfmoves and the largest directly observed upper bound on a
usable vacancy was 38 White moves. Another 575 intervals ended in a handoff
or king capture within 36 White moves, without a recorded local opening or
departure. The verifier found zero clock, pipe, vacancy-bound or marked-route
violations. The evidence is in
`audit-results/march-clock-arrivals/c3c560427857c1fcf325937e8757bbffa12f7e0120aa7bd87757364595c6ac6a.json`.
Black kept the HALT clock's bishops stationary after lock contact in these
games. The separate HALT clock defense collection plays local bishop moves.

The four-state capture inventory stores each interception by its physical
ply. A negative ply marks the successive-register test. Measured rows also
record outcome, continuation length and register count. Shared annotations
preserve exact responder fingerprints and any diagnostic. The review GUI and
the trace checker decode the same inventory. Full continuation moves are in
`audit-results/march-capture-branches/<node>/<responder-sha256>/`.

The 144,873-byte `src/data/four-state-capture-tests.json` has SHA-256
`a8c3cbe7066324d5d1ce7d9a3b999d2468847368820a0ab96dff6e038de241de`.
The 8,856 published branches all captured a Black king. The report assigns
each measured outcome to one of five frozen Node 22.14.0 responders. The
4,956 clocked branches resumed from before the first HALT-lock contact.
The remaining 3,900 retain their measured unclocked continuations.
All of the shorter clock-release approaches stay inside the transition
area. The capture collector recomputed the eligible points and matched all
8,856 input hashes and recorded results against their full checkpoints.
It separately verified all nine guarded-entrance checkpoints.

| Branches | Responder SHA-256 |
| ---: | --- |
| 2,081 | `94f8570f8a1de4a7cf9666596eaf7ccf3675df55c1a133f86c831e9d6b83b45b` |
| 1,685 | `878e1634d374662ace8361f0cf0181ee63b98a0186e54917b82e73b98a9ec860` |
| 132 | `668dcfe9e64683a5675343bec3d32199c6d78710d423efaa19f75542b211e13d` |
| 2 | `6cd43d544c4db670e961b3af4fdedfced8e63f3f9547377b537ad1b069ebe177` |
| 4,956 | `e45100fea2865f2e9a7c5bbfcb2cc0cff11da6379784e2d956ae1b9f2d45e7b1` |

The independent check replayed 3,830,702 plies across the 8,856 simulated
branches, including their physical prefixes, and separately replayed 82,680
plies in the 216 source games. It inspected 938,517 White queen segments
in the capture trials. It found no forbidden vertical-pipe transit, quiet-clock
violation or change to the prescribed register recapturer. The maximum quiet
clock was 81 halfmoves from the beginning of the game and 78 during the march.
The largest directly observed activation-to-vacancy upper bound was 39 White
moves. Another 115 wall sectors handed off immediately. The two native
helper bands inside the final HALT clock were followed to their handoff
within 18 White turns or their king capture within 12.
[Four-state capture trials](four-state-march.md#interceptions-during-the-march)

The nine supplementary guarded-entrance triples are published in
`src/data/four-state-guarded-capture-tests.json`. Each point records
its physical game, move, gate and outcome. The collection names its
physical source and responder digests. Complete continuations share the
capture-runner archive under
`audit-results/march-capture-branches/<node>/<responder-sha256>/`.
The report digest is
`dfaad6f2658d0f48792a758b18435655d72ebb469114cf92e00f53231b73fbca`.
The complete nine-branch physical trace check is archived under
`audit-results/march-capture-checks/` with digest
`773340dd55b2e693e7a8ad614ed5a64be052a4dd59371f9d304d40dfc56597ce`.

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
