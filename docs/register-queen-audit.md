# Separate register-queen attack audit

Static exposed-square coverage does not test combinations of register-queen
attacks. The register-queen inventory is separate from both the ordinary local
Black-deviation audit and White queen-release searches. Those two inventories
continue to exclude register queens. This inventory combines outside attacks
and their newly enabled local consequences without mixing ordinary interior
play into the search.

## Actors and responses

The physical resource is the manuscript's **three Black register queens**.
Queens can coexist, block rays, attack different targets, capture undefended
White pieces, retreat and be sacrificed. Occupancy changes after every move.
Previously used queens are not replaced; capturing a defender with another
queen spends one of the remaining physical queens. This is not just a test of
five successive captures on one target.

The baseline is the original component template. Original Black pawns with no
legal move at that baseline become eligible whenever later changes give them a
move. Their identities remain eligible after moving; they can activate other
originally immobile pawns, and all these continuations belong to this audit.
Originally mobile local Black pieces remain frozen, including gate bishops and
ordinary interior pawns. They retain their physical occupancy and defense;
freezing their moves does not erase them from the board.

White makes the prescribed capture response. A queen on a defended or vulnerable
exposed target is captured with highest priority, checking all surviving register
queens, with the queen that just moved considered first. **White never captures
a queen on an originally unsafe exposed target.** The original five-defender
classification never changes when a defender moves or is consumed. At a current
target, White considers each actual legal capture and its immediate effect on
original Black immobility, including the relevant next Black blocker move.
If every actual capture is unsafe, White leaves that queen alone. A hypothetical
unsafe fifth capture or a shortage of later defenders does not forbid a safe
capture now. An unsafe queen remains on the board and can move again; the
search does not close that branch. Removing a blocker can expose a different
queen; a later Black pass does not erase that obligation.
If earlier attacks removed every physical defender, an old static exposed
label does not invent a capture: White waits if no other capture is required,
and the Black attack continues. A hypothetical unsafe capture and the pawn move
that rejects it are diagnostics, not played failures. When no capture obligation exists,
White's abstract wait represents unrelated play elsewhere. No authored state
queen traversal or release-planner move is inserted into this separate model.
Black also has an explicit abstract pass.

The current occupant of the earliest available original designated defender
square has priority, even if it is a replacement White piece. The candidate must
still be able to capture safely. If no designated square supplies such a
candidate, White uses the nearest safe physical capturer. The exact remaining
physical queen count is unused reserve plus surviving queens, including the
current target. Version 4 checks the actual capture and next-blocker safety
without repeatedly calculating an informational later same-target chain.
Its capture diagnostic says `current-capture-only`; the earlier version-3
evidence also records that practical chain. Neither a later-chain shortfall nor
defender depletion creates a failure. Captured queens never replenish the reserve.

## Strict failure conditions

Checks run after every actual ply, before a later recapture could hide the event:

1. A register queen actually steps onto a square in the component's original
   interior. Sacrificial entry still fails; survival is not required.
2. Any originally immobile Black non-pawn gains even one legal move. The move
   need not be played. A diagnostic target is labelled available and unplayed.
3. An enabled original Black pawn reaches the original bottom row or below it.
   This uses `y <= minY`, including arrival at the edge before White can reply.

There is no HALT-rook exception in this separate immobility criterion.
Its additional strict safety check also forbids a queen capture that would
violate this criterion. Mandatory BLACK Input pawn captures on `(35,78)` and
`(35,79)` remain in force whenever a legal eligible defender is available.
Pipe crossings have no interiors or Black non-pawns. Their queen traversal is
therefore not an interior-entry failure, and their existing pawn-containment
obligation remains unchanged. The historical pipe investigation is not rewritten.
An unsafe proposed White reply and its hypothetical Black consequence are
diagnostics, not moves already played in the witness.

## Finite outside model and search limits

The initial root is the original component, not every possible stage of local
interior play. Transition components and single-piece building blocks are
excluded. Top state caps admit queens only from the south and forbid bypassing
their side walls through the exterior fixture.

The explicit finite board includes a configurable exterior halo. An unused
register queen may start on an empty outer-ring square and make a legal queen
move. This conditional outside admission consumes one queen and one Black turn.
It does not teleport an already active queen, certify the queen's earlier
assembled-machine route, or model reserve queens as invisible blockers on
particular outside squares. Equivalent admissions with the same resulting state
retain one legal origin for replay. Already admitted queens then obey actual
occupancy and ordinary move geometry.

