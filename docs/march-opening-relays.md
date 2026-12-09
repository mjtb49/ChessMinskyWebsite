# Opening register relays

Black can spend one register to open an attack hundreds of squares away,
then bring another register into a different part of the machine. This
probe plays the recorded program up to Black's first deviation and follows
the viewer's programmed White response on every turn. No saved march
position is needed. [Probe source](../tools/march/probes/probe-opening-register-relays.js)

Each layout runs with and without the fifty-move rule. Example Machine 3
starts at INC with all three registers zero. The five-state board starts
in the right-hand BLACK input, visits the other BLACK input and has two
HALT chambers. Its registers start at 2, 1 and 3. The three-state board
starts at a nonzero JZDEC on R3 with register values 1, 2 and 3. It has
BLACK input and INC but no HALT. Its success criterion is physical capture
of an original transition lock pawn and the chess game stays open.

## Black's choices

The current relay probe checks whether Black can capture any White king
before selecting a register or contact actor. It also checks after a White move
reaches a kingless lock-pawn milestone. An edited root with a distant rook
and exposed White king tests that the probe records the played capture.

The three roots are the first Black turn, the first Black turn after a
register has physically moved, and the first Black turn in another
instruction. Each recorded WHITE request uses one loop and each recorded
BLACK request supplies 13 at square offset 3. At each root the probe
plays every legal immediate capture on all eight rays of all three original
registers. On the next two Black turns an unused register takes the most
valuable reachable victim. Ties favor the closest landing to the previous
register capture in the `near` profile and the most distant in the others.

The `near` and `far` profiles then use the first deviator's programmed
physical waits. The `ambush` profile keeps local actors active for up to
36 Black turns from the deviation. The `raid` profile gives surviving
registers first choice of every further immediate capture for up to 64
Black turns, then tries the same local policy whenever no register capture
is available during that interval. Local play considers the originally
owned actors in the latest activated band and the placements touched by
White's preceding move. It includes steps or leaps across the component
edge and the first exterior square of each sliding ray. Register captures
have no distance cutoff. Local play favors valuable victims, threats to the last
White arrival on the resulting board, pawn advancement and fresh moves.
Black keeps local kings in their chamber during these attacks unless one
can take a White king. Remaining turns use physical waits.

The probe checks actual board invariants after each nonterminal ply and
the march's confinement and vacancy checks from activation. The limit is
800 total physical plies from the opening. The root capture inventory is
complete for each specified position. Later Black choices are deterministic
samples. Quiet register repositioning, all possible later captures and all
input values remain outside this campaign.

## Quiet register moves before the first capture

Black opened with a noncapturing register move after either one or 79
main-line plies on each of the ten viewer presets. The search examined
2,613 legal destinations on the eight queen rays at distances 1, 2, 7,
31, 127 and 1,021. For each of the three registers at each starting
position, one game chose the move that added the most valuable new
capture threats. Another chose a different move landing as far from
the state queen as possible. All 60 threat moves added a target, as did
15 of the 60 withdrawals. Black then used the 64-turn register and
local attack policy. The checker inspected the board immediately after
the quiet move, every subsequent nonterminal ply and each physical ending.

White captured a Black king in all 72 games on boards with kings. The
other 48 reached the first original lock pawn. The table counts plies
after the quiet move. Each game had an 800-ply limit from the main-line
fork. Candidates repeat when the same square is available at another root.

| Preset | Quiet candidates | Withdrawals adding a target | Subsequent plies in 12 games | Length range | Highest quiet clock |
| --- | ---: | ---: | ---: | ---: | ---: |
| Small INC | 257 | 0 | 718 | 41–81 | 35 |
| Small JZDEC | 254 | 0 | 880 | 41–83 | 35 |
| Small WHITE I/O | 257 | 0 | 718 | 41–81 | 35 |
| Small BLACK I/O | 260 | 0 | 814 | 41–83 | 35 |
| Four-state, unclocked | 262 | 4 | 1,008 | 61–117 | 35 |
| Four-state, clocked | 262 | 4 | 1,272 | 83–139 | 35 |
| Collatz True | 265 | 1 | 1,332 | 83–253 | 47 |
| Collatz False | 265 | 3 | 972 | 61–177 | 47 |
| Universal | 260 | 0 | 1,500 | 83–253 | 47 |
| Halting Game Simulator | 271 | 3 | 1,298 | 83–253 | 47 |
| **Total** | **2,613** | **15** | **10,512** | **41–253** | **47** |

