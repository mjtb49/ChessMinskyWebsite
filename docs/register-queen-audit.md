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
a queen on an unsafe exposed target.** Original unsafe targets retain that ban
after later board changes; the current safe-chain check can identify additional
unsafe targets. An unsafe queen remains on the board and can move again; the
search does not close that branch. Removing a blocker can expose a different
queen; a later Black pass does not erase that obligation.
If earlier attacks removed every physical defender, an old static exposed
label does not invent a capture: White waits if no other capture is required,
and the Black attack continues. A hypothetical unsafe capture and the pawn move
that rejects it are diagnostics, not played failures. When no capture obligation exists,
White's abstract wait represents unrelated play elsewhere. No authored state
queen traversal or release-planner move is inserted into this separate model.
Black also has an explicit abstract pass.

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

The original five-defender and exposed-entrance checks remain independent. Their
631 entrance failures do not replace any of the dynamic checks above. Likewise,
the successful local-only release branches do not establish the separate
register-queen claim.

## Run and review

```powershell
npm run audit:register
npm run audit:register:check
```

Both commands execute the separate finite audit; `:check` recomputes evidence
and compares the saved publication. To inspect without running probes, open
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

## Collected results - 2026-11-05

This version-2 collection freshly tested all **30 components** under the unsafe-square noncapture rule. It recorded **460,457 Black turns**, **417,697 register-queen moves**, **24,458 enabled-pawn moves**, and **18,302 abstract Black passes**. Initial attack coverage was **91,779 of 91,779 replies**.

There were **no recorded invariant or White-capture policy failures** in the explored prefixes. This is not a complete safety proof: **30 components remain unfinished**, with **261,811 pending positions**, **14,184 spatial-context stops**, and **0 dropped frontier states**. The finite exterior and original-template root limitations above still apply.

White replies explicitly avoided unsafe-queen captures **8 times**; **8** of those replies were abstract waits. These counts describe tested response events, not distinct squares. The queen remains available for subsequent Black moves, and any later actual interior entry, nonpawn liberation or pawn-bottom arrival still fails immediately.

The earlier BLACK-input unsafe-capture diagnostic is not a current failure. The rule forbids capturing a queen on `(39,41)` or `(39,42)`, and on the original unsafe JZ target `(78,45)`. All eight tested unsafe-queen waits occurred in BLACK Input. This run did not reach an unsafe-queen wait in JZ; its remaining frontier is still unexamined. The exact BLACK arrival `(39,-2) -> (39,41)` followed by a White wait is also covered by a [portable regression](../test/register-queen-audit.js). The report samples outcome histories rather than retaining every unsafe-wait event.

The four pipe crossings tested **10,939 enabled-pawn moves** at the same ordinary **1,024-node / 20,000-Black-turn / 128-ply** caps as the other components. They have no forbidden interior and no protected Black nonpawns. Their results below remain separate from the unchanged author-trusted extended archive; no archived search was resumed.

### Complete original-root inventory

Each component below has the exact arrangement ID `original-root`. Together, the component path and this arrangement ID identify every remaining test. A failure status does not remove that component's unsearched frontier.

