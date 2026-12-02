# Sustained play after White offers the state queen

The ten-preset campaign replayed 2,203 accepted sacrifices. Black made
35,121 physical replies to 35,154 subsequent White moves. Four games reached
an actual fifty-move draw and 33 stopped for manual play. The other 3,483
lines reached the search horizon. After every nonterminal Black reply the
probe checked whether White could immediately capture a Black king. No such
capture occurred on the stock boards.

| Preset | Sacrifices | Lines | White decisions | Black replies | Draws | Manual |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Small INC | 220 | 258 | 2,580 | 2,580 | 0 | 0 |
| Small JZDEC | 235 | 272 | 2,720 | 2,720 | 0 | 0 |
| Small BLACK I/O | 191 | 230 | 2,010 | 1,977 | 0 | 33 |
| Small WHITE I/O | 220 | 258 | 2,580 | 2,580 | 0 | 0 |
| Four-state, clock off | 258 | 326 | 3,302 | 3,302 | 0 | 0 |
| Four-state, clock on | 204 | 449 | 4,530 | 4,530 | 1 | 0 |
| Collatz True | 231 | 499 | 5,030 | 5,030 | 1 | 0 |
| Collatz False | 189 | 241 | 2,452 | 2,452 | 0 | 0 |
| Universal | 235 | 508 | 5,120 | 5,120 | 1 | 0 |
| Halting Game Simulator | 220 | 479 | 4,830 | 4,830 | 1 | 0 |
| **Total** | **2,203** | **3,520** | **35,154** | **35,121** | **4** | **33** |

Each sacrifice supplied every legal first move among the recorded certificate
children, its pipe handoff, the three pawn files below each sacrifice
departure, landing and Black capturer's departure, the outside clock pawn,
and vertical shuttles within an original White king's waiting cell. White
then mixed local moves with pairs of waits for up to ten rounds per line.
The local candidate files also followed the last participating pawn.
The recorded choices were 18,484 king shuttles, 13,710 outside clock-pawn
moves, 2,927 local pawn moves and 33 signed moves. The first root on each
preset with an available king shuttle supplied a second schedule of up to
52 king shuttles. All four draws occurred on Black's 50th reply. In the
unclocked four-state and Collatz False runs, both players completed 52
rounds and the halfmove count reached 104. Other later continuations,
including unsampled White choices, remain open. Undo restored the complete
physical position after every line.

## Small BLACK before, during and after an input

Three input profiles used value 0 with residue 0, value 7 with residue 17,
and value 1,000,000,000,000 with residue 39. In each, 16 recorded positions
spanned two visits to the input block. Black's original R1 occupied its home
diagonal, the input diagonal S, or the guard square X. On every legal queen
ray, White considered distances 1, 3, 8 and 21 and the last two finite
squares. Each first deviation with a physical Black reply and a surviving
state queen supplied a second such inventory. Prefixes before the numerical
choice recur across the three profiles.

Each profile produced the same counts in this table. The ply identifies
the recorded position before White's first choice. Counts combine first
deviations and their second White choices.

| Recorded ply | White deviations | Physical Black replies | Accepted sacrifices | Manual |
| --- | ---: | ---: | ---: | ---: |
| 24 | 121 | 121 | 21 | 0 |
| 26 | 147 | 147 | 11 | 0 |
| 28 | 120 | 37 | 22 | 83 |
| 30 | 164 | 47 | 20 | 117 |
| 32 | 112 | 43 | 25 | 69 |
| 34 | 121 | 61 | 24 | 60 |
| 36 | 127 | 47 | 35 | 80 |
| 38 | 103 | 103 | 29 | 0 |
| 40 | 177 | 177 | 22 | 0 |
| 62 | 236 | 236 | 64 | 0 |
| 64 | 222 | 222 | 30 | 0 |
| 126 | 147 | 147 | 11 | 0 |
| 128 | 120 | 37 | 22 | 83 |
| 136 | 127 | 47 | 35 | 80 |
| 138 | 103 | 103 | 29 | 0 |
| 164 | 222 | 222 | 30 | 0 |
| **Per profile** | **2,369** | **1,797** | **430** | **572** |

