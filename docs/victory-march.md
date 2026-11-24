# White's victory march

After a Black deviation, the first physical move of an original non-state
White queen starts the march. The next White turn uses the normal responder
in the machine viewer. **Move**, the yellow preview, manual response matching
and automatic White play use the same proposal. Undo restores the preceding
activation. An unavailable route gives a reason and the viewer switches to
manual play. [Replay the assembled test games](http://127.0.0.1:4173/victory-march-review.html)

## From a vacancy to HALT

The manuscript's vulnerability argument explains why a few travelling queens
can release fresh pieces at each wall. Its assembly argument supplies an
order of attack. Choosing a playable next move also requires the position of
the vacancy, the current Black guards and the shape of the next wall.
In particular, a pair can turn a corner in open space only if each individual
move leaves both queens guarded. The queen making an actual recapture may
stand alone. If Black takes her too, White sends another pair from the
current wall.
[Manuscript references](manuscript.md)

| Position | White's plan |
| --- | --- |
| An original wall queen has moved | Remember her original placement and wall band. A visitor entering a component leaves ownership with its original queen until a native queen actually moves. A physical breach, pawn push, rook clearance and native queen move can activate a lower tier of the same component. |
| Vacancy inside the latest wall | Search from vacant queen squares to a usable pawn opening. Breadth-first search counts White queen moves, including a slide across several already empty squares as one move. Recheck the first move against the actual position. Intervening White replies count against the 40-move allowance. |
| Horizontal pawn line | Push a boundary pawn into the vacancy and use the resulting diagonal opening. A breach on a vertical side wall can already supply an opening after a register-queen capture and recapture. |
| Stepped or divided wall | Prefer progress downward. If the lower opening cannot be reached in time, use a prepared upper face or pull its rook into the vacancy. A queen can take the neighbouring isolated pawn through that gap. Re-enter the next band from above. |
| Next horizontal wall | Choose an isolated Black pawn on the divider between the logic and register blocks, or on the bottom wall if the pair is already below the divider. Test clear files across its width. Either queen can move sideways or diagonally while the other guards her. At the wall, capture the pawn, clear the file, push the White pawn, lift the guardian and move a native queen. |
| Intervening components | Pass around untouched JZ blocks, BLACK input blocks and pipe crossings. Any of these can itself be the first release after Black's deviation. After one crossing activates, the march never activates a second. A higher-priority capture may require an untouched block's guardian. Among otherwise equivalent guardians, use one that leaves the block closed. |
| Exterior | Go around a side of the machine to an isolated pawn on the roof near HALT. When a roof square is vacated, check the upward connection from the interior along its file and both diagonals for a possible register incursion. |
| Transition area | Inside the enclosure a queen can fight alone. Approach a bishop lock from the side, take the designated pawns and reach the HALT file. A clock gate below the lock can require a separate wall opening. The final move physically takes the Black king. |
| Several HALT states | From the active band, aim for the nearest HALT entrance file, choosing the left one in a tie. A HALT cap or its clock gate leads into its own chamber. All HALT chambers count as protected interior. A legal capture of any Black king immediately ends the game. |
| No Black king or HALT destination | Continue to the first physical capture of an original Black pawn belonging to a transition bishop lock. The viewer records its lock, starting square, capture square and ply. The position stays playable. |

A closed transition lock also has a conditional pipe attack when three
mobilized queens from the active wall already line up on its file. White
challenges a pawn, verifies the available recapture and attacks the flank.
The upper and lower entries use different squares. Delayed Black captures
must be answered on the changed board. The local tests exercise immediate
captures, delayed captures and waiting moves from both directions.
[Bishop-lock exchanges](../test/victory-march-lock.js)

**No marching queen may travel through a vertical pipe in the logic or
register blocks.** The route checks the whole segment against generated pipe
channels and physical crossings, including a move whose endpoints are outside
the channel. The transition area permits vertical pipe travel. The earlier
recorded main line and state-queen release have their own rules.

## Recorded games

The November 24, 2026 collection includes 26 games ending with a physical
king capture and two ending with the first lock-pawn capture in a repeating
INC machine. Twenty-four of the king captures use a non-state queen. The two
HALT controls use the state queen. Each ply counts one player's move from
the initial board.

| Black deviation or probe | First activation | Final capture (ply) | Activated walls or bands |
| --- | ---: | ---: | ---: |
| Critical crossing in the logic block | 51 | 261 | 5 |
| Transition entrance, closed HALT lock | 99 | 155 | 2 |
| Transition exit, closed HALT lock | 111 | 165 | 2 |
| Transition exit, open HALT lock | 111 | 165 | 2 |
| Transition exit, register raid | 111 | 241 | 5 |
| Repeated register raids, through the bottom-left corner | 111 | 209 | 5 |
| Missed defense in the HALT clock gate | 115 | 165 | 2 |
| HALT chamber control | — | 115 | 0 |
| Register counterattack in HALT | 113 | 117 | 1 |
| Transition entrance without clock gates | 67 | 97 | 1 |
| Transition exit without clock gates | 79 | 107 | 1 |
| JZDEC bottom | 57 | 199 | 4 |
| JZDEC, two registers take the first pair | 57 | 203 | 4 |
| JZDEC state top, bypass the JZ block | 31 | 287 | 6 |
| BLACK input state top, bypass the input block | 31 | 295 | 7 |
| JZDEC state top, departure beside a pipe | 27 | 303 | 7 |
| BLACK input state top, departure beside a pipe | 27 | 229 | 5 |
| Repeating INC, transition entrance | 99 | 111 (lock pawn) | 1 |
| Repeating INC, critical crossing | 51 | 221 (lock pawn) | 4 |
| Nice machine, block in the logic area | 51 | 257 | 5 |
| Nice machine, block above the roof | 51 | 249 | 5 |
| Number game, block in the register area | 31 | 265 | 6 |
| Collatz true, block at the exterior exit | 31 | 297 | 7 |
| Twenty-state Collatz, two-register counterattack | 51 | 269 | 5 |
| Twenty-state Collatz, JZ entry gate | 135 | 391 | 7 |
| Twenty-state Collatz, missed JZ branch defense | 137 | 391 | 6 |
| [Two HALTs, left branch](http://127.0.0.1:4173/victory-march-review.html?game=two-halts-left) | 111 | 165 | 2 |
| [Two HALTs, right branch](http://127.0.0.1:4173/victory-march-review.html?game=two-halts-right) | 111 | 165 | 2 |

In the INC crossing, descending along file 159 runs into another crossing's
Black pawn at (159, −279). White instead opens the floor at (168, −263) and
approaches the middle wall at (167, −496). A native queen of that wall moves
at ply 117. The intervening crossing stays closed. A straight line from an
arbitrary opening can therefore be obstructed. The route checks each candidate
against the current board. [Crossing regression](../test/victory-march-crossing.js)

The outer files can lead to a side extension of the middle wall or to a
bottom corner. In the mirrored Small INC fixture, the register-block crossing
at (−11, −894) opens at (−6, −881). A travelling queen takes the bottom-left
corner's pawn at (−7, −1011), a native queen moves, and the pair exits below.

The static geometry probe checks every crossing in nine assembled machines.
It requires an original White queen on the inner diagonal of an opening,
then tests a horizontal or downward-diagonal turn below it and a clear
descent to the divider or bottom wall. The receiving wall and the first
actual blockers bound the search to either side. On the six larger machines,
74,970 of 92,960 candidate openings meet these conditions. Every one of
their 15,596 sectors has at least one such opening.

| Initial position | Placements with an approach | Wall sectors with an approach | Standard critical-release sectors with an approach | Openings with an approach |
| --- | ---: | ---: | ---: | ---: |
| Small INC | 32/32 | 128/128 | 12/12 | 648/812 |
| Small JZDEC | 50/50 | 200/200 | 16/16 | 996/1,244 |
| Small BLACK I/O | 16/16 | 64/64 | 5/5 | 318/397 |
| Four-state machine, clocked (4 states) | 104/104 | 416/416 | 33/33 | 2,070/2,585 |
| Nice machine (5 states) | 140/140 | 560/560 | 45/45 | 2,790/3,485 |
| Number game (9 states) | 434/434 | 1,736/1,736 | 105/105 | 8,442/10,493 |
| Collatz true (13 states) | 698/698 | 2,792/2,792 | 157/157 | 13,506/16,769 |
| Collatz false (16 states, unclocked preset) | 1,031/1,031 | 4,124/4,124 | 201/201 | 19,764/24,491 |
| Collatz false with four-state prelude (20 states) | 1,492/1,492 | 5,968/5,968 | 257/257 | 28,398/35,137 |
| **Total** | **3,997/3,997** | **15,988/15,988** | **831/831** | **76,932/95,413** |

The 20-state fixture uses the repository’s 16-state Collatz false program.
At startup it executes four additional connected states. They increment
and decrement register 0, then register 1, before entering the original
start state with both register values restored. The fixture has the fifty-move
gates. [Larger machine definitions](../tools/march-probe-machines.js)

One 20-state crossing has an opening at (2612, −2711). From the diagonal
launch square (2611, −2712) the queen has a clear horizontal ray to
(2561, −2712) and a clear descent of 5,765 ranks to the divider pawn on
(2561, −8477). This is an original-board geometry witness assuming that
opening. The played interference games below start from the full initial position.

On Small JZDEC, one pair opened at (192, −274), moved 46 files sideways and
reached the divider on file 145, 47 files from the opening. Another pair
left the JZDEC state top near (104, 24). The two queens played
(103, 23) → (96, 16) and (104, 24) → (97, 17) before descending on file 97.
On Small BLACK I/O a bishop in the input block obstructed file 118. White
passed around it on file 133. Four tests start with one declared vacancy and
play physical moves for both sides through the new activation, with all three
register queens present. The nine-machine inventory checks initial geometry.
It does not establish safe escort play against every possible Black reply.
[Physical detours](../test/victory-march-detours.js) · [Geometry probe](../tools/probe-march-crossing-geometry.js)

In the JZDEC game, the upper band opens at ply 71. A native queen moves in
the lower band at ply 87 and its floor opens at ply 97. Separate conditional
template tests enter the wall at local files 179 and 189. They exercise two
and three successive floors respectively, including the upper-face escape
when another downward shuffle exceeds the 40-move allowance.
[Terrace regressions](../test/victory-march-terraces.js)

An open file below a pawn does not by itself give the pair a departure.
Beside a vertical pipe, White can find the only available diagonal occupied
by a wall pawn. The vacancy search checks that a native queen can emerge
before it commits to that opening. In a stepped bottom wall it also matters
which half of a gate the pair enters. The JZDEC and BLACK input bottom
examples use a floor from which they can reach the exposed pawn of the
next band, and then open the exterior floor.
[Replay the JZ bypass](http://127.0.0.1:4173/victory-march-review.html?game=jz-bypass) · [Replay the BLACK input bypass](http://127.0.0.1:4173/victory-march-review.html?game=black-input-bypass)

### Black blocks or captures an escort

In these games a register queen physically occupies an intermediate square
on a travelling queen’s ray. To identify that ray, the probe plays a legal
Black waiting move on a copy of the preceding position and asks the live
White responder for its move. On the actual board, Black interposes instead.
The replay shows the reference ray as a dashed blue line and gives White’s
actual reply. **Next Black challenge** jumps between interpositions and attacks.
[Physical replay and escort checks](../test/victory-march-interference.js)

| Game | Black’s move and White’s response |
| --- | --- |
| [Nice machine, 5 states](http://127.0.0.1:4173/victory-march-review.html?game=nice-5-logic) | On ply 108 Black blocks file 167 in the logic block at (167, −308). White captures the blocker and continues to the divider. |
| [Nice machine, roof approach](http://127.0.0.1:4173/victory-march-review.html?game=nice-5-roof) | Black stations a register queen above the roof. On ply 176 she blocks the 3,236-square ascent at (−47, 507). White takes her there on ply 177 and brings the partner up. |
| [Number game, 9 states](http://127.0.0.1:4173/victory-march-review.html?game=number-9-register) | On ply 82 Black blocks the descent from the middle wall to the bottom wall at (647, −5592). White takes that queen. The two surviving registers intercept White queens outside the bottom wall. |
| [Collatz true, 13 states](http://127.0.0.1:4173/victory-march-review.html?game=collatz-13-exterior) | On ply 200 Black blocks (3263, −8709) at the exit. White changes file to (3264, −8709). Another register takes a traveller on ply 202 and the original blocker takes a second traveller on ply 206. |
| [Collatz with prelude, 20 states](http://127.0.0.1:4173/victory-march-review.html?game=collatz-20-crossing) | On ply 108 Black blocks the logic descent at (1487, −1628). White captures the blocker, a second register takes that White queen on ply 110, and the partner recaptures on ply 111. White breaches the divider on file 1489. |

Two further 20-state deviations release a queen inside JZ itself. The two
active bands have no connection through native queen squares to a downward
exterior opening. From local (65, 62) White reaches an upper face in ten
vacancy shuffles. From (28, 59) it takes eight. In each case White draws
the upper rook into the vacancy, takes an adjacent isolated pawn and sends
a guarded pair to the middle divider.
[JZ entry gate](http://127.0.0.1:4173/victory-march-review.html?game=collatz-20-jz-entry) · [JZ branch defense](http://127.0.0.1:4173/victory-march-review.html?game=collatz-20-jz-branch)

In the repeated-raids game, White recaptures on the side wall, opens the
bottom-left corner and travels from there to the roof. The corner serves as
the exit to the exterior. [Replay the repeated raids](http://127.0.0.1:4173/victory-march-review.html?game=repeated-raids)

The games contain 109 activations. In 102 activation intervals White opened a
wall by pushing a pawn. In two more he opened an upper face with a rook.
Across those 104 intervals the longest time from activation through the
opening move was 24 White moves. The largest post-activation clock was
49 halfmoves. White captured 48 register queens across the collection.
Black register queens intercepted 38 White queens. White immediately
recaptured 37 times.
In the JZDEC exchange game the second register took the recapturing queen
on ply 108. Two fresh queens from the lower JZDEC wall departed on plies
109 and 111. After a Black king wait, White took the surviving interceptor
on (271, −1496) on ply 119. After the next king wait, White took the last
register on (−256, −1495) on ply 121. White captured the king on ply 203.
[Replay the exchange](http://127.0.0.1:4173/victory-march-review.html?game=pair-exchange)

The search indexes divider placements once per machine and tests approach
files in order of distance. It can stop as soon as it finds a usable guarded
route. When a bend leaves the second queen without a safe move, it can try
another bend to the same file. Above and below the Small INC side-wall
join, the first approach took ten original-board ray queries in each case.
Enumerating every approach took 66 and 36 respectively. A side breach above
the join leads to the middle wall and one below it leads to the bottom.
[Side-wall regressions](../test/victory-march-active-transit.js)

In paired Node 22.14.0 runs of `critical-crossing`, the median across the 105
White decisions after activation fell from 99 to 22 ms and the 95th percentile
from 417 to 215 ms. The first exit at ply 161 took 1.27 s, compared with 1.12 s
before optimization. This is the first original exposed-square classification
for that wall. Repeat the timing with
`node tools/probe-victory-march.js --only=critical-crossing --timings`.
The timer covers White's choice, including register-capture priorities and
escort checks. The recorded decisions are unchanged. [GUI measurements](lazy-generation.md#programmed-white-response-time)

## Safety and move limits

* White takes an available Black king immediately. Before advancing the
  march, White checks all surviving register queens, including a queen that
  stayed put while Black moved a different piece. Two registers guarding
  each other can still be exchanged. The actual White capture must pass the
  fixed target, blockade and escort checks. Designated exposed-square
  responses and authored capture obligations retain their usual precedence.
* The physical move must preserve original Black non-pawn immobility. White
  tests the newly available Black pawn replies at a vacated blocker or new
  capture square. March moves also avoid quiet landings on fixed
  capture-restriction squares.
* With surviving register queens, every non-state queen travelling between
  walls needs another White queen on a clear guard ray. If a register queen
  can intercept immediately, White checks that a partner can physically and
  safely recapture. That partner may remain unprotected on the capture
  square. Another Black capture there allows White to launch a new pair.
  A recapturer who starts travelling again needs ordinary protection.
  If Black trades the last register queen for an escort and a second White
  queen cannot join, the remaining traveller may continue alone. Its next
  landing must be safe from the other Black pieces.
* The 40-move bound applies to finding an opening from each newly activated
  wall. The clock spans activations. A pawn move or capture resets it. White
  seeks a reset near 96 quiet halfmoves and rejects a quiet march move at 98,
  when Black could reach 100 on its reply. The planner observes this margin
  even when the machine's automatic draw rule is disabled.

The local release audit and the isolated Black sandbox retain their local
endpoints. The march requires an assembled board. The viewer uses the
construction's king-capture ending and permits moving into check.
[Capture priorities](white-guardian-roles.md) · [Release evidence](white-queen-release-results.md)

## Tests that stop at the first exit

The release tests replay the recorded local setup and its moves on an
assembled board. If the audit ended as soon as a queen gained a move, the
test plays that move to establish the activation. It then calls the live
White responder and stops when a native queen physically leaves the band.
[Release cases and coverage](march-component-escapes.md)

The outside-entry tests start a pair on an open file above a receiving wall.
The rest of the position comes from the assembled machine, including its
three register queens. The visitors physically take the entry pawn and move
aside. The wall's pawn, rook and first native queen then move. From that
activation, the real White responder plays against a legal Black king shuttle
until a native queen crosses the opened face. The test checks her guard and
an available onward square before ending. It covers 155 distinct entry files
on INC, JZDEC and BLACK-input machines, including the middle wall, stepped
bottom walls, side joins and corners. [Outside-entry tests](../test/victory-march-outside-activation.js)

| Assembled machine | Receiving wall and number of tested files | Total |
| --- | --- | ---: |
| INC to HALT | INC middle 15, INC bottom 26, HALT middle 3, HALT bottom 3, left and right middle joins 3 each, bottom corners 3 each | 59 |
| JZDEC to HALT | JZDEC middle 21, JZDEC bottom 44 | 65 |
| BLACK input to HALT | BLACK input middle 9, BLACK input bottom 22 | 31 |

Twelve further tests take the actual pair and its receiving wall from seven
recorded games. They reconstruct the position up to the native activation,
change Black's next move, and ask the live responder to play through the first
exit. The checkpoints include a kingless machine, the roof above a five-state
machine, and the middle and stepped bottom walls of a 20-state machine.
[Recorded pair checkpoints](../test/victory-march-pair-checkpoints.js)

A BLACK-input release illustrates why it matters which band moves next.
After leaving the upper opening over local file 32, the pair can clear
(36,79), capture the pawn on (37,80) and retreat along the opened diagonal.
The pawn and rook then clear the right-hand band. In two continuations that
band opened its exterior floor on (40,45) and the pair activated the middle
divider on White turns 80 and 83 from the original release.
[Board snapshots of the lead queen and her escort](march-component-escapes.md#a-narrow-exit-in-black-input)

Three continued transition probes reached a first exit and later ran out of
programmed bishop-lock approaches. In the ordinary clock gate, one queen
reached the outgoing port at local (4,36). In another release a second band
activated and its queen reached (26,5). In the right WHITE-input entrance a
queen reached (44,42). The responder stopped on White turns 8, 14 and 6,
respectively. These positions remain unresolved beyond the first-exit tests.

## Reproduce and inspect

Run `npm run web` and open **Debugging tools → Replay White's victory march**.
Select a game and jump to the deviation, first activation or final position.
In the larger resistance games, **Next Black challenge** jumps directly to
the interposed register or the captured traveller. One step forward shows
White’s physical response.
The move list includes Black's choices, the physical squares, the clock and
White's reason. Change the focus to follow White when Black shuffles a distant
piece. Use **W/A/S/D** to pan, **Q** to zoom in and **E** to zoom out.
While holding or dragging the board, **Q/E** and the wheel keep the square
under the cursor fixed. Releasing the button restores centered keyboard zoom.
**F** fits the whole machine and any pieces that have moved beyond its walls.

```powershell
npm run probe:march
node tools/probe-victory-march.js --large
node tools/probe-victory-march.js --only=collatz-20-crossing
node tools/probe-march-crossing-geometry.js
node tools/probe-march-crossing-geometry.js collatz-20
node tools/probe-victory-march.js --only=critical-crossing
node tools/probe-victory-march.js --publish
```

The collector builds the machines from the normal construction data, plays a
legal main-line prefix, then lets the live White responder answer Black on
every turn. Each case has a budget of 500 deviation plies. The published
games are deterministic samples. Other Black choices, different register
positions and other machines can require routes outside the finite waypoint
search or a different opening. The implementation reports a blocked route if
its safety or move budget runs out. A complete forced-win bound against all
Black replies remains unverified.

The descent to a divider considers the receiving wall's full width and
checks the actual path past intervening components. Escorts navigate finite
sets of staging squares. The shortest vacancy route is local to the selected
wall face. Other sequences of turns or different choices within a stepped
wall can require more than the planner searches. A construction without
either a HALT destination or a transition bishop lock has no march endpoint.