| Component (`original-root`) | Result | Black turns | Enabled-pawn moves | Failed branches | Pending positions |
| --- | --- | ---: | ---: | ---: | ---: |
| `state_caps/inc_state_top.txt` | inconclusive | 20,000 | 126 | 0 | 11,800 |
| `state_caps/jzdec_state_top.txt` | inconclusive | 20,000 | 109 | 0 | 15,097 |
| `state_caps/black_input_state_top.txt` | inconclusive | 20,000 | 186 | 0 | 11,367 |
| `state_caps/halt_state_top.txt` | inconclusive | 9,306 | 0 | 0 | 7,371 |
| `misc/inc_state_middle.txt` | inconclusive | 20,000 | 162 | 0 | 10,154 |
| `misc/jzdec_state_middle.txt` | inconclusive | 20,000 | 171 | 0 | 12,546 |
| `misc/black_input_state_middle.txt` | inconclusive | 20,000 | 174 | 0 | 10,300 |
| `misc/halt_state_middle.txt` | inconclusive | 20,000 | 292 | 0 | 9,271 |
| `state_caps/inc_state_bottom.txt` | inconclusive | 17,103 | 1,022 | 0 | 15,078 |
| `state_caps/jzdec_state_bottom.txt` | inconclusive | 20,000 | 146 | 0 | 19,713 |
| `state_caps/black_input_state_bottom.txt` | inconclusive | 16,539 | 1,022 | 0 | 14,518 |
| `state_caps/halt_state_bottom.txt` | inconclusive | 9,454 | 1,015 | 0 | 7,391 |
| `misc/wall_bottom_right_corner.txt` | inconclusive | 8,855 | 1,013 | 0 | 6,590 |
| `misc/wall_bottom_left_corner.txt` | inconclusive | 20,000 | 418 | 0 | 6,893 |
| `misc/wall_hole_r.txt` | inconclusive | 8,961 | 1,354 | 0 | 5,628 |
| `misc/wall_hole_l.txt` | inconclusive | 11,185 | 1,411 | 0 | 6,336 |
| `misc/wall_right_t.txt` | inconclusive | 8,810 | 1,013 | 0 | 6,537 |
| `misc/wall_left_t.txt` | inconclusive | 20,000 | 443 | 0 | 6,937 |
| `misc/wall_top_right_corner.txt` | inconclusive | 14,357 | 1,048 | 0 | 7,186 |
| `misc/wall_top_left_corner.txt` | inconclusive | 20,000 | 463 | 0 | 6,813 |
| `misc/wall_horizontal.txt` | inconclusive | 8,992 | 1,009 | 0 | 6,825 |
| `misc/wall_vertical.txt` | inconclusive | 7,660 | 0 | 0 | 2,925 |
| `state_blocks/black_input_gate.txt` | inconclusive | 20,000 | 218 | 0 | 7,993 |
| `state_blocks/jz.txt` | inconclusive | 20,000 | 241 | 0 | 9,290 |
| `state_blocks/gate_bottom_to_top.txt` | inconclusive | 20,000 | 463 | 0 | 8,207 |
| `misc/pipe_l_leak.txt` | inconclusive | 10,003 | 2,826 | 0 | 6,144 |
| `misc/pipe_l_no_leak.txt` | inconclusive | 9,794 | 2,823 | 0 | 5,929 |
| `misc/pipe_r_leak.txt` | inconclusive | 9,824 | 2,647 | 0 | 6,156 |
| `misc/pipe_r_no_leak.txt` | inconclusive | 9,614 | 2,643 | 0 | 5,940 |
| `misc/pipe_quantum.txt` | inconclusive | 20,000 | 0 | 0 | 4,876 |

The pending total consists of **1,126 partially tested positions**, **251,800 unexpanded positions**, and **8,885 budget-cutoff positions**. Already enumerated but untested replies total **611,129**; that figure does not enumerate replies of the unexpanded positions. The publication also retains exact outcome-kind counts, effective limits, and violation counts grouped by kind and original actor origin.

### Evidence and replay

The [compact report](../dist/data/register-queen-audit.json) is **520,496 bytes**, containing **61 representative histories**. Its complete collected output (1,616,191 bytes) is archived locally at `audit-results/register-queen-audit-5a5e1d747d82681b1c8c1ed5de5d96fbdb40083b7bdcbc319d6ae1efd4155bd5.json`. The full-report SHA-256 is `5a5e1d747d82681b1c8c1ed5de5d96fbdb40083b7bdcbc319d6ae1efd4155bd5`; the runtime fingerprint is `586cf33484f3615adab08ae731438ce5206d9b9d88b5bb9a8121cc2dcdea74f1`, using Node 22.14.0 and the recorded relative-import graph.

Independent replay checked all **61 examples and 2,406 actual plies**, including physical queen consumption, original pawn identities, frozen local actors, south-only top-cap access, immediate failure timing, and the prohibition on capturing queens on original or currently unsafe exposed squares. Aggregate coverage and every component's pending counts were reconciled with the full archive. Representative histories do not replace the unsearched frontier.

The preceding version-1 report remains in ignored local storage under SHA-256 `7b77a084de6a0fa624093b32240deffdd172992718e1dd5f64d1947143bf7daa`. It required captures on unsafe squares and therefore has historical policy semantics. Its failed-capture counts are not current results. All 30 rows above were freshly collected under version 2.
