# White deviations with a king or pawn

The ten viewer presets and four small HALT machines supplied 321 first
deviations at 202 main-line positions. The first mover was a White king
167 times and a White pawn 154 times. Two continuation schedules played
14,713 White decisions and 14,530 physical Black replies. No played
nonterminal Black reply allowed White to capture a Black king immediately.

The mixed schedule alternated moves by the original traveller with other
king or clock-pawn moves for up to 12 rounds. Black captured a White king in
141 games. The sheltered schedule tried safe shuttles within an original
king's waiting cell, clock resets and continued moves by the original
pawn for up to 52 rounds. It tested each proposed White continuation on
the resulting board for immediate Black king capture. This schedule produced
161 actual fifty-move draws, 95 on White's turn and 66 on Black's. In each
schedule, 44 lines stopped for manual play. Undo restored all fork positions.

| Board | Main-line positions | First moves per schedule | Mixed White moves | Black wins | Mixed bound | Sheltered White moves | Draws | Sheltered bound | Manual in each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Small INC | 16 | 16 | 192 | 0 | 16 | 832 | 0 | 16 | 0 |
| Small JZDEC | 16 | 16 | 192 | 0 | 16 | 832 | 0 | 16 | 0 |
| Small BLACK I/O | 16 | 16 | 162 | 0 | 13 | 682 | 0 | 13 | 3 |
| Small WHITE I/O | 16 | 16 | 192 | 0 | 16 | 832 | 0 | 16 | 0 |
| Four-state, clock off | 19 | 20 | 36 | 16 | 0 | 836 | 0 | 16 | 4 |
| Four-state, clock on | 16 | 32 | 224 | 16 | 16 | 1,332 | 32 | 0 | 0 |
| Collatz True | 16 | 32 | 224 | 16 | 16 | 1,332 | 32 | 0 | 0 |
| Collatz False | 16 | 16 | 32 | 16 | 0 | 832 | 0 | 16 | 0 |
| Universal | 16 | 32 | 224 | 16 | 16 | 1,332 | 32 | 0 | 0 |
| Halting Game Simulator | 16 | 32 | 224 | 16 | 16 | 1,332 | 32 | 0 | 0 |
| HALT, clock off | 4 | 5 | 6 | 1 | 0 | 56 | 0 | 1 | 4 |
| HALT, clock on | 6 | 13 | 13 | 0 | 0 | 13 | 0 | 0 | 13 |
| JZDEC and two HALTs, clock off | 14 | 29 | 84 | 22 | 0 | 1,151 | 0 | 22 | 7 |
| JZDEC and two HALTs, clock on | 15 | 46 | 222 | 22 | 11 | 1,292 | 33 | 0 | 13 |
| **Total** | **202** | **321** | **2,027** | **141** | **136** | **12,686** | **161** | **116** | **44** |

Both schedules used the same first choices. At each sampled White turn
the probe inspected original kings, the outside clock pawn, and White
pieces within Chebyshev distance 12 of the state queen or Black's last
landing. It included all legal pawn and king moves, knight jumps and
one-square slider moves by actors other than the state queen.
Main-line roots were at plies 0, 6, 16, 24, 28, 34, 36, 38, 48, 64, 88,
124, 152, 214, 318 and 478, plus every White turn in a HALT instruction
reached within that bound. The two-HALT machines start with a nonzero R1
and take its JZDEC branch. More distant pieces and unsampled continuations
remain open.

The HALT top supplied 172 first moves, the original single-pawn templates
105 and exterior squares 44. All departure squares lie outside the named
interior pockets. Their mixed schedules used 379, 1,164 and 484 White
decisions respectively. The sheltered schedules used 5,673, 4,949 and 2,064.

In the unclocked four-state machine, White moved its king from (25,13) to
(25,14) and then to (25,15). Black's pawn on (24,16) captured it. On the
clocked four-state board, White returned to (25,13) and continued shuttling.
Black moved its king from (25,19) to (25,18) on its 50th reply for a draw.

Each schedule had 27 manual stops with no forward lock on the remaining
recorded route, five unsupported White piece moves, five uncovered critical
threats without an applicable named response, four free non-ignorable pawn
positions, and three unavailable R1 waits. Those three arose on Small BLACK
at plies 28, 34 and 36, while R1 occupied X. In the unclocked one-HALT
machine, White's pawn on (24,15) could advance to (24,16) at ply 6, and that
departure has no signed continuation. These are explicit limits of the
programmed defense.

## A replacement bishop at the selected lock

On an edited Small INC board, a White knight captured the original lock
bishop on (23,62). If another bishop recaptured the knight, Black could
mistakenly use that bishop to close the lock after a queen retreat. If a
different bishop occupied (22,61), Black could instead use R1 to wait on
the assumption that the native bishop had closed its lock. Routing in a
WHITE-input machine could likewise skip the required branch. The responder
now tracks the original lock bishop in each case. The tests exercise the
physical captures, occupancy, Undo and original closure. All three
regressions reproduced their failures with the earlier responder.
[Retreat and waiting tests](../test/strategy/black/lock-retreat-priority.js) · [WHITE route selection](../test/strategy/black/lock-selection.js)

The corrected runtime reproduced every move and endpoint in the earlier
14 mixed-schedule reports. It also reproduced all ten archived short
post-sacrifice reports, including all 4,080 White decisions and all 28
previous manual stops.
[Evidence and reproduction](audit-storage.md#white-king-and-pawn-departures)
