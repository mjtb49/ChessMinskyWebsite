# First Black departures while the state queen visits INC and JZ

The Universal Minsky Machine and Halting Game Simulator both take the state queen through INC State Top and JZ on their stock viewer main lines. We used White input count 2 and Black input value 17 with offset 3 whenever a prompt appeared. At the Black turns in the first 6,000 physical plies, the queen occupied an INC State Top rectangle 192 times and a JZ rectangle 396 times on each board. Universal visited 12 distinct INC local squares and 15 JZ squares. The simulator visited 12 and 9 respectively. A bounded route prefix can miss a later state.

The first-reply census retained the first visit to each distinct template-local queen square on each machine. Later visits to that local square can have different pieces or a different placement. The probes track the original queen from her initial world square. They check the Black actor's original owner and interior, current world square, physically legal move and the viewer's classification of the first departure. A register arriving from elsewhere and an original actor of a different placement have distinct records. World coordinates below are signed chess coordinates. The prefix counts physical main-line plies **before** the Black departure.

| Stock machine | Prefix | Placement origin | Queen world (local) | Original Black actor and move | First White reply | King capture ply, raid |
|---|---:|---|---|---|---|---:|
| Universal | 17 | JZ (44880,−111385) | (44946,−111315) (66,70) | Interior 7 pawn (44904,−111333) takes rook at (44903,−111334) | Queen from (44902,−111335) takes pawn | 101 |
| Universal | 709 | INC (3608,−17) | (3762,23) (154,40) | Interior 5 bishop (3754,23) takes pawn at (3755,24) | Queen from (3755,25) takes bishop | 793 |
| Simulator | 9 | INC (65868,−17) | (66022,23) (154,40) | Interior 5 bishop (66014,23) takes pawn at (66015,24) | Queen from (66015,25) takes bishop | 93 |
| Simulator | 217 | JZ (66220,−143285) | (66286,−143215) (66,70) | Interior 7 pawn (66244,−143233) takes rook at (66243,−143234) | Queen from (66242,−143235) takes pawn | 301 |

## All first local departures at the sampled queen squares

The 48 roots yielded 2,604 actual local Black departures. White played 2,263 state-queen release replies and 341 guardian recaptures. The physical board passed its invariant checks after each Black move and each White reply, with zero immediate Black king captures on the resulting turns. A further 41 moves continued the main line. Of the departures, 169 came from Black actors assigned to the queen's own named pocket. The remaining actors still belonged to the same physical placement. In particular, an incoming blue corridor or threshold can place the queen outside the named pockets.

| Queen placement | Roots | Actual departures | Recorded moves | Same named interior | Safe replies by Black actor's original Interior 1 through 8 |
|---|---:|---:|---:|---:|---|
| Universal INC | 12 | 499 | 10 | 30 | 91, 91, 91, 113, 113 |
| Universal JZ | 15 | 1,004 | 13 | 64 | 130, 85, 143, 85, 373, 143, 30, 15 |
| Simulator INC | 12 | 499 | 10 | 30 | 91, 91, 91, 113, 113 |
| Simulator JZ | 9 | 602 | 8 | 45 | 76, 54, 90, 49, 223, 83, 18, 9 |

INC contains five named interiors. Its same-pocket departures numbered 4, 11, 7, 4 and 4 respectively on each machine. For JZ Interiors 1 through 8, Universal had 8, 5, 13, 7, 24, 4, 2 and 1, and Simulator had 8, 0, 0, 7, 24, 4, 2 and 0.

## Additional JZDEC and START clock departures

The separate START clock and JZDEC State Top runs used WHITE count 3, BLACK value 17 and offset 3. With the state queen inside each component, all 162 first local Black departures received safe physical White replies. At the START clock, both machines had 24 departures at ply 1, with 8, 4 and 12 in Interiors 1 through 3. JZDEC State Top had 57 on each machine, with 8, 8, 8, 8, 10, 7 and 8 in Interiors 1 through 7. The queen reached the sampled JZDEC square at Universal ply 9 and Simulator ply 309. One additional physical move per root was the recorded continuation.

At all four roots we also played the Interior 1 bishop's capture of a White pawn to a physical Black king capture. White won in 84 further plies at Universal's clock, 172 at the Simulator's clock, 172 at Universal's JZDEC and 284 at the Simulator's JZDEC, counting from the first Black departure. Black used register raids, distant captures, ambushes and local pressure respectively. [Raw records and commands](audit-storage.md#additional-jzdec-and-start-clock-departures)

