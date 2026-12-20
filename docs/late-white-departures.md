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

## Large-preset departures at seven more turns

On Universal and the Halting Game Simulator the state queen tried departures
at plies 40, 66, 100, 154, 212, 362 and 496. Each ray supplied distances
1 through 8, 21, and its last two finite squares where legal. After a
nonterminal Black reply leaving the state queen alive, White tried the same
inventory again. The clocked presets used two WHITE iterations and BLACK
input 7 at offset 17. Undo restored the board between forks. Every first and
second move, reply and outcome matched the preceding responder.

| Preset | First deviations | Second queen moves | Physical Black replies | Draws on White's move | Accepted sacrifices |
| --- | ---: | ---: | ---: | ---: | ---: |
| Universal | 185 | 3,003 | 2,844 | 344 | 448 |
| Halting Game Simulator | 177 | 2,885 | 2,851 | 211 | 417 |

All 555 draws reached 100 quiet halfmoves. Every other White departure had a
physical Black reply, and no such reply offered an immediate capture of a
Black king. Longer post-sacrifice games supplied 1,002 lines and 10,060
additional Black replies on Universal, and 927 lines and 9,310 replies on
the simulator. White mixed pawn advances with physical waits for up to ten
rounds. One further line on each preset allowed up to 52 sheltered White king
shuttles. Both reached a fifty-move draw on Black's 50th reply. Black had
already taken the state queen in these lines. The other 1,927 lines reached
the ten-round bound with every Black king safe from immediate capture.

The table gives first/second queen landings by original template. Each
numbered entry is an Interior. A dash means zero. At an overlap the earliest
placement in the manifest identifies the template.

| Template | Universal | Halting Game Simulator |
| --- | --- | --- |
| INC top | — | Entrance 2/47, 4 (0/20) |
| INC middle | — | Entrance 14/224, 2 (12/186) |
| JZDEC top | 2 (2/73), 6 (17/171) | 2 (2/73), 6 (17/171) |
| JZDEC middle | Entrance 2/47, 5 (0/15) | — |
| JZDEC bottom | Entrance 14/230, 3 (34/560), 6 (12/206) | Entrance 0/17, 1 (35/606) |
| Bottom-to-top gate | Entrance 11/193, 1 (14/252), 2 (20/287) | Entrance 11/193, 1 (14/252), 2 (20/287) |
| Fifty-move gate | Entrance 16/207, 2 (11/166), 3 (1/44) | Entrance 2/17, 2 (0/4) |
| Starting fifty-move gate | — | Entrance 14/190, 2 (11/162), 3 (1/44) |
| Bishop lock | Entrance 2/68 | Entrance 2/68 |
| Transition exit | Entrance 8/127, 1 (9/126), 2 (9/126) | — |
| Left transition exit | Entrance 2/47, 1 (0/15) | Entrance 8/114, 1 (9/90) |
| Right transition exit with WHITE input | — | Entrance 2/47, 1 (0/15), 2 (0/15) |
| Outside a template | 1/43 | 1/43 |

The instruction graph now reuses the same local gates and edges across
translated states with identical layouts and operand registers. Universal's
393 states require ten graphs and the simulator's 521 require twelve,
counting both JZDEC branches. At a White deviation, Black looks up bishop
diagonals, register cues, critical-pawn files and approached leaks before
checking the live branch and the board. An accepted state-queen sacrifice
can bypass the defense index. The local review catalogue applies each
setup's changed squares to the original bishop set. All 25 inventory
catalogues and 77 configurations reproduced their complete fingerprints.

| Preset and Black action | Cold before | Cold after | Warm before | Warm after |
| --- | ---: | ---: | ---: | ---: |
| Universal closes the lock, ply 20 | 1,084 ms | 678 ms | 66.4 ms | 22.5 ms |
| Simulator closes the lock, ply 20 | 1,503 ms | 1,007 ms | 48.8 ms | 23.3 ms |
| Universal accepts the sacrifice, ply 40 | 2,339 ms | 819 ms | 100.8 ms | 86.3 ms |
| Simulator accepts the sacrifice, ply 40 | 1,365 ms | 575 ms | 47.0 ms | 37.2 ms |

These are elapsed medians from three fresh Node processes per cell and
14 repeated selections per process, with timing instrumentation and other
searches running. Each side of the comparison used the same sparse-board
code and local files. The simulator sacrifice moved the queen from
(65934, −220346) to (65926, −220346). The bishop on (65930, −220350)
captured her. The first calculation still spends time on local review
geometry and loading sparse chunks. A first lock defense can also construct
an index proportional to the number of authored rules. GUI preview reuse,
network transfer and the other possible deviations have separate costs.
[Evidence and commands](audit-storage.md#large-preset-deviations-at-seven-turns)

## Early Simulator replies after White deviates

Black reproduced 209 physical replies from 12 saved main-line positions, including
77 captures of the state queen. The roots were plies 4, 14, 32, 54, 80, 108,
146, 180, 210, 420, 782 and 1,250. The replay sampled 55 first departures and
154 second moves. It selected the first, middle and last saved landings and
examples of White captures, accepted sacrifices, bishop replies and register
replies where available. Each reply matched the recorded move and explanation,
left every Black king safe from immediate capture and survived Undo back to
the fork. The sample ended after the second Black reply or the loss of the
state queen.

Counts are first/second queen landings, assigned to the first original
component rectangle containing the landing. All omitted pockets had zero.

| Component | Outside numbered pockets | Numbered interiors |
| --- | ---: | --- |
| START fifty-move gate | 1/4 | 1 (4/9), 3 (3/6) |
| Fifty-move gate | 1/1 | 1 (0/4) |
| INC top | 1/2 | 1 (6/22), 2 (4/10), 3 (2/6), 4 (0/3), 5 (1/5) |
| INC middle | 0/1 | 3 (3/8) |
| INC bottom | 0/1 | 1 (5/11) |
| Bottom-to-top gate | 0/0 | 1 (0/1), 2 (5/12) |
| JZDEC top | 1/5 | 1 (0/2), 4 (5/12), 5 (4/9), 6 (4/9) |
| JZ block | 0/0 | 5 (1/0), 6 (4/11) |

Building a local capture catalogue now replays each physical route prefix
once and undoes it to explore the next branch. The reviewer retains every
individual probe fingerprint. Live capture selection checks the signed
geometry and configuration, and reuses the physical pieces when several
routes inspect the same window during one decision. All 66 full catalogues
matched the earlier version, including 672 probes and 157 configurations.

| Simulator sacrifice | Cold before | Cold after | Repeated before | Repeated after |
| --- | ---: | ---: | ---: | ---: |
| Ply 4, START clock pawn takes queen on (66028,50) | 63.0 ms | 54.3 ms | 4.9 ms | 5.1 ms |
| Ply 40, INC middle bishop takes queen on (65926,−220346) | 116.5 ms | 105.1 ms | 14.4 ms | 14.1 ms |

The medians use five fresh Node 22.14.0 processes per revision and position,
with three repetitions per process after playing and undoing the first reply.
The cold catalogue portion fell from 18.0 to 9.1 ms and from 38.5 to 22.7 ms
respectively. Across the separate 209-reply replay, decision times were
14.7 ms at the median and 79.3 ms at the 95th percentile. The slowest was
320.7 ms when Black first closed the next bishop lock after White's quiet
departure from (66040,50) to (66039,50). That first lock reply still builds
the index of authored defense rules. These Node measurements used local data
and overlapped other checks. [Raw traces and reproduction](audit-storage.md#early-simulator-black-replies)
