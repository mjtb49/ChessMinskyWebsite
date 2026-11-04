# Black deviation review results

Current standard evidence from [black-deviation-audit.json](../dist/data/black-deviation-audit.json). Rendering reads saved JSON and runs no probes. Inspect witnesses in the [reviewer](../dist/black-deviation-review.html); see the separate [queen-release results](white-queen-release-results.md) for liberation endpoints.

The separate [larger standard followups](black-deviation-followups.md) preserve higher-budget non-pipe investigations, including HALT failures after the queen-release endpoint under both the earlier and corrected local policies. Those results do not replace the standard-budget counts below.

All 52 standard source rows retain their completed prior collections after the final two JZ-only release-chooser corrections. The standard audit calls the unchanged capture-only API and never invokes that release chooser; all source requests, actor ownership and compiled capture-policy metadata were also compared under the exact previous and current engines. An additional JZ standard recomputation was stopped before completion at the author’s request to finish the investigations; no partial coverage or fresh-row claim is included. The JSON preserves every earlier source refresh, actual collection fingerprint, reviewed pure optimization and projection-text normalization, including the preceding genuine HALT refresh. No archived extended pipe search was repeated.

Earlier source refreshes and separately checked runtime equivalences are retained in the JSON's chronological `priorRefreshes` history; their original collection and report hashes have not been replaced.

This compact publication preserves exact recorded totals and a selection of replayable representative examples. Original report and source hashes identify the unsampled full evidence retained in local archives, not the shortened published rows. Publication metadata records the selected examples separately. Omitted examples and candidate previews remain archived; compaction runs no new probes.

