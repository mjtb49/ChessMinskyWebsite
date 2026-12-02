# Counterplay from 895 physical release positions

White captured a Black king in all 102 games that pursued a terminal result. Their starting positions cover 84 original capture pockets and 18 setups in which the state queen had yet to capture a pawn. Black had 12 turns to favor pawn advances or captures near the moving queens, then up to 280 physical waits. The games finished 19–199 Black turns after release. Black took 8 White queens.

Two shorter searches examined alternatives. At the first published activation for each of the 31 templates, Black tried every move in the generated contact inventory, including nearby register threats and the physical wait. White answered, then played through two additional Black waits. All 755 lines remained open after the third White reply. From every one of the 895 activations, Black also played 11 successive capture-prioritized turns with the local actors, using a physical wait when none could move. All 895 lines remained open after the eleventh White reply.

| Search | Seeds | Branches | Candidate Black moves | Black challenges played | Later waits | Black plies | White plies | Highest quiet clock | Endpoint |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Full-width openings | 31 | 755 | 755 | 755 | 1,510 | 2,265 | 2,265 | 10 | Continuation bound |
| Pawn pressure | 102 | 102 | 29,923 | 1,224 | 11,107 | 12,331 | 12,331 | 75 | King captured |
| Capture pressure | 895 | 895 | 152,892 | 9,845 | 0 | 9,845 | 9,845 | 24 | Continuation bound |

Candidate counts sum the choices generated at each challenge turn. The full-width opening inventory included 538 local moves, 186 register moves and 31 waits. Register options included first reachable captures on each ray, interpositions and moves within two squares of White’s preceding departure or arrival. Both pressure schedules used original local actors from the active component or the components touched by White’s last move. They gave captures of kings and queens priority. The pawn schedule also favored pawn moves. Capture pressure selected 8,510 local moves and 1,335 waits. Black took 86 White queens during these 11-turn lines. Pawn pressure selected 935 local moves and 289 waits before the longer waiting phase.

All three searches restored the recorded physical activation before the first fork and used the live White responder. The checker inspected the actual plies, march route, confinement, blockade and clock. At the root and after every nonterminal White move it checked whether Black could physically capture any White king. The recorded setups are conditional. Other histories before release, distant register placements and later Black alternatives remain open.

## Physical examples

* In the right leaking pipe opening, R1 moved from (−94,−1168) to (96,−978) and took a White queen. White moved a queen from (88,−971) to (87,−972), then used the vacancy for two further wall shifts. The branch ended at its three-reply bound.
* In the 11-turn JZDEC bottom cap line, two Black pawns from Interior 2 took White queens on (220,−1477) and (227,−1482). White immediately recaptured the first pawn from (222,−1475). After the second loss White brought another queen from (223,−1474) to (220,−1477). The game remained open at the bound.
* In the BLACK-input bottom cap’s Interior 1 game, a pawn from (139,−1055) took a White queen on (140,−1056). White immediately recaptured there from (142,−1054) and took the king on ply 197.
* At the two mirrored WHITE-input entrances, a pawn took a White queen on (318,88). At the left entrance White recaptured at once with the queen from (319,87) and won on ply 150. At the right entrance White opened the wall with a pawn and a rook before winning on ply 132. Coordinates are on the assembled board and these ply numbers include the setup prefix.

## Release scopes

The first column of figures identifies the original scope at the full-width opening and the number of branches played there. For each scope in the last column, the first number counts seeds that completed 11 capture-prioritized turns. The second gives Black turns to king capture in the one pawn-priority game from that scope. Each such turn received one physical White reply. Numbers preceding parentheses label interiors. Before means the state queen had yet to capture its first Black pawn.

