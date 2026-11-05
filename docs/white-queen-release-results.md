# White queen release results

The fresh **White policy 9 / criteria 9 / interior partition 3** collection covers **52 components**, **371 base release phases** and **1,777 projected variants**. Every base phase was simulated under the recorded current runtime; no earlier-policy continuation row was reused. The [release report](../dist/data/white-queen-release-audit.json) supplies exact counts, per-variant limits and representative replays. Select **White queen release continuations** in the [reviewer](../dist/black-deviation-review.html).

These searches test programmed White release against original local Black actors. Register queens are absent; their attack combinations and the independent original-entrance obligation have [separate reports](register-queen-audit.md). Abstract Black passes represent moves elsewhere without changing local occupancy.

The collection records **0 local continuation failures**, **1,342 closed variants**, and **54 variants with inconclusive outcomes**. Context and input-choice stops remain separate obligations rather than successful closures.

| Recorded measure | Total |
| --- | ---: |
| Tested Black turns, including abstract passes | 3,785,372 |
| Abstract Black passes | 380,390 |
| White moves | 3,786,266 |
| First non-state-queen endpoints | 2,028,109 |
| Local continuation failures | 0 |
| Pending frontier positions | 43,294 |
| Other unresolved branch stops | 883 |
| Context-required outcomes | 871 |
| Input-choice-required outcomes | 12 |
| Unsupported-policy outcomes | 0 |

Component-level local statuses: **48 context-required**, **3 bounded-no-counterexample**, **1 inconclusive**. The independent entrance obligation has **631 original-geometry failures**; they are not local continuation failures and require no played witness.

JZ now has eight interiors. Its old Interior 5 is divided into **left Interior 7 (x<=36)**, **central Interior 5 (x=37..65)** and **right Interior 8 (x>=66)**. The central band retains both dual-gate bishops. JZ has **464 variants**: **370 closed**, **54 inconclusive**, and **40 with other unresolved obligations**. Every remaining inconclusive JZ variant belongs to central Interior 5.

The central inconclusive IDs are `release-0` through `release-15` and `release-17` through `release-27`, with the critical pawns present and with the `-critical-both-absent` suffix, followed by `@state_blocks/jz.txt@0,0/interior-5`. Indices 16 and 28 retain adjoining-context stops in this pocket. A supplied phase is a conditional starting position, not a proof that every assembled history reaches it.

BLACK Input has **194 closed variants out of 203**, **9 other obligations**, and **0 pending positions** across its seven pockets. 13,437 of 13,437 immediate root replies were tested. Exact unresolved kinds and counters remain in the JSON; none is replaced by the representative sample.

## Hypothetical placement inventory

A separate setup-only inventory places the White state queen on empty interior squares: **257,569 hypothetical setups**, of which **256,848 pass cross-interior confinement**, **721 violate it**, and **0 require missing confinement context**. The original Black immobility check passes 257,569 and fails 0. These are initial-position checks; their continuation graphs were not expanded by this inventory.

JZ accounts for **640 invalid hypothetical setups**, including **512 newly distinguished by the three-band cut** beyond the earlier 128. Every invalid JZ placement is already attacked by Black; none of its five coordinates is an authored state-queen stop. For example, placing White's queen at **(36,49)** lets the original Black pawn at **(37,50)** capture from central Interior 5 into left Interior 7. The newly placed capture target creates that available crossing; it is not an actual played crossing or a failed authored release line. The affected coordinates are (28,44), (36,49), (66,49), (36,53) and (66,53), with 128 conditional variants at each. These invalid candidates are recorded, not silently accepted.

## Scope and interpretation

A branch ends at the **first actual move by a White queen other than the state
queen**; a captured Black king is separately terminal. An endpoint is evidence
for this local release obligation, not a complete winning continuation for the
assembled machine. Candidate White-only sequences are previews, not substitutes
for the alternating-move search.

