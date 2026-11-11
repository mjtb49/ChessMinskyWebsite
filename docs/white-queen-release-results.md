# White queen release results

The [release report](../dist/data/white-queen-release-audit.json) covers **52 components**, **371 base release phases** and **1,777 projected variants** under White policy 9, criteria 10 and interior partition 3. Select **White queen release continuations** in the [reviewer](../dist/black-deviation-review.html).

This is saved **policy-9 evidence**, not a refresh under current White policy 10.
Policy 10 gives legal physical king captures absolute terminal priority. The
searches below have not been rerun or certified under that change; their exact
counts, witnesses and collection provenance remain unchanged.

The latest investigation genuinely reran **all 54 previously budget-inconclusive central JZ projections** with larger limits. **8 now close**, **46 remain inconclusive**, and the fresh searches record **0 failures**. Their new counts replace the earlier prefixes. The other **1,723 projected records retain their earlier evidence**; they were not rerun for this followup or for the criteria metadata update. Exact original and followup runtime hashes remain separate in the publication provenance.

Across the complete saved report there are **1,350 closed variants**, **46 inconclusive variants**, and **0 local continuation failures**. Context and explicit WHITE-input choices remain separate obligations, not successful closures. Component statuses are **48 context-required**, **3 bounded-no-counterexample**, **1 inconclusive**.

| Recorded measure | Total |
| --- | ---: |
| Tested Black turns, including abstract passes | 8,616,228 |
| Abstract Black passes | 631,684 |
| White moves | 8,617,122 |
| First non-state-queen endpoints | 5,165,258 |
| Local continuation failures | 0 |
| Pending frontier positions | 108,536 |
| Other unresolved branch stops | 883 |
| Context-required outcomes | 871 |
| Input-choice-required outcomes | 12 |
| Unsupported-policy outcomes | 0 |

## What the investigation established

Every previously pending central JZ projection had exhausted its Black-reply budget. Increasing the ply limit alone would not address those cutoffs. The followup keeps the existing 128-ply limit, original local actors, abstract Black passes, programmed White choices and every immobility/confinement check. The register audit's radius and half-move stopping rule do not apply here.

JZ release-2 provides a concrete closure: it needed **67,281 Black turns**, **3,390 passes** and **46,936 endpoint outcomes**, with no remaining branch. Its earlier 32,768-reply attempt had stopped before completing the same graph. The retained 11-ply witnesses for release-2 with both critical pawns present and absent were independently replayed, including six exact White choices each, all local Black actor checks, full immobility/confinement checks and the GUI final board. Those replays validate the examples, not a second exhaustive enumeration.

The code review and observational probes did not justify dropping additional moves. In a representative probe, 7,717 White chooser calls contained 6,153 available immediate wall-queen endpoints and **zero optional-bishop captures preempting those endpoints**. A separate 32,768-reply probe observed 54,592 state-key calls and 2,304 distinct states: removing selected opening/diagnostic annotations merged **no states**. An 8,192-reply probe found **no repeated already-recorded proof edge**. All 54 starting boards and capture policies differ, so one search was not presented as evidence for the others. No speculative White-priority or transposition change was applied.

These measurements support an exhausted-search explanation for the measured cases. They do not prove the current graph representation is optimal or that every remaining variation is winning. The larger searches still stop honestly wherever their recorded budgets end. A deeper run can expose more pending positions even while fewer whole variants remain inconclusive; frontier counts are not counts of counterexamples.

## JZ pockets and remaining cases

JZ has eight numbered interiors, including **Interior 7 (x<=36)**, **Interior 5 (x=37..65)** and **Interior 8 (x>=66)**. Interior 5 contains both dual-gate bishops. Each condition is a supplied starting position, not an assembled-history reachability certificate.

| JZ interior | Variants | Closed | Inconclusive variants | Pending positions | Other unresolved stops |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 58 | 50 | 0 | 0 | 8 |
| 2 | 58 | 50 | 0 | 0 | 8 |
| 3 | 58 | 54 | 0 | 0 | 4 |
| 4 | 58 | 54 | 0 | 0 | 4 |
| 5 | 58 | 8 | 46 | 108,536 | 4 |
| 6 | 58 | 54 | 0 | 0 | 4 |
| 7 | 58 | 54 | 0 | 0 | 4 |
| 8 | 58 | 54 | 0 | 0 | 4 |