The 430 sacrifices per profile then supplied 583 longer lines, 3,313 White
moves, 3,028 physical Black replies and 285 manual stops. Of these stops,
278 left R1 on X at (122, −70). S's value-zero rank is −940, with forty
ranks per value toward decreasing ranks. X lies 870 ranks before that first
value. In the remaining seven cases R1 had taken the state queen on
(122, −38), off all the eligible waiting diagonals. In one such line the
White queen took the critical pawn from (115, −45), R1 recaptured from X,
and White pushed the clock pawn from (202, 163) to (202, 164). The forward
lock was closed and this machine has no king to shuttle. The 298 other
post-sacrifice lines per profile reached ten rounds. All 33 manual stops
in the stock campaign had R1 on X.

## Black king safety

An edited two-HALT example exposed an unsafe wait. The forward lock was
already closed. The first king could move from (25,19) to (25,18), where
a White knight on (27,19) could capture it. A king in the other chamber could
move safely. The responder now tests every surviving king on the board after
the proposed wait. It tries other permitted enclosed steps in order. When
an active certificate still has a continuation, it also tests each eligible
wait against that continuation. A bishop-lock wait must leave the kings safe
as well. Guarding both chambers produces a manual stop. At 99 quiet halfmoves
the same position admits the immediate terminal draw.
[Physical regressions](../test/strategy/black/machine-strategy.js)

## Capture locations

The counts below refer to the original component and interior containing
the sacrifice square. A square on a component wall can fall outside every
interior. Entries give sacrifices, lines and subsequent White decisions
in that order. Unlisted components and interiors supplied zero.

### Ten presets

| Component | Interior (sacrifices / lines / White decisions) |
| --- | --- |
| `black_input_state_middle` | 2 (4/10/100) |
| `inc_state_middle` | 1 (21/26/260), 2 (14/20/200), 3 (63/99/990), 4 (21/24/240) |
| `jzdec_state_middle` | 2 (4/8/80), 4 (2/2/20) |
| `black_input_gate` | 1 (38/63/630), 3 (44/78/686), 4 (38/63/434), outside (3/3/30) |
| `gate_bottom_to_top` | 1 (6/14/140), 2 (36/60/600) |
| `jz` | 1 (29/62/620), 2 (46/87/870), 3 (10/15/150), 4 (8/15/150), 5 (48/64/640), 6 (5/7/70), 7 (21/30/300), outside (2/2/20) |
| `black_input_state_bottom` | 2 (4/10/100), 3 (48/72/720) |
| `black_input_state_top` | 1 (86/150/1,500), 2 (28/54/540), 3 (12/16/160), 4 (10/20/200) |
| `inc_state_bottom` | 1 (244/374/3,740), 2 (46/58/580) |
| `inc_state_top` | 1 (147/245/2,450), 2 (47/85/850), 3 (2/4/40), 4 (9/10/100), 5 (50/69/732) |
| `jzdec_state_bottom` | 1 (75/82/820), 2 (14/19/190), 3 (124/190/1,900), 4 (4/10/100), 5 (48/72/720) |
| `jzdec_state_top` | 1 (21/47/470), 2 (44/92/920), 3 (84/146/1,460), 5 (31/67/670), 6 (29/43/472) |
| `bishop_lock` | outside (14/18/180) |
| `fifty_move_rule_gate` | 1 (57/123/1,230) |
| `fifty_move_rule_gate_start` | 1 (159/229/2,450), 2 (24/36/360), 3 (232/372/3,720) |
| `transition_entrance_r_with_white_input` | 1 (24/29/290), outside (4/4/40) |
| `transition_exit_l` | 1 (19/22/220) |

### Three Small BLACK input profiles combined

| Component | Interior (sacrifices / lines / White decisions) |
| --- | --- |
| `black_input_gate` | 2 (51/78/780), 3 (336/528/1,518), 4 (117/156/180), 5 (75/90/900), 7 (171/321/1,323), outside (168/168/1,158) |
| `black_input_state_bottom` | 1 (372/408/4,080) |

[Full evidence, runtime hashes and reproduction](audit-storage.md#longer-white-continuations-and-black-input-waits)
