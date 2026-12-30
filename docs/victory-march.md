# White's victory march

After a Black deviation, the first physical move of an original non-state
White queen starts the march. The next White turn uses the normal responder
in the machine viewer. **Move**, the yellow preview, manual response matching
and automatic White play use the same proposal. Undo restores the preceding
activation. An unavailable route gives a reason and the viewer switches to
manual play. [Replay the assembled test games](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html)

After two register exchanges, an earlier solo recapturer can stay in place
while the active pair reunites and crosses the exterior. The assembled
BLACK and JZDEC regressions follow this recovery through king capture.
[Replays, counterplay and limits](march-escort-reunions.md)

The Universal Minsky Machine and Halting Game Simulator have physical departure
tests in INC, JZ, JZDEC and the START clock. The Simulator also reaches its
BLACK instruction after 239,317 plies. [Component starts](march-component-starts.md)
· [BLACK Input games](black-input-march-starts.md)
· [Simulator timings and the transition-lock search](simulator-response-time.md)

### December 30 counterplay

Two batches started from long machine runs. Black combined register
interceptions and sacrifices, local pawn and bishop interference, attacks
on the clock and repeated pressure on escorts. Each reported win ended
with a physical king capture.

| Machine | Starting ply range sampled | Completed wins | Extra plies | Black attacks | Longest game after departure |
| --- | --- | ---: | ---: | ---: | ---: |
| Universal | 825,000–1,070,000 | 32 | 29,002 | 2,017 | 5,068 |
| Simulator | 825,000–1,070,000 | 32 | 30,348 | 2,189 | 9,134 |
| Universal | 1,100,000–1,495,000 | 20 | 15,762 | 1,628 | 4,984 |
| Simulator | 1,100,000–1,495,000 | 21 | 37,372 | 1,908 | 9,200 |