Each projected variant permits moves by the original actors assigned to its
interior and unassigned local actors. Other interiors' Black actors cannot
initiate moves in that projection; White still acts on the full board and may
capture or alter them. An abstract Black pass changes no local piece and
represents a move elsewhere. Original immobile construction queens remain
protected, but register queens are physically absent: they cannot move, attack,
block a ray, or be deployed.

Original identities, immobility, capture restrictions and confinement remain
checked throughout. Actual cross-interior travel and occupancy are checked
after every ply. Available cross-interior targets are forbidden whenever Black
is next to move, including Black-to-move setups and after White replies. The checker examines
all local actors, including those outside the active projection; filtering the
move list cannot hide a crossing. Off-turn threats may be removed by the
prescribed White response before Black could play them. The full rules and
authored exceptions are in [Black deviations](black-deviations.md).

Separate projections and successful spatial confinement do **not** certify
arbitrary joint interleavings of White wall changes. Supplied authored setups
are conditional starting positions, not reachability certificates for every
assembled-machine history. Missing adjoining geometry and explicit WHITE-input
choices remain distinct unresolved obligations.

## Budgets and historical comparison

The ordinary baseline uses 8,192 general positions and Black replies, 128 plies and planning budget 64, with recorded planning retries at 256, 1,024 and 4,096. Exact finishing checks share the Black-reply budget and have separate counters; they are not extra completed variants. The following grouping is calculated from every saved variant's effective options, including any published deeper replacements.

| Variants | General-position cap | Black-reply cap | Ply cap | Initial planning cap |
| ---: | ---: | ---: | ---: | ---: |
| 1,719 | 8,192 | 8,192 | 128 | 64 |
| 1 | 131,072 | 131,072 | 128 | 64 |
| 53 | 32,768 | 32,768 | 128 | 64 |
| 4 | 64 | 512 | 48 | 64 |

Larger attempts replace only the matching variant evidence; their counts are not added to an earlier prefix. The report retains each actual budget and replacement provenance. A larger pending frontier is still inconclusive, not a new counterexample.

The ordinary leaky Pipe-L/Pipe-R phases retain their small limits of 64 positions, 512 replies and 48 plies. The no-leak pipe components have no authored release phase in this inventory. **No extended pipe-crossing search was rerun, resumed or deepened**; its archive remains separate and unchanged.

The earlier policy-8 source-selective refresh reran BLACK Input and the bottom-to-top gate while reusing continuation evidence from 50 other sources. That is historical provenance, not the method used for this collection. Its full report has original-byte SHA-256 `eea3a168fb66abeca0079fd4c90771e57938cbde80c929d104e81567cff01c1e`; it recorded runtime `0201c1d9d125259c65b7ce6285d1c7bc976640f81b9b1126d2f5f80a6daa6eb4` and explicit earlier-source hashes. The current collection freshly covers all 371 base phases under policy 9 and partition 3.

The [historical investigation](white-queen-release-history.md) preserves earlier queen-inclusive results, larger attempts, policy repairs and unfinished work. Its attacker model and budgets differ. The earlier local-only partition also differed from the current JZ bands; changes in aggregate totals are not a controlled comparison at identical inputs.

## Exact component and pocket outcomes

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
| `state_blocks/jz.txt` | 464 | 370 | 2,239,860 | 1,513,301 | 43,294 | 40 | 0 |
| `state_blocks/gate_bottom_to_top.txt` | 16 | 12 | 27,460 | 8,672 | 0 | 4 | 0 |
| `misc/pipe_l_leak.txt` | 2 | 2 | 18 | 8 | 0 | 0 | 0 |
| `misc/pipe_l_no_leak.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/pipe_r_leak.txt` | 2 | 2 | 18 | 8 | 0 | 0 | 0 |
| `misc/pipe_r_no_leak.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/pipe_quantum.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `transitions/fifty_move_rule_gate.txt` | 33 | 28 | 44,403 | 13,839 | 0 | 5 | 0 |
| `transitions/bishop_lock.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `transitions/fifty_move_rule_gate_start.txt` | 27 | 22 | 34,941 | 10,870 | 0 | 5 | 0 |

