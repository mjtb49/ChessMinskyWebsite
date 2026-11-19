# Separate register-queen attack audit

Static exposed-square coverage does not test combinations of register-queen
attacks. The register-queen inventory is separate from both the ordinary local
Black-deviation audit and White queen-release searches. Those two inventories
continue to exclude register queens. This inventory combines outside attacks
and their newly enabled local consequences without mixing ordinary interior
play into the search.

The saved publication below was collected under policy 9. The live responder
uses policy 12, including terminal king priority and fixed blockade squares
that account for successive Black pawn pushes outside HALT.
The counts and witnesses below describe the original collection.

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

White first makes any legal capture of Black's king, ending the game immediately.
Among nonterminal responses, a queen on a defended or vulnerable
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
current target. The audit checks the actual capture and next-blocker safety
without repeatedly calculating an informational later same-target chain.
Its capture diagnostic says `current-capture-only`. Neither a later-chain shortfall nor
defender depletion creates a failure. Captured queens never replenish the reserve.

## Strict failure conditions

Checks run after every actual ply until the game ends, before a later recapture
could hide the event:

1. A register queen actually steps onto a square in the component's original
   interior. Sacrificial entry still fails; survival is not required.
2. Any originally immobile Black non-pawn gains even one legal move. The move
   need not be played. A diagnostic target is labelled available and unplayed.
3. An enabled original Black pawn reaches the original bottom row or below it.
   This uses `y <= minY`, including arrival at the edge before White can reply.

There is no HALT-rook exception in this separate immobility criterion.
An actual White king capture ends the game; no post-win construction check can
veto it. Any violation already observed on the preceding Black ply remains a
failure, even when White could next capture Black's king.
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
position arbitrarily far outside the component. Moves beyond its bounds retain explicit context obligations, even when a quiet
departure might otherwise lack component contact: boundary handling occurs
before contact classification, and its continuation has not been tested. State, edge and frontier cutoffs remain inconclusive;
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
moves and `graphExhausted: false`. The vertical-wall and pipe-quantum
templates satisfy this predicate.

A second certificate uses the 26-half-move horizon. With no forbidden interior,
protected non-pawn or mandatory capture exception, only an eligible pawn
reaching the bottom could violate the criteria. Each physical Black pawn move
descends exactly one rank. A pawn initially unable to move also needs at least
one earlier Black turn before its descent can begin. HALT Middle requires at
least 27 Black turns and each non-leaking pipe crossing at least 14. Only 13
Black turns are available. The leaking crossings can reach the relevant ranks
sooner and retain their search obligations.

The same argument leaves 23 non-pipe roots open. In 13 of them a queen can
threaten an interior or a protected non-pawn, which also needs checking.
In the ten remaining wall and HALT-bottom roots the pawn distance only gives
a lower bound of eight or ten Black turns. A White blocker may move or be
captured within the thirteen turns available. These positions need continuation
evidence beyond the rank count.

The other searches still distinguish physical exterior queen arrangements.
Returning a surviving queen to an abstract reserve would need an additional
proof: a White capture can uncover that queen, causing a later capture from a
different defender square and enabling a pawn. The audit keeps those occupancy
effects rather than treating an unproved reduction as a completed search.

The original defended, vulnerable and unsafe classifications govern the live
capture policy and exposed-square display. The successful local-only release
branches do not establish the separate register-queen claim.

## Relevant attacks and the 26-half-move rule

The audit follows actual component incursions and captures, not arbitrary quiet
queen movement around the exterior. Its fixed contact domain contains original
occupied squares, the original interior and finite authored entrance cells.
It includes a queen arriving at or vacating such a square, every actual Black
or White capture, a queen physically controlled by a component White piece,
and a surviving queen on an unsafe target. A remote sacrifice remains relevant
when White captures it from a component square, even outside the template bounds.