This finite outside model is a declared limitation, not a proof for every
position arbitrarily far outside the component. Moves beyond its bounds retain
explicit context obligations. State, edge and ply cutoffs remain inconclusive;
a failed branch does not imply that all other branches were searched. The
initial reply inventory is tested first. Subsequent balanced scheduling
prioritizes material changes and enabled pawns while regularly returning to
shallower pending positions. Exact transpositions retain original actor
identities and physical queen consumption; a shorter arrival reopens a state
with more remaining ply allowance. Exact
state counts, initial-reply coverage, untested work, failure kinds and retained
examples must be read together.
An enabled-pawn move count is a count of tested move instances across different
positions. It is not a count of distinct pawns, distinct failing tests, or
independent counterexamples. Different surviving queens and removed defenders
can give the same pawn move different consequences.

A component with no forbidden interior squares, no protected original nonpawns,
no eligible original pawns and no mandatory capture exceptions can instead
receive an **empty-failure-domains certificate**. Moves cannot add an identity or
square to those immutable sets, and capture-or-wait remains defined. This
discharges the stated criteria without enumerating quiet queen configurations.
The report marks `analysisMethod: structural-criterion-discharge`, zero tested
moves and `graphExhausted: false`; it does not invent graph coverage. The current
vertical-wall and pipe-quantum templates satisfy the predicate. The four pipe
crossings have eligible pawns and therefore still require actual searches.

The other searches still distinguish physical exterior queen arrangements.
Returning a surviving queen to an abstract reserve would need an additional
proof: a White capture can uncover that queen, causing a later capture from a
different defender square and enabling a pawn. The audit keeps those occupancy
effects rather than treating an unproved reduction as a completed search.

The original five-defender and exposed-entrance checks remain independent. Their
631 entrance failures do not replace any of the dynamic checks above. Likewise,
the successful local-only release branches do not establish the separate
register-queen claim.

## Run and review

```powershell
npm run audit:register
npm run audit:register:check
```

Both commands execute the separate finite audit. A normal collection uses the
ordinary defaults and full admission mode. With no explicit budget override,
`:check` reads the saved report's exact options, including deeper non-pipe source
overrides. The preserved full inventory below was collected with version 3:
its recorded version and runtime fingerprint deliberately differ from the
optimized version-4 collector, so a fresh `:check` will not reproduce that old
envelope exactly. It is not a read-only freshness check. To inspect without running probes, open
[Register-queen combinations](../dist/black-deviation-review.html?report=register).
The GUI reports aggregate counts independently of the retained example count
and replays real queen and enabled-pawn moves. Reserve admissions, abstract
waits, actual arrivals and available-but-unplayed liberation targets are
distinguished explicitly.

The collector archives complete output in ignored `audit-results/` and publishes
compact per-component counts and representative histories. It never resumes or
overwrites the archived extended pipe audit. New ordinary-budget pipe probes
use the standard audit's 1,024-node / 20,000-Black-turn caps, with 128 plies;
the separate older release inventory keeps its own 64/512 limits. See
[audit storage](audit-storage.md) for the unchanged repository size limits.

To use the preserved full inventory's limits for a new version-4 collection
(which is a new search, not a byte-for-byte version-3 reproduction), from PowerShell:

```powershell
@'
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {decodeAuditReport} from "./dist/audit-report-view.js";
const saved=decodeAuditReport(JSON.parse(readFileSync("dist/data/register-queen-audit.json","utf8")));
mkdirSync(".tmp",{recursive:true});
writeFileSync(".tmp/register-options.json",JSON.stringify(saved.options));
'@ | node --input-type=module
node tools/compile-register-queen-audit.js --options-file .tmp/register-options.json --workers 4
```

## Version-4 acceleration and locality experiment

Full admission mode remains the default. Two exact optimizations avoid work
that cannot affect the chosen response: after handling every surviving queen,
the responder skips a generic guardian scan after a queen move or pass when
there is no Black king and no authored capture-exception rule; it also omits the informational later
same-target chain described above. Actual capture safety is unchanged.

