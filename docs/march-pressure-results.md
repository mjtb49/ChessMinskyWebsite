# Victory march under sustained Black counterplay

These tests play the programmed White response on the assembled board after each physical Black move. A HALT game finishes when White takes a Black king. A kingless game reaches its milestone when White takes the first original transition-lock pawn. Each campaign has its own starting positions and move-selection rule. Some campaigns share positions or trajectories.

The 895 release cases restore the reviewer's prescribed piece placements, side to move and move prefix. They test what happens if the corresponding band has been released. The eight from-start games also check that the scripted Black deviations and programmed White moves reach the situation from the initial machine position.

Before the repairs, White lost the programmed reply in 46 of 895 eight-turn release lines, seven of 31 longer pawn-pressure lines, four of 64 register lines, one of 24 contact games and seven of 48 remote-pressure lines. The starting positions overlap. In the release campaigns a challenge turn permits a physical wait if there is no eligible local actor move.

## Outcomes

Three late-game policies on eight recorded games played 48 continuations.
Black staged register attacks on White kings and recently moved pieces
while local pieces defended the clock and HALT chambers. White captured
42 kings and took the original transition-lock pawn in all six kingless
lines. A previously missing reply in a one-rank perimeter strip is covered
by the from-start five-state regression. [Register and local move counts by pocket, limits and replays](march-counterplay.md#register-forks-and-chamber-defenses)

### Pawn pressure through the state walls

All 484 indexed releases in the three upper caps, three middle bands, three bottom caps and the BLACK-input gate ended in a physical king capture. These games played 128,884 plies after release. Black chose 13,434 local attacks. The upper caps allowed 24 challenge turns plus up to 276 physical waits. The seven other templates allowed 100 challenge turns plus up to 220 waits. Black favoured captures of kings and queens, followed by local pawn moves, and used a physical wait when no local move was available. Each seed supplied one continuation. [Per-component and pocket counts](#release-positions) · [Reproduction commands and full traces](audit-storage.md#pawn-pressure-through-the-state-walls)

Sustained pressure exposed two ways for a BLACK-input handoff to stall. A guardian taking a pawn on the marching queens' departure diagonal could commit the pair to the wrong opening. White now follows the captured actor and the guardian through their original pocket. In the second case a previously moved queen could fill the rook square that White had verified for a fresh native queen. White now checks the actual candidate's move history when choosing the queen. On the repaired responder all 102 BLACK-input starts reached a king after 312–476 plies from release, with a maximum quiet clock of 61. [Two physical handoff regressions](../test/march/routes/march-black-input-rook-handoff.js)

### Other physical campaigns

| Black policy and bounds | Runs | King | Lock pawn | At bound | Plies after start |
| --- | --- | --- | --- | --- | --- |
| All conditional releases, eight turns with capture priority | 895 | 0 | 0 | 895 | 14,320 |
| One release per template, up to 32 turns with pawn priority and physical waits through turn 300 | 31 | 31 | 0 | 0 | 6,188 |
| Same releases, physical waits through turn 280 | 31 | 31 | 0 | 0 | 6,084 |
| Remote interiors, HALT chambers and registers, 12 attacks and up to 200 or 230 waits | 48 | 36 | 12 | 0 | 10,230 |
| Four register policies, 7–20 challenges and up to 240 waits | 64 | 56 | 8 | 0 | 8,960 |
| Local and register counterplay near the march, up to 210 turns | 24 | 20 | 4 | 0 | 2,580 |
| Continuous pressure from the whole board, up to 360 turns | 7 | 6 | 1 | 0 | 1,512 |
| Seven earlier deep stops with local pawn pressure permitted on every turn, up to 300 turns | 7 | 7 | 0 | 0 | 712 |
| All earlier eight-turn stops, eight capture-priority attacks and up to 292 waits | 46 | 46 | 0 | 0 | 6,938 |
| All clock releases, eight capture-priority turns and up to 292 waits | 65 | 65 | 0 | 0 | 9,780 |
| Clock representatives, up to 32 pawn-priority turns and waits through turn 300 | 2 | 2 | 0 | 0 | 260 |
| Same clock representatives, physical waits through turn 280 | 2 | 2 | 0 | 0 | 302 |
| All BLACK-input gate releases, eight capture-priority turns and up to 292 waits | 102 | 102 | 0 | 0 | 29,968 |
| All transition entrance and exit releases, same pressure and waits | 117 | 117 | 0 | 0 | 16,668 |
| One release per original pocket or uncommitted setup in the other 29 templates, eight capture-priority turns and up to 292 waits | 94 | 94 | 0 | 0 | 23,904 |
| four-state-machine-fifty-ply-189 clock defenses, up to 135 turns | 64 | 64 | 0 | 0 | 2,094 |
| four-state-machine-fifty-ply-505-register clock defenses, up to 130 turns | 16 | 16 | 0 | 0 | 488 |

The eight-turn campaign stops after the eighth physical White reply. Its 895 bounded positions remain open. The separate long replays of all 46 positions where the earlier policy stopped ended in king captures. These comprised 32 transition exits, turns or mergers and 14 ordinary or START clock exits. All seven earlier stops in the 31-template pawn-priority campaign also reached the king. The from-start replays exercise related failures through the normal viewer controls. [Moves, endpoints and reproduction commands](march-counterplay.md#sustained-counterplay)

The continuous-pressure games played 756 Black turns. Black chose 730 moves by original local actors and 26 register moves. Nine choices also matched the available physical wait. Fifty of the 64 register games include at least three consecutive register turns, and 34 use all three registers in succession. Across those games the registers take 15 White queens. The 64 runs yield 60 distinct continuations.

The length of the attack sequence mattered in the clock. One ordinary-clock release passed its earlier replay, which switched to waits as soon as the previously missing reply had been played. With all eight challenges played first, a compulsory pawn capture took the native queen off the side passage and White stopped on the following wait. Tracking the physical traveller back to the turn she left restores the continuation. A regression diverts the same queen on both the lower and upper legs before she exits and White takes the king. [Clock passage replays](../test/march/clock/march-clock-side-recapture.js)

Following one release from each non-clock pocket to the endpoint exposed three additional stops after the eight-turn challenge. In Interior 2 of the WHITE-input transition exit a queen from the previous wall band occupied the lock file. She can advance on that file before the newer queens assemble behind her. In Interiors 1 and 6 of BLACK input, Black had taken the rook on the receiving wall. A native queen can use the emptied rook square after the boundary pawn advances. The handoff is recognized from those physical moves, even when Black removed the rook.

## Release positions

The long-pressure columns cover all 895 conditional release IDs across 31 templates. White captured a Black king in every physical replay. The games used 224,660 plies after release, including 26,294 local Black challenges. The longest took 476 plies and the highest quiet clock was 93. With the 92-ply reset target, all 33 starts in the two affected templates were played again with the live responder. One left entrance and one exit reached the threshold. White reset on its first opportunity in both. The other 862 saved games stayed below the threshold and their moves and clocks replayed on the current board engine.

The three upper caps used 24 pawn-priority challenge turns and up to 276 waits. JZ used 32 capture-priority turns and up to 220 waits. The other 27 templates used 100 pawn-priority turns and up to 220 waits. Black selected one physical move per turn under these policies. Other choices remain open. [Full inventory and source versions](audit-storage.md#all-895-conditional-releases)

The earlier eight-turn campaigns used the same release seeds. The pocket counts use the original actor partition. “Before capture” identifies a setup recorded before the state queen fixes its pocket. The deep and control campaigns each use the middle indexed seed of every row.

| Release template | Starts | Starts by original pocket | Pawn-priority kings | Wait-control kings | Eight challenges then waits, kings | Long pressure, kings / plies | Highest quiet clock |
| --- | --- | --- | --- | --- | --- | ---: | ---: |
| state_caps/inc_state_top.txt | 51 | Interior 1 (6), Interior 2 (10), Interior 3 (10), Interior 4 (6), Interior 5 (6), before capture (13) | 1 | 1 | 6 | 51 / 14,644 | 71 |
| state_caps/jzdec_state_top.txt | 71 | Interior 1 (6), Interior 2 (10), Interior 3 (6), Interior 4 (10), Interior 5 (6), Interior 6 (6), Interior 7 (10), before capture (17) | 1 | 1 | 8 | 71 / 22,480 | 71 |
| state_caps/black_input_state_top.txt | 42 | Interior 1 (6), Interior 2 (10), Interior 3 (10), Interior 4 (6), before capture (10) | 1 | 1 | 5 | 42 / 11,670 | 49 |
| misc/inc_state_middle.txt | 28 | Interior 1 (6), Interior 2 (6), Interior 3 (6), Interior 4 (6), before capture (4) | 1 | 1 | 5 | 28 / 6,672 | 39 |
| misc/jzdec_state_middle.txt | 42 | Interior 1 (6), Interior 2 (6), Interior 3 (6), Interior 4 (6), Interior 5 (6), Interior 6 (6), before capture (6) | 1 | 1 | 7 | 42 / 12,296 | 39 |
| misc/black_input_state_middle.txt | 14 | Interior 1 (6), Interior 2 (6), before capture (2) | 1 | 1 | 3 | 14 / 3,062 | 39 |
| state_caps/inc_state_bottom.txt | 16 | Interior 1 (6), Interior 2 (6), before capture (4) | 1 | 1 | 3 | 16 / 2,452 | 19 |
| state_caps/jzdec_state_bottom.txt | 78 | Interior 1 (6), Interior 2 (6), Interior 3 (18), Interior 4 (14), Interior 5 (10), Interior 6 (6), before capture (18) | 1 | 1 | 7 | 78 / 13,700 | 19 |
| state_caps/black_input_state_bottom.txt | 40 | Interior 1 (14), Interior 2 (10), Interior 3 (6), before capture (10) | 1 | 1 | 4 | 40 / 6,510 | 19 |
| transitions/transition_entrance_r.txt | 6 | Interior 1 (6) | 1 | 1 | 1 | 6 / 328 | 11 |
| transitions/transition_entrance_l.txt | 6 | Interior 1 (6) | 1 | 1 | 1 | 6 / 334 | 11 |
| transitions/transition_entrance_r_with_white_input.txt | 18 | Interior 1 (6), Interior 2 (8), before capture (4) | 1 | 1 | 3 | 18 / 1,908 | 33 |
| transitions/transition_entrance_l_with_white_input.txt | 18 | Interior 1 (6), Interior 2 (8), before capture (4) | 1 | 1 | 3 | 18 / 2,162 | 93 |
| transitions/transition_exit.txt | 15 | Interior 1 (8), Interior 2 (7) | 1 | 1 | 2 | 15 / 2,050 | 27 |
| transitions/transition_exit_r.txt | 6 | Interior 1 (6) | 1 | 1 | 1 | 6 / 222 | 11 |
| transitions/transition_exit_l.txt | 6 | Interior 1 (6) | 1 | 1 | 1 | 6 / 972 | 16 |
| transitions/transition_exit_with_white_input.txt | 15 | Interior 1 (8), Interior 2 (7) | 1 | 1 | 2 | 15 / 2,246 | 93 |
| transitions/transition_exit_r_with_white_input.txt | 15 | Interior 1 (8), Interior 2 (7) | 1 | 1 | 2 | 15 / 2,058 | 27 |
| transitions/transition_exit_l_with_white_input.txt | 6 | Interior 1 (6) | 1 | 1 | 1 | 6 / 668 | 16 |
| transitions/transition_exit_start_with_white_input.txt | 6 | Interior 1 (6) | 1 | 1 | 1 | 6 / 844 | 29 |
| transitions/diagonal_turn_l.txt | 6 | Interior 1 (6) | 1 | 1 | 1 | 6 / 404 | 11 |
| transitions/diagonal_turn_r.txt | 6 | Interior 1 (6) | 1 | 1 | 1 | 6 / 408 | 11 |
| transitions/diagonal_merger_l.txt | 6 | Interior 1 (6) | 1 | 1 | 1 | 6 / 352 | 11 |
| transitions/diagonal_merger_r.txt | 6 | Interior 1 (6) | 1 | 1 | 1 | 6 / 984 | 16 |
| state_blocks/black_input_gate.txt | 102 | Interior 1 (17), Interior 2 (18), Interior 3 (10), Interior 4 (6), Interior 5 (10), Interior 6 (6), Interior 7 (7), before capture (28) | 1 | 1 | 8 | 102 / 35,398 | 61 |
| state_blocks/jz.txt | 176 | Interior 1 (20), Interior 2 (20), Interior 3 (12), Interior 4 (12), Interior 5 (28), Interior 6 (12), Interior 7 (10), Interior 8 (10), before capture (52) | 1 | 1 | 9 | 176 / 65,672 | 71 |
| state_blocks/gate_bottom_to_top.txt | 21 | Interior 1 (6), Interior 2 (10), before capture (5) | 1 | 1 | 3 | 21 / 5,240 | 75 |
| misc/pipe_l_leak.txt | 4 | Interior 1 (2), before capture (2) | 1 | 1 | 2 | 4 / 1,330 | 49 |
| misc/pipe_r_leak.txt | 4 | Interior 1 (2), before capture (2) | 1 | 1 | 2 | 4 / 700 | 49 |
| transitions/fifty_move_rule_gate.txt | 36 | Interior 1 (12), Interior 2 (8), Interior 3 (8), before capture (8) | 1 | 1 | 36 | 36 / 4,112 | 31 |
| transitions/fifty_move_rule_gate_start.txt | 29 | Interior 1 (12), Interior 2 (4), Interior 3 (6), before capture (7) | 1 | 1 | 29 | 29 / 2,782 | 31 |

The eight-challenges-then-waits column uses every start in both clock templates. In each of the other rows it uses one start for each pocket listed, including the uncommitted setup where present. Each selected case reached a king. The expanded runs played every release in BLACK input and every transition entrance and exit. For those families, every start in the pocket column reached the king.

Trying every BLACK-input gate release also exposed the reverse capture order. In ten positions Black had taken the receiving rook and White's recapturing queen still occupied its square when the boundary pawn advanced. White now clears that queen only after verifying that a fresh native queen can take her place on the resulting board. All ten lines reached the king. The other 92 retained every move, capture and halfmove-clock value. The highest quiet clock across all 102 final lines was 67. [Both rook-capture orders](../test/march/routes/march-black-input-rook-handoff.js)

## Games and local actors

The pressure run examined 270,241 candidate instances and selected 576. A candidate can occur at several physical positions. Each root below has one line for each of the three pressure policies.

| Game and starting ply | King | Lock pawn |
| --- | --- | --- |
| clock-gate/115 | 3 | 0 |
| collatz-13-exterior/31 | 3 | 0 |
| collatz-20-jz-entry/135 | 3 | 0 |
| critical-crossing/51 | 3 | 0 |
| kingless-entrance/99 | 0 | 3 |
| nice-5-roof/51 | 3 | 0 |
| number-9-register/213 | 3 | 0 |
| reported-four-state-clock/153 | 3 | 0 |
| reported-four-state-clock/227 | 3 | 0 |
| reported-four-state-clock/65 | 3 | 0 |
| reported-jzdec/109 | 0 | 3 |
| reported-jzdec/165 | 0 | 3 |
| reported-jzdec/57 | 0 | 3 |
| two-halts-left/111 | 3 | 0 |
| two-halts-right/111 | 3 | 0 |
| unclocked-entrance/67 | 3 | 0 |

| Register game | King | Lock pawn |
| --- | --- | --- |
| black-input-bypass | 4 | 0 |
| black-pipe-side | 4 | 0 |
| clock-gate | 4 | 0 |
| collatz-13-exterior | 4 | 0 |
| collatz-20-jz-branch | 4 | 0 |
| critical-crossing | 4 | 0 |
| jz-bypass | 4 | 0 |
| kingless-crossing | 0 | 4 |
| nice-5-logic | 4 | 0 |
| number-9-register | 4 | 0 |
| register-raid | 4 | 0 |
| reported-four-state-clock | 4 | 0 |
| reported-jzdec | 0 | 4 |
| three-register-lower | 4 | 0 |
| two-halts-left | 4 | 0 |
| unclocked-exit | 4 | 0 |

| Machine | Contact games | Contact kings | Contact lock pawns | Whole-board games | Whole-board kings | Whole-board lock pawns |
| --- | --- | --- | --- | --- | --- | --- |
| INC to HALT (no clock) | 4 | 4 | 0 | 1 | 1 | 0 |
| Repeating INC (clock) | 4 | 0 | 4 | 1 | 0 | 1 |
| INC to HALT (clock) | 3 | 3 | 0 | 1 | 1 | 0 |
| JZDEC to HALT (clock) | 2 | 2 | 0 | 1 | 1 | 0 |
| Two HALT chambers (clock) | 2 | 2 | 0 | 2 | 2 | 0 |
| NUMBER_GAME (clock) | 2 | 2 | 0 | 0 | 0 | 0 |
| COLLATZ_TRUE (clock) | 1 | 1 | 0 | 0 | 0 | 0 |
| Collatz false with a two-state prelude (clock) | 2 | 2 | 0 | 0 | 0 | 0 |
| BLACK input to HALT (clock) | 2 | 2 | 0 | 1 | 1 | 0 |
| Example Machine 1 (clock) | 2 | 2 | 0 | 0 | 0 | 0 |

The following inventory counts physical Black moves by original component and pocket. The remote probe also counts each eligible candidate instance. A dash indicates zero. Captures are included in the played totals. Register moves and generic waits are counted separately above.

| Component and original pocket | Remote eligible | Remote played | Contact played | Whole board played |
| --- | --- | --- | --- | --- |
| misc/black_input_state_middle.txt/interior-1 | 0 | – | – | 3 |
| misc/black_input_state_middle.txt/interior-2 | 0 | – | – | 3 |
| misc/inc_state_middle.txt/interior-1 | 0 | – | – | 9 |
| misc/inc_state_middle.txt/interior-2 | 0 | – | – | 9 |
| misc/inc_state_middle.txt/interior-3 | 0 | – | – | 8 |
| misc/inc_state_middle.txt/interior-4 | 0 | – | – | 8 |
| misc/jzdec_state_middle.txt/interior-1 | 0 | – | – | 6 |
| misc/jzdec_state_middle.txt/interior-2 | 0 | – | – | 6 |
| misc/jzdec_state_middle.txt/interior-3 | 0 | – | – | 9 |
| misc/jzdec_state_middle.txt/interior-4 | 0 | – | – | 6 |
| misc/jzdec_state_middle.txt/interior-5 | 0 | – | – | 7 |
| misc/jzdec_state_middle.txt/interior-6 | 0 | – | – | 7 |
| misc/pipe_l_leak.txt/interior-1 | 0 | – | – | 9 |
| misc/pipe_r_leak.txt/interior-1 | 0 | – | – | 80 |
| state_blocks/black_input_gate.txt/interior-1 | 1,497 | 1 | – | 3 |
| state_blocks/black_input_gate.txt/interior-2 | 2,520 | – | – | 3 |
| state_blocks/black_input_gate.txt/interior-3 | 2,016 | – | – | 3 |
| state_blocks/black_input_gate.txt/interior-4 | 2,016 | – | – | 3 |
| state_blocks/black_input_gate.txt/interior-5 | 1,512 | – | – | 3 |
| state_blocks/black_input_gate.txt/interior-6 | 2,016 | 1 | – | 3 |
| state_blocks/black_input_gate.txt/interior-7 | 752 | 16 | – | 3 |
| state_blocks/gate_bottom_to_top.txt/interior-1 | 10,672 | 15 | – | 40 |
| state_blocks/gate_bottom_to_top.txt/interior-2 | 10,770 | 14 | – | 42 |
| state_blocks/jz.txt/interior-1 | 5,508 | – | – | 5 |
| state_blocks/jz.txt/interior-2 | 3,642 | 2 | – | 5 |
| state_blocks/jz.txt/interior-3 | 5,772 | 2 | – | 6 |
| state_blocks/jz.txt/interior-4 | 3,672 | – | – | 6 |
| state_blocks/jz.txt/interior-5 | 15,234 | 3 | – | 12 |
| state_blocks/jz.txt/interior-6 | 6,075 | 3 | – | 7 |
| state_blocks/jz.txt/interior-7 | 1,208 | 4 | – | 6 |
| state_blocks/jz.txt/interior-8 | 612 | 1 | – | 3 |
| state_caps/black_input_state_bottom.txt/interior-1 | 2,484 | 1 | 3 | 3 |
| state_caps/black_input_state_bottom.txt/interior-2 | 2,468 | 3 | 3 | 3 |
| state_caps/black_input_state_bottom.txt/interior-3 | 2,484 | 1 | 3 | 3 |
| state_caps/black_input_state_top.txt/interior-1 | 2,016 | – | 3 | 3 |
| state_caps/black_input_state_top.txt/interior-2 | 2,016 | – | 3 | 3 |
| state_caps/black_input_state_top.txt/interior-3 | 2,016 | – | 3 | 3 |
| state_caps/black_input_state_top.txt/interior-4 | 2,002 | 2 | 3 | 3 |
| state_caps/halt_state_top.txt/interior-1 | 810 | 2 | 36 | 10 |
| state_caps/inc_state_bottom.txt/interior-1 | 5,904 | 7 | 5 | 9 |
| state_caps/inc_state_bottom.txt/interior-2 | 5,751 | 6 | 5 | 8 |
| state_caps/inc_state_top.txt/interior-1 | 4,702 | 4 | – | 9 |
| state_caps/inc_state_top.txt/interior-2 | 4,709 | 5 | – | 9 |
| state_caps/inc_state_top.txt/interior-3 | 4,635 | 3 | – | 8 |
| state_caps/inc_state_top.txt/interior-4 | 5,998 | 2 | – | 9 |
| state_caps/inc_state_top.txt/interior-5 | 5,971 | 3 | – | 8 |
| state_caps/jzdec_state_bottom.txt/interior-1 | 5,985 | 4 | 8 | 6 |
| state_caps/jzdec_state_bottom.txt/interior-2 | 6,021 | 1 | 5 | 6 |
| state_caps/jzdec_state_bottom.txt/interior-3 | 5,967 | 1 | 5 | 6 |
| state_caps/jzdec_state_bottom.txt/interior-4 | 5,976 | 3 | 5 | 6 |
| state_caps/jzdec_state_bottom.txt/interior-5 | 6,012 | 2 | 5 | 6 |
| state_caps/jzdec_state_bottom.txt/interior-6 | 5,973 | 4 | 5 | 6 |
| state_caps/jzdec_state_top.txt/interior-1 | 4,856 | 2 | – | 5 |
| state_caps/jzdec_state_top.txt/interior-2 | 4,790 | 2 | – | 8 |
| state_caps/jzdec_state_top.txt/interior-3 | 4,842 | 2 | – | 6 |
| state_caps/jzdec_state_top.txt/interior-4 | 4,772 | 6 | – | 7 |
| state_caps/jzdec_state_top.txt/interior-5 | 6,095 | 1 | – | 6 |
| state_caps/jzdec_state_top.txt/interior-6 | 4,898 | 2 | – | 8 |
| state_caps/jzdec_state_top.txt/interior-7 | 4,912 | – | – | 7 |
| transitions/bishop_lock.txt/interior-1 | 2,134 | 295 | 91 | 73 |
| transitions/diagonal_merger_l.txt/interior-1 | 0 | – | – | 1 |
| transitions/diagonal_turn_l.txt/interior-1 | 0 | – | – | 20 |
| transitions/diagonal_turn_r.txt/interior-1 | 0 | – | – | 3 |
| transitions/fifty_move_rule_gate.txt/interior-1 | 6,565 | 16 | 48 | 19 |
| transitions/fifty_move_rule_gate.txt/interior-2 | 8,085 | 21 | 34 | 19 |
| transitions/fifty_move_rule_gate.txt/interior-3 | 5,432 | 4 | 34 | 9 |
| transitions/fifty_move_rule_gate_start.txt/interior-1 | 3,802 | 16 | – | 17 |
| transitions/fifty_move_rule_gate_start.txt/interior-2 | 4,545 | 16 | – | 14 |
| transitions/fifty_move_rule_gate_start.txt/interior-3 | 3,238 | 3 | – | 11 |
| transitions/transition_entrance_l.txt/interior-1 | 10,453 | 1 | 4 | 20 |
| transitions/transition_entrance_r.txt/interior-1 | 6,812 | – | – | 3 |
| transitions/transition_entrance_r_with_white_input.txt/interior-1 | 2,376 | – | – | – |
| transitions/transition_entrance_r_with_white_input.txt/interior-2 | 1,728 | – | – | – |
| transitions/transition_exit.txt/interior-1 | 1,543 | 1 | – | – |
| transitions/transition_exit.txt/interior-2 | 1,533 | 1 | – | – |
| transitions/transition_exit_l.txt/interior-1 | 3,654 | 1 | – | 3 |
| transitions/transition_exit_l_with_white_input.txt/interior-1 | 216 | – | – | – |
| transitions/transition_exit_r.txt/interior-1 | 4,281 | 4 | 51 | 21 |
| transitions/transition_exit_r_with_white_input.txt/interior-1 | 864 | 1 | – | – |
| transitions/transition_exit_r_with_white_input.txt/interior-2 | 864 | – | – | – |
| transitions/transition_exit_start_with_white_input.txt/interior-1 | 216 | – | – | – |

## Provenance and limits

The earlier eight-turn and remote-pressure campaigns used Node.js v22.14.0 and a working tree based on commit `a99c7e755516486d955972a4909c195da098b0c5`. The builder input SHA-256 is `a27740212a042cdc97379b27de7e96553e6dc3dfc2fb4a5e1520aaacfaf143d3`, the physical game library is `b94e3cbdfdb56d97977ba114075aba8d94589fc2fa300acd55a4b79a80d6c1a8`, and the conditional-release seed inventory is `311895d2bd2a0a1b3794d42f00898a56ae51fdf4fe9163943064648cc5655b08`. Their two probe runtimes are `89c0e5b6b9ca4ff7dfe412b2b25bf6696ecd9e8ddc33630226ea2fa851c0651b` (remote) and `5f643cd23ba5368d3392bd21933c48eb27c7b408808b41832deac4253c7e0cd7` (release). The inventories below identify the full per-game traces.

The eight-turn release inventory, the 94 end-to-end pocket representatives and the full BLACK-input, transition entrance/exit and clock release families all use the final release runtime. The 31 pawn-priority representatives and their wait controls used `4b36adbc0feeaeb9563202ead0e7e651f632fab49a40256e7dd5623f17eed763`. The separate retest of the 46 original failures used `6f077216bf468db160b8f0cfe267e5e4a308f6e3cfd578330d1e7864e89ded99`. The supplemental register, contact and whole-board summaries record their own inputs and runner versions.

| Ignored local evidence | SHA-256 |
| --- | --- |
| `audit-results/victory-march/halt-clock/56ba758d76adbadc00c82181c9d2a69c28fde8cdb6537aa97bd9d5bde6a2877c.json` | 56ba758d76adbadc00c82181c9d2a69c28fde8cdb6537aa97bd9d5bde6a2877c |
| `audit-results/victory-march/halt-clock/cd6cb3361b71e01a5c5db1bc419f332c7ef3212effd5677868b9ad5a78bc1790.json` | cd6cb3361b71e01a5c5db1bc419f332c7ef3212effd5677868b9ad5a78bc1790 |
| `audit-results/victory-march/counterplay/releases/b2615debd9086a2838735b63542eab8c1f485fa3d5ba6520a72f8d10428d34d1.json` | b2615debd9086a2838735b63542eab8c1f485fa3d5ba6520a72f8d10428d34d1 |
| `audit-results/victory-march/counterplay/releases/e0a2d8ca8d621d66f5b5a464d140a5feb12a1c48fca22f3a2c6ea026c0443d89.json` | e0a2d8ca8d621d66f5b5a464d140a5feb12a1c48fca22f3a2c6ea026c0443d89 |
| `audit-results/victory-march/counterplay/releases/ed8154295cd9c20a8d94db518741d5a074dddd27c14584626f698a33e3604680.json` | ed8154295cd9c20a8d94db518741d5a074dddd27c14584626f698a33e3604680 |
| `audit-results/victory-march/pressure/89c0e5b6b9ca4ff7dfe412b2b25bf6696ecd9e8ddc33630226ea2fa851c0651b/index.sha256` | 8f09b9cdf8bbbb2439b907a2906173e4ee9f1b79174a26a4d1334ca0d2934f5e |
| `audit-results/march-stress-local/final-integrated-summary.json` | b1802fd8c0faaa768c98db7d16e0f3de52b49c42ddedddd89c44821f166932f1 |
| `audit-results/march-stress-local/post-clock-summary.json` | e4b40f7998be9fb8be395fff3a441d2074a51b6e07e6b78379f397e4d9b099da |
| `audit-results/march-stress-local/pocket-terminal-complete.json` | ec9c3f702738b6cdfbc3fd44fb8445596eb8ab576189951d347491e32677a05c |
| `audit-results/victory-march/global-stress/final-release-families.json` | 78841fc2fadc11b616199b5ae3d5b4bbdfd744a4638a91e8b1396c460a5d82d4 |
| `audit-results/march-stress-local/black-input-comparison.json` | 6f2ff5d9e844f7b2d8b3dce4289d6f606e22586dc38929ceec6f9ee38370becb |
| `audit-results/march-stress-local/pocket-terminal-final.json` | f96887af7ea0cb648a78f630dcbeaa21ae53cbc3a5c54ce6482be26f276d4546 |
| `audit-results/march-stress-local/continuous-repaired.json` | 4721680619335842cb34034451883cb24e23f1035c36e77ba6a834844d7037c5 |
| `audit-results/march-stress-local/clock-fixes-full-pressure.json` | 7b5434e15340d76f7e7d1b9f2babc6270ffd5b72ac4db8a24751a381b7299d52 |
| `audit-results/march-stress-register-final/summary.json` | 03e92aa13f737d23c6fc6b46c7e04442af74d0b4ca6fa062ded94b0106253e88 |
| `audit-results/march-stress-endgames-final/summary.json` | 72d83bdbf91545d3b18a5d624202bf5412cb9b4bd8e9b151be9e61342f729138 |
| `audit-results/march-continuous-pressure-final/summary.json` | d77839d274cb048edc6f4b2cb8e192b031f3215971c2aa8fe04c0a4815ce276c |
| `audit-results/victory-march/global-stress/baseline-summary.json` | e94a62d4f260caf2cc9919753c2dfb2a0cbf496bceb1fc0ef61ec83cf84ec7db |
| `audit-results/victory-march/global-stress/recovery-final.jsonl` | 0d8b4031e1a84652b078a309edc4bd5982c3c7065241d371f6ce60891ffaf7f7 |

The conditional, remote and from-start probes run from a fresh checkout. The supplemental runners write their traces beside the script. To reproduce their campaigns using the local archive, copy the runner from each of the three directories listed below under `audit-results/` to an empty directory of the same name under `.tmp/`. Run these PowerShell commands from the repository root. [Counterplay commands](march-counterplay.md)

```powershell
node .tmp/march-stress-endgames-final/play.mjs (0..23)
node .tmp/march-stress-register-final/run.mjs 0 1
node .tmp/march-continuous-pressure-final/play.mjs 0 2 4 5 9 15 21
```

Only selected continuations were expanded. The results establish what the programmed strategy did in those games. Unexamined moves in component interiors, other exterior register placements and longer continuations remain outside these bounds.

## Sustained attacks from conditional releases

The longer pawn-priority probe gives captures of a king or queen highest priority, then favours local pawn moves over captures by other actors. It selects one physical move at each turn from the pockets near White's current move, using a physical wait when the local inventory is empty. Its 102 starting positions include one representative for each original pocket and each uncommitted setup listed in the release inventory above.

With the 92-ply reset target, all 102 games reached king capture within 100 challenging turns and 220 subsequent waits. They used 21,324 actual plies, including 3,419 local Black challenges. The longest continuation took 478 plies. The WHITE-input exit was the only representative to reach the threshold. White reset from 93 to zero. The exploratory run had stopped in two transition exits and two BLACK-input releases. The repaired BLACK-input lines reached the king after 322 plies from the Interior 5 release and 382 from the uncommitted release.

Two transition-exit games stopped after a traveller captured both flank pawns but still occupied the sixth rank of the lock. A later activation gave the newest band the march. Its queens had no safe passage through the traveller. White now checks whether that queen can move along a verified route to a lock closer to HALT. At (331,48) she moved to (329,48) and then to (301,76). A queen from the latest band could then pass through the opening. The two games reached physical king capture 216 and 408 plies after release. [Original pockets, Black moves and physical regression](../test/march/routes/march-transition-recovery.js)

The longer probe covered all 15 ordinary transition-exit releases and all 15 WHITE-input transition-exit releases. Each family had eight starts in Interior 1 and seven in Interior 2. All 30 games reached a king within 100 pawn-priority turns plus 220 waiting turns per game. The ordinary template used 2,050 actual plies with a maximum quiet clock of 27. Repeating all 15 WHITE-input exits with the 92-ply target took 2,246 plies. Only setup 2 in Interior 1 changed. Black brought the clock to 93 and White reset it immediately. The other 14 games retained every physical move and clock value. [Release evidence](audit-storage.md#longer-conditional-release-probes)

The mirrored WHITE-input entrances exposed five more stops in Interior 2. In four games a native queen that had first left her wall by capturing a bishop still needed to help after clearing the lock at (331,48). Following her physical history let her continue from (301,76) and capture the pawns in the next lock. In the fifth game two lower locks shared a rank, with an open raised lock between them. White could reach the next lower lock by bending through rank 76. All 36 releases in the two templates reached the king. Right-hand setups 5 and 6 took 232 and 214 plies. Left-hand setups 5, 6 and 7 took 196, 192 and 308. Repeating all 18 left-hand releases with the 92-ply target changed a single game in Interior 1. White reset on the first available turn at 93 and still won in 294 plies. [Source inventories and witnesses](audit-storage.md#eighteen-additional-release-templates)

The independent JZ campaign ran all 176 release starts with capture priority for 32 Black turns and up to 220 physical waits. All reached king capture in a combined 65,672 plies. The starts comprised 20, 20, 12, 12, 28, 12, 10 and 10 games from Interiors 1 through 8 respectively, plus 52 uncommitted setups. In the longest game, the Interior 1 release from setup 26, Black bishops from Interiors 4 and 5 each captured a White pawn. White captured the king after 412 plies, with a maximum quiet clock of 71. These are conditional release positions. The bounds leave other combinations of local and remote Black moves open. [Physical traces and limits](audit-storage.md#longer-conditional-release-probes)

## Does clock pressure displace an existing capture or pawn move?

The probe replayed 69 physical games on 15 reviewer positions. After native activation, it sampled the first White move in each recorded role, stage, piece and capture class, plus the first quiet White move per game. It counted matching physical histories once per collection. The six collections supplied 700 comparisons and 631 distinct physical prefixes. For each comparison, the live strategy chose a reply at the actual clock, then played a separate one-ply fork at each of 91, 92, 93, 98 and 99. Only the incoming clock was changed.

| Collection | Games with an activation | Compared positions | Ordinary captures | Ordinary pawn pushes | Ordinary quiet moves |
| --- | ---: | ---: | ---: | ---: | ---: |
| Standard | 29 | 305 | 201 | 75 | 29 |
| Register raids | 7 | 79 | 44 | 28 | 7 |
| Opening sacrifices | 11 | 116 | 81 | 30 | 5 |
| Varied blocks | 4 | 46 | 31 | 12 | 3 |
| Small JZDEC gate | 2 | 13 | 6 | 5 | 2 |
| Four-state, HALT clock and crossing rook | 16 | 141 | 100 | 30 | 11 |

At 91, White made the same physical move on all 700 boards. At each higher clock, all 463 ordinary captures and 180 ordinary pawn pushes retained their original piece, origin and destination, resetting the clock to zero. These included captures of 283 pawns, 61 queens, 61 kings, 54 bishops and four rooks. White replaced all 57 quiet moves with safe resets at each due clock. Across the 2,800 due replies Black never had an immediate king capture, and White never captured on a fixed restriction or took an originally unsafe exposed register. These are one-ply counterfactual clock checks. The longer physical runs above measure the effect on play to the king.

The final defender-order change applies when an original register remains on the square where it captured a non-state White queen. Screening all 700 positions found 29 such cases, including 18 standard, six raid and five sacrifice positions. Repeating all 29 ordinary decisions and 145 clock forks preserved every physical choice. The other 671 positions lacked a standing interception.

Separate competing-capture regressions give White a reachable king or an original register alongside an ordinary capture. They also offer a register on a fixed pawn-recapture restriction. White keeps the required higher-priority win or safe register, leaves the forbidden target alone and can answer a shielding bishop after a reset. [Priority and restriction tests](../test/march/safety/victory-march-safety.js) · [HALT shield tests](../test/march/clock/march-halt-clock-shield.js) · [Probe commands and evidence](audit-storage.md#ordinary-moves-under-clock-pressure)

One recorded ordinary-clock move differs from today's live choice. The Small JZDEC gate replay leaves the side wall on ply 13, while the current responder shifts its vacancy. Both lines preserve the actual gate-pawn sacrifice and escort recapture on plies 96 and 97, then reach the same original bishop-lock pawn. [Recorded and current gate witnesses](audit-storage.md#march-evidence)

## Pressure at the HALT clock and in its chamber

On the clocked four-state machine, Black can move the chamber rook or king while White is still approaching the clock. The joint probe offers every legal move by an original actor in either component, plus the programmed physical wait. Four seeded policies favour the chamber, favour the clock, alternate between the two or give each equal weight. All favour material captures and reduce the priority of repeated moves. The clock-only control favours queen captures and switching the bishops, with the king shuttling for outside waits. Each seed plays one continuation from the physical capture of a flank pawn in the lock above HALT.

| Deviation and Black policy | Seeds | White-turn limit | King captures after the lower exit | Earlier king captures | Actual plies | Highest quiet clock |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Ply 189, clock | 5005–5064 | 125 | 60 | 0 | 2,058 | 17 |
| Ply 493, clock | 3751–3810 | 125 | 60 | 0 | 1,896 | 17 |
| Ply 189, clock and chamber | 1001–1036 | 120 | 0 | 36 | 470 | 10 |
| Ply 493, clock and chamber | 4001–4036 | 120 | 5 | 31 | 592 | 13 |

| Deviation and Black policy | Black moves from clock Interior 1 | Interior 2 | Interior 3 | HALT Interior 1 |
| --- | ---: | ---: | ---: | ---: |
| Ply 189, clock | 251 | 246 | 312 | 220 |
| Ply 493, clock | 260 | 201 | 286 | 201 |
| Ply 189, clock and chamber | 55 | 49 | 48 | 83 |
| Ply 493, clock and chamber | 61 | 62 | 65 | 108 |

At ply 189, seed 1010, Black brings the HALT rook down, pushes a clock pawn and walks the king from (25,18) to (25,17). White's pawn on (26,16) captures it immediately. The former route checker treated an earlier quiet queen move as a reason to require the full five-mark exit. It incorrectly rejected 49 of the joint games. The checker now records terminal captures before the exit and retains any prior clearance or premature-exit error. The remaining 125 games traversed all five marks and the bottom pipe. [Physical regression](../test/march/clock/march-halt-clock-paths.js) · [Seeded probes and evidence](audit-storage.md#seeded-clock-and-chamber-defense)

At ply 189, a further defender examined 143 actual Black/White replies on 16 Black turns. After a fixed two-move lower-gate opening, it selected the candidate that delayed White most by its clock, exchange and gate criteria. White captured the king. At ply 493, the two-gate probe followed five first replies at the two breaches and played 20 different continuations to king capture in 419 White turns in total, with a maximum of 42 per branch. Both probes allowed 100 White turns per continuation. [Probe commands and evidence](audit-storage.md#seeded-clock-and-chamber-defense)

## Repeated moves by one local Black actor

Black can keep moving a distant bishop after White leaves its component. In the repeating INC game, a bishop from Interior 2 of the INC bottom captured a pawn at (133,−1003) while White's earlier queen waited inside the transition area. Its guardian recaptured and activated a new band. The new pair left through the bottom and one queen captured a register at (−220,−1021). White then stopped because the roof section had already been used. The previous visitor at (4,82) still had a safe capture of the original lock pawn at (21,65). When the latest band has exhausted its route on a kingless machine, White now checks the actual pawn captures of travellers already inside. It checks pawn identity, attacks on the queen and the existing march restrictions. This branch now reaches the milestone on White's 28th move after the root. [Physical regression](../test/march/routes/march-transition-recovery.js)

Each seed selects one move per challenged turn. At the root and after each nonterminal White reply, Black checks whether any piece on the board can physically take a White king. For local play Black prioritizes captures of a queen, then follows its previous actor even if White has left the component. When that actor has no move, another actor from the same original pocket has priority. New destinations take priority over revisits. Even seeds then prefer quiet moves and odd seeds prefer captures. The probe considers actors near White's last move and in the latest activation as well as the last Black actor's placement. It uses a physical wait when those components offer no local move and throughout the tail. The checker verifies actual plies, march restrictions, available traveller captures of register queens and final captures. The table gives consecutive challenge and wait budgets in Black turns.

| Gallery game | Starting plies | Challenges + waits | Seeds per start | King | Lock pawn | Local Black moves | Actual plies | Highest quiet clock |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| BLACK-input bypass | 111, 255 | 48 + 190 | 4 | 8 | 0 | 144 | 1,126 | 36 |
| Collatz 20, JZ entry | 161, 365, 405 | 48 + 215 | 4 | 12 | 0 | 282 | 1,962 | 71 |
| JZDEC bottom | 119, 173 | 48 + 140 | 4 | 8 | 0 | 158 | 404 | 15 |
| Repeating INC, crossing | 155, 175, 181 | 40 + 130 | 8 | 0 | 24 | 253 | 1,538 | 25 |
| Nice 5, roof | 163, 239 | 48 + 170 | 4 | 8 | 0 | 110 | 936 | 29 |
| Number 9, register | 151, 221, 299 | 48 + 175 | 4 | 12 | 0 | 191 | 1,652 | 71 |
| Two HALTs, right | 149, 177 | 48 + 140 | 4 | 8 | 0 | 100 | 226 | 15 |
| Unclocked exit | 91, 99 | 48 + 130 | 4 | 8 | 0 | 50 | 112 | 5 |
| **Total** | **19 roots** | | | **64** | **24** | **1,288** | **7,956** | **71** |

All 88 seeds reached their assigned physical endpoint, with 83 distinct root-and-move sequences. White kept its kings safe from immediate capture on all 3,978 Black turns. The 21,334 candidate instances included 20,340 legal local moves and 994 fallback waits. Black made 2,690 physical waits across the challenge and tail turns. Of its 1,288 local moves, 209 were captures, including 51 pawn captures of White queens. One actor moved on 24 consecutive Black turns. These lines stayed below the 92-ply reset threshold. Other available moves and arbitrary register deployments remain outside this sample. [Clock-fork probes](march-counterplay.md#counterplay-on-the-turn-a-reset-comes-due)

After the upper-wall routing correction, a scan of all 88 histories found 552 original band activations across the gallery prefixes and continuations. Neither perimeter wall-hole template activated. All 12 histories with an upper-wall departure elsewhere came from the three Collatz 20 roots. Replaying them reproduced the same candidates, moves and clocks over 1,962 plies and all 12 king captures. [Scan and replay evidence](audit-storage.md#repeated-local-actor-probes)

The entries below give eligible local moves, selected moves and captures for each original pocket, in that order. Multiple placements of the same template are combined.

| Component | Interior 1 | Interior 2 | Interior 3 | Interior 4 | Interior 5 | Interior 6 | Interior 7 | Interior 8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Bishop lock | 377/139/0 | | | | | | | |
| Fifty-move-rule gate | 2,562/181/28 | 2,058/80/22 | 2,754/94/18 | | | | | |
| HALT state top | 263/68/0 | | | | | | | |
| INC state bottom | 2,008/211/45 | 1,928/209/35 | | | | | | |
| BLACK-input state bottom | 379/35/4 | 407/23/4 | 463/27/8 | | | | | |
| Right transition entrance | 178/14/2 | | | | | | | |
| Right transition exit | 285/60/13 | | | | | | | |
| JZ | 650/24/4 | 486/13/3 | 928/20/5 | 508/15/3 | 2,520/54/5 | 969/13/3 | 198/4/4 | 138/2/2 |
| JZDEC state middle | 48/0/0 | 41/2/1 | 48/0/0 | 48/0/0 | 48/0/0 | 48/0/0 | | |

In the nine-state Number game from ply 151, seed 22, Black pawns in the two INC-bottom pockets took White queens on (667,−6322) and (579,−6322). White captured the king after 228 plies. From ply 161 in the Collatz JZ entry, a pawn in Interior 3 took a queen on (4737,−5316) and the game reached king capture after 438 plies. With two HALT chambers, seed 23 from ply 149 walked the right chamber's king to (113,17), where White took it immediately. [Full traces and replay commands](audit-storage.md#repeated-local-actor-probes)

## Escort routes under sustained attacks

The three attack policies played 345 games from 16 recorded march lines. White captured a Black king in 256 games and an original bishop-lock pawn in all 89 kingless games. Black took 204 White queens. The longest continuation lasted 406 plies and the highest quiet clock was 71. None reached its move limit. [Escort rules at gate boundaries](victory-march.md#escort-routes-at-gate-boundaries)

Black pursued the same original actor across turns, followed a surviving piece from its pocket, or prepared one register to support another's capture. The lookahead policy tried candidate attacks against the live White responder before choosing its next move. Each game included immediate physical king captures anywhere on the board, the confinement checks after each actual ply and a physical waiting continuation. [Reproduction and source fingerprints](audit-storage.md#escort-routes-under-sustained-attacks)

| Gallery game or author transcript | Local pursuit | Register lookahead | Two-register preparations | King captures | Kingless milestones | Played plies |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `black-input-bypass` | 16 | 1 | 27 | 44 | 0 | 7,492 |
| `clock-gate` | 0 | 0 | 32 | 32 | 0 | 2,940 |
| `collatz-13-exterior` | 0 | 0 | 27 | 27 | 0 | 4,212 |
| `collatz-20-jz-branch` | 16 | 1 | 0 | 17 | 0 | 4,792 |
| `jz-bypass` | 0 | 1 | 0 | 1 | 0 | 214 |
| `kingless-crossing` | 16 | 1 | 28 | 0 | 45 | 5,668 |
| `nice-5-logic` | 0 | 0 | 7 | 7 | 0 | 1,036 |
| `number-9-register` | 24 | 1 | 0 | 25 | 0 | 4,602 |
| `pair-exchange` | 0 | 1 | 0 | 1 | 0 | 84 |
| `register-raid` | 0 | 1 | 0 | 1 | 0 | 94 |
| `repeated-raids` | 0 | 1 | 0 | 1 | 0 | 62 |
| `reported-four-state-clock` | 24 | 1 | 22 | 47 | 0 | 8,986 |
| `reported-jzdec` | 24 | 1 | 19 | 0 | 44 | 5,092 |
| `three-register-lower` | 0 | 1 | 0 | 1 | 0 | 162 |
| `two-halts-left` | 0 | 1 | 27 | 28 | 0 | 3,848 |
| `two-halts-right` | 24 | 0 | 0 | 24 | 0 | 1,180 |
| **Total** | 144 | 12 | 189 | 256 | 89 | 50,464 |

At 10,505 attacking turns the continuation policy picked one of 125,961 candidate instances counted across the games. Its waits filled the remaining 14,727 Black turns. The 12 lookahead games played 1,984 additional Black/White preview pairs. 1,970 were open at the one-turn cutoff and 14 reached king capture. Across the completed games, 344 root-and-move sequences were distinct. Other replies, later continuations from unselected previews and arbitrary exterior moves remain open.

On the four-state clocked machine from ply 153, seed 304, Black's Interior 2 bishop took a White queen at `(444,-2269)`. An Interior 5 pawn took another at `(511,-2242)`. White captured the king at `(25,19)` after 248 plies. From ply 119 of the kingless crossing the lookahead registers took three White queens. White captured the original lock pawn on `(21,65)` after 90 plies.

The played games stayed below the clock-reset threshold. A separate replay of 459 positions from 47 gallery records tested the live response at 91, 92, 93, 98 and 99 quiet halfmoves. At 91, White continued quietly in 42 positions. At each of the four higher settings, White captured 42 kings and 27 registers and made 390 other resets. All 2,295 responses were available and passed the probe's clock and priority checks. [Clock inputs and full evidence](audit-storage.md#escort-routes-under-sustained-attacks)

Each entry below gives eligible local moves, played local moves and played local captures, summed across placements of the same original pocket. The second column lists pockets in numerical order. Additional one-turn lookahead previews are excluded from these counts.

| Component | Eligible / played / captures for Interior 1 onward |
| --- | --- |
| `misc/black_input_state_middle.txt` | 284/6/2 · 284/6/2 |
| `misc/inc_state_middle.txt` | 2,194/84/14 · 1,767/107/15 · 1,668/104/16 · 2,242/115/16 |
| `misc/jzdec_state_middle.txt` | 1,222/46/8 · 1,214/56/8 · 1,132/54/8 · 1,760/23/5 · 1,282/35/6 · 1,225/35/6 |
| `misc/pipe_r_leak.txt` | 1/1/1 |
| `state_caps/black_input_state_bottom.txt` | 1,221/51/8 · 1,136/58/8 · 952/44/14 |
| `state_caps/black_input_state_top.txt` | 839/52/8 · 738/40/6 · 856/59/8 · 798/43/8 |
| `state_caps/halt_state_top.txt` | 205/67/0 |
| `state_caps/inc_state_bottom.txt` | 2,358/256/52 · 2,451/177/24 |
| `state_caps/jzdec_state_bottom.txt` | 12,867/321/74 · 10,558/287/58 · 12,206/290/48 · 12,273/258/46 · 13,088/266/42 · 9,543/301/61 |
| `transitions/bishop_lock.txt` | 1,030/393/0 |
| `transitions/fifty_move_rule_gate.txt` | 5,109/123/22 · 5,004/77/22 · 4,657/112/13 |
| `transitions/transition_exit_r.txt` | 428/76/18 |

For the original registers the corresponding totals were R1 1,590/294/224, R2 1,854/348/301, R3 2,387/369/289. Unlisted pockets supplied zero candidates in these games.
