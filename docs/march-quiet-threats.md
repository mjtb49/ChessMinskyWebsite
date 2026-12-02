# Quiet register threats and the final unclocked HALT lock

## Quiet register deployments

Black threatened the outside clock pawn or forked both travelling queens
from an empty square in 168 ways on 15 recorded march positions. All 168
games reached their physical endpoint. The same 168 openings also finished
when the starting quiet clock was set to 97. Each campaign ended with 141
king captures and 27 original lock-pawn captures on kingless machines.

The targets included every surviving White king, the first friendly piece
on each ray from a king, the tracked state queen, the clock pawn and the
tracked travellers. Across the 15 positions there were 215 target squares,
including 105 king screens. For each register, Black considered the integral
intersections of different queen lines to those targets. For collinear legs
the probe examined the two squares on each side of the register and target.
On the board after each quiet deployment it checked the threatened victims.
It played every deployment that attacked a king, screen, clock pawn or at
least two distinct targets. None could attack a king or its first screen.

| Position | Starting ply | Clock-pawn threats | Two travellers |
| --- | ---: | ---: | ---: |
| BLACK-input bypass | 177 | 11 | 3 |
| Clock gate | 133 | 13 | 0 |
| Collatz 20, JZ branch | 207 | 13 | 3 |
| JZ bypass | 213 | 9 | 3 |
| Kingless crossing | 179 | 6 | 2 |
| Nice 5, logic | 167 | 8 | 4 |
| Nice 5, roof | 173 | 8 | 0 |
| Number 9, register | 203 | 8 | 2 |
| Register raid | 141 | 6 | 2 |
| Repeated raids | 113 | 8 | 0 |
| Reported four-state clock | 217 | 11 | 6 |
| Reported JZDEC, kingless | 153 | 17 | 2 |
| Three registers, lower | 159 | 0 | 1 |
| Two HALTs, left or right (each) | 137 or 139 | 11 | 0 |
| **Total** | | **140** | **28** |

R1, R2 and R3 started 37, 59 and 72 games per campaign. Black pursued the
original victim, recaptured, or moved another register, then used local moves
or waits. Each game allowed 16 attacking rounds followed by up to 260 physical
waits. The checker inspected the actual plies, permitted captures, vacant-wall
budget and whether Black could immediately take a White king. At most 96
Black turns were needed. Each subsequent position used one ranked reply.
Unsampled exterior preparations and other later choices remain open.

| Result | Recorded clock | Starting clock 97 |
| --- | ---: | ---: |
| Physical plies per side | 10,918 | 10,301 |
| Candidate occurrences during the attacking rounds | 14,524 | 16,213 |
| Register candidates considered / played | 7,610 / 785 | 9,454 / 864 |
| White queens captured by registers / local actors | 6 / 42 | 5 / 33 |
| Games where Black took the original clock pawn | 141 | 130 |
| Highest quiet clock | 35 | 98 |

White took the attacking register immediately in all 28 double threats
and in one clock-pawn threat, with either starting clock. In the
BLACK-input bypass, R1 moved from (−94, −1072) to (159, −819).
It attacked queens on (159, −453)
and (159, −1012). The latter captured it on (159, −819). In the deadline
games all 168 first White replies reset the clock, including 113 pawn
moves and 56 captures. One pawn move was also a capture.

Each entry below gives eligible / selected local moves by original pocket.
Other pockets supplied zero local moves.

| Component | Recorded clock, Interiors 1 through N | Starting clock 97, Interiors 1 through N |
| --- | --- | --- |
| Ordinary clock | 264/72, 552/48, 1,526/48 | 264/72, 552/48, 1,526/48 |
| INC bottom | 222/48, 386/50 | 190/43, 342/48 |
| JZDEC bottom | 142/24, 230/24, 535/8, 463/8, 391/15, 300/24 | 142/24, 230/24, 535/8, 463/8, 391/15, 300/24 |

## When a register interrupts the unclocked HALT approach

A remote capture can activate a different wall while an earlier queen holds
the final lock flank. Recovery used to look for a closer bishop lock to
approach. Once on the HALT file, it exhausted that list and could stop with
a legal route into the chamber. Recovery now checks the actual visitor,
prior contact with the final lock, the physically available port and the
existing HALT waypoints. The visitor can continue through the open port
when the current wall has exhausted its approach. Each landing retains the
capture, confinement and king-safety checks.

The original two-turn survey found 129 wins, ten missing White responses and
two still-open lines at the limit of 180 physical waits. After the repair
all 141 lines finished within 195 Black turns under a 320-wait limit. A
second sweep played all 87 generated first moves at the five late positions,
followed by physical waits. White captured the king in all 87.

| Game | Positions after these plies | Two-turn lines | Late first moves, by ply |
| --- | --- | ---: | --- |
| Unclocked entrance | 67, 69, 77, 87, 91 | 57 | 87 → 22, 91 → 20 |
| Unclocked exit | 79, 81, 89, 91, 95, 99, 103 | 84 | 95 → 15, 99 → 16, 103 → 14 |

The two-turn runs selected 188 of 816 candidate occurrences and checked
4,728 physical plies per side. The wide runs checked 2,450 plies per side.
Both used contact radius two and included offers to travellers, register
captures and interpositions. The highest quiet count was 77. Counts across
the two surveys include overlapping prefixes.

| Original pocket | Two-turn eligible / played | Wide eligible / played |
| --- | ---: | ---: |
| Left transition entrance, Interior 1 | 226 / 8 | 24 / 24 |
| Right transition exit, Interior 1 | 133 / 28 | 18 / 18 |
| Bishop lock, Interior 1 | 28 / 8 | 5 / 5 |
| HALT top, Interior 1 | 22 / 8 | 2 / 2 |

In the from-start viewer replay, Black sacrificed R3 on (327, −587)
after White had reached the flank of the HALT lock. A native queen captured
the register. Once the new march stalled, the earlier visitor on (21,68)
reached the port on (22,67). White physically captured the king on ply 425.
[Commands and archived data](audit-storage.md#quiet-register-threats-and-the-final-unclocked-lock)
