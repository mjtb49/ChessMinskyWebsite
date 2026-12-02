# White queen deviations after a long main line

The state queen tried two successive deviations on each of the ten viewer
presets. The selected main-line turns came after 210, 420, 782 and 1,250
physical plies whenever the game was still running. WHITE confirmed two
iterations per visit. BLACK supplied 117,623,871 at offset 17. On every
queen ray the probe played each legal distance through 12, distance 21
when available, and the final two legal squares of a bounded ray. This
included every immediate queen capture. After each nonterminal physical
Black reply leaving the state queen alive, she tried the same inventory
from her new square. Undo restored the actual fork between alternatives.

| Preset | Roots | First deviations | Second queen moves | Physical Black replies | State queens taken |
| --- | ---: | ---: | ---: | ---: | ---: |
| Small INC | 4 | 135 | 2,621 | 2,756 | 252 |
| Small JZDEC | 4 | 125 | 2,275 | 2,400 | 241 |
| Small BLACK I/O | 4 | 114 | 2,001 | 2,115 | 197 |
| Small WHITE I/O | 4 | 135 | 2,621 | 2,756 | 252 |
| Four-state, clock off | 1 | 30 | 516 | 546 | 61 |
| Four-state, clock on | 2 | 66 | 1,263 | 1,329 | 125 |
| Collatz True | 4 | 127 | 2,357 | 2,484 | 248 |
| Collatz False | 4 | 121 | 1,917 | 2,038 | 301 |
| Universal | 4 | 125 | 2,275 | 2,400 | 241 |
| Halting Game Simulator | 4 | 127 | 2,357 | 2,484 | 248 |
| **Total** | **35** | **1,105** | **20,203** | **21,308** | **2,166** |

The four-state main lines ended on plies 367 and 515. Across the ten
setups the probe played 10,882 main-line plies and excluded 24 first
moves that matched a recorded choice. The state queen made 19,610
quiet moves and captured 1,430 pawns, 244 bishops and 24 rooks.
Black supplied 8,334 king, 7,638 queen, 3,912 bishop, 1,316 pawn
and 108 rook replies. Every reply was legal and left every Black king
safe from immediate capture. No branch stopped for manual play or
requested a further numerical input. The original and revised responders
matched on every landing, reply, explanation and main-line prefix. A
further run with the integrated playback and clock changes matched all
7,710 responses at the first selected turn on the ten boards.

After 210 plies on Small WHITE I/O, the queen could leave (154,40) for
(148,40), then take the rook on (146,38). Black recaptured with the rook
on (146,37). From the alternative first landing on (137,40), taking the
bishop on (146,40) instead cost White her queen to the pawn on (145,41).
The survey stopped at the second Black reply or the loss of the state
queen. Further queen continuations and intermediate far-away landings
outside the selected distances remain open.

The original component geometry assigns the following White landings to
entrances and numbered pockets. Each pair counts first and second moves.
Seven first and 564 second moves ended outside all template rectangles.
All other components and pockets had zero landings.

| Component | Entrance | Numbered interiors with a landing |
| --- | ---: | --- |
| BLACK input top | 18/338 | 1 (6/159), 3 (24/342), 4 (16/237) |
| BLACK input middle | 12/222 | 2 (9/90) |
| BLACK input bottom | 2/51 | 3 (0/4) |
| BLACK input block | 0/0 | 5 (7/123), 6 (16/198) |
| INC top | 89/1,715 | 1 (24/636), 2 (6/78), 3 (96/1,368), 5 (64/1,112) |
| INC middle | 38/721 | 4 (32/450) |
| INC bottom | 4/106 | 1 (0/8) |
| JZDEC top | 98/1,897 | 1 (12/318), 2 (6/159), 3 (6/159), 4 (48/684), 5 (32/562), 6 (81/1,156), 7 (24/342) |
| JZDEC middle | 4/102 | 3 (0/8) |
| JZDEC bottom | 0/0 | 3 (8/280), 4 (50/794) |
| JZ block | 0/0 | 5 (30/600), 6 (115/1,815) |
| Bottom-to-top gate | 24/450 | 1 (32/472) |
| Bishop lock | 0/7 | — |
| Left diagonal turn | 0/0 | 1 (2/4) |
| Ordinary and START fifty-move gates, each | 12/652 | 1 (0/64) |
| Transition exit | 12/56 | 1 (5/90), 2 (20/216) |
| Right transition exit | 2/63 | 1 (0/15) |

## Black's response calculation

On the 521-state Halting Game Simulator, a White deviation after 12,000
plies took Black several seconds to answer. The expensive step was deciding
which ordinary bishop gates could be restored. One bishop move anywhere
caused Black to retrace the history for every gate bishop in the machine.
Black now checks which bishop departure squares are vacant, then traces
the identity of each candidate that could actually return. The existing
live capture and gate-crossing checks still apply.

The lock search also replayed the whole approach to reconstruct an
instruction already available in the paused viewer. It now reads a copy
of those chapters. When only a saved anchor is available, it rebuilds
the approach from the physical moves. Historical passage through a lock
matters for retreat priority only after a queen reaches that lock again.
Black now limits the history comparison to those locks. For register
defenses, an accessible pipe leak must belong to the rule's state before
it can trigger a register intersection calculation.

For example, after 4,000 plies on Universal, White left (77330,62) for
(77330,63). Black closed the lock from (77155,53) to (77154,52).
After 12,000 plies on the Halting Game Simulator, White moved from
(1562,62) to (1562,63). Black closed from (1431,53) to (1430,52).
Both benchmarks use a separate main line with WHITE choosing one iteration.

Each revision ran in three fresh Node processes per board. Every process
validated the physical main line and first deviation, then requested the
same Black response four times. These elapsed milliseconds are medians
across the three processes. The repeated column uses the within-process
median of the last three requests. The browser normally reuses a current
preview at the same position.

| Board and main-line ply | First, previous | First, revised | Repeated, previous | Repeated, revised |
| --- | ---: | ---: | ---: | ---: |
| Universal, 4,000 | 2,927 ms | 400 ms | 2,393 ms | 31 ms |
| Halting Game Simulator, 12,000 | 14,507 ms | 442 ms | 12,936 ms | 53 ms |

The first calculation still builds the defense index. The comparisons ran
on the same Windows machine alongside other searches. They measure the
programmed decision after the position and approval data are available.
[Raw traces and reproduction](audit-storage.md#late-white-state-queen-departures)

```sh
node tools/diagnostics/profile-black-response.js universal 4000
node tools/diagnostics/profile-black-response.js game-simulator 12000
```
