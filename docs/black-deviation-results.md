# Black deviation review results

Generated from the saved v2 audit reports. `npm run audit:black:report` renders these saved files without executing any probes.

**Author instruction, 2026-10-30: the extended L/R pipe-crossing investigation (with and without leaks) is an archived one-off. Do not rerun, resume, deepen, or reproduce it without an explicit user request for extended pipe-crossing testing.** This includes `--deep-pipes --check`, equivalent large-budget filtered searches and automated extended probe paging. General requests to run tests or refresh reports do not authorize those operations. The author has high confidence in these four crossings under the current White recapture policy. Preserve the bounded-search labels as historical evidence; pending frontiers are not a task backlog. See [the archive policy](black-deviations.md#extended-pipe-crossing-runs).

Inventory: **52 tested components** and **164 local arrangements**. Single Pieces are excluded. Components, including HALT before and after state-queen arrival, use at most three register queens total, including resident queens. Transition-area components use zero register queens.

The current report checks original Black immobility after every actual ply and forbids White captures of defended gate bishops. Even one newly available move is a failure; a later recapture cannot repair it. Original actor identities are preserved through captures and replacements. The geometric check also applies to terminal king-capture boards; such a failure does not assert that Black can move after the game ends.

There are **3 invalid initial arrangements**, counted separately from Black-move probes. Their setup records contain no played move. Total failure counts include these invalid arrangements as well as failed continuation probes.

| Invalid setup reason | Arrangements |
| --- | ---: |
| `initially-immobile-black-piece-mobile` | 3 |

The archived extended report uses an earlier White policy. It does not validate the new immobility and defended-gate rules. Its evidence remains unchanged and historical; new probe paging is disabled in the reviewer.

The audit evaluated **3,108,823 Black-move probes** and **527,527 White replies**, including **2,240 authored quiet HALT continuations**. Initial coverage comprises **524,060 queen-entry destinations** and **5,267 local Black moves**; the graph then evaluated **2,579,496 continuation probes**.

Pawn exploration includes **64,365 moves**, **4,824 captures**, **17,867 blocked outcomes**, and **0 surviving arrivals on the bottommost row**. An unrecaptured move or temporary blockage is not itself a pawn failure. Other attackers remain available to unlock a pawn.

The search expanded **76,888 states**, merged **938,297 repeated states**, and reached at most **128 Black turns**. There are **1,970,780 pending frontier states** and **104,131 states omitted at depth/frontier limits**. **40 tested components have an unfinished search**. These counts describe the bounded graph, not independent construction bugs.

Per-arrangement limits: 256 plies, 1,024 additional expanded states, 20,000 continuation probes, 25,000 pending states, and a work quantum of 16 moves. Finite exterior motion and uncertain region metadata can impose additional limitations. A failure is a counterexample to the selected local criterion and White replies, not proof that Black wins an assembled machine.

## Outcomes of every recorded probe

Each probe receives exactly one outcome label below. Each complete column sums to its saved Black-move count; the renderer checks that equality. The two searches overlap, and earlier budget passes and reproducibility checks revisit the same probes. Do not add these columns or earlier runs as independent scenarios. Pawn-move, capture and blockage counters elsewhere are overlapping measures, not additional outcomes.

| Outcome | Standard inventory | Extended crossings (archived) | Meaning |
| --- | ---: | ---: | --- |
| `existing-gate-guard-push` | 34,096 | 0 | An originally available guard push is deferred; the altered gate context remains unverified. |
| `gate-guard-pawn-push` | 520 | 0 | The designated guard push defers its obligation until the state queen arrives. |
| `halt-winning-continuation` | 2,240 | 0 | The HALT state queen makes its authored quiet threat. |
| `initially-immobile-black-piece-mobile` | 22,731 | 0 | An original immobile Black non-pawn has gained a legal move; immediate invariant failure. |
| `local-piece-boundary-continuation` | 30,488 | 0 | See the saved witness reason and failure criteria. |
| `local-piece-recaptured` | 170,471 | 162,929 | White captures the moved local Black piece. |
| `pawn-blocked` | 17,187 | 209,725 | The pawn is blocked for now; other attackers can still unlock it. |
| `pawn-continues` | 2,384 | 241,604 | The surviving pawn remains unresolved by this probe. |
| `permitted-crossing-entry` | 27 | 74,763 | A permitted internal crossing queen remains live for follow-up analysis. |
| `queen-entry-continues` | 1,745,774 | 2,935,695 | Queen survives on an allowed approach/transit square; follow-ups remain relevant. |
| `queen-recaptured` | 198,366 | 60,835 | White captures the moved register queen; fewer than three queens have been captured in this line. |
| `quiet-local-move` | 728,089 | 0 | Local Black motion continues without a supplied capture. |
| `third-queen-recaptured` | 156,450 | 1,096,085 | White captures the third register queen in this line; local Black pieces can remain active. |
| **Total** | **3,108,823** | **4,781,636** | Counts cover all saved probes, not just retained witnesses. |

## Standard probe coverage by component

| Component | Arrangements | Black probes | White replies | Pawn moves | Pawn captures | Maximum Black turns |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| state_caps/inc_state_top | 6 | 162,383 | 17,120 | 847 | 0 | 76 |
| state_caps/jzdec_state_top | 8 | 261,345 | 24,876 | 1,512 | 0 | 103 |
| state_caps/black_input_state_top | 5 | 126,738 | 16,844 | 1,204 | 0 | 35 |
| state_caps/halt_state_top | 6 | 46,724 | 4,471 | 22 | 2 | 18 |
| misc/inc_state_middle | 5 | 119,128 | 18,506 | 1,158 | 0 | 43 |
| misc/jzdec_state_middle | 7 | 183,830 | 27,468 | 1,826 | 0 | 58 |
| misc/black_input_state_middle | 3 | 70,506 | 9,033 | 437 | 0 | 28 |
| misc/halt_state_middle | 1 | 21,860 | 2,607 | 0 | 0 | 10 |
| state_caps/inc_state_bottom | 3 | 81,584 | 16,485 | 2,659 | 0 | 18 |
| state_caps/jzdec_state_bottom | 7 | 259,306 | 47,897 | 6,297 | 0 | 30 |
| state_caps/black_input_state_bottom | 4 | 107,217 | 21,270 | 3,802 | 0 | 21 |
| state_caps/halt_state_bottom | 1 | 20,364 | 7,236 | 1 | 0 | 12 |
| transitions/transition_entrance_r | 2 | 40,015 | 1,002 | 460 | 20 | 110 |
| transitions/transition_entrance_l | 2 | 40,015 | 1,154 | 280 | 5 | 62 |
| transitions/transition_entrance_r_with_white_input | 3 | 57,348 | 4,862 | 1,364 | 193 | 62 |
| transitions/transition_entrance_l_with_white_input | 3 | 57,348 | 3,986 | 1,378 | 194 | 73 |
| transitions/transition_exit | 3 | 19,160 | 6,017 | 3,226 | 0 | 14 |
| transitions/transition_exit_r | 2 | 222 | 70 | 44 | 0 | 5 |
| transitions/transition_exit_l | 2 | 222 | 70 | 44 | 0 | 5 |
| transitions/transition_exit_start | 1 | 0 | 0 | 0 | 0 | 0 |
| transitions/transition_exit_with_white_input | 3 | 19,160 | 6,017 | 3,226 | 0 | 14 |
| transitions/transition_exit_r_with_white_input | 3 | 19,160 | 6,017 | 3,226 | 0 | 14 |
| transitions/transition_exit_l_with_white_input | 2 | 222 | 70 | 44 | 0 | 5 |
| transitions/transition_exit_start_with_white_input | 2 | 222 | 70 | 44 | 0 | 5 |
| transitions/horizontal_white_input_connector | 2 | 40,062 | 3,736 | 420 | 4 | 62 |
| transitions/diagonal_turn_l | 2 | 669 | 211 | 243 | 0 | 10 |
| transitions/diagonal_turn_r | 2 | 687 | 211 | 261 | 0 | 10 |
| transitions/diagonal_merger_l | 2 | 669 | 211 | 243 | 0 | 10 |
| transitions/diagonal_merger_r | 2 | 687 | 211 | 261 | 0 | 10 |
| transitions/crossing | 1 | 46 | 22 | 12 | 0 | 6 |
| transitions/diagonal_pipe_quantum | 1 | 0 | 0 | 0 | 0 | 0 |
| misc/wall_bottom_right_corner | 1 | 20,133 | 8,547 | 11 | 1 | 9 |
| misc/wall_bottom_left_corner | 1 | 20,336 | 4,807 | 1 | 0 | 10 |
| misc/wall_hole_r | 1 | 20,087 | 9,395 | 223 | 34 | 23 |
| misc/wall_hole_l | 1 | 20,087 | 10,113 | 205 | 38 | 12 |
| misc/wall_right_t | 1 | 20,128 | 10,480 | 22 | 2 | 14 |
| misc/wall_left_t | 1 | 20,331 | 5,154 | 2 | 0 | 14 |
| misc/wall_top_right_corner | 1 | 20,111 | 9,927 | 41 | 12 | 13 |
| misc/wall_top_left_corner | 1 | 20,296 | 4,176 | 3 | 0 | 16 |
| misc/wall_horizontal | 1 | 20,188 | 6,604 | 1 | 0 | 12 |
| misc/wall_vertical | 1 | 11,645 | 6,689 | 0 | 0 | 9 |
| state_blocks/black_input_gate | 8 | 173,613 | 37,910 | 4,163 | 664 | 44 |
| state_blocks/jz | 32 | 729,528 | 108,620 | 15,996 | 2,788 | 50 |
| state_blocks/gate_bottom_to_top | 3 | 61,266 | 13,684 | 523 | 6 | 22 |
| misc/pipe_l_leak | 1 | 20,427 | 6,215 | 339 | 300 | 10 |
| misc/pipe_l_no_leak | 1 | 20,350 | 6,839 | 72 | 22 | 9 |
| misc/pipe_r_leak | 1 | 12,151 | 4,251 | 1,812 | 345 | 60 |
| misc/pipe_r_no_leak | 1 | 11,682 | 4,373 | 1,962 | 194 | 59 |
| misc/pipe_quantum | 1 | 20,003 | 8 | 0 | 0 | 128 |
| transitions/fifty_move_rule_gate | 5 | 59,938 | 12,191 | 2,374 | 0 | 26 |
| transitions/bishop_lock | 1 | 4 | 0 | 0 | 0 | 2 |
| transitions/fifty_move_rule_gate_start | 4 | 49,620 | 9,794 | 2,074 | 0 | 20 |

Zero probes can mean an invalid initial setup or a selected zero-queen fixture with no legal local Black move; it is not evidence about every assembled context. Maximum depth describes the deepest explored line, not all move orders at that depth. The component findings below retain pending and omitted counts.

## Saved evidence and inspection

| Saved artifact in `dist/data/` | Coverage | Retained records |
| --- | --- | ---: |
| [black-deviation-audit.json](../dist/data/black-deviation-audit.json) | 3,108,823 probes; 52 components; 164 arrangements | 282 representative histories |
| [black-deviation-deep-audit.json](../dist/data/black-deviation-deep-audit.json) | 4,781,636 probes; 4 crossings; 6 arrangements; archived one-off | 46 representative histories |
| [assembled-pawn-deviations.json](../dist/data/assembled-pawn-deviations.json) | 39 placements across 5 positions | 66 initial pawn cases |
| [assembled-boundary-verification.json](../dist/data/assembled-boundary-verification.json) | 3 component sources across 5 positions | 56 placement/witness combinations |

The JSON records `coverage.outcomesByKind` for every component, `byDepth` probe totals, `arrangementCoverage` counters/limits reached and frontier counts, plus representative `cases`. Search settings reside in `options` and each row's `effectiveOptions`. The summaries account for every probe; a separate history for every probe was deliberately not stored. Reading those counters or replaying a retained case needs no search. Browsing other individual probes reconstructs search prefixes and is not an archive-only inspection; automated extended paging requires the explicit request above. Local compressed checkpoints preserve unfinished search state, not a complete historical probe log, and stay outside the served website.

## Inspectable records

The artifact retains **282 representative witnesses**, with up to 8 case kinds per component. This is a storage limit, not the number of searched probes. In the [Black deviation review](../dist/black-deviation-review.html), **Browse tested scenarios** computes pages of 50 individual outcomes in a worker, including ordinary moves, captures and nonterminal continuations. The worker replays the bounded search to the requested page; the browser does not download every move history.

Use the [manual sandbox](../dist/black-deviation-sandbox.html) to continue an experiment with your own Black moves, and the [guardian inspector](../dist/white-guardian-review.html) to inspect the compact White response roles. Region overlays show authored geometric interior, finite entry rays through their first White cap, special entrance thresholds and allowed transit; uncertain regions remain explicit.

## Altered JZ phases and connected corridors

JZ is tested intact and with the critical pawn at `(26,51)`, `(76,51)`, or both absent, crossed with every authored local phase. The absence is an explicit initial condition, not an asserted earlier capture sequence. JZ and Black-input outward-facing pockets use their authored entrance/exterior thresholds.

The WHITE-input entrance and horizontal connector tests include a concrete entrance–connector–connector–exit chain. Each neighboring Black actor can move; White guardian exceptions retain their original component coordinates. Crossing a template seam is a continuation, not an automatic escape. Unresolved departures beyond the joined fixture remain explicit. Gate-guard deferral annotations currently identify the primary component's pawns; a neighboring guard push can be labelled continued instead of deferred, without changing its explored moves.

## Guardian identities and HALT

Surviving White guardians continue to capture after moving. Their original identity, role, stationary exceptions and priority remain attached to the piece; another piece arriving on a captured guardian's old square does not inherit its identity. The live strategy, sandbox and audit share these rules.

HALT includes both intact pre-arrival king phases and four phases with the actual state queen after capturing the entrance pawn. Its authored threat is `Q(24,16) → (25,15)`, the manuscript's Qn16 move, followed by a king capture under the viewer's ending convention. The removed-pawn fixtures retain this queen. Current invariant checks can reject a setup or stop a continuation before that ending; legal Black moves are never filtered to hide a failure.

HALT is subject to the same strict rule: `K(25,19) → (25,18)` makes `R(25,20) → (25,19)` available. This is a recorded construction failure, even if White could subsequently capture the king. No HALT exception is granted.

The WHITE-input entrance and connector share another retained failure. After the original gate bishop from `(22,15)` reaches `(35,44)`, the only legal White capture is `P(36,43)×B(35,44)`, and the bishop is undefended. Black then plays `P(36,44)–(36,43)`, giving the originally immobile bishop on `(37,45)` a move to `(36,44)`. The decisive squares lie inside the entrance, so a clipped boundary does not cause this failure. The earlier bishop journey uses abstract White waits: this is a failure of the partial capture-only policy, not a proof that every White strategy fails or that the assembled game reaches this position. The connector record is the same mechanism in translated joined geometry.

## Pawn movement and continued crossing entries

A pawn succeeds only after reaching its original component's actual bottommost row and surviving White's response. The semantic interior/exterior mask and a joined fixture's distant bottom do not replace that row. Register queens are permitted inside all four pipe crossings; those entries remain live and their subsequent moves, sacrifices and pawn continuations are explored.

Replacing every pawn run with one long move is not equivalent: an intermediate pawn position can unblock one queen route while the final pawn position blocks another. The implementation only combines scheduling for a unique quiet pawn push after all reserve queens are used. It still records and evaluates every intermediate Black move and White response, stopping compression when another move, a capture, a reply or a resource limit intervenes. Ordinary plies and every legal interleaving remain represented.

## Extended pipe-crossing follow-through

The separately loaded [extended report](../dist/data/black-deviation-deep-audit.json) covers **4 crossings** and **6 arrangements**, including the exact two previously retained Pipe-R entry witnesses. It evaluates **4,781,636 Black probes**, **614,258 pawn moves**, **44,046 pawn captures**, and **74,763 permitted interior queen entries**. It records **0 failures** and **0 surviving bottom-row arrivals**.

There are **9,479 closed states with all register resources used** and **794,996 pending states**, plus **0 states omitted at explicit limits**. A closed branch does not certify the other branches. The prefix arrangements are conditional continuations of exact earlier lines; their initial probes mean every next move from that supplied position, not exhaustive histories leading to it.

Extended per-arrangement limits: 1,024 plies, 50,000 additional expanded states, 800,000 continuation probes and 250,000 pending states. Select **Extended pipe crossings** in the reviewer to read its saved summaries and replay retained witnesses. Do not start automated probe paging without an explicit request.

| Component | Arrangements | Black probes | White replies | Pawn moves | Pawn captures | Maximum Black turns |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| misc/pipe_l_leak | 1 | 800,427 | 211,280 | 155,284 | 13,603 | 56 |
| misc/pipe_l_no_leak | 1 | 780,392 | 220,823 | 153,714 | 9,860 | 105 |
| misc/pipe_r_leak | 2 | 1,600,451 | 448,086 | 148,104 | 11,781 | 122 |
| misc/pipe_r_no_leak | 2 | 1,600,366 | 439,660 | 157,156 | 8,802 | 153 |

| Component / starting phase | Seed Black turns | Depth reached | Continuation probes | Closed with queens used | Pending | Omitted |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| misc/pipe_l_leak / arrangement-0 | 0 | 56 | 800,000 | 1,422 | 141,884 | 0 |
| misc/pipe_l_no_leak / arrangement-0 | 0 | 105 | 780,042 | 2,214 | 148,693 | 0 |
| misc/pipe_r_leak / arrangement-0 | 0 | 122 | 800,000 | 1,951 | 138,535 | 0 |
| misc/pipe_r_leak / prior-interior-entry | 17 | 119 | 800,000 | 805 | 126,879 | 0 |
| misc/pipe_r_no_leak / arrangement-0 | 0 | 123 | 800,000 | 2,211 | 132,393 | 0 |
| misc/pipe_r_no_leak / prior-interior-entry | 23 | 153 | 800,000 | 876 | 106,612 | 0 |

Compressed frontier checkpoints stay in ignored `.tmp/deviation-checkpoints/`; the website receives only this small report and its representative witnesses. The checkpoint preserves every pending actor state, original guardian identity and scheduler cursor. Increasing only the edge budget reproduces uninterrupted probe order; engine or other search-setting changes invalidate that checkpoint for a future explicitly requested run.

Historical continuation command, retained for provenance only; execute it only after an explicit request for another extended run:

```powershell
node tools/compile-black-deviation-audit.js --deep-pipes --resume-deep --max-edges 1600000
```

A node/frontier/depth bound cannot be repaired by increasing edges alone. A future explicitly requested investigation may need a fresh profile with larger `--max-nodes`, `--max-frontier` or `--max-plies`; states previously omitted remain explicitly unresolved. `--deep-pipes --check` performs the whole search again despite not writing checkpoints, so it requires the same explicit request. If later code or geometry changes make this archive stale, document that limitation instead of regenerating it automatically.

## Initial assembled pawn check

The separate assembled check inspected **39 representative template placements** across **5 small positions**. It recorded **66 deferred gate-guard pushes**, **0 moves recapturable in assembly**, and **0 moves needing further continuation analysis**.

This initial check does not follow pawn continuations to the bottom boundary. Designated guard pushes, including INC `(17,41) → (17,40)` and `(101,41) → (101,40)`, require no immediate White response; their state-queen obligation is deferred until arrival at the changed gate.

## Assembled boundary verification

The independent boundary replay checked **56 placement/witness combinations** across **3 template sources** and **5 bundled positions**. It found **56 moves or histories invalid in the actual neighboring geometry**, **0 immediate permitted recaptures**, and **0 confirmed departures beyond the assembled position bounds**.

Every initially legal isolated bishop/rook/king boundary move within the audit rim is included, together with all retained boundary continuations. The apparent horizontal-corridor bishop exits land on, or pass through, Black pawns belonging to the next connector or exit. LEFT-WHITE cases without a bundled occurrence use a concrete chain independently checked against the construction's path attachments.

A surviving actor is followed through actual neighboring geometry, with up to 64 expanded states, four further Black moves and 4,096 continuation probes. A limited search or containment of that actor alone does not rule out another Black piece unlocking it. Missing sources: none. The complete evidence is in [assembled-boundary-verification.json](../dist/data/assembled-boundary-verification.json).

## Component findings

Component statuses: **3 failure**, **24 inconclusive**, **13 context required**, and **12 bounded no counterexample**.

**3 components have recorded failures**. Counts include invalid setups and can repeat the same issue across arrangements. A defended probe does not close other branches, and a component with missing context or unfinished work is not certified. Pipe-crossing register-queen entries are permitted continuations. HALT records the actual state queen and its authored continuation; its before-arrival phases retain the entrance pawn.

| Component | Result | All probes | Failures including setups | Deferred probes | Pending states | Omitted states | Search complete |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| state_caps/inc_state_top | inconclusive | 162,383 | 0 | 613 | 150,000 | 2,166 | No |
| state_caps/jzdec_state_top | inconclusive | 261,345 | 0 | 1,168 | 200,000 | 58,320 | No |
| state_caps/black_input_state_top | inconclusive | 126,738 | 0 | 944 | 92,331 | 0 | No |
| state_caps/halt_state_top | failure | 46,724 | 22,602 | 0 | 11,105 | 0 | No |
| misc/inc_state_middle | inconclusive | 119,128 | 0 | 898 | 80,828 | 0 | No |
| misc/jzdec_state_middle | inconclusive | 183,830 | 0 | 1,386 | 158,192 | 0 | No |
| misc/black_input_state_middle | inconclusive | 70,506 | 0 | 328 | 41,984 | 0 | No |
| misc/halt_state_middle | context-required | 21,860 | 0 | 0 | 11,887 | 0 | No |
| state_caps/inc_state_bottom | inconclusive | 81,584 | 0 | 1,716 | 56,187 | 0 | No |
| state_caps/jzdec_state_bottom | inconclusive | 259,306 | 0 | 5,261 | 175,000 | 43,552 | No |
| state_caps/black_input_state_bottom | inconclusive | 107,217 | 0 | 2,521 | 66,947 | 0 | No |
| state_caps/halt_state_bottom | context-required | 20,364 | 0 | 0 | 10,360 | 0 | No |
| transitions/transition_entrance_r | inconclusive | 40,015 | 0 | 0 | 10,353 | 0 | No |
| transitions/transition_entrance_l | inconclusive | 40,015 | 0 | 0 | 5,946 | 0 | No |
| transitions/transition_entrance_r_with_white_input | failure | 57,348 | 44 | 0 | 13,096 | 0 | No |
| transitions/transition_entrance_l_with_white_input | inconclusive | 57,348 | 0 | 0 | 13,742 | 0 | No |
| transitions/transition_exit | inconclusive | 19,160 | 0 | 1,311 | 697 | 0 | No |
| transitions/transition_exit_r | bounded-no-counterexample | 222 | 0 | 20 | 0 | 0 | Yes |
| transitions/transition_exit_l | bounded-no-counterexample | 222 | 0 | 20 | 0 | 0 | Yes |
| transitions/transition_exit_start | bounded-no-counterexample | 0 | 0 | 0 | 0 | 0 | Yes |
| transitions/transition_exit_with_white_input | inconclusive | 19,160 | 0 | 1,311 | 697 | 0 | No |
| transitions/transition_exit_r_with_white_input | inconclusive | 19,160 | 0 | 1,311 | 697 | 0 | No |
| transitions/transition_exit_l_with_white_input | bounded-no-counterexample | 222 | 0 | 20 | 0 | 0 | Yes |
| transitions/transition_exit_start_with_white_input | bounded-no-counterexample | 222 | 0 | 20 | 0 | 0 | Yes |
| transitions/horizontal_white_input_connector | failure | 40,062 | 88 | 0 | 9,026 | 0 | No |
| transitions/diagonal_turn_l | bounded-no-counterexample | 669 | 0 | 48 | 0 | 0 | Yes |
| transitions/diagonal_turn_r | bounded-no-counterexample | 687 | 0 | 48 | 0 | 0 | Yes |
| transitions/diagonal_merger_l | bounded-no-counterexample | 669 | 0 | 48 | 0 | 0 | Yes |
| transitions/diagonal_merger_r | bounded-no-counterexample | 687 | 0 | 48 | 0 | 0 | Yes |
| transitions/crossing | bounded-no-counterexample | 46 | 0 | 0 | 0 | 0 | Yes |
| transitions/diagonal_pipe_quantum | bounded-no-counterexample | 0 | 0 | 0 | 0 | 0 | Yes |
| misc/wall_bottom_right_corner | context-required | 20,133 | 0 | 0 | 8,024 | 0 | No |
| misc/wall_bottom_left_corner | context-required | 20,336 | 0 | 0 | 7,816 | 0 | No |
| misc/wall_hole_r | context-required | 20,087 | 0 | 0 | 6,085 | 0 | No |
| misc/wall_hole_l | context-required | 20,087 | 0 | 0 | 7,390 | 0 | No |
| misc/wall_right_t | context-required | 20,128 | 0 | 0 | 8,077 | 0 | No |
| misc/wall_left_t | context-required | 20,331 | 0 | 0 | 7,759 | 0 | No |
| misc/wall_top_right_corner | context-required | 20,111 | 0 | 0 | 6,972 | 0 | No |
| misc/wall_top_left_corner | context-required | 20,296 | 0 | 0 | 7,055 | 0 | No |
| misc/wall_horizontal | context-required | 20,188 | 0 | 0 | 7,841 | 0 | No |
| misc/wall_vertical | context-required | 11,645 | 0 | 0 | 1,648 | 0 | No |
| state_blocks/black_input_gate | inconclusive | 173,613 | 0 | 2,548 | 130,388 | 0 | No |
| state_blocks/jz | inconclusive | 729,528 | 0 | 10,812 | 569,244 | 0 | No |
| state_blocks/gate_bottom_to_top | inconclusive | 61,266 | 0 | 386 | 28,625 | 0 | No |
| misc/pipe_l_leak | inconclusive | 20,427 | 0 | 0 | 9,095 | 0 | No |
| misc/pipe_l_no_leak | inconclusive | 20,350 | 0 | 0 | 8,563 | 0 | No |
| misc/pipe_r_leak | inconclusive | 12,151 | 0 | 0 | 6,666 | 0 | No |
| misc/pipe_r_no_leak | inconclusive | 11,682 | 0 | 0 | 6,192 | 0 | No |
| misc/pipe_quantum | context-required | 20,003 | 0 | 0 | 10,495 | 93 | No |
| transitions/fifty_move_rule_gate | inconclusive | 59,938 | 0 | 945 | 12,745 | 0 | No |
| transitions/bishop_lock | bounded-no-counterexample | 4 | 0 | 0 | 0 | 0 | Yes |
| transitions/fifty_move_rule_gate_start | inconclusive | 49,620 | 0 | 885 | 11,025 | 0 | No |

## Representative failure witnesses

Each row selects one saved witness for a component/finding pair. Its prefix preserves earlier captures, guardian displacements and queen resources. Use its witness ID to locate the exact sequence in the reviewer. Alternative earlier White replies or assembled geometry can change the outcome.

| Component | Finding | Final Black move | Witness | Qualification |
| --- | --- | --- | --- | --- |
| state_caps/halt_state_top | initially-immobile-black-piece-mobile | (25,19) → (25,18) | `3:initially-immobile-black-piece-mobile:2273` | Before state-queen arrival; entrance pawn intact |
| transitions/transition_entrance_r_with_white_input | initially-immobile-black-piece-mobile | (36,44) → (36,43) | `14:initially-immobile-black-piece-mobile:6669` | Concrete joined horizontal corridor; neighboring Black actors remain active |
| transitions/horizontal_white_input_connector | initially-immobile-black-piece-mobile | (-8,14) → (-8,13) | `24:initially-immobile-black-piece-mobile:6669` | Concrete joined horizontal corridor; neighboring Black actors remain active |

See [scope and failure criteria](black-deviations.md) and [White guardian roles](white-guardian-roles.md) for interpretation. Passing implementation tests verify legal replay and reproducible reports; they do not convert these findings into locality or winning-strategy proofs.
