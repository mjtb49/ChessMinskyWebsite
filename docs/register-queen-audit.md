# Separate register-queen attack audit

Static exposed-square coverage does not test combinations of register-queen
attacks. The register-queen inventory is separate from both the ordinary local
Black-deviation audit and White queen-release searches. Those two inventories
continue to exclude register queens. This inventory combines outside attacks
and their newly enabled local consequences without mixing ordinary interior
play into the search.

The executable capture policy is version 10. The saved publication below was
collected under policy 9 and has not been rerun for the terminal king-priority
change. Its exact counts and witnesses remain evidence under that recorded
policy; the current diagnostic overlays do not update the collection.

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
moves and `graphExhausted: false`; it does not invent graph coverage. The current
vertical-wall and pipe-quantum templates satisfy the predicate. The four pipe
crossings have eligible pawns and therefore still require actual searches.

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

## Collected results — 2026-11-11

All **30 original component roots** were freshly collected with version 6. **29 sources used 1,024 nodes / 20,000 Black turns**; **HALT-top used a larger 4,096-node / 80,000-turn attempt**. All sources used three physical queens, halo 2 and a 25,000-position frontier cap. The author's **component-contact / radius-15 / 26-half-move** model applied everywhere. All evidence was collected under this runtime. The larger HALT row replaced only that source; the other 29 fresh rows remained byte-for-byte identical. The four pipe crossings used only these ordinary budgets; the extended pipe archive was untouched.

The collection checked **478,767 candidate Black turns**, including **431,654 queen-move prefixes**, **26,312 enabled-pawn moves**, and **20,801 abstract Black passes**. Initial legal-reply screening covered **91,682 / 91,682** candidates; that count includes quiet arrivals whose continuing branches were then excluded. It recorded **0 actual invariant or White-policy failures**.

The contact rule excluded **255,063 irrelevant exterior continuations** (226,548 admissions and 28,515 existing-queen turns). Supplementary radius pruning discharged **41,378 continuations** (40,029 admissions and 1,349 existing-queen turns). **30,774 branches reached 26 checked half-moves and were designated safe under the author's horizon rule.** These are separate accepted outcomes, not unfinished search positions. After excluding irrelevant queen prefixes, 176,591 other checked queen candidates remain; this is not an expanded-attack count, because it also includes transpositions, context stops and accepted horizon/radius leaves. The exact number of expanded retained states is 21,394.

**2 components have empty-failure-domains certificates**, **0 additional components closed the declared search model**, **0 have only finite-context requirements**, and **28 remain inconclusive**. There are **53,777 pending positions**, **5,376 finite-exterior context stops**, and **0 dropped frontier states**. Zero detected failures therefore does not establish that every component search has closed.

### Complete original-root inventory

Every row uses arrangement ID `original-root`; the component path and that ID identify every unresolved search. “Certificate” discharges immutable failure domains without graph enumeration. Accepted exclusions and safe horizon leaves are separate from the pending column.