## Terminal games in INC and JZ

White physically captured a Black king in all 32 games. The games covered 7,692 physical plies starting with the first Black departure. At each of the four machine/component combinations, seven Black departures started in the queen's placement. The eighth was a remote control with an original INC or JZ actor in the other component. Each group contained three raid games, three physical-wait games and two games with local pressure. Four candidate moves were accepted recorded continuations. The probe rejected them as first departures and four different legal departures were used instead.

| Queen placement | White wins | Plies from prefix, min–max | Total plies | Departures by original interior in that placement |
|---|---:|---:|---:|---|
| Universal INC | 8 | 84–354 | 1,776 | I1 ×1, I2 ×1, I3 ×1, I5 ×4 |
| Universal JZ | 8 | 84–388 | 2,072 | I2 ×1, I4 ×1, I5 ×1, I6 ×3, I7 ×1 |
| Simulator INC | 8 | 84–356 | 1,780 | I1 ×1, I2 ×1, I3 ×1, I5 ×4 |
| Simulator JZ | 8 | 84–386 | 2,064 | I2 ×1, I4 ×1, I5 ×1, I6 ×3, I7 ×1 |

In four of those games the queen and the Black attacker occupied the same named interior. In Universal INC Interior 5 at prefix 711, Black played (3753,24)→(3753,23). In Simulator INC Interior 5 at prefix 11 the equivalent move was (66013,24)→(66013,23). The original state queen captured the pawn at (3749,18) and (66009,18) respectively. Black followed with local pressure, and White won after 316 and 318 physical plies. In JZ Interior 6, the corresponding starts were Universal prefix 19, (44937,−111314)→(44937,−111315), and Simulator prefix 219, (66277,−143214)→(66277,−143215). The state queen took the pawn at (44933,−111320) and (66273,−143220) respectively. White won after 372 and 370 plies.

The four remote controls kept the original queen in the listed placement and moved a Black actor in the other placement. With the queen in JZ, Black's remote INC bishop took the White pawn at (3755,24) in Universal and (66015,24) in Simulator. With the queen in INC, the remote JZ pawn took the rook at (55111,−111334) and (66243,−143234) respectively. Each immediate guardian recapture was played in the attacker's actual placement.

## Exterior handoff and decision time

The simulator's physical-wait game at INC prefix 9 exposed a delay at White ply 225. The queens occupied (66007,−364052) and (−175,−364054). The first roof pawn in the target order was on file 3. White searched 33,003 roof files before choosing (66007,−364052)→(66005,−364054). An isolated profile measured 29,317 ms for that single decision. When two queens are unaligned and a live register requires mutual protection, their first landing must lie on a queen ray from each traveller. If no fixed waypoint admits that first step, the candidate roof files follow directly from those intersections and the waypoint offsets. The strategy tests the remaining files in their original order with the full movement and safety checks.

The identical simulator ply took 170 ms in the new profile. Universal's equivalent JZ ply 267 took 196 ms, following an earlier 25,895 ms observation. An automated fixture also exercises both mirrored approaches on a roof exceeding four billion files and requires fewer than 20 section queries on either side.

Four full physical-wait replays independently matched all 742 programmed White moves through king capture after this change. The following measurements time the viewer's programmed controller on the Node replay with stock board assets available locally. Other Node and browser tests were running concurrently on the Windows i7-1370P host. The first call includes responder initialization, and later calls use the live caches from actual play. Browser network and drawing time are outside these numbers.

| Machine and queen placement | First call (ms) | Later median (ms) | Later p95 (ms) | Later max (ms) |
|---|---:|---:|---:|---:|
| Universal INC, prefix 709 | 10,418 | 88 | 452 | 1,627 |
| Universal JZ, prefix 17 | 2,306 | 61 | 407 | 652 |
| Simulator INC, prefix 9 | 2,914 | 82 | 346 | 1,623 |
| Simulator JZ, prefix 217 | 10,889 | 83 | 481 | 1,049 |

The 32 terminal probes also invalidated the first preview, recomputed it at the same board position and checked that the move and role matched. They timed the first proposal after their independent initial invariant check. Across the eight games per row, median first/repeated times were 1,405/220 ms for Universal INC, 984/17 ms for Universal JZ, 1,025/26 ms for Simulator INC and 1,167/43 ms for Simulator JZ. These are elapsed times on the stated histories and host. Additional stock campaigns follow the separate [BLACK Input physical starts](black-input-march-starts.md).

