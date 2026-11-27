# White queen release results

The current collection checked 15,914,304 Black actions from 371 authored starts in 32 components. 197 starts closed on every branch. The search found unresolved positions in 12 starts, a missing White response in 0, a branch requiring adjoining geometry in 162 and an input choice in 2. A start can have several kinds of stop. The search recorded 0 starts with a played counterexample. Across the tested branches White liberated an original non-state queen 4,873,826 times, moved one 1,257,253 times and captured the Black king 31 times. [Review the replays](https://mjtb49.github.io/ChessMinskyWebsite/black-deviation-review.html?report=release) · [Compact data](../src/data/white-queen-release-audit.json)

## What the test covers

Each start appears once. Before the state queen first captures a Black pawn, every local Black actor can reply. That capture commits the branch to the pawn’s original interior. From then on, Black can pass or move a surviving actor that originated in that same interior. For example, the JZ state queen’s capture from (68,55) onto (65,52) selects Interior 5. The capture can select a different interior from the queen’s starting square or the wall she opens. Where there is no interior partition, all local actors remain eligible. An unassigned pawn in a partitioned component requires more context.

The full supplied position remains on the board. Every actual ply receives the confinement, original-piece immobility and mandatory-reply checks. A newly available legal move of an original blockaded non-state queen closes the branch. A compulsory guardian recapture takes precedence. The possible queen move is recorded separately from played plies. An actual non-state queen move or capture of the Black king also closes a branch. Register queens are tested in their separate attack audit.

## Results by component

Each start appears in exactly one column. A played failure takes precedence, followed by an open search, missing White policy, missing adjoining context and external input. Closed means every branch in the declared finite model reached an endpoint. The compact data retains all branch outcomes when a start has several kinds of stop.

| Component | Starts | Closed | Context | Input | Policy | Open | Failure | Black actions |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `state_caps/inc_state_top.txt` | 22 | 10 | 12 | 0 | 0 | 0 | 0 | 651,070 |
| `state_caps/jzdec_state_top.txt` | 29 | 14 | 15 | 0 | 0 | 0 | 0 | 1,265,426 |
| `state_caps/black_input_state_top.txt` | 16 | 8 | 8 | 0 | 0 | 0 | 0 | 388,980 |
| `state_caps/halt_state_top.txt` | 6 | 6 | 0 | 0 | 0 | 0 | 0 | 34 |
| `misc/inc_state_middle.txt` | 16 | 8 | 8 | 0 | 0 | 0 | 0 | 129,036 |
| `misc/jzdec_state_middle.txt` | 24 | 12 | 12 | 0 | 0 | 0 | 0 | 305,454 |
| `misc/black_input_state_middle.txt` | 8 | 4 | 4 | 0 | 0 | 0 | 0 | 27,218 |
| `state_caps/inc_state_bottom.txt` | 10 | 4 | 6 | 0 | 0 | 0 | 0 | 16,024 |
| `state_caps/jzdec_state_bottom.txt` | 27 | 12 | 15 | 0 | 0 | 0 | 0 | 1,637,280 |
| `state_caps/black_input_state_bottom.txt` | 13 | 6 | 7 | 0 | 0 | 0 | 0 | 310,500 |
| `transitions/transition_entrance_r.txt` | 4 | 2 | 2 | 0 | 0 | 0 | 0 | 2,177 |
| `transitions/transition_entrance_l.txt` | 4 | 2 | 2 | 0 | 0 | 0 | 0 | 2,177 |
| `transitions/transition_entrance_r_with_white_input.txt` | 10 | 5 | 4 | 1 | 0 | 0 | 0 | 1,399,083 |
| `transitions/transition_entrance_l_with_white_input.txt` | 10 | 5 | 4 | 1 | 0 | 0 | 0 | 1,399,083 |
| `transitions/transition_exit.txt` | 7 | 4 | 3 | 0 | 0 | 0 | 0 | 13,308 |
| `transitions/transition_exit_r.txt` | 4 | 2 | 2 | 0 | 0 | 0 | 0 | 2,369 |
| `transitions/transition_exit_l.txt` | 4 | 2 | 2 | 0 | 0 | 0 | 0 | 2,369 |
| `transitions/transition_exit_with_white_input.txt` | 7 | 4 | 3 | 0 | 0 | 0 | 0 | 13,308 |
| `transitions/transition_exit_r_with_white_input.txt` | 7 | 4 | 3 | 0 | 0 | 0 | 0 | 13,450 |
| `transitions/transition_exit_l_with_white_input.txt` | 4 | 2 | 2 | 0 | 0 | 0 | 0 | 2,369 |
| `transitions/transition_exit_start_with_white_input.txt` | 4 | 2 | 2 | 0 | 0 | 0 | 0 | 2,369 |
| `transitions/diagonal_turn_l.txt` | 4 | 2 | 2 | 0 | 0 | 0 | 0 | 3,504 |
| `transitions/diagonal_turn_r.txt` | 4 | 2 | 2 | 0 | 0 | 0 | 0 | 3,541 |
| `transitions/diagonal_merger_l.txt` | 4 | 2 | 2 | 0 | 0 | 0 | 0 | 3,504 |
| `transitions/diagonal_merger_r.txt` | 4 | 2 | 2 | 0 | 0 | 0 | 0 | 3,541 |
| `state_blocks/black_input_gate.txt` | 29 | 19 | 6 | 0 | 0 | 4 | 0 | 2,272,561 |
| `state_blocks/jz.txt` | 58 | 34 | 16 | 0 | 0 | 8 | 0 | 5,554,834 |
| `state_blocks/gate_bottom_to_top.txt` | 8 | 4 | 4 | 0 | 0 | 0 | 0 | 72,730 |
| `misc/pipe_l_leak.txt` | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 16 |
| `misc/pipe_r_leak.txt` | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 16 |
| `transitions/fifty_move_rule_gate.txt` | 11 | 6 | 5 | 0 | 0 | 0 | 0 | 213,572 |
| `transitions/fifty_move_rule_gate_start.txt` | 9 | 4 | 5 | 0 | 0 | 0 | 0 | 203,401 |
| **Total** | **371** | **197** | **160** | **2** | **0** | **12** | **0** | **15,914,304** |

The other 20 components have no authored local start. Their setup inventory remains in the report. It records 257,575 geometric placements across all components. A possible starting placement alone does not establish a release.

## Scope and outstanding branches

| Black turn scope | Tested Black actions | Passes included | Queued positions | Context stops | Input choices |
|---|---:|---:|---:|---:|---:|
| Selected original interior | 15,081,263 | 2,597,134 | 339,332 | 0 | 0 |
| Before first pawn capture | 833,041 | 14,101 | 4,561 | 1,774 | 2 |

In 292 exhausted starts, the state queen captured a pawn with a known original interior on at least one branch. **292 of those starts reached queen release or captured the Black king on every branch that selected an interior.** In 99 of them, other branches stopped for adjoining geometry or an input choice before that first pawn capture. The conditional count excludes unfinished searches and starts with no observed interior selection.

The search checked 6,979 of 6,979 legal Black replies to the opening White moves. It left 343,893 queued positions. A queued position can have several legal replies. The search also recorded 1,776 branch stops. The review GUI includes exact per-start and per-interior counts with example lines.

| Unresolved branch kind | Occurrences |
|---|---:|
| `pending-frontier` | 343,893 |
| `component-context-required` | 1,774 |
| `authored-white-choice-required` | 2 |

A pending position has unexamined replies. A context stop reaches a component exit or an operation that requires information from the machine. A White input choice must be supplied by the player. A policy stop identifies a position where the fixed response is absent or fails its safety check.

In the BLACK Input lower crossing, White can take the gate bishop on (27,33), take the critical pawn on (22,33) and continue to (13,33). Across the whole `release-14` start the search tested 262,144 Black actions, recorded 0 missing or unsafe White responses and left 19,756 positions queued. [BLACK Input release route](black-deviations.md)

## WHITE-input transition entrances

The repeat-entry and repeat-crossing starts approach the same wall from (22,25) and (39,25). The third start begins on (39,42), immediately before the state queen captures (38,41). After a permitted bishop capture from the bridge on (36,41), White takes the wall pawn on (27,32) directly when safe. The liberation column counts a queen gaining a legal move. The move column counts her actual first move.

| Hand | Starting stage | Start | Black actions | Liberations | Queen moves | Context stops before capture | Queued |
|---|---|---|---:|---:|---:|---:|---:|
| Left | Repeat entry | release-5 | 721,114 | 225,785 | 19,850 | 82 | 0 |
| Left | Repeat crossing | release-7 | 671,866 | 193,277 | 18,746 | 82 | 0 |
| Left | Before Q×(38,41) | release-8 | 2,553 | 768 | 71 | 0 | 0 |
| Right | Repeat entry | release-5 | 721,114 | 225,785 | 19,850 | 82 | 0 |
| Right | Repeat crossing | release-7 | 671,866 | 193,277 | 18,746 | 82 | 0 |
| Right | Before Q×(38,41) | release-8 | 2,553 | 768 | 71 | 0 | 0 |

### Where replies remain untested

The last column gives the largest queue belonging to a single selected interior. In those positions Black can only pass or move a piece that originated in that interior.

| Component | Open starts | Queued positions | Before the first pawn capture | Selected interior with the most queued positions |
|---|---:|---:|---:|---|
| `state_blocks/black_input_gate.txt` | 4 | 123,293 | 1,784 | Interior 2 (114,948) |
| `state_blocks/jz.txt` | 8 | 220,600 | 2,777 | Interior 5 (217,651) |

### Largest remaining queues

| Component and start | Black actions tested | Queued positions | Scope with the most queued positions |
|---|---:|---:|---|
| `state_blocks/black_input_gate.txt` · `release-18` | 524,288 | 41,659 | Interior 2 (38,762) |
| `state_blocks/jz.txt` · `release-3` | 262,144 | 41,302 | Interior 5 (40,829) |
| `state_blocks/black_input_gate.txt` · `release-16` | 524,288 | 41,210 | Interior 2 (38,341) |
| `state_blocks/jz.txt` · `release-1` | 262,144 | 39,669 | Interior 5 (39,196) |
| `state_blocks/jz.txt` · `release-3-critical-both-absent` | 262,144 | 26,974 | Interior 5 (26,389) |
| `state_blocks/jz.txt` · `release-1-critical-both-absent` | 262,144 | 24,148 | Interior 5 (23,623) |

One recorded position in `state_blocks/black_input_gate.txt`, `release-18`, reaches ply 15 with 9 untested Black replies. The remaining choices include a bishop from (22,32) to (19,29), a pawn from (22,34) to (22,33), and a Black pass. The reviewer can replay the position and display each untested move.

## Reproduction

| Black reply limit | Expanded position limit | Ply limit | Starts | Starts with a pending queue |
|---:|---:|---:|---:|---:|
| 512 | 512 | 128 | 4 | 0 |
| 8,192 | 8,192 | 128 | 261 | 0 |
| 49,152 | 49,152 | 128 | 1 | 0 |
| 262,144 | 262,144 | 128 | 92 | 10 |
| 524,288 | 524,288 | 128 | 9 | 2 |
| 1,048,576 | 1,048,576 | 128 | 4 | 0 |

Collected with White policy 15, release audit 11 and Node 22.14.0. The SHA-256 of the runtime and input geometry is `1c0e572e8bc4fe8392b26af97e01fe2270f76378f3cbaa80c88505a22c71e1f1`. Each start records the depth reached, counts and limits. The ordinary pipe starts use their own published bounds.

15 of the 371 starts were collected on the recorded collection runtime. 356 earlier measurements were verified equivalent through their recorded limits.

- 267 starts were measured with runtime `47954a2d408dc7eb39650140d56e0f5d5059c176ac585f4268cd38b84d9524f0`.

- 12 starts were measured with runtime `60991ce3ddc65f671480dac2529379ef9b2ca6f2b0111d4e2ecf81392e87fc2d`.

- 20 starts were measured with runtime `fe2ff06b2b72a2ada5b5c9a73169b5f14dd36de050bd6c994f9466c6e540dc90`.

- 57 starts were measured with runtime `5e07013f87914845698aeb9aef07b066235ef598e41b2eb0404202f9668aaa10`.

The collection record gives the following rationale.

> The component and its gate guards changed only in JZDEC State Bottom. All 27 starts there were measured again. The 344 other complete search inputs, including any adjoining geometry, matched the archived requests. This local release search excludes register queens and ends at liberation, before the assembled victory march. Each reused phase matched its original checkpoint, limits, coverage and unsampled witnesses. Corrected starts have two native runtimes. Their only difference is the source hash for the lazy march setup index. This lookup selects a precomputed march geometry after liberation. Both versions have identical index contents. The per-start measurement record identifies which runtime collected each start.

The public provenance lists every reused start. The full comparison and per-start evidence hashes are saved in `audit-results/release-equivalence-be9b7b3523dbd1beebc42ad1dc1f6890e233e27a86f4c2a7e2e57691538adfff.json`.

Run the full inventory using the limits in the current publication, or check one start against its stored counts and retained replays. The commands use two workers because a large search graph can occupy several GiB. Adjust the worker count to the available memory.

```powershell
node tools/audits/compile-white-queen-release-audit.js --workers 2 --phase-checkpoints audit-results/release-checkpoints
node tools/audits/compile-white-queen-release-audit.js --check-start state_blocks/jz.txt release-6
node tools/audits/compile-white-queen-release-audit.js --workers 2 --check
```

The full unsampled report is stored locally at `audit-results/white-queen-release-audit-a7e98a958aa3fd2b5df374cb834f0ef5dcbeede2c9469f15f94fc4131729b8b6.json`. Its SHA-256 is `a7e98a958aa3fd2b5df374cb834f0ef5dcbeede2c9469f15f94fc4131729b8b6`. The reviewer loads the compact publication directly. [Audit storage](audit-storage.md)
