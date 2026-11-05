# Black deviation review results

Current local-piece standard evidence from [black-deviation-audit.json](../dist/data/black-deviation-audit.json). Rendering reads saved JSON and runs no probes. Inspect witnesses in the [reviewer](../dist/black-deviation-review.html); see the separate [queen-release results](white-queen-release-results.md) for liberation endpoints.

Recorded metadata: criteria version 9, White policy 9, interior partition version 3.

The separate [historical standard followups](black-deviation-followups.md) preserve earlier queen-inclusive non-pipe investigations, including HALT failures after the queen-release endpoint. Their attacker model and policies differ from this local-only collection; they do not replace the current counts below.

The [current local-only JZ followup](black-deviation-local-followup.md) records 16 larger central-pocket attempts under the same policy and partition: 1 closed variant, 15 still inconclusive, 3,484,150 tested Black turns, 286,534 abstract passes and 0 local failures. It retains 44,488 pending positions. These are separate strongest completed attempts, not counts added to this ordinary baseline. The older three unsplit-pocket attempts remain explicitly historical.

This compact publication preserves exact recorded totals and a selection of replayable representative examples. Original report and source hashes identify the unsampled full evidence retained in local archives, not the shortened published rows. Publication metadata records the selected examples separately. Omitted examples and candidate previews remain archived; compaction runs no new probes.