## Departures after 8,611 to 23,019 main-line plies

We followed each stock main line for 24,001 physical plies, choosing four iterations at each WHITE prompt. Six later placements put the state queen and the attacking bishop or pawn in the same original pocket. No BLACK input was needed to reach these six turns. The world origin identifies which copy of the component was tested.

| Machine | Component and pocket | Prefix | Placement origin | Safe first replies | Plies to king after bishop departure | Plies to king after pawn departure |
|---|---|---:|---|---:|---:|---:|
| Universal | INC Interior 5 | 8,611 | (88,−17) | 38 | 124 | 174 |
| Universal | JZDEC State Top Interior 6 | 9,511 | (46156,−17) | 54 | 84 | 172 |
| Universal | JZ Interior 6 | 19,119 | (50160,−111385) | 63 | 84 | 174 |
| Simulator | INC Interior 5 | 16,211 | (1628,−17) | 38 | 126 | 172 |
| Simulator | JZDEC State Top Interior 6 | 10,911 | (68200,−17) | 54 | 84 | 174 |
| Simulator | JZ Interior 6 | 23,019 | (69036,−143285) | 63 | 84 | 174 |

Across the six roots all 310 genuine first departures received a safe White reply, with 272 state-queen release moves and 38 guardian captures. Another six moves continued the recorded main line. Each machine had the same counts by original Black pocket. In Interior order these were 8, 8, 8, 10, 4 for INC, then 8, 8, 8, 8, 10, 4, 8 for JZDEC State Top, and 9, 6, 10, 6, 25, 4, 2, 1 for JZ. Four alternatives at each root belonged to the state queen's own pocket.

All 12 selected games ended with a physical Black king capture. The bishops opened with quiet three-square diagonal moves and Black followed with register raids. The pawns opened with a one-square advance, followed by short-range register targeting in INC, long-range targeting in JZ and register attacks with local ambushes when available in JZDEC. All three original register queens actually made captures in each game. The six bishop games also played 98 local counterattacks and five further register raids. The 12 games used 1,626 plies from the first Black departure and never exceeded 29 quiet halfmoves.

