# Separate register-queen attack audit

Static exposed-square coverage does not test combinations of register-queen
attacks. The register-queen inventory is separate from both the ordinary local
Black-deviation audit and White queen-release searches. Those two inventories
continue to exclude register queens. This inventory combines outside attacks
and their newly enabled local consequences without mixing ordinary interior
play into the search.

Terminal king captures have priority. Fixed blockade squares account for
successive Black pawn pushes outside HALT, and JZ permits White to capture on
`(52,43)`. White also checks the square a capturer would leave. If a Black pawn
could push into that vacancy and free an originally blockaded Black non-pawn,
White tries another eligible capturer.

## Actors and responses

The physical resource is the manuscript's **three Black register queens**.
Queens can coexist, block rays, attack different targets, capture undefended
White pieces, retreat and be sacrificed. Occupancy changes after every move.
Previously used queens are not replaced; capturing a defender with another
queen spends one of the remaining physical queens.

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
a queen on an originally unsafe exposed target.** The original classification
requires five safe successive defenders for green, plus one per Black pawn
initially attacking the square. Two attacking pawns require seven. That requirement stays fixed
throughout play. On each turn, White considers each actual legal capture and its immediate effect on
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

Both commands use the saved publication's per-component limits unless given
explicit settings. Collection publishes new evidence. Verification recomputes
the full evidence and checks its digest. Both use three physical queens, halo
2, trusted radius 15 and a 26-half-move horizon. An isolated probe defaults
to 1,024 nodes, 20,000 Black turns and a 25,000-position frontier. The four
pipe crossings retain those budgets in the full inventory.

