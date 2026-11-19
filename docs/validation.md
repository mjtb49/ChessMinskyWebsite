# Implementation and deviation validation

This record accompanies the current local-piece, White queen release and
register-attack publications and the current viewer interfaces. Exact source/pocket counts and unresolved
identifiers are in [standard results](black-deviation-results.md),
[the JZ standard followup](black-deviation-local-followup.md),
[release results](white-queen-release-results.md), and
[register results](register-queen-audit.md).

## WHITE-input entrance and responder checks

Comparing the previous and corrected geometry across all 167,246 squares of
the 56 component templates found two changed classifications. In each
WHITE-input transition entrance (39,42) now belongs to Interior 2, and
(40,42) through (43,42) form the horizontal entrance ray. The exact bishop
re-entry sequence runs in the sandbox and translated machine viewer through
the physical wall queen move on (27,30).

In central JZ, one regression physically blocks both approaches to (55,43)
while leaving a different Black pawn available on (51,49). White stops.
Removing the file blocker restores Q×(55,43), including when a saved plan
points at the other pawn. Another regression plays both bishop captures,
discards the saved continuation, and checks the return from (53,49) to (55,49)
using the physical move history. [JZ regressions](../test/white-queen-release.js)

All 1,570 Node tests passed on the final original-target implementation.
The 1,470 tests independent of the two published-evidence and reviewer suites
ran while the searches finished. The remaining 100 ran against the final
publication. Chrome loaded the 158-projection report, selected the right-hand
WHITE entrance and stepped through a replay with zero JavaScript errors.
The reviewer harness also replayed all 51 retained examples through 149
physical or abstract plies. [Current release results](white-queen-release-results.md)

The background-tab regression runs a second programmed move while hidden
for White only, Black only and both sides. Each setting and the already
prepared response survive the tab switch. The main viewer's cold transfer
and White response timings are in the [performance measurements](lazy-generation.md).

The ordinary confinement audit under policy 14 tested 356,247 Black turns,
including 42,246 abstract passes, with zero failures. Of 52 component rows,
38 closed at their recorded bounds, 13 required context and JZ remained
budget-limited. The larger policy 13 JZ confinement collection is historical.
A fresh construction verification reproduced the six exact outputs and five
larger counts, including the 2,106,382,126-piece simulator. The assembled
boundary check reproduced 56 cases in five machines. [Standard results](black-deviation-results.md)

## November 19 manuscript checks and earlier collections

The author specifies the central JZ route after `Q×(54,49)` as
`(55,49) → (58,46) → (55,43) → (56,44)`, with the immediate
`(55,49) → (55,43)` shortcut when available. A conditional obstruction on
the file verifies the full route. Reopening a saved long route on a clear file
selects the shortcut. In the original setup White pushes `(55,42) → (55,43)`,
then plays `B(54,41) → (55,42)`. That sixth White turn unblocks the queen
on `(53,40)`. The pawn push alone still leaves a full row of White pieces
on rank 41.

All 69 legal physical local Black replies and the abstract pass immediately
after the critical capture permit the move to `(55,49)`. Three also offer
a safe gate-bishop capture. After a Black pass and the move to `(55,49)`,
69 of the 70 next local choices permit the direct file capture. The other
choice puts a capturable gate bishop on `(55,48)`. In the line
`…B(62,55) → (56,49)`, White takes that bishop. If the other bishop then
goes to `(50,45)`, White rejoins on `(55,49)` and the wall opens on White's
seventh turn against subsequent passes.

After those same two physical Black bishop moves, both JZ setups (both
critical pawns present or both absent) were searched independently. Each
exhausted all 3,832 subsequent Black turns and stopped by actual ply 17.
Under release audit 9 each reached 2,371 newly mobile queens and 166
actual first non-state queen moves, for 2,537 successful endpoints.
There were zero unsupported
responses, failures or pending positions. The November 18 strategy had 46
unsupported responses per setup after this prefix. The [archive
record](audit-storage.md) distinguishes these conditional results from the
searches that start before either bishop moves.

The two full central JZ `release-4` searches also closed under policy 13.
Starting before either physical bishop move, each exhausted 113,721
Black replies, including passes, and reached a maximum depth of 25 plies.
Each recorded 61,624 geometric liberations and 7,181 actual first queen
moves. Neither left a pending position, an unsupported reply or a safety
failure. These are two of the 46 historically budget-limited JZ starts.

