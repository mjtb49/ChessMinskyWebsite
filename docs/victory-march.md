# White's victory march

After a Black deviation, the first physical move of an original non-state
White queen starts the march. The next White turn uses the normal responder
in the machine viewer. **Move**, the yellow preview, manual response matching
and automatic White play use the same proposal. Undo restores the preceding
activation. An unavailable route gives a reason and the viewer switches to
manual play. [Replay the assembled test games](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html)

## From a vacancy to HALT

In the unclocked four-state machine the first wall queen moves on ply 83.
Black's bishop lands on (331,64) on ply 84, attacking the undefended White
pawn on (332,65) and threatening the entrance on (330,63). White's state
queen takes it from (334,64) on ply 85. Against the
programmed Black king shuttle White takes the king on (25,18) on ply 139.
[Replay the bishop threat](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four&game=four-state-machine/transitions/transition_entrance_r.txt@308,54/interior-1&case=four-state-entrance-bishop)

The same defense works in both orientations of the transition entrance, with
and without WHITE input. A scan of the 56 construction templates found original
gate bishops in 30. The release fixtures include 29 of those types. The bishop
lock has no such starting fixture. Across 762 distinct release positions,
nine of 23,124 in-bounds bishop landings inside the permitted region threatened
an entrance or another chamber on the next Black move. All nine were answered
by a legal immediate White guardian capture. This scan covers the first
Black turn at the published activation positions. [Bishop-defense regression](../test/march/safety/march-bishop-defenses.js)

After a native wall queen moves, White searches the latest activated band for an exterior opening. Black king captures and the existing obligatory captures retain priority. A register interception can leave one White recapturer. She can continue alone on safe squares. If Black captures her too, White finishes the breach with available pieces or sends another pair from the active wall. [Manuscript references](manuscript.md)

In Small JZDEC, the queen on `(185,-1308)` has recaptured the gate pawn
that took her escort. A native guardian then captures the bishop on
`(191,-1304)` through the same opening. She is defending her own Interior 6.
After the register waits, the surviving escort moves up to `(185,-1307)`.
The pawn and rook below can advance, freeing a queen in the lower band.
If the guardian later leaves her pocket, she also needs the usual protection
for a travelling queen. [Physical replay and escort tests](../test/march/safety/march-local-guardian.js)

The JZDEC bottom-cap replay also covers two successive bishop captures of
wall pawns. The state queen has already removed Interior 6's receiving pawn.
The first two escorts hold their positions at that opening while White opens
an Interior 5 floor in the same band. Against subsequent Black king waits,
White captures the king on ply 275. [Two-bishop regression](../test/march/safety/victory-march-gate-recapture.js)

| Position | White's plan |
| --- | --- |
| First native move | Record the original placement and band. An arriving queen can remove a wall pawn. The new band activates when one of its own queens physically moves. |
| Vacancy inside the wall | Carry an existing vacancy through its own queen band to a usable opening. Use a vacant pawn or guardian square when the native vacancies cannot reach a safe opening in time. Sending another queen through a side exit requires an onward route for that pair. Recheck after every Black turn and count intervening White moves against the 40-move allowance. |
| Exterior floor | Push a boundary pawn into the vacancy. Bring a queen through the hole along a clear, guarded ray, then bring her escort. |
| Receiving wall | Aim for a clear file to the next horizontal divider or the bottom wall. Prefer a thin band that opens onto exterior space. Prefer an exterior roof. If that route is blocked, use a locally confined gate and target a pawn beside the receiving entrance. Look for a sideways or diagonal approach around obstructions. |
| Obstructed middle-wall exit | Move an earlier visitor aside where a queen staying near the wall can guard her. This frees both new escorts to descend. In the four-state example, a wall queen covers the visitor on `(306,-1095)` while the pair takes the lower pawn on `(293,-2276)`. [Middle-wall clearance tests](../test/march/routes/victory-march-middle-clearance.js) |
| Side of a stepped wall | An isolated Black corner pawn can hold back a vertical column of White pawns. The pair takes the corner pawn, clears the file and lets the column advance. A native queen leaves sideways as soon as the vacancy reaches her rank. |
| Register capture on a perimeter rook | When a native queen recaptures at the end of the sloping rook wall, move a neighbouring rook into the vacancy and bring up an escort. If two other registers intercept both travellers, bring the next available native queen forward through the cleared squares and refill her escort's square. [Left and right perimeter regressions](../test/march/routes/victory-march-perimeter-diagonal.js) |
| Intervening blocks | Bypass JZ blocks, BLACK input blocks and crossings. Any of them can be the first liberation. A required local capture keeps its own defender order. |
| Outside the machine | After exiting the bottom, take the pair around a side to an isolated roof pawn near HALT. Check for register entry before proposing each opening. |
| Transition area | A single queen can approach a bishop lock from the side. A closed pipe can require three aligned queens to challenge a defended pawn with a recapture available. The upper and lower assaults have different landing and support squares. |
| Several HALT states | Aim for the nearest HALT file, choosing the left one in a tie. Immediately take any physically capturable Black king. |
| No Black king or HALT destination | Stop the march after the first physical capture of an original Black bishop-lock pawn. Record its starting square, capture square and ply. The board remains available for manual play. |