It also retains changes to eligible-pawn moves, actual White capture relations
of eligible pawns, and stationary surviving queens' capture/blocker relations.
Thus moving a far queen that shields another attacker or vacates a relevant
blocker is not discarded merely because the destination is distant. Eligible
pawn moves and abstract Black passes are always included. An unsafe queen is
left uncaptured and its relevant attacks continue normally.

A quiet queen turn without any of these current effects is excluded under the
author's component-contact model. Its actual Black/White prefix is checked,
then its continuation is counted separately from untested work. Such exclusions
are search assumptions, not a proof that all future exterior manoeuvres are
mathematically equivalent. Initial legal arrivals are screened so that actual
captures, interior breaches and blocker effects cannot disappear from the root
inventory; quiet irrelevant arrivals never become continuing frontier nodes.

The author additionally designates a branch **safe after 26 half-moves**.
Every physical move and abstract Black pass or White wait counts as one
half-move. Immediate invariant checks run first, including at the cutoff itself.
Only a branch without a detected violation through that point receives an
`author-horizon-safe` result. No 27th move is searched, and no `ply-budget`
pending position is created. This is the author's finite audit rule, not a
claim that longer continuations were explored. Node, edge and frontier limits
can still leave a search inconclusive before it reaches the horizon.

## Supplementary radius-15 locality

The author designates radius 15 as the register-combination analysis rule.
Every register audit uses this rule. Radius-pruned continuations are accepted reductions within this declared
model, counted separately from unresolved budget frontiers.

The first relevant physical queen arrival and its checked White reply establish
a fixed anchor. Irrelevant exterior arrivals do not establish continuing states. Chebyshev distance is the largest coordinate
difference. Every later register-queen turn, including moves by an already
admitted queen, is tested for interaction with that anchor. The footprint
includes actual changed squares, the White capturer's current and original
squares, changed eligible-pawn moves, and changed nearby White attacks or
stationary other-queen rays. A distant sacrifice that vacates a nearby defender
or blocker therefore remains in scope. A queen's own relocation is not counted
as a change to another stationary queen's ray.

Every actual Black and White ply is checked before a continuation can be
pruned. All initial replies are enumerated; all enabled original pawn moves
and abstract passes remain eligible regardless of distance. The first departure
from the focus changes a nearby square and is retained. A later independent
distant queen turn is pruned under the trusted rule, even if that queen could
return toward the focus on some future move. Such hypothetical distant
combinations are excluded by the author-approved scope, not by a separately
proved movement-equivalence theorem.

The fixed anchor and original actor identities are retained in state keys.
White-to-move keys retain the preceding position while forming the first
anchor. Afterward, an already retained identical successor supplies the same
future board; pruned arrivals remove their White key so they cannot suppress
another in-scope arrival.

Completion means completion of the component-contact, radius-15, 26-half-move
model. Accepted contact/radius exclusions and horizon-safe branches do not
themselves make a result inconclusive. Unexpanded positions and actual
node, edge or frontier cutoffs still do; finite exterior stops retain
their separate context requirements. The spatial and original-root limits
above remain applicable, so a closed row is not an unbounded-exterior proof.

## Run and review

```powershell
npm run audit:register
npm run audit:register:check
```

Both commands execute the component-contact audit with fixed radius 15 and
a fixed 26-half-move safe horizon. Normal collection uses 3 queens, halo 2,
1,024 nodes, 20,000 Black turns and a 25,000-position frontier cap. With no explicit budget override, the check command reads the saved
report's exact options before recomputing its deterministic evidence. It is
not a read-only report check. Obsolete mode selections and non-15 radius values
are rejected, including in per-source options. The horizon is also fixed: non-26
`maxPlies` values are rejected, and there is no `--max-plies` override.

To inspect without running searches, open
[Register-queen combinations](../dist/black-deviation-review.html?report=register).
The GUI shows accepted contact/radius exclusions and horizon-safe outcomes
separately from unresolved search work and replays their actual checked prefixes. Reserve admissions, abstract
waits, actual violations and available-but-unplayed diagnostic targets remain
distinct. Every component's exact counts are independent of its small retained
example list.