On Collatz True, a register arrived on (846, −7689) from (−175, −8710)
on ply two. White captured the king on (25,19) on ply 255. In Small
BLACK I/O after ply 79, R1 moved from (−830, −1623) to (191, −602),
adding five new capture targets. White took the lock pawn on (111,85)
on ply 163. Other first moves and later policies remain open.

| Component | Eligible / played local moves, in original pocket order |
| --- | --- |
| BLACK input bottom, Interiors 1–3 | 108 / 12, 64 / 16, 136 / 12 |
| INC bottom, Interiors 1–2 | 90 / 18, 138 / 24 |
| HALT top, Interior 1 | 192 / 128 |
| Bishop lock, Interior 1 | 670 / 285 |
| Ordinary clock, Interiors 1–3 | 836 / 132, 572 / 88, 1,892 / 88 |
| Right transition entrance, Interior 1 | 209 / 19 |
| Right WHITE-input entrance, Interiors 1–2 | 99 / 9, 72 / 0 |
| Right transition exit, Interior 1 | 536 / 201 |
| Pipe-R with leak, local pawn group | 5 / 5 |

All other pockets supplied zero candidates. Run
`node tools/diagnostics/probe-quiet-register-starts.js` for all ten presets
or append their IDs to select specific boards.
[Complete traces and comparison](audit-storage.md#quiet-register-starts-and-long-playback)

## Large-machine clock deadlines after 697 to 1,397 plies

On December 9, 2026, the clock-deadline probe played every generated contact
move in eight late positions on the two largest presets. The incoming clock
was 98 in every position. Each of the 250 physical deviations received a
legal White response that reset the clock to zero. The resulting boards
passed the checks for confinement and immediate capture of a White king.
Eight additional Black choices followed the recorded game.

| Preset | Fork plies | Candidates at each fork | Deviations | Black raised clock to 99 |
| --- | --- | ---: | ---: | ---: |
| Universal | 697, 797, 1097, 1397 | 30, 30, 36, 30 | 122 | 96 |
| Halting Game Simulator | 697, 797, 1097, 1397 | 36, 30, 36, 30 | 128 | 100 |

| Original Black actor | Eligible choices | Deviations | Captures |
| --- | ---: | ---: | ---: |
| Transition exit, Interior 1 | 18 | 18 | 3 |
| Transition exit, Interior 2 | 18 | 18 | 3 |
| Left transition exit, Interior 1 | 18 | 18 | 3 |
| Right transition exit, Interior 1 | 12 | 12 | 2 |
| Clock gate, Interior 1 | 64 | 64 | 8 |
| Clock gate, Interior 2 | 80 | 72 | 8 |
| Clock gate, Interior 3 | 48 | 48 | 0 |

Other components and pockets supplied zero moves in this contact inventory.
These branches stop after White's reply. The main-line prefix used White
input 2 and Black input 17 at square offset 3. [Full deadline records](audit-storage.md#december-9-large-machine-counterplay)

## Large-machine raids after 677, 781 and 891 plies

White physically captured a Black king in all 36 late games on December 9,
2026. Each register tried a quiet move adding threats and a distant retreat
at each root. The six starts per root used the same six distances per ray
as the earlier late-register study. Black then used the raid or ambush
policy described above. The limit was 800 further plies per game.

| Machine | Fork after ply | Policy | Quiet candidates | Plies from fork, six games | Shortest–longest | Peak quiet clock |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| Universal | 677 | Raid | 130 | 756 | 84–254 | 79 |
| Universal | 781 | Raid | 134 | 766 | 84–254 | 83 |
| Universal | 891 | Ambush | 134 | 1,230 | 172–282 | 93 |
| Simulator | 677 | Raid | 142 | 544 | 84–124 | 79 |
| Simulator | 781 | Raid | 142 | 544 | 84–124 | 83 |
| Simulator | 891 | Ambush | 142 | 1,066 | 172–186 | 93 |

Across 4,906 physical plies from the forks, Black made 125 register captures,
424 contact moves and 1,868 physical waits after the 36 quiet starts.
R1 played 48 of 111 register-capture candidates, R2 played 40 of 202 and R3
played 37 of 122. The captures took 103 White pawns, 19 rooks and three
bishops. The contact actors made 119 captures from 2,586 move candidates.
Six of those captures took a White queen.
Independent replay searched every Black turn for a physical capture of any
White king and found none. The 24 raid games were also replayed through the
new escort search. Every programmed White choice, victim, clock reading
and endpoint matched.

All five direct register captures at the Simulator's next-instruction root
were also played in separate games. Black deviated on ply 110, made 20
register captures and 80 contact moves across the five games. Each ended
on ply 191 with White taking the king. R1 supplied 25 register candidates
and made eight captures, R2 supplied 23 and made seven, and R3 supplied 11
and made five. Repeated opportunities in different games count separately.

| Original local actor | Late quiet starts, eligible / played / captures | Direct Simulator raids, eligible / played / captures |
| --- | ---: | ---: |
| Right transition exit, Interior 1 | 176 / 66 / 22 | 40 / 15 / 5 |
| Bishop lock, Interior 1 | 220 / 88 / 0 | 50 / 20 / 0 |
| Clock gate, Interior 1 | 418 / 66 / 22 | 95 / 15 / 5 |
| Clock gate, Interior 2 | 286 / 44 / 22 | 65 / 10 / 5 |
| Clock gate, Interior 3 | 946 / 44 / 22 | 215 / 10 / 5 |
| HALT top, Interior 1 | 68 / 47 / 0 | 15 / 10 / 0 |
| Pipe-R with leak, local pawn group | 3 / 3 / 3 | 0 / 0 / 0 |
| INC bottom, Interior 1 | 110 / 20 / 8 | 0 / 0 / 0 |
| INC bottom, Interior 2 | 151 / 25 / 12 | 0 / 0 / 0 |
| INC middle, Interior 1 | 68 / 6 / 2 | 0 / 0 / 0 |
| INC middle, Interior 2 | 58 / 6 / 2 | 0 / 0 / 0 |
| INC middle, Interior 3 | 47 / 5 / 2 | 0 / 0 / 0 |
| INC middle, Interior 4 | 35 / 4 / 2 | 0 / 0 / 0 |

Other components and pockets had zero eligible moves in these contact
inventories. Universal's R2 moved from (−175, −289342) to (846, −288321)
after ply 781. An INC bottom pawn took a White queen on (887, −289330) on
ply 866. White took the king on (25,19) on ply 1,035. In the Simulator's
R2 retreat after ply 891, a different INC bottom pocket took a White queen
on (799, −364042) on ply 920. White took the king on (25,18) on ply 1,077.
Of 824 generated quiet starts, 788 were unplayed. Other distances, inputs
and combinations of later defenses remain open. [Full records and reproduction](audit-storage.md#december-9-large-machine-counterplay)

### Forks after 2,001 and 4,001 main-line plies

All 24 games at these four later roots ended in a physical White capture
of a Black king. The recorded program supplied White input 2 and Black
input 17 at square offset 3. Each register tried a threat and a retreat,
followed by the three-register relay, up to 36 Black ambush turns and
physical waits. The limit was 800 further plies per branch. Independent
replay found no available capture of a White king on any of the 2,144
Black turns from the forks.

| Machine | Fork after ply | Quiet candidates | Six-game plies from fork | Shortest–longest | Peak quiet clock | Local moves |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Universal | 2,001 | 130 | 1,108 | 172–244 | 47 | 4 |
| Universal | 4,001 | 138 | 1,048 | 172–186 | 29 | 7 |
| Simulator | 2,001 | 142 | 1,066 | 172–186 | 29 | 14 |
| Simulator | 4,001 | 142 | 1,066 | 172–186 | 29 | 14 |

Across 4,288 physical plies from the forks, Black played 24 of 552
generated quiet starts, 72 register captures, 39 local moves and 2,009
waits. R1, R2 and R3 each made 24 captures from 44, 123 and 90 candidate
occurrences respectively. They took 67 pawns, three bishops and two rooks.
Black local actors took five White queens.

| Original local actor | Eligible | Played | Captures |
| --- | ---: | ---: | ---: |
| INC bottom, Interior 1 | 111 | 19 | 9 |
| INC bottom, Interior 2 | 112 | 19 | 8 |
| Pipe-R with leak, local pawn group | 1 | 1 | 1 |

All other local pockets supplied zero candidates. In Universal's longest
branch, R2 moved from (−175, −289342) to (846, −288321) after ply 2,001.
White captured the king on (25,18) on ply 2,245. In the Simulator's R3
retreat after ply 4,001, Black took a White queen on (887, −364042) on
ply 4,030. White took the king on (25,18) on ply 4,187. The 528 unplayed
quiet starts and later alternatives remain outside these games.
[Deep-fork evidence](audit-storage.md#december-9-large-machine-counterplay)

## Late register attacks on the Universal Machine and Halting Game Simulator

White physically captured a Black king in all 36 games on the 393-state Universal Machine and all 36 on the 521-state Halting Game Simulator. Each game started after 239–599 physical plies of the shipped preset and used the viewer's live White responses. The Universal games took 5,086 plies from the fork and the Simulator games took 4,096. Five Black pawn captures removed a White queen. A separate replay checked for an immediate physical capture of any White king on all 4,591 Black turns, starting before the first deviation. None was available.

Each root supplied six games. On all eight rays of each original register, Black considered quiet moves at distances 1, 2, 7, 31, 127 and 1,021. One choice maximized new capture threats by piece value. A second, distinct choice maximized distance from the state queen. All 36 threat moves and 17 of 36 retreats added targets. Black next tried direct captures with successive registers. The ambush profile then ranked contact actors for up to 36 Black turns. The raid profile prioritized further register captures, then contact actors, for up to 64. The remaining turns used physical waits. The limit was 800 plies from each fork. The physical responders, march safety and first-vacancy checks ran on the resulting boards.

The two entries in each paired column give Universal first and Simulator second. Plies include the initial quiet move. The first three roots on each machine follow different JZDEC visits. The later roots reach the gates of Universal states 217 and 218 and Simulator states 304 and 1 (zero-based). The main-line input policy supplied two WHITE iterations and BLACK value 17 at offset 3 when requested.

| Fork after ply | Root clock | Black policy | Quiet candidates | Six-game plies | Shortest–longest game | Highest clock |
| ---: | ---: | --- | ---: | ---: | --- | ---: |
| 239 | 40 | Ambush | 133 / 137 | 954 / 946 | 80–176 / 82–174 | 41 / 41 |
| 359 | 60 | Raid | 130 / 137 | 756 / 504 | 84–254 / 84–84 | 61 / 61 |
| 479 | 80 | Ambush | 130 / 137 | 1,108 / 1,134 | 172–244 / 172–254 | 81 / 81 |
| 497 | 98 | Raid | 130 / 137 | 756 / 504 | 84–254 / 84–84 | 99 / 99 |
| 597 | 98 | Raid | 130 / 137 | 756 / 504 | 84–254 / 84–84 | 99 / 99 |
| 599 | 0 | Raid | 130 / 137 | 756 / 504 | 84–254 / 84–84 | 47 / 13 |

Each register made 24 of the 72 quiet starts. Of the 948 subsequent register capture candidates, R1 supplied 215 and played 92, R2 supplied 460 and played 84, and R3 supplied 273 and played 76. Their 252 captures took 209 pawns and 43 rooks. Original local actors played 785 of 4,667 candidate moves and took 197 pawns, six rooks and five queens. White captured 196 Black queens. Of 3,482 physical waits, 3,454 came from HALT top Interior 1, eight from the right transition entrance Interior 1, three from the right WHITE-input entrance Interior 2, and seven, nine and one from R1, R2 and R3.

At the four clock-98 roots a separate probe played every generated contact-actor move. Universal supplied 36 and 30 moves after plies 497 and 597. The Simulator supplied 30 at each. Each included one recorded main-line control. All 122 deviations received a physical White capture that reset the clock to zero and preserved the board checks. In 96 cases Black's quiet move had raised the clock to 99. Black itself reset the remaining 26 clocks with 13 captures and 13 pawn advances. These 122 two-ply replies stop before subsequent counterplay.

| Original Black actor | Eligible / played / captures in terminal games | Eligible / deviations / captures at clock 98 |
| --- | ---: | ---: |
| Pipe-R with leak, local pawn group | 6 / 6 / 6 | 0 / 0 / 0 |
| HALT top, Interior 1 | 140 / 96 / 0 | 0 / 0 / 0 |
| INC bottom, Interior 1 | 97 / 17 / 7 | 0 / 0 / 0 |
| INC bottom, Interior 2 | 146 / 22 / 11 | 0 / 0 / 0 |
| Bishop lock, Interior 1 | 460 / 184 / 0 | 0 / 0 / 0 |
| Ordinary clock, Interior 1 | 874 / 138 / 46 | 32 / 32 / 4 |
| Ordinary clock, Interior 2 | 598 / 92 / 46 | 40 / 36 / 4 |
| Ordinary clock, Interior 3 | 1,978 / 92 / 46 | 24 / 24 / 0 |
| Transition exit, Interior 1 | 0 / 0 / 0 | 6 / 6 / 1 |
| Transition exit, Interior 2 | 0 / 0 / 0 | 6 / 6 / 1 |
| Left transition exit, Interior 1 | 0 / 0 / 0 | 12 / 12 / 2 |
| Right transition exit, Interior 1 | 368 / 138 / 46 | 6 / 6 / 1 |

Other pockets supplied zero contact candidates in these positions. Counts include repeated opportunities in different games. At the clock deadline the four recorded controls account for the difference between eligible moves and departures.

- On Universal after ply 497, R2 went 1,021 squares diagonally from (−175,−289342) to (846,−288321), newly threatening four pawns. White's state queen reset the clock from 99 by taking the gate pawn on (49525,59). Black took a White queen on (887,−289330) on ply 582. White captured the king on (25,19) on ply 751.
- On the Simulator after ply 479, R3 retreated 1,021 squares from (−2216,−366015) to (−2216,−367036) and acquired a pawn target on (768,−364052). A Black pawn took a White queen on (887,−364042) on ply 508. White captured the king on (25,18) on ply 665.
- In the Universal deadline probe after ply 497, moving the bishop from (49516,104) to (49514,102) left White one halfmove to reset. The state queen took the pawn on (49525,59). When that same bishop instead took the White pawn on (49515,105), its guardian on (49514,106) immediately recaptured it.

The selected threats and retreats cover 72 of 1,605 generated first moves across the 12 positions. Another 1,533 first moves, other distances and inputs, combinations of later attacks and unrestricted exterior play remain open. The repeated clock gates share geometry across visits. These games establish the observed results for the stated policies. [Reproduction and full traces](audit-storage.md#late-register-attacks-on-the-two-largest-presets)

## Register raids on the ten viewer presets

On December 2, 2026, White captured a Black king in 43 games and reached
the original lock pawn in 24 kingless games. The 67 games used 6,225
physical plies from the generated starting boards. At each root Black
played every available first register capture in a separate game. Later
turns followed the deterministic profiles above, with an 800-ply limit.
Repeating all 67 games after the escort and sparse-board changes reproduced
every candidate list, move, clock reading and endpoint.

| Preset | Black's first deviation ply | Profile | Games | Plies | Game length | Endpoint |
| --- | ---: | --- | ---: | ---: | --- | --- |
| Small INC | 2 | Raid | 6 | 332 | 41–83 | Lock pawn |
| Small JZDEC | 2 | Raid | 6 | 336 | 41–85 | Lock pawn |
| Small BLACK | 2 | Raid | 6 | 332 | 41–83 | Lock pawn |
| Small WHITE | 2 | Raid | 6 | 332 | 41–83 | Lock pawn |
| Four-state | 2 | Raid | 5 | 345 | 61–101 | King |
| Four-state with clock | 2 | Raid | 5 | 455 | 83–123 | King |
| Collatz True | 2 | Raid | 6 | 584 | 83–125 | King |
| Collatz False | 2 | Raid | 6 | 452 | 61–103 | King |
| Universal | 2 | Raid | 6 | 584 | 83–125 | King |
| Halting Game Simulator | 2 | Raid | 5 | 455 | 83–123 | King |
| Universal | 110 | Raid | 6 | 1,232 | 191–233 | King |
| Halting Game Simulator | 20 | Ambush | 4 | 786 | 189–215 | King |

Each register made 67 initial relay captures. R2 made another 44 raid
captures and R3 made 24. Black also played 574 local attacks. Interior 1
contributed 164 in bishop locks, 117 in right transition exits, 81 in HALT
tops, 12 in right transition entrances and 4 in right WHITE-input entrances.
Interiors 1, 2 and 3 of ordinary clock gates contributed 84, 56 and 56.
All other pockets contributed zero. The highest quiet clock was 98 in the
later Universal raid. There R3 could take a White pawn on (111295, −177792)
at ply 110. White subsequently captured the king on (25,18) at ply 191.

```sh
node tools/march/probes/probe-opening-register-relays.js preset small-dec raid opening
node tools/march/probes/probe-opening-register-relays.js preset universal raid next-instruction
node tools/march/probes/probe-opening-register-relays.js preset game-simulator ambush register-away
```

Use each preset ID from `src/data/positions.json` in the first command to
repeat the opening sweep. The inventories and individual replays are in
the [validation archive](audit-storage.md#december-2-preset-and-release-checks).

## November 29 results

All 304 cases reached their expected endpoint. They represent 220 distinct
physical games across the six boards. There were 208 Black king captures
and 96 lock-pawn captures, with zero draws, missing replies, exceeded
budgets or observed safety failures. The 49,696 physical plies include
38,208 from the first deviation onward.

The three root columns give the first Black deviation ply and count of legal
register captures. Each choice was played under all four profiles. Game
length includes the recorded opening before the deviation.

| Layout | Clock | Opening ply / choices | Register moved | Next instruction | Cases | Total plies | Game length | Peak quiet clock |
| --- | --- | --- | --- | --- | ---: | ---: | --- | ---: |
| Example 3 | Off | 2 / 6 | 12 / 5 | 66 / 6 | 68 | 8,492 | 61–189 | 65 |
| Example 3 | On | 2 / 6 | 20 / 5 | 110 / 6 | 68 | 13,668 | 83–281 | 98 |
| Two BLACK inputs | Off | 2 / 3 | 20 / 3 | 82 / 3 | 36 | 6,906 | 147–321 | 81 |
| Two BLACK inputs | On | 2 / 3 | 28 / 3 | 110 / 3 | 36 | 10,074 | 223–405 | 98 |
| Kingless R3 | Off | 2 / 4 | 20 / 4 | 82 / 4 | 48 | 4,990 | 41–165 | 81 |
| Kingless R3 | On | 2 / 4 | 28 / 4 | 110 / 4 | 48 | 5,566 | 41–193 | 98 |

Black played 912 initial register captures from 2,676 candidate occurrences.
Surviving registers made 60 further captures from 162 candidate occurrences.
Their combined victims were 930 White pawns and 42 White rooks. Black
played 811 of 2,844 eligible local move occurrences and 17,321 physical
waits. The first native queen moved in a vertical wall in 290 cases, BLACK
Input in eight, INC State Top in three and the START clock gate in three.

| Original local component and pocket | Eligible | Played |
| --- | ---: | ---: |
| Right transition entrance, Interior 1 | 220 | 20 |
| Right transition exit, Interior 1 | 272 | 102 |
| Bishop lock, Interior 1 | 988 | 508 |
| HALT State Top, Interior 1 | 96 | 63 |
| Fifty-move gate, Interior 1 | 323 | 51 |
| Fifty-move gate, Interior 2 | 221 | 34 |
| Fifty-move gate, Interior 3 | 724 | 33 |

Other pockets contributed zero eligible local moves in this contact scope.
On the kingless board, in each clock setting 14 cases reached the left-hand
lock and 34 reached the distant lock. On the two-HALT board, all 72 cases
captured a king on file 113.

- `example-3 bare raid next-instruction 4` starts its attack on ply 66.
  After all three registers take pawns, R2 takes the rook on
  `(-24,-3629)` and R3 takes the pawn on `(-25,-3549)`. Black makes
  nine more local moves. White captures the king on `(25,18)` on ply 127.
- `two-inputs bare raid register-away 0` begins with R1 moving from
  `(3200,-2453)` to take the pawn on `(825,-78)`. White starts the march
  in BLACK Input on ply 21. The next two register attacks activate different
  vertical walls on plies 23 and 25. Black makes 20 local moves before
  White captures the king on `(113,18)` on ply 179.
- `ring clock raid next-instruction 2` starts on ply 110. R1 survives
  its first capture to take a rook on `(-24,-1940)`. On ply 149, White
  takes the original lock pawn on `(21,65)` from `(4,82)`.

Node 22.14.0 ran the physical games on Windows x64 with an Intel Core
i7-1370P. A second frozen run after the clock-pawn changes matched all
304 cases, including every candidate list, selected attack, physical
move, clock and endpoint.
A subsequent refinement checks the original component ownership of a
reserve pawn when White needs a clock reset. The highest clock before
any of the 18,663 White turns after march activation was 67. The reserve
search now starts at 92. [Evidence and snapshots](audit-storage.md#opening-register-relays)

## Reproduction

The final positional argument optionally selects one first capture by its
zero-based index. Omit it to run every first capture at that root.

```powershell
node tools/march/probes/probe-opening-register-relays.js example-3 clock raid next-instruction 0
foreach ($layout in 'example-3','two-inputs','ring') {
  foreach ($rule in 'clock','bare') {
    foreach ($profile in 'near','far','ambush','raid') {
      foreach ($phase in 'opening','register-away','next-instruction') {
        node tools/march/probes/probe-opening-register-relays.js $layout $rule $profile $phase
      }
    }
  }
}
```

## Coordinated register attacks after march activation

Black can move one register quietly to cover a White piece that a different register already attacks. If White takes the attacking register, the first may be able to take the defender. Across 189 distinct games, this sequence previously left White without a programmed reply in 37. With the perimeter repairs, White captured a Black king in 142 and an original bishop-lock pawn in all 47 kingless games. The highest halfmove clock in these branches was 42.

The probe starts from nine recorded physical positions. For each direct White victim on the eight rays of a surviving register, it tries the other registers as helpers. It enumerates the integer intersections of nonparallel queen lines from the helper and victim. A plan requires an empty staging square, a legal quiet move there and clear attack and support rays on the resulting board. There is no distance cutoff. One root had no valid plan. Across the eight others, 178 distinct staging moves supplied 189 choices of helper, landing, attacker and victim.

White uses the live responder. On the next 19 Black turns a physical capture of a White king has priority, followed by taking back on a square where White just captured a register. On its first opportunity Black then tries the planned attack. Other register captures favor the most valuable piece, then the square nearest White's preceding landing. Black uses a physical wait when it has no capture, and for at most 240 further Black turns. The probe checks both actual plies, the vacancy budget and opportunities for a traveller to capture a register. Alternative later choices and unrestricted exterior moves remain unsearched.

| Recorded board | Starting ply | Quiet staging moves | Games | Previously missing replies | Final endpoint | Total branch plies |
| --- | ---: | ---: | ---: | ---: | --- | ---: |
| BLACK-input bypass | 135 | 26 | 27 | 7 | 27 kings | 4,236 |
| Clock gate | 133 | 25 | 32 | 0 | 32 kings | 2,940 |
| 13-state Collatz exterior | 145 | 26 | 27 | 7 | 27 kings | 4,212 |
| Kingless crossing | 119 | 28 | 28 | 5 | 28 lock pawns | 2,054 |
| Nice-5 logic | 147 | 7 | 7 | 6 | 7 kings | 1,036 |
| Reported four-state clock | 193 | 21 | 22 | 5 | 22 kings | 3,554 |
| Reported JZDEC | 147 | 19 | 19 | 7 | 19 lock pawns | 1,464 |
| Three-register lower wall | 149 | 0 | 0 | 0 | No preparation | 0 |
| Two HALTs, left | 137 | 26 | 27 | 0 | 27 kings | 3,790 |

All 189 intended second attacks were played. Across the 23,286 post-root plies, Black examined 3,304 subsequent direct register captures and played 789. They took 577 pawns, 138 rooks and 74 queens. In 95 cases Black took back on White's last register-capture square. With the initial quiet staging moves included, R1 played 284 attack moves, R2 played 340 and R3 played 354. Complete replays after the BLACK-input upper-wall and perimeter exit corrections reproduced every candidate, move and clock value, including all 27 games from the BLACK-input bypass.

The 10,665 physical waits comprised 572 by R1, 15 by R2, 9,041 by HALT State Top Interior 1, 494 by Bishop Lock Interior 1, 30 by Left Transition Entrance Interior 1, 414 by INC State Top Interior 3, 22 by INC State Top Interior 4 and 77 by JZDEC State Top Interior 6. Other pockets contributed zero waits. The only chosen attacks in this campaign came from original registers.

The original responder stalled at an open perimeter with no horizontal floor in 30 lines. In seven others the pair had left through the upper face, where the responder looked for a nearby lower wall even though the queens had already reached the exterior. White now uses the actual native queens at the breach, follows a side hole across an adjoining rank, and takes the exterior route when the pair leaves the outer perimeter.

- In reported JZDEC preparation 2, Black captured the front White queen on the end rook's square. White's native replacement left from that same square with a second queen and reached the lock pawn at (21,65) on ply 215.
- In reported JZDEC preparation 12, a register took the side pawn on (−25,−1147). A rook blocked the straight approach for the second queen. White cleared the lead diagonally to (−26,−1148) and took the escort through the original hole from (−24,−1146). The lock pawn fell on ply 211.
- In Nice-5 preparation 6, a queen from the top rank of the diagonal wall recaptured on a side pawn belonging to the adjoining strip. White used the opening on (−25,−2603) and captured the king on (25,18) on ply 299.
- In reported JZDEC preparation 4, both queens left by the upper face. From the outside of the left perimeter they reached the kingless lock on ply 217.

A separate physical regression from reported JZDEC exercises both diagonals at the same roof. White's first queen took a manually selected right-hand exit and advanced within reach of a Black pawn. The pawn captured her on (−20,−1151), then pushed as the first replacement departed. Both programmed replacements used the left exit. On ply 177 the previous responder sent them toward an interior wall using the captured queen's direction. They eventually reached the original lock pawn on (21,65) on ply 249. White now follows the exterior route immediately and takes that pawn on ply 223. The manually selected White moves make this an additional route test outside the 189 Black-initiated lines. [Perimeter regression](../test/march/routes/victory-march-perimeter-diagonal.js) · [Trace provenance](audit-storage.md#coordinated-register-attacks-after-march-activation)

Use the first command for all preparations. Omitting the option picks one preparation per ordered pair of registers at each root. The second command selects one zero-based preparation from the recorded inventory.

```sh
node tools/march/probes/probe-march-register-batteries.js --all
node tools/march/probes/probe-march-register-batteries.js --plan=12 reported-jzdec
```