The next table lists pockets with unresolved or failed variants, plus all eight JZ pockets so the new bands can be compared. Every omitted pocket has no unresolved or failed variant; its exact IDs and counts remain in the report.

| Component / pocket | Variants | Closed | Inconclusive variants | Pending positions | Other unresolved stops |
| --- | ---: | ---: | ---: | ---: | ---: |
| `state_caps/inc_state_top.txt` / `state_caps/inc_state_top.txt@0,0/interior-1` | 22 | 17 | 0 | 0 | 19 |
| `state_caps/inc_state_top.txt` / `state_caps/inc_state_top.txt@0,0/interior-2` | 22 | 15 | 0 | 0 | 35 |
| `state_caps/inc_state_top.txt` / `state_caps/inc_state_top.txt@0,0/interior-3` | 22 | 15 | 0 | 0 | 21 |
| `state_caps/inc_state_top.txt` / `state_caps/inc_state_top.txt@0,0/interior-4` | 22 | 16 | 0 | 0 | 33 |
| `state_caps/inc_state_top.txt` / `state_caps/inc_state_top.txt@0,0/interior-5` | 22 | 17 | 0 | 0 | 23 |
| `state_caps/jzdec_state_top.txt` / `state_caps/jzdec_state_top.txt@0,0/interior-1` | 29 | 24 | 0 | 0 | 12 |
| `state_caps/jzdec_state_top.txt` / `state_caps/jzdec_state_top.txt@0,0/interior-2` | 29 | 22 | 0 | 0 | 14 |
| `state_caps/jzdec_state_top.txt` / `state_caps/jzdec_state_top.txt@0,0/interior-3` | 29 | 24 | 0 | 0 | 12 |
| `state_caps/jzdec_state_top.txt` / `state_caps/jzdec_state_top.txt@0,0/interior-4` | 29 | 22 | 0 | 0 | 14 |
| `state_caps/jzdec_state_top.txt` / `state_caps/jzdec_state_top.txt@0,0/interior-5` | 29 | 23 | 0 | 0 | 24 |
| `state_caps/jzdec_state_top.txt` / `state_caps/jzdec_state_top.txt@0,0/interior-6` | 29 | 24 | 0 | 0 | 12 |
| `state_caps/jzdec_state_top.txt` / `state_caps/jzdec_state_top.txt@0,0/interior-7` | 29 | 22 | 0 | 0 | 14 |
| `state_caps/black_input_state_top.txt` / `state_caps/black_input_state_top.txt@0,0/interior-1` | 16 | 14 | 0 | 0 | 2 |
| `state_caps/black_input_state_top.txt` / `state_caps/black_input_state_top.txt@0,0/interior-2` | 16 | 12 | 0 | 0 | 4 |
| `state_caps/black_input_state_top.txt` / `state_caps/black_input_state_top.txt@0,0/interior-3` | 16 | 12 | 0 | 0 | 4 |
| `state_caps/black_input_state_top.txt` / `state_caps/black_input_state_top.txt@0,0/interior-4` | 16 | 14 | 0 | 0 | 2 |
| `misc/inc_state_middle.txt` / `misc/inc_state_middle.txt@0,0/interior-1` | 16 | 11 | 0 | 0 | 5 |
| `misc/inc_state_middle.txt` / `misc/inc_state_middle.txt@0,0/interior-2` | 16 | 11 | 0 | 0 | 5 |
| `misc/inc_state_middle.txt` / `misc/inc_state_middle.txt@0,0/interior-3` | 16 | 11 | 0 | 0 | 5 |
| `misc/inc_state_middle.txt` / `misc/inc_state_middle.txt@0,0/interior-4` | 16 | 11 | 0 | 0 | 5 |
| `misc/jzdec_state_middle.txt` / `misc/jzdec_state_middle.txt@0,0/interior-1` | 24 | 17 | 0 | 0 | 7 |
| `misc/jzdec_state_middle.txt` / `misc/jzdec_state_middle.txt@0,0/interior-2` | 24 | 17 | 0 | 0 | 7 |
| `misc/jzdec_state_middle.txt` / `misc/jzdec_state_middle.txt@0,0/interior-3` | 24 | 17 | 0 | 0 | 7 |
| `misc/jzdec_state_middle.txt` / `misc/jzdec_state_middle.txt@0,0/interior-4` | 24 | 17 | 0 | 0 | 7 |
| `misc/jzdec_state_middle.txt` / `misc/jzdec_state_middle.txt@0,0/interior-5` | 24 | 17 | 0 | 0 | 7 |
| `misc/jzdec_state_middle.txt` / `misc/jzdec_state_middle.txt@0,0/interior-6` | 24 | 17 | 0 | 0 | 7 |
| `misc/black_input_state_middle.txt` / `misc/black_input_state_middle.txt@0,0/interior-1` | 8 | 5 | 0 | 0 | 3 |
| `misc/black_input_state_middle.txt` / `misc/black_input_state_middle.txt@0,0/interior-2` | 8 | 5 | 0 | 0 | 3 |
| `state_caps/inc_state_bottom.txt` / `state_caps/inc_state_bottom.txt@0,0/interior-1` | 10 | 5 | 0 | 0 | 24 |
| `state_caps/inc_state_bottom.txt` / `state_caps/inc_state_bottom.txt@0,0/interior-2` | 10 | 5 | 0 | 0 | 24 |
| `state_caps/jzdec_state_bottom.txt` / `state_caps/jzdec_state_bottom.txt@0,0/interior-1` | 27 | 20 | 0 | 0 | 35 |
| `state_caps/jzdec_state_bottom.txt` / `state_caps/jzdec_state_bottom.txt@0,0/interior-2` | 27 | 20 | 0 | 0 | 35 |
| `state_caps/jzdec_state_bottom.txt` / `state_caps/jzdec_state_bottom.txt@0,0/interior-3` | 27 | 19 | 0 | 0 | 41 |
| `state_caps/jzdec_state_bottom.txt` / `state_caps/jzdec_state_bottom.txt@0,0/interior-4` | 27 | 21 | 0 | 0 | 33 |
| `state_caps/jzdec_state_bottom.txt` / `state_caps/jzdec_state_bottom.txt@0,0/interior-5` | 27 | 21 | 0 | 0 | 33 |
| `state_caps/jzdec_state_bottom.txt` / `state_caps/jzdec_state_bottom.txt@0,0/interior-6` | 27 | 21 | 0 | 0 | 33 |
| `state_caps/black_input_state_bottom.txt` / `state_caps/black_input_state_bottom.txt@0,0/interior-1` | 13 | 9 | 0 | 0 | 19 |
| `state_caps/black_input_state_bottom.txt` / `state_caps/black_input_state_bottom.txt@0,0/interior-2` | 13 | 11 | 0 | 0 | 11 |
| `state_caps/black_input_state_bottom.txt` / `state_caps/black_input_state_bottom.txt@0,0/interior-3` | 13 | 11 | 0 | 0 | 11 |
| `transitions/transition_entrance_r.txt` / `(no interior projection)` | 4 | 2 | 0 | 0 | 2 |
| `transitions/transition_entrance_l.txt` / `(no interior projection)` | 4 | 2 | 0 | 0 | 2 |
| `transitions/transition_entrance_r_with_white_input.txt` / `transitions/transition_entrance_r_with_white_input.txt@0,0/interior-1` | 10 | 4 | 0 | 0 | 16 |
| `transitions/transition_entrance_r_with_white_input.txt` / `transitions/transition_entrance_r_with_white_input.txt@0,0/interior-2` | 10 | 2 | 0 | 0 | 32 |
| `transitions/transition_entrance_r_with_white_input.txt` / `transitions/horizontal_white_input_connector.txt@44,30/interior-1` | 10 | 4 | 0 | 0 | 6 |
| `transitions/transition_entrance_r_with_white_input.txt` / `transitions/horizontal_white_input_connector.txt@88,30/interior-1` | 10 | 4 | 0 | 0 | 6 |
| `transitions/transition_entrance_r_with_white_input.txt` / `transitions/transition_exit_r_with_white_input.txt@132,28/interior-1` | 10 | 4 | 0 | 0 | 15 |
| `transitions/transition_entrance_r_with_white_input.txt` / `transitions/transition_exit_r_with_white_input.txt@132,28/interior-2` | 10 | 4 | 0 | 0 | 13 |
| `transitions/transition_entrance_l_with_white_input.txt` / `transitions/transition_entrance_l_with_white_input.txt@0,0/interior-1` | 10 | 4 | 0 | 0 | 16 |
| `transitions/transition_entrance_l_with_white_input.txt` / `transitions/transition_entrance_l_with_white_input.txt@0,0/interior-2` | 10 | 2 | 0 | 0 | 32 |
| `transitions/transition_entrance_l_with_white_input.txt` / `transitions/horizontal_white_input_connector.txt@44,30/interior-1` | 10 | 4 | 0 | 0 | 6 |
| `transitions/transition_entrance_l_with_white_input.txt` / `transitions/horizontal_white_input_connector.txt@88,30/interior-1` | 10 | 4 | 0 | 0 | 6 |
| `transitions/transition_entrance_l_with_white_input.txt` / `transitions/transition_exit_r_with_white_input.txt@132,28/interior-1` | 10 | 4 | 0 | 0 | 15 |
| `transitions/transition_entrance_l_with_white_input.txt` / `transitions/transition_exit_r_with_white_input.txt@132,28/interior-2` | 10 | 4 | 0 | 0 | 13 |
| `transitions/transition_exit.txt` / `transitions/transition_exit.txt@0,0/interior-1` | 7 | 5 | 0 | 0 | 2 |
| `transitions/transition_exit.txt` / `transitions/transition_exit.txt@0,0/interior-2` | 7 | 5 | 0 | 0 | 2 |
| `transitions/transition_exit_r.txt` / `(no interior projection)` | 4 | 2 | 0 | 0 | 2 |
| `transitions/transition_exit_l.txt` / `(no interior projection)` | 4 | 2 | 0 | 0 | 2 |
| `transitions/transition_exit_with_white_input.txt` / `transitions/transition_exit_with_white_input.txt@0,0/interior-1` | 7 | 5 | 0 | 0 | 2 |
| `transitions/transition_exit_with_white_input.txt` / `transitions/transition_exit_with_white_input.txt@0,0/interior-2` | 7 | 5 | 0 | 0 | 2 |
| `transitions/transition_exit_r_with_white_input.txt` / `transitions/transition_exit_r_with_white_input.txt@0,0/interior-1` | 7 | 5 | 0 | 0 | 2 |
| `transitions/transition_exit_r_with_white_input.txt` / `transitions/transition_exit_r_with_white_input.txt@0,0/interior-2` | 7 | 5 | 0 | 0 | 2 |
| `transitions/transition_exit_l_with_white_input.txt` / `(no interior projection)` | 4 | 2 | 0 | 0 | 2 |
| `transitions/transition_exit_start_with_white_input.txt` / `(no interior projection)` | 4 | 2 | 0 | 0 | 2 |
| `transitions/diagonal_turn_l.txt` / `(no interior projection)` | 4 | 2 | 0 | 0 | 2 |
| `transitions/diagonal_turn_r.txt` / `(no interior projection)` | 4 | 2 | 0 | 0 | 2 |
| `transitions/diagonal_merger_l.txt` / `(no interior projection)` | 4 | 2 | 0 | 0 | 2 |
| `transitions/diagonal_merger_r.txt` / `(no interior projection)` | 4 | 2 | 0 | 0 | 2 |
| `state_blocks/black_input_gate.txt` / `state_blocks/black_input_gate.txt@0,0/interior-1` | 29 | 26 | 0 | 0 | 3 |
| `state_blocks/black_input_gate.txt` / `state_blocks/black_input_gate.txt@0,0/interior-2` | 29 | 28 | 0 | 0 | 1 |
| `state_blocks/black_input_gate.txt` / `state_blocks/black_input_gate.txt@0,0/interior-3` | 29 | 28 | 0 | 0 | 1 |
| `state_blocks/black_input_gate.txt` / `state_blocks/black_input_gate.txt@0,0/interior-4` | 29 | 28 | 0 | 0 | 1 |
| `state_blocks/black_input_gate.txt` / `state_blocks/black_input_gate.txt@0,0/interior-7` | 29 | 28 | 0 | 0 | 1 |
| `state_blocks/black_input_gate.txt` / `state_blocks/black_input_gate.txt@0,0/interior-5` | 29 | 28 | 0 | 0 | 1 |
| `state_blocks/black_input_gate.txt` / `state_blocks/black_input_gate.txt@0,0/interior-6` | 29 | 28 | 0 | 0 | 1 |
| `state_blocks/jz.txt` / `state_blocks/jz.txt@0,0/interior-1` | 58 | 50 | 0 | 0 | 8 |
| `state_blocks/jz.txt` / `state_blocks/jz.txt@0,0/interior-2` | 58 | 50 | 0 | 0 | 8 |
| `state_blocks/jz.txt` / `state_blocks/jz.txt@0,0/interior-3` | 58 | 54 | 0 | 0 | 4 |
| `state_blocks/jz.txt` / `state_blocks/jz.txt@0,0/interior-4` | 58 | 54 | 0 | 0 | 4 |
| `state_blocks/jz.txt` / `state_blocks/jz.txt@0,0/interior-5` | 58 | 0 | 54 | 43,294 | 4 |
| `state_blocks/jz.txt` / `state_blocks/jz.txt@0,0/interior-6` | 58 | 54 | 0 | 0 | 4 |
| `state_blocks/jz.txt` / `state_blocks/jz.txt@0,0/interior-7` | 58 | 54 | 0 | 0 | 4 |
| `state_blocks/jz.txt` / `state_blocks/jz.txt@0,0/interior-8` | 58 | 54 | 0 | 0 | 4 |
| `state_blocks/gate_bottom_to_top.txt` / `state_blocks/gate_bottom_to_top.txt@0,0/interior-1` | 8 | 7 | 0 | 0 | 1 |
| `state_blocks/gate_bottom_to_top.txt` / `state_blocks/gate_bottom_to_top.txt@0,0/interior-2` | 8 | 5 | 0 | 0 | 3 |
| `transitions/fifty_move_rule_gate.txt` / `transitions/fifty_move_rule_gate.txt@0,0/interior-1` | 11 | 8 | 0 | 0 | 3 |
| `transitions/fifty_move_rule_gate.txt` / `transitions/fifty_move_rule_gate.txt@0,0/interior-2` | 11 | 10 | 0 | 0 | 1 |
| `transitions/fifty_move_rule_gate.txt` / `transitions/fifty_move_rule_gate.txt@0,0/interior-3` | 11 | 10 | 0 | 0 | 1 |
| `transitions/fifty_move_rule_gate_start.txt` / `transitions/fifty_move_rule_gate_start.txt@0,0/interior-1` | 9 | 6 | 0 | 0 | 3 |
| `transitions/fifty_move_rule_gate_start.txt` / `transitions/fifty_move_rule_gate_start.txt@0,0/interior-2` | 9 | 8 | 0 | 0 | 1 |
| `transitions/fifty_move_rule_gate_start.txt` / `transitions/fifty_move_rule_gate_start.txt@0,0/interior-3` | 9 | 8 | 0 | 0 | 1 |