To inspect without running searches, open
[Register-queen combinations](https://mjtb49.github.io/ChessMinskyWebsite/black-deviation-review.html?report=register).
The GUI shows accepted contact/radius exclusions and horizon-safe outcomes
separately from unresolved search work and replays their actual checked prefixes. Reserve admissions, abstract
waits, actual violations and available-but-unplayed diagnostic targets remain
distinct. Every component's exact counts are independent of its small retained
example list.

The collector archives complete output in ignored `audit-results/` and
publishes compact counts and representative histories. It never resumes or
overwrites the archived extended pipe audit. New pipe probes use only the
ordinary limits above. See [audit storage](audit-storage.md) for storage limits.

For a standard-budget probe of one component, write the result under `.tmp/`.

```powershell
node tools/audits/compile-register-queen-audit.js --source state_blocks/jz.txt --workers 1 --output .tmp/register-jz-reproduced.json
```

To reproduce the JZDEC bottom row with its published limits, run

```powershell
node tools/audits/compile-register-queen-audit.js --source state_caps/jzdec_state_bottom.txt --max-nodes 4096 --max-edges 80000 --workers 1 --output .tmp/register-jzdec-bottom.json
```

The JZDEC regression also follows an outside queen from `(264,78)` or
`(266,78)` to rank 40. After White waits, Black takes the rook on
`(265,39)` and White recaptures with the queen from `(265,38)`. Each
actual ply preserves the original actor constraints.

## Current results, November 27, 2026

JZDEC State Bottom was collected again after replacing the White pawn on
`(265,39)` with a rook. Its search uses the five-, six- and seven-defender
rule. The other 29 original templates retain their earlier measurements
and collection fingerprints. Those searches used the five-defender rule.
All 139 retained witnesses replay on the rook geometry. White reproduces
all 672 decisions, including 226 register captures, across 1,361 checked plies.
[Replay verification](audit-storage.md#original-exposed-square-designations)

Of the 30 original component roots checked under White capture policy 15, **5 closed by a structural certificate, 0 had a failure and 25 remained budget-inconclusive.** There were 140,495 pending positions and 28,666 finite-exterior context stops.

All 23 open non-pipe roots tested every legal first reply. The smallest
remaining queue belongs to BLACK Input State Bottom, with 1,361 positions,
1,348 of them still unexpanded. Sixteen of the 23 have already reached the
edge of the supplied exterior geometry. Exhausting their queues would still
leave those branches dependent on adjoining geometry unless a failure takes
precedence.

Of the 23 non-pipe roots given larger search budgets, HALT top allowed 12,288 states and 240,000 Black turns. The other 22 allowed 4,096 states and 80,000 Black turns. The four crossings kept their ordinary budgets of 1,024 states and 20,000 Black turns. Each row used three physical queens, halo 2, radius 15, a 25,000-position frontier cap and the 26-half-move horizon. This inventory excludes transition components, including both fifty-move gates.

| Measure | Count |
| --- | ---: |
| Failures across checked branches | 0 |
| Black turns checked | 1,599,703 |
| Queen moves | 1,471,896 |
| Enabled pawn moves | 64,627 |
| Black passes | 63,180 |
| Initial legal replies checked | 88,123 |
| Expanded positions | 64,607 |
| Irrelevant exterior continuations | 725,209 |
| Trusted radius exclusions | 115,187 |
| Safe at 26 half-moves | 115,981 |
| Partly expanded pending positions | 1,427 |
| Unexpanded pending positions | 139,068 |
| Dropped pending positions | 0 |
| Enumerated replies still untested | 1,737,714 |

### Original-root inventory

Each row covers the component's original setup. The final column counts positions with work remaining. Context stops denote continuations outside the modeled board. Accepted horizon leaves reached 26 checked half-moves.

| Component | Result | Black turns | Enabled pawn moves | Contact exclusions | Radius exclusions | Safe at 26 | Context stops | Pending |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `state_caps/inc_state_top.txt` | inconclusive | 80,000 | 931 | 34,935 | 3,731 | 14,296 | 1,094 | 1,798 |
| `state_caps/jzdec_state_top.txt` | inconclusive | 80,000 | 352 | 31,496 | 2,583 | 13,026 | 719 | 1,645 |
| `state_caps/black_input_state_top.txt` | inconclusive | 80,000 | 385 | 30,987 | 2,003 | 7,541 | 1,160 | 1,627 |
| `state_caps/halt_state_top.txt` | inconclusive | 91,681 | 0 | 60,878 | 4,057 | 0 | 0 | 3,561 |
| `misc/inc_state_middle.txt` | inconclusive | 80,000 | 989 | 30,569 | 6,736 | 5,408 | 1,926 | 2,396 |
| `misc/jzdec_state_middle.txt` | inconclusive | 80,000 | 751 | 36,924 | 7,552 | 7,674 | 1,512 | 2,461 |
| `misc/black_input_state_middle.txt` | inconclusive | 80,000 | 844 | 39,270 | 4,884 | 3,186 | 1,538 | 2,309 |
| `misc/halt_state_middle.txt` | pawn-distance-beyond-horizon | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `state_caps/inc_state_bottom.txt` | inconclusive | 80,000 | 851 | 64,558 | 11,559 | 0 | 0 | 2,231 |
| `state_caps/jzdec_state_bottom.txt` | inconclusive | 80,000 | 326 | 67,462 | 9,226 | 0 | 0 | 2,681 |
| `state_caps/black_input_state_bottom.txt` | inconclusive | 80,000 | 430 | 25,524 | 3,347 | 11,323 | 1,044 | 1,361 |
| `state_caps/halt_state_bottom.txt` | inconclusive | 56,108 | 4,401 | 28,687 | 11,829 | 0 | 0 | 7,194 |
| `misc/wall_bottom_right_corner.txt` | inconclusive | 36,940 | 4,215 | 13,742 | 3,373 | 0 | 6 | 11,520 |
| `misc/wall_bottom_left_corner.txt` | inconclusive | 50,093 | 4,157 | 31,186 | 1,832 | 0 | 0 | 8,673 |
| `misc/wall_hole_r.txt` | inconclusive | 60,767 | 8,315 | 18,839 | 2,014 | 6,849 | 2,427 | 12,250 |
| `misc/wall_hole_l.txt` | inconclusive | 77,195 | 5,835 | 19,915 | 2,453 | 7,748 | 4,177 | 14,315 |
| `misc/wall_right_t.txt` | inconclusive | 39,215 | 4,216 | 13,109 | 3,895 | 0 | 188 | 12,936 |
| `misc/wall_left_t.txt` | inconclusive | 44,607 | 4,150 | 25,031 | 2,043 | 0 | 0 | 9,257 |
| `misc/wall_top_right_corner.txt` | inconclusive | 38,231 | 4,224 | 13,829 | 3,264 | 0 | 255 | 12,156 |
| `misc/wall_top_left_corner.txt` | inconclusive | 71,872 | 4,572 | 44,052 | 2,140 | 0 | 1,947 | 9,506 |
| `misc/wall_horizontal.txt` | inconclusive | 42,018 | 4,068 | 17,848 | 6,852 | 0 | 0 | 9,294 |
| `misc/wall_vertical.txt` | empty-failure-domains | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `state_blocks/black_input_gate.txt` | inconclusive | 80,000 | 1,412 | 24,916 | 6,131 | 12,816 | 3,383 | 2,349 |
| `state_blocks/jz.txt` | inconclusive | 80,000 | 708 | 22,169 | 3,422 | 12,510 | 2,322 | 1,759 |
| `state_blocks/gate_bottom_to_top.txt` | inconclusive | 80,000 | 1,567 | 19,275 | 6,874 | 7,926 | 4,886 | 4,340 |
| `misc/pipe_l_leak.txt` | inconclusive | 11,319 | 3,442 | 4,171 | 1,441 | 1,402 | 0 | 1,264 |
| `misc/pipe_l_no_leak.txt` | pawn-distance-beyond-horizon | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/pipe_r_leak.txt` | inconclusive | 19,657 | 3,486 | 5,837 | 1,946 | 4,276 | 82 | 1,612 |
| `misc/pipe_r_no_leak.txt` | pawn-distance-beyond-horizon | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/pipe_quantum.txt` | empty-failure-domains | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

### Evidence

The rerun checked 18,721 legal first replies and 80,000 Black turns in JZDEC State Bottom. It found no failed branches and reached the turn limit with 2,681 positions pending.

The compact report contains 139 representative replays across 30 roots and occupies 576,304 bytes. The unsampled archive is `audit-results/register-queen-audit-7201511e1e8f4f668836fe64d3954c325401118c86cdc80cb568333c541f819e.json`. [Compact report](../src/data/register-queen-audit.json) · [Audit storage](audit-storage.md)

## Prepositioned register attacks, December 2, 2026

Seven conditional setups tested three physical register queens near a wall or
gate. Five start with all three queens on the listed exterior squares. The
BLACK-input and bottom-to-top gates start with two, leaving one reserve its
normal conditional admission. All original component pieces start in place.
Prior travel to these exterior positions is assumed. The halo is two squares
on each side accessible to admissions. INC top permits only the south side.
The search covers the whole component from each setup and applies the same
contact, fixed radius-15 and 26-half-move rules as the original-root audit.

| Component | Initial exterior queens (local squares) | Root replies checked | Black turns | Queen moves | Enabled pawn moves | Passes | Expanded states | First limit |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| INC top | (16,−1), (18,−2), (20,−1) | 543 | 20,000 | 19,281 | 0 | 719 | 767 | Turns |
| HALT bottom | (42,−1), (44,−2), (46,−1) | 225 | 18,162 | 17,194 | 0 | 968 | 1,024 | States |
| Wall hole R | (8,9), (9,11), (−1,10) | 106 | 11,550 | 8,876 | 1,655 | 1,019 | 1,024 | States |
| Wall hole L | (−1,9), (−2,11), (8,10) | 110 | 20,000 | 18,195 | 1,005 | 800 | 811 | Turns |
| BLACK input | (45,41), (45,79) | 2,496 | 20,000 | 18,072 | 983 | 945 | 956 | Turns |
| JZ | (53,−1), (55,−2), (84,43) | 322 | 20,000 | 19,429 | 205 | 366 | 386 | Turns |
| Gate bottom to top | (−1,15), (30,25) | 844 | 20,000 | 19,702 | 151 | 147 | 160 | Turns |
| **Total** | | **4,646** | **129,712** | **120,749** | **3,999** | **4,964** | **5,128** | |

Every root reply was checked. The search examined 110,587 White replies,
including 81,083 external waits. BLACK input supplied all 128 White replies
that avoided unsafe queens, including 71 waits. There were no observed queen
intrusions, liberated original non-pawns, escaped enabled pawns or missing
mandatory White replies. Each setup still has work remaining within the
finite model. Each allowed 1,024 states, 20,000 Black turns, 25,000 frontier
positions and a work quantum of 16. No pending position was dropped.

The 3,999 pawn moves involved 30 originally blocked pawn identities. BLACK
input supplied 975 moves by Interior 7 pawns and eight by Interior 6 pawns
(seven identities altogether). The bottom-to-top gate supplied 151 by three
Interior 2 pawns. JZ supplied 205 by two Interior 8 pawns. The wall holes
have no named interior. Their eight left and ten right pawn identities supplied
1,005 and 1,655 moves respectively. INC top and HALT bottom supplied zero.
An instrumented rerun counted moves by original square and reproduced each
component's entire search result after removing those additional counters.

| Component | No contact | Outside radius | Safe at 26 | Geometry stops | Pending partly explored | Pending unopened | Enumerated Black replies untested | Deepest half-move |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| INC top | 13,431 | 0 | 0 | 618 | 48 | 4,399 | 12,433 | 10 |
| HALT bottom | 10,062 | 23 | 0 | 1,057 | 56 | 4,805 | 5,339 | 10 |
| Wall hole R | 3,438 | 0 | 1,073 | 1,225 | 5 | 1,402 | 88 | 26 |
| Wall hole L | 2,586 | 0 | 5,493 | 2,730 | 11 | 2,648 | 566 | 26 |
| BLACK input | 5,444 | 2,629 | 0 | 163 | 11 | 9,159 | 9,462 | 22 |
| JZ | 12,715 | 2,791 | 0 | 960 | 20 | 2,666 | 3,693 | 24 |
| Gate bottom to top | 4,548 | 2,752 | 5,619 | 1,202 | 13 | 2,124 | 1,452 | 26 |
| **Total** | **52,224** | **8,195** | **12,185** | **7,955** | **164** | **27,203** | **33,033** | **26** |

All 31 retained witnesses replayed from their stated starts, covering 209
plies and 189 distinct prefixes. At each White turn the replay requested
the generic capture fallback. It also checked every surviving protected
non-pawn's legal mobility on every ply.

- At the right wall hole, Black sacrifices two queens, recaptures a White pawn
  from (7,8) on (8,7) and opens file 7. The pawn originally at (7,10) then
  pushes to (7,9) and later to (7,8). All three register queens participate.
  White takes another pawn on (7,6) on half-move 26.
- At the left wall hole, White takes the third queen on (−2,3). After capturing
  the first freed pawn on file 1 with Q(3,4)×(1,6), the same White queen takes
  six successive pawns on that file. The last capture reaches (1,12) on
  half-move 26.
- In BLACK input, the two seeded queens fall on (41,45) and (45,91). The
  reserve then takes a White pawn on (44,58), where White recaptures with a
  queen. Black pushes (44,91) to (44,90) and White takes it with B(43,89).
  This line ends at an open budget frontier. [Evidence and reproduction](audit-storage.md#prepositioned-registers-and-assembled-boundaries)