White won all 105 completed games. The second batch stopped early with
23 of its 64 planned games unfinished or unstarted. The probes sampled
Black's choices on development snapshots. They establish neither an
exhaustive win nor a deadline for the next move.
[Bounds, commands and evidence](audit-storage.md#december-30-large-machines)

### Transition routes

After a crossing in the transition area has released its queens, ordinary
wall moves and lock approaches retain priority. If those routes run out, a
native queen can take an existing open diagonal to the entrance or exit gate
at its lower end. White verifies the whole segment and the receiving square
on the actual board. At the gate, its authored pawn-release route can supply
the next wall opening. The traveller must satisfy her own capture restrictions,
and White checks the actual occupants again after each Black turn. This
prescription uses the original transition pipe and the already-open crossing.

In the November 29 counterplay runs, White captured a Black king in 719
cases and reached an original transition lock pawn in all 124 kingless
cases. The 843 cases include shared opening histories, physical forks
from recorded games and conditional near-draw positions. The results
cover the Black choices and horizons given in the three reports.
[Opening register attacks](march-opening-relays.md) ·
[Direct defenses](march-final-defenses.md) ·
[Clock-pawn blockades](march-counterplay.md#attacks-on-the-clock-pawn)

## From a vacancy to HALT

### Interruptions on the two largest machines

A release in one component can leave the state queen guarding a different
gate. If a surviving bishop can take her and escape through the landing,
White checks a retreat along the approach. The state queen may step back
into the pocket she came from. White tests the bishop's capture on the
vacated square and verifies an immediate legal recapture there. This check
follows higher-priority captures and preserves the actual gate identity
across a shared diagonal. It applies at clock gates and JZ gates, even when
the approach and the target lie in different interiors.
[Physical retreat games](../test/march/safety/march-gate-retreat.js)

In a diagonal turn or merger the first vacancy can lead into a triangle
bounded by pipes. White finishes a usable opening before searching for a
distant crossing. A queen outside the wall can follow the component's
diagonal to a receiving gate. Before committing to the ride, White checks
the remaining release there, including the guard on the entrance pawn. If
the native helper is blocked, the original state queen may be able to take
this same verified route from the junction. A different guardian recapturing
inside that gate does not replace the visitor. The next step is checked
again on the changed board. The rule against activating a second crossing
still applies.

If the gate stays closed, a pair of parallel diagonals can leave an open
passage much longer than the local search window. White uses the first
blocker of each long descending ray to locate gate and crossing faces
within 350 squares of the far end. She checks a direct capture or one
bend followed by a capture on the projected board. At Universal ply 8,589,
the turn at `(22661,22514)` admits a move to `(395,219)` and a breach at
`(395,172)`. The rook can still move between these steps. White checks
the route again after each physical Black reply.

When a first reachable crossing has an exit closer to HALT than both the
junction and its own exit, White can use that crossing to avoid a long
series of locks. At an exit, a bishop guarding the side pawn can leave
the marked horizontal passage to the central release open. The visitor can
return to the marked landing and clear intervening actors on the passage.
Each capture and the rest of the route must pass the usual checks. If a
bishop takes a rook and the recapture activates the upper wall, the visitor
may be obstructing the new queens. Before moving her off the lock file,
White checks a native queen's entry and descent on the changed board.

If both diagonals lead to guarded entrances, a second native queen can
cover the first pawn capture down the newly cleared diagonal. White checks
the continuation if the bishop waits, the physical Black capture if it
takes the visitor, and the escort's immediate eligible recapture. A guardian
can also vacate the native queen's target before the visitor arrives.
When a bishop covers the normal release square after two pawn captures,
the other pawn, rook and queen file can provide an opening while the first
file stays screened. See the [large-preset regressions](../test/march/routes/large-preset-march.js).

On the Simulator a straight descent from `(46,65660)` met a pipe at
`(46,121)`. Sliding to `(18,65660)` first allowed a descent to `(18,79)`
and a capture on `(21,76)`. The route finder can check a side step, long
descent and final approach without enumerating every intervening rank.
Between locks of different heights it tests the next lock toward HALT
before accepting an easier step back toward the source. When a compulsory
capture separates an escort at the HALT clock, White tries to rejoin the
survivors while preserving the gate's required defenders.

Side openings also depend on physical traffic. A pawn can vacate its file
by capturing across it. A queen can pass through an opening and recapture
a register beyond it in the same move. The next sortie can reuse a cleared
strip or select a different receiving file if a previous sortie has opened
the wall below. A traveller below the perimeter's bottom corners may cross
outside the floor before ascending on either side.
[Large-machine games](../test/march/routes/large-preset-march.js)
and [escort recovery tests](../test/march/safety/march-rejoin-after-capture.js)
exercise these cases.

### Gate threats and wall openings

In the unclocked four-state entrance game, the first wall queen moves on ply 83.
Black's bishop lands on (331,64) on ply 84, attacking the undefended White
pawn on (332,65) and threatening the entrance on (330,63). White's state
queen takes it from (334,64) on ply 85. After Black's waiting moves,
White takes the king on (25,19) on ply 129.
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

A remote register sacrifice can interrupt a queen at the final unclocked
HALT lock. After the latest wall has exhausted its approach, White checks
whether that visitor can still enter the HALT port and reach the chamber
on the actual board. In the unclocked exit regression the visitor resumed
from (21,68) and White took the king on ply 425.
[Unclocked counterplay and quiet register attacks](march-quiet-threats.md)

A native guardian can start on a floor opening and move down its departure
diagonal to recapture a Black actor in its original pocket. White tracks this
capture separately from a traveller's departure when choosing the next route,
including on replay. In BLACK input Interior 5 the guardian takes the pawn on
local `(14,89)` from `(12,91)`. White then resumes moving the vacancy from
`(37,73)` down the other file. [Physical regression](../test/march/routes/march-black-input-rook-handoff.js)

An obligatory capture elsewhere can interrupt a handoff to a band visited
earlier. At a roof, the White pawn advances and its rook follows. At a corner,
the pawn column advances until a queen can leave sideways. When a fresh native
queen crosses that opening, her band takes over the march. Sending her escort
through keeps the same activation and vacancy budget.
[Handoff and Undo tests](../test/march/routes/victory-march-activation.js)

At a side wall the queen may capture several squares beyond the pawn.
The crossing identifies the opening and her
actual landing determines where she can continue. Activating the outer wall
of a HALT cap can also precede access to its king. White then uses the
ordinary wall opening and approaches a HALT entrance from outside.
[Recovery games](march-counterplay.md#sustained-counterplay)

A vertical perimeter wall consists of one-rank strips. A diagonal
register recapture from the strip above or below can open a different
strip's pawn face. If that strip later activates on a capture inside the
wall, White can continue through its earlier opening. The actual crossing
identifies the face and the surviving visitors. On the five-state board
the visitor cleared the lower wall's pawn file before a register took
another queen at (1076,-1475). After the recapture White used the cleared
file and eventually reached the king. [Side-wall regression](../test/march/routes/victory-march-perimeter-diagonal.js)

The corner rook on a register diagonal can take a register on the pawn
square directly below it. If a second register takes the rook there, the
native queen recaptures on that lower square. She can return to the rook's
seat to bring out an escort. If she takes the last register along the lower
diagonal or through the mouth, follow her actual landing outside the wall.
Both mirrored corners are covered in the side-wall regression.

At a perimeter roof with two diagonal exits, White follows the exit used by
the surviving traveller. If Black captures the first queen and the replacement
pair leaves on the opposite side, their own crossing determines the route.

An earlier traveller can stand immediately below the new pair's departure
file. White checks whether parking that particular queen will open a protected
route to a receiving pawn on the same file. The two-HALT regression plays all
403 plies and limits the number of board-segment queries needed to find the
route. [Clearance regression](../test/march/clock/victory-march-multiple-halts.js)

Inside a transition exit, turn or merger, a compulsory pawn capture can
take a queen through an opening while leaving her in a pocket. White first
tries to reach the lock with the available queens, including any prepared
lock assault. If they cannot reach it, the remaining native queens can
continue moving the existing vacancy. On tall boards a roof and its nearest
lock may be hundreds of ranks apart. The route search can follow a long,
narrow passage between them while bounding the board area examined.
[Transition recovery tests](../test/march/routes/march-transition-recovery.js)

Register captures can split two visitors high above the transition roof.
When no fixed waypoint can reunite them, a first guarded landing must lie
on a queen ray from each visitor. White checks the resulting files in the
usual order. She also retains every changed pawn or guardian stack and
every possible direct breach, including the first blocker on each side
of a queen on the roof rank. This avoids checking thousands of identical
intact stacks between the visitors. [Large-preset route tests](../test/march/routes/large-preset-march.js)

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
| No Black king or HALT destination | Stop the march after the first physical capture of an original Black bishop-lock pawn. If a later release cannot advance, a tracked queen already inside the transition area can take a safely reachable original lock pawn on its current square. Record its starting square, capture square and ply. The board remains available for manual play. |

A queen that captures a pawn through a transition wall's floor can land in
a pocket with no route to a bishop lock. White can finish moving the original
vacancy and send another native queen through an accessible opening. From
a distant roof, the queen may need to move sideways before descending hundreds
of ranks to a lock. The responder checks those routes on the current board.
If another band activates while a previously released queen is on the lock
file, that queen can take a place in the formation directly along the file.
The queens from the newer band can then follow her into the pipe.
An earlier traveller can also occupy the sixth rank of a lock whose two
flanks are already open. If the current band has left its wall and exhausted
its checked approaches, the traveller can clear that rank along a verified
route to a closer lock toward HALT. The latest band can then cross the
opening. Some native queens reach the lock after capturing a gate bishop
without ever crossing a recorded wall opening. White follows an earlier
visitor by her physical moves if the latest band still cannot continue after
she clears the flank. Where a third lock lies between two locks on the same
rank, the checked passage can bend through the intermediate lock's flank
rank. Both transition-exit and mirrored WHITE-input entrance games exercise
these routes under sustained local pawn pressure.
[Transition recovery games](../test/march/routes/march-transition-recovery.js)

**The vertical pipes in the logic and register blocks remain forbidden throughout the march.** Exterior routes take priority. If the exterior route cannot continue, White may open a shelf into one original local gate and cross that gate to activate the wall below. The exception identifies the placement and its original interior. Every move still passes the capture, immobility and confinement checks. In Small JZDEC, the receiving pawn on `(51,-1356)` stands beside the entrance and has a Black pawn defender on `(50,-1355)`. Inside the sealed transition area White can use vertical pipes. [Bishop-lock exchanges](../test/march/routes/victory-march-lock.js)

When the first release happens **inside a fifty-move-rule component**, White makes a hole in its bottom or side wall. One native queen travels outside toward the lock above the selected HALT state. If her exit is already on the HALT-facing side of the source lock, she skips that lock. If she exits on the far side, she can open it to cross its file. A kingless machine still aims for its first lock-pawn capture.

Squares under the stepped shoulder are already outside the component. In the left shelf, for example, White moves the vacancy above file 3 and advances the pawns in that file until `(3,3)` opens. The native queen on `(2,4)` steps onto `(3,3)`, then turns southwest to `(1,1)`. If the original state queen blocks a narrow side opening, she clears it so the released queen can pass. Coordinates here are local to the clock. [Clock release regressions](../test/march/clock/victory-march-clock-releases.js)

A bishop can also take a pawn along the face of the clock's five-queen
column. Its native recapturer can then be inside Interior 3. She searches
from her actual square through that pocket to the critical pawn and
continues through the side passage. The original state queen can clear
either occupied turn. A guardian can also recapture on that face, freeing
the native queen while still blocking her exit. White checks the passage
on the board after moving the guardian aside. For example, the bishop on
`(25,21)` can clear to `(27,19)`. Stopping on `(26,20)` blocks the next
bend. The quiet-move cycle check follows each physical queen so that a
traveller can use the square another queen just cleared.

An attack on the other face can instead release a queen onto `(23,20)`.
Black pawns control all three approaches to file 22. When no safe passage
works, White resumes the state queen's interrupted release from the actual
occupancy. After the take on `(28,13)` she steps to `(27,12)`. The two
pawns behind her advance and a new native queen leaves `(29,10)`. The
same approach works in the START clock and the ordinary clock.

A compulsory capture can pull the travelling queen out of this passage.
In the regression, she leaves `(22,14)` to take the pawn that advanced to
`(9,14)`. Later she leaves `(22,26)` to take a second pawn on `(13,26)`.
After each capture, White finds the same queen on her landing square and
checks a route back to the turn she left. She then exits through the
stepped wall and White reaches the king. [Clock-side captures](../test/march/clock/march-clock-side-recapture.js)

The **final approach to HALT** starts when White breaches the lock directly above that HALT clock. The marked interior route runs through `(4,26)`, `(22,26)`, `(22,14)`, `(18,14)` and `(4,14)`. The leading free queen takes the state queen’s role. If a bishop holds its gate, White can take the undefended critical pawn, release a local helper and use it to capture the bishop. Once a queen reaches the fifth square, the bottom vertical pipe leads into HALT. An available king capture ends the game immediately. [Clock landmarks](../src/playback/machine-components.js) · [Four-state finish checks](../test/march/clock/march-halt-clock-records.js)

At either horizontal gate, a Black guard pawn can advance twice. Capturing
the bishop and then the pawn can pull the lead queen off the marked rank.
She rejoins the current leg through the clock interior and visits the
remaining marks in order. The search checks the route against the pieces
still on the board after each Black reply.
[Upper and lower clock regressions](../test/march/clock/march-halt-clock-interior.js)

If the machine starts in HALT, the recorded line may leave its original
state queen on the marked route when Black first deviates. When the marching
queen returns, White can move that blocker to a safe interior square off
the remaining route. White verifies the onward move with the blocker on
her new square and checks the actual board again after Black replies.
The START template places the state queen on square 1. Only a physical
departure of an original wall queen supplies a native helper. An earlier
release at the same clock can still supply its surviving helper when the
march returns to that leg. [Four marked-square regressions](../test/march/clock/march-halt-clock-start.js)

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
king on ply 283. [Unclocked rook obstruction](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four&game=four-state-machine/transitions/diagonal_turn_l.txt@441,286/interior-1&case=four-state-machine-ply-153-crossing-rook) · [Clocked rook capture](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four&game=four-state-machine-fifty/transitions/diagonal_turn_l.txt@441,294/interior-1&case=four-state-machine-fifty-ply-189-crossing-rook) · [Sustained rook patrol](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four&game=four-state-machine/transitions/diagonal_turn_l.txt@441,286/interior-1&case=four-state-machine-ply-153-rook-patrol) · [Crossing regressions](../test/march/routes/march-crossing-rook.js)

In the fourth game White takes the flank pawn on local `(20,19)` at ply 223.
Black moves the rook onto the newly vacated `(21,20)` at ply 224 and White
captures it on ply 225. When the rook can reach the central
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

Each listed option starts from the displayed physical R1 game. The clock, captures and legal replies are evaluated after the reader's selected rook move. [Reproduce the crossing-rook games](audit-storage.md#crossing-rook-replies-in-the-reviewer)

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

Each branch checks White's actual reply and the local pieces' confinement. A first Black move can open or close possibilities for a second bishop or pawn. After the queen has reached HALT, the reader can also branch with the defending rook or king. The collection and its tests give the six starting games and their limits. [Clock evidence](audit-storage.md#local-black-replies-at-the-halt-clock) · [HALT chamber probe](../tools/march/probes/probe-halt-chamber.js)

On machines with two or three HALTs, a separate search allowed all chambers to defend on every Black turn. White took a king in all 12,682 terminal continuations, including 2,631 in which a different king from the one White approached fell first. [Chamber switches and search limits](march-halt-chambers.md)

## Recorded games

The BLACK-input block contains a finite blue vertical passage on local file 35, ranks 51 through 79. It lies entirely inside the component. A traveller that reaches (35,80) can take the receiving pawn horizontally on (37,80) and clear the file for a native queen. The gate exception preserves the ban on descending through this passage.

During the release itself, a second register can follow the first into a
cleared file. The state queen may take it when the capture and the remaining
steps to the same native queen are safe. White checks both continuing to
the next waypoint directly and returning via the capture's origin. This
does not grant a capture of an original construction queen.

The roof can also be open before the march starts. When R1 leaves X for
`(35,71)`, the local White guardian captures it there. If Black waits, that
pawn captures the Black pawn on `(34,72)` to secure the entrance. Once the
opening at `(32,70)` is ready, White checks the queen's diagonal on the
projected board, then advances the pawn to `(34,73)`. If the Black pawn
instead takes the guardian immediately, the original roof pawn has left its
square and the pair can use the empty diagonal directly. When the usual
staging squares are obstructed, White searches the space between the opening
and the receiving wall. Both queens remain guarded and respect the vertical
pipe restriction on every move. In these four clocked and unclocked games the
first upper departure took three or four White moves after activation, and
White physically captured the Black king in every game. [Full roof replays](audit-storage.md#black-input-roof-after-a-register-sacrifice)

Black can also clear the receiving file himself. In the Interior 1 and
Interior 6 tests, his pawns take the White rooks on `(37,78)` and `(38,79)`.
When the marching pair reaches the gate, White advances the pawn from
`(37,79)` to `(37,80)`. Depending on the order of Black's captures, a
White queen may still occupy the rook's square on `(37,78)`. She moves
up to `(37,79)` once White has verified a safe move into her vacancy by
a fresh native queen. When that native enters `(37,78)`, her band takes
over the march.
[BLACK-input handoff regressions](../test/march/routes/march-black-input-rook-handoff.js)

All 102 BLACK-input release positions reached a physical White king capture
when Black played eight local turns with capture priority, then waited for
up to 292 turns. With the upper-wall policy above, these games took 252 to
360 plies and the highest clock across all 29,962 plies was 67.
[Conditional release records](audit-storage.md#black-input-roof-after-a-register-sacrifice)

The reviewer reconstructs each starting board and verifies every recorded move, capture and halfmove clock. The table gives the first native-queen move and final ply for each of the 30 standard games. A physical variation starts from a distinct Black move on the same current board. [Publication and reproduction](audit-storage.md)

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
| [Example Machine 1 · logic-block descent](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=nice-5-logic) | 51 | 291 | White captured the king |
| [Three registers enter through the logic diagonal](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=three-register-logic) | 51 | 315 | White captured the king |
| [Three registers enter through the register diagonals](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=three-register-lower) | 51 | 309 | White captured the king |
| [Example Machine 1 · register queen blocks the ascent to the roof](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=nice-5-roof) | 51 | 309 | White captured the king |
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

Two consecutive register captures can take a queen from below the bottom
wall back into the logic block. If the pair has no clear reunion square,
White can park the returning queen under the guard of an earlier traveller.
The exterior partner clears the existing opening only after checking that a
fresh native queen can follow. In the clocked BLACK-input game this
happened after the second register defended X. White took all three
registers and then the HALT king. [Input-prompt games](release-frontier-probes.md#black-deviates-at-the-input-prompt)

On the current R1 board the reported 228-ply clocked four-state game gives White the capture `(864,-2287) × (-27,-2287)` on ply 229.

Either surviving register may move
on the next Black turn. The physical regressions continue through the roof
to the HALT king with the original travellers, after either one is taken,
after both are taken, and after three consecutive register offers. Replaying
the game from the start also exercises this priority earlier. White can
already take the first register from `(448,-2285)` on ply 215.
[Reported game and challenged continuations](../test/march/replays/four-state-clock-register-march.js)

Against physical Black waits from ply 229, a native roof queen activates
on ply 257 and White captures the king on ply 363. In the separate 13-state
Collatz game, White captures the three original registers on their starting
squares on plies 207, 215 and 223. She captures the king on ply 357.
[Collatz register-capture replay](../test/march/safety/victory-march-interference.js)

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

The larger-machine obstruction tests place an original register on a marching queen's intended ray. Select **Physical line** on a game with a variation to inspect that Black move and White's reply. The capture collection starts its additional trials after the variation diverges. Its inventory records the source ply and the outcomes measured for that physical history. [Obstruction tests](../test/march/replays/march-varied-physical-blocks.js) · [Current physical variations](../src/data/march-varied-blocks.json)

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
| [Example Machine 1](../data/machines/example_machine_1/README.md) | 140/140 | 560/560 | 45/45 | 2,790/3,485 |
| number-9 | 434/434 | 1,736/1,736 | 105/105 | 8,442/10,493 |
| collatz | 698/698 | 2,792/2,792 | 157/157 | 13,506/16,769 |
| collatz-false | 1,252/1,252 | 5,008/5,008 | 229/229 | 23,910/29,605 |
| collatz-20 | 1,492/1,492 | 5,968/5,968 | 257/257 | 28,398/35,137 |

The 20-state example adds an increment and a zero-test/decrement before the 18-state Collatz False program. These two states return R1 to zero before White enters her number. In a separate Small JZDEC game a protected pair moves from an opening on file 192 to file 137 of the middle wall. [Physical detour regressions](../test/march/routes/victory-march-detours.js) · [Static survey](../tools/march/probes/probe-march-crossing-geometry.js)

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

The capture inventories distinguish measured continuations from points that the reader can run on demand. Each records the starting physical game and its Black waiting move. [Results and reproduction](audit-storage.md#register-queen-capture-inventories)

### Checking the clocks and queen paths

A four-state capture trial branches from a game on the R1 board. The collector records its source position, interception mode, ply budget, measured outcome and any remaining work. [Four-state captures](four-state-march.md#interceptions-during-the-march)

The trace checker recomputes the quiet clock from the physical opening moves, follows it through activation and each simulated interception, and checks every subsequent White queen segment against the vertical-pipe rule. It applies the 100-quiet-ply limit on boards both with and without the fifty-move rule. For each activated band it also looks for an already open face, the move creating an opening, or a native queen physically leaving. The number of earlier White turns gives an upper bound on the time needed to reach a usable vacancy. [Trace checker](../tools/march/evidence/check-march-capture-traces.js)

For the independent Small JZDEC gate collection, 175 fully checked traces reached the first original bishop-lock pawn. The highest quiet clock was 71 and the largest observed upper bound for a vacancy was seven White moves. Each other collection has its own physical source and inventory. [Trace evidence and reproduction](audit-storage.md#checking-recorded-march-traces)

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

## Escort routes at gate boundaries

The escort search checks gate permission in the direction each queen
travels. The gate scan starts on the square after departure and includes
the landing. A queen leaving a restricted square can therefore take a ray
whose reverse the gate closes. In a separated pair after the last register
falls, the solo search retains the receiving gate and its pawn and bishop
checks. In a conditional Small JZDEC endgame this permits the tracked
survivor to challenge the defended pawn on `(51,-1356)` inside its own gate.
[Escort route regressions](../test/march/safety/victory-march-lone-queen.js) · [JZDEC gate capture](../test/march/safety/victory-march-gate-recapture.js)

## Clock reserves after a wall opens

White keeps every White king safe on the first wall-queen activation and throughout the march, at any clock. Moving the king or the first friendly blocker on one of its eight rays requires checking the resulting board. This also applies when capturing the first original lock pawn on a machine without a Black king, since the chess game stays open. If the capturer screens a White king, another eligible defender can take the pawn.

If Black already attacks a White king, permitted register captures and the ordinary march replies can capture the attacker or cover the threat. If those fail, the attacked king can move or capture on a safe adjacent square subject to the same restrictions. A physical Black-king capture still wins immediately. On an edited kingless crossing, a rook took the queen screening White's king. The king captured the rook. When a Black knight guarded that rook, the king evaded to `(2,81)`. Both games then reached the original lock pawn on ply 203. [Physical king-safety regressions](../test/march/safety/counterplay-probe.js)

A travelling queen can also be pinned to a White king that is currently safe. If ordinary progress fails, White checks the physical attacker uncovered by an otherwise admissible route step. The pinned queen can capture an added rook or bishop if her landing is safe from recapture. Original Black actors keep their existing capture rules. White can also move her king to an empty, safe square where the same queen step passes its checks. She reassesses the route after Black replies. On an edited HALT approach, the traveller on `(22,16)` captured an undefended rook on `(22,15)` and reached the king four White turns later against waits. In another edit two pawns guarded the pinning bishop on `(25,17)`. White stepped off its diagonal and the traveller reached `(25,15)`; the surviving bishop could still block the approach. [HALT pin regressions](../test/march/safety/counterplay-probe.js)

If a lone exterior traveller is directly between an adjacent White king and its adjacent attacker, the only safe queen move is to capture that attacker. The exterior search can then skip routes through empty waypoints to other roof targets. It still checks the local wall pieces' moves, and checks the three occupied squares again after each proposed clearance. At ply 169 of the edited Small crossing this reduced physical segment queries from 1,203,116 to 6,025 for the same rook capture. The unedited control retained its original move and 2,606 segment queries. [Exterior pin regression](../test/march/safety/counterplay-probe.js)

One move earlier in the same crossing, the ordinary waypoint from `(4,183)` to `(4,82)` would uncover a rook attack against an added White king on `(3,183)`. White instead shifts a second queen into range. When the rook takes the screening queen, that second queen recaptures and reaches the lock pawn on ply 199. [Replay and bounds for edited positions](audit-storage.md#screening-a-white-king-during-a-quiet-march)

On a White march turn with **92 or more quiet halfmoves**, White takes a physically reachable Black king first, then a permitted original register queen. This includes a register that stayed put while Black offered another capture. If neither is available and the ordinary programmed move is a safe capture or pawn move, White plays it. Each of these moves resets the clock itself.

Before a quiet continuation, White tries the original exterior clock pawn, including its legacy placement on older bundled machines. If that pawn is unavailable, White tries a moved pawn from the active wall, a moved pawn from an earlier opened wall, then a stationary pawn whose push square has been freed in an opened wall. A reset must preserve the defenders of a breached HALT gate and leave every White king safe from immediate physical capture. Black can pin the exterior pawn or the piece that would take an offered register. White checks the position after the proposed move and tries another eligible capturer or reserve when necessary. This applies from the first active wall through the final HALT approach. [Clock and capture regressions](../test/march/safety/victory-march-safety.js)

The counter includes moves by both sides. If White moves quietly at 91 and Black moves quietly at 92, White's next turn starts at 93 and is the first chance to reset. With every reset blocked, White can make safe progress and tries again next turn. At 98 or 99, a further quiet White move would let the clock expire before White could move again. The responder reports the obstruction if it still has no safe reset. [Clock-denial games](march-counterplay.md#attacks-on-the-clock-pawn)

A conditional pin test placed a Black queen, rook or bishop on each compatible ray through the clock pawn toward a White king. Across 128 positions, 48 pawn pushes exposed the king to an immediate capture. The others included file pins where the advancing pawn still blocked the line, and positions with a second blocker. At incoming clocks 92, 93, 98 and 99, White made 288 safe exterior pushes, 192 reserve pushes, 16 register captures and 16 other captures. All 512 decisions reset the clock and left both White kings safe. An independent check of every Black turn in the 895 saved release games found no physical capture of a White king. [Bounds and full records](audit-storage.md#clock-resets-and-white-king-safety)