An optional `--relevance-mode radius --interaction-radius 10` focuses later
unused-queen admissions. The first physical queen arrival and its checked White
reply establish a fixed anchor, including quiet arrivals. Chebyshev distance
measures the largest coordinate difference. A distant admission is retained if
its immediate footprint reaches the anchor radius: actual changed squares,
the White capturer's current and original squares, changed eligible-pawn moves,
or changed White-attack/queen-ray relationships. This includes a far sacrifice
that vacates a nearby blocker. Already admitted queens, eligible pawns and
passes remain unrestricted. The anchor is part of the transposition key.

Every root reply is tested. For later admissions, both the actual Black move
and White response are checked before any continuation is omitted. An omitted
continuation is **unexamined**, not proved independent or safe; its checked
prefix remains available for review. Omission events and unresolved omitted
positions are counted separately. `focusedSearchComplete` only describes the
retained search queue; any omission prevents a global closure claim. Existing
queens can still walk to distant places, so admission filtering does not remove
all distant combinations.

The [locality diagnostic](../dist/black-deviation-review.html?report=register-locality)
contains one actual JZ `original-root` run and the matched benchmark. Each run
used 3 queens, halo 2, 1,024 nodes, 20,000 Black turns, 128 plies and a
25,000-position frontier cap. All **3,413 initial replies** were tested.

| JZ mode | Wall seconds | CPU seconds | Enabled-pawn moves | Search pending | Radius omissions pending | Total pending |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Version 3, full | 38.43 | 38.64 | 241 | 9,290 | 0 | 9,290 |
| Version 4, full | 17.66 | 17.97 | 241 | 9,290 | 0 | 9,290 |
| Version 4, radius 10 | 25.97 | 26.86 | 198 | 6,204 | 4,527 | 10,731 |

The exact full-mode changes gave a **2.18-fold measured wall-time improvement**.
All legacy coverage counters, outcome counts and physical retained histories
matched version 3; only the informational `practicalDefense` field changed.
The differential also checked **63 saved examples and 2,069 White responses**.
These are measurements on this machine, not a general timing guarantee.

Radius filtering reduced active/cutoff work by about 33%, but dependency checks
made it about 47% slower than optimized full mode. Its 4,527 omissions remain
additional obligations; it did **not** settle JZ. All three runs found zero
failures in their explored prefixes. No new 30-component radius collection was
run. The preserved full inventory below retains its original version, counts
and fingerprint instead of being relabelled as freshly collected version 4.

The [48,111-byte diagnostic](../dist/data/register-queen-locality-audit.json)
has runtime fingerprint
`84581569769890a76ac9e9918d83406333f1a9906aadab32e261c8015bfd8567`.
Its full raw evidence is archived at
`audit-results/register-queen-locality-audit-a062b177b2dd68f8169d86ff705ae81a24b2f9383ec71a09a67044d9abed9466.json`;
the filename contains its SHA-256. Ordinary local-audit runtime
`53073f432a06313d28afb97a5eba97e5fb58ad9befff6d21fd1399748f349eff`
was unchanged. No pipe search was run for this experiment.
Independent replay checked all **4 examples / 145 recorded plies** (81 physical
moves and 64 abstract White waits), including
72 exact White replies and physical queen resources. The omitted example's
footprint and anchor distance were recomputed from its actual prefix.

To reproduce the current radius row, without overwriting either published
inventory, extract its options and collect only JZ:

```powershell
@'
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {decodeAuditReport} from "./dist/audit-report-view.js";
const saved=decodeAuditReport(JSON.parse(readFileSync("dist/data/register-queen-locality-audit.json","utf8")));
mkdirSync(".tmp",{recursive:true});
writeFileSync(".tmp/register-locality-options.json",JSON.stringify(saved.options));
'@ | node --input-type=module
node tools/compile-register-queen-audit.js --source state_blocks/jz.txt --options-file .tmp/register-locality-options.json --workers 1 --output .tmp/register-locality-reproduced.json
@'
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decodeAuditReport} from "./dist/audit-report-view.js";
const read=path=>decodeAuditReport(JSON.parse(readFileSync(path,"utf8")));
assert.deepEqual(read(".tmp/register-locality-reproduced.json").templates,read("dist/data/register-queen-locality-audit.json").templates);
'@ | node --input-type=module
```

Timing observations and the historical version-3 comparison are provenance;
the reproduction compares the deterministic current row, not those timings.

## Preserved version-3 full inventory - 2026-11-05