In both central JZ setups the Black bishop on `(56,51)` guards its partner
as that bishop takes the White pawn on `(59,48)`. The former policy rejected
the wall guardian because it applied the state queen's defense rule to every
White piece. White now plays `B(60,47)×(59,48)` immediately on ply 9.
The pawn on `(59,49)` remains blocked. Both original queens on `(60,46)`
and `(61,46)` acquire physical moves. The [viewer and audit regression](../test/jz-guardian-endpoint-priority.js)
checks both setups and the confinement of the original Black pieces after
each subsequent full-component Black reply, including a pass.

Release audit 9 also covers the case where the Black bishop's capture itself
gives a White queen a move. When an eligible guardian can safely recapture,
the audit plays that move first, checks the resulting position, and records
the actual ply that satisfies the release condition. An eligible wall queen
can make the recapture herself. A third Black defender still prevents a
guardian from taking a gate bishop under the mutual-defense exception.
The finite-board and main-viewer regressions also cover a third defender
that is itself an original mobile gate bishop.

In both joined WHITE-input entrances, the sandbox and assembled viewer
replay the six Figure 22 moves after the capture on `(38,41)`. They agree on
each physical response when Black passes, when the bishop stays on
`(38,39)`, and when it returns immediately to `(39,40)`. In the later
bishop re-entry line, a further Black pass lets White take the bishop and
finish the release. When Black instead moves the bishop from `(38,41)`
to the internal square `(39,42)`, White plays the prescribed pawn, rook and
queen moves. Both hands pass the actual-ply confinement checks. [Figure 22 regressions](../test/manuscript-critical-targets.js)

In Figure 27 the programmed queen now takes x27 when the other fork arm r23
is guarded. She can step away from the newly opened pawn file while still
covering x27. Only the pawns that clear the wall ahead advance. The
[sandbox regression](../test/black-deviation-release-session.js) checks that
the original wall queen can move within five White turns and that both pawns
below x27 stay in place.

The bishop-interruption comparison used a physical Black move from each
recorded position and passes thereafter. Across the two samples there were
169 distinct interventions. Both policies reached the same intervening board
in 166 cases, and every one liberated a queen. In those paired lines 67
saved one White turn and 99 tied, reducing the total from 1,625 to 1,558.
In three other JZ lines the author's new route diverged before the recorded
intervention. Each reached liberation at ply 11 when the probe followed
the recorded Black choices where legal and otherwise passed. Those three
have no matched speed comparison. Exact branch counts and
outstanding positions belong to the [branching audit](white-queen-release-results.md).

With Black passing throughout, the final strategy liberated an original
non-state queen in 302 of the 371 authored openings. In all 302 the next
live White response moved an original non-state queen. Of the other openings,
61 needed adjoining geometry, six ended in a Black-king capture and two
required the player's WHITE-input choice. Across the 302 releases a verifier
tried removing each quiet pawn or state-queen move, keeping the original
actors, capture victims and the newly available queen move. Of 1,389 such
edits, 203 preserved the physical line. All 203 omit a move explicitly
prescribed in Figure 5. This checks single-move deletions under Black passes.
The [archive record](audit-storage.md) gives the replay data and commands.

