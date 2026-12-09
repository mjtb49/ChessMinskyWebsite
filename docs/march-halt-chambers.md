# Black can defend more than one HALT

A rook in another HALT chamber can use its king's vacated square, and Black can change which chamber spends the next move. From 24 late positions on machines with two or three HALTs, White captured a king in **all 12,682 terminal continuations**. In 2,631 of them, a king in a different chamber from the approaching White queen fell first.

## Returning to the starting HALT clock

The original state queen can be partway through the starting clock when
Black first deviates. Two clocked programs started in HALT and admitted
register captures after 1, 3, 5 and 7 recorded plies. An eight-state
generated program (seed 192) had two HALTs. A three-state program placed
an INC loop and another HALT beside the starting HALT. R1 held
1,000,000,007 in both programs.

The eight-state runs opened with R1 capturing a White pawn. On the smaller
board each of the three registers separately made its first physical
capture. Black then used the same register and local-actor raid policy,
with physical king captures taking priority on every turn. The bound was
800 plies from the generated initial position.

| Recorded plies before Black's departure | Eight-state R1 raid, winning ply | Three-state R1, R2 and R3 raids, winning ply for each |
| ---: | ---: | ---: |
| 1 | 331 | 119 |
| 3 | 369 | 131 |
| 5 | 367 | 129 |
| 7 | 335 | 127 |

