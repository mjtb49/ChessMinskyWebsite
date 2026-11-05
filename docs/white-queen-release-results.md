# White queen release results

The **2026-11-05 White-policy-8 refresh** tests programmed White release
continuations against original local Black actors, with separate interior
projections and abstract Black passes. Register queens are absent from these
searches. Their separate entrance-defense obligation is reported in
[exposed-square results](exposed-squares.md). The
[current release report](../dist/data/white-queen-release-audit.json) supplies
the exact counts and representative replays; select **White queen release
continuations** in the [reviewer](../dist/black-deviation-review.html).

All 203 BLACK Input variants and all 14 `gate_bottom_to_top` variants were
rerun. The other 50 components retain their earlier local-only continuation
evidence: their searches were **not rerun** for this correction. Every retained
phase has the same original signed input request, and its source's continuation
counts, witnesses and unresolved inventory are unchanged. Exposed-square
metadata was recalculated for every component. The new unsafe-capture rule
concerns register queens, which these searches exclude; the additional pawn
capture on `(35,79)` concerns BLACK Input, which was fully refreshed.

The completed collection covers **52 components** and **1,661 projected variants**.
It records **0 local continuation failures**, **1,234 closed variants** and
**54 variants with inconclusive outcomes**. Other unresolved stops retain their
context, input-choice or unsupported-policy labels below.

| Recorded measure | Total |
| --- | ---: |
| Tested Black turns, including abstract passes | 2,357,968 |
| Abstract Black passes | 307,839 |
| White moves | 2,358,754 |
| First non-state-queen endpoints | 1,019,436 |
| Local continuation failures | 0 |
| Pending frontier positions | 10,220 |
| Other unresolved branch stops | 875 |
| Context-required outcomes | 863 |
| Input-choice-required outcomes | 12 |
| Unsupported-policy outcomes | 0 |

Component-level local statuses: **48 context-required**, **3 bounded-no-counterexample**, **1 inconclusive**.
The independent entrance obligation still has **631 structural failures**; these
are not included in the local continuation failure count.

All **54 remaining inconclusive variants belong to JZ's shared dual-gate
interior 5**. They are `release-0` through `release-15` and `release-17` through
`release-27`, both with the critical pawns present and with the
`-critical-both-absent` suffix. Each ID ends in
`@state_blocks/jz.txt@0,0/interior-5`. The excluded indices 16 and 28 stop for
adjoining context in this pocket; they are not closed release proofs. JZ has
262 closed variants, 54 budget-limited variants and 32 context variants overall.

BLACK Input has **194 closed variants out of 203**, nine context obligations
and **no pending frontier** across its seven pockets. No component retains a
planning-limit or unsupported-policy stop in this collection. The remaining
373 nonclosed, non-budget-limited variants across the full inventory require
context or an explicit input choice. All 13,329 immediate root replies were
tested.

The separate hypothetical White-queen placement inventory contains **257,569
setups**. All preserve original Black immobility at setup, but **209 violate
cross-interior confinement**; the other 257,360 pass that setup check. Those
invalid hypothetical placements are retained explicitly and are not silently
counted as successful release variants. Their continuation graphs were not
expanded by this setup inventory. Zero failures in the authored release graphs
does not mean every arbitrary interior placement is valid.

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
is next to move, including setup and after White replies. The checker examines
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

Ordinary variants use caps of **8,192 general positions, 8,192 Black replies and
128 plies**, with planning budget 64 and recorded retries at 256, 1,024 and
4,096. Exact finishing checks share the reply budget and have separate counters;
their completed checks are not extra completed phases. The saved effective
options and budget-extension records describe each individual variant.
This collection records **balanced** search order and edge stages of 512,
2,048 and 8,192; `stopAfterCounterexample` is enabled, but no counterexample
retirement occurred. Exactly 1,657 projected variants use the ordinary caps.

The migration deliberately omitted the old larger non-pipe phase overrides.
The existing ordinary Pipe-L/Pipe-R release limits of **64 positions, 512
replies and 48 plies** were preserved where those phases exist. No extended
pipe-crossing audit was rerun, resumed or deepened; its archived evidence and
bounded labels remain unchanged.
The four small-budget variants are the two authored phases of each leaky
Pipe-L/Pipe-R component; the no-leak components have no authored release phase
in this inventory.

The [historical investigation](white-queen-release-history.md) preserves the
earlier queen-inclusive results, larger-budget attempts, policy repairs and
unfinished work. Its 1,661 projected variants included 117 variants with pending
frontiers. The new collection changes both the attacker model and budget
normalization, so a difference in totals is **not a controlled comparison at
identical limits**. Only ten old base phases explicitly supplied register
queens, all in BLACK Input; removing them alone does not explain JZ outcomes.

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
| `state_blocks/jz.txt` | 348 | 262 | 812,456 | 504,628 | 10,220 | 32 | 0 |
| `state_blocks/gate_bottom_to_top.txt` | 16 | 12 | 27,460 | 8,672 | 0 | 4 | 0 |
| `misc/pipe_l_leak.txt` | 2 | 2 | 18 | 8 | 0 | 0 | 0 |
| `misc/pipe_l_no_leak.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/pipe_r_leak.txt` | 2 | 2 | 18 | 8 | 0 | 0 | 0 |
| `misc/pipe_r_no_leak.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/pipe_quantum.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `transitions/fifty_move_rule_gate.txt` | 33 | 28 | 44,403 | 13,839 | 0 | 5 | 0 |
| `transitions/bishop_lock.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `transitions/fifty_move_rule_gate_start.txt` | 27 | 22 | 34,941 | 10,870 | 0 | 5 | 0 |

