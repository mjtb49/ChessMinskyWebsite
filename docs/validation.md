# Implementation and deviation validation

This record accompanies the current local-piece, White queen release and
register-attack publications and the current viewer interfaces. Exact source/pocket counts and unresolved
identifiers are in [standard results](black-deviation-results.md),
[the JZ standard followup](black-deviation-local-followup.md),
[release results](white-queen-release-results.md), and
[register results](register-queen-audit.md).

## Rules under test

White capture policy **12** follows contiguous files of Black pawns that
hold an originally immobile non-pawn in place. The author exempts HALT from
the extension beyond immediate pawn recaptures. The catalog has **5,800
marked squares across 57 source templates**, including **2,351** originally
empty. There are 452 more squares than in policy 11, spread over 30 templates.
32 templates have at least one mark. The 56 browser templates account for
5,736 marks. The unused `state_blocks/gate_top_to_bottom.txt` has the other 64.

`node --test test/static-capture-restrictions.js` checks a physical witness
for every mark. On 2,547 squares the White capture directly gives a trapped
piece a move. On 2,801 squares a Black pawn recapture suffices. The remaining
452 require the recapture followed by one push (448 squares), two (2) or three
(2). The test checks each individual Black move and the final
newly available move of the original non-pawn. Longer synthetic chains and a
gap in a file test the stopping rule. The world lookup agreed with the local
map on all 190,634 squares in the 56 templates' rectangles plus a two-square
margin. A separate test follows a 30-pawn file across a generated ray and a
placed component. Run `node --test test/white-world-invariants.js` for the
live lookup regressions.