| Release component | Full-width scope (branches) | Release scope (eleven-turn seeds / Black turns to king capture) |
| --- | --- | --- |
| `inc_state_top` | 4 (47) | Before (13 / 136), 1 (6 / 138), 2 (10 / 189), 3 (10 / 199), 4 (6 / 143), 5 (6 / 143) |
| `jzdec_state_top` | 6 (57) | Before (17 / 188), 1 (6 / 181), 2 (10 / 182), 3 (6 / 127), 4 (10 / 125), 5 (6 / 174), 6 (6 / 179), 7 (10 / 170) |
| `black_input_state_top` | 4 (31) | Before (10 / 135), 1 (6 / 137), 2 (10 / 140), 3 (10 / 137), 4 (6 / 140) |
| `inc_state_middle` | 4 (31) | Before (4 / 166), 1 (6 / 165), 2 (6 / 166), 3 (6 / 166), 4 (6 / 127) |
| `jzdec_state_middle` | 5 (47) | Before (6 / 112), 1 (6 / 107), 2 (6 / 161), 3 (6 / 103), 4 (6 / 162), 5 (6 / 112), 6 (6 / 151) |
| `black_input_state_middle` | 2 (15) | Before (2 / 121), 1 (6 / 157), 2 (6 / 121) |
| `inc_state_bottom` | 2 (23) | Before (4 / 106), 1 (6 / 100), 2 (6 / 106) |
| `jzdec_state_bottom` | 6 (63) | Before (18 / 120), 1 (6 / 95), 2 (6 / 96), 3 (18 / 99), 4 (14 / 101), 5 (10 / 102), 6 (6 / 108) |
| `black_input_state_bottom` | 3 (33) | Before (10 / 120), 1 (14 / 90), 2 (10 / 103), 3 (6 / 110) |
| `transition_entrance_r` | 1 (10) | 1 (6 / 33) |
| `transition_entrance_l` | 1 (10) | 1 (6 / 35) |
| `transition_entrance_r_with_white_input` | 1 (18) | Before (4 / 63), 1 (6 / 58), 2 (8 / 63) |
| `transition_entrance_l_with_white_input` | 1 (18) | Before (4 / 72), 1 (6 / 63), 2 (8 / 63) |
| `transition_exit` | 1 (17) | 1 (8 / 118), 2 (7 / 88) |
| `transition_exit_r` | 1 (11) | 1 (6 / 19) |
| `transition_exit_l` | 1 (11) | 1 (6 / 93) |
| `transition_exit_with_white_input` | 1 (17) | 1 (8 / 122), 2 (7 / 88) |
| `transition_exit_r_with_white_input` | 1 (17) | 1 (8 / 125), 2 (7 / 95) |
| `transition_exit_l_with_white_input` | 1 (11) | 1 (6 / 76) |
| `transition_exit_start_with_white_input` | 1 (11) | 1 (6 / 86) |
| `diagonal_turn_l` | 1 (13) | 1 (6 / 65) |
| `diagonal_turn_r` | 1 (13) | 1 (6 / 35) |
| `diagonal_merger_l` | 1 (13) | 1 (6 / 57) |
| `diagonal_merger_r` | 1 (13) | 1 (6 / 106) |
| `black_input_gate` | 6 (48) | Before (28 / 138), 1 (17 / 138), 2 (18 / 138), 3 (10 / 139), 4 (6 / 138), 5 (10 / 139), 6 (6 / 138), 7 (7 / 136) |
| `jz` | 6 (72) | Before (52 / 171), 1 (20 / 169), 2 (20 / 168), 3 (12 / 173), 4 (12 / 169), 5 (28 / 168), 6 (12 / 168), 7 (10 / 167), 8 (10 / 167) |
| `gate_bottom_to_top` | 1 (15) | Before (5 / 167), 1 (6 / 135), 2 (10 / 170) |
| `pipe_l_leak` | Before (7) | Before (2 / 130), 1 (2 / 131) |
| `pipe_r_leak` | Before (7) | Before (2 / 112), 1 (2 / 114) |
| `fifty_move_rule_gate` | 2 (27) | Before (8 / 83), 1 (12 / 73), 2 (8 / 81), 3 (8 / 81) |
| `fifty_move_rule_gate_start` | 2 (29) | Before (7 / 71), 1 (12 / 72), 2 (4 / 75), 3 (6 / 73) |

