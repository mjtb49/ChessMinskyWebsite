# Main lines and register raids on generated machines

White captured a Black king in all 288 register-deviation games, including
96 in which the first attacking register started at a value of 117,623,871,
1,000,000,007 or 1,000,000,000,000. These games used the same move previews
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
41, 49, 51, 55 and 61. Their later behavior remains untested. After the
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
