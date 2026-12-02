# Reuniting the exterior escort after a register capture

A Black bishop sacrifice in a lower pocket exposed a missing White reply on
both the BLACK-input and JZDEC machines. White took two original registers
in different sorties. One earlier queen had earned the right to continue
alone by recapturing an interceptor. When the current exterior pair split
to take another register, the planner tried to reunite both historical
pairs before it would check a move toward the roof.

Once a pair reunites, White checks whether the other travellers already
have a guard or permission to continue alone. This determines whether to
try the next physical march move or a second reunion first. The onward
move must satisfy the protection rules for every live traveller on the
resulting board. On a kingless board an earlier visitor can still take a
safely reachable original lock pawn before a quiet reunion elsewhere. In
the distant bishop regression the queen on (4, 82) takes the pawn on
(21, 65) on ply 231. Black can intervene after each actual ply.

| Gallery position | Black move after the recorded root | First previously missing White ply | Against physical waits |
| --- | --- | ---: | --- |
| BLACK, after ply 135 | Bishop (158, −1038) takes the pawn on (159, −1037) | 171 | King captured on ply 311 |
| JZDEC, after ply 235 | Bishop (132, −1477) takes the pawn on (133, −1476) | 271 | King captured on ply 411 |

On the first affected turn the responder made 773 segment occupancy queries
on BLACK and 884 on JZDEC. Before the repair it made 12,145 and 36,332
respectively and returned no move. The two regression games play from
the recorded positions through physical king capture.
[Physical regressions](../test/march/routes/victory-march-perimeter-diagonal.js)

## When two pairs need their guards back

In the clocked four-state transcript, a second register can separate an
older pair before the current one reunites. At ply 233, White tried moving
the first queen back to `(864,−2287)`. The other pair still had an unguarded
member and a Black register survived. The planner searched exterior routes
before checking the second reunion. Those candidate moves repeatedly failed
the same protection check.

White now checks the physical guards on the remaining pair. When an exterior
member lacks both a guard and permission to march alone, the planner tries
the second reunion first. In other positions it tries the onward move first.
It checks the alternative if the preferred continuation fails. Both searches
still apply the existing safety checks to each candidate.

On Node v22.14.0, proposing ply 233 on a freshly forked game took 78,331 ms
and 803,450 segment occupancy queries before the change. The same proposal
took 438 ms and 4,608 queries afterward. The fresh game also checked its
actual confinement history. The operation-count regression allows 9,000
queries including that check. Wall times are single-run measurements.

| Position | First White ply | Segment queries before / after | Continuation checked |
| --- | ---: | ---: | --- |
| Clocked four-state game, both pairs separated | 233 | 803,450 / 4,608 | All 68 White decisions matched through king capture on ply 367 |
| BLACK input, earlier solo recapturer | 171 | 762 / 770 | All 142 subsequent physical plies matched through king capture on ply 311 |
| JZDEC, earlier solo recapturer | 271 | 869 / 877 | All 142 subsequent physical plies matched through king capture on ply 411 |

