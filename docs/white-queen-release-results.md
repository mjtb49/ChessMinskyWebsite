# White queen release results

## Current targeted retest

The release retest covers both complete WHITE-input entrance inventories, all
54 previously planning- or budget-limited pocket projections and two JZ controls.
The full policy 13 inventory below
records the earlier strategy and entrance geometry. The Black deviation
reviewer offers these as separate reports.

Of the 158 retested projections, 82 closed, 28 exhausted their local search
and need adjoining geometry, 12 require an external WHITE input choice, and
36 reached their search budgets. The 602,174 tested Black replies produced
354,730 queen liberations and 31,964 first non-state queen moves, with zero
played failures or unsupported White replies. [Current compact evidence](../dist/data/white-queen-release-retest.json)

In both WHITE-input transition entrances, after Q×(38,41) White plays
Q(36,41), Q×(27,32), Q(36,41), P(27,32), R(27,31), Q(27,30).
The rook opens (27,30) for the original queen on (27,29), satisfying the
release test one White turn before her actual move. Allowed captures of
the local gate bishop take priority. A bishop reaching (39,42) stays in
Interior 2. The horizontal entrance ray runs from (40,42) to (43,42).
Both joined hands replay through the queen move after the bishop re-enters.

### Both WHITE-input transition entrances

All 60 original pocket projections in each hand were rerun from their authored setups.
The two hands returned identical counts. All 120 searches exhausted their Black
move frontiers. Eighty projections proved queen release for every branch in their
finite model. Each of the remaining 40 encountered either a required external
WHITE input choice or a move that needs further machine geometry.

| Disjoint pocket outcome | Previous 120 | Current 120 | Previously planning- or budget-limited 18, current |
|---|---:|---:|---:|
| Queen release on every branch | 66 | 80 | 14 |
| Further component context required | 24 | 28 | 4 |
| External WHITE input required | 12 | 12 | 0 |
| Search budget reached with queued positions | 16 | 0 | 0 |
| Planning limit with no queued position | 2 | 0 | 0 |
| Unsupported programmed reply or observed failure | 0 | 0 | 0 |

The earlier 120 searches tested 22,038 Black replies. The retest checked 46,804,
with 18,634 physical queen liberations and 1,210 actual non-state queen moves.
The 18 previously limited pockets accounted for 27,988 of those replies, 7,866
liberations and 778 queen moves. Their four remaining context stops each
occurred on a fully explored local graph. In each hand, release-5 Interior 2
exhausted 4,636 Black replies and release-7 Interior 2 exhausted 3,302.
Release-8 Interior 2, which contains the repeat-gate re-entry, closed after
2,552 replies in each hand.