"Closed" means that a variant has neither a reported failure nor an unresolved branch or pending position under its recorded setup and endpoint rule. Context and choice stops are not closures. These counts describe explored branches and frontier positions, not distinct mathematical obstructions.

Every original phase/pocket identifier remains in
`templates[].coverage.arrangementCoverage`, including variants without a
published replay example. The `inconclusive`, `pendingPositions`,
`outcomesByStatus`, `unresolvedByKind` and `effectiveOptions` fields preserve
the reason and tested limits. To list every currently inconclusive identifier
from the compact publication without running a search:

```powershell
node --input-type=module -e "import fs from 'node:fs'; import {decodeAuditReport} from './dist/audit-report-view.js'; const r=decodeAuditReport(JSON.parse(fs.readFileSync('dist/data/white-queen-release-audit.json','utf8'))); for(const t of r.templates) for(const p of t.coverage.arrangementCoverage) if(p.inconclusive||p.pendingPositions) console.log(JSON.stringify({source:t.source,id:p.id,pending:p.pendingPositions,reasons:p.unresolvedByKind,limits:p.effectiveOptions}));"
```

Use `p.unresolved` in the condition to include context, input-choice and
unsupported-policy obligations as well. Saved representative replays are a
sample; summing their occurrences is not a replacement for full coverage totals.