The collector archives complete output in ignored `audit-results/` and
publishes compact counts and representative histories. It never resumes or
overwrites the archived extended pipe audit. New pipe probes use only the
ordinary limits above. See [audit storage](audit-storage.md) for storage limits.

To repeat a selected component without overwriting the published inventory:

```powershell
node tools/compile-register-queen-audit.js --source state_blocks/jz.txt --workers 1 --output .tmp/register-jz-reproduced.json
```

## Collected results on November 19, 2026

All 30 original component roots were checked under White policy 13 with three physical register queens, finite halo 2, trusted Chebyshev radius 15 and the author’s 26-half-move horizon. The separate register audit continues checking after either side liberates a White queen. Each row records its actual budget. Ordinary non-pipe roots allowed 2,048 states and 40,000 Black turns, HALT top allowed 6,144 states and 120,000 turns, and the four pipe crossings retained their ordinary 1,024-state, 20,000-turn limits. The frontier cap was 25,000.

**5 roots closed, 0 showed a played failure and 25 remain budget-inconclusive.** 79,438 pending positions and 12,376 finite-exterior context stops remain. 5 roots have structural certificates. This result uses the declared exterior and horizon assumptions.

| Quantity | Count |
| --- | ---: |
| Actual invariant or White-policy failures | 0 |
| Black turns tested | 799,040 |
| Queen move prefixes | 731,617 |
| Activated-pawn moves | 34,749 |
| Abstract Black passes | 32,674 |
| Initial candidates tested | 88,123 |
| Initial candidates enumerated | 88,123 |
| Expanded positions | 33,506 |
| Irrelevant exterior continuations | 391,268 |
| Trusted radius exclusions | 63,953 |
| Checked branches reaching 26 plies | 55,725 |
| Partly expanded pending positions | 832 |
| Unexpanded pending positions | 78,606 |
| Dropped pending positions | 0 |
| Enumerated Black replies still untested | 963,568 |

### Complete original-root inventory

Each component path below pairs with arrangement ID `original-root`. Pending positions, finite-context stops and accepted horizon leaves have distinct meanings. A certificate row is settled by its stated argument; it has no enumerated turns.