The original eight-state opening previously stopped after White reached
the starting clock again. A later departure in the same program stopped
at ply 356. In the smaller program R2 captured from (−255,−1425) to
(415,−755) on ply 4. The state queen stayed at (128,50) and the march
stopped at ply 104. White now checks the identities of the blocking and
travelling queens and the onward move against the resulting board.
After the same R2 capture, White moved the original queen from (128,50)
to (128,49) on ply 117. The travelling queen subsequently passed the
mark and White physically captured a Black king on ply 131. Each of the
16 runs ended in a physical king capture. Further Black strategies after
the first attack remain open. [Full games and reproduction](audit-storage.md#starting-halt-clock-raids)

## Native chamber defenses

Across ten unedited two- or three-HALT openings, Black had no king capture after White's first programmed move, and White kept every king safe against all 26 legal native HALT replies, each a king step. [Opening controls](audit-storage.md#switches-between-halt-chambers)

Each opening began at the generated starting position. A two-HALT machine used one JZDEC instruction. The three-HALT machine used two successive JZDEC instructions, so initial register values 0, 1 and 2 selected the left, middle and right chambers respectively. Both layouts were played with and without the fifty-move rule. Black first deviated by moving a king in another chamber on the arrival turn. In one preparation that king kept shuttling. In the other, Black alternated chambers, favored moving a rook onto its king's original square and avoided any move that exposed an immediate king capture. In the latter openings Black played 12 rook moves before entry on each unclocked board and 31 on each clocked board.

At the Black turn immediately before White's queen entered the selected cap, the probe forked every legal move of every surviving original Black actor belonging to any HALT cap. It then repeated the enumeration until White captured a king. Four additional trees began one Black turn earlier. Each node used its actual move history, including positions reached through different move orders. The checks covered the played Black and White plies, the assembled confinement and blockade rules, and any immediate Black capture of a White king. Registers, clock-gate bishops and pieces in other components were outside this inventory.

Each row gives **king captures / captures in another chamber**. The four earlier roots used the indicated preparation in parentheses.

| HALTs | Target | Clock | King shuttle | Rook preparation | One turn earlier |
| ---: | --- | --- | ---: | ---: | ---: |
| 2 | Left | Off | 133 / 25 | 133 / 20 | 552 / 100 (rook) |
| 2 | Right | Off | 133 / 25 | 133 / 20 | — |
| 2 | Left | On | 133 / 25 | 142 / 25 | — |
| 2 | Right | On | 133 / 25 | 142 / 25 | 266 / 45 (shuttle) |
| 3 | Left | Off | 502 / 107 | 502 / 107 | — |
| 3 | Middle | Off | 502 / 107 | 502 / 107 | — |
| 3 | Right | Off | 502 / 107 | 502 / 107 | 1,506 / 300 (shuttle) |
| 3 | Left | On | 502 / 107 | 538 / 122 | 3,144 / 667 (rook) |
| 3 | Middle | On | 502 / 107 | 538 / 122 | — |
| 3 | Right | On | 502 / 107 | 538 / 122 | — |

The search expanded 2,368 Black-to-move nodes and physically played 15,026 moves per color. Every Black move came from Interior 1 of a HALT cap. The columns below identify chambers from left to right, combining machines with two or three chambers. White's terminal captures came from 9,969 queen moves and 2,713 pawn moves. Black switched chambers at least once in 12,023 terminal lines, and used all three in 5,082.

| Original Black actor | First chamber | Second chamber | Third chamber |
| --- | ---: | ---: | ---: |
| King | 3,303 | 3,303 | 2,594 |
| Rook | 1,493 | 1,493 | 1,080 |
| Pawn | 868 | 416 | 476 |

In the clocked three-HALT middle game, the lead queen reached square 5 on ply 307. The left king stepped from (25,19) to (25,18). White entered the middle HALT. When the left king continued to (25,17), the White pawn on (26,16) immediately captured it. The same tactic applies to a king in the right chamber after the queen has already opened the middle one.

There were 29 terminal lines on White's first reply, 117 on the second, 506 on the third, 6,998 on the fourth and 5,032 on the fifth. The highest clock after a fork was five halfmoves. No branch reached either bound of eight Black turns or 12,000 expanded nodes per root. The late trees close the stated native-chamber model for these positions. They leave earlier play and other pieces' counterplay open. [Full traces and reproduction](audit-storage.md#switches-between-halt-chambers)

## Switching between two HALT clock gates

Earlier in the two clocked games, Black could sacrifice one gate bishop to draw a White queen into that gate, then attack with a bishop or pawn in the other gate. Four roots covered White's arrival on square 1 and her first clock-bishop capture in each of the two games. At each root the probe played every move of an original interior actor in either HALT clock gate, White's response, and every move in the other gate with its White response. All 3,796 second replies remained open at this two-turn cutoff.

| Approached HALT | Starting ply and event | First moves | Second moves | Longer lines to king capture | Other king captured in longer lines |
| --- | --- | ---: | ---: | ---: | ---: |
| Left | 133, arrival | 48 | 1,152 | 14 | 7 |
| Right | 133, arrival | 48 | 1,152 | 14 | 7 |
| Left | 165, bishop capture | 40 | 746 | 13 | 8 |
| Right | 165, bishop capture | 40 | 746 | 13 | 8 |

For the longer games the probe took the first opening from each group with the same gate, original pocket, piece type and captured piece type or quiet move. It made eight alternating attacks, favoring captures of White's last mover, then allowed up to 110 physical waits. All 54 lines ended in physical king capture in 22–48 plies. Black's 432 alternating moves captured eight White queens and 264 White pawns. Black subsequently made 548 waits. The highest clock in either experiment with these gates was 13 halfmoves.

For each gate separately, the first-turn counts for Interiors 1, 2 and 3 were **32, 32, 24**. The second-turn counts were **704, 666, 528**. In the 54 longer games the selected attacking moves from each gate were **73, 48, 95** by interior. Other interiors contributed zero attacking moves. The two-turn search played 3,972 moves per color, with shared prefixes counted once. The longer lines played another 980 moves per color.

After ply 165 of the left route, the left bishop took a pawn on (29,51). A White queen recaptured. The right bishop immediately took a pawn on (117,51), and a second White queen recaptured there. The left pawn on (31,63) then took White's queen on (30,62). White recaptured with the queen on (22,62), and eventually took the *right* king on (113,19). Thirty longer lines ended in the other king's capture. Strategies that leave the selected gate pair or choose other third and later attacks remain open. [Gate-switch evidence](audit-storage.md#switches-between-halt-chambers)

An independent physical replay found no immediate capture of a White king after any of the 9,854 nonterminal White moves it checked. It included both preparations, the chamber trees, the two-gate forks and their selected longer lines. It verified all 12,682 chamber wins against the captured king's identity, all 54 longer gate wins against the actual capture, and all 3,796 two-turn gate cutoffs against the still-open board. [Post-move replay evidence](audit-storage.md#switches-between-halt-chambers)
