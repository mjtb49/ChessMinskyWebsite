# Implementation and deviation validation

The implementation suite exercises the programmed responders, board geometry,
browser controls, replay and audit accounting. The three searches answer
different questions and publish their own bounds and unresolved cases.

| Inventory | Question |
| --- | --- |
| [White queen release](white-queen-release-results.md) | Against every admitted Black reply, does White liberate or move an original non-state queen, or capture the Black king? |
| [Ordinary confinement](black-deviation-results.md) | Do local Black actors stay confined, including after a White queen gains a move? The [larger central JZ searches](black-deviation-local-followup.md) record their own policy and limits. |
| [Register attacks](register-queen-audit.md) | Can an outside queen enter an interior, free an immobile non-pawn or enable a pawn to reach the bottom edge within the declared model? |

## December 10 billion-piece checks

The [short Simulator timing study](simulator-response-time.md) follows 20,000
consecutive main-line plies, complete deviation games and register forks
near both interpretations of the 10,000-move limit.

The Universal and Simulator histories used for playback comparisons contain
19,119 and 239,343 main-line plies before Black's departure. Against commit
`f81455b`, a cold reconstruction of the machine state from those physical
moves fell from 12.05 to 3.16 ms and from 368.19 to 71.46 ms respectively.
The program now locates the state queen's entrance by its file and rank.
Custom overlapping entrances retain their original first-match order.

