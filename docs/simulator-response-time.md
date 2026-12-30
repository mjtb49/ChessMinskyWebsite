# Programmed response time on the Halting Game Simulator

The stock Simulator has 521 states and 2,106,382,126 original pieces.
The December 10, 2026 measurements cover both readings of a 10,000-move
game. One ply is a single physical move by either side. A game with fewer
than 10,000 full moves can have nearly 20,000 plies.

## Late-game checks

On December 30, six partial replays in the packed viewer started between
plies 918,457 and 1,132,539. They used three games on Universal and three
on the Simulator. Chrome 159.0.8154.113 checked all 1,268 White replies
against the physical games and verified Undo in each replay. The median
calculation took 23.4 ms, the 95th percentile 132.9 ms and the slowest
1,368.1 ms. Five exceeded one second. Applying the move took a median
3.2 ms and at most 15.9 ms. These timings precede the final changes to
sharing piece histories during register and bishop-lock exchanges.

During a projected capture the responder needs the victim's identity
before the move and the capturer's identity afterwards. A read-only
projection can reuse its preceding private view. An editable history,
replacement or different branch still requires its own checks. The cost
of a cold start, validating an old game and trying alternative routes
can still grow with history or local complexity.
[Local timings and replay bounds](audit-storage.md#december-30-large-machines)

## Measured outcome

The one-second target held on the recorded main line, and both long
register-departure games reached king capture. Individual physical replies
on the deviation lines exceeded one second on this machine. A timing
percentile describes these trials and gives no deadline for a new position.

| Packed Chrome sample | Programmed decisions | Median | 95th percentile | Maximum | Over 1 s |
| --- | ---: | ---: | ---: | ---: | ---: |
| Consecutive main-line plies 1–20,000 | 20,000 | 0.1 ms | 0.2 ms | 49.5 ms | 0 |
| After Black's departure in the 13 recorded games and four 16-reply forks | 2,839 | 5.8 ms | 70.2 ms | 776.4 ms | 0 |
| R2 departs after 91 plies, both sides through king capture | 4,363 | 8.8 ms | 104.9 ms | 1,300 ms | 1 |
| R2 departs after 15,991 plies, both sides through king capture | 345 | 30.1 ms | 171.3 ms | 970 ms | 0 |

In the 91-ply fork, all 4,363 choices matched an independent full physical
replay. White's 2,182 replies had a median of 48.5 ms and a 95th percentile
of 121.4 ms. A vacancy shift at ply 105 took 1,299.5 ms. The 2,181 Black
decisions took at most 129.4 ms.

On three more fresh Chrome pages the same shift took 988, 1,250 and
1,053 ms. Searching for an open transition path before shifting the wall
was the largest CPU cost. Nine forced recomputations took 264–634 ms.
Reading the position's already prepared preview took at most 0.1 ms.

The main line, 13 recorded games and four short forks produced 22,852
measurements, including the preview of the recorded move before each
of the 13 physical departures. All were below one second in this run.
Of the 2,839 decisions after departure, White's 1,426 had median 22.8 ms
and p95 99.9 ms. Black's 1,413 had median 0.8 ms and p95 1.4 ms.
Restricting the same sweep to the first 10,000 half-moves gives 12,480
measurements, including 2,469 after departure, with the same 776.4 ms
maximum. The separate complete register games in the table replay their
own prefixes and time only the replies after Black's departure.

An earlier browser build on the same host exceeded one second twice in
the 22,852-decision sweep, at plies 11 and 16,121. The complete 91-ply fork
exceeded one second at two early positions on that build. Cold startup,
scheduling and board-specific work all affect the observed maximum.

## What was measured

Fresh Chrome 158.0.8127.108 processes on a shared Windows desktop loaded the
packed Pages site from a local HTTP server with the network cache disabled.
Elapsed time covers the programmed controller's refresh until the action
becomes available. It includes worker startup, data retrieval and scheduling.
Move animation and committing the chosen move have separate clocks. The
independent visible-viewer tests also measured board click to enabled Move,
frame intervals and Undo. [Click-to-preview measurements](simulator-cold-deviations.md)

The main-line test replayed all 20,000 plies from a recorded physical game.
Thirteen additional games began with a Black attack and ran until White
physically captured the king. Each game checked every piece, capture and
square against its saved trace, and each White response against the
programmed action. Black could continue the recorded attacks. The
controller also computed Black's available programmed action each turn.
Four further register departures after 2,025, 9,979, 15,991 and 19,965 plies
used sixteen consecutive programmed replies apiece. These samples cover
both sides of the 10,000-ply boundary.

| State queen's component | Physical plies before Black's departure | Original Black attackers | Complete games | White replies |
| --- | --- | --- | ---: | ---: |
| START clock gate | 1 | Bishop in Interior 1 | 1 | 86 |
| INC State Top | 9, 13, 81, 11,011 | Bishops in Interiors 5 and 3, register R2 | 4 | 431 |
| JZ | 217, 225, 233, 7,323, 7,327, 7,331, 7,419, 16,119 | Local actors in Interiors 2, 3, 4, 5, 7 and 8, registers R1 and R3 | 8 | 877 |

These games used quiet waits, local counterplay, raids, ambushes and distant
register attacks. All thirteen ended in a physical White win. An additional
BLACK Input game used the actual Simulator history with White input 1 and
Black input 23. Its root, after 239,343 plies, belongs to the separate
long-history comparison. The first BLACK input on that recorded line is
at ply 239,317. The final browser replay matched all 87 White responses
and ended with king capture at ply 239,517. Across 174 measured previews
including the departure, p95 was 693 ms, the maximum was 1,933 ms and six
exceeded a second. Universal has no BLACK instruction.
[BLACK Input](black-input-march-starts.md) · [White-first departures and Black replies](late-white-departures.md)

Separate first-reply inventories exercised 250 additional physical Black
departures across seven Simulator roots. The interior columns count moves
by the original Black actor. White had a safe physical reply to every
departure. Six further moves matched the recorded line.

| Prefix | State queen's component | Interior 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | Total departures | Recorded moves |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 37 | INC State Top | 8 | 8 | 8 | 10 | 10 | – | – | – | 44 | 0 |
| 91 | Right diagonal turn | 2 | – | – | – | – | – | – | – | 2 | 1 in Interior 1 |
| 219 | JZ | 9 | 6 | 10 | 6 | 25 | 4 | 2 | 1 | 63 | 1 in Interior 6 |
| 235 | JZDEC middle | 8 | 8 | 8 | 7 | 8 | 8 | – | – | 47 | 1 in Interior 4 |
| 641 | JZDEC bottom | 10 | 4 | 10 | 10 | 10 | 10 | – | – | 54 | 1 in Interior 2 |
| 7,335 | INC State Top | 8 | 8 | 8 | 4 | 10 | – | – | – | 38 | 1 in Interior 4 |
| 15,991 | Right diagonal turn | 2 | – | – | – | – | – | – | – | 2 | 1 in Interior 1 |

A White-first campaign at 12 Simulator roots
obtained 209 physical Black replies, including 154 after a second White
departure. The inventories check the immediate response. The terminal games
above continue through king capture.

## The same attack at three board sizes

The state queen stood on INC State Top local (154,40). The original Black
bishop on (146,40) took the White pawn on (147,41). Each fresh Chrome profile
checked that both the queen and the actor were in the requested physical
placement, played eight White replies with physical waits by Black, then
undid and reproduced the first reply.

| Board | Original pieces | Main-line plies | First White reply | White replies 3–8 |
| --- | ---: | ---: | ---: | ---: |
| Small INC | 62,604 | 9 | 878 ms | 7.4–9.3 ms |
| Universal | 1,323,165,101 | 709 | 299 ms | 14.1–22.5 ms |
| Halting Game Simulator | 2,106,382,126 | 9 | 467 ms | 8.0–12.8 ms |

These are individual elapsed measurements on a shared host. Board size
increased by more than 33,000 times from Small INC to the Simulator.
The expense of a warm local reply remained in the same range in this
comparison. History length, local geometry and the number of candidate
routes can still affect other positions. In a separate complete Universal
game, an INC Interior 5 bishop attacked after ply 709. White won at ply 793.
Its 42 programmed replies had median 16.3 ms, p95 200.8 ms and maximum
345.5 ms. [Universal game and reproduction evidence](audit-storage.md#early-simulator-black-replies)

In the packed viewer, 128 warmed pan and zoom controls across Universal and
the Simulator produced no new programmed calculations or resource requests.
Two headless Chrome sessions exercised the overview and piece-level views at
plies 0 and 1, including Move, Undo, held-pointer wheel zoom and switching
presets. The median animation-frame interval was 16.7 ms in each view. At
ply 1 the 95th percentile was 33.3–33.4 ms in the overviews and 16.8 ms at
piece level. The longest of the 256 sampled intervals was 50.3 ms. These
measurements cover the scripted controls at 1,264 × 705 CSS pixels.
[Packed viewer evidence](audit-storage.md#short-simulator-games-and-response-times)

## Where the time went

At plies 16,005 and 16,007, the machine spent 10,476 and 26,500 ms selecting
two one-square wall shifts. The transition search tested distant second
legs against targets at 1,260 locks. On both boards the active queens had
only four possible empty landing squares in total. The planner now checks
the first leg against the actual ray from the queen before inspecting the
second. A queen still considers every reachable bend in the original order.
The rest of the march retains its capture, obstacle and confinement checks.
The same physical shifts took 970 and 527 ms in the final packed replay.
The 33,300-square flight took 937 ms. Black's last physical waiting move
took 295 ms, down from 2,345 ms before reusing verified attack information
from the previous candidate. All 345 programmed replies matched the
independently replayed game.

On the longer continuation from 15,991, the previous strategy ran out of
prescribed moves after 96 replies. The march can now take a native queen
through the open transition diagonal and resume the release at the
receiving gate. White flew from `(35090, 33403)` to `(1790, 103)`,
then won at ply 16,337. Four further games tried a local or register attack
either before the long flight or immediately after landing. White captured
the king in all four, at plies 16,339, 16,265, 16,297 and 16,267 respectively.
Each matched its 16-ply reference continuation. The limit was 600 more
plies per game and every game finished within 229. A different register
departure after 91 plies reached king capture at ply 4,455.

The four fresh Node responders took 6.98–10.38 seconds to select their
first White reply on restored histories of about 16,000 plies. Timing
started after loading the board and playing the departure. Those new
responders had none of the viewer's background history checkpoints and
verified the actual prefix on their first request. At the end of two of
these games, Black also had to find a safe register wait. Rechecking an
attack observed on the previous candidate brought these decisions from
9.05 and 10.48 seconds to 1.38 and 1.27 seconds. Repeated selections took
66–199 ms. Both original register waits and the subsequent king captures
matched. [Exact forks, versions and timing records](audit-storage.md#short-simulator-games-and-response-times)

Repeated lock checks now reuse the first physical obstruction along the
same ray during a decision. A two-leg queen route computes each distinct
intersection once and ranks the reachable bends by their two leg lengths.
An independent comparison reproduced the exact bend order for 14,513
endpoint pairs, including coordinates near the integer limits. On three
stock march turns, keeping internal Undo reads private reduced historical
board reconstruction from 3,750, 9,390 and 825 calls to one call each.
Edits through the public Undo snapshot still invalidate the verified history.

Early guardian recaptures have a separate cost. In one profiled JZ response
at ply 235, checking the activation against the assembled position took
738 ms of a 962 ms decision. A fresh uninstrumented run of the same move
took 775 ms, and two repeat previews on that board took 21 and 12 ms.
Early machine play now checks its history in the background every 128 plies
through ply 4,096. A missed or invalidated checkpoint still leaves its
actual moves to verify on the next response.

The page and the release worker now reuse the stock template's verified
interior partition. A join keeps its original occupancy and transfers
sparse changes outside the working rectangle. Edited geometry and missing
or invalid published assets are computed from the actual template.
The release worker bundles its static imports. Opening the viewer fetches
none of the 48 partition files. In the 641-ply cold JZDEC session, bundling
reduced requests after the departure from 59 to 15. The complete session
used about 44 KB more compressed data. [HTTP bodies and timing traces](simulator-cold-deviations.md)

In the finished viewer, Black's manual departure after 641 plies produced
the first White release decision in 612 ms at native speed and 1,257 ms
at fourfold CPU slowdown. From pointer release to enabled Move, the same
trials took 623 and 1,323 ms. Undo reproduced the physical move preview
in 85 and 298 ms. The two trials used separate fresh browser profiles.

## Reproduction

Build the packed site with `npm run build:pages`. To replay a saved complete
physical game and check a one-second threshold, run the following command
with its game JSON. It reports the slow plies and exits unsuccessfully if
any measured decision exceeded the threshold. A numerical input remains
an explicit player choice.

```powershell
node tools/diagnostics/benchmark-preset-march.js path/to/game.json --built --max-ms=1000
```

The [audit storage inventory](audit-storage.md#short-simulator-games-and-response-times)
identifies the exact stock input histories, browser drivers, profiles and
per-ply timing evidence.
