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