On the Simulator, identifying the first deviator after an already displayed
main line took 0.02 ms and read two move records. The earlier evaluation
took 87.01 ms and read 239,344. Undo restored the main-line evaluation in
both versions. These are medians of nine alternating Node 22.14.0 trials.
They measure the display's account of who departed and the machine projection
separately from selecting a chess response.
[Benchmark and recorded histories](audit-storage.md#december-10-billion-piece-playback)

The earlier and updated responders produced identical safe physical moves
for 310 first Black departures after 60,011, 60,019 and 60,111 plies on the
two machines. In a separate sweep, 62 first and 648 second White departures
all received physical Black replies. White physically captured a Black
king in all 12 selected games, six beginning with a register move and six
with a local departure. Together these games cover 1,826 plies after
departure, including 913 programmed White replies.
[Component and register games](march-component-starts.md#returning-to-inc-and-jz-after-60000-plies) · [White departure evidence](audit-storage.md#december-10-billion-piece-playback)

All 2,555 implementation tests passed with zero skipped. The full
construction verifier matched the expected counts and dimensions in both
clock configurations. The assembled checks reproduced the 66 deferred
gate-guard cases and all 56 boundary moves that become illegal in the
assembled board. Editing an already checked historical move or its saved
board now causes the responder to recheck the blockade it affected.
[Editable-history tests](black-input-march-starts.md) · [Verification logs](audit-storage.md#december-10-billion-piece-playback)

At whole-machine zoom, median paint time during a pan fell from 22.5 to
4.3 ms on Universal and from 27.7 to 4.5 ms on the Simulator. The p95
interval between displayed frames fell from 50.1 to 16.8 and 33.3 ms
respectively. None of the pans requested a programmed move. The packed
site passed all six GUIs and 13 march collections in both Chrome and Edge.
Eight manual departures in Chrome also reproduced the opponent's automatic
reply after Undo and Move.
[Camera and pointer measurements](audit-storage.md#large-preset-camera-and-pointer-controls)

### Repeated browser timing after a Black departure

Chrome replayed the same two games on `f81455b` and the updated packed
site. Each build ran twice per machine in fresh browser sessions. Universal
departed after 19,119 main-line plies and the Simulator after 239,343.
Every run matched all 87 programmed White moves and the physical king
capture. The median, p95 and maximum below pool the 86 later decisions
from each run, giving 172 per row. Times are elapsed milliseconds.

| Machine and build | First reply in each run | Later median | Later p95 | Later maximum | Longest UI timer gap |
|---|---:|---:|---:|---:|---:|
| Universal, previous | 428 / 308 | 75 | 213 | 461 | 119 |
| Universal, updated | 323 / 418 | 79 | 193 | 572 | 143 |
| Simulator, previous | 645 / 1,672 | 463 | 1,654 | 3,844 | 679 |
| Simulator, updated | 679 / 4,266 | 540 | 1,499 | 2,759 | 729 |

With the full test suite finished, the trials ran one at a time on the same
shared Windows host. The p95 fell on both machines while both pooled
medians increased. On the Simulator the number of later decisions taking
at least a second fell from 21 to 16. All scheduled background checks
completed. Each complete game used the same placement chunks on both
builds, 94 for Universal and 73 for the Simulator.

In an earlier pair with other tests running, the updated Universal took
4,016 ms on an exposed-register capture and had a 2,444 ms UI timer gap.
The updated Simulator's first reply took 3,477 ms in that comparison.
These cases and the serial runs still exceed a single-digit millisecond
target. The Simulator profile attributes part of the cost to recovering
the original escort queens and checking editable history before publishing
the move.
[Reproduction and raw timings](audit-storage.md#december-10-billion-piece-playback) · [Simulator timing by physical ply](march-component-starts.md#register-first-departures-and-halt-clock-verification)

### Input distance on the assembled Simulator

Chrome replayed 239,337 recorded plies on the 2,106,382,126-piece board.
At the BLACK prompt it tried three values with offset 5. R1 physically
reached the designated S square in each case and returned to the R1 ray
on ply 239,364. The displayed register value matched the submitted integer.
The timing of the S move includes physical validation and playback.

| Input | R1 landing on S | S move | Median of following 26 main-line plies | Median of 174 White replies after the pawn departure |
|---:|---|---:|---:|---:|
| 23 | (508197, −364978) | 2.2 ms | 0.7 ms | 439 ms |
| 1,000,000,007 | (40000507557, −40000364338) | 2.2 ms | 0.7 ms | 522 ms |
| 1,000,000,000,039 | (40000000508837, −40000000365618) | 1.3 ms | 0.5 ms | 467 ms |

After verifying each assignment, the test used Undo to return to ply
239,343. Black advanced the original Interior 1 pawn from (143281,−109)
to (143281,−110) and played the programmed physical waits thereafter.
All 174 White replies had the same coordinates and roles in the three
games. White captured the king on (25,19) on ply 239,691 each time.
The S moves fetched zero placement chunks. The three values ran in the
same tab in the order shown. The larger values reused previously downloaded
geometry. The largest timer gap during a tactical reply was 397 ms.
[Input-distance trace and reproduction](audit-storage.md#december-10-billion-piece-playback)

A separate fixed-board control changed just the number of remote physical
pawns, from one to a billion and then a trillion. At every size the same
mandatory BLACK-input recapture used 310 static lookups, 27 segment
queries, eight ray queries and one local placement chunk. A second board
with a reachable Black king produced the same terminal queen capture
at every size, with 215 static lookups, 28 segment queries, eight ray
queries and one local chunk. The two tests check the physical endpoints,
midpoint and adjacent empty squares of the generated rank.
[Controlled geometry tests](audit-storage.md#december-10-billion-piece-playback)

The stock presets have indexes for their kings and assembled placements.
A custom position without those indexes can require a scan of its
placements. Checking a new capture square also follows adjacent files of
original Black pawns to detect a blockade across component boundaries.
The longest such file within a stock template has 16 pawns, on files 23
and 25 of the two ordinary transition entrances. The stock vertical pipe
contains no Black pawns. A custom arrangement with a longer uninterrupted
pawn file takes more work on its first capture check.
[Capture check](../src/strategy/white/white-world-invariants.js) · [King lookup](../src/chess/king-squares.js)

## December 9 follow-up

All 2,547 implementation tests passed with zero skipped. The five-position
assembled checks reproduced all 66 deferred gate-guard cases and all 56
boundary moves that become illegal when adjoining components are present.
The full construction verifier matched the expected piece counts and
dimensions with and without the fifty-move rule. With the clock enabled,
Universal contains 1,323,165,101 pieces on a 289,434 × 332,457 board and
the Simulator contains 2,106,382,126 pieces on a 366,186 × 431,766 board.

On Universal and the Simulator, 654 further first Black departures in INC,
JZ, JZDEC and BLACK Input received verified safe physical replies. The
17 continuations selected for sustained play all ended in White king capture.
They include games after Black actually submitted input 23 with offset 5.
[Starts and bounds](march-component-starts.md#departures-after-8611-to-23019-main-line-plies)

The ten-preset White-deviation replay matched all 12,970 decisions, including
69 manual stops in kingless Small BLACK I/O. The local JZ and BLACK-input
sweep matched 9,926 releases and two input stops across 9,928 continuations.
[Historical comparisons](audit-storage.md#december-9-deviation-replays)

Three generated games exposed a blocked marked route in a previously
visited HALT clock. The repaired runs won on plies 131, 331 and 369. The
generated-machine campaign also played 29 register-deviation branches to a
king capture, including the 331-ply witness.
[HALT clock starts](march-halt-chambers.md) · [Generated games](generated-machine-checks.md#seeds-192-through-207)

Chrome and Edge ran all six GUIs and the 13 march collections. In Chrome,
all ten presets continued to play while hidden, retained their automatic-side
settings, and reproduced the same preview after Undo and replay. In the
history-panel comparison at 32,768 plies, the median render time over
three trials fell from 1,374.8 ms to 2.5 ms. The current panel kept 28
rows mounted at every tested size through 10 million synthetic plies.
[History and browser evidence](audit-storage.md#generated-seeds-192-through-207-and-viewer-history)

In the built site, the initial march confinement check on Universal and
the Simulator used their published placement indexes and downloaded zero
placement chunks after loading the manifest and templates. The checks took
85 and 43 ms respectively in one Chrome run. The same check on the smaller
four-state machine loaded four chunks (1,576 gzip bytes) and took 214 ms.
Long physical histories and individual tactical searches can still take
seconds. On the final packed site, Chrome reproduced both histories through
king capture, including all 87 programmed White replies in each. The timing
columns after the first reply cover the remaining 86 decisions.

| Machine | Verified physical plies | First reply | Median | 95th percentile | Maximum |
|---|---:|---:|---:|---:|---:|
| Universal | 19,293 | 904 ms | 221 ms | 437 ms | 1,369 ms |
| Simulator | 239,517 | 2,000 ms | 644 ms | 1,630 ms | 2,519 ms |

The Simulator escort at ply 239,501 took 1,964 ms, including a 464 ms
timer gap. That reply made no geometry request. The largest timer gaps
across the two games were 294 and 500 ms respectively. Other tests were
running on the host. [Setup measurement](../tools/diagnostics/benchmark-march-setup.js) · [Deep reply timings](march-component-starts.md#simulator-black-input-after-accepting-23)

## December 9 large-machine checks

The earlier implementation suite passed all **2,539 tests**, with zero skipped. Full construction verification matched the six materialized hashes and ten larger piece counts and dimensions, including both clock settings for Universal and the Simulator. The assembled join index matched the independent scan of all 1,948 Universal and 2,520 Simulator lock targets. The working-tree size check passed with 27 tracked audit or log files totaling 5.94 MiB.

White physically captured a Black king in all 65 newly sampled games on Universal and the Halting Game Simulator. Black used all three register queens, quiet threats and withdrawals, consecutive captures, local actors and ambushes. Sixty games started with a quiet move selected from 1,376 candidates. Five used a direct capture. The latest forks followed 2,001 and 4,001 actual main-line plies. Across those 24 games Black took five White queens and an independent replay checked all 2,144 Black turns for an available capture of a White king. At the clock deadline, all 250 additional deviations received safe resets. Other legal Black continuations remain open. [Games and per-machine results](march-opening-relays.md#large-machine-raids-after-677-781-and-891-plies)

In a separate campaign, the state queen physically occupied INC State Top or JZ at 48 forks on Universal and the Simulator. White made a safe physical reply to all 2,604 admitted local Black departures. Of those, 169 began in the state queen's own named pocket. All 32 continuations selected for terminal play ended in White king capture. One Simulator exterior decision had examined 33,003 roof files. Restricting the first landing to squares both travellers could reach preserved the move and reduced decision time from 29.3 seconds to 170 ms. [INC and JZ games and search limits](march-component-starts.md)

All 162 local departures at four further START clock and JZDEC State Top roots also received safe physical replies. The four games continued to completion ended in king capture 84–284 plies from departure. [Additional JZDEC and clock roots](march-component-starts.md#additional-jzdec-and-start-clock-departures)

Across the six presets with a BLACK instruction, all 680 tested departures at the input gate received safe physical White replies, including 112 on the Simulator. White captured a king in all 26 sampled games with a king and the designated lock pawn in all five kingless games. All five Simulator games ended in king capture. Its first BLACK Input gate lies 239,317 physical plies from its published starting position with White input 1. Twenty plies later Black could capture the original state queen with register R1. White recaptured R1 with a pawn and took the Black king 82 plies from the departure. The Universal program has no BLACK instruction. [BLACK Input games and bounds](black-input-march-starts.md)

For departures by White, 6,250 physical deviations on the two large presets reproduced the preceding replies. Another 19,370 follow-up moves after a state-queen sacrifice all received legal Black replies. Two king-shuttle lines reached the intended fifty-move draw. In 1,790 local JZ and BLACK-input continuations, an original non-state White queen physically moved within nine Black turns. [White departures](late-white-departures.md#large-preset-departures-at-seven-more-turns) · [Local release checks](release-frontier-probes.md)

The separate register-attack search tested the first 768 external deployments and actual White replies on each of BLACK Input and HALT State Top. Neither run found a violation. Both stopped at the edge budget after two actual half-moves at most, with 355 and 134 pending positions respectively. The eight saved march recovery scenarios reproduced seven physical king captures and the kingless lock-pawn milestone in 119–593 plies. [Bounds and reproduction](audit-storage.md#december-9-browser-replays-and-register-probes)

### Browser time for a programmed White response

Chrome 158.0.8127.108 on Windows recomputed every White preview and played both sides through four physical king captures from the published Pages assets. Each replay opened a fresh browser profile with the network cache disabled. Times run from the preview request until the programmed move is available. The host also ran construction or regression checks during these measurements. The two 191-ply controls each had 55 White main-line previews. Their median and 95th-percentile times were 0.5 and 0.7 ms on Universal and 0.5 and 1.0 ms on the Simulator.

| Complete game | Total plies | White replies after departure | Median ms | 95th percentile ms | Slowest ms | Slowest ply |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Universal register raid | 191 | 41 | 14.8 | 235.6 | 889 | 113 |
| Simulator register raid | 191 | 41 | 16.5 | 287.7 | 1114 | 111 |
| Simulator INC bishop | 365 | 178 | 28.4 | 135.2 | 1083 | 13 |
| Universal JZ bishop | 405 | 194 | 34.0 | 169.7 | 566 | 19 |

The matched local attacks below use the same local queen, attacker and destination in each column. Each cell gives the **first White decision in ms / range for decisions three through eight in ms**. The first call can fetch and initialize strategy and template data. Actual Black waits separate the White replies. The wide difference in total piece count had little effect on these later local replies.

| Preset | Original pieces | INC bishop | JZ pawn | BLACK Input bishop |
| --- | ---: | ---: | ---: | ---: |
| Small BLACK I/O | 45,131 | — | — | 641 / 18–27 |
| Small INC | 62,604 | 1512 / 14–20 | — | — |
| Four-state | 214,180 | 602 / 16–22 | 622 / 15–48 | 539 / 24–28 |
| Collatz True | 1,785,016 | 740 / 12–17 | 1039 / 18–46 | 643 / 16–21 |
| Universal | 1,323,165,101 | 2438 / 20–30 | 679 / 19–43 | — |
| Simulator | 2,106,382,126 | 552 / 13–30 | 1616 / 22–68 | — |

The actual late Simulator forks have more than 239,000 physical moves to verify. During accelerated continuous play the two runs adopted 462 and 459 background checks. The cold controls first opened the responder at the fork. All eight physical White moves and their roles matched in both modes. The timer gap measures the longest delay between callbacks on an 8 ms page timer during a decision. A cold response or a complex release can still take seconds, and a full validation of editable history can delay input.

| First Black move | Prefix plies | First reply, continuous play (s) | First reply, cold history (s) | Slowest of next 3, continuous (s) | Replies 5–8, continuous (ms) | Max timer gap, continuous (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Interior 6 bishop | 239,317 | 2.16 | 6.14 | 1.57 | 486–524 | 244 |
| R1 captures the state queen | 239,337 | 2.39 | 6.47 | 2.32 | 591–677 | 1477 |

Sharing checked main-line history shifts work into playback. At the bishop fork, accelerated play to the first departure took 154.71 s with checks and 117.32 s in the cold control. The cold control's replies five through eight took 226–246 ms at entry and 329–409 ms at the prompt. Preserving independently editable Undo snapshots carries a validation cost in the prepared runs. These are elapsed measurements under varying host load.

Geometry queries use occupied chunks and ray intersections. Decisions also depend on the played history, local actors, safety checks and route search. The measured cases establish neither a universal timing bound nor a forced win against every Black continuation. [Benchmark commands and full records](audit-storage.md#december-9-browser-replays-and-register-probes)

## Victory march and playback stress tests

The December 2 integration run passed all 2,503 Node tests, with zero skipped.
Full construction verification matched six materialized positions by hash and
ten large builds by piece count and dimensions.

The repaired responder played 345 games against sustained Black attacks.
White captured a king in 256 and took the designated lock pawn in all 89
kingless games. Black took 204 White queens. The counterplay checker also
looks for an immediate Black king capture outside the chosen attack family,
at the fork and after each nonterminal White move. These counts apply to the
named policies and starting positions. [Routes, counters and limits](march-pressure-results.md#escort-routes-under-sustained-attacks)

In 72 further games on the 393-state Universal machine and 521-state Halting
Game Simulator, White captured a Black king every time. These attacks began
after 239–599 plies of actual main-line play. Black made 252 register
captures across 9,182 plies. At four roots with 98 quiet halfmoves,
White answered all 122 alternative local moves with a legal capture. Those
122 branches stop after the reply. [Late register attacks and clock defenses](march-opening-relays.md#late-register-attacks-on-the-universal-machine-and-halting-game-simulator)

A separate replay of all 30 standard gallery games reproduced every piece,
departure square, destination and capture through 5,864 post-prefix plies.
Twenty-eight games ended in physical king capture. Two ended at the kingless
lock-pawn milestone. The longest continuation took 346 of the allowed 500
plies. Across 762 distinct released positions, the bishop survey examined
23,124 legal inside landings. Nine landings in eight templates threatened
an escape on the next Black turn. White intercepted all nine on their
assembled boards. [Gallery](victory-march.md) · [Evidence and reproduction](audit-storage.md#placement-downloads-and-cold-register-responses)

The generated-machine runs compared physical playback with an independent
instruction interpreter. Separate campaigns exercised first and second White
departures on every viewer preset and joint Black play in five components.
Pawn pressure from 102 release positions reached 102 king captures. Two
shorter searches left 755 branches open after three pairs of moves and 895
open after eleven pairs. Seven conditional register attacks produced 129,712
checked Black turns with 27,367 positions pending. Chrome and Edge exercised
all six interfaces and 14 march collections. Firefox checked physical play,
Undo, machine switching, the two strategy workers and a saved gate replay.
[Generated machines](generated-machine-checks.md#generated-seeds-144-through-191) · [White and Black deviations](deviation-continuations.md) · [Release forks](march-release-pressure.md) · [Conditional register attacks](register-queen-audit.md#prepositioned-register-attacks-december-2-2026) · [Browser checks](state-machines.md)

### December 9 Pages GUI checks

Headless Chrome 158.0.8127.108 exercised all six interfaces in the local
Pages build and opened all 13 published march collections. On Small INC the
viewer showed a playable board and played its first move before requesting
the overview or historical component names. Zooming out with the toolbar
fetched each module once. The first visible component
fill changed 33,273 canvas pixels. The regression checks for a visible paint
and accepts different pixel counts at other viewport sizes.

All ten viewer presets passed the state-jump and history checks. The browser
replayed 25 state jumps across the presets. On both the Universal machine
and the Halting Game Simulator, rewinding and playing
forward reproduced the state, move preview and full displayed history at
plies 96, 196 and 296. An independent playback run covered all ten presets,
973 physical plies and 962 foreground decisions. It hid the tab near the
start of each game, verified continued automatic play, exercised three
viewport sizes, paused and reproduced the next preview after Undo and replay.
Both single-side automatic selections also survived a tab switch and a
manual opponent move. The Universal machine paused at ply 98, with a median
decision of 16.1 ms and a 95th percentile of 35.4 ms. The Simulator paused
at ply 97, with a median of 2.4 ms and a 95th percentile of 42.6 ms.

Earlier builds had intermittent timeouts on this host. One DevTools command
exceeded 60 seconds during a single-side check. Other runs timed out waiting
for Small BLACK I/O or the clocked four-state machine to advance in a hidden
tab. All of these cases passed on the final artifact. The timeouts' causes
remain undetermined.
[Build and browser records](audit-storage.md#december-9-preset-downloads)

To reproduce against a fresh Pages build, run these commands from the
repository root with Chrome available.

```sh
npm run build:pages
node tools/web/check-browser-guis.js --built
node tools/web/probe-state-navigation.js --built
node tools/web/probe-viewer-transitions.js --built
```

## Black deviations across several interiors

The December 2 joint searches kept every original local actor eligible on
every Black turn. Across 46 arrangements, the responder passed the actual-ply
checks on 715,611 Black turns, including 30,860 abstract passes and 131,944
physical White replies. The six HALT-top arrangements closed. Six other
components reached the resource limits with 371,410 positions still pending.
The isolated HALT middle strip requires adjoining geometry.

| Component | Arrangements | Initial choices | Black turns | White replies | Pending positions | Deepest Black turn |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| JZ | 16 | 1,084 | 321,084 | 62,134 | 231,498 | 33 |
| BLACK input | 8 | 378 | 160,378 | 37,719 | 90,741 | 30 |
| Fifty-move gate | 5 | 124 | 65,129 | 12,111 | 13,142 | 24 |
| START fifty-move gate | 4 | 104 | 53,397 | 9,812 | 10,953 | 22 |
| WHITE-input entrance, left | 3 | 96 | 57,785 | 5,065 | 12,538 | 31 |
| WHITE-input entrance, right | 3 | 96 | 57,785 | 5,065 | 12,538 | 31 |
| HALT top | 6 | 20 | 52 | 38 | 0 | 3 |
| HALT middle | 1 | 1 | 1 | 0 | 0 | 1 |
| **Total** | **46** | **1,903** | **715,611** | **131,944** | **371,410** | **33** |

Each arrangement used the ordinary limits of 1,024 continuation positions,
20,000 continuation edges, 25,000 queued positions and 256 plies. The finite
search extends two squares past the supplied geometry. All 1,903 initial
choices were tested. No positions were dropped. The run recorded 24,358
deferred gate-guard outcomes and zero failures. Per-arrangement pending
counts and the full local reports are indexed in the
[reproduction record](audit-storage.md#joint-interiors-and-state-queen-departures).
The ordinary per-pocket audit also reproduced its full evidence digest on
the corrected search accounting.

For example, the original BLACK-input pawn pushed from (35,80) to (35,79)
and White recaptured from (36,78). In the ordinary clock a bishop captured
the White pawn on (11,27) from (12,26) and White recaptured from (10,28).
In HALT, after Black pushed from (24,17) to (24,16), the state queen on
(25,15) immediately captured the king on (25,19).

A further 15 gates and transition components supplied 101,915 joint Black
turns and 25,431 physical White replies. Four components reached their
ordinary resource limits. The same follow-up exercised 4,080 White decisions
after a queen sacrifice across the ten presets.
[Results by component and preset](deviation-continuations.md)

## Assembled march and playback

The delayed-register games reached 929 king captures and 14 kingless
lock-pawn milestones across 943 branches. They checked 46,197 plies per
side. A separate inventory identified 28 Black moves where the previous
probe overlooked a possible immediate traveller recapture. White took a
register on all 28 actual boards and reached the king in each replay.
The quiet-opening survey on the ten presets also reached its endpoint in
all 120 games, with 72 king captures and 48 lock pawns.
[Delayed captures](march-delayed-raids.md) · [Quiet starts](march-opening-relays.md#quiet-register-moves-before-the-first-capture)

Tests in the opposite direction played 1,105 first state-queen deviations
and 20,203 second moves at 35 main-line roots. Black answered all 21,308
with physical moves. A repeat of the 20 ordinary and START clock-gate
release setups reproduced 416,973 Black actions. Another independent
repeat of two register-attack searches matched both complete saved rows
through 140,767 Black turns. Their outstanding resource and spatial
limits are recorded with the results.
[Late White departures](late-white-departures.md) · [Register checks](audit-storage.md#quiet-register-starts-and-long-playback)

A remote register sacrifice at the last unclocked HALT lock exposed ten
missing White replies and two games that reached the ply limit. After the
recovery correction, White captured the king in all 141 two-turn branches
and all 87 first moves in the wider late-position inventory. The 336
clocked games under quiet register pressure ended in 282 king captures
and 54 kingless lock-pawn captures. After White deviated first with a king
or pawn on 14 boards, Black captured a White king in 141 games under the
mixed schedule. The sheltered schedule reached 161 actual fifty-move draws.
Each schedule also reached 44 manual stops.
[Quiet register threats](march-quiet-threats.md) · [White king and pawn departures](white-piece-departures.md)

In the follow-up, all 288 register raids on generated machines ended in king
capture. Black started 96 of those raids with a register billions of squares
away or farther on the board. A separate campaign tested 7,062 first register
moves on 18 assembled positions. All 135 first moves that left the attacking
register alive were extended. White took a king in 595 games and reached
the lock-pawn milestone in all 43 kingless games. The second
turns included withdrawals, renewed attacks and switches to a different
register or a local actor. The extended main-line test checked 5,426
instruction entries against a separate interpreter, through 435,450 physical
plies. Of 128 runs, 94 ended in a king capture. The other 34 reached
12,000 plies on programs whose START has no instruction path to HALT.
White captured a physical king on all 119 register attacks launched from
those games after 1,999, 5,999 or 11,999 main-line plies.
Another 48 programs with both clock settings supplied 211,828 checked
main-line plies, 96 opening and early raids and 110 late attacks. White
captured a physical king on all 206 attacks. Of the 32 main lines still
running at 6,000 plies, 30 had entered a state with no path to HALT and
two repeated a WHITE/JZDEC loop with a strictly positive JZDEC operand.
[Generated machines](generated-machine-checks.md) · [Register withdrawals](march-register-withdrawals.md)

On December 2, the escort, register and local attack probes followed 1,558
branches through 1,475 king captures and 83 kingless lock-pawn captures.
Black tried successive register exchanges, bishop sacrifices, interpositions,
king flights and local pawn advances. Two previously stalled White continuations
now led to king capture. A further 67 raids played from the ten preset openings
or a later instruction reached 43 king captures and 24 lock pawns. All 895
saved queen releases also supported a legal continuation through the short
capture-first test. Later Black choices outside the stated search bounds remain
open. [Escort regressions and counterplay](march-escort-reunions.md) ·
[Preset raids](march-opening-relays.md#register-raids-on-the-ten-viewer-presets) ·
[Release checks](march-component-escapes.md#coverage-by-component-and-release-interior)

Two input and branch-order profiles per preset exercised 19,590 main-line
plies, with 145 Undo and replay checks. Each position matched trusted playback
and each move sequence matched the previous implementation. Six runs captured
a king. Fourteen reached their 1,200-ply bound. [Replay evidence](audit-storage.md#december-2-preset-and-release-checks)

The [assembled victory march probes](victory-march.md) play to physical king
capture on a HALT machine or the first original lock-pawn capture on a kingless
machine. The reviewer checks each played move, its clock and the reported endpoint.
The [sustained counterplay tests](march-counterplay.md#sustained-counterplay)
also exercise repeated register sacrifices, attacks in distant pockets and
compulsory captures that interrupt an open wall or a marked clock passage.
On the repeated-input and JB-barrier boards, all 908 tested Black departures
at the input prompt or the later register return ended in king capture.
The clock-fork follow-up played 2,017 third choices and 3,723 fourth
choices from selected prefixes. All 56 selected longer continuations
reached a king or a lock pawn. The chamber probes closed 12,682 late
lines against moves of the native pieces in two or three HALT chambers.
[Input and return games](release-frontier-probes.md#repeated-input-reserved-squares-and-the-return-to-r1) · [Clock-fork limits](march-counterplay.md#third-and-fourth-attacks-after-a-clock-reset) · [HALT chamber defenses](march-halt-chambers.md)

The six-clock sweep played 3,750 Black moves and White replies. White reset
on all 2,004 turns where the clock called for it, including by keeping an
already programmed capture. In the mixed local/register campaign, White
captured a king in 287 of the 333 longer games and reached the original lock
pawn in the other 46. [Clock thresholds](march-counterplay.md#clock-decisions-on-either-side-of-92) · [Mixed captures and search limits](march-mixed-captures.md)

In a further 48 games Black staged register forks, attacked marching pieces
and defended the HALT chambers. White captured a king in all 42 HALT games
and the original lock pawn in the other six. Black took 21 White queens.
Checking threats after a register vacates its square added 127 candidate
occurrences. The probe checked 2,663 prospective Black moves and White replies.
All 48 games reproduced their original move traces. [Register forks and chamber defenses](march-counterplay.md#register-forks-and-chamber-defenses)

Before activation, 9,926 of 9,928 continuations from 34 saved positions
reached a physical queen move. Two reached the same BLACK-input context
boundary. From the machine's initial position, White captured the register
left on X and later the HALT king. The reciprocal White-deviation campaign
checked 160 Black responses and their reproducibility after Undo across all
ten presets. [Release probes and bounds](release-frontier-probes.md), [White deviations](white-deviations.md#physical-checks-across-the-ten-presets)

After the input-response changes, the compact pending examples again
produced a physical queen move on all 169 tested JZ first-reply lines
and all 184 BLACK-input second-reply lines. The five-preset assembled
checks reproduced the 66 deferred gate guards and 56 boundary moves
that were illegal in the assembled geometry.

At the BLACK-input prompt, all 106 tested departures in each of the
clocked and bare machines led to a physical king capture. The two sets
of full games played 51,346 plies including six accepted input controls.
The short release runs reproduced the opening moves of every full game.
[BLACK-input games and continuation policy](release-frontier-probes.md#black-deviates-at-the-input-prompt)

The next clock campaign played all 4,221 enumerated second Black moves
after 50 surviving first choices. Of these, 4,131 were still open at the
two-turn bound. All 39 selected third attacks reached a physical endpoint.
Separately, 189 coordinated register attacks exposed 37 missing White
replies in the earlier responder. With the revised perimeter routing,
142 ended in king capture and 47 in a kingless lock-pawn capture.
Repeated moves of one local Black actor produced 64 king captures and
24 kingless milestones in 88 seeded games. [Clock forks](march-counterplay.md#all-second-replies-at-the-clock-fork) · [Register attacks](march-opening-relays.md#coordinated-register-attacks-after-march-activation) · [Local pursuit](march-pressure-results.md#repeated-moves-by-one-local-black-actor)

In the November 29 branching sweep, Black chose two consecutive challenges
before waiting. White reached 247 physical king captures and 16 original
lock-pawn milestones. Another 24 games let Black preview White's reply
before committing to an attack. All 20 HALT games reached a king capture
and all four kingless games reached the milestone. The shorter and longer
lookahead games share starting positions. [Policies, bounds and results](march-counterplay.md#black-chooses-after-previewing-whites-reply)

All 895 conditional release games across 31 templates and 102 pocket or
uncommitted groups replayed to a physical Black king capture. The replays took
224,660 plies, the longest took 476 and the highest quiet clock was 93. Both
games that reached the reset threshold reset on White's first opportunity.
At all 112,330 actual Black turns, the board contained a White king. Testing
each position for an immediate king capture found none.
[Selection policies, limits and results by template](march-pressure-results.md#release-positions)

Across 625 first Black moves in eight clock-pressure positions, 501 left
White's clock due. All 501 replies reset it on that turn. Of 62 selected
continuations, 54 reached a king and eight reached the kingless lock-pawn
milestone. A separate comparison on 700 positions checked that safe captures
and ordinary pawn pushes keep their priority at the deadline.
[Black's choices at the reset](march-counterplay.md#counterplay-on-the-turn-a-reset-comes-due) · [Paired clock comparisons](march-pressure-results.md#does-clock-pressure-displace-an-existing-capture-or-pawn-move)

The critical-crossing and state-top games go directly to a horizontal wall.
The JZDEC and BLACK input replays record which cap, divider and bottom bands
released their own queens. Tests starting at the critical threats inside JZ
and BLACK input also exercise departures when one of those blocks is itself
the first activation. The two-register exchange game follows the loss of the
first pair and the launch of its replacements. On the larger boards the
tests replay Black’s interposition, check the blocked ray, and ask the live
responder for both its move after a legal Black wait and its reply after the
actual block. Captures identify the travelling queen by her original square.
The [geometry inventory](victory-march.md) checks all crossing sectors of
the six selected larger machines separately from those physical games.

The [first-departure matrix](march-component-escapes.md) exercises saved
release positions independently of the inter-component journey and HALT.

At the clock immediately above HALT, the reviewer takes the original local Black pieces and a legal king wait from each current position. A reader can branch again after White replies. The physical examples and the live choices share the R1 starting board. [HALT clock checks](victory-march.md#play-a-local-defense-at-the-halt-clock)

Separate tests start on the receiving side of a visiting pair's breach,
both at systematically chosen files and at positions reconstructed from
complete game prefixes. [Outside activations](victory-march.md#tests-that-stop-at-the-first-exit)

The 30 current physical examples contain 7,678 plies, including 5,864 after deviation. Twenty-eight end with a physical king capture. The two kingless examples end at the first original bishop-lock pawn capture. Separate games test Black using all three original registers on construction diagonals and later attacks on the travelling pair. The defended Small JZDEC handoff starts at a prepared arrival and continues to the lock milestone. [Played games](victory-march.md)

The counterplay checker forks physical Black turns and requests fresh programmed White replies at every ply. At all 895 saved activations it played every one of the 37,878 first moves in its finite model. Each received a legal response and passed the board checks. In 39 separate runs it exercised two consecutive Black choices and subsequent physical waits. Of 416 resulting branches, 28 reached king capture, 20 reached the lock pawn and 368 reached their test bound. The report lists the untried continuations and per-pocket coverage. [March counterplay](march-counterplay.md)

On the current four-state program the interior census played all 440 Black-turn probes. Across both clock settings White captured the Black king in all 361 longer games. The gallery covers 164 forcing interiors and identifies the 30 pass-through interiors separately. [Coverage and limits](four-state-march.md)

The current four-state presets write White's input to R1. When Black chooses
7 and White adds 2, White captures the Black king in both versions with
`(R1, R2, R3) = (9, 0, 0)`. The unclocked game takes 367 plies and the clocked
game takes 515. Regeneration changed one placement chunk and the manifest
in each preset. [Current four-state program](../data/machines/four_state_machine/README.md)

The first-departure collector plays the actual release prefix, physically activates a native queen and asks the live responder for all subsequent White plies. The 895 retained fixtures include 210 available in the compact release report. Every fixture reached an exit. A separate test forks travelling queens on the board, debits a real Black register and plays a bounded continuation after its simulated capture. The reviewer distinguishes synthetic captures from legal Black interceptions. [First departures](march-component-escapes.md) · [Capture tests](victory-march.md#simulated-register-captures)

The browser checks exercise all six interfaces. They cover manual and automatic moves, undo, input choices, debug playback, camera controls and the victory march collections. In the main viewer a tester moves a Black register queen up a long open file, restores Follow camera and plays White’s programmed capture. The checks locate the arrival square of the long move and both squares of the capture, including the capture on portrait and landscape phones. In the march reviewer the board occupies a dedicated pane beside the scrollable inspector. Portrait screens put selection above the board and move details below it. The board stays anchored under a held pointer during zoom. [GUI checks](../tools/web/check-browser-guis.js) · [Main viewer measurements](lazy-generation.md)

For **Show last move**, the browser checks that the cyan path and destination
appear alongside the yellow next-move preview, including where part of the
played path is offscreen. It checks that a jump from the overview persists
after the highlight fades and that repeated clicks preserve the exact pan
and zoom when both squares are already visible.
The browser also verifies that a stepped Black dummy move and an automatic
White dummy move preserve pan and zoom, that the next programmed reply is
followed, and that **Show last move** can still frame a dummy move.
For a recorded bishop move and a programmed capture after a deviation, the
checks compare both squares' screen positions before and after Follow runs
in a manually positioned sprite-scale view.
The layout checks measure the four-row history at startup, after a fifth move
and after Undo. They also scroll a long coordinate entry and check sidebar
clearance on desktop, tablet and phone viewports.

An independent comparison with materialized boards checked 8,000 squares, 8,000 sliding rays and 336 rendered regions on four presets. Across those presets and ten synthetic boards, it also checked 4,050 legal-move highlight sets, 1,966 physical moves and 343 Undos, covering all six piece types in both colors. Separate regressions exercise terminal king capture, Undo, deadlines for capturing a bishop-lock pawn, and safe king shuttles. White's dummy-move games follow the original state queen from her deviation to a marked square and onward against the actual Black responder. [Waiting-move tests](../test/playback/deviator-wait.js) · [White state-queen tests](../test/playback/white-deviator-route.js)

The White-deviation survey stopped the queen short of her next mark after
0, 6, 14, 24 and 34 main-line plies in Small INC, JZDEC, WHITE I/O, BLACK I/O,
and both four-state presets. Of the 30 games, 28 completed the 16-ply probe.
Two reached the same kingless BLACK I/O position where Black lacked a
prescribed wait. Of 233 physical White dummy moves, 223 moved the state
queen to an independently checked safe landing, eight moved a king and two
moved a pawn. The regression suite also plays complete approaches to closed
locks, confirmed WHITE repeat and continue branches, and returns after a
new blocker cuts off the queen's earlier path. Run
`node --test test/playback/white-deviator-route.js test/playback/deviator-wait.js` for these
cases. [Black's waiting resources](white-deviations.md#whites-dummy-moves-in-the-machine-viewer)

The march tests put one register on a fixed restriction and allow White to
take another. They also offer a register where the capture separates the
escort. White takes it, even if a second register can take a traveller on
the following ply. Physical four-state continuations cover losing either
queen, losing both and sending replacements, and three successive register
offers or interceptions. Each reaches a Black king with the fifty-move rule
enabled. [Capture priorities](../test/march/safety/victory-march-safety.js) · [Four-state replays](../test/march/replays/four-state-clock-register-march.js)

Across the 30 rebuilt standard games, the replay test checked 2,702 active
White turns. In 33 positions at least one White piece could physically take
a register. White captured a register in all 33, and every selected capture
passed the original restrictions and board-safety checks. On the preceding
publication, nine positions with an available register capture had received
a quiet White reply. The counterplay probe separately exercised 328 branches
across the two transcripts and the selected gallery positions, including all 104 first choices at the reported four-state
position. [Standard-game regression](../test/march/replays/march-current-games.js) · [Scope and counts](march-counterplay.md#register-offers-to-travelling-queens)

Of the 15,550 exposed squares in the 56 shipped templates, 15,240 have no
original Black pawn attacker, 241 have one and 69 have two. Of the 69
requiring seven safe successive defenders, four are defended and 65 are
vulnerable. With the rook on `(265,39)`, JZDEC State Bottom has 2,561
exposed squares. Across all templates the totals are 13,251 defended,
2,296 vulnerable and three unsafe.
[Exposed-square definitions and examples](exposed-squares.md)

The exposure calculation records directions already traversed on a fixed board.
With the earlier five-defender rule, this took 16.7 seconds across all templates
against 80.5 seconds for rescanning complete rays in the same Node 22.14.0
process. Both traversals produced identical classifications and ordered witness
routes. A separate comparison matched the march planner’s cached roof geometry
against a downward scan at all 137,115 tested coordinates across the logic
and register component templates. [Exposure calculation](../src/strategy/white/exposed-squares.js) · [March roof geometry](../src/march/victory-march-interiors.js)

Four two-HALT branch tests check that the game stays live after a lock pawn
is captured and ends on the first king capture, with the other king still
present. Chrome 158 replayed both clocked branches through ply 215 and showed
the final queen capture on (25,19) and (113,19), respectively.
[Multiple HALT tests](../test/march/clock/victory-march-multiple-halts.js)

## Queen-release scope and checks

Each authored phase has one root in the release inventory. The first Black
pawn physically captured by the tracked state queen fixes the permitted
Black actors for that branch. Their original ownership survives relocation
and replacement. Until that capture, all local Black actors may move. An
abstract pass is available throughout. White acts on the entire supplied
board. Every actual ply receives its applicable safety and confinement
checks, including checks on Black actors outside the chosen interior.

In JZ, Q`(68,55)`×`(65,52)` fixes Interior 5. The search may later end
when the wall opens in a different interior. A newly acquired queen move is
recorded with its possible destination. If a guardian owes a recapture when a
Black bishop takes a White pawn, White plays it before the audit credits that
liberation. A failed safety check takes precedence. The ordinary confinement
and register audits continue past queen liberation.

The sandbox regression checks every recorded White reply in the published
release examples. An explicit opening Black pass supplies the spent tempo.
After each preceding Black move or pass, the test compares the programmed
White piece, origin, destination and capture with the replay. The independent
board check also verifies releases that end on Black's ply. On the full
archive, the sandbox matched all 5,669 played White moves across the 1,045
witness groups containing a White move. An independent ownership check
matched all 3,294 physical Black moves following a critical capture to their
original actors. [Sandbox replay regression](../test/analysis/release/white-queen-release-evidence.js)

Chrome 157 also played the bishop interruption on `(37,42)` using the main
viewer's release worker and the full joined entrance board. In both hands,
all eight White replies agreed with the sandbox, from Q×`(38,41)` through
the shortcut Q`(37,42)`×`(27,32)` to the original wall queen's move.

Two saved positions in each hand of the joined WHITE-input entrance were
replayed with every permitted Black reply. In `release-5`, the state queen
took `(39,24)` at ply 3 and the bishop on `(38,27)` at ply 9. Black had
only a pass. At ply 11, R`(39,22) → (39,23)` gave the original queen on
`(40,21)` a move to `(39,22)`.

In `release-7`, the state queen took `(38,41)` at ply 7 and followed the
author's route through P`(27,31) → (27,32)` at ply 15. From that position
Black had ten moves with the bishop on `(37,26)` and a pass. Each allowed
R`(27,30) → (27,31)` at ply 17, freeing Q`(27,29) → (27,30)`. The four
sampled positions across the two hands account for 24 verified replies.
Across both WHITE-input entrances, all 20 searches exhausted their queues.
They tested 2,798,166 Black actions and reached 921,344 queen-release
endpoints. Ten starts reached an endpoint on every branch, eight required
an adjoining component on some branch, and two included a White input
choice. All transfers and input choices preceded the first critical-pawn
capture. [Queen-release inventory](white-queen-release-results.md)

## Manuscript release routes

- In the dual JZ gate, Q×`(54,49)` commits White to the pawn on `(55,43)`.
  The state queen goes to `(55,49)` and takes the direct file when safe.
  The prescribed detour goes through `(58,46)`. She then clears the file
  via `(56,44)`. In the original wall the pawn on `(55,42)` advances,
  and the guardian on rank 41 moves to let out a queen. A legal local
  bishop capture can interrupt this route. [JZ route tests](../test/strategy/white/white-queen-release.js)
- When a mutually guarded JZ bishop takes the pawn on `(59,48)`, the
  eligible wall guardian on `(60,47)` immediately recaptures. The pawn
  on `(59,49)` remains blockaded and the wall queens have legal moves.
  [Guardian recapture tests](../test/strategy/white/jz-guardian-endpoint-priority.js)
- In both joined WHITE-input entrances, Q×`(38,41)` is followed by
  Q`(36,41)`, Q×`(27,32)`, Q`(36,41)`, P`(27,32)`, R`(27,31)`,
  Q`(27,30)` against passes. The rook move already liberates the queen
  on `(27,29)`. If White takes a bishop from `(36,41)` onto `(37,42)`,
  a Black pass permits Q`(37,42)`×P`(27,32)` immediately. Both the sandbox
  and assembled viewer play that capture in each hand. A defended pawn or
  a cross-interior threat sends the queen back through `(36,41)`. Tests
  also cover the bishop's re-entry on the internal square `(39,42)`.
  [Entrance route tests](../test/strategy/white/manuscript-critical-targets.js)
- In the fifty-move gate, the queen can take x27 when the other fork arm
  r23 is guarded. After the right bishop returns from `(30,18)` to `(22,26)`,
  P`(27,27) → (27,28)` immediately liberates the original queen on
  `(28,26)`. The bishop's diagonal to `(18,22)` lies in its own Interior 3.
  On the other fork arm, Q×`(17,21)` followed by Q`(19,23)` lets the
  upper bishop reach `(18,20)` within Interior 2. Advancing the three pawns
  on file 17 then liberates the original queen on `(16,17)`. The regular
  step-2 setup closed after 8,536 admitted Black actions, with 4,037
  liberation endpoints and 869 physical non-state queen moves.
  The ordinary confinement searches closed after 3,749 Black turns in
  the regular component and 2,988 in START.
  [Clock line regressions](../test/strategy/white/manuscript-critical-targets.js) ·
  [Boundary and original-owner checks](../test/analysis/components/clock-interior-numbering.js)

Across both clock components, the release audit exhausted all 20 setups
after 416,973 Black actions. It recorded 114,586 liberations and 33,804
played non-state queen moves. Ten setups reached an endpoint on every
branch. Each of the other ten exhausted its local replies with one
branch continuing into an adjoining component. On the final White strategy,
an independent run of every clock setup reproduced each count and every
unsampled replay at its published limits.

```powershell
0..10 | ForEach-Object { node tools/audits/compile-white-queen-release-audit.js --check-start transitions/fifty_move_rule_gate.txt "release-$_" }
0..8 | ForEach-Object { node tools/audits/compile-white-queen-release-audit.js --check-start transitions/fifty_move_rule_gate_start.txt "release-$_" }
```

In Chrome 157, the Black deviation reviewer and sandbox both displayed
`(18,20)` and `(17,23)` as Interior 2 and `(18,22)` and `(17,24)` as
Interior 3 in both clock components.

In a separate Chrome playback check, opening a second tab left the Small
INC viewer hidden at ply 1. The viewer reached ply 3 while still hidden.
Both automatic-play boxes stayed checked when the original tab regained
focus. Pressing **Pause** then cleared both.

Two HALT regressions exercise the distinction between liberation and
confinement. In each, a register queen captures the pawn on `(0,24)` at
ply 5, giving the original White queen on `(1,25)` a legal capture. A
different White queen actually moves at ply 6. If play continues with
three register queens, the mobile local king and White waits when the
capture policy has no reply, the king subsequently leaves its shuttle
and survives. The local audit excludes register queens, and the separate
register audit freezes the originally mobile local king.
[HALT mixed-attack regressions](../test/analysis/components/black-deviation-followup-evidence.js)

## Reproduce implementation checks

Example Machine 3 builds directly from three registers. The two playback
regressions reach HALT from both the supplied zero counters and the worked
example with R2 = 2, R3 = 1 and Black input 7. A separate comparison with
the original five-register program checked 4,608 executions across all six
entry states. Every visited state and all three retained counters agreed.
[Example Machine 3](../data/machines/example_machine_3/README.md)

Collatz False was checked against an independent arithmetic calculation for
each of 32 positive White inputs, with Black choosing to check between 0 and 32 terms.
The physical preset with White input 2 reached Black's prompt with registers
`(0, 0, 2)`. Checking 0 or 5 terms ended in White capturing the king.
With 6 terms the state queen entered the repeating state twice. The 20-state fixture's
three physical counterplay games also replayed through all 1,207 plies.
[Collatz False replay tests](../test/playback/collatz-false.js)

On December 2 all 2,495 implementation tests passed on Node.js 22.14.0
for Windows x64 with four test workers and zero skips or cancellations.
The suite includes the clock deadline, all eight king rays, the pinned
exterior traveller, and manifest reconstruction and cancellation on the
two largest presets. [King-safety regressions](../test/march/safety/counterplay-probe.js) · [Manifest tests](../test/tooling/pages-viewer-manifest.js)
These include the author's exact four-state and JZDEC positions, the main
viewer's one-vacancy continuation, and successive register interceptions on
both perimeter walls and the way to the transition roof.
In the 39-ply JZDEC register replay the viewer offers the physical queen
wait and displays its coordinates. Both four-state variants move
the HALT king after a register deviation. Other regressions cover missing
king indices, sparse replacements, unsafe king steps and the exact
coordinate limit. [Dummy move replays](../test/playback/jzdec-register-wait.js)
The full construction check reproduced six frozen reference positions and
ten sets of piece counts and dimensions. Chrome and Edge each exercised
all six built interfaces and all 13 march collections. Chrome also tested
the first programmed response and sustained playback on all ten stock
presets. [Runtime and transfer measurements](lazy-generation.md)
The public-link check covers
the source tree and the built artifact under a project URL prefix. Chromium
exercised all six GUIs, 13 march collections, replay deep links and clipboard
worker exports. The position picker and active machine title both displayed
Halting Game Simulator and Universal Minsky Machine. On the Collatz False
board the initial state card showed `Z9` and `WHITE(Z17)`. The program
listed the R1 test at Z17, the R3 increment at Z8 and Black input at Z18.

An independent rebuild matched all 346 browser catalog files in `src/data/`
byte-for-byte, including ten position manifests and 332 placement chunks.
The JZDEC State Bottom correction changed the shared expanded, packed and
builder templates. It replaced one White pawn with one White rook per cap.
All 424 placed caps have the rook on local `(265,39)` and the original
White bishop on `(264,39)`. Three of the six exact reference positions contain
that cap and have new serialized-board hashes.
In Chromium, the guardian reviewer's coordinate search returned the four
updated defender lists in order and cleared both former pawn diagonals.
[JZDEC bottom defender assignments](exposed-squares.md)

With the corrected cap, all 27 queen-release searches reproduced their
previous outcomes and all 93 saved witness groups over 1,637,280 Black
actions. Twelve starts closed within the local board. The other 15
reached positions requiring adjoining geometry.
[Queen-release results](white-queen-release-results.md)

The full generator check compares six frozen positions, including Example
Machines 1 and 2. It also checks piece counts and board dimensions with
and without the fifty-move rule for both Collatz programs, the Universal
Minsky Machine and the Halting Game Simulator. The [machine guides](../data/machines/README.md)
give those numbers alongside the programs they describe. The saved
[search evidence](audit-storage.md) retains its own runtimes and bounds.

An independent ordinary confinement rerun reproduced every source row.
Both finite safety collectors reproduced their BLACK Input results after
its release repair. With the WHITE entrance shortcut in place, independent
ordinary confinement reruns in both hands reproduced all 10,082 Black turns
and every saved witness. The register collector excludes transition
components. Each safety result retains its original collection and input
hashes. [Audit storage](audit-storage.md)

```powershell
npm test
npm run check:browser
npm run verify
npm run check:size:worktree
```

The Node suite discovers tests from the shipped `test/` directory. The optional
`check:browser` command uses Node 22 or newer and a local Chrome, Chromium or
Edge executable. Set `CHROME_PATH` if the browser is outside the standard install
locations. It serves `src/` locally, opens all six GUIs with a temporary
profile, clicks a pair of controls on each, and checks their effects, duplicate
element IDs, page exceptions and missing HTTP resources. It also checks canvas
size and horizontal overflow at portrait and landscape phone dimensions.
In the victory-march reviewer it opens every collection, plays a selected HALT-clock defense and crossing-rook move to king capture, runs a branch in every simulated capture collection, and follows saved links to specific plies. It also exercises playback and camera controls and checks that hiding the inspector preserves the selected ply.

The [overview](overview.md#validation-and-evidence) lists the individual test
families. The [audit storage guide](audit-storage.md) describes the full
search checks, independent of the Node suite. See the [performance record](lazy-generation.md#main-viewer-download)
for the main viewer's cold download measurement.