| Component | Outcome or certificate | Black turns | Enabled pawn moves | Contact exclusions | Radius exclusions | Safe at 26 | Context stops | Pending |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `state_caps/inc_state_top.txt` | inconclusive | 40,000 | 324 | 16,554 | 1,918 | 7,251 | 517 | 1,246 |
| `state_caps/jzdec_state_top.txt` | inconclusive | 40,000 | 150 | 22,234 | 1,578 | 4,333 | 279 | 1,427 |
| `state_caps/black_input_state_top.txt` | inconclusive | 40,000 | 248 | 22,354 | 1,049 | 2,722 | 624 | 997 |
| `state_caps/halt_state_top.txt` | inconclusive | 46,781 | 0 | 31,632 | 1,692 | 0 | 0 | 1,816 |
| `misc/inc_state_middle.txt` | inconclusive | 40,000 | 544 | 19,807 | 4,613 | 2,481 | 740 | 1,873 |
| `misc/jzdec_state_middle.txt` | inconclusive | 40,000 | 406 | 22,710 | 5,618 | 2,952 | 382 | 2,133 |
| `misc/black_input_state_middle.txt` | inconclusive | 40,000 | 552 | 25,861 | 3,101 | 651 | 700 | 1,714 |
| `misc/halt_state_middle.txt` | pawn-distance-beyond-horizon | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `state_caps/inc_state_bottom.txt` | inconclusive | 40,000 | 370 | 31,518 | 6,075 | 0 | 0 | 1,689 |
| `state_caps/jzdec_state_bottom.txt` | inconclusive | 40,000 | 164 | 31,945 | 5,198 | 0 | 0 | 2,541 |
| `state_caps/black_input_state_bottom.txt` | inconclusive | 40,000 | 286 | 16,315 | 2,389 | 5,730 | 516 | 1,244 |
| `state_caps/halt_state_bottom.txt` | inconclusive | 28,665 | 2,188 | 14,725 | 5,958 | 0 | 0 | 3,804 |
| `misc/wall_bottom_right_corner.txt` | inconclusive | 17,941 | 2,009 | 6,446 | 1,592 | 0 | 0 | 5,914 |
| `misc/wall_bottom_left_corner.txt` | inconclusive | 23,574 | 2,031 | 14,309 | 583 | 0 | 0 | 4,681 |
| `misc/wall_hole_r.txt` | inconclusive | 28,962 | 3,921 | 8,757 | 1,080 | 3,949 | 1,085 | 6,094 |
| `misc/wall_hole_l.txt` | inconclusive | 31,879 | 2,380 | 8,429 | 1,274 | 2,791 | 1,443 | 7,083 |
| `misc/wall_right_t.txt` | inconclusive | 17,977 | 2,009 | 5,689 | 1,809 | 0 | 0 | 6,472 |
| `misc/wall_left_t.txt` | inconclusive | 20,275 | 2,035 | 10,835 | 488 | 0 | 0 | 4,943 |
| `misc/wall_top_right_corner.txt` | inconclusive | 18,612 | 2,041 | 6,559 | 1,751 | 0 | 85 | 6,049 |
| `misc/wall_top_left_corner.txt` | inconclusive | 34,033 | 2,213 | 20,753 | 931 | 0 | 826 | 4,923 |
| `misc/wall_horizontal.txt` | inconclusive | 19,365 | 2,030 | 7,655 | 2,851 | 0 | 0 | 4,856 |
| `misc/wall_vertical.txt` | empty-failure-domains | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `state_blocks/black_input_gate.txt` | inconclusive | 40,000 | 779 | 13,865 | 3,307 | 6,525 | 1,601 | 1,631 |
| `state_blocks/jz.txt` | inconclusive | 40,000 | 371 | 12,506 | 1,940 | 6,143 | 1,099 | 1,224 |
| `state_blocks/gate_bottom_to_top.txt` | inconclusive | 40,000 | 770 | 9,802 | 3,771 | 4,519 | 2,397 | 2,208 |
| `misc/pipe_l_leak.txt` | inconclusive | 11,319 | 3,442 | 4,171 | 1,441 | 1,402 | 0 | 1,264 |
| `misc/pipe_l_no_leak.txt` | pawn-distance-beyond-horizon | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/pipe_r_leak.txt` | inconclusive | 19,657 | 3,486 | 5,837 | 1,946 | 4,276 | 82 | 1,612 |
| `misc/pipe_r_no_leak.txt` | pawn-distance-beyond-horizon | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/pipe_quantum.txt` | empty-failure-domains | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

### Evidence and validation

The [compact report](../dist/data/register-queen-audit.json) is 551,144 bytes and includes 134 replay examples. Every root retains its exact outcome, counters and limits. Full evidence is archived at `audit-results/register-queen-audit-f4724b4f8d95973d9a5898cb41bc1d11d65d13c4c50a10ec7ee4d64584328f44.json`, SHA-256 `f4724b4f8d95973d9a5898cb41bc1d11d65d13c4c50a10ec7ee4d64584328f44`. Runtime and collection provenance are recorded with the report. The November 18 collection had identical complete rows and limits. Its full archive has SHA-256 faa71dce61b370bc5a1349c4beda5c37f39d1ef20983071935caebff0d8ec6a8. The November 11 collection is preserved at `audit-results/register-queen-audit-17f48e266449eb918cbfb94c76dcf6af3594dbfa7fa56b4605a40b3cf51c5378.json`.

Use `npm run audit:register:check` to repeat the published limits. The four ordinary crossing rows are independent of the archived extended pipe investigation. See [validation](validation.md) and [audit storage](audit-storage.md) for verification and provenance.