**The vertical pipes in the logic and register blocks remain forbidden throughout the march.** Exterior routes take priority. If the exterior route cannot continue, White may open a shelf into one original local gate and cross that gate to activate the wall below. The exception identifies the placement and its original interior. Every move still passes the capture, immobility and confinement checks. In Small JZDEC, the receiving pawn on `(51,-1356)` stands beside the entrance and has a Black pawn defender on `(50,-1355)`. Inside the sealed transition area White can use vertical pipes. [Bishop-lock exchanges](../test/march/routes/victory-march-lock.js)

When the first release happens **inside a fifty-move-rule component**, White makes a hole in its bottom or side wall. One native queen travels outside toward the lock above the selected HALT state. If her exit is already on the HALT-facing side of the source lock, she skips that lock. If she exits on the far side, she can open it to cross its file. A kingless machine still aims for its first lock-pawn capture.

Squares under the stepped shoulder are already outside the component. In the left shelf, for example, White moves the vacancy above file 3 and advances the pawns in that file until `(3,3)` opens. The native queen on `(2,4)` steps onto `(3,3)`, then turns southwest to `(1,1)`. If the original state queen blocks a narrow side opening, she clears it so the released queen can pass. Coordinates here are local to the clock. [Clock release regressions](../test/march/clock/victory-march-clock-releases.js)

The **final approach to HALT** starts when White breaches the lock directly above that HALT clock. The marked interior route runs through `(4,26)`, `(22,26)`, `(22,14)`, `(18,14)` and `(4,14)`. The leading free queen takes the state queen’s role. If a bishop holds its gate, White can take the undefended critical pawn, release a local helper and use it to capture the bishop. Once a queen reaches the fifth square, the bottom vertical pipe leads into HALT. An available king capture ends the game immediately. [Clock landmarks](../src/playback/component-lines.js) · [Four-state finish checks](../test/march/clock/march-halt-clock-records.js)

At the upper gate the critical pawn is on `(7,23)`. The visiting queen covers
the bishop’s diagonal from `(5,25)` until a White pawn occupies `(7,23)`.
The lower gate uses `(15,11)` and `(17,13)` in the same way. White can use
a native queen already freed at that gate on an earlier visit. The upper
guard pawn on `(13,27)` can defend the original bishop on either `(12,26)`
or `(14,26)` if the bishop leaves and returns. The lower guard on `(9,15)`
likewise defends `(10,14)` and `(8,14)`. A released local queen can
take the closed bishop when a second free queen can legally take the guard
pawn after it recaptures. White checks all three positions for confinement
and blockade safety, including the position immediately after Black takes.
If the helper occupies the first marked square when the bishop recloses,
she steps forward on the same rank to make room for her escort.
If a guard pawn advances onto the marked rank, the leading queen can take it
and resume from that square. [Physical HALT-clock regressions](../test/march/clock/march-halt-clock-interior.js)

An open gate can leave a bishop aimed at the White pawn on local `(7,23)`
or `(15,11)`. Taking that pawn can give the bishop access to the entrance
or another interior. Before advancing, White checks which eligible piece
could actually recapture on the resulting board. A released queen can take
over that duty. At the lower gate White can first advance the pawn blocking
her helper's file. If Black takes the shield, White immediately captures the
bishop. If Black waits, White keeps the shield covered while another queen
advances. [Upper and lower gate regressions](../test/march/clock/march-halt-clock-shield.js)

The transition crossing contains an original Black rook. If it closes one wing,
the approaching queen can use a cleared wing to reach the opposing rook or
the pawn at the foot of the crossing. The four-state examples include a
three-move rook obstruction and a rook capturing the visiting queen before her
escort recaptures. The regression checks each legal original rook move at 12
positions per game, plus a physical king wait at each position. This covers
96 rook moves and 24 waits. In a third game the rook makes five moves between
the wings and guards the remaining flank. White takes the side pawn on `(24,19)`
and passes diagonally to `(21,16)`. The rook survives while White reaches the
king on ply 297. [Unclocked rook obstruction](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four&game=four-state-machine/transitions/diagonal_turn_l.txt@441,286/interior-1&case=four-state-machine-ply-153-crossing-rook) · [Clocked rook capture](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four&game=four-state-machine-fifty/transitions/diagonal_turn_l.txt@441,294/interior-1&case=four-state-machine-fifty-ply-189-crossing-rook) · [Sustained rook patrol](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four&game=four-state-machine/transitions/diagonal_turn_l.txt@441,286/interior-1&case=four-state-machine-ply-153-rook-patrol) · [Crossing regressions](../test/march/routes/march-crossing-rook.js)

In the fourth game the rook captures a queen on `(21,20)` and then takes the
White pawn on `(19,20)`. The surviving queen captures the rook from `(20,19)`
on ply 227. Both wings have this defense. When the rook can reach the central
file and change wings, a queen watches the foot while a second enters the open
wing. Each move still has to preserve the Black pieces' confinement.
[Play the side-pawn capture and recapture](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four&game=four-state-machine/transitions/diagonal_turn_l.txt@441,286/interior-1&case=four-state-machine-ply-153-rook-escape)