This version-3 inventory covers all **30 components** under the current-capture safety rule. It recorded **1,761,548 Black turns**, **1,640,566 register-queen moves**, **64,841 enabled-pawn moves**, and **56,141 abstract Black passes**. Initial attack coverage in the searched components was **91,682 of 91,682 replies**.

**2 components are settled by empty-failure-domains certificates**: `misc/wall_vertical.txt` and `misc/pipe_quantum.txt`. Their zero-move records are structural discharges, not enumerated queen graphs. The other components retain their actual pawn, immobility or interior-entry obligations.

After the ordinary baseline, **every unfinished non-pipe component (24 roots)** was freshly attempted at **4,096 nodes / 80,000 Black turns / 256 plies**, with a 100,000-position frontier cap. The current table uses those deeper rows. Four pipe crossings retain their ordinary 1,024-node / 20,000-turn / 128-ply results; neither the extended pipe archive nor an equivalent deeper pipe search was run. No unfinished job is represented as complete.

There were **no recorded invariant or White-capture policy failures** in the explored prefixes. This is not a complete safety proof: **28 components remain unfinished**, with **708,392 pending positions**, **60,467 spatial-context stops**, and **0 dropped frontier states**. The finite exterior and original-template root limitations above still apply.

White replies explicitly avoided unsafe-queen captures **27 times**; **25** of those replies were abstract waits. These counts describe tested response events, not distinct squares. The queen remains available for subsequent Black moves, and any later actual interior entry, nonpawn liberation or pawn-bottom arrival still fails immediately.

The old rejected-capture diagnostics are not current failures. The original unsafe BLACK targets `(39,41)` and `(39,42)` and JZ target `(78,45)` remain forbidden to White captures. At other targets, a safe actual capture is allowed even if later defenders are depleted or a hypothetical fifth capture would be unsafe. The report samples outcome histories rather than retaining every unsafe-wait event.

The four pipe crossings tested **10,939 enabled-pawn moves** at ordinary **1,024-node / 20,000-Black-turn / 128-ply** caps. They have no forbidden interior and no protected Black nonpawns. Their results below remain separate from the unchanged author-trusted extended archive; no archived search was resumed.

### Complete original-root inventory

Each component below has the exact arrangement ID `original-root`. Together, the component path and this arrangement ID identify every remaining test. A failure status does not remove that component's unsearched frontier.

| Component (`original-root`) | Result | Black turns | Enabled-pawn moves | Failed branches | Pending positions |
| --- | --- | ---: | ---: | ---: | ---: |
| `state_caps/inc_state_top.txt` | inconclusive | 80,000 | 523 | 0 | 31,774 |
| `state_caps/jzdec_state_top.txt` | inconclusive | 80,000 | 608 | 0 | 36,982 |
| `state_caps/black_input_state_top.txt` | inconclusive | 80,000 | 596 | 0 | 28,327 |
| `state_caps/halt_state_top.txt` | inconclusive | 32,288 | 0 | 0 | 23,750 |
| `misc/inc_state_middle.txt` | inconclusive | 80,000 | 545 | 0 | 28,630 |
| `misc/jzdec_state_middle.txt` | inconclusive | 80,000 | 454 | 0 | 30,346 |
| `misc/black_input_state_middle.txt` | inconclusive | 80,000 | 711 | 0 | 27,755 |
| `misc/halt_state_middle.txt` | inconclusive | 80,000 | 634 | 0 | 24,822 |
| `state_caps/inc_state_bottom.txt` | inconclusive | 43,539 | 4,092 | 0 | 35,400 |
| `state_caps/jzdec_state_bottom.txt` | inconclusive | 80,000 | 3,122 | 0 | 51,461 |
| `state_caps/black_input_state_bottom.txt` | inconclusive | 80,000 | 2,171 | 0 | 40,433 |
| `state_caps/halt_state_bottom.txt` | inconclusive | 35,682 | 4,065 | 0 | 26,920 |
| `misc/wall_bottom_right_corner.txt` | inconclusive | 80,000 | 4,086 | 0 | 27,028 |
| `misc/wall_bottom_left_corner.txt` | inconclusive | 80,000 | 1,788 | 0 | 24,313 |
| `misc/wall_hole_r.txt` | inconclusive | 77,820 | 4,437 | 0 | 21,337 |
| `misc/wall_hole_l.txt` | inconclusive | 42,583 | 7,010 | 0 | 17,913 |
| `misc/wall_right_t.txt` | inconclusive | 76,106 | 4,120 | 0 | 26,922 |
| `misc/wall_left_t.txt` | inconclusive | 80,000 | 1,851 | 0 | 24,428 |
| `misc/wall_top_right_corner.txt` | inconclusive | 80,000 | 3,239 | 0 | 22,592 |
| `misc/wall_top_left_corner.txt` | inconclusive | 80,000 | 2,008 | 0 | 24,030 |
| `misc/wall_horizontal.txt` | inconclusive | 54,295 | 4,108 | 0 | 28,385 |
| `misc/wall_vertical.txt` | criterion certificate | 0 | 0 | 0 | 0 |
| `state_blocks/black_input_gate.txt` | inconclusive | 80,000 | 959 | 0 | 25,914 |
| `state_blocks/jz.txt` | inconclusive | 80,000 | 1,003 | 0 | 27,143 |
| `state_blocks/gate_bottom_to_top.txt` | inconclusive | 80,000 | 1,772 | 0 | 27,639 |
| `misc/pipe_l_leak.txt` | inconclusive | 10,003 | 2,826 | 0 | 6,139 |
| `misc/pipe_l_no_leak.txt` | inconclusive | 9,794 | 2,823 | 0 | 5,924 |
| `misc/pipe_r_leak.txt` | inconclusive | 9,824 | 2,647 | 0 | 6,150 |
| `misc/pipe_r_no_leak.txt` | inconclusive | 9,614 | 2,643 | 0 | 5,935 |
| `misc/pipe_quantum.txt` | criterion certificate | 0 | 0 | 0 | 0 |