The following pockets retain unresolved obligations. Pockets omitted from this
second table have no unresolved or failed variant in this collection; their
individual counts and identifiers remain in the report.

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
| `state_blocks/jz.txt` / `state_blocks/jz.txt@0,0/interior-5` | 58 | 0 | 54 | 10,220 | 4 |
| `state_blocks/jz.txt` / `state_blocks/jz.txt@0,0/interior-6` | 58 | 54 | 0 | 0 | 4 |
| `state_blocks/gate_bottom_to_top.txt` / `state_blocks/gate_bottom_to_top.txt@0,0/interior-1` | 8 | 7 | 0 | 0 | 1 |
| `state_blocks/gate_bottom_to_top.txt` / `state_blocks/gate_bottom_to_top.txt@0,0/interior-2` | 8 | 5 | 0 | 0 | 3 |
| `transitions/fifty_move_rule_gate.txt` / `transitions/fifty_move_rule_gate.txt@0,0/interior-1` | 11 | 8 | 0 | 0 | 3 |
| `transitions/fifty_move_rule_gate.txt` / `transitions/fifty_move_rule_gate.txt@0,0/interior-2` | 11 | 10 | 0 | 0 | 1 |
| `transitions/fifty_move_rule_gate.txt` / `transitions/fifty_move_rule_gate.txt@0,0/interior-3` | 11 | 10 | 0 | 0 | 1 |
| `transitions/fifty_move_rule_gate_start.txt` / `transitions/fifty_move_rule_gate_start.txt@0,0/interior-1` | 9 | 6 | 0 | 0 | 3 |
| `transitions/fifty_move_rule_gate_start.txt` / `transitions/fifty_move_rule_gate_start.txt@0,0/interior-2` | 9 | 8 | 0 | 0 | 1 |
| `transitions/fifty_move_rule_gate_start.txt` / `transitions/fifty_move_rule_gate_start.txt@0,0/interior-3` | 9 | 8 | 0 | 0 | 1 |


“Closed” means that a variant has neither a reported failure nor an unresolved
branch or pending position under its recorded local setup and endpoint rule.
Context and choice stops are not successful closures. Counts describe explored
branches and frontier positions; they are not numbers of distinct mathematical
obstructions.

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

The complete local report contains **124,235,922 bytes** and is archived as
`audit-results/white-queen-release-audit-eea3a168fb66abeca0079fd4c90771e57938cbde80c929d104e81567cff01c1e.json`.
Its original-byte SHA-256 is `eea3a168fb66abeca0079fd4c90771e57938cbde80c929d104e81567cff01c1e`.
The compact publication contains **2,359,198 bytes**, retaining **225 of
1,853 saved representative records** while preserving all phase/pocket
coverage totals and identifiers.

The source-selective refresh records runtime
`0201c1d9d125259c65b7ce6285d1c7bc976640f81b9b1126d2f5f80a6daa6eb4`.
The retained searches were collected under
`a1591f4d8a6b17cfcd69158b086614c2614759bac61b185b50c6671580778370`,
whose full report is archived under hash
`f33e66931e89f972767a7ffd54f70fcd72dc864ff7f587057a81f4017f5f7cac`.
The JSON's `evidenceRefresh` lists the two refreshed sources, 50 reused sources,
unchanged phase-request and continuation hashes, refreshed structural fields,
and reviewed source-specific behavior. An exact previous per-file runtime
snapshot was unavailable; the record states this explicitly. The fresh gate
pilot reproduces its earlier continuation evidence exactly. BLACK Input now
records 216,669 Black turns, 33,825 passes and 75,431 endpoints, with zero local
failures and the same nine context obligations.

The public compact report keeps every phase/pocket ID and exact totals, with
representative examples and every retained failure witness. The full report
is preserved locally in ignored `audit-results/`; raw archive hashes are not
presented as hashes of the smaller publication. See
[audit storage](audit-storage.md) for the format and provenance rules.

```powershell
npm run audit:release
npm run audit:release:check
npm run audit:exposed:check
```

The release commands execute the ordinary saved-option searches; `:check`
recomputes full evidence and compares its canonical digest. They are not
necessary to inspect or replay saved examples. Reproduction requires the
matching source revision, templates, options and runtime dependencies. None of
these results establishes a complete proof for the infinite assembled game.

The final published-data implementation suite passed **1,382 of 1,382 tests**. The exposed
entrance check reproduced its saved evidence exactly and returned a nonzero
exit because the 631 structural failures remain. See the
[validation record](exposed-audit-run.md) for commands, fingerprints and the
distinction between successful execution and unmet mathematical obligations.
