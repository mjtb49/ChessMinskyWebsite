# Before the victory march

White physically moved a non-state queen in 9,926 of 9,928 continuations from the saved JZ and BLACK-input frontiers. Two isolated BLACK-input lines reached an input prompt requiring machine context. No played move violated the sandbox's safety checks. An assembled game traced the shared departure at that prompt through to king capture.

## Scope

The full local evidence retains 34 representative pending positions from the 12 unfinished authored setups. Each starts after its recorded White reply. The first experiment tried every Black reply remaining at its saved cursor and then followed one pressure line. The second tried every legal second reply wherever the first turn left play open. Both allowed 14 Black turns after the saved position, including passes. The longest continuation used ten. [Queen-release inventory](white-queen-release-results.md)

After each fork, Black preferred capturing a queen, another White piece, or occupying a square in the last four moves of White's current release plan. Other choices rotated between pawns, bishops and a pass, with a deterministic tie break. The original state queen's first Black pawn capture fixes the pocket for subsequent Black moves. Before that capture all original local actors can move. The isolated board has no deployed registers. Every physical Black and White move runs through the reviewer's actual-ply checks.

| Component | First replies | First lines moving a queen | Stopped on the first turn | Second replies | Second lines moving a queen |
|---|---:|---:|---:|---:|---:|
| JZ | 530 | 530 | 85 | 8,422 | 8,422 |
| BLACK input | 219 | 217 | 35 | 757 | 757 |