A separate original-geometry check allowed the recapturing pawn to push
off its landing square as well. In all 57 source templates, the four
finite corridor fixtures and all ten shipped machine presets, every target
where this can open a second pawn file already had a static restriction.
The preset check examined 388,980 original Black non-pawn target instances,
including 33,146 with such a second-file release. Sequences involving new
captures of other White pieces or the White capturer vacating a particular
origin depend on the position and the intervening replies. The
[JZ example](white-guardian-roles.md#capture-restriction-diagnostics) shows
why those sequences do not automatically warrant a permanent square ban.

Exposed squares retain their original defended, vulnerable or unsafe
classification. White tries the current occupants of designated defender
squares in order, then other safe physical capturers. A legal capture of Black's
king has absolute priority and ends the game. Every nonterminal capture
preserves original Black non-pawn immobility, including the relevant next Black
blocker reply. Original unsafe targets remain forbidden. [Guardian rules](white-guardian-roles.md)
define the full priority order and mandatory capture targets.

Local standard and release audits exclude register queens and preserve
original construction actors, abstract Black passes, and all confinement
checks. Cross-interior occupancy and actual crossings are checked after every
ply; every legal cross-area destination is checked whenever Black moves next,
including setups. White still acts on the full board of each pocket projection.

The separate register audit uses three physical queens and originally
immobile pawns enabled by their attacks. It expands relevant component-contact
attacks, retains the author's Chebyshev radius 15, and marks a branch safe at
26 checked half-moves. Every actual ply is checked before a locality or horizon
cutoff, unless White's legal king capture has already ended the game. A violation
observed on Black's ply remains a failure. These scope decisions do not change live White play or terminate a
local queen-release search. Exact filtering rules and limits are recorded in
the register guide and report.

The exposed categories, square colors and defender safety calculations were
compared for all 56 templates during the cleanup and are unchanged. The
entrance/interior geometry is unchanged. No construction template changed.

## Viewer and sandbox validation

The full suite uses `node --test --test-concurrency=4 "test/*.js"` on Node
22.14.0. The explicit test directory keeps local historical snapshots out
of the run. On 2026-11-18 all **1,460 tests passed**, with zero failures,
skips or cancellations. The log is `.tmp/white-pawn-chain-policy12-suite.log`.
The focused GUI and exposure run passed all 150 checks. A Chrome inspection
of BLACK Input `(39,42)` showed the orange dashed restriction over the purple
unsafe exposure classification. The HALT inspector showed its nine earlier
restrictions, its exception text and an unmarked rook on `(25,20)`.
`npm run verify:full` passed all six reference hashes and five count checks,
including the universal machine and game simulator. Both assembled fixture
checks also matched their saved results.

The main-line narration restoration passed **61 playback, viewer, status and
Undo checks**, recorded in `.tmp/mainline-narration-tests.log`. These verify full
selected-move reasoning for both sides, cached-action consistency, notices,
stale narration removal and the unchanged concise off-main-line status. This
presentation change does not alter strategy selection or audit results.

Since White capture policy **10**, every physically legal capture of Black's king has
absolute priority in live play, main-line playback, the Black sandbox and all
finite response adapters. Regression fixtures cover competing exposed/authored
captures, stationary and replacement capturers, blocked rays, stale proposals,
release endpoints and a terminal capture that would otherwise unblock a rook.
The audits retain violations already observed on Black's preceding ply.

All three inspection tools use the **White capture restrictions** toggle. Tests cover
marking an empty square, retaining its mark through play and Undo, jumping to
it, and revealing its original blocker. The map is shared across arrangements
with the same original geometry. The per-position candidate report has been
removed. For the untouched JZ fixture, the old report serialized to 75,452
UTF-8 JSON bytes for 407 occupied Black targets. The policy-12 map serializes to
43,869 bytes for 420 fixed targets and can be reused on later turns.

The median retained heap increase for creating the JZ policy and activating
its inspector fell from **2,233,256 to 1,092,904 bytes** (51%). The measurement
used seven fresh Node 22.14.0 processes per version, a mock DOM, the original
JZ board already in memory, and forced garbage collection before and after
activation. The baseline was commit `22913d5`. The fixture and readings are in
`.tmp/static-capture-heap.mjs` and `.tmp/white-pawn-chain-policy12-heap.jsonl`.
Whole-browser memory and rendering performance were not measured.

The saved publications below retain policy 9 and their recorded runtime
provenance. The policy-12 comparison replayed saved examples at their recorded
positions. It matched all **278** standard White choices (208 examples),
**492** release choices (235 examples, using the recorded planning budgets)
and **751** register responses (143 examples, including 432 White waits).
These checks cover sampled continuations. The full search inventories still
describe the rules and bounds used for their original collections.

The four archived HALT counterexamples are separate regression fixtures.
The HALT exception preserves the recorded pawn captures on `(25,15)` and
`(25,16)`. The two preventive lines still match the White chooser at every
recorded response. In the two older lines White can already intercept the
first queen on `(22,18)` at ply 2. Replaying those historical lines still
detects their recorded king-shuttle failures after the ply-6 queen-release
endpoint. See `test/black-deviation-followup-evidence.js`.

Fresh policy-12 standard local searches covered every recorded INC State Top
and BLACK Input arrangement and each of their interiors. All 86 projections
finished with zero failures, pending positions or dropped positions. Register
queens were absent and Black could pass. INC State Top had 9,493 checked Black
turns (1,756 passes) and 1,793 White replies. BLACK Input had 11,711 checked
Black turns (2,434 passes) and 2,433 White replies. The table gives all Black
turns by interior, including the initial turns and passes.

| Component | Arrangements per interior | Interior 1 | Interior 2 | Interior 3 | Interior 4 | Interior 5 | Interior 6 | Interior 7 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| INC State Top | 6 | 1,791 | 1,766 | 1,766 | 2,085 | 2,085 | — | — |
| BLACK Input | 8 | 1,184 | 2,775 | 1,574 | 2,385 | 1,184 | 2,385 | 224 |

The [storage guide](audit-storage.md) records the commands, limits and local logs.

Policy-11 standard-budget JZ searches closed all 16 arrangements in each of
Interiors 7 and 8. Interior 7 had 128 Black turns (64 passes) and 64 White
replies. Interior 8, containing the right-hand example squares, had 48 Black
turns (32 passes) and 16 White replies. Both inventories finished with zero
failures, pending or dropped positions. Run
`node tools/compile-black-deviation-audit.js --source state_blocks/jz.txt --arrangement "Interior 8"`
and repeat with `"Interior 7"`. These are local-piece projections with
register queens absent. The other six JZ interiors were outside these runs.

Implementation checks cover the main viewer, review tools and Black sandbox.
The Black sandbox regressions include human passes, mandatory BLACK-input
captures, release-worker requests and whole-turn Undo/Redo.
`npm run verify` passed all six reference hashes and three construction count
checks.

The main viewer uses one cached programmed move for its yellow preview,
Move button, exact manual response matching and automatic side controls.
Tests cover White-only automatic travel across component boundaries; supported
and unsupported deviations in both directions; both-player deviations; Undo;
input choices; and actual handler behavior for Play, Pause and missing-response
notifications. They also cover cancelled asynchronous legality checks,
rejected manual takeover, stale position loads, worker disposal and failed
programmed moves without automatic retries. The retired response panels and
demo controls have no active interface code.

Interior names change only presentation. All 56 serialized region objects,
omitting their labels, retain SHA-256
`34dd0c60deebb7eb66e18f7a55e96e5ce19d55027cbcf201cd2edca6590a0564`.
`test/interior-area-view.js` also checks the exact area geometry/ownership
digest `e241cd1816bed8846d843ca99f2fef6b542a88af836a85ead8db489fae36870e`.
Saved audit examples normalize labels when displayed; saved search histories,
counts and provenance are unchanged. This interface work does not refresh
the bounded searches below. Presentation edits can change a whole-module runtime fingerprint without
changing the audited move inventory.

## Recorded policy-9 audit collection evidence on 2026-11-11

A fresh standard-audit comparison for HALT top, BLACK Input and
`gate_bottom_to_top` covered **68 arrangements, 13,553 Black turns and 2,787
abstract passes**. Every complete continuation row matched the retained evidence,
with no failed or pending branch. This comparison validates those three sources;
the remaining standard rows retain their recorded collection provenance.

The three-source comparison is `.tmp/nov11-standard-check.json`.
`npm run web:white-strategy` validated 59,168 roles across all 56 templates.

All **30 register roots** were freshly collected under the component-contact,
radius-15 and 26-half-move rules. HALT top then received one larger search;
the other 29 fresh rows were preserved exactly. The final inventory has
**0 detected failures, 2 structural certificates and 28 inconclusive roots**.
It checked **478,767 candidate Black turns**, including **26,312 enabled-pawn
moves**, and expanded **21,394 retained states**. It accepted **255,063 contact
exclusions, 41,378 radius exclusions and 30,774 horizon-safe branches**. Remaining
work comprises **53,777 pending positions** and **5,376 finite-exterior context
stops**, with no dropped frontier states. Candidate checks include the immediate
prefixes of excluded turns; they are not a count of expanded attacks.

All **143 retained register examples / 1,517 plies** passed physical replay,
including **751 exact White-response/resource checks**. Contact decisions,
radius footprints and the 26-ply safe examples were checked independently.
The final HALT replacement changed one source row; hashes verified that the
remaining 29 rows were identical. GUI replay used the published compact data
and dispatched no new probes. Its final limits and totals matched the report.

The retained ordinary local audit has **0 played failures**. Its strongest JZ
followup leaves **15 inconclusive central-pocket arrangements / 44,488 pending
positions**; one of the original sixteen arrangements closed. The ordinary
report also identifies **13 components requiring adjoining context**. These
records retain their original search provenance, apart from the fresh
three-source comparison described above. Their continuation counts were not
increased merely by updating criteria metadata.

All **54 previously inconclusive JZ release projections** received genuine
larger searches: 53 used a 131,072-Black-reply cap, and the release-0 pilot
used 262,144. **Eight closed; 46 remain inconclusive.** The other **1,723
projection records** were verified unchanged and retain their original
collection provenance. No White continuation strategy or local confinement
rule was weakened. The updated release inventory has **1,350 closed variants**,
**8,616,228 checked Black replies**, **631,684 passes**, **5,165,258 endpoints**
and **0 played failures**. It records **108,536 pending positions** separately
from **871 adjoining-context stops and 12 WHITE-input choice stops**.

The 54 new attempts themselves checked **6,698,632 Black replies**, including
**341,049 passes**, and found **4,523,568 endpoint outcomes**. They replace their
earlier records in the complete inventory. The newly closed phases are
release-2, release-8, release-11 and release-20, each with both critical pawns
present and with both absent.

The final release publication passed **21 saved-evidence/publication tests**
and **117 independent GUI, retention and replay tests**. All **235 published
examples / 879 plies** were checked, including **492 exact current White
choices**, both explicitly retained 11-ply closure witnesses and all eight JZ
pocket overlays. Every replayed final board agreed with the GUI; no audit probe
was dispatched. Logs include `.tmp/nov11-final-release-artifact-tests.log`,
`.tmp/final-release-policy-replay.log`, `.tmp/final-release-dom-smoke.log` and
`.tmp/final-release-publication-tests.log`.

These are the remaining budget-inconclusive cases, counting each audited
arrangement, projection or original register root once:

| Audit | Played failures | Inconclusive cases | Pending positions |
| --- | ---: | ---: | ---: |
| Local standard inventory, using the strongest JZ followup | 0 | 15 arrangements | 44,488 |
| White queen release | 0 | 46 projections | 108,536 |
| Register combinations | 0 | 28 component roots | 53,777 |

There are **89 budget-inconclusive cases across these three inventories**.
Context/choice obligations are separate from this total. Increasing the
release budget uncovered more positions in some open variants, even while
eight variants closed. All remaining release truncations are reply-budget
limits, rather than the 128-half-move local release limit. The author's
26-half-move safe cutoff applies only to the register audit.

Source metadata updates must preserve exact continuation counters, histories,
options and unresolved inventories. Such an update is not a new simulation.
Changed continuation semantics require refreshed affected searches or a
documented equivalence argument. Reports retain these distinctions in their
publication provenance.

The setup-only interior placement inventory is distinct from authored release
continuations. It rejects **721 of 257,569 hypothetical placements** for
confinement, including 640 JZ configurations placing White's state queen on
already attacked squares; none is an authored state-queen stop. For example,
a queen placed at `(36,49)` allows pawn `(37,50)` to cross from central Interior
5 into left Interior 7. That conditional invalid setup is not a played failure
of an authored continuation. Full inventory counts remain in release results.

GUI validation uses deterministic DOM/canvas fixtures and actual retained-move
replay. It checks totals, available sources, annotations, resulting boards and
the distinction between accepted limits and unfinished work. It does not claim
measured real-browser frame rates.

Complete output, snapshots and verbose logs remain in ignored `audit-results/`
or `.tmp/`; the upstream GUIs read compact publications. See
[audit storage](audit-storage.md) for the archive locations and size policy.
The extended pipe archive remains byte-identical, SHA-256
`047d3d6da45d57bde99ceb361265e01b56cd97fa9ecbb1bcfb2d2c00b426bb29`.
No extended pipe-crossing search was rerun, resumed or deepened.

The working-tree size guard passed: **7 audit/log publications, 4.71 MiB
combined**. All 160 checked local Markdown links and 32 anchors resolve.
The component templates and `dist/data/templates.json` are unchanged.