On the concurrent Node runs, median White decision times after the first reply ranged from 23 to 119 ms across games. The slowest such decision in each game ranged from 1.19 to 1.86 seconds. The responder had already initialized the invariant checks for each game. These are elapsed times on the specified positions. [Evidence, checksums and commands](audit-storage.md#later-inc-jz-jzdec-and-post-input-simulator-departures)

### Simulator JZ Interiors 8, 3 and 2

The other JZ branch brought the state queen into three pockets absent from the Simulator's earlier 6,000-ply sample. All three are in the placement at (66572,−143285). Across these roots 205 first departures produced safe physical replies, including 174 state-queen release moves and 31 guardian captures. Three other moves followed the main line.

| Prefix | Queen local square | Queen interior | Actual departures by original Black Interior 1 through 8 | Same-pocket challenge | Plies to king |
|---:|---|---:|---|---|---:|
| 7,323 | (68,55) | 8 | 9, 6, 10, 6, 25, 10, 2, 1 | Pawn captures rook, followed by local pressure | 370 |
| 7,327 | (74,34) | 3 | 9, 6, 9, 6, 25, 10, 2, 1 | Bishop captures pawn, followed by register raids | 118 |
| 7,331 | (56,18) | 2 | 9, 5, 10, 6, 25, 10, 2, 1 | Bishop captures pawn, followed by register attacks and ambushes | 174 |

White's guardian immediately recaptured in all three games. The Interior 8 game included two further rook captures by Black. In the Interior 3 game Black later took a White queen. White still physically captured the king in both games. [Full records](audit-storage.md#later-inc-jz-jzdec-and-post-input-simulator-departures)

### Returning to INC and JZ after 60,000 plies

On each large machine, the state queen occupied the following local squares
on three later Black turns. The world placements and state numbers differed
between the machines. Universal used four WHITE iterations and the Simulator
used one. Each root had one recorded continuation in addition to the genuine
departures below.

| Played prefix | State queen | First departures on each machine, in original Interior order | White replies on each machine |
|---:|---|---|---|
| 60,011 | JZDEC State Top (184,40), Interior 6 | 8, 8, 8, 8, 10, 4, 8 | 48 queen-release moves, 6 guardian captures |
| 60,019 | JZ (48,70), Interior 6 | 9, 6, 10, 6, 25, 4, 2, 1 | 54 queen-release moves, 9 guardian captures |
| 60,111 | INC State Top (136,40), Interior 5 | 8, 8, 8, 10, 4 | 34 queen-release moves, 4 guardian captures |

All 310 first departures produced safe physical replies. The full inventory
on the preceding and updated implementations matched on actors, squares,
captures and outcomes. This comparison checks the first response and immediate
Black king-capture threat. In the updated Node run the three root medians,
in table order, were 1,982, 1,769 and 1,130 ms on Universal and 1,896,
938 and 1,511 ms on the Simulator. Other checks were running concurrently.

On the frozen updated runtime, we then played one departure per root to the end of the game. The two presets used different attackers at each corresponding root. The first White response matched the inventory on the piece, both squares, captured piece and role in all six games.

| Prefix | Universal departure and subsequent Black policy | Plies to king capture | Simulator departure and subsequent Black policy | Plies to king capture |
|---:|---|---:|---|---:|
| 60,011 | Interior 6 pawn advance, ambush | 174 | Interior 7 bishop takes pawn, far | 172 |
| 60,019 | Interior 8 pawn takes rook, raid | 126 | Interior 5 bishop takes pawn, ambush | 172 |
| 60,111 | Interior 3 bishop takes pawn, far | 174 | Interior 5 pawn advance, raid | 124 |

White physically captured a Black king in all six games, covering 942 plies from departure and 471 programmed White replies. The three bishop captures and the pawn's rook capture drew immediate guardian recaptures. After both quiet pawn advances the state queen took a Black pawn. Black made 27 further captures across the six games. The highest quiet clock was 29. Each game allowed up to 800 additional plies after the opening departure. The raids included register and local attacks for up to 64 Black turns, ambushes added local attacks for up to 36, and the far policy preferred distant register targets before physical waits. [Frozen inventories, terminal traces and reproduction commands](audit-storage.md#december-10-billion-piece-playback)

### Simulator BLACK Input after accepting 23

With one WHITE iteration, Black played the recorded input value 23 at offset 5 on ply 239,338, sending R1 to world (508197,−364978). We tested the next three Black turns while the original state queen was still inside the input block. Every first departure among the original local Black actors received a safe physical reply. The 139 replies comprised 113 state-queen release moves and 26 guardian captures. The inventory also identified one recorded continuation per root.

| Prefix | Queen local square | Queen interior | Actual departures by original Black Interior 1 through 7 |
|---:|---|---:|---|
| 239,339 | (31,33) | 2 | 6, 9, 8, 8, 6, 8, 3 |
| 239,341 | (13,33) | 2 | 6, 4, 8, 8, 6, 8, 3 |
| 239,343 | (13,17) | 1 | 5, 10, 8, 8, 6, 8, 3 |

An independent run on a frozen Node 22.14.0 snapshot reproduced all
139 replies and the three recorded continuations. Across the physical
deviations at each root, nearest-rank 50th percentiles were 1,077, 1,099 and
987 ms in prefix order. The slowest replies took 2,143, 1,607 and
2,157 ms respectively while other checks ran on the same host.
[Comparison and trace hashes](audit-storage.md#generated-seeds-192-through-207-and-viewer-history)

At prefix 239,339 the Interior 2 bishop captured a White pawn. A guardian queen immediately took that bishop. White won on ply 239,423 after 84 plies of register raids, local counterplay and programmed replies. At prefix 239,343 the Interior 1 pawn advanced. The state queen took the local bishop, and White won after 174 plies against distant register attacks and physical waits. The equivalent Interior 2 fork on the clocked four-state preset reached king capture on ply 223. The browser reproduced all 42 White replies with the recorded offset, including a separate Undo and manual recapture check at the fork.

On the 174-ply line, two Node replays checked all 239,343 recorded prefix moves and recomputed every one of the 87 White replies. The moves, capture roles and physical king capture matched. At ply 239,501 the HALT-clock escort checked a projected route. Locating the original travellers repeatedly walked the entire history of the projected board and consumed 1.55 seconds in a CPU profile. The validator now prepares the same checked piece-identity index on a projected board that it uses on the live board. It keeps the actual hypothetical moves and checks edits to the prefix before reuse.

| White decision time | Before projected-board indexing | After projected-board indexing |
|---|---:|---:|
| First reply | 2,479 ms | 3,036 ms |
| Later median (86 replies) | 434 ms | 522 ms |
| Later p95 | 2,755 ms | 1,592 ms |
| Physical register capture, ply 239,347 | 3,038 ms | 4,810 ms |
| HALT-clock escort, ply 239,501 | 3,292 ms | 1,689 ms |

These are elapsed times on the loaded Windows host with an in-memory stock board. The verified prefix itself took 57 and 99 seconds respectively. The register capture also included exposed-square and ray calculations and the in-memory assembly's placement verification. The published viewer can verify its stock assembly against published chunk digests. The single-digit-millisecond target remains unmet on these longer decisions.

Chrome 158 ran the packed site through the same 239,517 physical plies, matching all 87 programmed White moves and the king capture. The first reply took 2.00 seconds. The 86 subsequent replies had a median of 644 ms, a 95th percentile of 1,630 ms and a maximum of 2,519 ms. The longest observed gap in an 8 ms UI timer during a decision was 500 ms. Other tests were active on the host. The five replies around the final escort fetched zero additional Simulator placement chunks or ray indexes.

| Chrome ply | White action | Elapsed | Longest UI timer gap |
|---:|---|---:|---:|
| 239,497 | HALT-clock escort | 1,308 ms | 300 ms |
| 239,499 | HALT-clock release | 1,023 ms | 200 ms |
| 239,501 | HALT-clock escort | 1,964 ms | 464 ms |
| 239,503 | HALT-clock escort | 1,944 ms | 393 ms |
| 239,505 | HALT-clock escort | 1,168 ms | 225 ms |

Across the whole browser replay the Simulator geometry used 73 distinct placement requests (43,565 encoded bytes) and one ray index (2,955 encoded bytes). The physical register capture at 239,347 took 1,630 ms, including 22 placement requests totaling 6,782 bytes. The browser completed all 463 main-line checkpoints.

The twelve roots in this later campaign yielded 654 safe first responses and twelve recorded continuations. White won all 17 selected games on the two largest machines in 2,546 plies from departure. These complete games cover selected later counterplay against each first departure. [Raw traces, bounds and reproduction](audit-storage.md#later-inc-jz-jzdec-and-post-input-simulator-departures)

## Reproduction and limits

The first-reply sweep enumerates every move returned for original Black actors in the queen's placement on those turns, excludes physical continuations accepted by the main line, and plays White's actual response. It checks assembled invariants after both played plies and checks Black's next physical king capture across the board. The terminal runs check each later physical ply, safe vacancy deadlines, march history, clock, terminal wins and kingless milestones. Black uses a physical programmed wait, plays local contact attacks for up to 36 Black turns, or leads with up to three register captures and continues register captures and contact attacks for up to 64 Black turns. The bound is 800 additional physical plies after the first Black departure.

The first two commands run a particular terminal game. The remaining commands enumerate the first replies at each surveyed queen square.

```powershell
node tools/march/probes/probe-march-component-starts.js universal 17 "44904,-111333" "44903,-111334" raid
node tools/march/probes/probe-march-component-starts.js game-simulator 9 "66014,23" "66015,24" wait
node tools/march/probes/probe-component-first-replies.js universal 17,25,709,711,735,1429
node tools/march/probes/probe-component-first-replies.js game-simulator 9,13,35,217,225,229
node tools/march/probes/probe-component-first-replies.js universal 19,21,23,27,29,31,33,713,715,717,733,737,777,779,781,783,1423,1425,1427,1431,1433
node tools/march/probes/probe-component-first-replies.js game-simulator 11,15,17,33,37,77,79,81,83,219,221,223,227,231,233
```

The terminal command accepts an exact preset, prefix, Black departure and Black destination, then optional policy, White count, Black value, offset and post-departure ply limit. The sweep accepts a preset and increasing comma-separated odd prefixes, followed by the same optional inputs. The raw output records actual moves, world and local placement coordinates and original actor identities. Success on these selected branches does not establish a win against every Black continuation. [Evidence, checksums and runtime provenance](audit-storage.md#inc-and-jz-component-starts-on-the-two-largest-presets)

## Register-first departures and HALT-clock verification

Black opened six further games by using an original register queen to take a White pawn while the state queen occupied an INC or JZ pocket. Each root used four WHITE iterations. We inventoried the legal captures at the end of the three register queens' rays and played one selected capture per root. R1 continued with register raids and local contact attacks. R2 tried register captures and local ambushes. R3 preferred distant targets on subsequent register turns. The continuation limit was 800 physical plies after the opening capture.

| Machine | Main-line prefix | State queen's pocket | Register | Available opening captures | Plies from departure to king capture |
|---|---:|---|---|---:|---:|
| Universal | 6,811 | INC Interior 5 | R1 | 6 | 82 |
| Universal | 7,619 | JZ Interior 6 | R2 | 4 | 170 |
| Universal | 7,911 | INC Interior 5 | R3 | 5 | 170 |
| Simulator | 7,419 | JZ Interior 6 | R1 | 4 | 122 |
| Simulator | 11,011 | INC Interior 5 | R2 | 4 | 170 |
| Simulator | 16,119 | JZ Interior 6 | R3 | 4 | 170 |

White recaptured the invading register queen immediately in every game. At Universal ply 6,811 R1 went from (−134,−289381) to (111295,−177952). The guardian queen from (111296,−177953) took R1. At Simulator ply 7,419 R1 went from (−214,−364173) to (143371,−220588), and White recaptured from (143372,−220589). Black made 22 further captures across the six games. Replaying all six after the clock and route changes reproduced all 442 White responses and every physical Black move through king capture, covering 884 plies from departure. The highest quiet clock was 27.

At the HALT clock White must verify three hypothetical plies for a guarded bishop exchange, including the guard pawn's recapture and the second White queen's answer. The verifier now checks the identity of the released helper before reconstructing the breach. It follows the original pieces through each projected ply and looks for a legal recapturing queen within that clock's width and height. For multi-step routes, the programmed responder extends the checked piece identities at each physical landing. A regression follows a three-bend passage after 512 real shuttling plies and checks the queen's original square at successive hypothetical turns.

Chrome 158 replayed the same Simulator BLACK Input departure on two successive packed builds. With a fresh browser session and network cache disabled in each run, both matched all 239,343 main-line moves, the 174 further physical plies, and all 87 programmed White decisions through king capture. The prefix took 101.8 and 96.9 seconds. All 462 and 460 scheduled history checkpoints respectively finished. Times below are rounded elapsed milliseconds, with other tests sharing the host.

| Packed Simulator decision | Previous build | Updated build |
|---|---:|---:|
| First response, ply 239,345 | 1,959 | 3,477 |
| Median of the following 86 replies | 483 | 375 |
| 95th percentile of the following 86 | 1,596 | 1,036 |
| Slowest of the following 86 | 2,008 | 1,960 |
| Exposed R1 capture, ply 239,347 | 1,610 | 1,960 |
| HALT-clock escort, ply 239,501 | 1,596 | 1,093 |
| HALT-clock escort, ply 239,503 | 1,607 | 936 |
| Largest gap in an 8 ms UI timer during any reply | 392 | 338 |

Each run fetched 73 distinct placement chunks (43,565 encoded bytes) and one ray index (2,955 bytes) over the complete game. Neither needed a new geometry request on any of the five White turns between plies 239,497 and 239,505. The updated build reduced the later median and p95 on this game. The cold first response and the R1 capture took longer on this pair of runs, and individual deep tactical decisions still took seconds. [Physical traces, timing samples and reproduction](audit-storage.md#register-first-departures-and-halt-clock-timing)

In a separate Node comparison, two frozen runtimes in one process differed only in the three changed march files. Both replayed the same 239,517 plies. We alternated calculation order and recomputed each of the five decisions surrounding the HALT-clock escort five times per version. All previews matched. The median of those 25 decisions was 1,987 ms before and 2,039 ms after. At ply 239,501 the respective ranges were 2,519–12,807 ms and 3,269–9,291 ms, with medians of 6,105 and 7,060 ms. The host was serving other extensive tests. The first state-queen release before march activation also measured slower (1,418 to 1,969 ms). The isolated measurements did not establish a consistent elapsed-time gain from these three files.

The final source CPU profile at ply 239,501 still attributed 471 ms of sampled time to identifying the original queens on an earlier register-capture board. Rewinding the invariant replay accounted for 243 ms, and finding the tracked Black king accounted for 221 ms. Those costs depend on the played history even though the five browser decisions needed no new stock geometry.
