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
