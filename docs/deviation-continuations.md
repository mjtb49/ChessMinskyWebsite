# White moves after a sacrifice and Black play across transition interiors

## Physical White deviations after losing the state queen

The December 2 follow-up replayed all 2,203 accepted sacrifices from the
[ten-preset departure campaign](white-deviations.md#physical-checks-across-the-ten-presets).
After the physical Black capture, White tried every first signed continuation,
every legal pawn move from the three files immediately below the state queen's
departure, its landing or the Black capturer's departure, an outside clock-pawn
push and the vertical steps of each original White king. After an available
king or clock wait, the local pawn moves were generated again on the resulting
board. Each sibling started from the same position using Undo.

The [longer follow-up](sacrifice-waits.md) played up to ten rounds from
each selected first move, with a second 52-round schedule for king shuttles.
It also revisited the Small BLACK stops on both sides of the numerical input.

| Preset | Sacrifices | White decisions | Including local moves tried after a wait | Physical Black replies | Manual |
| --- | ---: | ---: | ---: | ---: | ---: |
| Small INC | 220 | 296 | 38 | 296 | 0 |
| Small JZDEC | 235 | 309 | 37 | 309 | 0 |
| Small BLACK I/O | 191 | 263 | 33 | 235 | 28 |
| Small WHITE I/O | 220 | 296 | 38 | 296 | 0 |
| Four-state, clock off | 258 | 392 | 67 | 392 | 0 |
| Four-state, clock on | 204 | 528 | 80 | 528 | 0 |
| Collatz True | 231 | 570 | 72 | 570 | 0 |
| Collatz False | 189 | 291 | 51 | 291 | 0 |
| Universal | 235 | 581 | 74 | 581 | 0 |
| Halting Game Simulator | 220 | 554 | 76 | 554 | 0 |
| **Total** | **2,203** | **4,080** | **566** | **4,052** | **28** |

The 4,080 decisions comprised 1,756 clock pushes, 1,337 king shuttles, 969
locally generated pawn moves and 18 explicitly signed branch moves. No played
reply left a Black king open to an immediate capture. All 28 manual cases
occurred in Small BLACK I/O with R1 unable to make a permitted same-value
wait. Twenty followed a clock push and eight followed a local pawn move. For
example, the pawn on (102,−60) could advance to (102,−59) after the recapture.
The sampled continuations end with Black's reply to the first local move or
with the reply after an inserted wait. They leave later positions open.

On the unclocked four-state preset after 80 recorded plies, White offered
the queen from (770,96) on (770,75). Black took it with the pawn on (769,76).
White then shuffled her king. Closing the forward lock immediately spent
the bishop move from (771,73) to (770,72) that Black needed after White's
next pawn capture. Black now waits with the enclosed king, plays the bishop
move when due, and completes the three subsequent pawn recaptures and final
White advance. In three Collatz False branches, a Black pawn accepting the
queen occupied the lock square (1650,44). An enclosed king wait is also
available there. The responder verifies each outstanding signed branch on
the board after its proposed wait. An incompatible pawn capture in an
edited position produces a manual stop when no wait preserves the continuation.

Two further regressions free one original JZ pawn on an edited board. After
either the JA or JB register captures the state queen, the signed pawn can
advance and Black supplies a physical wait. Removing its annotation produces
the prescribed manual stop. [JZ tests](../test/strategy/black/redesign-jz-recapture.js)

## Additional joint Black deviations

All original local Black actors in each arrangement could move on consecutive
turns, including actors from other pockets. Each arrangement also admitted
abstract Black passes. The finite board extended two squares past the
supplied geometry. The ordinary limits were 256 plies, 1,024 continuation
positions, 20,000 continuation edges and 25,000 queued positions per
arrangement. Register incursions use the separate register audit.

| Component | Arrangements | Initial choices | Black turns | White replies | Pending positions | Deepest Black turn |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Bottom-to-top gate | 3 | 45 | 31,179 | 6,524 | 2,369 | 16 |
| Bishop lock | 1 | 3 | 7 | 0 | 0 | 2 |
| Diagonal transition crossing | 1 | 5 | 73 | 22 | 0 | 7 |
| Diagonal merger, left | 2 | 13 | 910 | 211 | 0 | 11 |
| Diagonal merger, right | 2 | 13 | 940 | 211 | 0 | 11 |
| Transition entrance, left and right (each) | 2 | 17 | 458 | 66 | 0 | 8 |
| Transition exit, left and right (each) | 2 | 11 | 296 | 70 | 0 | 6 |
| WHITE-input exit, left and START (each) | 2 | 11 | 296 | 70 | 0 | 6 |
| Ordinary exit, plain WHITE-input exit and right WHITE-input exit (each) | 3 | 33 | 22,235 | 6,017 | 697 | 15 |
| START exit | 1 | 1 | 1 | 0 | 0 | 1 |
| **Total, 15 components** | **31** | **257** | **101,915** | **25,431** | **4,460** | **16** |

All 257 initial choices were tested. There were 13,299 abstract passes,
5,213 deferred gate-guard outcomes, zero dropped positions and zero actual-ply
failures. The three bottom-to-top arrangements had 816, 803 and 750 queued
positions. Each of the other three unfinished exits had 222, 232 and 243
queued positions. The remaining eleven components closed under the model.

In the diagonal crossing, the Black rook took the pawn on (22,24) from
(22,23) and White's queen on (22,25) recaptured. In the left diagonal merger,
Black's pawn push from (24,16) to (24,15) weakened the gate guard and White
had no immediate obligation. The local example coordinates are template-local.
[Reproduction and archived evidence](audit-storage.md#post-sacrifice-continuations-and-additional-joint-searches)

## Alternating local attackers in the input, clock and JZ blocks

The five additional joint-interior searches tried every initial move and
abstract pass in 36 setups. All original local attackers could move on
successive turns. The search checked both players' actual moves using the
local confinement and immobility rules. It recorded zero failures.

| Component | Setups | First choices | Black turns | Passes | White replies | Pending | Omitted | Deepest Black turn |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| JZ | 16 | 1,084 | 57,084 | 1,078 | 11,904 | 51,668 | 1,110 | 24 |
| BLACK input gate | 8 | 378 | 28,378 | 994 | 6,884 | 23,788 | 0 | 24 |
| Ordinary clock gate | 5 | 124 | 12,345 | 805 | 1,698 | 5,310 | 0 | 12 |
| START clock gate | 4 | 104 | 9,927 | 644 | 1,478 | 4,242 | 0 | 12 |
| Left WHITE-input entrance | 3 | 96 | 8,813 | 483 | 737 | 4,151 | 0 | 23 |
| **Total** | **36** | **1,786** | **116,547** | **4,004** | **22,701** | **89,159** | **1,110** | **24** |

These are joint setups with no pocket projection. Every setup had positions
left to examine. The configured per-setup limits were 48 plies, 160 additional
expanded positions, 3,500 continuation edges and a 6,000-position frontier.
The [source inventories and replay commands](audit-storage.md#generated-and-joint-deviation-samples)
identify the measured runtime and the report for each component.

## Two successive state-queen departures

At 99 sampled positions across all ten viewer presets, White tried 2,412 first departures by the original state queen. When Black's reply left her alive, White tried another 37,186 moves. Black played a physical response to every choice. None left a Black king immediately capturable. Each fork restored the original position using Undo.

The sampled White turns were at plies 2, 12, 22, 44, 74, 114, 168, 242, 306 and 416 if the game lasted that long. The inventory included up to the first seven legal squares on each queen ray, distances eight and 21, and the final two squares on each finite ray. WHITE chose two iterations and BLACK chose seven on offset 17.

| Preset | Positions | First choices | Second choices | Physical Black replies |
| --- | ---: | ---: | ---: | ---: |
| Small INC | 10 | 233 | 3,544 | 3,777 |
| Small JZDEC | 10 | 252 | 3,946 | 4,198 |
| Small BLACK | 10 | 232 | 3,387 | 3,619 |
| Small WHITE | 10 | 233 | 3,544 | 3,777 |
| Four-state, clock off | 9 | 228 | 3,388 | 3,616 |
| Four-state, clock on | 10 | 252 | 4,064 | 4,316 |
| Collatz True | 10 | 232 | 3,417 | 3,649 |
| Collatz False | 10 | 245 | 3,928 | 4,173 |
| Universal | 10 | 252 | 3,946 | 4,198 |
| Halting Game Simulator | 10 | 253 | 4,022 | 4,275 |
| **Total** | **99** | **2,412** | **37,186** | **39,598** |

The entries below count first / second choices by the departure square’s original component and interior number. “Outside” within a component means the square belongs to no named interior. Exterior positions fall outside every component. Unlisted pockets supplied zero departures.

| Original component | Interior (first / second choices) |
| --- | --- |
| `black_input_gate` | 1 (44 / 466), 2 (50 / 900), 5 (44 / 436), 6 (0 / 106), outside (0 / 47) |
| `black_input_state_middle` | 1 (0 / 362), outside (46 / 306) |
| `black_input_state_top` | 2 (56 / 924), 4 (38 / 580), outside (20 / 153) |
| `diagonal_turn_r` | 1 (0 / 130), outside (24 / 0) |
| `exterior` | outside (0 / 278) |
| `fifty_move_rule_gate` | 1 (0 / 808), 3 (92 / 496) |
| `fifty_move_rule_gate_start` | 1 (0 / 808), 2 (0 / 120), 3 (300 / 3,504) |
| `gate_bottom_to_top` | 1 (192 / 2,040), 2 (0 / 728), outside (0 / 376) |
| `inc_state_bottom` | 1 (0 / 522), 2 (35 / 623), outside (87 / 1,104) |
| `inc_state_middle` | 1 (0 / 618), 2 (0 / 296), 3 (0 / 181), 4 (0 / 403), outside (286 / 2,372) |
| `inc_state_top` | 1 (0 / 25), 2 (157 / 2,101), 3 (22 / 326), 5 (75 / 1,760), outside (46 / 479) |
| `jz` | 1 (0 / 22), 3 (0 / 60), 4 (19 / 219), 5 (110 / 1,585), 6 (25 / 617), 7 (0 / 16), 8 (0 / 216), outside (21 / 135) |
| `jzdec_state_bottom` | 2 (70 / 1,503), 5 (56 / 859), 6 (75 / 1,362), outside (31 / 435) |
| `jzdec_state_middle` | 1 (0 / 181), 3 (0 / 75), 6 (0 / 362), outside (94 / 751) |
| `jzdec_state_top` | 2 (56 / 1,245), 5 (35 / 668), 6 (57 / 980), outside (129 / 1,189) |
| `transition_entrance_r` | 1 (0 / 32) |
| `transition_exit_l` | 1 (0 / 74), outside (20 / 184) |
| `transition_exit_start_with_white_input` | outside (0 / 38) |

Two further sweeps followed the accepted queen sacrifices. On Small BLACK, 503 sacrifices supplied 765 further White decisions, including 131 after an inserted wait. On the clocked four-state machine, 544 sacrifices supplied 1,532 decisions, including 296 after an inserted wait. All 2,297 decisions had physical Black replies. None allowed an immediate White king capture. The continuations ended after checking that reply.

At ply 4 on the clocked four-state machine, White offered the queen on (514,62) and a Black pawn recaptured from (515,63). After White advanced the clock pawn from (862,396), Black could wait with the king from (25,19) to (25,18). In the corresponding Small BLACK fork, a quiet clock-pawn advance allowed R1 to wait by moving from (−147,−940) to (−150,−943). [Full traces and reproduction](audit-storage.md#generated-and-joint-deviation-samples)
