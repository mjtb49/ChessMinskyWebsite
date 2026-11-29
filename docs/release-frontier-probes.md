# Before the victory march

White physically moved a non-state queen in 9,926 of 9,928 continuations from the saved JZ and BLACK-input frontiers. Two isolated BLACK-input lines reached an input prompt requiring machine context. No played move violated the sandbox's safety checks. An assembled game traced the shared departure at that prompt through to king capture.

## Scope

The full local evidence retains 34 representative pending positions from the 12 unfinished authored setups. Each starts after its recorded White reply. The first experiment tried every Black reply remaining at its saved cursor and then followed one pressure line. The second tried every legal second reply wherever the first turn left play open. Both allowed 14 Black turns after the saved position, including passes. The longest continuation used ten. [Queen-release inventory](white-queen-release-results.md)

After each fork, Black preferred capturing a queen, another White piece, or occupying a square in the last four moves of White's current release plan. Other choices rotated between pawns, bishops and a pass, with a deterministic tie break. The original state queen's first Black pawn capture fixes the pocket for subsequent Black moves. Before that capture all original local actors can move. The isolated board has no deployed registers. Every physical Black and White move runs through the reviewer's actual-ply checks.

| Component | First replies | First lines moving a queen | Stopped on the first turn | Second replies | Second lines moving a queen |
|---|---:|---:|---:|---:|---:|
| JZ | 530 | 530 | 85 | 8,422 | 8,422 |
| BLACK input | 219 | 217 | 35 | 757 | 757 |

The 120 lines settled on the first turn supplied no second reply. Counting repeated prefixes in the two experiments, White played 36,512 physical moves and Black played 23,488, with 13,026 additional abstract Black passes. Black bishops captured White pawns 2,353 times. White immediately recaptured the bishop on its landing in all 2,353 occurrences. In JZ Interior 5 a bishop took the pawn on (59,56) from (61,54), and the queen on (58,57) recaptured. In BLACK-input Interior 1 the corresponding moves were B(17,17)×(16,18) and Q(15,19)×(16,18).

## Counts by starting position

Each cell gives first replies / second replies. The headings identify the pocket of the pawn already taken by the original state queen at the saved position. A dash means the full evidence retained no pending example for that combination. “Absent” identifies the authored setup with both critical pawns removed.

| JZ setup | Before capture | Interior 5 | Interior 7 | Interior 8 |
|---|---:|---:|---:|---:|
| release-1 | 44 / 103 | 18 / 383 | — | — |
| release-3 | 44 / 103 | 13 / 173 | — | — |
| release-5 | 44 / 110 | 19 / 289 | — | 2 / 2 |
| release-17 | 44 / 110 | 26 / 583 | 3 / 3 | — |
| release-1, absent | 44 / 103 | 26 / 594 | 2 / 2 | — |
| release-3, absent | 44 / 103 | 23 / 511 | — | 1 / 1 |
| release-5, absent | 54 / 2,297 | 18 / 287 | — | — |
| release-17, absent | 57 / 2,583 | 4 / 82 | — | — |

| BLACK-input setup | Before capture | Interior 1 | Interior 2 | Interior 3 |
|---|---:|---:|---:|---:|
| release-12 | 47 / 203 | 6 / 15 | 2 / 4 | 2 / 3 |
| release-14 | 47 / 203 | 6 / 15 | 3 / 12 | 2 / 4 |
| release-16 | 45 / 118 | 2 / 4 | 1 / 1 | — |
| release-18 | 45 / 118 | 2 / 4 | 9 / 53 | — |

In the before-capture positions of BLACK-input release-12 and release-14, B(15,15)–(17,17) left the sandbox at the input prompt. The two saved prefixes meet at the same machine position. In a clocked BLACK-input → HALT machine with initially zero registers, Black deviated from the opening on ply 38 with B(23,33)–(27,29), leaving its register queen on X. White's state queen immediately captured it on local (35,48). With Black subsequently shuttling its HALT king, the first wall queen moved on ply 49. White physically captured the king on ply 317. The full-board probe checked the construction invariants after each nonterminal deviation or response.

These experiments cover the saved representatives and one continuation policy after the forks. The original inventory still has 343,893 queued positions across those 12 setups. Later Black replies remain unenumerated. [Bounds, runtime and reproduction commands](audit-storage.md#before-the-victory-march)
