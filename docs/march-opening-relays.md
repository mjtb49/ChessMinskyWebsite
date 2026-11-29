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