The pending total consists of **2,334 partially tested positions**, **675,640 unexpanded positions**, and **30,418 budget-cutoff positions**. Already enumerated but untested replies total **1,791,914**; that figure does not enumerate replies of the unexpanded positions. The publication also retains exact outcome-kind counts, effective limits, and violation counts grouped by kind and original actor origin.

### Evidence and replay

The [compact report](../dist/data/register-queen-audit.json) is **576,212 bytes** after lossless publication repacking, containing **63 representative histories**. Its complete collected output (1,916,281 bytes) is archived locally at `audit-results/register-queen-audit-fc269557b2e140858728bbaba3a8d2aa3478dd9e3ceb76bd1432f77b54396aac.json`. The full-report SHA-256 is `fc269557b2e140858728bbaba3a8d2aa3478dd9e3ceb76bd1432f77b54396aac`; the runtime fingerprint is `99945efd9d2403a5b3db3398ab63f7b1089b9a8d4cfd16221a85a152c748e928`, using Node 22.14.0 and the recorded relative-import graph.

Independent replay checked all **63 examples and 4,159 actual plies**, including physical queen consumption, original pawn identities, frozen local actors, south-only top-cap access, immediate failure timing, the permanent original-unsafe ban, and the safety of the particular current capturer. Aggregate coverage and every component's pending counts were reconciled with the full archive. Representative histories do not replace the unsearched frontier.

The ordinary version-3 baseline remains archived at `audit-results/register-queen-audit-2f005401cdcc30c94ef2309006a80502dd5d561ca78e2ad90e46c9ae45f65ab1.json` (SHA-256 `2f005401cdcc30c94ef2309006a80502dd5d561ca78e2ad90e46c9ae45f65ab1`). The complete deeper collection is `audit-results/register-queen-deeper-af0e43b29f77d4044d68ab17a8684fb7df54bc3b0293149ce226025d85f9a37a.json` (SHA-256 `af0e43b29f77d4044d68ab17a8684fb7df54bc3b0293149ce226025d85f9a37a`). All rows use the same recorded version-3 runtime. The six retained ordinary/certificate rows and their effective input options are byte-identical; the final report records exact per-source overrides for the other 24 rows. The local merge proof is `.tmp/register-v3-merge-proof.json`.

The preceding version-2 report remains in ignored local storage under SHA-256 `5a5e1d747d82681b1c8c1ed5de5d96fbdb40083b7bdcbc319d6ae1efd4155bd5`. It used a dynamic full-five chain as a prohibition and therefore has historical policy semantics. Earlier version-1 rejected-capture failures are historical too; none of their outcome counts is relabelled as current.