The declared checks cover original immobility and identities, authored capture/HALT exceptions, actual blue arrivals with the Crossing rook, Bishop Lock bishop, pipe-pawn and BLACK-input pawn destination exemptions, immediate recapture of other blue pawns, actual original-component-edge arrivals (top/bottom only for pawns), actual cross-area arrivals after every ply, and every legal cross-area Black target at setup or whenever Black moves next. Exact [criteria and scope](black-deviations.md#failure-criteria), [regions](black-deviations.md#regions-and-square-labels) and [ranked White responses](white-guardian-roles.md#response-order) are defined in the guides.

## Coverage

| Measure | Recorded count |
| --- | ---: |
| Tested components / arrangements | 52 / 564 |
| Black-turn probes (piece moves and abstract passes) | 357,059 |
| Abstract Black passes | 42,246 |
| Original arrangements / interior projections | 148 / 517 |
| Initial local-move probes | 4,620 |
| Continuation probes | 352,439 |
| White replies / authored quiet replies | 57,092 / 5 |
| Failures including invalid setups | 0 |
| Invalid setups (not Black probes) | 0 |
| Pawn moves / pawn captures | 23,944 / 206 |
| Expanded / merged states | 42,246 / 283,294 |
| Maximum explored Black turns | 24 |
| Pending / omitted frontier states | 32,050 / 0 |
| Components without complete search | 1 |
| Retained representative records | 208 |

Component statuses: bounded-no-counterexample: 38; context-required: 13; inconclusive: 1. Single-piece exclusions are not tested components. Invalid setups have no played move and do not enter the probe outcome table. Retained records are a storage sample, not the total tests.

JZ has 16 unresolved projected configurations from 16 original setups, all in central Interior 5 (x=37..65), which contains both dual-gate bishops. The new left and right bands are Interiors 7 (x<=36) and 8 (x>=66); neither has a pending frontier in this baseline. These results do not establish arbitrary cross-band interleavings.

Each interior projection prevents Black actors assigned to other interiors from initiating moves; White may still capture or alter those pieces on the full board. Register queens and their deployments are absent; original trapped construction queens and unassigned local actors keep their obligations. The results do not certify arbitrary interleavings of White wall changes between interiors.

## Outcomes of every tested Black probe

Each probe has exactly one outcome below. The renderer verifies each component's sum and the total against the saved Black-move counts. Pawn/capture counters overlap these outcomes; do not add them as extra tests.

| Outcome | Tests | Meaning |
| --- | ---: | --- |
| `abstract-black-pass` | 42,237 | Black spends a turn elsewhere; local occupancy is unchanged and White still responds. |
| `black-king-captured` | 33 | White captured Black's king. |
| `existing-gate-guard-push` | 10,379 | An originally available guard push defers the changed-gate obligation. |
| `gate-guard-pawn-push` | 808 | The designated guard push defers the state-queen obligation. |
| `halt-winning-continuation` | 5 | The HALT state queen played its authored quiet threat. |
| `local-piece-recaptured` | 57,054 | White captured the moved local Black piece. |
| `pawn-blocked` | 10,181 | The pawn is blocked; another attacker may still unlock it. |
| `pawn-continues` | 340 | The surviving pawn remains under investigation. |
| `quiet-local-move` | 236,022 | Local Black motion continues without an immediate White capture. |
| **Total** | **357,059** | All recorded probes, including those without retained examples. |

## Component results

| Component | Local search | Exposed entrances | Overall | Arrangements | Probes | Local failures (setups included) | Pending | Omitted | Local search complete |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| state_caps/inc_state_top | bounded-no-counterexample | failure | failure | 30 | 9,493 | 0 | 0 | 0 | Yes |
| state_caps/jzdec_state_top | bounded-no-counterexample | failure | failure | 56 | 16,980 | 0 | 0 | 0 | Yes |
| state_caps/black_input_state_top | bounded-no-counterexample | failure | failure | 20 | 5,936 | 0 | 0 | 0 | Yes |
| state_caps/halt_state_top | bounded-no-counterexample | passed | bounded-no-counterexample | 6 | 52 | 0 | 0 | 0 | Yes |
| misc/inc_state_middle | bounded-no-counterexample | failure | failure | 20 | 5,936 | 0 | 0 | 0 | Yes |
| misc/jzdec_state_middle | bounded-no-counterexample | failure | failure | 42 | 12,438 | 0 | 0 | 0 | Yes |
| misc/black_input_state_middle | bounded-no-counterexample | failure | failure | 6 | 1,790 | 0 | 0 | 0 | Yes |
| misc/halt_state_middle | context-required | passed | context-required | 1 | 1 | 0 | 0 | 0 | Yes |
| state_caps/inc_state_bottom | bounded-no-counterexample | failure | failure | 6 | 2,100 | 0 | 0 | 0 | Yes |
| state_caps/jzdec_state_bottom | bounded-no-counterexample | failure | failure | 42 | 14,460 | 0 | 0 | 0 | Yes |
| state_caps/black_input_state_bottom | bounded-no-counterexample | failure | failure | 12 | 4,185 | 0 | 0 | 0 | Yes |
| state_caps/halt_state_bottom | context-required | passed | context-required | 1 | 1 | 0 | 0 | 0 | Yes |
| transitions/transition_entrance_r | bounded-no-counterexample | excluded | bounded-no-counterexample | 2 | 458 | 0 | 0 | 0 | Yes |
| transitions/transition_entrance_l | bounded-no-counterexample | excluded | bounded-no-counterexample | 2 | 458 | 0 | 0 | 0 | Yes |
| transitions/transition_entrance_r_with_white_input | bounded-no-counterexample | excluded | bounded-no-counterexample | 18 | 5,041 | 0 | 0 | 0 | Yes |
| transitions/transition_entrance_l_with_white_input | bounded-no-counterexample | excluded | bounded-no-counterexample | 18 | 5,041 | 0 | 0 | 0 | Yes |
| transitions/transition_exit | bounded-no-counterexample | excluded | bounded-no-counterexample | 6 | 888 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_r | bounded-no-counterexample | excluded | bounded-no-counterexample | 2 | 296 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_l | bounded-no-counterexample | excluded | bounded-no-counterexample | 2 | 296 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_start | bounded-no-counterexample | excluded | bounded-no-counterexample | 1 | 1 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_with_white_input | bounded-no-counterexample | excluded | bounded-no-counterexample | 6 | 888 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_r_with_white_input | bounded-no-counterexample | excluded | bounded-no-counterexample | 6 | 888 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_l_with_white_input | bounded-no-counterexample | excluded | bounded-no-counterexample | 2 | 296 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_start_with_white_input | bounded-no-counterexample | excluded | bounded-no-counterexample | 2 | 296 | 0 | 0 | 0 | Yes |
| transitions/horizontal_white_input_connector | bounded-no-counterexample | excluded | bounded-no-counterexample | 12 | 3,108 | 0 | 0 | 0 | Yes |
| transitions/diagonal_turn_l | bounded-no-counterexample | excluded | bounded-no-counterexample | 2 | 910 | 0 | 0 | 0 | Yes |
| transitions/diagonal_turn_r | bounded-no-counterexample | excluded | bounded-no-counterexample | 2 | 940 | 0 | 0 | 0 | Yes |
| transitions/diagonal_merger_l | bounded-no-counterexample | excluded | bounded-no-counterexample | 2 | 910 | 0 | 0 | 0 | Yes |
| transitions/diagonal_merger_r | bounded-no-counterexample | excluded | bounded-no-counterexample | 2 | 940 | 0 | 0 | 0 | Yes |
| transitions/crossing | bounded-no-counterexample | excluded | bounded-no-counterexample | 1 | 73 | 0 | 0 | 0 | Yes |
| transitions/diagonal_pipe_quantum | bounded-no-counterexample | excluded | bounded-no-counterexample | 1 | 1 | 0 | 0 | 0 | Yes |
| misc/wall_bottom_right_corner | context-required | passed | context-required | 1 | 1 | 0 | 0 | 0 | Yes |
| misc/wall_bottom_left_corner | context-required | passed | context-required | 1 | 1 | 0 | 0 | 0 | Yes |
| misc/wall_hole_r | context-required | passed | context-required | 1 | 1 | 0 | 0 | 0 | Yes |
| misc/wall_hole_l | context-required | passed | context-required | 1 | 1 | 0 | 0 | 0 | Yes |
| misc/wall_right_t | context-required | passed | context-required | 1 | 1 | 0 | 0 | 0 | Yes |
| misc/wall_left_t | context-required | passed | context-required | 1 | 1 | 0 | 0 | 0 | Yes |
| misc/wall_top_right_corner | context-required | passed | context-required | 1 | 1 | 0 | 0 | 0 | Yes |
| misc/wall_top_left_corner | context-required | passed | context-required | 1 | 1 | 0 | 0 | 0 | Yes |
| misc/wall_horizontal | context-required | passed | context-required | 1 | 1 | 0 | 0 | 0 | Yes |
| misc/wall_vertical | context-required | passed | context-required | 1 | 1 | 0 | 0 | 0 | Yes |
| state_blocks/black_input_gate | bounded-no-counterexample | failure | failure | 56 | 11,711 | 0 | 0 | 0 | Yes |
| state_blocks/jz | inconclusive | failure | failure | 128 | 241,694 | 0 | 32,050 | 0 | No |
| state_blocks/gate_bottom_to_top | bounded-no-counterexample | failure | failure | 6 | 1,790 | 0 | 0 | 0 | Yes |
| misc/pipe_l_leak | bounded-no-counterexample | failure | failure | 1 | 3 | 0 | 0 | 0 | Yes |
| misc/pipe_l_no_leak | bounded-no-counterexample | failure | failure | 1 | 1 | 0 | 0 | 0 | Yes |
| misc/pipe_r_leak | bounded-no-counterexample | failure | failure | 1 | 3 | 0 | 0 | 0 | Yes |
| misc/pipe_r_no_leak | bounded-no-counterexample | failure | failure | 1 | 1 | 0 | 0 | 0 | Yes |
| misc/pipe_quantum | context-required | failure | failure | 1 | 1 | 0 | 0 | 0 | Yes |
| transitions/fifty_move_rule_gate | bounded-no-counterexample | excluded | bounded-no-counterexample | 15 | 3,749 | 0 | 0 | 0 | Yes |
| transitions/bishop_lock | bounded-no-counterexample | excluded | bounded-no-counterexample | 1 | 7 | 0 | 0 | 0 | Yes |
| transitions/fifty_move_rule_gate_start | bounded-no-counterexample | excluded | bounded-no-counterexample | 12 | 2,988 | 0 | 0 | 0 | Yes |

The independent exposed-entrance criterion fails in 17 components at 631 entrance squares. A completed local search does not cancel a failed entrance obligation. Exact coordinates and defender lists are retained in each source's JSON record.

Zero probes can indicate invalid setup or no legal local move; it is not a global success. Maximum depth does not mean every line was explored to that depth.

## Representative failures

One retained record per failure kind is shown below. The last played move is separate from a rejected White candidate or an unplayed newly available move. A fixed-policy counterexample does not exhaust alternative White responses or establish assembled-game reachability.

| Kind | Component / witness ID | Last played move | Qualification |
| --- | --- | --- | --- |
| None retained | Consult coverage and unresolved work | - | No failure witness is not a completeness claim. |

## Limits and unexamined work

Per-arrangement settings: 256 plies, 1,024 additional expanded states, 20,000 continuation probes and 25,000 frontier positions. Per-row effective settings and truncations remain in the JSON. Finite supplied geometry, conditional setups and abstract White waits limit the local claim; this is bounded local evidence, not a complete winning-strategy proof.

0 arrangements stopped after confirmed counterexamples. 0 queued positions were retired without examination; 0 already enumerated Black replies remain untested. Retired work is neither a pass nor a tested outcome, and a zero pending count does not establish a complete search. Reply counts for unopened positions are unknown. Standard initial candidates still run before failed continuations are retired.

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
