# Main lines and register raids on generated machines

White captured a Black king in all 407 register-deviation games. Of these,
119 began after thousands of main-line plies and 96 began with a register
at a value of 117,623,871, 1,000,000,007 or 1,000,000,000,000.
These games used the same move previews
and responders as the machine viewer. The starting machines were built
through the custom-position builder.

## Physical register attacks

Seeds 0 through 47 generate programs with 5–13 states. Each program ran
with and without its fifty-move gates. Even seeds link forward. Odd seeds
also admit cycles, backward transitions and self-loops. The state order
is shuffled before construction. Some programs have two HALTs. Each profile
chooses one available first register capture per board. The selection varies
by seed and clock. In the distant profile the selected register rotates
among R1, R2 and R3. It made the first capture in all 96 of those games.

| Profile | Games | Physical plies | Game length | Opening relay captures | Further register captures | Local attacks | Highest quiet clock |
| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| Opening raid | 96 | 11,510 | 57–361 | 288 | 38 | 1,195 | 27 |
| Ambush after a recorded register move | 96 | 17,176 | 75–387 | 286 | 0 | 94 | 29 |
| Opening raid from a distant register | 96 | 11,696 | 61–361 | 288 | 26 | 1,200 | 27 |

On the opening raids, surviving registers continued to seek captures and
local actors attacked for up to 64 Black turns from the deviation. The
ambush gave local actors up to 36 turns. After its attack phase, Black used
the first deviator's physical waits. Each game had an 800-ply limit and
checked the resulting board on each nonterminal ply. The three profiles'
first captures came from R1/R2/R3 respectively 37/34/25, 37/30/29 and
32/32/32 times. Other attack sequences and arbitrary exterior moves remain
open. [Black move priorities and checked invariants](march-opening-relays.md#blacks-choices)

| Original component and pocket | Opening raid | Later ambush | Distant raid |
| --- | ---: | ---: | ---: |
| BLACK input, Interiors 1 through 7 | 0 each | 12 each | 0 each |
| HALT top, Interior 1 | 235 | 3 | 243 |
| Bishop lock, Interior 1 | 436 | 4 | 433 |
| Ordinary clock, Interior 1 | 132 | 0 | 132 |
| Ordinary clock, Interior 2 | 88 | 0 | 88 |
| Ordinary clock, Interior 3 | 88 | 0 | 88 |
| Right transition exit, Interior 1 | 216 | 3 | 216 |

All other pockets supplied zero selected local attacks. In the unclocked
distant raid on seed 26, R3 moved 40,000,000,003,267 squares on ply 2
to take a White pawn on (3011, −4036). White captured the king on (25,18)
on ply 101. In the clocked later ambush on seed 2, R1 took a pawn on
(1265, −78) on ply 28. White captured one of the two kings on
(113,19) on ply 269. On clocked seed 7 the ordinary opening raid and the
distant opening raid reached king captures on plies 83 and 361.

## Main-line comparison

Seeds 0 through 63 ran with both clock settings through 78,450 physical
plies. An interpreter of the original named program checked the entered
state and the three decoded register values at 1,038 instruction entries.
They comprised 197 increments, 149 JZDEC branches, 405 WHITE iterations,
193 BLACK instructions and 94 HALTs. The runs supplied 163 positive WHITE
inputs and 193 BLACK inputs. The BLACK values included zero and 117,623,871
with varied legal S-square offsets. Undo restored all 128 starting positions.

Ninety-four runs captured a Black king. The other 34 reached 1,500 plies
on both versions of seeds 1, 3, 7, 9, 19, 21, 23, 29, 31, 33, 37, 39,
41, 49, 51, 55 and 61. These are the starting points for the longer
main lines and late attacks below. After the
two-pair escort optimization, all 416 runs reproduced their full earlier
records, including every selected move, attack candidate and clock.

```sh
node tools/diagnostics/probe-generated-machines.js line
node tools/diagnostics/probe-generated-machines.js raid
node tools/diagnostics/probe-generated-machines.js ambush
node tools/diagnostics/probe-generated-machines.js distant 26 27
```

Omit the two seed arguments in the last command to run the full distant
campaign. Each full trace records the definition, clock choice, runtime
hash and moves. [Trace index and provenance](audit-storage.md#generated-machines-and-long-playback)

## Extending the 34 bounded main lines

The same 128 runs reached 435,450 physical plies at a 12,000-ply limit.
Every move, clock, instruction entry and input up to the earlier stopping
point matched. The independent interpreter agreed at all 5,426 instruction
entries, comprising 1,284 increments, 780 JZDECs, 2,114 WHITE iterations,
1,154 BLACK instructions and 94 HALTs. Players supplied 849 WHITE inputs.
Undo restored all 128 starting positions.

The original 94 wins ended on the same ply. The other 34 runs each
played another 10,500 plies. In all 17 of those programs, a traversal
of the named instruction graph found no path from START to any HALT,
even when both branches of every JZDEC were allowed.
The physical board still contains a Black king. The attacks below start
from those games while the main line is still running.

### Register attacks after thousands of plies

Black tried every legal first register capture at each of the 34 selected
positions. White physically captured a king in all 119 games. The forks ran
for 14,850 additional plies, from 56 to 360 per game. The largest observed
quiet clock was 29. Each game had an 800-ply limit from the first deviation.
Undo restored the exact position between alternatives.

| Main-line ply when Black deviated | Positions | First register captures | White king-capture wins |
| ---: | ---: | ---: | ---: |
| 1,999 | 12 | 43 | 43 |
| 5,999 | 16 | 57 | 57 |
| 11,999 | 6 | 19 | 19 |

R1, R2 and R3 started 37, 40 and 42 attacks respectively. The 60 raid
games used 7,028 plies and the 59 ambush games used 7,822. Black played
353 opening register captures, 26 further register captures, and the 769
local moves below. The attack profiles used the same 64- and 36-Black-turn
limits as the opening games. Other pockets contributed zero eligible moves.

| Original pocket | Eligible local moves across turns | Played |
| --- | ---: | ---: |
| Bishop lock, Interior 1 | 599 | 262 |
| HALT top, Interior 1 | 207 | 150 |
| Ordinary clock, Interior 1 | 741 | 117 |
| Ordinary clock, Interior 2 | 507 | 78 |
| Ordinary clock, Interior 3 | 1,677 | 78 |
| Right transition exit, Interior 1 | 224 | 84 |

On clocked seed 23, R2 left (−335, −5614) for (2263, −3016) after
11,999 main-line plies. White captured the king on (25,18) 170 plies later.
On unclocked seed 3, the first register capture came from more than
4.7 billion squares away. White captured a king 94 plies later. The probe
covers all first captures at these positions and one continuation profile
per capture. Quiet first moves and the full tree of later replies remain open.

```sh
node tools/diagnostics/probe-generated-machines.js line 0 64 12000
node tools/diagnostics/probe-generated-machines.js late-raid 0 64
```

## Large input values and exterior moves

Two orderings of a six-state machine read a BLACK value near the upper
coordinate limit, decremented and incremented R1, read one to four WHITE
inputs, and halted. All 144 combinations of machine order, clock setting
and legal input offset captured a Black king and restored the starting
board on Undo. Across 68,176 physical plies, a separate calculation
checked all three register values at 928 instruction entries. R1 inputs
ranged from 225,179,981,302,951 to 225,179,981,364,428.

Sliding pieces can have exact board coordinates on opposite sides of the
origin while the distance between them exceeds JavaScript's safe integer
range. Before the repair, a queen could make a 32-square move through a
blocker halfway along it when the far end of that same construction line
was sufficiently remote. The sandbox also rejected some unobstructed
long moves and could identify a farther queen as the first piece on a ray.
The board, sandbox and White responders now order physical occupants by
coordinate and check distant alignment exactly.

An independent integer oracle tested 288 positions in all eight directions.
It agreed on 23,328 destination checks, 576 sandbox and guardian checks,
288 release-blocker inventories and 576 visible move inventories. On
repeated construction lines it agreed on 2,208 segment queries, 2,208 ray
queries and 86,112 individual squares. These tests cover board arithmetic.
Another 9,936 fractional viewports compared the visible start and end of
each ray and finite repeated line against individual integer squares.
Of those ray windows, 1,996 contained squares and 7,940 were empty.
[Reproduction and full evidence](audit-storage.md#late-machines-and-exterior-board-geometry)