## Black’s original local actors

Counts below sum the eligible and played local challenges across the three searches, by the attacking piece’s original component and interior. An actor can attack a release originating in another pocket. Unlisted pockets supplied zero local candidates. Registers and waits have their own counts above. The full witness records retain the individual candidates and moves for each search.

| Attacking component | Interior (candidate moves / played moves) |
| --- | --- |
| `black_input_state_middle` | 1 (235 / 54), 2 (219 / 45) |
| `inc_state_middle` | 1 (855 / 92), 2 (934 / 97), 3 (926 / 102), 4 (943 / 88) |
| `jzdec_state_middle` | 1 (1,729 / 95), 2 (1,843 / 108), 3 (1,718 / 98), 4 (1,867 / 107), 5 (1,880 / 84), 6 (1,940 / 94) |
| `black_input_gate` | 1 (3,105 / 130), 2 (4,627 / 179), 3 (3,917 / 191), 4 (4,012 / 190), 5 (3,875 / 164), 6 (5,502 / 151), 7 (1,694 / 254) |
| `gate_bottom_to_top` | 1 (257 / 64), 2 (273 / 65) |
| `jz` | 1 (9,938 / 166), 2 (6,994 / 244), 3 (10,879 / 257), 4 (6,497 / 242), 5 (22,252 / 474), 6 (10,626 / 220), 7 (1,468 / 331), 8 (885 / 175) |
| `black_input_state_bottom` | 1 (757 / 119), 2 (836 / 128), 3 (1,091 / 138) |
| `black_input_state_top` | 1 (1,182 / 130), 2 (1,073 / 127), 3 (1,147 / 129), 4 (1,234 / 130) |
| `inc_state_bottom` | 1 (307 / 67), 2 (286 / 66) |
| `inc_state_top` | 1 (1,637 / 127), 2 (1,537 / 131), 3 (1,723 / 128), 4 (2,292 / 137), 5 (2,009 / 150) |
| `jzdec_state_bottom` | 1 (3,328 / 156), 2 (4,092 / 204), 3 (3,266 / 145), 4 (2,858 / 163), 5 (2,996 / 168), 6 (3,447 / 162) |
| `jzdec_state_top` | 1 (2,755 / 127), 2 (2,886 / 101), 3 (2,956 / 171), 4 (2,823 / 132), 5 (4,128 / 127), 6 (3,027 / 101), 7 (2,846 / 168) |
| `bishop_lock` | 1 (763 / 390) |
| `crossing` | 1 (28 / 7) |
| `diagonal_merger_l` | 1 (39 / 24) |
| `diagonal_merger_r` | 1 (39 / 24) |
| `diagonal_turn_l` | 1 (44 / 26) |
| `diagonal_turn_r` | 1 (39 / 24) |
| `fifty_move_rule_gate_start` | 1 (439 / 78), 2 (628 / 105), 3 (817 / 63) |
| `fifty_move_rule_gate` | 1 (850 / 136), 2 (1,065 / 147), 3 (1,315 / 80) |
| `transition_entrance_l_with_white_input` | 1 (468 / 73), 2 (1,161 / 56) |
| `transition_entrance_l` | 1 (17 / 12) |
| `transition_entrance_r_with_white_input` | 1 (837 / 79), 2 (1,460 / 79) |
| `transition_entrance_r` | 1 (17 / 12) |
| `transition_exit_l_with_white_input` | 1 (35 / 22) |
| `transition_exit_l` | 1 (35 / 22) |
| `transition_exit_r_with_white_input` | 1 (205 / 45), 2 (177 / 46) |
| `transition_exit_r` | 1 (34 / 21) |
| `transition_exit_start_with_white_input` | 1 (37 / 22) |
| `transition_exit_with_white_input` | 1 (193 / 45), 2 (197 / 53) |
| `transition_exit` | 1 (172 / 47), 2 (209 / 52) |

[Exact evidence, runtime hashes and reproduction commands](audit-storage.md#counterplay-from-physical-release-positions)