Every currently inconclusive ID and its tested limit is listed below. Context and input-choice stops are also retained in the report's per-variant coverage; they cannot be settled merely by increasing a local reply budget.

| Projected variant | Pending positions | Tested Black turns | Current reply cap | Cutoff/reason |
| --- | ---: | ---: | ---: | --- |
| `release-0@state_blocks/jz.txt@0,0/interior-5` | 4,607 | 262,144 | 262,144 | maxEdges |
| `release-1@state_blocks/jz.txt@0,0/interior-5` | 847 | 131,072 | 131,072 | maxEdges |
| `release-3@state_blocks/jz.txt@0,0/interior-5` | 2,561 | 131,072 | 131,072 | maxEdges |
| `release-4@state_blocks/jz.txt@0,0/interior-5` | 2,262 | 131,072 | 131,072 | maxEdges |
| `release-5@state_blocks/jz.txt@0,0/interior-5` | 3,559 | 131,072 | 131,072 | maxEdges |
| `release-6@state_blocks/jz.txt@0,0/interior-5` | 2,985 | 131,072 | 131,072 | maxEdges |
| `release-7@state_blocks/jz.txt@0,0/interior-5` | 847 | 131,072 | 131,072 | maxEdges |
| `release-9@state_blocks/jz.txt@0,0/interior-5` | 2,493 | 131,072 | 131,072 | maxEdges |
| `release-10@state_blocks/jz.txt@0,0/interior-5` | 847 | 131,072 | 131,072 | maxEdges |
| `release-12@state_blocks/jz.txt@0,0/interior-5` | 2,550 | 131,072 | 131,072 | maxEdges |
| `release-13@state_blocks/jz.txt@0,0/interior-5` | 2,493 | 131,072 | 131,072 | maxEdges |
| `release-14@state_blocks/jz.txt@0,0/interior-5` | 2,550 | 131,072 | 131,072 | maxEdges |
| `release-15@state_blocks/jz.txt@0,0/interior-5` | 2,493 | 131,072 | 131,072 | maxEdges |
| `release-17@state_blocks/jz.txt@0,0/interior-5` | 3,141 | 131,072 | 131,072 | maxEdges |
| `release-18@state_blocks/jz.txt@0,0/interior-5` | 2,621 | 131,072 | 131,072 | maxEdges |
| `release-19@state_blocks/jz.txt@0,0/interior-5` | 847 | 131,072 | 131,072 | maxEdges |
| `release-21@state_blocks/jz.txt@0,0/interior-5` | 2,493 | 131,072 | 131,072 | maxEdges |
| `release-22@state_blocks/jz.txt@0,0/interior-5` | 2,550 | 131,072 | 131,072 | maxEdges |
| `release-23@state_blocks/jz.txt@0,0/interior-5` | 2,493 | 131,072 | 131,072 | maxEdges |
| `release-24@state_blocks/jz.txt@0,0/interior-5` | 2,550 | 131,072 | 131,072 | maxEdges |
| `release-25@state_blocks/jz.txt@0,0/interior-5` | 2,493 | 131,072 | 131,072 | maxEdges |
| `release-26@state_blocks/jz.txt@0,0/interior-5` | 2,550 | 131,072 | 131,072 | maxEdges |
| `release-27@state_blocks/jz.txt@0,0/interior-5` | 2,493 | 131,072 | 131,072 | maxEdges |
| `release-0-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 2,493 | 131,072 | 131,072 | maxEdges |
| `release-1-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 847 | 131,072 | 131,072 | maxEdges |
| `release-3-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 2,561 | 131,072 | 131,072 | maxEdges |
| `release-4-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 2,262 | 131,072 | 131,072 | maxEdges |
| `release-5-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 3,559 | 131,072 | 131,072 | maxEdges |
| `release-6-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 2,985 | 131,072 | 131,072 | maxEdges |
| `release-7-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 847 | 131,072 | 131,072 | maxEdges |
| `release-9-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 2,493 | 131,072 | 131,072 | maxEdges |
| `release-10-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 847 | 131,072 | 131,072 | maxEdges |
| `release-12-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 2,550 | 131,072 | 131,072 | maxEdges |
| `release-13-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 2,493 | 131,072 | 131,072 | maxEdges |
| `release-14-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 2,550 | 131,072 | 131,072 | maxEdges |
| `release-15-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 2,493 | 131,072 | 131,072 | maxEdges |
| `release-17-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 3,141 | 131,072 | 131,072 | maxEdges |
| `release-18-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 2,621 | 131,072 | 131,072 | maxEdges |
| `release-19-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 847 | 131,072 | 131,072 | maxEdges |
| `release-21-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 2,493 | 131,072 | 131,072 | maxEdges |
| `release-22-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 2,550 | 131,072 | 131,072 | maxEdges |
| `release-23-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 2,493 | 131,072 | 131,072 | maxEdges |
| `release-24-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 2,550 | 131,072 | 131,072 | maxEdges |
| `release-25-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 2,493 | 131,072 | 131,072 | maxEdges |
| `release-26-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 2,550 | 131,072 | 131,072 | maxEdges |
| `release-27-critical-both-absent@state_blocks/jz.txt@0,0/interior-5` | 2,493 | 131,072 | 131,072 | maxEdges |

