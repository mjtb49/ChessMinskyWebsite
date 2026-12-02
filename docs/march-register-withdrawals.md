# Withdrawing and renewing a register attack

White answered 7,062 first register moves across 18 assembled positions.
All 135 moves that left the attacking register alive received longer
continuations. Across 638 games White took a Black king in 595 and the
original lock pawn in all 43 kingless games. The longest game continued for
274 plies after the fork. The highest quiet clock was 77. A kingless
milestone leaves the position open for manual play.

These counts use the recorded change-of-direction offer inventory. A later
comparison also found travellers along the register's own line of travel
on two assembled boards. [Expanded landing checks and physical replays](march-delayed-raids.md#checking-which-travellers-can-take-a-register)

## What Black tried

The first turn included every generated physical move of an original register.
The inventory included first reachable captures, arrivals within five squares
of White's last move or departure, intersections with the queen leg White
would play after a physical wait, and offers to a travelling queen at a change
of direction. Recorded moves and physical waits also counted when the mover
was a register. Black could interpose at 6,683 destinations, take a White
piece in 94 moves and take a White queen in seven. Of 189 offers at a change
of direction, White immediately captured the offered register in 187.

In 135 first positions the moving register survived. The longer search kept
both declined offers and one surviving move for each remaining register and
move type (a capture, an interposition or another arrival). On the second
Black turn it tried a withdrawal to the actual departure square, another
capture by the same register, a different register, a local move and a physical
wait wherever available. After a declined offer, it tried **every** generated
second move, six on each board. Black then tried to return a withdrawn
register to the original target. On subsequent turns it rotated register and
local attacks, preferring captures and fresh moves within each group. Each
line allowed 16 attacking rounds followed by up to 260 physical waits.

The 217 continuations included 47 immediate withdrawals, of which 43 renewed
the attack on the third Black turn. Another 58 second moves used the first
register, 42 used a different register, 33 used a local actor and 37 used
the remaining wait. Black's registers captured White queens 30 times during
the attacking rounds. The checker inspected the board after each actual ply
and tested Black's ability to take a White king after each nonterminal White
move. It found no missed permitted register capture, draw or blocked
continuation in these games.

| Position | Starting ply | First moves | Register survived | Moves extended | Kings | Lock pawns |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| BLACK-input bypass | 177 | 12 | 2 | 2 | 10 | 0 |
| BLACK-input pipe side | 145 | 8 | 2 | 2 | 8 | 0 |
| Collatz 20, JZ branch | 207 | 9 | 3 | 3 | 15 | 0 |
| Collatz 20, JZ entrance | 325 | 4,944 | 10 | 4 | 20 | 0 |
| JZ bypass | 213 | 369 | 20 | 4 | 20 | 0 |
| JZ pipe side | 225 | 45 | 35 | 5 | 25 | 0 |
| Kingless crossing after an exchange | 181 | 7 | 4 | 4 | 0 | 18 |
| Kingless crossing | 179 | 9 | 3 | 3 | 0 | 12 |
| Nice 5, logic | 167 | 369 | 8 | 2 | 9 | 0 |
| Nice 5, roof | 173 | 8 | 0 | 0 | 0 | 0 |
| Number 9, register | 203 | 30 | 20 | 4 | 20 | 0 |
| Register raid | 141 | 530 | 9 | 3 | 10 | 0 |
| Repeated raids | 113 | 4 | 2 | 2 | 8 | 0 |
| Reported four-state clock | 217 | 673 | 8 | 2 | 10 | 0 |
| Reported JZDEC | 153 | 10 | 3 | 3 | 0 | 13 |
| Three registers, logic | 109 | 22 | 2 | 1 | 5 | 0 |
| Three registers, lower | 159 | 7 | 2 | 1 | 4 | 0 |
| Two HALTs, right branch | 139 | 6 | 2 | 2 | 10 | 0 |
| **Total** | | **7,062** | **135** | **47** | **174** | **43** |

The first campaign extended 47 first moves, one representative per live
register and move type on each board, plus both declined offers. The
second campaign below extended the other 88. Both searches left other
possible later choices, arbitrary exterior repositioning and Black actors
outside the contact components open.

## All remaining surviving register moves

The second campaign tested up to 24 active Black turns per line, followed
by at most 260 physical waits. Its opening sweep reproduced all 7,062
earlier first moves, White replies and resulting clock values. On turn
two Black withdrew the original register 88 times, continued with that
register 88 times, switched registers 75 times, used a local actor 82
times and played the remaining wait 88 times. All 88 withdrawals allowed
a renewed attack on turn three. Black's registers took 57 White queens
during the active rounds. White physically captured the king in all 421
games. The highest quiet clock was 27.

| Position | Additional first moves | King captures | Actual plies per side | Longest game from fork |
| --- | ---: | ---: | ---: | ---: |
| Collatz 20, JZ entrance | 6 | 30 | 2,678 | 202 |
| JZ bypass | 16 | 80 | 5,579 | 146 |
| JZ pipe side | 30 | 150 | 10,550 | 150 |
| Nice 5, logic | 6 | 24 | 2,138 | 182 |
| Number 9, register | 16 | 80 | 5,676 | 188 |
| Register raid | 6 | 18 | 1,268 | 144 |
| Reported four-state clock | 6 | 30 | 2,754 | 202 |
| Three registers, logic | 1 | 5 | 481 | 198 |
| Three registers, lower | 1 | 4 | 364 | 194 |
| **Total** | **88** | **421** | **31,488** | **202** |

The nine other starting positions had no further surviving register
moves. The 31,488 actual plies per side count a shared opening once
per fork and exclude the independent one-reply sweep. Black chose 9,771
of 170,277 candidate occurrences during the active rounds. R1, R2 and
R3 respectively supplied 18,126, 22,009 and 22,811 candidates. Black
played 264, 550 and 852 of them, including 214, 472 and 718 captures.

Each entry below gives eligible moves, moves played and captures played
from an original Black pocket. Unlisted pockets supplied zero.

| Component | Interiors in order, eligible / played / captures |
| --- | --- |
| INC middle | 34/2/2, 48/0/0, 48/0/0, 48/0/0 |
| INC bottom | 2,051/287/174, 4,001/256/130 |
| JZDEC bottom | 6,035/444/379, 11,580/409/345, 20,187/97/33, 19,430/141/77, 17,831/183/119, 15,837/273/209 |
| Bishop lock | 56/41/0 |
| Right transition exit | 795/159/122 |
| **Total** | **97,981/2,292/1,590** |

At the Collatz 20 entrance, R3 travelled from (−256,−14255) to
(4715,−14255). White took R2 while R3 survived, then took R3 when it
returned to the same square after withdrawing. White captured the king
202 plies from the fork. In the three-register logic replay, R1 took
a pawn at (109,−191) before withdrawing. White continued the lower wall
opening while R1 renewed its attack and captured the king after 198 plies.

## Three replay examples

- On the kingless crossing, White took the first register on `(75,−646)`.
  R2 then offered itself on either `(−260,−981)` or `(−300,−1021)`. The queen
  on `(75,−646)` physically saw both targets, but either capture would cross a
  forbidden vertical pipe. White shifted the vacancy. After R2 withdrew,
  renewed the offer and took that White queen, the second White queen
  recaptured from `(75,−402)`. White took the original lock pawn on `(155,93)`
  after 222 plies from the fork in both lines.
- At the Collatz 20 JZ entrance, R1 took a pawn on `(−175,−14252)`. White
  took R2 two ranks below. R1 withdrew and returned to the pawn square, where
  White captured it. A local bishop then took a second White pawn before White
  recaptured. White took the Black king on `(25,18)` after 188 plies.
- In the register raid, R2 took a pawn and withdrew to `(−175,−1169)`. White
  captured it on its departure square. R3 took two more pawns before another
  White queen captured it on `(−25,−1167)`. White took the king after 150 plies.

## Long diagonals and gates

Investigating the two declined offers uncovered two errors at larger legal
board coordinates. On a diagonal from `(100000001,100000084)` to `(−76,7)`,
floating-point interpolation placed the file-zero crossing just above rank
83. White could overlook the forbidden pipe on that square. The march now
computes the exact crossing rank in either direction. On a ray spanning the
supported board, the index scanning a gate could also stop increasing. A
diagonal from the negative coordinate limit to its positive opposite hung
while entering a BLACK-input gate at `(128,128)`. The scan now divides long
legs into segments whose square indices remain exact.

Geometry regressions compared 2,160 pipe crossings with known ranks, including
720 hits and 1,440 misses. Another 3,132 comparisons used the original interior
squares in BLACK input, JZ and JZDEC bottom across the supported coordinate
range. Of those rays, 972 entered an interior. Positive and negative slopes
and both directions are included.

At the coordinate limit, a rounded distance could also put an escort on a
travel ray she did not occupy, or count a near-diagonal as protection. With
White queens on (−9007199254740991,0) and (2,0), the second queen guards
arrival at (1,0) from beyond the target. White can move the first queen
there. The planner used to reject that move as blocked. With queens on
(2,2) and (−9007199254740991,−9007199254740991), the remote queen cannot
guard (1,2). The planner now rejects that proposed escort leg.

The same coordinate range affected the ordering of two-leg queen routes.
An independent integer intersection calculation checked 31,654 bends on
4,068 endpoint pairs. The former planner misordered routes on 65 pairs and
put a longer route first on 47. The corrected planner returned every bend
in nondecreasing length order. All 16,272 point-on-segment checks also
matched the independent calculation, including 9,737 points on the segment.

## Local move coverage

The extended candidate lists contained 55,854 physical choices. Black played
3,299 during the attacking rounds. Each side made 15,554 moves including
the waiting tails, plus 7,062 in the independent first-move sweep. The first
sweep used R1 for 411 moves, R2 for 6,478 and R3 for 173. During the extended
attacking rounds their eligible/played counts were 7,036/152, 9,452/326 and
6,753/399. An action can also be the physical wait.

Each entry gives **eligible / played / played captures** for an original
Black pocket in the extended attacking rounds. The contact scope includes
the active block and blocks containing White's last departure or arrival.
Unlisted pockets supplied zero candidates.

| Component | Interiors in order |
| --- | --- |
| INC middle | 158/14/6, 208/12/4, 100/12/4, 136/12/4 |
| JZDEC middle | 141/8/8, 218/2/2, 232/0/0, 232/0/0, 232/0/0, 232/0/0 |
| Leaking right pipe crossing | 4/3/3 |
| JZ | 416/13/10, 491/9/9, 654/6/6, 346/10/10, 1,842/18/18, 726/10/10, 30/20/20, 30/10/10 |
| BLACK-input bottom | 142/6/6, 232/2/2, 250/0/0 |
| INC bottom | 551/57/40, 1,084/54/28 |
| JZDEC bottom | 1,843/92/76, 2,737/80/65, 4,240/8/8, 4,114/14/14, 3,871/24/19, 3,558/47/33 |
| Fifty-move gate | 140/4/2, 193/2/1, 145/2/1 |
| Right transition entrance | 108/18/9 |
| Right transition exit | 89/7/6 |
| **Total** | **29,725/576/434** |

[Evidence and reproduction](audit-storage.md#register-withdrawals-and-distant-queen-rays)