[Paired profiles and reproduction](audit-storage.md#register-withdrawals-and-distant-queen-rays)

## Counterplay tested on December 2

The local pursuit games let a Black actor continue moving after the march
left its pocket and included immediate physical attacks against White kings.
The register lookahead games used the live White answer to choose between
material gains, interpositions and other diversions. Contact forks included
finite local departures, all immediate register captures and register offers
to travelling queens. Direct defenses included interpositions on White's
intended move and king flights. The full bounds and commands are in the
[evidence inventory](audit-storage.md#exterior-escort-reunions-and-december-counterplay).

The 95 reports cover 23 gallery or transcript starts across 12 assembled
positions, including a 20-state Collatz board. White physically captured
a Black king on 1,413 branches. The 83 kingless branches reached an
original bishop-lock pawn and left the game open. All 1,496 branches
reached their intended endpoint. The largest observed quiet clock in the
continuations was 71 halfmoves. An additional 2,210 one-turn lookahead
previews checked the actual Black move and White reply before Black chose
which line to pursue. They are excluded from the endpoint totals.

| Test family | Limits and sample | King captures | Lock-pawn captures |
| --- | --- | ---: | ---: |
| Local actor pursuit | 64 seeded lines from 14 roots, up to 52 or 60 challenge turns, then up to 128–200 waits | 52 | 12 |
| Register lookahead | 12 roots, 27 or 47 challenge turns and up to 260 waits | 10 | 2 |
| Contact and register forks | Nine roots, two or three challenge turns, radius 3–6, up to 130–190 waits | 621 | 69 |
| Direct defenses | Eight late roots, two challenge turns, at most 40 interposition squares per endpoint, king steps and slider retreats up to three squares plus captures, then up to 80 waits | 29 | 0 |
| New exterior reunion positions | All 61 and 96 generated first replies, one move per available second-turn family, radius 5, up to 180 waits | 701 | 0 |

At the new exterior roots Black tried captures, interpositions and offers
to the travelling queens. Every nonterminal White reply also faced an
independent search for a Black move that could capture a White king. The 260
BLACK branches took at most 168 further plies. The 441 JZDEC branches
took at most 176. Elsewhere, from ply 137 of the kingless crossing,
local pursuit seed 49 led to a queen taking the lock pawn on (21, 65)
after 154 plies. From ply 225 of Number 9, Black selected its attack after
previewing White's replies on each turn. The queen took the king on
(25, 18) after 42 plies. [Exterior fork probe](../tools/march/probes/probe-march-escort-reunions.js)

The following counts treat a shared search prefix once per report. Eligible
and selected count Black move occurrences at challenge nodes. Physical
plies include the subsequent waits and White replies. The bounds leave
other opening histories, input values, unsampled local choices and
arbitrary exterior queen moves open.

| Gallery or transcript | Kings | Lock pawns | Eligible | Selected | Physical plies |
| --- | ---: | ---: | ---: | ---: | ---: |
| `black-input-bypass` | 1 | 0 | 1085 | 27 | 226 |
| `black-pipe-side` | 276 | 0 | 7259 | 857 | 38220 |
| `clock-gate` | 12 | 0 | 148 | 16 | 1528 |
| `collatz-13-exterior` | 6 | 0 | 3138 | 338 | 1018 |
| `collatz-20-jz-branch` | 1 | 0 | 1820 | 27 | 244 |
| `halt-counterattack` | 42 | 0 | 48 | 48 | 112 |
| `halt-exit` | 85 | 0 | 99 | 93 | 10602 |
| `jz-bypass` | 1 | 0 | 3034 | 47 | 192 |
| `jz-pipe-side` | 457 | 0 | 29433 | 1487 | 65538 |
| `kingless-crossing` | 0 | 64 | 3120 | 408 | 2266 |
| `kingless-entrance` | 0 | 12 | 81 | 16 | 454 |
| `number-9-register` | 282 | 0 | 568 | 312 | 13398 |
| `open-exit` | 85 | 0 | 99 | 93 | 10566 |
| `pair-exchange` | 9 | 0 | 960 | 48 | 156 |
| `register-raid` | 1 | 0 | 914 | 44 | 88 |
| `repeated-raids` | 1 | 0 | 720 | 31 | 62 |
| `reported-four-state-clock` | 105 | 0 | 4034 | 177 | 16446 |
| `reported-jzdec` | 0 | 7 | 9518 | 407 | 1012 |
| `three-register-logic` | 6 | 0 | 2880 | 287 | 1094 |
| `three-register-lower` | 1 | 0 | 712 | 27 | 162 |
| `two-halts-left` | 9 | 0 | 1976 | 136 | 276 |
| `two-halts-right` | 21 | 0 | 27 | 27 | 294 |
| `unclocked-exit` | 12 | 0 | 54 | 16 | 672 |
| **Total** | **1413** | **83** | **71727** | **4969** | **164626** |

Local actor counts combine placements with the same original template.
Each entry names the original pocket followed by eligible moves, selected
moves and selected captures. The pipe entry uses the local pawn ownership
in the march harness. Unlisted pockets supplied zero candidate occurrences.

| Original component | Pocket (eligible / selected / captures) |
| --- | --- |
| `misc/inc_state_middle.txt` | 1 (858/34/6), 2 (954/38/6), 3 (546/27/6), 4 (567/37/6) |
| `misc/pipe_r_leak.txt` | 1 (1/1/1) |
| `state_caps/black_input_state_bottom.txt` | 1 (2190/124/29), 2 (1623/119/23), 3 (2528/138/63) |
| `state_caps/halt_state_top.txt` | 1 (237/94/0) |
| `state_caps/inc_state_bottom.txt` | 1 (861/36/9), 2 (752/34/9) |
| `state_caps/jzdec_state_bottom.txt` | 1 (6648/145/45), 2 (6946/140/31), 3 (6318/182/45), 4 (6722/205/92), 5 (7070/163/27), 6 (6097/119/24) |
| `transitions/bishop_lock.txt` | 1 (428/134/0) |
| `transitions/fifty_move_rule_gate.txt` | 1 (3361/195/32), 2 (3165/141/24), 3 (3063/138/12) |
| `transitions/transition_entrance_r.txt` | 1 (69/6/0) |
| `transitions/transition_exit_r.txt` | 1 (418/119/32) |

## End-to-end play from the first activation in every template

Two additional runs started at the first saved wall-queen activation of
each of the 31 templates. Both preferred captures of White queens. One
also prioritized local pawn moves for 12 Black turns, followed by up to
320 physical waits. The other prioritized other local captures for 32
turns, followed by up to 300 waits. Both considered actors in the active
component and the components touched by White's preceding move. The
remaining 864 saved seeds and different choices by Black are outside
these two runs.

| Policy | King captures | Physical plies | Plies from activation to capture | Eligible challenge moves | Local moves played | Local captures | Peak quiet clock |
| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| Pawn pressure | 31 | 6,192 | 106–354 | 5,007 | 264 | 37 | 71 |
| Capture pressure | 31 | 5,412 | 48–388 | 4,317 | 519 | 116 | 93 |

Each listed release scope supplied exactly two physical king captures,
one under each policy. Other release pockets supplied zero seeds here.

| Original release scope | Templates |
| --- | --- |
| Before first state-queen pawn capture | Pipe-L with leak and Pipe-R with leak |
| Interior 1 | All four transition entrances, all seven transition exits including START, both diagonal turns, both diagonal mergers, bottom-to-top gate |
| Interior 2 | BLACK-input state middle, INC state bottom, ordinary and START fifty-move gates |
| Interior 3 | BLACK-input state bottom |
| Interior 4 | INC state top and middle, BLACK-input state top |
| Interior 5 | JZDEC state middle |
| Interior 6 | JZDEC state top and bottom, BLACK-input gate, JZ |

In the JZ Interior 6 line, White took the king after 346 further plies
under pawn pressure and 388 under capture pressure. In START clock
Interior 2 the corresponding lengths were 148 and 164. The release
inputs are finite conditional positions. [Evidence and reproduction](audit-storage.md#exterior-escort-reunions-and-december-counterplay)