The December 9 replay reproduced all 9,928 continuations, including every
recorded move and candidate count. Of the 120 cases that closed before
the second fork, 118 ended with a physical queen release and two reached
the input prompt. Their individual first-turn traces matched the separate
first-fork runs. The assembled control also reproduced all 317 plies
through physical king capture. [Comparison and evidence](audit-storage.md#december-9-deviation-replays)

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

## Second replies from the compact local frontier

A further replay covered all 16 pending examples in the compact publication.
Black tried every remaining first reply and, where play continued, every
legal second reply. The capture, obstruction and rotating pawn/bishop/pass
policy above continued each branch for up to 18 Black turns. The longest JZ
line used seven turns and the longest BLACK-input line used nine. Every
tested continuation physically moved a released White queen. The 1,570 JZ
second-reply lines included 4,798 Black/White rounds and the 184 BLACK-input
lines included 996. Another 36 first replies released the queen on that turn.

| Component and captured pawn's original pocket | First replies | Releases on first turn | Second-reply lines |
| --- | ---: | ---: | ---: |
| JZ before the pawn capture | 88 | 18 | 206 |
| JZ Interior 5 | 73 | 5 | 1,356 |
| JZ Interior 7 | 5 | 3 | 5 |
| JZ Interior 8 | 3 | 1 | 3 |
| BLACK input before the pawn capture | 45 | 7 | 118 |
| BLACK input Interior 1 | 4 | 0 | 8 |
| BLACK input Interior 2 | 10 | 2 | 54 |
| BLACK input Interior 3 | 2 | 0 | 4 |

The December 9 replay matched all 1,754 second-reply lines move for move.
It also recorded the physical White and Black replies or Black passes on
the 36 branches that ended before the second fork. White moved a released
queen in all 36. These fixtures end at local queen release. The other positions in the
published frontier and later alternatives after the second reply retain
their original bounds. [Reproduction and traces](audit-storage.md#december-9-deviation-replays)

## Black deviates at the input prompt

On an assembled BLACK-input → HALT machine with all three registers at zero, Black reached the input prompt after 37 plies with the fifty-move rule and after 29 without it. Each layout supplied 109 physical choices. Three were legal numerical inputs (0, 1 and 13) that playback accepted on the main line. All 106 deviations on each layout led to a physical wall-queen move within ten White turns.

| Original Black actor | Deviations per layout |
| --- | ---: |
| Input-block actors, Interiors 1 through 7 respectively | 6, 10, 8, 8, 6, 8, 3 |
| R1, the queen on X | 51 |
| R2 | 3 |
| R3 | 3 |

The inventory includes every reachable destination of the X queen inside its block, all finite local moves in the seven pockets and each register's first reachable capture on every ray. It also samples moves near X, bends from the other registers toward X, and four further ray distances for R1. After the fork, a local actor or register takes the original state queen whenever available. Otherwise Black plays its physical programmed wait. A second, 16-turn release probe also lets Black take White's last mover. It reached the same 106 releases and three accepted inputs per layout, including Black's immediate pawn recapture in the input pipe.

The full games followed the state-queen attack policy for up to 240 Black turns after the prompt. All 212 deviations ended with White physically capturing the king. The six accepted inputs across the two layouts ended the probe at the input choice. The clocked forks played 29,701 plies in total, with a longest line of 382. The bare forks played 21,645 plies, with a longest line of 306. The clock peaked at 71 in the clocked games. Every nonterminal position after White's response was checked for an immediate Black king capture. Other combinations of later Black moves remain open. [Full traces and reproduction commands](audit-storage.md#physical-forks-at-the-black-input-prompt)

Three positions illustrate how Black can disrupt White's response.

- **Defend X with R2 or R3.** White can take the next fixed exit mark on the recorded route. The register on X remains on its actual square. Later, a marching queen can capture first its defender and then the queen on X. In the clocked R2 line, this separated the escort across the machine. An earlier traveller guarded the returning queen while her original partner collected a fresh escort from the bottom wall. White took the third register and the HALT king.
- **Take the state queen on 9.** Its guardian pawn recaptured, a rook moved into the pawn's vacancy, and a native queen followed. The responder now tracks that physical recapture even when the state queen was lost before a release plan was recorded.
- **Offer R1 on local (35,71).** The designated pawn recaptured there. Black could immediately retake with its pawn on (34,72), or wait and leave that pawn threatening the protected entrance. White checks the whole activation board and intercepts the threat before moving a wall queen. The original roof pawn has then moved or been captured. White uses its actual vacancy, moving the friendly pawn once more when it blocks the departure. The first queen left by the upper face three or four White turns after activation. Both Black choices led to king capture with and without the clock.

## Repeated input, reserved squares and the return to R1

Two machines started with registers (11, 2, 5). The first contained two successive BLACK states. Black submitted 7 on offset 17 in the first, then faced the second input prompt after 137 plies with the clock or 109 without it. The second machine placed a JZDEC instruction between BLACK and HALT. Its JB pawn barrier restricts which rows can carry a register value. Its input prompt came after 37 or 29 plies respectively. All forks started from legal moves on the assembled board.

At the prompt, the local and register attack inventory contained 107 moves on each board. The seven input interiors supplied 6, 10, 8, 8, 6, 8 and 3 departures respectively. R1 supplied 51 departures and three valid input controls. R2 and R3 supplied two departures each. White physically captured a king after all 104 departures on each of the four boards.

The second inventory played all 40 squares along the S diagonal for each of the values 0, 7 and 1,024. All 120 were physically reachable on each board. The repeated-input machine accepted 114 as numerical inputs. Offsets 1 and 2 belong to the other registers. The barrier machine accepted 108 inputs, since the JB barrier also excludes offsets 38 and 39. All 36 departures across the four boards ended in physical king capture. At the second clocked prompt, R1 moved from (386,−79) to (42692,−42385) on a reserved row for value 1,024. White continued along the exit marks, moved a wall queen on ply 157 and physically captured the king 234 plies after the fork. One valid move per board appears in both prompt inventories.

The third inventory allowed Black to submit 7 on offset 17, follow the recorded route, then deviate on the turn its queen should return from S to the R1 diagonal. Each board supplied 115 choices. The input block again supplied 49 local moves. The three interiors in its bottom cap supplied ten each. R1 supplied 31 departures and the recorded return. R2 and R3 supplied two departures each. Register choices included first captures on each ray, reachable squares within three of the expected register departure, arrival or White's last landing, and reachable intersections with that White queen's lines. All 456 departures led to king capture.

| Board | Plies before input / return forks | Plies played from input, S-square and return forks | Longest deviation after fork |
| --- | ---: | ---: | ---: |
| Successive BLACK states, clock on | 137 / 163 | 28,499 / 1,528 / 27,003 | 376 |
| Successive BLACK states, clock off | 109 / 135 | 20,595 / 1,072 / 18,339 | 300 |
| BLACK before JZDEC, clock on | 37 / 63 | 28,499 / 2,926 / 27,003 | 376 |
| BLACK before JZDEC, clock off | 29 / 55 | 20,595 / 2,014 / 18,339 | 300 |

Across the twelve sweeps, 908 distinct physical deviations ended in king capture. Another 452 distinct moves submitted a valid input and four played the recorded return. The counts include 196,412 post-fork plies, including duplicate controls. The clock peaked at 71 on the boards enforcing the fifty-move rule. After each departure Black captured the state queen when a register or a scoped local actor could reach her and otherwise used its physical programmed wait. The limits were 280 Black turns at the prompt and 300 on the return. Different later Black strategies remain open.

In a separate control, all 444 accepted S-square choices were played through the rest of the recorded game. Each returned R1 to the selected value, preserved R2 and R3 at that return and reached a physical king capture. The checked playback replayed 49,632 plies including the submitted inputs. [Full inventories, runtimes and reproduction](audit-storage.md#black-input-departures-on-s-and-on-the-return)