| Component | Result | Checked Black turns | Enabled-pawn moves | Contact exclusions | Radius exclusions | Safe at 26 | Pending |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `state_caps/inc_state_top.txt` | inconclusive | 20,000 | 123 | 11,444 | 1,220 | 2,131 | 1,047 |
| `state_caps/jzdec_state_top.txt` | inconclusive | 20,000 | 62 | 16,879 | 1,334 | 2 | 1,371 |
| `state_caps/black_input_state_top.txt` | inconclusive | 20,000 | 129 | 9,524 | 360 | 2,457 | 681 |
| `state_caps/halt_state_top.txt` | inconclusive | 31,976 | 0 | 21,716 | 1,251 | 0 | 1,250 |
| `misc/inc_state_middle.txt` | inconclusive | 20,000 | 334 | 13,721 | 2,901 | 284 | 1,564 |
| `misc/jzdec_state_middle.txt` | inconclusive | 20,000 | 157 | 14,583 | 3,241 | 0 | 1,874 |
| `misc/black_input_state_middle.txt` | inconclusive | 20,000 | 380 | 14,692 | 2,200 | 154 | 1,223 |
| `misc/halt_state_middle.txt` | inconclusive | 20,000 | 666 | 15,916 | 1,632 | 0 | 1,163 |
| `state_caps/inc_state_bottom.txt` | inconclusive | 20,000 | 172 | 15,316 | 2,879 | 0 | 1,475 |
| `state_caps/jzdec_state_bottom.txt` | inconclusive | 20,000 | 2 | 16,421 | 1,250 | 0 | 2,328 |
| `state_caps/black_input_state_bottom.txt` | inconclusive | 20,000 | 150 | 11,021 | 1,537 | 2,686 | 1,176 |
| `state_caps/halt_state_bottom.txt` | inconclusive | 15,203 | 1,094 | 7,813 | 3,337 | 0 | 1,970 |
| `misc/wall_bottom_right_corner.txt` | inconclusive | 8,888 | 1,004 | 3,170 | 409 | 0 | 3,312 |
| `misc/wall_bottom_left_corner.txt` | inconclusive | 12,473 | 1,018 | 7,621 | 426 | 0 | 2,429 |
| `misc/wall_hole_r.txt` | inconclusive | 12,819 | 1,478 | 3,996 | 329 | 1,375 | 3,268 |
| `misc/wall_hole_l.txt` | inconclusive | 10,101 | 1,007 | 3,053 | 392 | 444 | 3,505 |
| `misc/wall_right_t.txt` | inconclusive | 9,087 | 1,004 | 2,821 | 897 | 0 | 3,368 |
| `misc/wall_left_t.txt` | inconclusive | 11,087 | 1,021 | 6,139 | 480 | 0 | 2,467 |
| `misc/wall_top_right_corner.txt` | inconclusive | 8,927 | 1,006 | 2,955 | 790 | 0 | 3,183 |
| `misc/wall_top_left_corner.txt` | inconclusive | 18,250 | 1,091 | 10,925 | 505 | 0 | 2,626 |
| `misc/wall_horizontal.txt` | inconclusive | 10,416 | 1,019 | 4,274 | 1,670 | 0 | 2,479 |
| `misc/wall_vertical.txt` | certificate | 0 | 0 | 0 | 0 | 0 | 0 |
| `state_blocks/black_input_gate.txt` | inconclusive | 20,000 | 388 | 7,669 | 1,925 | 2,630 | 1,288 |
| `state_blocks/jz.txt` | inconclusive | 20,000 | 257 | 8,140 | 1,279 | 3,307 | 1,035 |
| `state_blocks/gate_bottom_to_top.txt` | inconclusive | 20,000 | 405 | 5,756 | 2,126 | 2,002 | 1,400 |
| `misc/pipe_l_leak.txt` | inconclusive | 11,319 | 3,442 | 4,171 | 1,441 | 1,402 | 1,264 |
| `misc/pipe_l_no_leak.txt` | inconclusive | 20,000 | 2,429 | 4,653 | 1,885 | 3,845 | 1,706 |
| `misc/pipe_r_leak.txt` | inconclusive | 19,657 | 3,486 | 5,837 | 1,946 | 4,276 | 1,612 |
| `misc/pipe_r_no_leak.txt` | inconclusive | 18,564 | 2,988 | 4,837 | 1,736 | 3,779 | 1,713 |
| `misc/pipe_quantum.txt` | certificate | 0 | 0 | 0 | 0 | 0 | 0 |

Pending work comprises **593 partially tested positions**, **53,184 unexpanded positions**, and **0 frontier-cutoff positions**. Already enumerated but untested Black replies total **727,655**; this excludes unknown replies of unexpanded positions. No position is pending merely because it reached the author's 26-half-move horizon.

### Evidence and validation

The [compact report](../dist/data/register-queen-audit.json) is **571,791 bytes** and retains **143 representative histories**. Exact source counters, outcomes, limits and unresolved inventories remain independent of this sample. Full evidence is preserved at `audit-results/register-queen-audit-17f48e266449eb918cbfb94c76dcf6af3594dbfa7fa56b4605a40b3cf51c5378.json`, SHA-256 `17f48e266449eb918cbfb94c76dcf6af3594dbfa7fa56b4605a40b3cf51c5378`.

The actual collected runtime fingerprint is `b66ca9bb41fdcb95f3a939779c7605815551a4525462d7946828cb1d93b82a72`, using Node 22.14.0. The register model changes do not alter the live capture policy or ordinary local-interior searches.

The focused implementation suite passed **58 tests**, including quiet-contact exclusion, actual unsafe-queen continuations, distant captures and blocker effects, fixed-horizon option validation, horizon-safe pawn branches, and actual bottom escape before the cutoff. Full-archive/publication reconciliation checks every source and retained example without rerunning searches.

The final 143 retained histories passed replay of 1,517 plies, including 751
exact White-response and physical-resource checks. The GUI displayed the
published examples and limits without dispatching new probes. See the
[validation record](validation.md) for the full implementation suite and
cross-audit checks.

HALT-top exhausted its larger node cap after 31,976 checked turns and still has 1,250 pending positions. Its tested prefixes reach only eight half-moves: the unresolved work is broad combinations of captures, not a path beyond the 26-half-move horizon. No further deepening was performed.
