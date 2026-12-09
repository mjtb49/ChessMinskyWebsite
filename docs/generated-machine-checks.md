# Main lines and register raids on generated machines

## Seeds 192 through 207

The 32 main lines on these 16 programs covered 51,198 physical plies,
including 140 WHITE and 77 BLACK inputs. White took a king on 22 boards.
Seeds 193, 195, 201, 203 and 205 reached the 4,500-ply observation limit
under both clock settings. Each had entered a state from which the program
graph has no path to HALT. The independently calculated register values
matched at each instruction entry, and Undo restored all 32 initial boards.

On the clocked version of seed 192, R1 crossed from (−40000000374,−40000004677)
to (1735,−2568) on the second ply. The programmed march previously stopped
at ply 280 with the original state queen occupying the next marked square.
The repaired game reproduced those 280 physical plies, moved the original
queen from (40,62) to (39,61), and ended with White taking a king on ply 331.
[Other starting HALT positions](march-halt-chambers.md)

| Black play | Clocked and unclocked boards | King captures after a deviation | Plies after the fork | First attacks by R1 / R2 / R3 | Subsequent local moves |
|---|---:|---:|---:|---:|---:|
| Distant register, seeds 192–199 | 16 | 16 | 2,490, range 60–350 | 6 / 6 / 4 | 204 |
| Wait for a register to move, seeds 192–195 | 8 | 6 | 704, range 80–170 | 2 / 2 / 2 | 14 |
| Attack after 5,999 recorded plies, seed 193 | 2 | 7 | 784, range 94–170 | 3 / 2 / 2 | 38 |

Both versions of seed 192 halted before the delayed ambush. The late
forks covered every alternative in their first register-capture inventory.
The three groups played 48, 18 and 21 opening register captures respectively.
The distant group played six further raids. All 29 played deviations reached
a physical king capture within the 800-ply limit.

| Component, original Black pocket | Distant candidates / played | Delayed candidates / played | Late candidates / played |
|---|---:|---:|---:|
| Bishop lock, Interior 1 | 202 / 99 | 10 / 4 | 33 / 15 |
| HALT State Top, Interior 1 | 45 / 33 | 0 / 0 | 12 / 9 |
| Ordinary clock, Interior 1 | 114 / 18 | 19 / 3 | 38 / 6 |
| Ordinary clock, Interior 2 | 78 / 12 | 13 / 2 | 26 / 4 |
| Ordinary clock, Interior 3 | 258 / 12 | 43 / 2 | 86 / 4 |
| Right transition exit, Interior 1 | 80 / 30 | 8 / 3 | 0 / 0 |

