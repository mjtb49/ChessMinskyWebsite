# Black deviation review results

Current standard evidence from [black-deviation-audit.json](../dist/data/black-deviation-audit.json). Rendering reads saved JSON and runs no probes. Inspect witnesses in the [reviewer](../dist/black-deviation-review.html); see the separate [queen-release results](white-queen-release-results.md) for liberation endpoints.

The declared checks cover original immobility and identities, authored capture/HALT exceptions, actual blue arrivals with immediate pawn recapture, and actual original-component-edge arrivals. Exact [criteria and scope](black-deviations.md#failure-criteria), [regions](black-deviations.md#regions-and-square-labels) and [ranked White responses](white-guardian-roles.md#response-order) are defined in the guides.

## Coverage

| Measure | Recorded count |
| --- | ---: |
| Tested components / arrangements | 52 / 164 |
| Black-move probes | 2,890,285 |
| Initial queen-entry / local-move probes | 530,780 / 5,277 |
| Continuation probes | 2,354,228 |
| White replies / authored quiet replies | 521,558 / 4,483 |
| Failures including invalid setups | 18 |
| Invalid setups (not Black probes) | 0 |
| Pawn moves / pawn captures | 64,005 / 4,874 |
| Expanded / merged states | 69,707 / 765,766 |
| Maximum explored Black turns | 128 |
| Pending / omitted frontier states | 1,853,208 / 104,085 |
| Components without complete search | 39 |
| Retained representative records | 268 |

Component statuses: bounded-no-counterexample: 12; context-required: 5; failure: 13; inconclusive: 22. Single-piece exclusions are not tested components. Invalid setups have no played move and do not enter the probe outcome table. Retained records are a storage sample, not the total tests.

## Outcomes of every tested Black probe

Each probe has exactly one outcome below. The renderer verifies each component's sum and the total against the saved Black-move counts. Pawn/capture counters overlap these outcomes; do not add them as extra tests.

| Outcome | Tests | Meaning |
| --- | ---: | --- |
| `black-king-captured` | 44,938 | White captured Black's king. |
| `black-piece-on-entrance-ray` | 5 | A local Black non-pawn actually arrived on blue before White could reply. |
| `black-piece-reached-component-boundary` | 13 | A local Black piece actually reached its original component edge or beyond. |
| `existing-gate-guard-push` | 33,986 | An originally available guard push defers the changed-gate obligation. |
| `gate-guard-pawn-push` | 520 | The designated guard push defers the state-queen obligation. |
| `halt-winning-continuation` | 4,483 | The HALT state queen played its authored quiet threat. |
| `local-piece-recaptured` | 168,701 | White captured the moved local Black piece. |
| `pawn-blocked` | 16,949 | The pawn is blocked; another attacker may still unlock it. |
| `pawn-continues` | 2,253 | The surviving pawn remains under investigation. |
| `permitted-crossing-entry` | 27 | An allowed internal crossing queen remains active. |
| `queen-entry-continues` | 1,642,873 | The queen survives on an allowed approach or transit square; follow-ups remain. |
| `queen-recaptured` | 183,719 | White captured the moved register queen. |
| `quiet-local-move` | 672,101 | Local Black motion continues without an immediate White capture. |
| `third-queen-recaptured` | 119,717 | White captured the third register queen; local actors may remain active. |
| **Total** | **2,890,285** | All recorded probes, including those without retained examples. |

## Component results

| Component | Result | Arrangements | Probes | Failures (setups included) | Pending | Omitted | Complete |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| state_caps/inc_state_top | inconclusive | 6 | 162,383 | 0 | 150,000 | 2,166 | No |
| state_caps/jzdec_state_top | inconclusive | 8 | 261,345 | 0 | 200,000 | 58,320 | No |
| state_caps/black_input_state_top | inconclusive | 5 | 126,738 | 0 | 92,331 | 0 | No |
| state_caps/halt_state_top | inconclusive | 6 | 93,454 | 0 | 22,766 | 0 | No |
| misc/inc_state_middle | inconclusive | 5 | 119,128 | 0 | 80,828 | 0 | No |
| misc/jzdec_state_middle | inconclusive | 7 | 183,830 | 0 | 158,192 | 0 | No |
| misc/black_input_state_middle | inconclusive | 3 | 70,506 | 0 | 41,981 | 0 | No |
| misc/halt_state_middle | context-required | 1 | 21,860 | 0 | 11,887 | 0 | No |
| state_caps/inc_state_bottom | inconclusive | 3 | 81,584 | 0 | 56,187 | 0 | No |
| state_caps/jzdec_state_bottom | inconclusive | 7 | 259,306 | 0 | 175,000 | 43,552 | No |
| state_caps/black_input_state_bottom | inconclusive | 4 | 107,217 | 0 | 66,947 | 0 | No |
| state_caps/halt_state_bottom | failure | 1 | 7,610 | 1 | 0 | 0 | No |
| transitions/transition_entrance_r | bounded-no-counterexample | 2 | 369 | 0 | 0 | 0 | Yes |
| transitions/transition_entrance_l | bounded-no-counterexample | 2 | 369 | 0 | 0 | 0 | Yes |
| transitions/transition_entrance_r_with_white_input | inconclusive | 3 | 55,242 | 0 | 12,395 | 0 | No |
| transitions/transition_entrance_l_with_white_input | inconclusive | 3 | 55,242 | 0 | 12,395 | 0 | No |
| transitions/transition_exit | inconclusive | 3 | 19,160 | 0 | 697 | 0 | No |
| transitions/transition_exit_r | bounded-no-counterexample | 2 | 222 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_l | bounded-no-counterexample | 2 | 222 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_start | bounded-no-counterexample | 1 | 0 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_with_white_input | inconclusive | 3 | 19,160 | 0 | 697 | 0 | No |
| transitions/transition_exit_r_with_white_input | inconclusive | 3 | 19,160 | 0 | 697 | 0 | No |
| transitions/transition_exit_l_with_white_input | bounded-no-counterexample | 2 | 222 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_start_with_white_input | bounded-no-counterexample | 2 | 222 | 0 | 0 | 0 | Yes |
| transitions/horizontal_white_input_connector | inconclusive | 2 | 36,134 | 0 | 7,852 | 0 | No |
| transitions/diagonal_turn_l | bounded-no-counterexample | 2 | 669 | 0 | 0 | 0 | Yes |
| transitions/diagonal_turn_r | bounded-no-counterexample | 2 | 687 | 0 | 0 | 0 | Yes |
| transitions/diagonal_merger_l | bounded-no-counterexample | 2 | 669 | 0 | 0 | 0 | Yes |
| transitions/diagonal_merger_r | bounded-no-counterexample | 2 | 687 | 0 | 0 | 0 | Yes |
| transitions/crossing | failure | 1 | 4 | 3 | 0 | 0 | No |
| transitions/diagonal_pipe_quantum | bounded-no-counterexample | 1 | 0 | 0 | 0 | 0 | Yes |
| misc/wall_bottom_right_corner | context-required | 1 | 20,133 | 0 | 8,024 | 0 | No |
| misc/wall_bottom_left_corner | failure | 1 | 3,394 | 1 | 0 | 0 | No |
| misc/wall_hole_r | failure | 1 | 1,686 | 1 | 0 | 0 | No |
| misc/wall_hole_l | failure | 1 | 1,686 | 1 | 0 | 0 | No |
| misc/wall_right_t | context-required | 1 | 20,128 | 0 | 8,077 | 0 | No |
| misc/wall_left_t | failure | 1 | 6,127 | 1 | 0 | 0 | No |
| misc/wall_top_right_corner | failure | 1 | 4,452 | 1 | 0 | 0 | No |
| misc/wall_top_left_corner | failure | 1 | 5,706 | 1 | 0 | 0 | No |
| misc/wall_horizontal | failure | 1 | 4,327 | 1 | 0 | 0 | No |
| misc/wall_vertical | context-required | 1 | 10,425 | 0 | 1,730 | 0 | No |
| state_blocks/black_input_gate | inconclusive | 8 | 173,613 | 0 | 130,388 | 0 | No |
| state_blocks/jz | inconclusive | 32 | 729,528 | 0 | 569,244 | 0 | No |
| state_blocks/gate_bottom_to_top | failure | 3 | 41,904 | 3 | 0 | 0 | No |
| misc/pipe_l_leak | failure | 1 | 6,644 | 1 | 0 | 0 | No |
| misc/pipe_l_no_leak | failure | 1 | 3,735 | 1 | 0 | 0 | No |
| misc/pipe_r_leak | inconclusive | 1 | 12,151 | 0 | 6,666 | 0 | No |
| misc/pipe_r_no_leak | inconclusive | 1 | 11,682 | 0 | 6,192 | 0 | No |
| misc/pipe_quantum | context-required | 1 | 20,003 | 0 | 8,265 | 47 | No |
| transitions/fifty_move_rule_gate | inconclusive | 5 | 59,938 | 0 | 12,745 | 0 | No |
| transitions/bishop_lock | failure | 1 | 2 | 2 | 0 | 0 | Yes |
| transitions/fifty_move_rule_gate_start | inconclusive | 4 | 49,620 | 0 | 11,025 | 0 | No |

Zero probes can indicate invalid setup or no legal local move; it is not a global success. Maximum depth does not mean every line was explored to that depth.

## Representative failures

One retained record per failure kind is shown below. The last played move is separate from a rejected White candidate or an unplayed newly available move. A fixed-policy counterexample does not exhaust alternative White responses or establish assembled-game reachability.

| Kind | Component / witness ID | Last played move | Qualification |
| --- | --- | --- | --- |
| `black-piece-reached-component-boundary` | [state_caps/halt_state_bottom](../dist/black-deviation-review.html?component=state_caps%2Fhalt_state_bottom.txt&status=failure&case=11%3Ablack-piece-reached-component-boundary%3A7609); `11:black-piece-reached-component-boundary:7609` | Black pawnsB (87,9) -> (87,8) | Requires assembly context; Exterior deployment assumption; Abstract White wait in witness; Original component x=0..87, y=0..9; Actual edge arrival: Black pawnsB (87,9) -> (87,8) |
| `black-piece-on-entrance-ray` | [transitions/crossing](../dist/black-deviation-review.html?component=transitions%2Fcrossing.txt&status=failure&case=29%3Ablack-piece-on-entrance-ray%3A1); `29:black-piece-on-entrance-ray:1` | Black rooksB (22,23) -> (23,23) | See the retained alternating witness |

## Limits and unexamined work

Per-arrangement settings: 256 plies, 1,024 additional expanded states, 20,000 continuation probes and 25,000 frontier positions. Per-row effective settings and truncations remain in the JSON. Finite exterior motion, conditional queen deployments and abstract White waits limit the claim; this is bounded local evidence, not a complete winning-strategy proof.

15 arrangements stopped after confirmed counterexamples. 56,406 queued positions were retired without examination; 5,244 already enumerated Black replies remain untested. Retired work is neither a pass nor a tested outcome, and a zero pending count does not establish a complete search. Reply counts for unopened positions are unknown. Standard initial candidates still run before failed continuations are retired.

See the [workflow](black-deviations.md#finishing-short-continuations) for exact transposition reuse, continuation certificates and worker/checkpoint behavior. Dropdowns show full saved counts and representative counts separately. Browsing further individual scenarios recomputes search prefixes.

## Separate assembled diagnostics

These inspect selected placements and supplied neighboring geometry. They are not additional standard probes or proofs over all Black interleavings.

| Evidence | Positions | Cases | Recorded results | Current confinement checks declared |
| --- | ---: | ---: | --- | --- |
| [Initial pawn moves](../dist/data/assembled-pawn-deviations.json) | 5 | 66 | deferred-gate-guard: 66 | No |
| [Boundary witness replay](../dist/data/assembled-boundary-verification.json) | 5 | 56 | illegal-in-assembly: 56 | No |

The pawn diagnostic checks initial isolated moves; boundary replay follows listed moves or one surviving actor through real neighboring blockers. Other actors may later unlock it. A report without declared current confinement checks does not certify those criteria.

## Preserved extended pipe archive

The [saved archive](../dist/data/black-deviation-deep-audit.json) records 4 crossings, 6 arrangements, 4,781,636 Black probes and 0 failures under its recorded scope. It retains 794,996 pending and 0 omitted states. These counts remain separate from current standard evidence; its inconclusive frontiers are archive limits, not a backlog.

**Do not rerun, resume, deepen or reproduce the extended pipe-crossing search without an explicit user request for extended pipe-crossing testing.** General test or report-refresh requests do not authorize it. This includes saved resume commands, equivalent large-budget filtered runs and automated extended probe paging. Reading, retained-witness replay and rendering remain allowed. Preserve the archive and its bounded labels; see the [archive policy](black-deviations.md#extended-pipe-crossing-runs).