The declared checks cover original immobility and identities, authored capture/HALT exceptions, actual blue arrivals with the Crossing rook, Bishop Lock bishop, pipe-pawn and BLACK-input pawn destination exemptions, immediate recapture of other blue pawns, actual original-component-edge arrivals (top/bottom only for pawns), actual cross-area arrivals after every ply, and every legal cross-area Black target at setup or whenever Black moves next. Exact [criteria and scope](black-deviations.md#failure-criteria), [regions](black-deviations.md#regions-and-square-labels) and [ranked White responses](white-guardian-roles.md#response-order) are defined in the guides.

## Coverage

| Measure | Recorded count |
| --- | ---: |
| Tested components / arrangements | 52 / 532 |
| Black-turn probes (piece moves and abstract passes) | 10,864,093 |
| Abstract Black passes | 118,640 |
| Original arrangements / interior projections | 148 / 485 |
| Initial queen-entry / local-move probes | 2,594,376 / 5,659 |
| Continuation probes | 8,264,058 |
| White replies / authored quiet replies | 1,448,155 / 4,483 |
| Failures including invalid setups | 0 |
| Invalid setups (not Black probes) | 0 |
| Pawn moves / pawn captures | 33,576 / 3,981 |
| Expanded / merged states | 133,624 / 3,126,887 |
| Maximum explored Black turns | 128 |
| Pending / omitted frontier states | 6,739,821 / 834,335 |
| Components without complete search | 30 |
| Retained representative records | 313 |

Component statuses: bounded-no-counterexample: 22; context-required: 13; inconclusive: 17. Single-piece exclusions are not tested components. Invalid setups have no played move and do not enter the probe outcome table. Retained records are a storage sample, not the total tests.

Each interior projection prevents Black actors assigned to other interiors from initiating moves; White may still capture or alter those pieces on the full board. Register queens and unassigned actors remain available. The results do not certify arbitrary interleavings of White wall changes between interiors.

## Outcomes of every tested Black probe

Each probe has exactly one outcome below. The renderer verifies each component's sum and the total against the saved Black-move counts. Pawn/capture counters overlap these outcomes; do not add them as extra tests.

| Outcome | Tests | Meaning |
| --- | ---: | --- |
| `abstract-black-pass` | 118,620 | Black spends a turn elsewhere; local occupancy is unchanged and White still responds. |
| `black-king-captured` | 44,942 | White captured Black's king. |
| `existing-gate-guard-push` | 15,669 | An originally available guard push defers the changed-gate obligation. |
| `gate-guard-pawn-push` | 448 | The designated guard push defers the state-queen obligation. |
| `halt-winning-continuation` | 4,483 | The HALT state queen played its authored quiet threat. |
| `local-piece-recaptured` | 45,752 | White captured the moved local Black piece. |
| `pawn-blocked` | 9,499 | The pawn is blocked; another attacker may still unlock it. |
| `pawn-continues` | 1,001 | The surviving pawn remains under investigation. |
| `permitted-crossing-entry` | 25 | An allowed internal crossing queen remains active. |
| `queen-entry-continues` | 9,096,025 | The queen survives on an allowed approach or transit square; follow-ups remain. |
| `queen-recaptured` | 775,932 | White captured the moved register queen. |
| `quiet-local-move` | 174,651 | Local Black motion continues without an immediate White capture. |
| `third-queen-recaptured` | 577,046 | White captured the third register queen; local actors may remain active. |
| **Total** | **10,864,093** | All recorded probes, including those without retained examples. |

## Component results

| Component | Result | Arrangements | Probes | Failures (setups included) | Pending | Omitted | Complete |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| state_caps/inc_state_top | inconclusive | 30 | 810,965 | 0 | 711,710 | 0 | No |
| state_caps/jzdec_state_top | inconclusive | 56 | 1,826,825 | 0 | 1,400,000 | 385,259 | No |
| state_caps/black_input_state_top | inconclusive | 20 | 506,528 | 0 | 292,488 | 0 | No |
| state_caps/halt_state_top | inconclusive | 6 | 93,460 | 0 | 22,684 | 0 | No |
| misc/inc_state_middle | inconclusive | 20 | 476,088 | 0 | 262,188 | 0 | No |
| misc/jzdec_state_middle | inconclusive | 42 | 1,101,432 | 0 | 789,348 | 0 | No |
| misc/black_input_state_middle | inconclusive | 6 | 140,976 | 0 | 76,400 | 0 | No |
| misc/halt_state_middle | context-required | 1 | 21,861 | 0 | 11,825 | 0 | No |
| state_caps/inc_state_bottom | inconclusive | 6 | 163,124 | 0 | 143,072 | 0 | No |
| state_caps/jzdec_state_bottom | inconclusive | 42 | 1,553,928 | 0 | 1,050,000 | 449,036 | No |
| state_caps/black_input_state_bottom | inconclusive | 12 | 321,453 | 0 | 216,389 | 0 | No |
| state_caps/halt_state_bottom | context-required | 1 | 20,365 | 0 | 10,251 | 0 | No |
| transitions/transition_entrance_r | bounded-no-counterexample | 2 | 458 | 0 | 0 | 0 | Yes |
| transitions/transition_entrance_l | bounded-no-counterexample | 2 | 458 | 0 | 0 | 0 | Yes |
| transitions/transition_entrance_r_with_white_input | bounded-no-counterexample | 18 | 5,041 | 0 | 0 | 0 | Yes |
| transitions/transition_entrance_l_with_white_input | bounded-no-counterexample | 18 | 5,041 | 0 | 0 | 0 | Yes |
| transitions/transition_exit | bounded-no-counterexample | 6 | 888 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_r | bounded-no-counterexample | 2 | 296 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_l | bounded-no-counterexample | 2 | 296 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_start | bounded-no-counterexample | 1 | 1 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_with_white_input | bounded-no-counterexample | 6 | 888 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_r_with_white_input | bounded-no-counterexample | 6 | 888 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_l_with_white_input | bounded-no-counterexample | 2 | 296 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_start_with_white_input | bounded-no-counterexample | 2 | 296 | 0 | 0 | 0 | Yes |
| transitions/horizontal_white_input_connector | bounded-no-counterexample | 12 | 3,108 | 0 | 0 | 0 | Yes |
| transitions/diagonal_turn_l | bounded-no-counterexample | 2 | 910 | 0 | 0 | 0 | Yes |
| transitions/diagonal_turn_r | bounded-no-counterexample | 2 | 940 | 0 | 0 | 0 | Yes |
| transitions/diagonal_merger_l | bounded-no-counterexample | 2 | 910 | 0 | 0 | 0 | Yes |
| transitions/diagonal_merger_r | bounded-no-counterexample | 2 | 940 | 0 | 0 | 0 | Yes |
| transitions/crossing | bounded-no-counterexample | 1 | 73 | 0 | 0 | 0 | Yes |
| transitions/diagonal_pipe_quantum | bounded-no-counterexample | 1 | 1 | 0 | 0 | 0 | Yes |
| misc/wall_bottom_right_corner | context-required | 1 | 20,134 | 0 | 7,745 | 0 | No |
| misc/wall_bottom_left_corner | context-required | 1 | 20,337 | 0 | 7,504 | 0 | No |
| misc/wall_hole_r | context-required | 1 | 20,088 | 0 | 5,805 | 0 | No |
| misc/wall_hole_l | context-required | 1 | 20,088 | 0 | 6,886 | 0 | No |
| misc/wall_right_t | context-required | 1 | 20,129 | 0 | 7,630 | 0 | No |
| misc/wall_left_t | context-required | 1 | 20,332 | 0 | 7,697 | 0 | No |
| misc/wall_top_right_corner | context-required | 1 | 20,112 | 0 | 6,881 | 0 | No |
| misc/wall_top_left_corner | context-required | 1 | 20,297 | 0 | 6,984 | 0 | No |
| misc/wall_horizontal | context-required | 1 | 20,189 | 0 | 7,783 | 0 | No |
| misc/wall_vertical | context-required | 1 | 11,450 | 0 | 1,730 | 0 | No |
| state_blocks/black_input_gate | inconclusive | 56 | 1,213,127 | 0 | 536,150 | 0 | No |
| state_blocks/jz | inconclusive | 96 | 2,183,340 | 0 | 1,064,638 | 0 | No |
| state_blocks/gate_bottom_to_top | inconclusive | 6 | 122,496 | 0 | 47,625 | 0 | No |
| misc/pipe_l_leak | inconclusive | 1 | 20,428 | 0 | 8,957 | 0 | No |
| misc/pipe_l_no_leak | inconclusive | 1 | 20,351 | 0 | 8,477 | 0 | No |
| misc/pipe_r_leak | inconclusive | 1 | 13,112 | 0 | 6,642 | 0 | No |
| misc/pipe_r_no_leak | inconclusive | 1 | 12,601 | 0 | 6,181 | 0 | No |
| misc/pipe_quantum | context-required | 1 | 20,004 | 0 | 8,151 | 40 | No |
| transitions/fifty_move_rule_gate | bounded-no-counterexample | 15 | 3,749 | 0 | 0 | 0 | Yes |
| transitions/bishop_lock | bounded-no-counterexample | 1 | 7 | 0 | 0 | 0 | Yes |
| transitions/fifty_move_rule_gate_start | bounded-no-counterexample | 12 | 2,988 | 0 | 0 | 0 | Yes |

Zero probes can indicate invalid setup or no legal local move; it is not a global success. Maximum depth does not mean every line was explored to that depth.

## Representative failures

One retained record per failure kind is shown below. The last played move is separate from a rejected White candidate or an unplayed newly available move. A fixed-policy counterexample does not exhaust alternative White responses or establish assembled-game reachability.

| Kind | Component / witness ID | Last played move | Qualification |
| --- | --- | --- | --- |
| None retained | Consult coverage and unresolved work | - | No failure witness is not a completeness claim. |

## Limits and unexamined work

Per-arrangement settings: 256 plies, 1,024 additional expanded states, 20,000 continuation probes and 25,000 frontier positions. Per-row effective settings and truncations remain in the JSON. Finite exterior motion, conditional queen deployments and abstract White waits limit the claim; this is bounded local evidence, not a complete winning-strategy proof.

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