Counts are candidate occurrences across the physical Black turns. Other
components supplied zero local candidates in these games. Later Black play
followed the selected attack policy, leaving other legal continuations open.
[Records, source fingerprint and commands](audit-storage.md#generated-seeds-192-through-207-and-viewer-history)

For generated seeds 0 through 143, White captured a Black king in all 677 register-deviation games. Of these,
245 began after thousands of main-line plies and 144 began with a register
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

## Replaying both players' input choices after Undo

A nine-state machine read two BLACK inputs. The first JZDEC decided which
register WHITE would increment. The second decided whether the state queen
went directly to one HALT or visited INC before entering the other HALT.
Three state orderings each ran with and without the clock. Each board
played every combination of two WHITE counts (1 and 3) and five values for
each BLACK input (0, 1, 17, 117,623,871 and one trillion), with varied legal
S offsets. The first numerical prompt was on ply 37 with the clock and ply
29 without it.

All 300 leaves ended in physical king capture, 60 in the direct HALT and
240 in the other chamber. Undo restored both inputs' exact starting boards
between siblings. The shared branches exercised 87,432 Undos and 9,063
manual moves. Starting each game again from its initial board reproduced
every move and clock across 179,700 plies and the original program's
expected instruction sequence at 2,340 entries.

Manually continuing past the WHITE instruction used to dismiss an
unconfirmed prompt before the queen reached its repeat choice. After a
physical repeat, both a live session and a session attached to the same
history accepted a total of one iteration. The prompt now follows the
unresolved choice into the departure and subsequent repeat. A count must
cover every iteration to which the physical moves have already committed
White. Undoing the repeat allows the smaller count again.

A separate integer calculation checked register moves and accepted or
refused BLACK input squares near the limits of each participating
diagonal. All 367,124 comparisons agreed on the ten stock presets.
[Bounds, full traces and reproduction](audit-storage.md#conditional-inputs-and-register-raids)

## Generated seeds 64 through 111

The 48 additional programs ran with both clock settings at a 6,000-ply
limit. Across 211,828 legal main-line plies, the named-program interpreter
agreed at all 2,640 instruction entries. They comprised 710 increments,
346 JZDECs, 903 WHITE iterations, 617 BLACK instructions and 64 HALTs.
The runs accepted 358 WHITE and 617 BLACK inputs. Sixty-four games ended
in a physical king capture. The other 32 reached the ply limit.

Thirty bounded runs entered a state with no instruction path to HALT.
The two clock variants of seed 83 have a graph path to HALT through the
zero branch of JZDEC, but every visit to that instruction comes directly
after WHITE increases the same register by at least one. JZDEC always
takes its nonzero branch back to WHITE. With the register initialized to
either zero or two and WHITE choosing one every time or cycling through
1, 2, 1, 5, eight physical replays agreed with this invariant for another
120,000 plies, including 1,454 instruction entries and 594 WHITE inputs.

The opening, ambush and distant-register profiles each tested both versions
of seeds 64 through 79. All 96 games ended in a king capture. On clocked
seed 67, R2 attacked from (−40000000455, −40000005118). White took the
king on (25,19) on ply 363. The ordinary later ambush on that board
reached the same king on ply 379.

The late survey used the same 96 main-line starts. Sixty-four games ended
before the fork. The other 32 positions supplied 110 legal first register
captures. White took a king after each one. The survey played 42 captures
from 12 positions at ply 1,999, 28 from eight at ply 5,999 and 40 from 12
at ply 11,999. It allowed 800 further plies per branch. In the longest,
R3 took the White pawn on (2351, −3024) on unclocked seed 87. White took
the king on (25,19) on ply 2,385, 386 plies after the fork.

| Profile | Wins / games | Recorded plies | Length range | Register captures in opening relay | Further register captures | Local attacks | Highest quiet clock |
| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| Opening raid | 32 / 32 | 3,716 | 57–363 | 96 | 18 | 407 | 27 |
| Ambush | 32 / 32 | 5,640 | 105–379 | 92 | 0 | 0 | 29 |
| Distant raid | 32 / 32 | 3,684 | 57–363 | 96 | 18 | 408 | 27 |
| Late register capture | 110 / 110 | 15,598 | 60–386 | 330 | 16 | 818 | 29 |

The first three rows count from the starting board. The late row counts from
each fork. The table below counts candidate local moves and those actually
played during the attack phase. All other pockets and the ambush profile
had zero in both columns.

| Original pocket | Opening eligible / played | Distant eligible / played | Late eligible / played |
| --- | ---: | ---: | ---: |
| Right transition exit, Interior 1 | 192 / 72 | 192 / 72 | 272 / 102 |
| Bishop lock, Interior 1 | 368 / 170 | 368 / 169 | 715 / 333 |
| HALT top, Interior 1 | 95 / 67 | 97 / 69 | 187 / 138 |
| Ordinary clock, Interior 1 | 266 / 42 | 266 / 42 | 608 / 96 |
| Ordinary clock, Interior 2 | 182 / 28 | 182 / 28 | 416 / 64 |
| Ordinary clock, Interior 3 | 602 / 28 | 602 / 28 | 1,376 / 64 |
| BLACK input, Interiors 1–7 in order | 0 each | 0 each | 41 / 3, 58 / 3, 43 / 3, 38 / 3, 55 / 3, 77 / 3, 21 / 3 |

The baseline and the repaired strategy agreed on the complete physical
records for all 288 machine/profile combinations in this campaign. The
late probes cover each first capture at the chosen roots and one subsequent
Black policy per capture. Quiet first moves and other Black continuations
remain open. [Trace index and provenance](audit-storage.md#conditional-inputs-and-register-raids)

```sh
node tools/diagnostics/probe-generated-machines.js line 64 112 6000
node tools/diagnostics/probe-generated-machines.js late-raid 64 112
node tools/diagnostics/probe-generated-machines.js raid 64 80
node tools/diagnostics/probe-generated-machines.js ambush 64 80
node tools/diagnostics/probe-generated-machines.js distant 64 80
```

## Generated seeds 112 through 143

Thirty-two further programs ran with both clock settings through 63,674
physical plies. The separate interpreter agreed at all 823 entries, including
119 increments, 120 JZDECs, 386 WHITE iterations, 148 BLACK instructions
and 50 HALTs. Players supplied 155 WHITE counts and 148 BLACK values.
Fifty games ended in a physical king capture. The two versions of seeds
119, 121, 129, 131, 135, 139 and 141 reached the 3,500-ply limit. All
fourteen had entered a state from which HALT was unreachable.

The three early profiles ran on seeds 112–119. White captured a king in
all 48 games. Seeds 112–127 also ran to their late capture positions. On
28 boards White already held the king. Each remaining board admitted
four first register captures. White won all eight branches from ply
5,999 and all eight from ply 11,999.

| Profile | Wins | Recorded plies | Ply range | Opening relay captures | Further register captures | Highest quiet clock |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Opening raid | 16 | 2,178 | 83–363 | 48 | 7 | 27 |
| Ambush | 16 | 2,538 | 71–297 | 48 | 0 | 29 |
| Distant raid | 16 | 2,138 | 61–363 | 48 | 8 | 27 |
| Late register capture | 16 | 1,776 | 56–172 | 48 | 6 | 29 |

| Original pocket | Opening eligible / played | Ambush | Distant | Late |
| --- | ---: | ---: | ---: | ---: |
| HALT top, Interior 1 | 52 / 38 | 4 / 3 | 50 / 36 | 28 / 20 |
| Bishop lock, Interior 1 | 142 / 59 | 21 / 9 | 142 / 60 | 88 / 41 |
| Ordinary clock, Interior 1 | 133 / 21 | 19 / 3 | 133 / 21 | 95 / 15 |
| Ordinary clock, Interior 2 | 91 / 14 | 13 / 2 | 91 / 14 | 65 / 10 |
| Ordinary clock, Interior 3 | 301 / 14 | 43 / 2 | 301 / 14 | 215 / 10 |
| Right transition exit, Interior 1 | 96 / 36 | 8 / 3 | 96 / 36 | 0 / 0 |

Other pockets contributed zero eligible local moves. The late lengths
start at the fork. Each first capture led to one tested sequence of Black
replies, under the same 800-ply limit as the earlier cohorts.
On clocked seed 112, R2 took a pawn on (1911, −2664) from
(−40000000455, −40000005030). White took the king on (25,19) on ply 363.
On clocked seed 119, R2 took a pawn on (1515, −1916) after 11,999
main-line plies. White reached the king on ply 12,171.
[Trace files and provenance](audit-storage.md#quiet-register-starts-and-long-playback)

```sh
node tools/diagnostics/probe-generated-machines.js line 112 144 3500
node tools/diagnostics/probe-generated-machines.js late-raid 112 128
node tools/diagnostics/probe-generated-machines.js raid 112 120
node tools/diagnostics/probe-generated-machines.js ambush 112 120
node tools/diagnostics/probe-generated-machines.js distant 112 120
```

### Playing up to the exact-coordinate limit

A four-state machine accepted a BLACK input, iterated WHITE on the same
register, incremented it again and halted. The test found the largest
accepted BLACK value separately for each offset and layout. Two state
orders, two clock settings, six permitted offsets (0, 3, 13, 22, 32, 39)
and four distances below that maximum (0, 1, 16, 128) gave 96 games.
With a WHITE count of two, White physically captured the king in all 96.

With a WHITE count of 256 at the maximum input, the next register
diagonal eventually exceeded the supported coordinates. All eight games
at offsets 3 and 32 stopped at the instruction entry before that move.
A legal manual queen move was accepted as a deviation and Undo recovered
the exact stopped board in each game. One unclocked example accepted
225,179,981,368,461 at offset 3 and stopped on ply 976.
[Numerical tests and traces](audit-storage.md#quiet-register-starts-and-long-playback)

## Generated seeds 144 through 191

The 48 programs ran with both clock settings through 130,648 physical plies.
The independent interpreter agreed at all 1,649 instruction entries, with
440 increments, 318 JZDECs, 431 WHITE iterations, 388 BLACK instructions
and 72 HALTs. Players submitted 172 WHITE and 386 BLACK inputs. Seventy-two
runs ended in a physical king capture. All 24 runs that reached the 4,500-ply
bound had entered a state from which HALT was unreachable even if either
JZDEC branch were available. Undo restored all 96 starting boards.

Seeds 147 and 162 exposed a reporting error. Each began in HALT and White
captured the king on (113,18) before any register moved, on ply 7 without
the clock and ply 15 with it. An ambush waiting for the first register move
could never take place on these four boards. The probe now retains the
physical game and reports that it ended before the designated ambush.

White took a king after all 108 early deviations that Black actually played.
The opening and distant raids covered seeds 144–159, the ambushes 144–167.
The opening and distant profiles let surviving registers attack again and
local actors threaten or capture White pieces for up to 64 Black turns.
The ambushes allowed 36 Black turns of pressure. After that, Black used its
prescribed physical waits. Each game had an 800-ply limit.

Seeds 144–151 also played to a late fork. Twelve boards reached HALT first.
Each of the other four offered four first register captures. All 16 attacks
led to king capture, eight from main-line ply 5,999 and eight from ply
11,999. Their lengths in the table start at the fork, with a limit of 800
additional plies per branch.

| Attack profile | King captures | Physical plies | Ply range | Opening register captures | Further register captures | Local attacks | Highest quiet clock |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Opening raid | 32 | 3,844 | 61–361 | 96 | 17 | 400 | 27 |
| Distant register raid | 32 | 3,690 | 57–361 | 96 | 14 | 395 | 27 |
| Ambush after a register moved | 44 | 7,160 | 75–353 | 130 | 0 | 59 | 29 |
| Late register capture | 16 | 1,716 | 60–172 | 48 | 6 | 102 | 29 |

These are the candidate / played moves by original local pocket. The
four cases in which HALT preceded the ambush contribute no ambush moves.

| Original pocket | Opening | Distant | Ambush | Late |
| --- | ---: | ---: | ---: | ---: |
| Right transition exit, Interior 1 | 224 / 84 | 224 / 84 | 24 / 9 | 64 / 24 |
| Bishop lock, Interior 1 | 331 / 146 | 302 / 125 | 30 / 12 | 80 / 34 |
| HALT top, Interior 1 | 101 / 72 | 111 / 81 | 4 / 3 | 24 / 16 |
| Ordinary clock, Interior 1 | 266 / 42 | 285 / 45 | 38 / 6 | 76 / 12 |
| Ordinary clock, Interior 2 | 182 / 28 | 195 / 30 | 26 / 4 | 52 / 8 |
| Ordinary clock, Interior 3 | 602 / 28 | 645 / 30 | 86 / 4 | 172 / 8 |
| BLACK input, Interiors 1–7 | 0 each | 0 each | 41 / 3, 58 / 3, 43 / 3, 38 / 3, 55 / 3, 77 / 3, 21 / 3 | 0 each |

Other components and pockets contributed zero candidate local moves.
R1, R2 and R3 started 14, 10 and eight normal raids, 12, 10 and ten
distant raids, 21, 13 and ten ambushes, and four, eight and four late
attacks respectively. [Physical traces and reproduction](audit-storage.md#generated-and-joint-deviation-samples)