## Exact component outcomes

| Component | Pocket variants | Closed variants | Black turns | Endpoints | Pending positions | Other unresolved stops | Failures |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `state_caps/inc_state_top.txt` | 110 | 80 | 143,080 | 47,947 | 0 | 131 | 0 |
| `state_caps/jzdec_state_top.txt` | 203 | 161 | 284,719 | 92,935 | 0 | 102 | 0 |
| `state_caps/black_input_state_top.txt` | 64 | 52 | 100,760 | 32,368 | 0 | 12 | 0 |
| `state_caps/halt_state_top.txt` | 6 | 6 | 34 | 0 | 0 | 0 | 0 |
| `misc/inc_state_middle.txt` | 64 | 44 | 78,692 | 25,544 | 0 | 20 | 0 |
| `misc/jzdec_state_middle.txt` | 144 | 102 | 176,070 | 57,444 | 0 | 42 | 0 |
| `misc/black_input_state_middle.txt` | 16 | 10 | 20,002 | 6,396 | 0 | 6 | 0 |
| `misc/halt_state_middle.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `state_caps/inc_state_bottom.txt` | 20 | 10 | 20,306 | 7,710 | 0 | 48 | 0 |
| `state_caps/jzdec_state_bottom.txt` | 162 | 122 | 203,033 | 71,923 | 0 | 210 | 0 |
| `state_caps/black_input_state_bottom.txt` | 39 | 31 | 60,923 | 21,271 | 0 | 41 | 0 |
| `state_caps/halt_state_bottom.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `transitions/transition_entrance_r.txt` | 4 | 2 | 7,962 | 3,243 | 0 | 2 | 0 |
| `transitions/transition_entrance_l.txt` | 4 | 2 | 8,538 | 3,336 | 0 | 2 | 0 |
| `transitions/transition_entrance_r_with_white_input.txt` | 60 | 22 | 24,118 | 8,519 | 0 | 88 | 0 |
| `transitions/transition_entrance_l_with_white_input.txt` | 60 | 22 | 24,118 | 8,519 | 0 | 88 | 0 |
| `transitions/transition_exit.txt` | 14 | 10 | 11,910 | 2,916 | 0 | 4 | 0 |
| `transitions/transition_exit_r.txt` | 4 | 2 | 2,878 | 686 | 0 | 2 | 0 |
| `transitions/transition_exit_l.txt` | 4 | 2 | 2,878 | 686 | 0 | 2 | 0 |
| `transitions/transition_exit_start.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `transitions/transition_exit_with_white_input.txt` | 14 | 10 | 11,916 | 2,883 | 0 | 4 | 0 |
| `transitions/transition_exit_r_with_white_input.txt` | 14 | 10 | 12,189 | 2,915 | 0 | 4 | 0 |
| `transitions/transition_exit_l_with_white_input.txt` | 4 | 2 | 2,878 | 671 | 0 | 2 | 0 |
| `transitions/transition_exit_start_with_white_input.txt` | 4 | 2 | 2,878 | 671 | 0 | 2 | 0 |
| `transitions/horizontal_white_input_connector.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `transitions/diagonal_turn_l.txt` | 4 | 2 | 4,807 | 1,468 | 0 | 2 | 0 |
| `transitions/diagonal_turn_r.txt` | 4 | 2 | 6,252 | 2,262 | 0 | 2 | 0 |
| `transitions/diagonal_merger_l.txt` | 4 | 2 | 4,807 | 1,442 | 0 | 2 | 0 |
| `transitions/diagonal_merger_r.txt` | 4 | 2 | 6,255 | 2,225 | 0 | 2 | 0 |
| `transitions/crossing.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `transitions/diagonal_pipe_quantum.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_bottom_right_corner.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_bottom_left_corner.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_hole_r.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_hole_l.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_right_t.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_left_t.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_top_right_corner.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_top_left_corner.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_horizontal.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_vertical.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `state_blocks/black_input_gate.txt` | 203 | 194 | 216,669 | 75,431 | 0 | 9 | 0 |
| `state_blocks/jz.txt` | 464 | 378 | 7,070,716 | 4,650,450 | 108,536 | 40 | 0 |
| `state_blocks/gate_bottom_to_top.txt` | 16 | 12 | 27,460 | 8,672 | 0 | 4 | 0 |
| `misc/pipe_l_leak.txt` | 2 | 2 | 18 | 8 | 0 | 0 | 0 |
| `misc/pipe_l_no_leak.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/pipe_r_leak.txt` | 2 | 2 | 18 | 8 | 0 | 0 | 0 |
| `misc/pipe_r_no_leak.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/pipe_quantum.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `transitions/fifty_move_rule_gate.txt` | 33 | 28 | 44,403 | 13,839 | 0 | 5 | 0 |
| `transitions/bishop_lock.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `transitions/fifty_move_rule_gate_start.txt` | 27 | 22 | 34,941 | 10,870 | 0 | 5 | 0 |