Choose **Local replies by the crossing rook** to inspect its legal moves
at each Black turn of the four games, from the first recorded challenge
position for as long as the original rook survives. Choosing a move shows
the board after White’s live reply. Select another legal rook move or a
physical king shuttle for Black’s next turn. **Run local reply and replay**
plays through to the result with king shuttles on subsequent turns.
[Try a different move in the surviving rook's patrol](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=rook&game=four-state-machine-ply-153-rook-patrol)

All 454 options shown across those four games were played to a Black king
capture. The queen-capture column counts choices where the original crossing
rook immediately takes a White queen. The surviving-rook column counts games
where it is still on the board when White takes the king.

| Reference | Rook moves | Queen captures by rook | King waits | Rook survives | White wins | Plies played | Longest continuation (plies) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rook guards the central passage | 16 | 0 | 3 | 4 | 19 | 1,646 | 94 |
| Rook captures the visiting queen, clocked | 9 | 1 | 2 | 1 | 11 | 1,846 | 172 |
| Rook patrols both wings | 305 | 39 | 44 | 170 | 349 | 15,896 | 94 |
| Rook tries to escape through the left flank | 66 | 1 | 9 | 25 | 75 | 6,130 | 94 |
| **All four** | **396** | **41** | **58** | **200** | **454** | **25,518** | **172** |

The 25,518 continuation plies contained at most 15 consecutive quiet
halfmoves. [Full local reply evidence](audit-storage.md#crossing-rook-replies-in-the-reviewer)

### Play a local defense at the HALT clock

Choose **Local defenses at the HALT clock** to see six full games.
**Next Black challenge** jumps between the two physical pawn recaptures in
the exchange game. The local-reply selector lists every legal move by an
original Black clock piece and a legal remote king shuttle on every Black
turn from the lock breach. Selecting a move plays it and White’s answer in
a background worker, then shows the resulting board. **Black’s next move
after White’s reply** lists the moves available in that position, including
the king shuttle. Leave it on **Continue with the recorded defense** to use
the reference policy, or select a second move and Black will shuttle the king
afterwards. **Run local reply and replay** plays the continuation. The URL
preserves both choices and the displayed ply. The crossing-rook collection
has the same controls. Each individual clock reply allows up to 100 White turns. [Replay both pawn
recaptures](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=clock&game=halt-clock-recapture)
· [Replay both bishops holding their gates](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=clock&game=halt-clock-wait)

The **Two consecutive bishop moves** group includes 51 lines across the six
references. Black can reclose a gate by a different diagonal or take the
pawn shielding an entrance after White has advanced. Both Black moves are
played on the board. White then continues against king shuttles. Every
line reached all five marks and a physical king capture.
[Replay the upper shielding-pawn capture](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=clock&game=halt-clock-opposite-gates&case=upperShield-17-1&run=1)
· [Replay the lower shielding-pawn capture](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=clock&game=halt-clock-wait&case=lowerShield-34-1&run=1)

After a named pair, the reviewer can show the position after White's
recapture and let you choose Black's third move. Across the 51 pairs,
the original defenders had 838 bishop moves and 86 pawn moves. Each
position also offered a king wait. White reached the king in all 975
continuations. In the lower-gate example, the bishop takes the shielding
pawn on ply 598. White recaptures on 599 and Black can advance the pawn
on `(27,51)` on ply 600.
[Play the third move](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=clock&game=halt-clock-wait&case=lowerShield-34-1&third=27,51_27,50&run=1&ply=600)

In the sixth game the lower bishop captures a wall pawn while the upper
bishop returns to block the visitor. White takes the lower bishop. The
upper guard later captures White’s released queen on local (12,26). Her
escort recaptures, a White pawn takes the third bishop and White captures
the king on ply 385. Selecting an individual Black alternative in this
game makes Black wait with the king on subsequent turns. [Replay the three-bishop defense](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=clock&game=halt-clock-opposite-gates)

Under the first game, **Sustained local defenses** offers 48 variations.
All 48 reached the king through the five marks in 22–56 plies.
[Play variation 48](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=clock&game=halt-clock-recapture&case=seed-48&run=1)

Under the second game, **Sustained local defenses** offers 96
reproducible variations. Black chooses among the original local actors and
the remote king shuttle on each turn, with a bias toward taking a queen or
switching a gate bishop. All 96 games reached the five marked squares, exited
downward and captured the king within the 125-White-turn budget.
[Play variation 3](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=clock&game=halt-clock-wait&case=seed-3&run=1).
Three more reference games start with a gate already opened at the first
release. Each includes 24 sustained variations. All 72 reached the king
through the five marks. [Play a previously opened clock after a register raid](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=clock&game=halt-clock-505-register&case=seed-1&run=1)

When the original lock pawns have been removed, the side of approach can
still matter. In the four-state game with the first deviation at ply 497,
leaving the flank on (23,76) directly for the entrance would let a Black
pawn push and threaten the queen there. White returns to the cleared flank
on (21,76), enters from that side, reaches square 5 and takes the king.

The single-reply sweep covers every move the reviewer offers on each Black
turn after the lock breach in all six references. The interior columns count
moves by original defenders from that pocket. Each Black turn also offers one
king wait. After the selected move, Black follows the reference's policy.

| Reference | King waits | Interior 1 | Interior 2 | Interior 3 | Bishop moves | Pawn moves | King captures | Longest continuation (plies) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Both guard pawns recapture | 46 | 322 | 192 | 276 | 727 | 63 | 836 | 92 |
| Both bishops hold their gates | 44 | 318 | 216 | 264 | 708 | 90 | 842 | 88 |
| Previously opened, ply 497, king wait | 32 | 222 | 96 | 192 | 444 | 66 | 542 | 64 |
| Previously opened, ply 497, register raid | 32 | 222 | 96 | 192 | 444 | 66 | 542 | 64 |
| Previously opened, ply 505, register raid | 34 | 238 | 215 | 204 | 587 | 70 | 691 | 68 |
| Upper bishop recloses while the lower gate attacks | 31 | 27 | 196 | 222 | 418 | 27 | 476 | 88 |
| **All six** | **219** | **1,349** | **1,011** | **1,350** | **3,328** | **382** | **3,929** | **92** |

White passed all five marked squares, exited through the bottom pipe and
physically captured a Black king in all 3,929 games. The complete
continuations used 136,632 plies from their selected Black turns.
The two-turn sweep then gave Black every legal local move and a king wait
again after White's first reply. White answered all 77,705 choices.
The interior and king-wait columns count both levels. The last two columns
count the terminal captures and the unfinished leaves at this search depth.

| Reference | First moves | Second moves | Interior 1 | Interior 2 | Interior 3 | King waits | Kings captured | At two-turn limit |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Both guard pawns recapture | 836 | 16,029 | 5,721 | 4,074 | 6,195 | 875 | 77 | 15,959 |
| Both bishops hold their gates | 842 | 16,411 | 5,795 | 4,416 | 6,165 | 877 | 93 | 16,327 |
| Ply 497, king wait | 542 | 9,365 | 3,539 | 1,762 | 4,041 | 565 | 93 | 9,281 |
| Ply 497, register raid | 542 | 9,365 | 3,539 | 1,762 | 4,041 | 565 | 93 | 9,281 |
| Ply 505, register raid | 691 | 14,137 | 4,649 | 4,474 | 4,989 | 716 | 93 | 14,053 |
| Upper bishop recloses while the lower gate attacks | 476 | 8,469 | 556 | 3,587 | 4,296 | 506 | 2 | 8,468 |
| **All six** | 3,929 | 73,776 | 23,799 | 20,075 | 29,727 | 4,104 | 451 | 73,369 |

Every one of the 73,776 second choices was evaluated on the board after
White's live reply. A full continuation to king capture is recorded for the
single-move sweep and the 51 named bishop pairs. The two-turn sweep stops
after White's second response. Longer arbitrary combinations remain unproved.
[Search bounds and complete local records](audit-storage.md#local-black-replies-at-the-halt-clock)

The final chamber was also tested with Black free to move every native
piece there once White reached square 5. In each of the six clock
references there were 12 king moves, six rook moves and four pawn moves
across the entire resulting tree. All 14 branches per reference ended in
physical king capture within eight plies. Each reference offers all 14
lines in its HALT chamber group. White's replies are computed from the
selected board. [Replay the defending rook and king](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=clock&game=halt-clock-wait&case=chamber-14&run=1)
· [HALT chamber probe](../tools/march/probes/probe-halt-chamber.js)

## Recorded games

The BLACK-input block contains a finite blue vertical passage on local file 35, ranks 51 through 79. It lies entirely inside the component. A traveller that reaches (35,80) can take the receiving pawn horizontally on (37,80) and clear the file for a native queen. The gate exception preserves the ban on descending through this passage.

The reviewer reconstructs each starting board and verifies every recorded move, capture and halfmove clock. The table gives the first native-queen move and last ply for the current 30 games on machines with up to 20 states. Twelve games follow a different route under the current strategy. Their menu includes **Archived reference game** for the earlier moves used by interception trials. Links saved with a specific ply before this update open that reference. [Publication and reproduction](audit-storage.md)

| Physical game | First activation | Last ply | Outcome |
| --- | ---: | ---: | --- |
| [Critical crossing in the logic block](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=critical-crossing) | 51 | 285 | White captured the king |
| [Transition entrance with a closed HALT lock](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=transition) | 99 | 203 | White captured the king |
| [Transition exit above HALT](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=halt-exit) | 111 | 215 | White captured the king |
| [Transition exit with an open HALT lock](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=open-exit) | 111 | 215 | White captured the king |
| [Transition exit under a register-queen raid](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=register-raid) | 111 | 265 | White captured the king |
| [Repeated register raids at the side wall and bottom corner](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=repeated-raids) | 111 | 261 | White captured the king |
| [Missed defense in the HALT clock gate](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=clock-gate) | 115 | 219 | White captured the king |
| [King-capture control inside HALT](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=halt-chamber) | — | 115 | White captured the king |
| [Register counterattack during the HALT threat](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=halt-counterattack) | 113 | 117 | White captured the king |
| [Transition entrance without clock gates](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=unclocked-entrance) | 67 | 95 | White captured the king |
| [HALT lock closure without clock gates](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=unclocked-exit) | 79 | 107 | White captured the king |
| [Upper gate of the JZDEC bottom wall](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=jzdec-bottom) | 57 | 223 | White captured the king |
| [Two register queens attack the exterior escort](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=pair-exchange) | 57 | 231 | White captured the king |
| [Pass the JZ block on the way to the middle wall](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=jz-bypass) | 31 | 337 | White captured the king |
| [Pass the BLACK input block on the way to the middle wall](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=black-input-bypass) | 31 | 329 | White captured the king |
| [Leave the JZDEC top beside a pipe and bypass the JZ block](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=jz-pipe-side) | 27 | 355 | White captured the king |
| [Leave the BLACK state top beside a pipe and bypass the input block](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=black-pipe-side) | 27 | 253 | White captured the king |
| [Bishop-lock target in a repeating INC machine](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=kingless-entrance) | 99 | 107 | Bishop-lock pawn captured |
| [Critical crossing in a repeating INC machine](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=kingless-crossing) | 51 | 195 | Bishop-lock pawn captured |
| [Five-state Nice machine · logic-block descent](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=nice-5-logic) | 51 | 291 | White captured the king |
| [Three registers enter through the logic diagonal](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=three-register-logic) | 51 | 315 | White captured the king |
| [Three registers enter through the register diagonals](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=three-register-lower) | 51 | 309 | White captured the king |
| [Five-state Nice machine · register queen blocks the ascent to the roof](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=nice-5-roof) | 51 | 309 | White captured the king |
| [Nine-state Number game · register-block descent](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=number-9-register) | 31 | 333 | White captured the king |
| [Thirteen-state Collatz · exterior escort](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=collatz-13-exterior) | 31 | 357 | White captured the king |
| [Twenty-state Collatz · two-register counterattack in the logic block](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=collatz-20-crossing) | 51 | 303 | White captured the king |
| [Twenty-state Collatz · release in the JZ entry gate](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=collatz-20-jz-entry) | 135 | 449 | White captured the king |
| [Twenty-state Collatz · release after the missed JZ branch defense](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=collatz-20-jz-branch) | 137 | 455 | White captured the king |
| [Two HALT states · capture the left king](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=two-halts-left) | 111 | 215 | White captured the king |
| [Two HALT states · capture the right king](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=two-halts-right) | 111 | 215 | White captured the king |

White captured a Black king in 28 games. Both kingless games end on the first capture of an original transition-lock pawn. The bound is 500 physical plies after deviation. These are played examples against the indicated Black policies.

### Black blocks or captures an escort

On every White turn, take an available original Black register queen when
the capture is permitted. A marching queen can leave her partner's guard to
do so, including when another register can take either queen in reply. Apply
the same rule to a second or third offer before resuming the journey. The
capture still has to preserve the blockade, the roof and local confinement,
respect unsafe targets and avoid the forbidden pipes. King capture and
immediate confinement duties retain priority.

In the reported clocked four-state position, White plays
`(864,-2287) × (-27,-2287)` on ply 229. Either surviving register may move
on the next Black turn. The physical regressions continue through the roof
to the HALT king with the original travellers, after either one is taken,
after both are taken, and after three consecutive register offers. Replaying
the game from the start also exercises this priority earlier. White can
already take the first register from `(448,-2285)` on ply 215.
[Reported game and challenged continuations](../test/march/replays/four-state-clock-register-march.js)

Against physical Black waits from ply 229, a native roof queen activates
on ply 257 and White captures the king on ply 363. In a separate 13-state
Collatz interposition, White takes the register blocking her ray. A second
register takes her partner, White recaptures it, and the king falls on
ply 353. [Collatz interposition replay](../test/march/safety/victory-march-interference.js)

White tracks the queen that actually guarded the departure square, when
there was one. That queen can come from the same travelling pair or still
stand in a wall. For a quiet reunion White checks the former square and
intersections of the two queens' rays. If two pairs split, White can restore
each in turn. A third surviving queen can hold her position while the
original pair advances. When a blocked opening needs a fresh pair, the
next queen can refill the breach and capture a register still holding it.

When an original register takes a non-state White queen during the march,
White tries safe queen recaptures first while that register stays on the
capture square. This also applies after an intervening mandatory reply.
On the stock Small BLACK I/O board White can capture a second register with
the pawn on (121, −47), then take the first on (122, −45) with the queen on
(117, −50) after Black moves elsewhere. If the interceptor leaves and later
returns quietly, the original exposed defender order applies. A register can
also offer itself on an empty staging square. [Physical exchange tests](../test/march/replays/march-stock-black-sacrifices.js)
If a pawn has to take there, the responder follows that pawn through the actual
history and checks whether advancing it reopens a legal route. At an upper
opening it checks the diagonal through the breach before sending the escort.
At a blocked route it can also test two pawn pushes or move a displaced
rook, bishop or knight to a nearby safe square. Only the first checked move
is played. White recomputes the route after Black's reply.

In the two three-register examples, each original register queen physically travels along a construction diagonal into the machine. Under **Next Black challenge**, a dashed line shows the queen move that White would have played after a legal Black wait. Stepping forward shows the live response to the actual interposition or capture. [Logic-block raid](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=three-register-logic) · [Register-block raid](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=three-register-lower)

The nine-state Number game and the 13- and 20-state Collatz fixtures include obstructions at later walls. Seven alternate games send a register to raid a corner. Use **Next Black challenge** to inspect the actual move on the board. [Larger JZDEC example](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=collatz-20-jz-entry) · [Corner raids](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=raids)

Nine further physical obstruction tests use the 5-, 9-, 13- and 20-state
machines. An original register interposes on a recorded queen ray inside
the register block in four cases and outside the machine in five. In the
13-state exterior case, a second original register first moves to
`(3375,−8711)` and defends the interposition on `(3373,−8709)`. White
captured the king in all nine cases within 257 plies after the block.
Black made five subsequent physical captures of White queens. The
longest quiet run was 71 halfmoves. The test records the source ply and
target for each choice, with seed `2026-11-25:legal-crossing-obstructions:1`
and a 360-ply continuation limit. In two 20-state cases the current White
reply to the control wait advances a different pair. Against the actual
interpositions, White immediately takes the register and captures the king
135 or 163 plies after the block. The dashed line in the reviewer shows
the original reference move. Select **Physical line** under one of the
five original games. In **Simulated register captures**, the alternate lines follow their
original game and list the eligible moves after their first different Black
turn. Earlier moves can be inspected under the original game. The 161
individual interceptions and five successive-register cases all ended in a
physical king capture. Four of the nine variations have no eligible move
after divergence. The checker replayed all 166 histories, including their
original prefixes, across 65,014 plies. The largest observed vacancy bound
was 23 White turns.
[Defended exterior block](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=collatz-13-exterior&case=collatz-13-exterior-block-217-guarded) · [13-state interception test](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=captures&game=collatz-13-exterior-block-87&case=107) · [Reproduce the nine physical blocks](../test/march/replays/march-varied-physical-blocks.js)

### Register sacrifices at an opening

On the stock Small BLACK I/O machine, Black's first deviation occurs on ply 32. Later a register moves from (122, −70) to (122, −45). On ply 110 it can capture the queen that just left the wall. White's prescribed queen recapture comes from (117, −50). The player can also take with the pawn from (123, −46). If Black offers the register on the same empty square four plies earlier, that pawn is the only legal capturer. Moving it from (122, −45) to (122, −44) reopens the diagonal. The three recorded games reach the first original bishop-lock pawn on (111, 85) on plies 311, 315 and 307 respectively. The reviewer opens each history on the register's arrival. [Preferred queen recapture](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=sacrifices&game=small-black-queen-recapture) · [Played pawn recapture](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=sacrifices&game=small-black-pawn-recapture) · [Earlier offer](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=sacrifices&game=small-black-early-offer)

Eight further games compare a register occupying an empty opening with a register capturing a queen there. They cover an INC crossing, the JZDEC middle wall and lateral entrances to JZDEC Bottom and INC Bottom on the nine-state Number machine. At the two lateral entrances, a White pawn takes the register in the empty-square case. When Black captures the newly activated queen there, another White queen recaptures. All eight games reached a physical king capture. [JZDEC entrance before the queen leaves](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=sacrifices&game=jz-bypass-exit-offer) · [Number 9 after Black takes the queen](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=sacrifices&game=number-9-register-exit-capture) · [Opening-sacrifice interception trials](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=sacrifice-captures)

If an earlier pair is captured, its replacements can use up all the native queens on the short diagonal behind a lower opening. A neighbouring queen can move onto the empty diagonal while the lead waits under guard, then join her through the same opening. After the register offer in the INC crossing, two more registers capture the first pair on (167, −496). A replacement queen refills the diagonal from (165, −262) and follows her partner through (167, −263). [Protected refill regression](../test/march/safety/march-register-opening-offers.js)

### The defended Small JZDEC gate

Between two vertical pipes a pair can be cut off from every permissible exterior opening. The gate route targets the pawn on (51, −1356), beside the entrance on file 52. In the 173-ply stock Small JZDEC replay White takes that pawn from (51, −1352) on ply 95. Black takes the visitor from (50, −1355) on ply 96. White's escort takes the defender from (51, −1351) on ply 97, clears the file, and the receiving wall releases a native queen. White eventually takes the first original bishop-lock pawn. The starting position puts two real middle-wall queens above the receiving wall and preserves the stock machine's other pieces. [Replay the gate capture at ply 96](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=gate&ply=96)

The second game starts on the original Small JZDEC board. Black deviates on ply 14. At the corresponding gate on file 139, White captures the entrance-adjacent pawn on ply 187, Black's pawn from (138, −1355) captures the queen on ply 188, and her escort recaptures on ply 189. The first original bishop-lock pawn falls on (287, 65) on ply 267. [Inspect the exchange from the original starting board](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=gate&game=stock-jzdec-from-start&ply=188)

The gate capture collection branches independently at each non-state queen move from native activation through the approach to the transition area. There are 72 such moves in the prepared file-51 game and 101 in the file-139 game from the starting board. Each game also has a successive-capture test with three original registers. On file 51, a register can occupy the captured gate pawn's square after taking the first pair. White can challenge it there even when the local pawn defends it. If the register comes out to take another visitor, White recaptures and opens the receiving wall. If it stays, White takes it and can replace the visitor after the pawn recaptures. These moves use the ordinary capture and confinement checks. [Replay the three-register branch on file 51](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=gate-captures&game=small-dec-gate-interception&case=95-chain) · [Gate capture regressions](../test/march/safety/victory-march-gate-captures.js)

### Static crossing approaches

The separate geometry inventory examines every placed crossing in nine original boards. A candidate has an original departing queen, an available diagonal launch, a horizontal or diagonal turn and a clear file to an admissible pawn on the next divider. The physical ray checks exclude gate interiors and forbidden vertical channels. An approach to the first divider can still enter a band whose lower face has no onward route.

| Machine | Placements with an approach | Sectors with an approach | Critical-release sectors with an approach | Openings with an approach |
| --- | ---: | ---: | ---: | ---: |
| small-inc | 32/32 | 128/128 | 12/12 | 648/812 |
| small-dec | 50/50 | 200/200 | 16/16 | 996/1,244 |
| small-black-io | 16/16 | 64/64 | 5/5 | 318/397 |
| four-state-machine-fifty | 104/104 | 416/416 | 33/33 | 2,070/2,585 |
| nice-5 | 140/140 | 560/560 | 45/45 | 2,790/3,485 |
| number-9 | 434/434 | 1,736/1,736 | 105/105 | 8,442/10,493 |
| collatz | 698/698 | 2,792/2,792 | 157/157 | 13,506/16,769 |
| collatz-false | 1,031/1,031 | 4,124/4,124 | 201/201 | 19,764/24,491 |
| collatz-20 | 1,492/1,492 | 5,968/5,968 | 257/257 | 28,398/35,137 |

The 20-state example adds a connected four-state prelude to the 16-state Collatz program. The two registers modified by the prelude return to their initial values before entering the original start state. In a separate Small JZDEC game a protected pair moves from an opening on file 192 to file 137 of the middle wall. [Physical detour regressions](../test/march/routes/victory-march-detours.js) · [Static survey](../tools/march/probes/probe-march-crossing-geometry.js)

## Safety and move limits

In the [reported JZDEC game](../test/fixtures/jzdec-bottom-cap-march.txt), the
queen on `(207,-1298)` fills `(208,-1297)` on ply 111. The active band carries
one vacancy for 19 shuffles and its floor opens on ply 149. Replaying the
original 170 plies gives a second starting point. The surviving queen steps
from `(185,-1308)` to `(185,-1307)`, making room for the pawn, rook and next
native queen. Against the recorded register shuttle and a physical Black wait
after that register falls, the two continuations reach the original lock pawn
on `(287,65)` on plies 283 and 253 respectively. This preset has no HALT.
The main viewer regression enters Black's transcript moves, plays White with
the Move control and checks the final march-complete state.
[Exact transcript and viewer replay](../test/march/replays/jzdec-bottom-cap-counterplay.js)
If a register interrupts the gate exchange by offering itself on
`(209,-917)`, White takes it. After the gate pawn takes the first visitor,
the other queen still recognizes the gate from the arrival history and
recaptures on `(185,-1308)`. This branch reaches the lock pawn on ply 277.
The [counterplay workflow](march-counterplay.md) also varies Black's moves
and records the position immediately after each ply. In two further games,
Black prepared both remaining registers to intercept the pair outside the
perimeter. The captures took place on the left at `(-48,-1152)` and on the
right at `(381,-503)`. Both games required two new native travellers.
Against continued physical waits, the left replacements reached the lock
pawn on ply 251 and the right replacements on ply 235.

The history check requires an immediate interception when a local actor
still in its pocket threatens to
escape on its next move. An actual forbidden arrival, the release of an
originally immobile non-pawn or an independent escape by a second actor
still fails the corresponding check. [Interception and Undo regressions](../test/march/safety/march-bishop-defense.js)

A departing pair keeps mutual guard during ordinary travel. A register
exchange can leave one queen to finish the handoff. She can also challenge
a pawn at the receiving entrance when the only additional defenders are
pawns or bishops from the authorized pocket. The proposed capture and
possible local recaptures must both preserve confinement. If both visitors
are lost, White can complete a breach with the receiving pawn and rook, or
send replacements through the cleared floor or upper diagonal. An earlier
visitor obstructing the current route may move to clear it.

The 40-White-move allowance ends at the usable vacancy. A pawn push or capture resets the quiet clock. The finite planner checks reachable squares of original Black actors and newly enabled pawn moves on the assembled board. It also checks the position immediately after a Black capture, before White can undo an exposure by recapturing. In a sealed bishop lock, the original flank pawn can take a native queen on the central entrance if a verified physical White recapture is available. White must take that pawn on the next ply unless she captures a king. The check follows the lead queen and its guard if Black waits. A general bound for this implemented responder against every defense is open.

### Simulated register captures

The **Simulated register captures** collection starts a separate branch immediately after each eligible move by a non-state queen, from first activation until the first such queen reaches the sealed transition area. A live original register is moved onto that queen regardless of distance or intervening pieces. The position loses the captured White queen and the register keeps its identity. Every subsequent White move uses the machine responder. Black can make further legal interceptions. An additional branch at the first breach (or first eligible move) lets up to three different original registers make successive simulated captures. With no live register there is no capture point.

The selector lists each eligible source ply. Recorded results identify the outcome, distinct simulated registers and continuation length. **Recompute and replay** checks that result in a background worker and opens the board at the simulated capture. A case marked **Run and replay** computes its continuation on demand. Budgets and measured counts are stored with the collection. [Standard capture tests](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=captures) · [Four-state capture tests](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four-captures) · [Corner-raid capture tests](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=raid-captures) · [Capture runner](../tools/march/evidence/test-march-captures.js)

Across the 30 standard games, all 1,179 single-capture trials and all 18 successive-capture trials reached their objectives. White captured a king in 1,136 trials and a bishop-lock pawn in the other 61. Across the seven corner raids, all 329 single-capture and seven successive-capture trials reached a king. The longest of these continuations took 334 plies. These counts use the physical histories and Black waiting moves saved with the games. [Capture evidence and runtime versions](audit-storage.md)

### Checking the clocks and queen paths

Across both four-state constructions, all 8,711 single-capture and 145 successive-capture trials reached the king. Every successive trial used all three original register queens. The longest continuation took 380 plies against a 500-ply budget. All 4,956 clocked trials continued from before the first HALT-lock contact using the marked clock route. The collection records the responder version on each branch. [Four-state trials and an INC handoff under three interceptions](four-state-march.md#interceptions-during-the-march)

The trace checker recomputes the quiet clock from the physical opening moves, follows it through activation and each simulated interception, and checks every subsequent White queen segment against the vertical-pipe rule. It applies the 100-quiet-ply limit on boards both with and without the fifty-move rule. For each activated band it also looks for an already open face, the move creating an opening, or a native queen physically leaving. The number of earlier White turns gives an upper bound on the time needed to reach a usable vacancy. [Trace checker](../tools/march/evidence/check-march-capture-traces.js)

| Completed capture collection | Traces checked | Highest quiet clock | Largest observed vacancy bound |
| --- | ---: | ---: | ---: |
| Standard games | 1,197 | 71 | 26 White moves |
| Bottom-corner raids | 336 | 71 | 21 White moves |
| Small JZDEC gates | 175 | 71 | 7 White moves |
| Four-state games | 8,856 | 81 | 39 White moves |
| Four-state guarded entrances | 9 | 71 | 31 White moves |
| Opening sacrifices | 1,057 | 71 | 34 White moves |
| Additional physical blocks | 166 | 71 | 23 White moves |

The opening-sacrifice histories replayed through 345,777 plies. The two native helper bands in a closed HALT clock open the marked route for the next queen. Their work appears in the separate five-square check. In the standard, corner-raid, guarded-entrance, opening-sacrifice and extra-block trials, these helper intervals ended in a handoff within 18 White turns or a king capture within 12. Two other standard wall activations ended in an immediate handoff. In 56 corner raids, the handoff came within 18 White moves without a directly observed vacancy in the previous band.

Of the 216 physical four-state source games, 214 reached a native activation. Their highest quiet clock was 81 halfmoves and the largest observed vacancy bound was 38 White moves. Another 306 intervals ended in a handoff or a king capture within 36 White moves. Every physical queen path passed the pipe check. [Full trace evidence and reproduction](audit-storage.md#checking-recorded-march-traces)

## Four-state interiors

Both versions of the four-state preset have a separate row for every placed interior. The gallery includes the complete critical-pawn example, the individual Black-turn probes and any comparison with a later register assault. Each pass-through row explains the absence of a critical defense on this main line and links to the physical passage. [Four-state coverage](four-state-march.md) · [Inspect interiors](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four)

## Tests that stop at the first exit

The release tests replay a recorded setup and its moves on an assembled board. If the release audit ended when a queen gained a move, the test plays that move to establish the activation. It then calls the live White responder until a native queen crosses the opening, with a guard and an onward square where required. All 895 retained fixtures reached a first departure. The reviewer reconstructs each original activation seed and plays its continuation on demand. [Release cases and coverage](march-component-escapes.md) · [Replay first departures](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=exits)

The outside-entry tests place a protected pair above an exposed receiving wall and retain the construction’s three register queens. Black makes legal king moves. White must capture the entry pawn, move the visitors aside, activate a native queen and physically leave the same band. The 105 tested files include 47 on the INC-to-HALT machine, 42 on JZDEC-to-HALT and 16 on BLACK-input-to-HALT. Additional tests exercise a lateral entrance at JZDEC bottom (117,51), a thin floor at (153,9) and openings above gate rooms that require authorization for that specific interior. [Replay the 105 outside entries](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=outside) · [Stepped walls](../test/march/routes/victory-march-terraces.js)

The clock tests follow eight compact release positions in each clock template, including a bottom corner, a lower shelf and two side openings. They check the physical hole, the identity of the travelling queen and every segment of her exterior approach. Against a remote king shuttle, all 36 ordinary releases reached the bishop lock **above HALT** within 40 White moves of activation. All 29 START releases reached it within 33. Each newly attacked lock lay between the previous lock and HALT. Run `node tools/march/probes/probe-clock-release-locks.js --full` with the local release archive, or omit `--full` for the compact cases. [Clock-gate regressions](../test/march/clock/victory-march-clock-releases.js) · [HALT-lock approach probe](../tools/march/probes/probe-clock-release-locks.js)

## Reproduce and inspect

Run `npm run web` and open **Debugging tools → Replay White's victory march**. Choose a collection, game and test in the inspector. Jump to the deviation, first release, later activations, Black challenges or final ply. **Hide inspector** expands the board to the full window while keeping playback, zoom and the timeline available. Drag or use W/A/S/D to pan, Q/E to zoom and F to fit. Holding the mouse anchors keyboard and wheel zoom at the cursor.

```powershell
node tools/march/probes/probe-victory-march.js --only=critical-crossing --timings
node tools/march/probes/probe-victory-march.js --workers=4 --publish
node tools/march/probes/probe-march-crossing-geometry.js
node tools/march/probes/probe-march-stock-gate.js
node tools/march/probes/probe-four-state-interiors.js discover
node tools/march/probes/probe-halt-clock-defenses.js --deviation=189 --style=recapture --continue
node tools/march/probes/probe-halt-clock-defenses.js --deviation=493 --style=wait --continue
node tools/march/probes/probe-halt-clock-defenses.js --deviation=189 --reference=halt-clock-opposite-gates --style=wait --continue
node tools/march/probes/probe-halt-clock-defenses.js --deviation=493 --seeds=96
node tools/march/probes/probe-halt-clock-pair-witnesses.js --finish
node tools/march/probes/probe-halt-clock-defenses.js --publish
node tools/march/evidence/test-march-captures.js --workers=8 --publish
node tools/march/evidence/test-march-captures.js --four --workers=8 --publish
node tools/march/evidence/test-march-captures.js --gates --workers=8 --publish
node tools/march/evidence/test-march-captures.js --only=critical-crossing --ply=109
```

Full continuations remain in ignored local evidence. The main machine viewer loads its own strategy independently of all review collections. [Audit storage](audit-storage.md)
