# Delayed register captures during the march

Black can let White move away from a register sacrifice before committing
the next register. Across eight assembled positions and three schedules,
White captured a Black king in 929 branches and reached the original
lock-pawn milestone in all 14 kingless branches. The checker inspected
46,197 physical plies per side, counting shared prefixes once within each
root and schedule.

| Position | Starting ply | Physical waits | Local defense | Sheltered defense |
| --- | ---: | ---: | ---: | ---: |
| Unclocked entrance | 81 | 85 | 6 | 28 |
| Unclocked exit | 97 | 43 | 6 | 28 |
| Clock gate | 135 | 108 | 30 | 30 |
| Two HALTs, right | 155 | 104 | 29 | 29 |
| BLACK-input bypass | 179 | 91 | 29 | 29 |
| Three-register lower release | 159 | 47 | 19 | 19 |
| Kingless crossing | 179 | 6 | 4 | 4 |
| Collatz 20, JZ branch | 207 | 109 | 30 | 30 |
| **Terminal branches** | | **593** | **153** | **197** |

The physical-wait schedule played every legal register capture on Black
turns 1, 6 and 16 of each continuation, including multiple captures by a
surviving register. Intervening turns and branches with no register capture
used the deviator's physical wait. The two local schedules delayed the
captures to turns 1, 14 and 40. On even Black turns without a register
capture they tried a legal move from the HALT top, its overlapping clock or
its bishop lock. On kingless boards the bishop locks supplied the local
actors. Captures had priority, followed by changing actor, advancing pawns
and moving near the preceding White landing. The sheltered schedule tried
the ranked moves and the physical wait until it found one that saved every
Black king from immediate capture, when such a move existed.

Each schedule allowed 320 further physical waits after its last scheduled
attack. The checker tested actual-ply confinement, the vacancy deadline,
permitted register captures and whether Black could immediately take a
White king. The search covers all register captures on the scheduled turns
at the reached positions and one local reply between them. The other local
replies, exterior preparations and attack timings remain open.

| Schedule | Register captures at the three scheduled turns | Captures by R1 / R2 / R3 | Highest quiet clock |
| --- | --- | --- | ---: |
| Physical waits | 46 / 179 / 562 | 205 / 269 / 313 | 77 |
| Local defense | 46 / 133 / 0 | 48 / 56 / 75 | 29 |
| Sheltered defense | 46 / 157 / 40 | 76 / 76 / 91 | 35 |

| Original pocket | Local defense eligible / played | Sheltered defense eligible / played |
| --- | ---: | ---: |
| HALT top, Interior 1 | 1,707 / 110 | 2,336 / 265 |
| Bishop lock, Interior 1 | 1,428 / 190 | 1,901 / 348 |
| Ordinary clock, Interior 1 | 611 / 79 | 611 / 79 |
| Ordinary clock, Interior 2 | 1,029 / 130 | 1,029 / 130 |
| Ordinary clock, Interior 3 | 3,525 / 123 | 3,525 / 123 |

All other pockets supplied zero local moves. The longest physical-wait
branch began on the unclocked entrance after ply 81. Black took on
(−175, −1167), used the same register again on (−24, −1016), then
sacrificed a different register on (327, −587). White captured the king
416 plies after the fork. Sheltering the king also changed how long Black
could fight. On both unclocked boards it kept the game open for register
captures that the ordinary local defense never reached.

## Checking which travellers can take a register

A register that moves along a traveller's file can uncover a second line
of capture through the square it vacated. The old probe checked each bend
against just the traveller that generated it. It could omit a second
traveller, omit the only defender at an existing station, or miss a legal
station when the traveller that generated the bend was blocked. The probe
now plays the register's first leg on a sparse copy and checks all
travellers on the resulting board.

On 12 assembled games the comparison sampled every sixth ply from the
first activation up to the end of the reference. At each sampled position
with travellers, it formed intersections of ranks, files and diagonals,
included register captures, radius-three contact squares and interpositions
along the preceding White queen leg, and physically played each legal
candidate. A separate check read the first occupied square on each of
the eight resulting queen rays. Across 364 sampled positions, the corrected
inventory agreed on all 3,057 register landings and 1,733 traveller
assignments.

The original inventory missed one traveller on each of 28 landings, including
19 landings it omitted entirely. Fifteen were on the BLACK-input bypass at
ply 205 and 13 on the four-state clock at ply 217. On the latter board, R2
could move to (446, −2286) with a marching queen on (449, −2286) ready to
take it. White captured an original register immediately in all 28 positions.
Black then used physical waits and White captured the king in all 28,
through 2,067 more plies per side from the forks.

An independent square-by-square check also tested horizontal, vertical and
diagonal register travel under reflections and variable blockers. It used
the origin and four translations near the safe-integer coordinate limits.
On 640 sparse boards it checked 400,000 stations and matched all 14,080
candidate moves and 14,560 traveller assignments, including 3,200 arrivals
that two or more travellers could capture.

| Replay | Sampled positions | Legal candidate landings | Traveller assignments | Changed landings |
| --- | ---: | ---: | ---: | ---: |
| BLACK-input bypass | 50 | 548 | 376 | 15 |
| Clock gate | 18 | 96 | 0 | 0 |
| Collatz 20, JZ branch | 53 | 597 | 424 | 0 |
| JZ bypass | 51 | 543 | 352 | 0 |
| Kingless crossing | 24 | 166 | 75 | 0 |
| Nice 5, roof | 43 | 132 | 60 | 0 |
| Reported four-state clock | 33 | 404 | 288 | 13 |
| Reported JZDEC | 21 | 138 | 90 | 0 |
| Three-register lower release | 43 | 319 | 68 | 0 |
| Two HALTs, right | 18 | 96 | 0 | 0 |
| Unclocked entrance | 5 | 0 | 0 | 0 |
| Unclocked exit | 5 | 18 | 0 | 0 |

Two historical withdrawal tests also selected Black replies using the new
offer inventory. At ply 217 of the four-state clock they checked 676 first
moves. At ply 177 of the BLACK-input bypass they checked 12. White took
a king in all ten extended games from each root. The eight saved
from-start recovery games reproduced their full move transcripts, including
the unclocked final-port capture on ply 425 and the longest recovery on
ply 593. [Full records and source fingerprints](audit-storage.md#delayed-register-captures-and-traveller-offers)

```sh
node tools/march/probes/probe-march-delayed-raids.js
node tools/march/probes/probe-march-delayed-raids.js unclocked-exit --schedule=shelter
```
