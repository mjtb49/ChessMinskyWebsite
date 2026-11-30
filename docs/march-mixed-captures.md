# Local and register captures on consecutive Black turns

At each starting position, Black can capture with a local piece and then a register queen, or with a register and then a local piece. White plays the live programmed response between the two moves. The second capture must be available on the resulting board. This tests whether a guardian recapture or a forced change of wall leaves White vulnerable to a different Black actor.

The local inventory uses the nearest placement of each template with original interior actors, measured from White's last landing to the template rectangle. The placements stay fixed across a fork. The register inventory includes every first reachable White piece on each surviving register's eight rays. The first turn samples up to eight physical captures per family, rotating between the attacking registers or original local pockets. The second turn plays every available capture from the other family. If that family has none, Black plays its physical programmed wait.

Each ply is checked for confinement and original immobility. The probe looks for any move by Black that could physically capture a White king at the root and while the march continues. It also checks proposed queen moves against the forbidden pipes and records the actual clock, capture and march endpoint. A two-turn leaf remains open unless it reaches a physical result.

For selected longer games, Black continues challenging for twelve turns in total. On each turn it prefers the next family in the original alternation and uses the other family when that yields the only capture. Within the family it first takes the last White mover, then the highest-value victim, then the nearest to White's landing. After the challenge, Black plays up to 260 physical waits. Remaining first captures, other placements and quiet Black preparations lie outside this model. [Full evidence and commands](audit-storage.md#local-and-register-captures-on-consecutive-black-turns)

## Standard march positions

Twelve roots produced 585 first captures, of which 152 were selected. White had a checked response to all 3,021 opposite-family pairs. In 448, a local capture came first. In 2,573, a register capture came first. At the three-register logic root on ply 163, the eight selected local captures each left Black without a register capture. The probe played the physical wait in those eight controls. All 3,029 lines were still open after the second White reply.

Of those pairs, 184 were followed further with up to four continuations per order on eight roots and sixteen per order on the other four. The additional choices favor different first and second moves, a second capture on the first responder's square, and captures of White queens. White captured a king in 144 games and the original lock pawn in 40. The highest clock was 75. The identical prefixes shared with the shorter runs are counted once.

## When a White queen can be taken

The interception run starts immediately before each recorded Black capture of a White queen after activation in the main march gallery. It includes the placed component containing the intercepting pawn, when present. All first and second choices use the same capture inventory as above. Each recorded interception must be among the selected first moves. For longer continuations, at least one of Black's first two moves must actually capture a White queen. Up to three such continuations in each attack order are played from each root.

All 25 interception points from 16 gallery records were reached. Black had 1,346 possible first captures there. From 343 selected first moves, the sweep played 7,769 mixed capture pairs. In 1,079 pairs at least one Black move captured a White queen. Every line was still open after White's second reply. Black then pursued 149 of the queen-taking lines. White took a king in 143 and the original lock pawn in the six kingless lines. Black took 185 White queens during those longer games.

From ply 109 on the three-register logic board, R1 captured a White queen on `(167,-308)`. Black then took a rook with a local bishop. R3 took the second queen on the original capture square and later took three more on `(160,-313)`, `(159,-312)` and `(158,-311)`. Black alternated local and register captures on all twelve attacking turns. White captured the king on `(25,19)` after 54 plies from the fork.

In the BLACK-input bypass from ply 153, an Interior 3 pawn took the traveller on `(183,-1027)`. After White recaptured, Black used a register to take a pawn on `(-94,-1031)`. White's pawn took that register and White reached the king after 344 plies. On the kingless crossing from ply 161, the register first took White's queen on `(76,-1020)`. Black next took a rook on `(-2,-867)` with a pawn, and White reached the original lock pawn on `(21,65)` after 178 plies.

## Counts by root and original actor