The independent browser export reproduced all 354 generated files
byte-for-byte, including all 332 spatial chunks and the 75,251-byte packed
template catalog. See the [main viewer measurements](lazy-generation.md#main-viewer-download)
for the assets actually transferred on an initial visit.

### Implementation and safety checks

All **1,540 tests passed** with `npm test -- --test-concurrency=3` on the
policy 13 source, with zero failures, skips or cancellations. The separate
23-test sparse-viewer invariant run also passed.
`npm run verify:full` reproduced six exact construction outputs and all
five larger counts, including the 2,106,382,126-piece game simulator.
`npm run web:white-strategy` validated 59,168 original White roles and
5,736 fixed White capture squares across the 56 exported templates.

The standard confinement search tested all 4,620 initial local actions in
564 arrangements across 52 components. After 357,059 Black turns, 38
components closed at the ordinary limits, 13 required adjoining geometry
and central JZ needed the [larger followup](black-deviation-local-followup.md).
The register-attack search tested 799,040 Black turns across 30 roots.
Five roots closed and 25 remained budget-inconclusive. Neither safety audit
recorded a violation. Both continued past White queen liberation. The 134
retained register examples also replayed all 1,361 plies and reproduced
all 673 White responses. [Register results](register-queen-audit.md)

The final release collection checked **2,779,087 Black replies** across
1,777 projections. It closed 1,382, including all 1,366 previously closed
projections. Of the rest, 329 required adjoining geometry only, 12 required
an external input choice only, and 54 reached a search or White-planning
limit. One of those 54 also had a branch requiring adjoining geometry.
There were zero played failures. The separately replayed Figure 22 bishop
re-entry still leaves White without a verified continuation. The published
report passed 111 evidence, reviewer and retention checks. [Release results](white-queen-release-results.md)

## November 18 collection

Queen-release audit 8 accepts a newly mobile original non-state White queen,
an actual move by one, or a terminal Black-king capture. A liberation witness
ends at the change in occupancy, with the queen's available move stored
separately. The local confinement and register-attack audits continue their
checks. In one central JZ release, White's bishop moves from `(64,63)` to
`(65,64)` at ply 15. That opens `(64,63)` to the queen on `(65,62)`.

The shared release planner now lets a pawn stop as soon as it has cleared
the square another White piece needs. In a disturbed JZ line, the original
queen on `(36,47)` gains a move in nine further White turns against outside
tempi; the earlier candidate required fourteen. In the pristine dual gate
that strategy opened a wall queen on White's sixth turn using the light
intermediate square corrected in the November 19 implementation.

The disputed JZ decision also has an alternating check. After the eighth
actual Black turn the gate bishop stands on `(57,50)` and the White pawn has
reached `(36,51)`. White takes the Black pawn on `(37,50)` with the state
queen from `(35,50)`. The table gives counts **per critical-pawn setup**. The
intact and both-absent setups were searched independently. All scoped Black
replies and passes were allowed after each prefix. Every row closed with zero
failures and zero pending positions.

| Actual plies before the decision | Subsequent Black turns | Abstract passes | Liberation leaves | Latest total ply |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 1,549 | 135 | 986 | 25 |
| 12 | 468 | 40 | 353 | 23 |
| 14 | 460 | 38 | 349 | 23 |
| 16 | 151 | 12 | 140 | 21 |

Against two passes, the White pawns on `(35,49)` and `(35,48)` each advance
once after the queen capture. The queen on `(36,47)` can then enter
`(35,48)`. The searches begin at different positions along the same line, so
their counts overlap. Each conclusion is conditional on its stated prefix.

Against repeated abstract Black passes, all 1,777 authored projections were
run with both strategies. The number that reached geometric liberation rose
from 1,462 to 1,474. Among the 1,462 common releases, 56 were one White turn
faster and the other 1,406 took the same number of turns. The twelve newly
successful starts belong to the left and right transition entrances with
WHITE input. These counts include each authored pocket projection. The
branching audit separately varies Black's responses.

For the 46 historically hard JZ projections, a second comparison tried every
legal *physical* first Black reply, then used passes. All 1,154 paired lines
reached liberation with both strategies. The revised strategy used fewer
plies in 80 lines and the same number in 1,074, saving 132 White turns across
the sample. This experiment fixes the later Black choices.

The [adapter regressions](../test/manuscript-release-adapters.js) exercise
actual assembled and sandbox play for both BLACK-input captures and the
sidestep to ah44, ignoring the af11 sacrifice, the critical pipe crossing and
the two captures at the transition entrance. A joined-board check follows an
original Black bishop in a *second* JZ block after it moves: an adjoining pawn
can vacate its diagonal, giving that bishop a destination in another interior.
The live response checks this even when the bishop falls outside the anchor
component's planning crop.

The November 18 policy-12 confinement audit checked all 4,620 initial local
actions across 52 components and 564 arrangements or pocket projections.
Its 357,059 Black turns included 42,246 abstract passes. At ordinary limits,
38 components closed in the local model, 13 required adjoining context and
central JZ retained pending positions. The November 19 policy-13 followup
independently closed all 16 central JZ arrangements in 7,501,946 Black turns,
including 639,506 passes. Every complete result row matched the earlier
larger policy-12 search, with zero failures, pending states or omitted states.
The followup records how the final guardian rule applies to these exact
configurations. [Larger JZ followup](black-deviation-local-followup.md)

Both the final 52-component ordinary collection and the 30-root register
collection reproduced every full component row, including omitted witnesses,
from the preceding runtime. The register audit checked 799,040 Black turns
with zero played failures. Three formerly open roots gained horizon
certificates, leaving 25 budget-inconclusive roots with 79,438 pending
positions. Actual replay checked all 134 register examples, including 1,361
plies, and reproduced all 673 White responses. A separate tactical sample
prioritizing unsafe and restricted queen landing squares checked 4,929 Black
turns across eleven state components without finding a violation. This sample
does not close an open root. See [register results](register-queen-audit.md).

### Checking for unnecessary White moves

An independent November 19 replay checked one original interior per authored
opening on the November 18 strategy. Black passed on every turn. Of the 371
openings, 298 reached geometric liberation. In all 298 the next live White
response moved an original non-state queen. Of the other openings, 65 reached
the edge of the supplied geometry, six ended with a Black-king capture and two
required the player's WHITE-input choice.

For each successful line the verifier tried removing every quiet White pawn
or state-queen move in turn. Every remaining move had to use the same original
actor, land on its recorded destination and capture the same original victim.
A queen could go directly to her next destination if the shortened path was
legal. Success required the same original wall queen to gain the same move.
Of 1,371 attempted omissions, 203 were geometrically possible. All 203
removed a move in the seven-move gate example printed in Figure 5. Thus none
of these lines contained a removable quiet move outside the printed sequence
under this test. Black interventions and continuations requiring several
changes of destination need separate checks. The [stored
replays](audit-storage.md) include all attempts that survived the geometry check.

The [main viewer transfer measurements](lazy-generation.md#main-viewer-download)
cover a cold load through the first programmed preview and the first move.
The construction verifier matched the exact small machines and completed the
count-only builds through the 2,106,382,126-piece game simulator. The assembled
geometry checks reproduced all 56 boundary cases and 66 pawn-deviation cases.

## Rules under test

White capture policy **13** retains the policy-12 restrictions on contiguous files of Black pawns that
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

## Earlier viewer and sandbox validation

The November 18 strategy passed **1,494 tests**, with zero failures, skips or
cancellations, using `node --test --test-concurrency=2 "test/*.js"` on
Node 22.14.0. The explicit test directory keeps local historical snapshots
out of the run. The log is `.tmp/nov18-final-white-strategy-suite.log`.
The focused GUI and exposure run passed all 150 checks. A Chrome inspection
of BLACK Input `(39,42)` showed the orange dashed restriction over the purple
unsafe exposure classification. The HALT inspector showed its nine earlier
restrictions, its exception text and an unmarked rook on `(25,20)`.
`npm run verify:full` passed all six reference hashes and five count checks,
including the universal machine and game simulator. Both assembled fixture
checks also matched their saved results.

Fresh Chrome checks on the revised site loaded 31 resources through the first
programmed move and fetched no audit report. The packed release reviewer
stopped at the bishop move for the 15-ply JZ liberation. It left the queen
on `(65,62)` and its destination `(64,63)` empty, disabled the Next button
and restored the notice correctly after stepping back and forward.
The [transfer measurements](lazy-generation.md#main-viewer-download) cover
both compressed and uncompressed hosting.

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

The November 11 archives retain policy 9 and their recorded runtime
provenance. The original policy-12 comparison replayed their examples at recorded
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

When the interior labels were renamed, the 56 serialized region objects,
omitting their labels, retained SHA-256
`34dd0c60deebb7eb66e18f7a55e96e5ce19d55027cbcf201cd2edca6590a0564`.
The later (39,42) correction assigns one additional square to Interior 2 in
each WHITE-input entrance. The current geometry and ownership digest in
`test/interior-area-view.js` is `2b595348e438f5f5ee8f162d76abf6437b70dedab7486784b083a7f7b727f6d8`.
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

All **30 register roots** were collected under the component-contact,
radius-15 and 26-half-move rules. HALT top then received one larger search;
the other 29 rows were preserved exactly. The November 11 inventory had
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

The November 11 ordinary local audit had **0 played failures**. Its JZ
followup left **15 inconclusive central-pocket arrangements / 44,488 pending
positions**; one of the original sixteen arrangements closed. The ordinary
report also identified **13 components requiring adjoining context**. These
records retain their original search provenance, apart from the fresh
three-source comparison described above. Their continuation counts were not
increased merely by updating criteria metadata.

All **54 previously inconclusive JZ release projections** received genuine
larger searches: 53 used a 131,072-Black-reply cap, and the release-0 pilot
used 262,144. **Eight closed and 46 were still inconclusive on November 11.** The other **1,723
projection records** were verified unchanged and retain their original
collection provenance. No White continuation strategy or local confinement
rule was weakened. That release inventory had **1,350 closed variants**,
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

These were the budget-inconclusive cases on November 11, counting each audited
arrangement, projection or original register root once:

| Audit | Played failures | Inconclusive cases | Pending positions |
| --- | ---: | ---: | ---: |
| Local standard inventory, using the strongest JZ followup | 0 | 15 arrangements | 44,488 |
| White queen release | 0 | 46 projections | 108,536 |
| Register combinations | 0 | 28 component roots | 53,777 |

There were **89 budget-inconclusive cases across those three inventories**.
Context/choice obligations are separate from this total. Increasing the
release budget uncovered more positions in some open variants, even while
eight variants closed. All release truncations in that collection were reply-budget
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

The earlier capture-policy validation passed the working-tree size guard with **7 audit/log publications, 4.71 MiB
combined**. Its 160 checked local Markdown links and 32 anchors resolved.
The component templates and `dist/data/templates.json` are unchanged.