All pocket IDs, outcomes, limits and depth coverage remain available in the compact JSON. Published examples are sampled; summing their occurrence counts is not a replacement for the exact coverage totals.

## Scope and bounds

A branch ends at the **first actual move by an original White queen other than the tracked state queen**; capturing Black's king is separately terminal. This establishes the requested local release endpoint, not a complete winning continuation of the assembled machine. White-only candidate plans are previews, not alternating-move proofs.

Register queens are physically absent from these local searches: they cannot move, attack, block or be deployed. Original trapped construction queens remain protected. Their separate outside-attack model is documented in [Register-queen combinations](register-queen-audit.md).

Each projection permits moves by its originally owned Black actors and unassigned local actors. Other interiors' Black actors cannot initiate moves in that projection; White still acts on the full board and may capture or alter them. Abstract Black passes represent moves elsewhere. Actual cross-area travel is checked after every ply, and all available cross-area targets are forbidden whenever Black moves next, including setup and after White replies. The checker also examines actors outside the active projection. Original identity, immobility, capture and edge/blue-arrival restrictions remain in force. See [Black deviations](black-deviations.md).

Successful spatial confinement and separately closed projections do **not** certify arbitrary joint interleavings of White wall changes. Supplied setups are conditional positions, and missing adjoining geometry remains a real limitation.

The ordinary baseline uses 8,192 general positions and replies, 128 plies, and initial planning budget 64, with retries at 256, 1,024 and 4,096. The 53 new ordinary followup projections use an adaptive 32,768 to 131,072 reply budget; release-0 also reaches the separately recorded 262,144 stage if required. Closed stages stop naturally. These are actual effective limits in the final evidence:

| Variants | General-position cap | Reply cap reached | Ply cap | Initial planning cap |
| ---: | ---: | ---: | ---: | ---: |
| 1,719 | 8,192 | 8,192 | 128 | 64 |
| 1 | 262,144 | 262,144 | 128 | 64 |
| 53 | 131,072 | 131,072 | 128 | 64 |
| 4 | 64 | 512 | 48 | 64 |

Exact finishing checks consume the same reply budget and have separate counters; they are not extra complete variants. Larger results replace only their matching prior records, never add an already-tested prefix a second time. The ordinary leaky Pipe-L/Pipe-R phases retain 64 positions, 512 replies and 48 plies. **No extended pipe-crossing search was rerun, resumed or deepened.**

The separate setup-only inventory checks **257,569 hypothetical empty-square placements**: **256,848** satisfy cross-interior confinement and **721** violate it; none lacks confinement context. All pass original Black immobility. These are setup checks, not expanded release continuations. JZ accounts for 640 rejected placements at (28,44), (36,49), (66,49), (36,53) and (66,53), each in 128 conditional variants. All are already attacked White-queen placements and none is an authored stop. For example, a White queen placed at (36,49) enables the original Black pawn (37,50) to cross from central Interior 5 into Interior 7. Such a rejected hypothetical setup is not a played failure of the programmed White strategy.

## Evidence, reproduction and validation

The full report is preserved locally at `audit-results/white-queen-release-audit-67b28f6d55c0aabcac2192448782f33206cac41be4542c2b8a7918fd290af468.json`, **130,276,256 bytes**, original-byte SHA-256 `67b28f6d55c0aabcac2192448782f33206cac41be4542c2b8a7918fd290af468`. Its canonical full-evidence digest is `67b28f6d55c0aabcac2192448782f33206cac41be4542c2b8a7918fd290af468`. The compact publication is **2,218,851 bytes**. Raw hashes describe the full archive, not the smaller publication.

The original 371 base phases were collected under runtime `53073f432a06313d28afb97a5eba97e5fb58ad9befff6d21fd1399748f349eff`. The latest 54 genuine projected searches record runtime `a28e020f66cf310cc862d506b734b0c90dc53c119fe76e0134da25e3d62dc617`; their exact inputs, limits, actual result hashes, replacement counts and retained-record verification are cataloged at `audit-results/release-nov11-deeper/composition-61383cde682241eb6324a4906e8b0b90af1e761aaac393f0c02f9259feb1baa0.json`, SHA-256 `61383cde682241eb6324a4906e8b0b90af1e761aaac393f0c02f9259feb1baa0`. Criteria 10 updates criteria metadata only. The White continuation policy, local move rules and confinement checks are unchanged. Global option maps are normalized to the final per-pocket budget configuration without claiming new searches for the retained projections.

Each replacement was combined with its seven unchanged sibling projections. This preserves the audit's independent-projection model; it does not assert joint-play independence. Every changed counter comes from a genuine completed bounded attempt. Earlier full reports and diagnostic logs remain in ignored local storage rather than served bulk data. See [audit storage](audit-storage.md).

```powershell
npm run audit:release
npm run audit:release:check
```

The publication also explicitly retains the newly closed intact and both-absent release-2 endpoint examples. Their exact IDs are stored in `publication.extraCaseIds`; the publication-only command below reproduces that selection from the full local report without running a search. It recreates the sampled report content; the historical collection catalog remains separate provenance.

```powershell
node tools/publish-audit-report.js --input "audit-results/white-queen-release-audit-67b28f6d55c0aabcac2192448782f33206cac41be4542c2b8a7918fd290af468.json" --output ".tmp/release-republished.json" --extra-case-id "42:release-2@state_blocks/jz.txt@0,0/interior-5:first-non-state-queen-move" --extra-case-id "42:release-2-critical-both-absent@state_blocks/jz.txt@0,0/interior-5:first-non-state-queen-move"
```

The two audit:release commands use the saved options and execute the corresponding searches; `:check` compares the regenerated canonical full-evidence digest. They are unnecessary for browsing or replaying saved examples. Reproduction requires matching templates, source revision and runtime dependencies. See [validation](validation.md) for implementation and retained-witness checks. Passing tests and finite release closures are not a complete proof for the infinite assembled game.