Across both inventories, 10,798 lines stopped after checking the second White reply. The 333 selected longer games ended in 287 king captures and 46 kingless lock-pawn milestones. White faced 3,996 attacking turns in those games and captured 849 registers, counting the same original registers separately in different games. Black captured 187 White queens. The prefix sweeps played 22,586 physical plies and the longer games played 79,224, including their repeated opening moves. The highest quiet clock was 75.

After the change to lock-pawn safety, the live selector reproduced the last White move on every one of those 46 milestone boards. Direct inspection of every resulting position found no physical Black capture of a White king.

The subsequent direct-attack check replayed the board immediately after each Black move and before White responded. It covered 21,596 White-turn occurrences in the short lines and 39,612 in the extended games. Sharing identical move prefixes left 50,239 boards to inspect across the 37 roots. Thirty-three roots had one original White king, one had two and three had none. Black had no immediate capture of a White king on any inspected board. The rule for answering an existing attack therefore has no affected line in this inventory.

The complementary replay checked the landing of each White reply. After sharing identical prefixes within each root, it found no immediate winning Black reply on 49,952 nonterminal boards. It verified every reported endpoint from the physical moves, including the 287 captured kings, the 46 original lock pawns and the 10,798 two-turn cutoffs. [Post-move replay evidence](audit-storage.md#local-and-register-captures-on-consecutive-black-turns)

### Ordinary march roots

| Game | Plies | First captures available / played | Local then register | Register then local | Two-turn bounds | Extended kings / lock pawns |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| black-pipe-side | 139 | 30 / 12 | 32 | 104 | 136 | 32 / 0 |
| collatz-20-jz-branch | 183 | 81 / 14 | 48 | 450 | 498 | 32 / 0 |
| jz-bypass | 175 | 46 / 14 | 48 | 240 | 288 | 8 / 0 |
| kingless-crossing | 109 | 25 / 13 | 40 | 100 | 140 | 0 / 8 |
| nice-5-roof | 143 | 76 / 13 | 40 | 355 | 395 | 8 / 0 |
| number-9-register | 169 | 76 / 12 | 32 | 288 | 320 | 8 / 0 |
| pair-exchange | 123 | 45 / 13 | 40 | 200 | 240 | 8 / 0 |
| reported-four-state-clock | 185 | 76 / 13 | 40 | 356 | 396 | 8 / 0 |
| reported-jzdec | 135 | 43 / 12 | 32 | 156 | 188 | 0 / 32 |
| three-register-logic | 163 | 21 / 8 | 0 | 0 | 8 | 0 / 0 |
| two-halts-right | 153 | 45 / 14 | 48 | 234 | 282 | 32 / 0 |
| unclocked-exit | 87 | 21 / 14 | 48 | 90 | 138 | 8 / 0 |

### Gallery interception roots

| Game | Plies | First captures available / played | Local then register | Register then local | Two-turn bounds | Extended kings / lock pawns |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| black-input-bypass | 153, 205 | 66 / 29 | 104 | 342 | 446 | 12 / 0 |
| black-pipe-side | 129 | 33 / 15 | 56 | 182 | 238 | 6 / 0 |
| collatz-13-exterior | 153 | 79 / 14 | 48 | 436 | 484 | 6 / 0 |
| collatz-20-crossing | 109, 181 | 156 / 22 | 48 | 450 | 498 | 12 / 0 |
| collatz-20-jz-branch | 301, 331 | 162 / 29 | 104 | 965 | 1069 | 12 / 0 |
| collatz-20-jz-entry | 269, 325 | 163 / 29 | 104 | 972 | 1076 | 12 / 0 |
| critical-crossing | 161 | 28 / 14 | 48 | 132 | 180 | 6 / 0 |
| jz-bypass | 187, 213 | 94 / 29 | 104 | 524 | 628 | 12 / 0 |
| jz-pipe-side | 179, 231 | 94 / 29 | 104 | 524 | 628 | 12 / 0 |
| jzdec-bottom | 99 | 45 / 13 | 40 | 200 | 240 | 6 / 0 |
| kingless-crossing | 161 | 26 / 14 | 48 | 120 | 168 | 0 / 6 |
| nice-5-logic | 167 | 74 / 12 | 32 | 280 | 312 | 6 / 0 |
| number-9-register | 179, 209 | 152 / 25 | 72 | 641 | 713 | 11 / 0 |
| pair-exchange | 105, 107 | 92 / 28 | 96 | 480 | 576 | 12 / 0 |
| register-raid | 141 | 26 / 13 | 40 | 105 | 145 | 6 / 0 |
| three-register-logic | 109, 111 | 56 / 28 | 128 | 240 | 368 | 12 / 0 |

### Capture counts by original pocket

Each entry gives first captures available, first captures played, second captures played and captures played during the twelve-turn attacks in extended games. Repeated opportunities at different positions count separately. The entries run in original interior order. Placements of the same template are combined, and unlisted templates contributed zero captures. The register rows use the same four counts.

| Template or register | Counts in pocket order |
| --- | --- |
| misc/black_input_state_middle | 18/3/95/15, 18/0/95/13 |
| misc/inc_state_middle | 22/6/111/29, 22/4/111/25, 22/4/111/26, 22/3/111/23 |
| misc/jzdec_state_middle | 25/0/135/0, 25/0/135/1, 25/1/135/4, 25/1/135/4, 25/1/135/3, 25/0/135/3 |
| misc/pipe_l_leak | 30/30/160/265 |
| misc/pipe_r_leak | 37/37/199/333 |
| R1 | 56/52/448/230 |
| R2 | 73/73/584/418 |
| R3 | 74/74/592/418 |
| state_blocks/black_input_gate | 18/0/95/37, 18/0/95/40, 18/0/95/60, 18/0/95/99, 18/0/95/27, 18/0/95/22, 36/18/190/330 |
| state_blocks/gate_bottom_to_top | 36/10/193/41, 36/9/193/38 |
| state_blocks/jz | 25/0/135/11, 25/0/135/1, 25/0/135/1, 25/0/135/41, 50/0/270/187, 25/0/135/107, 50/25/270/474, 25/25/135/237 |
| state_caps/black_input_state_bottom | 18/4/95/7, 18/4/95/10, 20/4/103/22 |
| state_caps/black_input_state_top | 18/1/95/1, 18/0/95/12, 18/1/95/1, 18/0/95/2 |
| state_caps/inc_state_bottom | 22/10/111/31, 23/10/113/33 |
| state_caps/inc_state_top | 22/2/111/33, 22/1/111/8, 21/11/102/66, 22/1/111/9, 22/0/111/4 |
| state_caps/jzdec_state_bottom | 25/4/135/17, 27/12/143/29, 25/5/135/7, 25/10/135/9, 25/14/135/18, 27/9/142/30 |
| state_caps/jzdec_state_top | 25/1/135/0, 25/1/135/0, 25/0/135/0, 25/0/135/0, 25/0/135/0, 25/0/135/0, 25/0/135/0 |
| transitions/diagonal_merger_l | 20/1/111/0 |
| transitions/diagonal_merger_r | 11/0/57/0 |
| transitions/diagonal_turn_l | 35/4/188/9 |
| transitions/diagonal_turn_r | 17/0/86/0 |
| transitions/fifty_move_rule_gate_start | 36/0/193/5, 36/0/193/3 |
| transitions/fifty_move_rule_gate | 33/2/178/25, 33/3/178/20 |
| transitions/transition_exit_l_with_white_input | 2/0/9/0 |
| transitions/transition_exit_l | 16/0/82/0 |
| transitions/transition_exit_r_with_white_input | 8/0/43/0, 8/0/43/0 |
| transitions/transition_exit_r | 34/4/184/22 |
| transitions/transition_exit_start_with_white_input | 3/0/13/0 |
| transitions/transition_exit | 9/0/48/0, 9/0/48/0 |