Four separate joined-board replays follow the bishop onto ah43. In each hand,
a Black pass allows the state queen to take the bishop from the bridge, while
B`(38,41) → (39,42)` allows the pawn, rook and original wall queen to move.
Both continuations preserve confinement through the actual queen move.
[Full entrance records and commands](audit-storage.md#white-input-entrance-retest)

### JZ central dual gate

The original Black pawn on (55,43) and the file-55 wall remain White's
objective after the state queen takes (54,49). When a bishop draws her
back to a square she visited earlier, White resumes from the last waypoint
she reached on the prescribed route. A second pawn arriving on (55,43)
cannot inherit the original pawn's role.

In one tested line, the White pawn from (55,42) must take a gate bishop on
(56,43). The original Black target can now push from (55,43) to (55,42).
White plays R(55,41)×(55,42) immediately. That capture frees the original
queen on (54,40) to move to (55,41). [Physical regressions](../test/white-queen-release.js)

All 36 previously budget-limited JZ Interior 5 searches tested their 940
opening Black replies. At their matched budgets they checked 344,064 Black
replies, played 341,294 White moves and reached 233,492 queen-release endpoints.
They found zero failures and zero positions without a programmed White reply.
All 36 still had Black moves left to explore. Their pending positions totaled
27,866, compared with 27,848 under policy 13 at the same limits.

The two stronger `release-4` controls each exhausted their full local search
in 105,653 Black replies under the same 196,608-reply cap. Each played
103,140 White moves, reached 66,679 queen-release endpoints and checked
through ply 21. Neither left an unsupported reply, failure or pending position.
Policy 13 had closed each of these roots in 113,721 Black replies.

An independent observer checked the identity of the White mover on all
547,574 actual White plies across these 38 JZ searches. It observed 552
captures of the critical pawn on (54,49). Among 43,566 later state-queen
moves, all **10,856 pawn captures** landed on (55,43). These counts describe
visited search edges. [Full JZ records](audit-storage.md#jz-target-and-wall-retest)

## Full policy 13 inventory (historical)

The historical inventory covered **52 components, 371 authored base phases and 1,777 pocket projections**. It evaluated the actual White response to every local Black choice reached within the recorded limits, including abstract passes. It used White capture policy 13, release audit 9 and confinement criteria 10. The full counts and playable examples are available under **White queen release — full inventory** in the [reviewer](../dist/black-deviation-review.html).

Of the 46 JZ Interior 5 projections that were budget-inconclusive under the historical first-move-only criterion, **10 closed and 36 reached their budgets** under policy 13. Across the full corpus, 1,382 projections closed, 0 had a counterexample and 54 reached a planning or search limit. Other unresolved outcomes recorded missing component context or a required external input choice. [Compact release evidence](../dist/data/white-queen-release-audit.json)

| Outcome | Count |
| --- | ---: |
| Black replies tested, including passes | 2,779,087 |
| Abstract Black passes | 288,803 |
| Actual White moves | 2,671,624 |
| Originally blockaded non-state White queen acquired a physical move | 1,152,592 |
| First actual move of a non-state White queen | 268,187 |
| Terminal Black king captures | 31 |
| Local failures | 0 |
| Pending positions | 28,148 |
| Unresolved branch stops other than pending positions | 855 |
| Context-required stops | 732 |
| Explicit input-choice stops | 12 |
| Unsupported-policy stops | 0 |

Across the 1,777 projections, 330 encountered missing adjoining-board context, 12 required an external input choice and 0 encountered a White move the implemented local strategy could not supply. A projection can contain more than one kind of branch stop. Separate conditional replay findings are described below.

Each projection appears exactly once in the following table. A combined label means different reachable branches of that projection encountered those stopping conditions.

| Disjoint projection outcome | Projections |
| --- | ---: |
| Closed | 1,382 |
| adjoining context | 329 |
| pending search | 36 |
| pending search + White planning limit | 15 |
| external input choice | 12 |
| White planning limit | 2 |
| pending search + White planning limit + adjoining context | 1 |

## Release and safety

An original non-state White queen succeeds once an actual move or authored setup gives it a physical move after complete blockade. The audit records a legal destination and leaves that potential move unplayed. A first actual non-state queen move also qualifies. White’s physical capture of the Black king is separately terminal. After each actual ply, the audit checks the original Black confinement conditions and outstanding immediate obligations before crediting liberation.

Of the 52 component rows, 32 have authored release starts. The other 20 have no separate local state-queen phase; their reviewer entries explain the construction or adjoining context they require.

In JZ `release-0@state_blocks/jz.txt@0,0/interior-5`, the White move (64,63) to (65,64) opens (64,63) for the White queen on (65,62). This replay ends after 15 actual plies.

Black register queens are absent. Conditional placements and adjoining geometry limit what an isolated projection covers. White plays on the entire component, with other-pocket Black actors unable to initiate a move in this projection. Independently completed pockets do not prove every assembled interleaving. [Model and criteria](black-deviations.md)

A separate set of 169 recorded Black-bishop interventions covered several component families. All 169 runs ended in queen liberation. On 166 exactly matched physical prefixes, 67 reached the endpoint one White turn sooner and 99 took the same time, lowering the total from 1,625 to 1,558 White turns. The three other JZ starting lines diverged earlier and still liberated on the eleventh ply. The saved histories identify the position and each actual move in `audit-results/queen-clearance-interventions-2026-11-19/before-after-517820cd6d7f3f072f10f8be87f73df639c9f65f31b3b50b949d50418b1c1d86.json`.

In a separate interference check, Black made a verified bishop interruption before passing on later turns. All 125 of the selected histories reached the same physical prefix and liberated a queen under both strategies. On 50 of those lines White finished one turn sooner, 75 took the same number of turns, and 0 took longer. The total changed from 1,225 to 1,175 White turns. These histories ran on `5193f4426e2c6a47eef42bb431d1588af18f4ede71a7918b1b875c4ecf8fcca1` and cover no joined WHITE entrance. The selected histories, source digests and individual results are recorded in `audit-results/queen-clearance-interventions-2026-11-19/before-after-517820cd6d7f3f072f10f8be87f73df639c9f65f31b3b50b949d50418b1c1d86.json`.

## Historical Figure 14 whole-root searches under policy 13

Both authored release-4 positions were searched independently from their original roots with a limit of 196,608 Black replies, 128 actual plies and planning retries through 4,096 nodes. The preceding version 8 audit exhausted these same roots after 170,625 Black replies each and encountered 46 unsupported branch stops per setup. The rows below used release audit 9 and the one-partner capture rule.

| Critical pawns | Black replies tested | Newly mobile queens | First actual queen moves | Deepest ply | Pending | Context | External input | Unsupported | Failures |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Present | 113,721 | 61,624 | 7,181 | 25 | 0 | 0 | 0 | 0 | 0 |
| Both absent | 113,721 | 61,624 | 7,181 | 25 | 0 | 0 | 0 | 0 | 0 |

## Figure 14 after two obstructing bishop moves

The JZ Interior 5 scenario selects two physical Black bishop moves, (62,55) to (56,49) and (40,55) to (50,45), provided they remain legal after the programmed White responses. Once both moves have been played, the search explores every legal local Black reply from the reached position, including passes, independently in each critical-pawn setup.

| Critical pawns | Opening reached | Next programmed White move | Downstream Black turns | Liberations | Actual first queen moves | Unsupported White responses | Pending | Failures | Full evidence SHA-256 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Present | Yes | (56,49) to (55,49) | 3,832 | 2,371 | 166 | 0 | 0 | 0 | `194041c8101b4e35a08c86953583871f0a486121980385cc684031332059f2ce` |
| Both absent | Yes | (56,49) to (55,49) | 3,832 | 2,371 | 166 | 0 | 0 | 0 | `8b1bc0321702de9b860b933d85f2cf47f999140737a289c60d58f737d8d7f201` |

Each conditional search closed. On the November 18 strategy, the same forced opening with both pawns present produced 46 unsupported White responses over 25,330 subsequent Black turns. The whole-root table below also permits Black to play different opening moves. Conditional turns are excluded from its totals. Full histories and the runner are under `audit-results/queen-liberation-2026-11-18/5193f4426e2c6a47eef42bb431d1588af18f4ede71a7918b1b875c4ecf8fcca1/figure14-obstructed-opening`.

## Formerly inconclusive JZ starts

| Interior 5 base phase | Outcome | Black replies | Released queens | Pending | Deepest actual ply | Reply limit |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `release-0` | inconclusive | 8,192 | 5,299 | 660 | 17 | 8,192 |
| `release-1` | closed | 63,586 | 39,657 | 0 | 13 | 65,536 |
| `release-3` | inconclusive | 32,768 | 19,713 | 2,295 | 19 | 32,768 |
| `release-4` | closed | 113,721 | 61,624 | 0 | 25 | 196,608 |
| `release-5` | inconclusive | 8,192 | 5,457 | 816 | 19 | 8,192 |
| `release-6` | inconclusive | 8,192 | 5,456 | 756 | 17 | 8,192 |
| `release-7` | closed | 63,586 | 39,657 | 0 | 13 | 131,072 |
| `release-9` | inconclusive | 8,192 | 5,299 | 660 | 17 | 8,192 |
| `release-10` | closed | 63,586 | 39,657 | 0 | 13 | 131,072 |
| `release-12` | inconclusive | 8,192 | 5,114 | 661 | 19 | 8,192 |
| `release-13` | inconclusive | 8,192 | 5,299 | 660 | 17 | 8,192 |
| `release-14` | inconclusive | 8,192 | 5,114 | 661 | 19 | 8,192 |
| `release-15` | inconclusive | 8,192 | 5,299 | 660 | 17 | 8,192 |
| `release-17` | inconclusive | 8,192 | 5,378 | 765 | 19 | 8,192 |
| `release-18` | inconclusive | 8,192 | 5,093 | 707 | 17 | 8,192 |
| `release-19` | closed | 63,586 | 39,657 | 0 | 13 | 131,072 |
| `release-21` | inconclusive | 8,192 | 5,299 | 660 | 17 | 8,192 |
| `release-22` | inconclusive | 8,192 | 5,114 | 661 | 19 | 8,192 |
| `release-23` | inconclusive | 8,192 | 5,299 | 660 | 17 | 8,192 |
| `release-24` | inconclusive | 8,192 | 5,114 | 661 | 19 | 8,192 |
| `release-25` | inconclusive | 8,192 | 5,299 | 660 | 17 | 8,192 |
| `release-26` | inconclusive | 8,192 | 5,114 | 661 | 19 | 8,192 |
| `release-27` | inconclusive | 8,192 | 5,299 | 660 | 17 | 8,192 |
| `release-0-critical-both-absent` | inconclusive | 8,192 | 5,299 | 660 | 17 | 8,192 |
| `release-1-critical-both-absent` | closed | 63,586 | 39,657 | 0 | 13 | 131,072 |
| `release-3-critical-both-absent` | inconclusive | 32,768 | 19,713 | 2,295 | 19 | 32,768 |
| `release-4-critical-both-absent` | closed | 113,721 | 61,624 | 0 | 25 | 196,608 |
| `release-5-critical-both-absent` | inconclusive | 8,192 | 5,457 | 816 | 19 | 8,192 |
| `release-6-critical-both-absent` | inconclusive | 8,192 | 5,456 | 756 | 17 | 8,192 |
| `release-7-critical-both-absent` | closed | 63,586 | 39,657 | 0 | 13 | 131,072 |
| `release-9-critical-both-absent` | inconclusive | 8,192 | 5,299 | 660 | 17 | 8,192 |
| `release-10-critical-both-absent` | closed | 63,586 | 39,657 | 0 | 13 | 131,072 |
| `release-12-critical-both-absent` | inconclusive | 8,192 | 5,114 | 661 | 19 | 8,192 |
| `release-13-critical-both-absent` | inconclusive | 8,192 | 5,299 | 660 | 17 | 8,192 |
| `release-14-critical-both-absent` | inconclusive | 8,192 | 5,114 | 661 | 19 | 8,192 |
| `release-15-critical-both-absent` | inconclusive | 8,192 | 5,299 | 660 | 17 | 8,192 |
| `release-17-critical-both-absent` | inconclusive | 8,192 | 5,378 | 765 | 19 | 8,192 |
| `release-18-critical-both-absent` | inconclusive | 8,192 | 5,093 | 707 | 17 | 8,192 |
| `release-19-critical-both-absent` | closed | 63,586 | 39,657 | 0 | 13 | 131,072 |
| `release-21-critical-both-absent` | inconclusive | 8,192 | 5,299 | 660 | 17 | 8,192 |
| `release-22-critical-both-absent` | inconclusive | 8,192 | 5,114 | 661 | 19 | 8,192 |
| `release-23-critical-both-absent` | inconclusive | 8,192 | 5,299 | 660 | 17 | 8,192 |
| `release-24-critical-both-absent` | inconclusive | 8,192 | 5,114 | 661 | 19 | 8,192 |
| `release-25-critical-both-absent` | inconclusive | 8,192 | 5,299 | 660 | 17 | 8,192 |
| `release-26-critical-both-absent` | inconclusive | 8,192 | 5,114 | 661 | 19 | 8,192 |
| `release-27-critical-both-absent` | inconclusive | 8,192 | 5,299 | 660 | 17 | 8,192 |

## Remaining budget-inconclusive projections

Every listed base is still open in the indicated original pocket. The review data retains separate limits, reasons and counts for every projection.

| Source / original pocket | Open base phases | Pending positions | Deepest pending ply |
| --- | ---: | ---: | ---: |
| `transitions/transition_entrance_r_with_white_input.txt / transitions/transition_entrance_r_with_white_input.txt@0,0/interior-2` | `5`, `7`, `8` | 52 | 9 |
| `transitions/transition_entrance_r_with_white_input.txt / transitions/transition_entrance_r_with_white_input.txt@0,0/interior-1` | `7`, `8` | 41 | 11 |
| `transitions/transition_entrance_r_with_white_input.txt / transitions/transition_exit_r_with_white_input.txt@132,28/interior-1` | `7`, `8` | 18 | 11 |
| `transitions/transition_entrance_r_with_white_input.txt / transitions/transition_exit_r_with_white_input.txt@132,28/interior-2` | `7`, `8` | 31 | 9 |
| `transitions/transition_entrance_l_with_white_input.txt / transitions/transition_entrance_l_with_white_input.txt@0,0/interior-2` | `5`, `7`, `8` | 68 | 9 |
| `transitions/transition_entrance_l_with_white_input.txt / transitions/transition_entrance_l_with_white_input.txt@0,0/interior-1` | `7`, `8` | 41 | 11 |
| `transitions/transition_entrance_l_with_white_input.txt / transitions/transition_exit_r_with_white_input.txt@132,28/interior-1` | `7`, `8` | 18 | 11 |
| `transitions/transition_entrance_l_with_white_input.txt / transitions/transition_exit_r_with_white_input.txt@132,28/interior-2` | `7`, `8` | 31 | 9 |
| `state_blocks/jz.txt / state_blocks/jz.txt@0,0/interior-5` | `0`, `3`, `5`, `6`, `9`, `12`, `13`, `14`, `15`, `17`, `18`, `21`, `22`, `23`, `24`, `25`, `26`, `27`, `0-critical-both-absent`, `3-critical-both-absent`, `5-critical-both-absent`, `6-critical-both-absent`, `9-critical-both-absent`, `12-critical-both-absent`, `13-critical-both-absent`, `14-critical-both-absent`, `15-critical-both-absent`, `17-critical-both-absent`, `18-critical-both-absent`, `21-critical-both-absent`, `22-critical-both-absent`, `23-critical-both-absent`, `24-critical-both-absent`, `25-critical-both-absent`, `26-critical-both-absent`, `27-critical-both-absent` | 27,848 | 17 |

## Exact component outcomes

| Component | Projections | Closed | Black turns | Liberations | Actual first queen moves | Pending | Other unresolved | Failures |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `state_caps/inc_state_top.txt` | 110 | 80 | 115,582 | 26,873 | 15,281 | 0 | 131 | 0 |
| `state_caps/jzdec_state_top.txt` | 203 | 161 | 236,463 | 50,537 | 32,372 | 0 | 102 | 0 |
| `state_caps/black_input_state_top.txt` | 64 | 52 | 84,244 | 17,414 | 11,538 | 0 | 12 | 0 |
| `state_caps/halt_state_top.txt` | 6 | 6 | 34 | 0 | 0 | 0 | 0 | 0 |
| `misc/inc_state_middle.txt` | 64 | 44 | 65,552 | 13,824 | 8,996 | 0 | 20 | 0 |
| `misc/jzdec_state_middle.txt` | 144 | 102 | 146,856 | 31,044 | 20,334 | 0 | 42 | 0 |
| `misc/black_input_state_middle.txt` | 16 | 10 | 16,600 | 3,476 | 2,218 | 0 | 6 | 0 |
| `misc/halt_state_middle.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `state_caps/inc_state_bottom.txt` | 20 | 10 | 14,780 | 4,692 | 1,780 | 0 | 48 | 0 |
| `state_caps/jzdec_state_bottom.txt` | 162 | 122 | 157,382 | 42,415 | 19,903 | 0 | 210 | 0 |
| `state_caps/black_input_state_bottom.txt` | 39 | 31 | 47,274 | 12,467 | 5,901 | 0 | 41 | 0 |
| `state_caps/halt_state_bottom.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `transitions/transition_entrance_r.txt` | 4 | 2 | 3,925 | 2,035 | 88 | 0 | 2 | 0 |
| `transitions/transition_entrance_l.txt` | 4 | 2 | 3,925 | 2,035 | 88 | 0 | 2 | 0 |
| `transitions/transition_entrance_r_with_white_input.txt` | 60 | 33 | 10,963 | 6,009 | 248 | 142 | 65 | 0 |
| `transitions/transition_entrance_l_with_white_input.txt` | 60 | 33 | 11,075 | 6,061 | 252 | 158 | 83 | 0 |
| `transitions/transition_exit.txt` | 14 | 10 | 9,850 | 2,145 | 298 | 0 | 4 | 0 |
| `transitions/transition_exit_r.txt` | 4 | 2 | 2,340 | 506 | 65 | 0 | 2 | 0 |
| `transitions/transition_exit_l.txt` | 4 | 2 | 2,340 | 506 | 65 | 0 | 2 | 0 |
| `transitions/transition_exit_start.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `transitions/transition_exit_with_white_input.txt` | 14 | 10 | 9,850 | 2,145 | 298 | 0 | 4 | 0 |
| `transitions/transition_exit_r_with_white_input.txt` | 14 | 10 | 10,123 | 2,167 | 308 | 0 | 4 | 0 |
| `transitions/transition_exit_l_with_white_input.txt` | 4 | 2 | 2,340 | 506 | 65 | 0 | 2 | 0 |
| `transitions/transition_exit_start_with_white_input.txt` | 4 | 2 | 2,340 | 506 | 65 | 0 | 2 | 0 |
| `transitions/horizontal_white_input_connector.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `transitions/diagonal_turn_l.txt` | 4 | 2 | 3,475 | 929 | 144 | 0 | 2 | 0 |
| `transitions/diagonal_turn_r.txt` | 4 | 2 | 4,113 | 1,294 | 180 | 0 | 2 | 0 |
| `transitions/diagonal_merger_l.txt` | 4 | 2 | 3,475 | 929 | 144 | 0 | 2 | 0 |
| `transitions/diagonal_merger_r.txt` | 4 | 2 | 4,113 | 1,294 | 180 | 0 | 2 | 0 |
| `transitions/crossing.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `transitions/diagonal_pipe_quantum.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_bottom_right_corner.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_bottom_left_corner.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_hole_r.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_hole_l.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_right_t.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_left_t.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_top_right_corner.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_top_left_corner.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_horizontal.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/wall_vertical.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `state_blocks/black_input_gate.txt` | 203 | 194 | 175,382 | 40,785 | 24,144 | 0 | 9 | 0 |
| `state_blocks/jz.txt` | 464 | 388 | 1,553,426 | 859,120 | 114,388 | 27,848 | 40 | 0 |
| `state_blocks/gate_bottom_to_top.txt` | 16 | 12 | 22,898 | 4,677 | 3,057 | 0 | 4 | 0 |
| `misc/pipe_l_leak.txt` | 2 | 2 | 16 | 8 | 0 | 0 | 0 | 0 |
| `misc/pipe_l_no_leak.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/pipe_r_leak.txt` | 2 | 2 | 16 | 8 | 0 | 0 | 0 | 0 |
| `misc/pipe_r_no_leak.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `misc/pipe_quantum.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `transitions/fifty_move_rule_gate.txt` | 33 | 28 | 32,187 | 8,983 | 3,203 | 0 | 5 | 0 |
| `transitions/bishop_lock.txt` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `transitions/fifty_move_rule_gate_start.txt` | 27 | 22 | 26,148 | 7,202 | 2,584 | 0 | 5 | 0 |

The publication retains exact counts under every stable pocket ID. JZ has eight pockets.

| JZ pocket | Projections | Closed | Inconclusive | Failures | Tested Black turns | Liberations | Pending |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 58 | 50 | 0 | 0 | 80,186 | 19,342 | 0 |
| 2 | 58 | 50 | 0 | 0 | 31,652 | 7,854 | 0 |
| 3 | 58 | 54 | 0 | 0 | 75,450 | 17,596 | 0 |
| 4 | 58 | 54 | 0 | 0 | 31,476 | 7,836 | 0 |
| 5 | 58 | 18 | 36 | 0 | 1,257,810 | 787,190 | 27,848 |
| 6 | 58 | 54 | 0 | 0 | 75,138 | 18,172 | 0 |
| 7 | 58 | 54 | 0 | 0 | 1,030 | 738 | 0 |
| 8 | 58 | 54 | 0 | 0 | 684 | 392 | 0 |

## Changes in coverage from the previous full collection

The previous full collection used release audit 8 and White policy 12. It left 36 projections budget-inconclusive. The first systematic version 9 sweep left 1,153 budget-inconclusive; the strongest completed version 9 searches leave 54. Between the two published editions 18 previously budget-clear projections became budget-inconclusive and 0 stopped being budget-inconclusive. Of the newly budget-inconclusive projections, 18 have a lower configured reply limit than the prior edition and 4 a reply limit below the number of turns actually searched previously. Changing White’s replies can also change the underlying game tree.

The first version 9 attempt found a budget frontier in 1,045 projections that had fully closed previously. Increasing the limits under the same version 9 strategy independently re-closed 1,045 of these. 0 prior closures still have a budget frontier, including 0 whose published reply cap remains below the earlier actual closure size. 0 other prior closures now stop on a non-budget outcome.

| Source | Prior closed | Current closed | Prior budget-open | Current budget-open | Re-closed by increased current limits | Prior closed, now budget-open |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `state_caps/inc_state_top.txt` | 80 | 80 | 0 | 0 | 75 | 0 |
| `state_caps/jzdec_state_top.txt` | 161 | 161 | 0 | 0 | 161 | 0 |
| `state_caps/black_input_state_top.txt` | 52 | 52 | 0 | 0 | 52 | 0 |
| `state_caps/halt_state_top.txt` | 6 | 6 | 0 | 0 | 0 | 0 |
| `misc/inc_state_middle.txt` | 44 | 44 | 0 | 0 | 44 | 0 |
| `misc/jzdec_state_middle.txt` | 102 | 102 | 0 | 0 | 102 | 0 |
| `misc/black_input_state_middle.txt` | 10 | 10 | 0 | 0 | 10 | 0 |
| `state_caps/inc_state_bottom.txt` | 10 | 10 | 0 | 0 | 4 | 0 |
| `state_caps/jzdec_state_bottom.txt` | 122 | 122 | 0 | 0 | 122 | 0 |
| `state_caps/black_input_state_bottom.txt` | 31 | 31 | 0 | 0 | 25 | 0 |
| `transitions/transition_entrance_r.txt` | 1 | 2 | 0 | 0 | 1 | 0 |
| `transitions/transition_entrance_l.txt` | 1 | 2 | 0 | 0 | 1 | 0 |
| `transitions/transition_entrance_r_with_white_input.txt` | 27 | 33 | 0 | 9 | 7 | 0 |
| `transitions/transition_entrance_l_with_white_input.txt` | 27 | 33 | 0 | 9 | 8 | 0 |
| `transitions/transition_exit.txt` | 10 | 10 | 0 | 0 | 1 | 0 |
| `transitions/transition_exit_r.txt` | 2 | 2 | 0 | 0 | 0 | 0 |
| `transitions/transition_exit_l.txt` | 2 | 2 | 0 | 0 | 0 | 0 |
| `transitions/transition_exit_with_white_input.txt` | 10 | 10 | 0 | 0 | 1 | 0 |
| `transitions/transition_exit_r_with_white_input.txt` | 10 | 10 | 0 | 0 | 1 | 0 |
| `transitions/transition_exit_l_with_white_input.txt` | 2 | 2 | 0 | 0 | 0 | 0 |
| `transitions/transition_exit_start_with_white_input.txt` | 2 | 2 | 0 | 0 | 0 | 0 |
| `transitions/diagonal_turn_l.txt` | 2 | 2 | 0 | 0 | 1 | 0 |
| `transitions/diagonal_turn_r.txt` | 2 | 2 | 0 | 0 | 1 | 0 |
| `transitions/diagonal_merger_l.txt` | 2 | 2 | 0 | 0 | 1 | 0 |
| `transitions/diagonal_merger_r.txt` | 2 | 2 | 0 | 0 | 1 | 0 |
| `state_blocks/black_input_gate.txt` | 194 | 194 | 0 | 0 | 130 | 0 |
| `state_blocks/jz.txt` | 386 | 388 | 36 | 36 | 262 | 0 |
| `state_blocks/gate_bottom_to_top.txt` | 12 | 12 | 0 | 0 | 6 | 0 |
| `misc/pipe_l_leak.txt` | 2 | 2 | 0 | 0 | 0 | 0 |
| `misc/pipe_r_leak.txt` | 2 | 2 | 0 | 0 | 0 | 0 |
| `transitions/fifty_move_rule_gate.txt` | 28 | 28 | 0 | 0 | 15 | 0 |
| `transitions/fifty_move_rule_gate_start.txt` | 22 | 22 | 0 | 0 | 13 | 0 |

The full per-projection comparison, including every initial and final current limit and the earlier actual Black-turn count, is `audit-results/queen-liberation-2026-11-18/5193f4426e2c6a47eef42bb431d1588af18f4ede71a7918b1b875c4ecf8fcca1/coverage-comparison-64131a1a2f8a48f1986102f3a8ca29888fa3851d0c917df6a645da9605ae5467.json` (SHA-256 `64131a1a2f8a48f1986102f3a8ca29888fa3851d0c917df6a645da9605ae5467`).

1 earlier version 9 projected searches tested more Black replies than the matching published current searches. Their actual earlier moves and outcomes remain historical. The exact identifiers, limits, counters and individual evidence hashes are in `audit-results/queen-liberation-2026-11-18/5193f4426e2c6a47eef42bb431d1588af18f4ede71a7918b1b875c4ecf8fcca1/stronger-earlier-v9-7f40072f25b808033ac6fdd710ae64a1db794d141b59c48356a165f097834e4c.json`.

## Bounds and reproduction

| Projections | Position limit | Black reply limit | Ply limit | Initial planning limit |
| --- | ---: | ---: | ---: | ---: |
| 1,325 | 2,048 | 2,048 | 128 | 64 |
| 104 | 1,024 | 1,024 | 128 | 64 |
| 46 | 8,192 | 8,192 | 128 | 64 |
| 56 | 4,096 | 4,096 | 128 | 64 |
| 4 | 64 | 64 | 128 | 64 |
| 15 | 128 | 128 | 128 | 64 |
| 13 | 16 | 16 | 128 | 64 |
| 20 | 512 | 512 | 128 | 64 |
| 170 | 256 | 256 | 128 | 64 |
| 1 | 65,536 | 65,536 | 128 | 64 |
| 10 | 32,768 | 32,768 | 128 | 64 |
| 2 | 196,608 | 196,608 | 128 | 64 |
| 7 | 131,072 | 131,072 | 128 | 64 |
| 4 | 64 | 512 | 48 | 64 |

Planning may retry with 256, 1,024 or 4,096 nodes. Each finishing check consumes the same reply budget. Pipe-L/Pipe-R use their ordinary limits. The separate extended pipe archive remains historical. The setup inventory checked 257,569 hypothetical placements. 256,848 passed cross-interior confinement, 721 violated it, and 0 require adjoining geometry. 0 violated original immobility. These counts describe setup geometry.

In both joined WHITE transition entrances, the policy 13 Figure 22 plan supplied a checked White move after Q(39,42) takes the pawn on (38,41) and Black plays B(31,32) to (38,39). No White piece can physically take the bishop on (38,39). On the preceding version even a 4,096-node planning retry found no continuation there. That plan let White move the state queen to the bridge (36,41). The two independent root-prefix reports for this historical strategy are in `joined-white-release-8/` under the policy 13 joined-source runtime. [Audit storage](audit-storage.md)

Supplementary root searches covered the two previously closed release-0 Interior 1 roots with a 64-node initial planning search and no deeper planner retries. 6 attempts finished and 0 reached their declared wall limits. The catalog selects the strongest completed row for each pocket. The exact per-attempt bounds and outcomes are in `audit-results/queen-liberation-2026-11-18/5aaaf744b6e3ce162a82f7dfa3ae0938f78fd358e7af6fcbde1a433eefe34c15/previously-closed-release-0/attempts.jsonl`.

Supplementary root searches covered the additional joined WHITE frontiers with a 64-node initial planning search and no deeper planner retries. 15 attempts finished and 1 reached their declared wall limits. The catalog selects the strongest completed row for each pocket. The exact per-attempt bounds and outcomes are in `audit-results/queen-liberation-2026-11-18/5aaaf744b6e3ce162a82f7dfa3ae0938f78fd358e7af6fcbde1a433eefe34c15/joined-budget-boundaries/attempts.jsonl`.

The joined release-8 projection of the adjoining exit?s Interior 1 initially exhausted all 546 Black replies in each hand with two unresolved White planning choices and no pending board positions. Rechecking these same roots with the normal 256-, 1,024- and 4,096-node planner retries produced 2 completed attempts and 0 wall-time limits. The per-hand counts and limits are in `audit-results/queen-liberation-2026-11-18/5aaaf744b6e3ce162a82f7dfa3ae0938f78fd358e7af6fcbde1a433eefe34c15/adjacent-two-planning-leaves/attempts.jsonl`.

Both release-8 Interior 2 whole-pocket attempts at 128 Black replies and the normal three planning retries reached their separate 24-minute wall limits. Neither produced a complete row under those normal retry limits. Each published row records the reply and planning budgets that actually finished. Their timing journal is `audit-results/queen-liberation-2026-11-18/5aaaf744b6e3ce162a82f7dfa3ae0938f78fd358e7af6fcbde1a433eefe34c15/release-8-normal-retries/attempts.jsonl`.

In the historical policy 13 run, both hands stopped after Black returned its bishop to (39,40), White took the pawn on (27,32), and Black moved to (38,41). The current White response is Q(27,32) to (36,41). The corrected entrance geometry permits the subsequent B(38,41) to (39,42), and White continues the wall release. The actual moves up to that point pass the safety and confinement checks. The conditional trace is stored separately from the whole-pocket totals in `audit-results/queen-liberation-2026-11-18/5aaaf744b6e3ce162a82f7dfa3ae0938f78fd358e7af6fcbde1a433eefe34c15/moved-repeat-gate-bishop/certificate-3f28d4bcc64bb5e64b7481bc09472c3dbb4b35e31c539d685d66d4ccb0de5c87.json`.

Release audit 9 plays a due eligible guardian recapture after a Black bishop takes a White pawn, even when that Black capture itself opens a queen move. A wall queen making that recapture counts as an actual first queen move. Other qualifying queens must still have a physical move after White has met the obligation. In the release-4 witness with the two mutually guarding bishops, the White wall bishop recaptures on (59,48) at ply 9. The independent check includes all 55 physical next Black moves and an outside pass in each setup. Its full signed record is `audit-results/queen-liberation-2026-11-18/5193f4426e2c6a47eef42bb431d1588af18f4ede71a7918b1b875c4ecf8fcca1/conditional-mutual-bishop/report-971ca05ce11f1305c04ce4c0a097a23726ee82562d52738817445f73d1a8f518.json` under the recorded runtime directory.

All 371 bases were searched from their own authored setups under policy 13. The six joined WHITE transition-entrance bases numbered 5, 7 and 8 used 16 Black replies per pocket and the normal first planning attempt of 64 nodes, without the longer planning retries. Remaining frontiers and unanswered choices are retained explicitly. The previous full-corpus run and the deeper historical JZ runs use different policies and resource limits.

The fixed White capture restrictions, independent defenses, original gate-bishop identities and tracked state queen all apply. In the catalog of 56 isolated and joined boards, 19 of the 52 sources have same-color original mobile gate bishops, only JZ has such a pair in one original pocket, and none were already mutually guarding in an authored setup. The survey included pairs across component placements. These original-position facts do not assert that every potential pair can meet after play. [Local geometry inventory](audit-storage.md)

Under the previous policy, both JZ Interior 5 release-4 roots produced the same 12-ply failure after 23,922 Black replies. Black could push from (59,49) to (59,48) and release the originally immobile bishop on (60,50). The intermediate guardian repair blocked the pawn at ply 11. With the mutually defending gate-bishop rule, White can take the pawn-capturing bishop with the White bishop at ply 9. The conditional witnesses and their independent reproductions are retained alongside the older full searches. [Audit storage](audit-storage.md)

1,449 projections ran on the final runtime `5193f4426e2c6a47eef42bb431d1588af18f4ede71a7918b1b875c4ecf8fcca1` and 208 on `ccdd189b56fc54158882b69711ebf5b4839baff69adc2ab025d7b330daa00c3c`, 120 on `5aaaf744b6e3ce162a82f7dfa3ae0938f78fd358e7af6fcbde1a433eefe34c15`. All used Node 22.14.0. The catalog identifies the original runtime and the equivalence evidence for each earlier source or projection. The authenticated local collection catalog is `audit-results/queen-liberation-2026-11-18/5193f4426e2c6a47eef42bb431d1588af18f4ede71a7918b1b875c4ecf8fcca1/fresh-collection-63d287d683cc443a5caa56694ee9b4f7d38ff78247572730235bd6a223c15022.json` (SHA-256 `63d287d683cc443a5caa56694ee9b4f7d38ff78247572730235bd6a223c15022`). Larger searches replace the exact matching projection and preserve their recorded limits. The full report occupies 211,388,216 bytes at `audit-results/white-queen-release-audit-0a94cf141092a8d924d0c142c611f885a991f9022ce24eb119ff9406b8cf93b2.json` (byte SHA-256 `0a94cf141092a8d924d0c142c611f885a991f9022ce24eb119ff9406b8cf93b2`). The tracked publication occupies 2,360,859 bytes. [Audit storage](audit-storage.md)

All 238 complete final-policy base rows in the ten components investigated for potential three-bishop interactions, spanning 1,449 projections and 348,205 tested Black turns, independently matched the full previous version 9 base data byte for byte. These comparisons apply at those base limits. The exact row digests are in `audit-results/queen-liberation-2026-11-18/5193f4426e2c6a47eef42bb431d1588af18f4ede71a7918b1b875c4ecf8fcca1/one-partner-equivalence/all-ten-real-base-replays-9c22ae43553739745cdd6513801d1e665ec9f58531e6ccfb24fc7ac371198478.json`.

The final gate-bishop rule waives at most one defending partner. Fresh complete base searches covered all 238 authored phases in the ten components where the initial geometry screen allowed a possible three-bishop interaction. The other 22 release-bearing sources have fewer than three original mobile Black gate bishops in each reachable diagonal component in every applicable setup, including joined geometry. Four additional independently recomputed whole phase rows matched across both recorded input runtimes. Their source inventories and complete geometry and code-change evidence are `audit-results/queen-liberation-2026-11-18/5193f4426e2c6a47eef42bb431d1588af18f4ede71a7918b1b875c4ecf8fcca1/one-partner-equivalence/unaffected-ccdd189b-57a1fc1f09edf5d247a14c31f978aa8b7a5d174812aa67dcaba1aedcecbf8227.json` (SHA-256 `57a1fc1f09edf5d247a14c31f978aa8b7a5d174812aa67dcaba1aedcecbf8227`) and `audit-results/queen-liberation-2026-11-18/5193f4426e2c6a47eef42bb431d1588af18f4ede71a7918b1b875c4ecf8fcca1/one-partner-equivalence/unaffected-5aaaf744-94cc8c255b213b4a5366416f57f6c0c65ba3a9cc035ca58c1e551a02957c3294.json` (SHA-256 `94cc8c255b213b4a5366416f57f6c0c65ba3a9cc035ca58c1e551a02957c3294`).

After collection, one diagnostic message for an already rejected capture changed in the sparse game viewer. All finite release moves, safety conditions, search limits and endpoint tests are byte-identical on the current code graph `1357b5e0d1ccf831617f863ede130586ecb03313bfe78248410c83efabecef3c`. The comparison of all 56 release-graph files is `audit-results/queen-liberation-2026-11-18/5193f4426e2c6a47eef42bb431d1588af18f4ede71a7918b1b875c4ecf8fcca1/viewer-wording/comparison-c582b0179dd95db326602d95a8cf956803c81b5568bf69db7ba5c6a27635521a.json`.

The strategy before the November 18 route revision recorded 7,152,410 Black replies and 1 full-search failure. On the same historical 46 starts it closed 18, found a full-search counterexample in 1 and left 27 budget-inconclusive. Other validated failing lines were preserved locally. Its full report is `audit-results/white-queen-release-audit-2a8c068ac688bbc2224eb14353c8f5f02cfa55eb5eca9bfda42a129d32a05076.json` (SHA-256 `2a8c068ac688bbc2224eb14353c8f5f02cfa55eb5eca9bfda42a129d32a05076`). The file list, exact runtimes and previous compact publication are in `audit-results/queen-liberation-2026-11-18/before-global-release-strategy/manifest-12077ec4e15ea82dba6e4e4f542a8ab138dc7490e1a2937685a02773234e9285.json` (SHA-256 `12077ec4e15ea82dba6e4e4f542a8ab138dc7490e1a2937685a02773234e9285`).

The November 18 revision immediately before the current interrupted-route changes was also checked across all 1,777 projections. At its recorded limits it tested 3,324,925 Black replies, observed 1,765,400 liberations, 0 failures and 108 unsupported responses. 1,366 projections closed and 36 remained budget-inconclusive. That earlier full report occupies 129,393,696 bytes at `audit-results/white-queen-release-audit-2b8887c53fd91cce42a491752e6304a25053b9a64175d00163e196d9894b04af.json` (SHA-256 `2b8887c53fd91cce42a491752e6304a25053b9a64175d00163e196d9894b04af`). Its published report, guide and source data are indexed by `audit-results/queen-liberation-2026-11-18/31ef46bad160ec184b460fe4b9456dbe287349d79307e3737e54990d3e2507ec/publications/manifest-6920f535c35d5bc994a0bcbe73c68b401e30d18ed322491e352e49c0c6d1bdca.json`. Different response policies and budgets can change all of these counts.

To reproduce the full policy 13 inventory, use its recorded runtime and limits. The check bypasses phase caches and compares the entire unsampled evidence digest. For the current targeted publication, use the per-projection command in the [deviation guide](black-deviations.md).

```powershell
npm run audit:release
npm run audit:release:check
```