## Independent entrance obligation

The structural entrance audit is separate from local release closure. Of
**1,576 applicable entrance squares**, **945 have five safe successive
defenders and 631 fail** across **17 components**. Another 169 top-cap entrance
cells are inaccessible from the permitted south approach and explicitly
excluded. The 631 failures comprise 557 exposed targets with too few defenders
and 74 entrances that are not exposed. Every failing coordinate is retained in
the [entrance report](../dist/data/exposed-entrance-audit.json).

These structural failures neither count as tested Black moves nor suppress the
local release searches. `status` and `coverage` describe the local graph;
`entranceExposure` reports the independent obligation, and `overallStatus`
combines them. Thus zero local continuation failures would not mean that every
component meets the new entrance requirement.

## Evidence and reproduction

The complete report has **130,905,709 bytes**, archived locally as `audit-results/white-queen-release-audit-18b84512a6864952144f2a6fbbecbb2ce0d3134f35b538efd72fb21b910fd002.json`. Its original-byte SHA-256 is `18b84512a6864952144f2a6fbbecbb2ce0d3134f35b538efd72fb21b910fd002`; its canonical full-evidence digest is `18b84512a6864952144f2a6fbbecbb2ce0d3134f35b538efd72fb21b910fd002`. The compact publication has **2,315,519 bytes** and retains **233 of 1,969 representative records**, preserving every phase/pocket identifier and aggregate count.

The original fresh collection records runtime `53073f432a06313d28afb97a5eba97e5fb58ad9befff6d21fd1399748f349eff`. Its `publication.collectionEvidence` identifies a content-addressed local catalog of 371 signed base-phase request/evidence hash pairs and the templates digest. All those phases were freshly simulated under that exact runtime. Any later deeper replacement records its own exact inputs and replaces the corresponding variant counters rather than counting an earlier prefix again.

The final report includes **54 genuine larger JZ central-pocket replacements**. Each is combined with seven unchanged, freshly tested projections; this is not a whole-phase rerun at the larger budget. Four context-only JZ base phases retain identical requests. One genuine full eight-area run verified the composition byte-for-byte. The composition catalog is `audit-results/jz-bands-v3/release-composition-catalog.json`, SHA-256 `a2c13ae917f1d12cc7f702a9f2a06234e33767dbc2ed4ac79f78619b72a2522c`; the base-phase catalog SHA-256 is `0010882ffab56d0447480205426dd8a074d46547a161925f1689750ff77fa99d`.

Full evidence stays in ignored local `audit-results/`; hashes of that archive do not describe the smaller public file. See [audit storage](audit-storage.md) for publication and provenance rules.

```powershell
npm run audit:release
npm run audit:release:check
npm run audit:exposed:check
```

The release commands execute the ordinary saved-option searches; `:check` recomputes full evidence and compares its canonical digest. They are unnecessary for inspecting or replaying saved examples. Reproduction requires the matching source revision, templates, options and runtime dependencies. The exposed-entrance checker reports the original 631 structural shortfalls separately, even when it reproduces its saved evidence exactly.

See the [validation record](exposed-audit-run.md) for final implementation-test and retained-witness replay counts. Passing tests, local endpoints and finite closures do not establish a complete proof for the infinite assembled game.
