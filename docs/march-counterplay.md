# Victory march counterplay

The [large-machine campaign](large-machine-handoff.md) describes the two-turn
Black probes, delayed HALT attacks, retained witnesses and reproduction commands.

For a timed sequence of Black attacks on a large machine, append
`--attack=ply,fromX,fromY,toX,toY` once for each intervention after the
initial departure. Use absolute even plies. Black uses the programmed
physical wait between scheduled moves, then starts the named policy's
attack budget. The runner checks that each intervention was actually
played. This example guards the side pawn, blocks the central passage
and takes a rook while the visitor occupies the lock file.

```powershell
node tools/march/probes/probe-large-march.js universal 1789/local/wait/380 128 11500 2 23 5 8 '--attack=1830,72396,104,72394,102' '--attack=1832,72397,105,72397,104' '--attack=1838,72394,102,72398,106'
```

Changing `wait` to `sustain` lets Black probe further after the rook
capture. The total additional ply cap includes the scheduled portion.

This command studies how the live White responder continues after successive
physical Black moves in an assembled position. It forks the 170-ply JZDEC
transcript, the 228-ply transcript on the clocked four-state preset
(`WHITE` writes to R1), and games in the victory march review. The default roots include a
pawn interception, two local bishops, register interpositions, clock gates,
crossings, both input blocks and a kingless lock.

At each fork root and after every nonterminal White move, the checker looks
across the board for a physical Black capture of any White king. It plays
that capture immediately, including during wait tails and after a kingless
lock-pawn milestone. An edited position with a remote rook tests both an
attack already present at the root and one uncovered by White's quiet reply.
The clock, king-screen, alternating-capture and two-HALT gate collectors
retain the played winning move even when it ends a fork before Black's
first candidate list is built.
[Counterplay regressions](../test/march/safety/counterplay-probe.js)
At 100 quiet plies the checker records a draw on clocked boards. On boards
without the fifty-move rule it reports the audit's quiet-move deadline.

The crossing-rook probes record a terminal Black ply before asking White
for a reply. The march reviewer identifies each king capture by the winning
side and the captured piece. A clock draw or a turn limit has its own
outcome. Edited clocked crossing positions exercise both a rook capture
of a White king and a quiet rook move at 99 halfmoves.
[Crossing and replay regressions](../test/march/routes/march-crossing-rook.js)

The [direct-defense games](march-final-defenses.md) branch from activation,
the middle of the march and the approach to its endpoint. Black can use
pieces from anywhere on the assembled board to interrupt White's intended move.

The [mixed capture games](march-mixed-captures.md) fork local and register
captures in both orders. They include every gallery position just before a
Black pawn or register took a White queen after march activation.

The withdrawal probes follow surviving registers back to their departure
squares and renew the same attacks. They include two offers White declines
because the capture ray crosses a forbidden pipe. [Games and search bounds](march-register-withdrawals.md)

Black also tried delaying the second and third register captures while White
was marching and local actors defended the receiving chamber. [Delayed raids and traveller recaptures](march-delayed-raids.md)

For games played from the initial position, the [opening register
relays](march-opening-relays.md) cover every direct register capture at three
points in the recorded program, followed by further register and local attacks.

```sh
node tools/march/probes/probe-march-counterplay.js
node tools/march/probes/probe-march-counterplay.js --game=reported-jzdec --ply=165 --depth=2 --width=1 --tail=3
node tools/march/probes/probe-march-counterplay.js --game=reported-four-state-clock --ply=227 --depth=3 --width=1 --tail=5 --offers=travellers
node tools/march/probes/probe-march-counterplay.js --game=number-9-register --ply=213 --depth=1 --width=all --first-offset=0 --first-count=8 --tail=12
node tools/march/probes/probe-march-counterplay.js --game=clock-gate --ply=stages --depth=2 --width=1 --tail=4
```

## Sustained counterplay

Run the eight recovery games from the initial machine position. Only Black's
deviations are scripted. White uses the same programmed action as the viewer
on every turn. The probe checks the board after each march ply and requires
a physical king capture or the capture of an original lock pawn on a kingless
board. Pass a game ID to run one witness, or add `--transcript` to print its
complete move sequence.

```sh
node tools/march/probes/probe-march-recovery.js
node tools/march/probes/probe-march-recovery.js halt-cap-approach --transcript
node tools/march/probes/probe-march-pressure.js
node tools/march/probes/probe-march-pressure.js reported-jzdec number-9-register
```

The pressure probe visits 16 physical positions across 12 recorded games.
One policy attacks distant pockets and sometimes follows up with the same
piece. Another prioritizes the locks, clock gates and HALT chambers. A third
alternates register pressure with interior attacks. At each turn it considers
the nearest and farthest copy of each eligible template, a reproducible third
copy and the previous attack's placement. It plays one selected move, checks
White's reply, and repeats for 12 Black turns. Black then uses physical waits
for up to 200 or 230 more turns. The output records all candidate moves,
the selected moves, the runtime fingerprint and the endpoint. It is stored
under `audit-results/victory-march/pressure/`.

The results inventory includes the separate register, local-pressure and
physical-wait campaigns, with exact counts for the original pockets.
[Results and trace hashes](march-pressure-results.md)

The eight from-start regressions exercise different continuations to the
physical endpoint. Ply numbers count from the initial machine position.

| Game | Black's intervention | White's endpoint |
| --- | --- | --- |
| `jzdec-side-wall` | Three registers attack the perimeter. The native recapturer lands beyond the pawn face. | Original lock pawn on (287,65), ply 119 |
| `corner-return` | A register interrupts the first clearance of a corner. | King captured, ply 295 |
| `second-corner-return` | Another register interrupts a later handoff. | King captured, ply 335 |
| `halt-cap-approach` | A remote bishop takes a pawn on the two-HALT board. The next activated HALT wall faces the exterior. | King captured, ply 403 |
| `open-halt-port` | A remote register takes a wall pawn after the final unclocked bishop lock opens. An earlier visitor resumes on that file. | King captured, ply 425 |
| `four-state-bishops` | Bishops take pawns in two different BLACK-input pockets. | King captured, ply 393 |
| `number-lock-approach` | Twelve distant interventions leave a roof queen 860 ranks above a lock. | King captured, ply 593 |
| `side-wall-rank-recapture` | An adjacent rank opens the side-wall pawn face diagonally. Another register takes a native queen inside that wall and a queen from the open rank recaptures. | The lower wall pawn advances on ply 157. White captures the king on ply 247. |

## Model

- A root is a Black turn after activation. The tool replays the physical
  source moves, including captures, and verifies the published games' piece
  identities and halfmove clocks. Gallery runs read the same
  [physical game collection](../src/data/victory-march-games.json) as the
  viewer and record the SHA-256 of the file they used. Each author transcript
  loads the current preset, with its manifest, placement chunks and original
  coordinates. `--game=all` selects both author fixtures
  and every published game with a recorded march. `--ply=all` selects every
  available Black turn from activation to the end of the respective record.
  `--ply=stages` picks the first occurrence of each White stage and captured
  piece type, including quiet moves. When the source has no recorded stage,
  it groups by the recorded role or, for the author transcript, moving piece.
  Comma-separated IDs or ply numbers select smaller sets.
- `--scope=contact` includes the latest activation component and placements
  containing the last White move's departure or arrival square.
  `--scope=all` includes all component placements in the assembled overview.
  The checker enumerates the legal moves of surviving original Black actors
  assigned to a named interior, including a move into the first square beyond
  the component boundary. The local board includes adjacent pieces. Identity
  and pocket ownership follow each actor through moves and captures.
- For each surviving original register queen, include the first reachable
  capture on every ray, every reachable square within Chebyshev
  `--radius=2` of White's last departure or arrival, and every reachable
  interposition strictly between the endpoints of the next programmed queen
  move following a physical Black wait. Perpendicular, diagonal and
  collinear intersections are included. A different White reply after the
  actual register move is computed from the new board. Exterior preparatory
  moves outside these sets are beyond this finite model.
- With `--offers=travellers`, also intersect each surviving register's rays
  with those of each travelling White queen. Try the integral intersections
  of rays with different directions, at any distance. Both paths must be
  physically clear. The sampled families include these offers even when
  they lie far from the next planned move. For each enumerated landing,
  inspect the board after the register arrives. A traveller can reach it
  along the file, rank or diagonal the register just vacated. This also
  applies to contact squares, captures and interpositions. If the traveller can safely take the offered
  register, a quiet move or a lower-priority capture fails the check. White
  can still take a king or another register, meet an immediate confinement
  obligation, or take an authored target ahead of an ordinary register offer.
  An exposed register retains priority over that authored target.
  Before a quiet White reply, including during the physical-wait tail,
  the checker tests each current traveller against every surviving original
  register. This catches a stationary register left on an open ray when
  Black moved another piece. The four-state regression puts the register
  on the ray before Black's king wait. The real responder takes the queen,
  and the checker rejects a substitute quiet reply.
  Collinear rays still use the contact and
  interposition rules above.
- The reference Black reply remains a control while the actual prefix matches
  the source. There is also one programmed physical Black wait when available.
  The default `--width=1` selects a move from each available group of local
  moves, register captures, register arrivals, register interpositions and
  controls. Within each group it prefers king captures, queen captures, other
  captures and then the nearest arrival to the previous White move. A move
  shared between groups is played once. `--width=all` admits every generated
  move. Page the deterministic first-action list with `--first-offset` and
  `--first-count`. Their defaults cover the whole selected list.
- `--depth=2` challenges two consecutive Black turns on each surviving
  branch. Each actual Black move receives a fresh programmed White response.
  At the depth bound, `--tail=2` continues each leaf through two further White
  turns against physical Black waits. Longer tails can follow altered
  vacancies, breaches, escorts and interrupted recaptures to a physical win.
  Captures and newly opened walls do not end a branch.

After actual moves the checker tests fixed capture restrictions, original Black
immobility and march confinement, including immediate interception duties. It
checks a non-state queen's actual route for forbidden vertical pipe travel. A
physical White king capture or the original lock-pawn milestone closes its
branch. A missing reply, safety violation, illegal reply, Black win, draw or
unavailable physical continuation gives the process a failing exit status.
Reaching the continuation bound records only the examined prefix.

The checker records repeated physical positions with the same active band,
including the previous ply and visit count. Play continues through a revisit.
A third or later visit still present at the continuation bound is reported
as unresolved. The move clock remains visible. For stage-labelled history
it also checks that, before the band's first recorded opening or departure,
at most 40 White turns were spent preparing its vacancy. The pawn can open
the wall on the following ply. Unannotated portions of the author transcript
do not establish that extra stage-based check. The live strategy's own
vacancy-budget refusal is reported separately.

## Inspecting results

### Black replies at each saved release

The [three further release campaigns](march-release-pressure.md) cover
full-width openings followed by two physical waits, 11 successive capture
challenges at every saved activation, and 102 pawn-pressure games to a
physical king capture.

The release sweep restores the reviewer's 895 physical activation prefixes
across 31 component templates. It sets up the specified pieces and clocks,
replays each move, and checks the identity, placement and ply of the actual
native queen activation. Fifteen JZ setups omit the original Black pawns
on local (26,51) and (76,51). Each prefix uses its recorded side and clock,
including abstract waits before activation. The first fork gives Black a fresh
choice on that assembled board. The release prefix ends there, so the
available controls include the physical Black wait.

```sh
npm run probe:march:release-counterplay -- --cases=all --tail=1
npm run probe:march:release-counterplay -- --cases=representative --width=all --tail=1
npm run probe:march:release-counterplay -- --cases=all --width=all --tail=0
npm run probe:march:release-counterplay -- --source=state_caps/jzdec_state_bottom.txt --cases=all --depth=2 --width=all --tail=3
```

The first command samples one move per available family at each activation.
The second plays every generated first Black move at the first seed from each
template. Both check White's response and a subsequent wait/reply pair.
The third command plays every generated first Black move and White's live
reply at all 895 seeds. Add `--source=<template path>` to run one template
at a time for the same coverage.
The fourth command varies two consecutive Black turns within one template.

To follow one aggressive line per release, use the capture or pawn policy.
Both consider the legal original local actors in the active component and
the components touched by White's last move. Both favor captures of queens.
The pawn policy also favors pawn advances and captures over ordinary captures
by other actors. Repeated moves lose priority. Ties depend on the release ID
and turn, so running one seed reproduces its move sequence.

```sh
npm run probe:march:release-counterplay -- --cases=all --policy=capture --depth=8 --tail=0
npm run probe:march:release-counterplay -- --cases=middle --policy=pawns --depth=32 --tail=268
npm run probe:march:release-counterplay -- --cases=pockets --policy=capture --depth=8 --tail=292
npm run probe:march:release-counterplay -- --cases=middle --policy=wait --depth=1 --tail=279
npm run probe:march:release-counterplay -- --seed=18:release-1:transitions/transition_exit_l.txt@0,0/interior-1:first-non-state-queen-move --policy=pawns --depth=32 --tail=268
```

`middle` selects the middle published seed of each component template.
`pockets` selects the middle seed separately for each original interior
and for the setups in which the state queen has yet to fix the pocket.
Use `--cases=all --source=transitions/fifty_move_rule_gate.txt` or
`--source=transitions/fifty_move_rule_gate_start.txt` with the same eight
challenge turns and 292 waits to run every release of each clock template.
After the requested number of attacks, Black makes physical waits until
the terminal result or the tail bound. The wait policy uses the same
physical waits from the first turn. All three policies use the live White
responder and the same after-ply safety checks as the branching probe.

The full index and per-seed trees are saved under
`audit-results/victory-march/counterplay/releases/`. The
[release matrix](march-component-escapes.md#coverage-by-component-and-release-interior)
lists all 895 seeds by template and original release scope. Those scopes name
the owner of the first captured pawn. A counterplaying actor can belong to
another pocket.

### Conditional release results

On Node 22.14.0 the full-width sweep played all **37,878** generated first
Black choices at **895** activations across **31** templates. Each received
a legal programmed White response and passed the actual-ply checks. That
sweep ended after White's first reply in every branch. Its choice counts by
template and release scope are the denominators in the table below. It
included 23,616 quiet bishop moves, 3,203 bishop captures, 4,128 quiet pawn
moves, 666 pawn captures, 5,370 register choices and 895 physical wait controls.

The all-seed sample continued 2,671 of these first moves. After each
one White answered, Black made a legal wait, and White
answered again. This checked 5,342 physical plies per side. At one seed per
template the full-width run played all 755 eligible first moves and checked
1,510 plies per side under the same continuation rule. The two sets overlap.
Every branch in these runs reached the two-reply bound.

The table gives physically played first choices versus eligible first choices
on all seeds, the number tried at the representative seed, and the breakdown
of the all-seed sample by release scope. “Before” means before the first
Black pawn capture by the state queen. For example, the JZDEC bottom cap
contributed 78 different seeds across that initial phase and six interiors.

| Component | Seeds | Sampled / eligible | Full-width representative | Sampled / eligible by release scope |
| --- | ---: | ---: | ---: | --- |
| `state_caps/inc_state_top.txt` | 51 | 153/2196 | 47 | Before 39/525, I1 18/272, I2 30/442, I3 30/439, I4 18/259, I5 18/259 |
| `state_caps/jzdec_state_top.txt` | 71 | 213/4066 | 57 | Before 51/921, I1 18/356, I2 30/584, I3 18/356, I4 30/579, I5 18/343, I6 18/351, I7 30/576 |
| `state_caps/black_input_state_top.txt` | 42 | 126/1318 | 31 | Before 30/280, I1 18/200, I2 30/324, I3 30/319, I4 18/195 |
| `misc/inc_state_middle.txt` | 28 | 84/916 | 31 | Before 12/116, I1 18/200, I2 18/200, I3 18/200, I4 18/200 |
| `misc/jzdec_state_middle.txt` | 42 | 126/2046 | 47 | Before 18/270, I1 18/296, I2 18/296, I3 18/296, I4 18/296, I5 18/296, I6 18/296 |
| `misc/black_input_state_middle.txt` | 14 | 42/234 | 15 | Before 6/26, I1 18/104, I2 18/104 |
| `state_caps/inc_state_bottom.txt` | 16 | 48/306 | 23 | Before 12/62, I1 18/122, I2 18/122 |
| `state_caps/jzdec_state_bottom.txt` | 78 | 234/4500 | 63 | Before 54/960, I1 18/362, I2 18/362, I3 54/1077, I4 42/804, I5 30/582, I6 18/353 |
| `state_caps/black_input_state_bottom.txt` | 40 | 120/1114 | 33 | Before 30/229, I1 42/428, I2 30/284, I3 18/173 |
| `transitions/transition_entrance_r.txt` | 6 | 15/49 | 10 | I1 15/49 |
| `transitions/transition_entrance_l.txt` | 6 | 15/49 | 10 | I1 15/49 |
| `transitions/transition_entrance_r_with_white_input.txt` | 18 | 54/313 | 18 | Before 12/83, I1 18/100, I2 24/130 |
| `transitions/transition_entrance_l_with_white_input.txt` | 18 | 54/313 | 18 | Before 12/83, I1 18/100, I2 24/130 |
| `transitions/transition_exit.txt` | 15 | 45/219 | 17 | I1 24/113, I2 21/106 |
| `transitions/transition_exit_r.txt` | 6 | 18/57 | 11 | I1 18/57 |
| `transitions/transition_exit_l.txt` | 6 | 18/57 | 11 | I1 18/57 |
| `transitions/transition_exit_with_white_input.txt` | 15 | 45/219 | 17 | I1 24/113, I2 21/106 |
| `transitions/transition_exit_r_with_white_input.txt` | 15 | 45/221 | 17 | I1 24/113, I2 21/108 |
| `transitions/transition_exit_l_with_white_input.txt` | 6 | 18/57 | 11 | I1 18/57 |
| `transitions/transition_exit_start_with_white_input.txt` | 6 | 18/57 | 11 | I1 18/57 |
| `transitions/diagonal_turn_l.txt` | 6 | 18/59 | 13 | I1 18/59 |
| `transitions/diagonal_turn_r.txt` | 6 | 18/59 | 13 | I1 18/59 |
| `transitions/diagonal_merger_l.txt` | 6 | 18/59 | 13 | I1 18/59 |
| `transitions/diagonal_merger_r.txt` | 6 | 18/59 | 13 | I1 18/59 |
| `state_blocks/black_input_gate.txt` | 102 | 306/5148 | 48 | Before 84/1436, I1 51/877, I2 54/864, I3 30/494, I4 18/297, I5 30/512, I6 18/297, I7 21/371 |
| `state_blocks/jz.txt` | 176 | 528/12218 | 72 | Before 156/3630, I1 60/1390, I2 60/1432, I3 36/818, I4 36/862, I5 84/1818, I6 36/818, I7 30/721, I8 30/729 |
| `state_blocks/gate_bottom_to_top.txt` | 21 | 63/323 | 15 | Before 15/60, I1 18/104, I2 30/159 |
| `misc/pipe_l_leak.txt` | 4 | 8/28 | 7 | Before 4/14, I1 4/14 |
| `misc/pipe_r_leak.txt` | 4 | 8/28 | 7 | Before 4/14, I1 4/14 |
| `transitions/fifty_move_rule_gate.txt` | 36 | 108/882 | 27 | Before 24/171, I1 36/296, I2 24/213, I3 24/202 |
| `transitions/fifty_move_rule_gate_start.txt` | 29 | 87/708 | 29 | Before 21/152, I1 36/296, I2 12/114, I3 18/146 |

All three runs used seed SHA-256
`311895d2bd2a0a1b3794d42f00898a56ae51fdf4fe9163943064648cc5655b08`
and checker SHA-256
`31eba20e6901b264cb98d177f0c603fb8c19b46f69d08a0549a03cba8db05f3c`.
The index SHA-256 values are
`38d2f551b7fca41c213ddde4a2218228665d9e341944b7a2340c29415431fb2d`
for all 895 seeds and
`458286b39ce4a9468d18d29be85c104da8bf95eae12fb28fcb8f8d93be093a3d`
for the full-width representatives. The 31 template indexes for the complete
first-move sweep are listed in
`audit-results/victory-march/counterplay/releases/campaign-e1f6ad034699a5de63971700ad8e2692268fcbf1b7e8bd46af52b01c883d6078.json`.
Each index links the move inventories, actual plies and outcomes by seed.

### Assembled game branches

Each seed/ply produces an immutable content-addressed JSON report under
`audit-results/victory-march/counterplay/`. Its filename contains the SHA-256
of its exact bytes. It includes the library selection, library input digests,
seed and responder fingerprints, Node
version, bounds, every available source root, and the eligible and played
counts by original component placement, pocket, actor and move type. Each
visited Black fork lists every candidate and whether it was selected. Each
leaf includes actual coordinates, piece, capture, halfmove clock, available
march stage and termination reason. A changed runtime during collection
requires repeating that shard. The raw branch trees stay in ignored storage.

For example, follow the recorded moves at ply 165 of `reported-jzdec` to see the
local pawn capture the visiting queen at (185,-1308), White recapture, and
the bishop move from (192,-1303) to (191,-1304). On a different fork, an
exterior register can capture a pawn at (−242,−1366) and then a rook at
(−24,−1148). In `number-9-register`, ply 213 offers a physical block between
the endpoints of White's intended move. Full coverage of a selected finite
root requires every first-action page with `--width=all`; default sampling
and completed wait tails give no claim about the remaining branches.

## Measured campaign

The tables from **Representative roots** through **Action and pocket inventory**
describe the **November 26, 2026 gallery**. They
include a 20-state Collatz fixture built with the previous four-state prelude.
The current fixture uses the corrected 18-state program and a two-state
prelude. The short reruns below identify their input boards separately.
The November 26 run used Node v22.14.0 and responder/checker SHA-256
`af6cd962bf706bc72522fd3303e880dae233b8cc4fc042d9f1879c65e89b352a`.
Its 39 shard files and settings are listed in
`audit-results/victory-march/counterplay/campaign-989f9180c24f3d1813197bd77298b241c92af8dee757b45dae39fdfd3c5bd521.json`.
The suffix is the SHA-256 of the index. Each shard fingerprints its inputs.

That campaign selected one Black turn in each of 29 gallery games with an
activation and one turn from the JZDEC author transcript. The gallery update's
input SHA-256 was `287ef13538eb08d9431c44c19175927d470bd161313b44faadcd2b76ab54f38e`.
Those 30 roots came from 2,765 eligible turns. The separate HALT chamber
game ends before activating a march. On the current gallery,
`--game=all --depth=2 --width=1 --tail=3` selects both author transcripts as well. Radius
2 and contact scope apply unless stated below.

Across all runs, 177 visited Black forks generated 5,447 distinct choices at those nodes. The checker played 554 of them and left 4,893 untried. Counts are occurrences across runs. Shared physical choices within each node count once. Including wait tails, it checked 3,089 actual Black plies and 3,089 actual White plies. The 416 leaves included 28 White king captures, 20 lock-pawn captures and 368 continuations observed up to their bound. No examined leaf stalled, repeated its physical position, exhausted its vacancy budget, or failed an actual-ply check.

### Representative roots

| Game | After ply | Played / eligible | Bounded | King captures | Lock pawns |
| --- | ---: | ---: | ---: | ---: | ---: |
| black-input-bypass | 31 | 11/115 | 8 | 0 | 0 |
| black-pipe-side | 27 | 11/115 | 8 | 0 | 0 |
| clock-gate | 115 | 16/148 | 12 | 0 | 0 |
| collatz-13-exterior | 31 | 16/156 | 12 | 0 | 0 |
| collatz-20-crossing | 51 | 10/24 | 7 | 0 | 0 |
| collatz-20-jz-branch | 137 | 16/306 | 12 | 0 | 0 |
| collatz-20-jz-entry | 135 | 16/301 | 12 | 0 | 0 |
| critical-crossing | 51 | 10/24 | 7 | 0 | 0 |
| halt-counterattack | 113 | 12/26 | 0 | 9 | 0 |
| halt-exit | 111 | 16/54 | 12 | 0 | 0 |
| jz-bypass | 31 | 11/193 | 8 | 0 | 0 |
| jz-pipe-side | 27 | 11/193 | 8 | 0 | 0 |
| jzdec-bottom | 57 | 12/252 | 9 | 0 | 0 |
| kingless-crossing | 51 | 10/24 | 7 | 0 | 0 |
| kingless-entrance | 99 | 16/81 | 5 | 0 | 7 |
| [Example Machine 1 · logic-block descent](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=nice-5-logic) | 51 | 10/24 | 7 | 0 | 0 |
| [Example Machine 1 · roof ascent](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?game=nice-5-roof) | 51 | 10/25 | 7 | 0 | 0 |
| number-9-register | 213 | 26/172 | 20 | 0 | 0 |
| open-exit | 111 | 16/54 | 12 | 0 | 0 |
| pair-exchange | 57 | 17/320 | 13 | 0 | 0 |
| register-raid | 111 | 15/45 | 11 | 0 | 0 |
| repeated-raids | 111 | 15/44 | 11 | 0 | 0 |
| reported-jzdec | 165 | 13/262 | 10 | 0 | 0 |
| three-register-logic | 51 | 10/61 | 7 | 0 | 0 |
| three-register-lower | 51 | 10/71 | 7 | 0 | 0 |
| transition | 99 | 16/82 | 12 | 0 | 0 |
| two-halts-left | 111 | 11/39 | 8 | 0 | 0 |
| two-halts-right | 111 | 11/39 | 8 | 0 | 0 |
| unclocked-entrance | 67 | 16/82 | 12 | 0 | 0 |
| unclocked-exit | 79 | 16/54 | 12 | 0 | 0 |

### Additional continuations

These runs also used depth 2. The four clock roots used four wait turns. Critical crossing used `--width=all --tail=3`; every eligible branch at both Black depths was included. The kingless entrance used `--scope=all --tail=8`, including distant pockets. The author transcript used `--tail=170`. The Collatz JZ branch and JZDEC bottom used `--first-count=1` to take the first sampled Black action, with tails of 195 and 160, respectively.

| Game | After ply | Played / eligible | Bounded | King captures | Lock pawns |
| --- | ---: | ---: | ---: | ---: | ---: |
| clock-gate | 177 | 16/112 | 12 | 0 | 0 |
| clock-gate | 201 | 16/112 | 11 | 1 | 0 |
| clock-gate | 207 | 16/100 | 8 | 4 | 0 |
| clock-gate | 209 | 16/91 | 4 | 8 | 0 |
| collatz-20-jz-branch | 137 | 4/150 | 0 | 3 | 0 |
| critical-crossing | 51 | 46/46 | 39 | 0 | 0 |
| jzdec-bottom | 57 | 4/121 | 0 | 3 | 0 |
| kingless-entrance | 99 | 17/1067 | 10 | 0 | 3 |
| reported-jzdec | 165 | 13/262 | 0 | 0 | 10 |

In the Collatz JZ branch, a local pawn takes a rook on (4687,−5294), its guardian recaptures, a bishop takes a pawn on (4695,−5310), and a second guardian recaptures. That queen leaves through the bishop's opening. A native queen then refills (4694,−5309), joins the first on the far side and preserves their mutual protection. A different JZDEC branch sees bishops take pawns on consecutive turns. Each longer local page reached three physical king captures. All ten long branches from the author transcript reached the first lock pawn.

### Action and pocket inventory

Move-family counts below use played / eligible occurrences. A control can be the same physical move as an interior or register candidate.

| Action | Played / eligible |
| --- | ---: |
| Local bishop capture | 78/404 |
| Local bishop quiet | 8/3271 |
| Local king quiet | 0/3 |
| Local pawn capture | 10/87 |
| Local pawn quiet | 23/464 |
| Local rook quiet | 0/1 |
| reference | 74/76 |
| register arrival | 3/20 |
| register capture | 204/966 |
| register interposition | 2/2 |
| wait | 175/177 |

Each entry in the right column gives played / eligible local actions for Interior 1, Interior 2 and so on, in numerical order. The full index retains individual placements. A zero numerator identifies an unexercised pocket. Component types outside this table provided no eligible local action at these visited nodes. The table gives no coverage claim about their other positions or about quiet register deployments outside the stated model.

| Component template | Interior 1 through N |
| --- | --- |
| `misc/inc_state_middle.txt` | 0/40, 0/40, 0/40, 1/40 |
| `misc/pipe_l_leak.txt` | 0/10 |
| `misc/pipe_r_leak.txt` | 0/50 |
| `state_blocks/gate_bottom_to_top.txt` | 0/120, 0/120 |
| `state_blocks/jz.txt` | 0/90, 0/60, 0/100, 2/60, 3/240, 0/100, 4/12, 1/10 |
| `state_caps/black_input_state_top.txt` | 0/80, 7/59, 0/80, 3/80 |
| `state_caps/halt_state_top.txt` | 2/6 |
| `state_caps/inc_state_bottom.txt` | 6/120, 1/111 |
| `state_caps/inc_state_top.txt` | 2/40, 0/40, 4/30, 0/50, 0/50 |
| `state_caps/jzdec_state_bottom.txt` | 0/190, 0/190, 0/190, 0/190, 3/190, 18/165 |
| `state_caps/jzdec_state_top.txt` | 0/48, 4/34, 0/48, 0/48, 0/60, 2/48, 0/48 |
| `transitions/bishop_lock.txt` | 0/15 |
| `transitions/diagonal_turn_r.txt` | 0/40 |
| `transitions/fifty_move_rule_gate_start.txt` | 0/40, 0/50, 0/30 |
| `transitions/fifty_move_rule_gate.txt` | 18/92, 1/56, 1/240 |
| `transitions/transition_entrance_l.txt` | 8/94 |
| `transitions/transition_entrance_r.txt` | 4/107 |
| `transitions/transition_exit_l.txt` | 0/30 |
| `transitions/transition_exit_r.txt` | 24/109 |

## Current 20-state Collatz fixture

The November 27 runs start at the first native queen activation in each of
the three published 20-state games. All three boards use the corrected
18-state Collatz program with its two-state test prelude. At depth 2 the
checker selected one Black move per available family, then continued each
branch through three physical Black waits and White replies. All 31 branches
reached the continuation bound. The checker verified 135 physical plies per
side across the three runs.

| Game | After ply | Selected / eligible at visited nodes | Branches | Plies per side | Full trace SHA-256 |
| --- | ---: | ---: | ---: | ---: | --- |
| `collatz-20-crossing` | 51 | 10/24 | 7 | 31 | `2ffb577db79c1b30c68d1c40ccbae773adb7d33d1c82fb1e49b5ab76a6deab8a` |
| `collatz-20-jz-entry` | 135 | 16/301 | 12 | 52 | `0e955a8439b6fd5a37395ea774abc2f8a16419971beeb1bc813ab5ac3618e3e2` |
| `collatz-20-jz-branch` | 137 | 16/306 | 12 | 52 | `f3a78ea12fe013e2f1bf1fd578dc092f36c6460880bb8530fa3be4e292d29b0c` |

These runs used contact radius 2, Node 22.14.0, gallery SHA-256
`b94e3cbdfdb56d97977ba114075aba8d94589fc2fa300acd55a4b79a80d6c1a8` and
checker SHA-256 `2dfec65f1737796dd33e350f90684bf344b8a342055f13036f4ab5c6ba1c9b9e`.
The longer November 26 Collatz campaign above used a different fixture.

```sh
node tools/march/probes/probe-march-counterplay.js --game=collatz-20-crossing,collatz-20-jz-entry,collatz-20-jz-branch --depth=2 --width=1 --tail=3
```

## All first replies at the reported JZDEC gate

Three November 27 probes replayed the author's exact JZDEC transcript up to White's
arrival capture, her escort's pawn recapture and the native guardian's bishop
capture. At each position, every eligible first Black move in contact scope
was played. Each branch then used five physical Black waits with fresh White
decisions. All 187 branches reached that bound, with 1,122 actual plies per
side and no missing reply, repeated position or observed safety failure.
These three probes are separate from the campaign index above.

| After White ply | Local choices, Interiors 1 through 6 | Distinct first moves played / eligible | Plies per side | Full trace SHA-256 |
| ---: | --- | ---: | ---: | --- |
| 165 | 10, 10, 10, 10, 10, 11 | 66/66 | 396 | `eaa768834013d3738f9a97a7a6a17f48390b7f181b13a91e54ad020a574fadd4` |
| 167 | 10, 10, 10, 10, 10, 10 | 65/65 | 390 | `4784d39c4fc33f98b332852e8749edf3820b2b02a29abdaf76abc0d48412e8b1` |
| 169 | 10, 10, 10, 10, 10, 1 | 56/56 | 336 | `a45f844f1cb5e397207091efc4517991a891d0cbcdf6c18c22bcaea8d2055d03` |

Each root included four register candidates and the physical wait. The
recorded Black move coincided with an enumerated choice. After ply 169,
the recorded register wait allowed the queen on `(185,-1308)` to move up
to `(185,-1307)`. After the next wait the wall pawn advanced into her vacancy.
The full traces are `audit-results/victory-march/counterplay/reported-jzdec-<ply>-<SHA-256>.json`.
The transcript, templates and current preset yielded seed SHA-256
`dd86abbe1919a35f856575c52826c4f7972cc40b9117f42a7031de3389b1f6fe`.
The Node 22.14.0 checker fingerprint was `2dfec65f1737796dd33e350f90684bf344b8a342055f13036f4ab5c6ba1c9b9e`.

```sh
node tools/march/probes/probe-march-counterplay.js --game=reported-jzdec --ply=165,167,169 --scope=contact --radius=2 --depth=1 --width=all --tail=5
```

## Register offers to travelling queens

On November 27 the checker replayed the clocked four-state transcript on
the current R1 board. The transcript ends on a Black register offer. From
the preceding position, every one of the 104 generated Black moves received
a physical White reply and three further Black waits with fresh replies.
A second run challenged three consecutive Black turns, sampling one move
per family at each turn, then played five waits. Separate runs tested
the Small JZDEC gate and the register block in the nine-state Number game.
All 248 branches reached their continuation bounds. Across the four runs
the checker verified 1,322 actual plies by each side.

| Game and starting ply | Depth / width / waits | Selected / eligible choices across visited nodes | Branches | Plies per side | Full trace SHA-256 |
| --- | --- | ---: | ---: | ---: | --- |
| Clocked four-state, 227 | 1 / all / 3 | 104 / 104 | 104 | 416 | `493bf2eded622b5a6779ee788609a7123918d894138e5c1af1664751227cdc37` |
| Clocked four-state, 227 | 3 / 1 / 5 | 135 / 2,323 | 103 | 650 | `4fdf0dea74d5adfc23aec7e4ffeda8b0180df3ad6335d906acdba7f76e93966c` |
| Small JZDEC, 165 | 2 / 1 / 5 | 21 / 351 | 17 | 106 | `adf7d270ba6d98eff533e68cdea9ec5afbf78f1e900fe96847ccb1acd05b83cb` |
| Nine-state Number, 213 | 2 / 1 / 5 | 30 / 211 | 24 | 150 | `667ba976210afeebf03d3f0d4bde9b375b9c4c31a45e1b3d7cf8e862b8dae58c` |

All four runs used Node 22.14.0, contact scope, radius 2 and
`--offers=travellers`. The checker fingerprint at the start and end of each
run was `2dfec65f1737796dd33e350f90684bf344b8a342055f13036f4ab5c6ba1c9b9e`.
The nine-state Number case used gallery SHA-256
`b94e3cbdfdb56d97977ba114075aba8d94589fc2fa300acd55a4b79a80d6c1a8`.
The traces in `audit-results/victory-march/counterplay/` list every selected
and unselected candidate at each visited node. Other exterior preparations,
unchosen combinations and play beyond the stated tails remain outside
these results. Separate regressions play the reported position and selected
interceptions to the king. [End-to-end games](../test/march/replays/four-state-clock-register-march.js)

```sh
node tools/march/probes/probe-march-counterplay.js --game=reported-four-state-clock --ply=227 --offers=travellers --depth=1 --width=all --tail=3
node tools/march/probes/probe-march-counterplay.js --game=reported-four-state-clock --ply=227 --offers=travellers --depth=3 --width=1 --tail=5
node tools/march/probes/probe-march-counterplay.js --game=reported-jzdec --ply=165 --offers=travellers --depth=2 --width=1 --tail=5
node tools/march/probes/probe-march-counterplay.js --game=number-9-register --ply=213 --offers=travellers --depth=2 --width=1 --tail=5
```

Eight earlier runs on the November 26 gallery covered a crossing, a clock
gate, both input-block bypasses and a kingless entrance. Each sampled two Black
turns at width 1, then allowed three physical waits. Of the 80 branches, seven
reached the original lock pawn and 73 reached the continuation bound. The
checker played 341 plies per side. The runs used contact radius 2,
`--offers=travellers` and checker SHA-256
`274a887211ea0a610d491a58069b3d9e8533b611ae502a614651810a5427a6d1`.

| Source and starting ply | Selected / eligible | Lock pawn | Bound | Plies per side | Full trace SHA-256 |
| --- | ---: | ---: | ---: | ---: | --- |
| `jzdec-bottom`, 57 | 12/252 | 0 | 9 | 39 | `c7a18a869f072c2f7e1d7694cdcc696fa25831c612e2b6093e1f920d47d5015f` |
| `critical-crossing`, 51 | 10/24 | 0 | 7 | 31 | `39d90f9631d7d3e48eea8eed4635a3b860ddfd590124c079a865cfeb4a75c3d9` |
| `transition`, 99 | 16/82 | 0 | 12 | 52 | `ed9eb537ab70a27b3479a40bd5cbb3281f8e53fe2b6138b9ccf067bf630ec31b` |
| `clock-gate`, 115 | 16/148 | 0 | 12 | 52 | `3a7c56b6dbcfea02db3d3f8825fe43fa51b4ce9c19b938152017193a48b8444c` |
| `jz-bypass`, 31 | 11/193 | 0 | 8 | 35 | `5b1c4217681a9fa4471e293d22140aafa61888a305c8828cfb4677a18019159a` |
| `black-input-bypass`, 31 | 11/115 | 0 | 8 | 35 | `b2549e51adf6a12c45510f0ba8ae9f276bbf73fde9ea91efe414d269e39eb730` |
| `unclocked-exit`, 79 | 16/54 | 0 | 12 | 52 | `af3e03cdd7fd4c9eeca332d7ada6783f609110a1326a6bf3b9974a4baba4e72d` |
| `kingless-entrance`, 99 | 16/81 | 7 | 5 | 45 | `d7d599adf58e17cbfcaf8583ad217d0e53b5a44eb655c97a5ba0dbe65f57ad01` |

```sh
node tools/march/probes/probe-march-counterplay.js --game=jzdec-bottom,critical-crossing,transition,clock-gate,jz-bypass,black-input-bypass,unclocked-exit,kingless-entrance --offers=travellers --depth=2 --width=1 --tail=3
```

## Black chooses after previewing White's reply

### A replacement on the receiving wall

In BLACK-input gate release 16, before the state queen's first pawn capture, Black captured both receiving rooks. The queen originally on (37,77) recaptured on (37,78). Another queen subsequently moved into (37,77). When White opened this wall again, choosing that replacement for (37,78) left the earlier band active and stopped the march. Both the projected clearance and the actual handoff now require an original queen making her first move. This identity check also applies when opening a stepped wall from the side.

Against 100 pawn-priority challenge turns followed by up to 220 physical waits, White used the untouched queen on (38,77) and captured the Black king after 191 turns per side from activation. The same schedule reached the king for the alternate release-16 liberation fixture (190 turns), and for the first-move fixtures of releases 14 (159 turns) and 18 (190 turns). [Physical handoff regression](../test/march/routes/march-black-input-rook-handoff.js)

### Comparison of Black replies

On November 29, 2026 the probe challenged 12 recorded march positions with a Black player that compares physical moves after seeing the programmed White response. It samples one move from each contact, register, offer and control family, plus a reproducibly chosen additional register and local action where available. Each preview plays and checks both plies. Black chooses a failure or draw if available, avoids a White win or lock milestone, then ranks the remaining branches by material gain, disruption of the planned queen move, a capture and the quiet clock. Ties retain the first sampled move. The selected attack receives the live White reply again and play continues.

Both campaigns used contact scope, register offers to travellers and radius 4. The first allows 12 challenge turns followed by up to 260 physical waits. The second allows 120 challenge turns followed by the same waits. All 12 longer runs reached their physical endpoint while Black was still choosing attacks. Across both campaigns Black considered 29,248 candidate occurrences, played out 4,136 previews and selected 767 continuations, including 84 register moves. Of the previews, 54 ended in king capture, six in a lock-pawn capture and 4,076 after one checked White reply. These previews overlap the 24 selected lines. Those lines played 1,428 plies per side and reached 20 king captures and four kingless lock-pawn milestones. No selected line stopped with an unsupported reply, draw or safety failure.

| Starting game | Ply | Previews at 12 / 120 turns | Full continuation in Black turns, 12 / 120 | Endpoint in both |
| --- | ---: | ---: | ---: | --- |
| black-input-bypass | 135 | 72 / 436 | 113 / 73 | King |
| collatz-20-jz-branch | 235 | 73 / 617 | 122 / 105 | King |
| jz-bypass | 145 | 72 / 449 | 106 / 77 | King |
| kingless-crossing | 119 | 65 / 261 | 47 / 46 | Original lock pawn |
| number-9-register | 225 | 58 / 110 | 54 / 21 | King |
| pair-exchange | 147 | 72 / 222 | 42 / 37 | King |
| register-raid | 171 | 70 / 262 | 47 / 44 | King |
| repeated-raids | 181 | 46 / 103 | 35 / 31 | King |
| reported-four-state-clock | 227 | 70 / 236 | 62 / 41 | King |
| reported-jzdec | 147 | 72 / 347 | 62 / 60 | Original lock pawn |
| three-register-lower | 149 | 46 / 172 | 81 / 59 | King |
| two-halts-left | 137 | 60 / 145 | 34 / 29 | King |

In the clocked four-state game, Black took a White pawn on (862,396), then captured the escort on (864,398). The lead queen immediately recaptured the register there and went on to capture a king. On the 20-state Collatz board the 120-turn selector examined 617 physical replies and White reached the king after 105 Black turns.

The separate branching sweep sampled two successive Black decisions. With the width and physical-wait tails shown below, it selected 320 of 2,820 candidate occurrences at visited nodes and checked 18,052 actual plies per side. All 263 continuations reached their physical endpoint. White captured 247 kings and 16 original lock pawns on kingless boards. Unselected Black moves, remote preparations and sustained alternatives to the subsequent waits remain open.

| Game | Ply | Width / tail | Chosen / eligible | King | Lock pawn | Bound |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| black-pipe-side | 27 | 2 / 260 | 26 / 152 | 21 | 0 | 0 |
| collatz-20-jz-branch | 137 | 2 / 260 | 33 / 373 | 27 | 0 | 0 |
| collatz-20-jz-branch | 301 | 1 / 220 | 21 / 416 | 17 | 0 | 0 |
| number-9-register | 251 | 2 / 180 | 50 / 221 | 42 | 0 | 0 |
| pair-exchange | 159 | 1 / 220 | 17 / 98 | 13 | 0 | 0 |
| register-raid | 203 | 2 / 180 | 42 / 180 | 35 | 0 | 0 |
| repeated-raids | 203 | 2 / 180 | 17 / 111 | 13 | 0 | 0 |
| reported-four-state-clock | 227 | 2 / 260 | 73 / 829 | 64 | 0 | 0 |
| reported-jzdec | 153 | 1 / 170 | 20 / 340 | 0 | 16 | 0 |
| three-register-logic | 51 | 1 / 240 | 10 / 61 | 7 | 0 | 0 |
| two-halts-right | 111 | 1 / 240 | 11 / 39 | 8 | 0 | 0 |

Local actor counts below follow each template's Interior 1 through N. Each entry in the middle column gives selected / eligible occurrences in the branching sweep. The last column gives continued / previewed / eligible occurrences under the lookahead policy. A dash denotes zero in every pocket of that template. Global register choices and controls are included in the game totals above.

| Template | Branching per pocket | Lookahead per pocket |
| --- | --- | --- |
| `misc/inc_state_middle.txt` | 0/8, 0/8, 1/8, 1/8 | 0/14/296, 0/32/296, 0/13/296, 0/0/296 |
| `misc/jzdec_state_middle.txt` | 0/8, 0/8, 0/8, 0/8, 0/8, 0/8 | – |
| `misc/pipe_r_leak.txt` | – | 2/2/2 |
| `state_blocks/jz.txt` | 0/45, 0/30, 0/50, 1/30, 4/112, 1/50, 4/4, 0/5 | – |
| `state_caps/black_input_state_bottom.txt` | – | 0/24/650, 0/35/650, 2/71/652 |
| `state_caps/black_input_state_top.txt` | 2/32, 3/25, 0/32, 3/25 | – |
| `state_caps/halt_state_top.txt` | – | 20/25/80 |
| `state_caps/inc_state_bottom.txt` | 1/10, 1/10 | 0/78/650, 0/43/650 |
| `state_caps/jzdec_state_bottom.txt` | 0/180, 5/182, 7/171, 7/171, 3/180, 4/171 | 0/41/2020, 2/145/2022, 0/39/2020, 0/56/2020, 0/31/2020, 2/92/2022 |
| `transitions/bishop_lock.txt` | 0/2 | 9/50/100 |
| `transitions/fifty_move_rule_gate.txt` | 19/147, 20/174, 0/126 | 15/258/2218, 19/216/2044, 0/93/1716 |
| `transitions/transition_entrance_r.txt` | – | 0/2/11 |
| `transitions/transition_exit_r.txt` | 3/13 | 0/36/204 |

```sh
node tools/march/probes/probe-march-register-lookahead.js
node tools/march/probes/probe-march-register-lookahead.js --turns=120
node tools/march/probes/probe-march-counterplay.js --game=number-9-register --ply=251 --depth=2 --width=2 --tail=180 --offers=travellers --radius=4
```

Append one or more game IDs to either lookahead command to select their roots. For the branching sweep, substitute each row's game, ply, width and tail in the third command. Node 22.14.0 ran both campaigns on a frozen copy of the working tree. The lookahead runtime fingerprint was `51f832958025112af5cc0811a08ca0586ef9e3dac8b1e5a252fbc476876cc645` and the branching checker was `e9598d2d0f5d804ed0e34ec9643241c2578b8e239012a67eecdc7d4eb2d6b178`. The index and trace hashes are in [audit storage](audit-storage.md#register-lookahead-and-branching-campaign).

After the receiving-wall and clock repairs, a second frozen run reproduced all 35 original traces. Every candidate, selected move, preview reply, halfmove clock and branch outcome matched. The comparison used lookahead runtime `682e61005b602dd620c9b6877d3b50f12be92139226ac102bf5ab88073196dd8` and branching checker `571c3ab1d380c82f36a4f04a758483444b6fe9a019cda6c63b18f863245c1008`.

Three roots initially stopped after four waits. The same frozen checker replayed all 112 of their six-turn prefixes exactly, including the alternatives at each of the two challenged Black turns. Extending the waits to 260 added 10,284 actual plies per side. The 21 `black-pipe-side` branches reached the king in 86–196 Black turns from the root. The 27 Collatz branches took 85–175 turns and the 64 clocked four-state branches took 64–90. Their highest quiet clocks were 57, 75 and 31, respectively. The tables count each branch once through its endpoint.

## Register forks and chamber defenses

Black can spend a tempo setting up an attack from outside the machine. This
probe takes all immediately legal register captures and tries the intersections
of queen lines from each register to every original or moved White king still
on the board, the state queen, and surviving White pieces at their arrivals
in the last 12 plies. Both segments must be physically clear for the proposed
two-move attack. Black can also move original actors in components touching
White's last move, the HALT chambers and clock gates on the HALT files.
Only physical moves are played. Each preview checks the actual Black ply,
White's programmed reply and the resulting position.

The relay policy favors registers on two of each three turns. The chamber
policy favors local actors on two of each three. The shelter policy alternates
these priorities, ranks quiet king moves last, and tries to retain its
registers unless one can take a White queen or king. All three reject an
immediate White king capture or kingless milestone whenever an enumerated
alternative survives. A chosen register can still sacrifice itself. The
turn budget is 160 challenges followed by up to 220 physical waits. One
continuation per policy is selected from each root. Other preparation
targets, move orderings and longer combinations remain untested.

On the five-state logic board, a register moved from (−175,−2726) to
(163,−2388) on ply 148, attacking two White queens along the file. One
took it immediately. The next register moved to (163,−2268), attacking
both queens again, and the same White queen took that register too.

In the kingless JZDEC shelter line from ply 125, one register took two
White pawns at (−242,−1366) and (−323,−1366). Black then played five
successive bishop captures in different bottom-cap pockets. White made
five guardian recaptures, sent two queens out of the wall, and took the
original lock pawn on (21,65) on ply 263.

The exploration also exposed a missing reply in the five-state roof game.
A queen from the adjacent rank had already opened (1075,−1476) and crossed
it. White followed that travelling queen until she took the receiving pawn
on (1073,−2716). A second register then took a native queen inside the side
wall. Its recapture newly activated the very rank whose pawn face was already
open. White now reconstructs the actual opening and its surviving visitors
from the earlier capture. Under the normal viewer controls, White resumed
the pawn advance on ply 157 and captured the king on ply 247 against
subsequent physical waits. [From-start regression](../test/march/routes/victory-march-perimeter-diagonal.js)

Run `node tools/march/probes/probe-march-register-forks.js` from the checkout.
Optional game IDs restrict the run to those games.

With the fork inventory checked on each register's actual landing, 42 of 48 lines ended in physical king
capture and all six kingless lines in the original lock-pawn milestone.
The 16 roots produced 17,001 eligible move occurrences, including 4,187
register moves. The policies played out 2,663 Black/White previews. Of those,
322 ended in king capture, 46 in a lock-pawn milestone, and 2,295 after one
nonterminal White response. They selected 1,359 continuations, playing
1,359 plies per side, with a maximum quiet clock of 27. These counts overlap
the previewed siblings. Every line finished before the challenge limit.

Black selected 1,002 local moves, 195 physical waits and 162 register moves
(36 by R1, 71 by R2 and 55 by R3). The registers took 72 White pawns,
12 rooks and 21 queens. Sixty-two selected register moves threatened a
tracked target on the next turn and eight threatened multiple targets.
These are threats before White's reply.

| Game | First root and turns, relay / chamber / shelter | Second root and turns, same policies | Endpoint |
| --- | --- | --- | --- |
| clock-gate | 131 · 21/19/18 | 163 · 20/16/16 | King |
| collatz-13-exterior | 143 · 26/59/23 | 191 · 26/59/23 | King |
| nice-5-logic | 147 · 23/26/23 | 211 · 15/15/14 | King |
| nice-5-roof | 131 · 26/59/23 | 163 · 23/23/23 | King |
| reported-four-state-clock | 191 · 24/40/23 | 223 · 24/29/23 | King |
| reported-jzdec | 125 · 41/33/69 | 151 · 41/33/68 | Original lock pawn |
| two-halts-left | 127 · 32/26/24 | 159 · 32/23/23 | King |
| two-halts-right | 143 · 25/25/22 | 175 · 21/21/18 | King |

The following counts give eligible / previewed / played local moves for
each original pocket in title order. Other templates contributed zero.
Register moves and independent waits are accounted for above.

| Template | Interior 1 through N |
| --- | --- |
| `misc/inc_state_middle.txt` | 32/0/0, 32/0/0, 32/0/0, 32/0/0 |
| `state_caps/black_input_state_bottom.txt` | 80/0/0, 80/0/0, 80/0/0 |
| `state_caps/halt_state_top.txt` | 2586/716/520 |
| `state_caps/inc_state_bottom.txt` | 112/1/1, 103/1/1 |
| `state_caps/jzdec_state_bottom.txt` | 448/10/10, 373/9/9, 378/8/8, 328/9/9, 260/9/9, 184/9/9 |
| `transitions/bishop_lock.txt` | 88/0/0 |
| `transitions/fifty_move_rule_gate.txt` | 1813/148/148, 2448/148/148, 2816/118/118 |
| `transitions/transition_entrance_r.txt` | 48/48/8 |
| `transitions/transition_exit_r.txt` | 32/4/4 |

Node 22.14.0 ran this campaign. The full trace index contains the
game-source hashes, runtime fingerprint and the SHA-256 of each line.
[Evidence location and original failure](audit-storage.md#late-register-forks)

Each station now checks every target after vacating the register's origin.
This added 127 station occurrences and changed the threat lists of 22
previously admitted moves. The candidate inventories changed in 13 games.
All 48 selected physical lines, clocks and endpoints reproduced. The
[quiet register and unclocked HALT probes](march-quiet-threats.md) extend
these checks to the clock pawn, king screens and a previously blocked route.

## Attacks on the clock pawn

The clock-denial probe plays three Black policies from each root. One tries to capture the original exterior pawn, another holds its next push square, and the third also sends available registers toward the push squares of other moved White pawns. All three include immediate register captures of a White king, a one-move interposition on White's intended queen leg and a physical wait. For the pawn targets, each surviving register may move directly or stage on a legal intersection of two queen rays. The probe ranks these candidates deterministically and plays one at each Black turn. It continues for 24 attacking turns and up to 250 physical waits, checking each Black landing and programmed White reply.

Eight recorded games supply an activation root and a later Black turn near their longest quiet stretch. Two conditional Interior 1 releases supply additional Black turns at actual clocks 60, 84 and 90. The last starting point gives a register two moves to occupy the exterior pawn's push square before White first has a reset due. The conditional games start from the saved WHITE-input left entrance and exit releases. Their prefixes replay up to 100 pawn-priority challenges and subsequent physical waits, including every programmed White reply.

The clock check covers the actual White turns after each attack and throughout the wait tail. In these games White has a safe reset on the first turn starting at or above 92 quiet halfmoves. With the exterior pawn blocked, White pushes the current wall pawn from `(333,71)` to `(333,72)` in the entrance or the earlier wall pawn from `(461,99)` to `(461,100)` in the exit. In the blockades from the clock-60 roots these moves occur on plies 143 and 232 respectively. Both branches go on to physical king capture. [Clock reserves](victory-march.md#clock-reserves-after-a-wall-opens)

| Starting game or conditional Interior 1 release | Root plies | Games | Candidate moves across attacking turns | Physical plies after root | Highest clock | Outcome |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| BLACK-input bypass | 31, 125 | 6 | 351 | 1,652 | 41 | King |
| Collatz 20, JZ branch | 137, 273 | 6 | 398 | 1,616 | 71 | King |
| JZ bypass | 31, 159 | 6 | 363 | 1,598 | 71 | King |
| Kingless crossing | 51, 85 | 6 | 898 | 916 | 49 | Lock pawn |
| Nice 5, roof | 51, 85 | 6 | 343 | 1,486 | 49 | King |
| Number 9, register | 31, 151 | 6 | 336 | 1,586 | 71 | King |
| WHITE-input left transition entrance | 109, 133, 139 | 9 | 529 | 1,472 | 93 | King |
| WHITE-input transition exit | 198, 222, 228 | 9 | 547 | 1,830 | 93 | King |
| Two HALTs, left branch | 111, 151 | 6 | 363 | 504 | 15 | King |
| Two HALTs, right branch | 111, 151 | 6 | 363 | 504 | 15 | King |

All 66 policy runs reached their intended endpoint, with 60 physical king captures and six original lock-pawn captures. They produced 63 distinct physical continuations when grouped by game and root. Black captured the exterior pawn in 22 runs and occupied its push square in the other 44. In the 12 runs where a reset came due, the clock stood at 91 before the preceding White move, reached 92 on that move and reached 93 on Black's reply. White reset it to zero immediately in all 12. The highest clock from the physical roots onward was 93. These figures cover only active march play.

The probe played 1,584 attacking turns and 4,998 subsequent waits, or 13,164 plies across both colors. No run reached its continuation bound. The selected register moves included 52 by R1, 44 by R2 and 56 by R3. None successfully blocked a second reserve or interposed on the march. The other legal choices and unrestricted outside play remain open. [Reproduction and full traces](audit-storage.md#victory-march-clock-denial)

## Counterplay on the turn a reset comes due

The clock-fork probe asks whether Black can exploit the moment when a quiet march step would give way to a pawn push. Four conditional WHITE-input release histories reach the deadline through actual moves. In each entrance and exit, Black either leaves the exterior pawn free or occupies its push square with an original register. Four more cases replay a recorded board and history and set only the Black-turn clock to 92. A quiet first Black move then gives White a clock of 93. A Black capture or pawn move resets the clock by itself.

At each root the probe plays every physical move it enumerates. It includes local actors in the active component, components touching the previous White move, and the nearest placement of each bishop-lock, HALT, fifty-move gate and WHITE-input entrance or exit template on that board. Register candidates include legal captures, arrivals within two squares of the previous White endpoints or the exterior pawn and its push square, interpositions on a projected queen leg, and intersections of a register ray with a traveller's ray. Black can also play a physical wait. For each due White turn, the probe computes the ordinary programmed move on a copy with clock zero and checks for a physical king capture on the actual board.

For longer lines the probe keeps at most ten distinct combinations of first attack and response per root. Black then prefers capturing a king or the last White mover, offering a register, interposing, or capturing another White piece. After that second challenge it plays up to 220 physical waits. The trace checks safety after each physical ply, including after Black recaptures. The one-response sweep covers every enumerated first action. Deeper play samples these branches and uses one second action per surviving representative.

| Starting board | Black-turn ply | First actions played | First White turns due | Second choices played / enumerated | Continuations reaching endpoint |
| --- | ---: | ---: | ---: | ---: | ---: |
| Clock gate, conditioned | 167 | 63 | 48 | 7 / 397 | 7 kings |
| Kingless crossing, conditioned | 193 | 45 | 37 | 4 / 147 | 8 lock pawns |
| WHITE-input entrance, pawn blocked | 141 | 85 | 68 | 9 / 712 | 10 kings |
| WHITE-input entrance, pawn free | 141 | 71 | 54 | 7 / 494 | 8 kings |
| WHITE-input exit, pawn blocked | 230 | 72 | 59 | 8 / 520 | 8 kings |
| WHITE-input exit, pawn free | 230 | 58 | 45 | 6 / 343 | 6 kings |
| Reported four-state game, conditioned | 227 | 187 | 160 | 9 / 1,608 | 9 kings |
| Two HALTs, right branch, conditioned | 213 | 44 | 30 | 0 / 0 | 6 kings |

Of 625 first Black moves, 506 were local actor moves, 117 were register moves, and two were additional waits. The register moves included 43 offers to travellers and one interposition. Black reset the clock itself in 124 branches. In the other 501, White reset from 93 to zero immediately. White kept all 32 ordinary-policy king captures, 45 register captures and 76 other captures. It replaced 348 quiet moves with pawn pushes. In the four releases whose clocks advanced through physical play, those due replies were two king captures, two register captures and 222 pawn pushes. The highest clock after any physical ply was 93.

In the blocked exit a register on `(906,375)` could retreat to `(904,373)`, opening the exterior push square but allowing the White pawn on `(903,372)` to capture the register. If Black held the blockade and waited with its king, White pushed the reserve `(461,99) → (461,100)`. In the clock-gate fork, Black moved a bishop from `(28,50)` to `(32,46)`. White kept the planned queen capture of the bishop at `(30,62)`, Black's pawn recaptured there, and the second White queen took that pawn. This line ended in king capture after 20 plies.

The 62 longer continuations ended in 54 physical king captures and eight original lock-pawn captures. Twelve were already decided on the first White turn. Of 4,221 enumerated second moves, the 50 played moves comprised four captures of a White queen, 32 captures of a White pawn, two captures of a White rook and 12 register offers. These categories use the probe's selection order for overlapping moves. Both searches together played 4,325 plies per color. The first-response sweep itself ended at 46 king captures, 36 lock-pawn captures and 543 one-response bounds. The second layer left 4,171 enumerated choices unplayed.

The triples below give first moves played, second moves enumerated, and second moves played for each original local pocket. Counts combine repeated placements of the named template. All other templates contributed zero. The single candidate in the leaking right crossing arose on the ordinary adjacent board during this march probe.

| Template | Interior 1 through N, in order |
| --- | --- |
| Bishop lock | 14/87/0 |
| Fifty-move gate | 49/340/0, 61/424/4, 48/318/0 |
| Fifty-move gate start | 64/393/0, 60/350/0, 72/480/0 |
| HALT top | 12/80/0 |
| INC bottom | 0/10/0, 0/10/0 |
| JZDEC bottom | 10/69/0, 10/71/0, 10/80/0, 10/80/0, 10/80/0, 10/80/0 |
| Leaking right crossing | 0/1/0 |
| Right transition entrance | 11/1/1 |
| Right WHITE-input transition entrance | 11/99/0, 8/72/0 |
| Right WHITE-input transition exit | 6/54/0, 6/54/0 |
| WHITE-input transition exit | 12/96/0, 12/96/0 |

Two frozen runs matched across all eight roots, including every candidate, selected reply, clock and endpoint. [Runtime, evidence and reproduction](audit-storage.md#counterplay-on-the-clock-reset-turn)

After White gained protection against moving a piece that screens her king, the probe regenerated all 625 first moves at a pre-Black clock of 92. Every reply, clock and endpoint matched. Black reset the clock on 124 moves. White reset on the other 501. [Clock repeats and source fingerprints](audit-storage.md#third-and-fourth-clock-forks)

### Clock decisions on either side of 92

All 625 first Black moves in the eight boards above were replayed with six different pre-move clocks. This produced 3,750 Black/White move pairs and 7,500 physical plies. At every setting, 124 Black moves reset the clock to zero. White gave the same physical reply to those moves at all six settings. The other 501 Black moves were quiet.

| Clock on White's turn after a quiet Black move | Positions at each clock | King captures | Register captures | Other captures | Quiet march moves | Pawn pushes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 or 91 | 501 | 32 | 45 | 76 | 348 | 0 |
| 92, 93, 98 or 99 | 501 | 32 | 45 | 76 | 0 | 348 |

White kept every programmed capture and reset immediately on all 2,004 turns at or above 92. At each of the six settings, the full first-response inventory ended at 46 king captures, 36 original lock-pawn captures and 543 one-response bounds. The clock was conditioned on the existing board before Black moved. The per-board and per-pocket first-move inventories above apply separately to each setting.

On the four-state board after ply 227, Black's bishop moved from `(352,-2269)` to `(348,-2273)`. At 98 and 99 the previous responder spent 152 and 137 seconds searching alternative exterior routes before pushing the available pawn. White now checks the ordinary continuation and safe resets first. The same timed decisions took 344 and 226 ms under concurrent load. Route selection made 650 calls to its checkpoint at 92, 98 and 99. When the outside and opened-wall pawns cannot move, White still looks for a different legal capture or pawn move. The move selector declines to continue if it finds none. [Source snapshots, timings and blocked-reserve cases](audit-storage.md#third-and-fourth-clock-forks)

### All second replies at the clock fork

The follow-up played all 4,221 enumerated second Black moves after the 50 surviving first representatives, including the 4,171 previously unplayed choices. The first move lists, all 625 first-response results and the second inventories matched the retained campaign. White reset all 501 first turns starting at 93. The highest clock anywhere in the follow-up was 93. After every nonterminal White reply the probe also looked for a physical capture of any White king, including on branches that stopped at the search bound.

| Board | Second moves | Kings on second reply | Lock pawns on second reply | Two-turn bounds | Third moves played / candidates | Endpoints after third challenge |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Clock gate | 397 | 1 | 0 | 396 | 6 / 209 | 6 kings |
| Kingless crossing | 147 | 0 | 72 | 75 | 6 / 144 | 6 lock pawns |
| WHITE-input entrance, pawn blocked | 712 | 8 | 0 | 704 | 4 / 278 | 4 kings |
| WHITE-input entrance, pawn free | 494 | 6 | 0 | 488 | 7 / 284 | 7 kings |
| WHITE-input exit, pawn blocked | 520 | 1 | 0 | 519 | 4 / 230 | 4 kings |
| WHITE-input exit, pawn free | 343 | 1 | 0 | 342 | 6 / 220 | 6 kings |
| Reported four-state game | 1,608 | 1 | 0 | 1,607 | 6 / 652 | 6 kings |
| Two HALTs, right branch | 0 | 0 | 0 | 0 | 0 / 0 | All six first representatives captured a king |
| Total | 4,221 | 18 | 72 | 4,131 | 39 / 2,017 | 33 kings and 6 lock pawns |

The second layer comprised 3,425 local actor moves, 791 register moves and five additional waits. These included 352 offers to travellers, 12 interpositions and captures of four White queens, 484 pawns, ten rooks and one bishop. First and second inventories cover the component and register geometry defined above. They omit other first prefixes and unrestricted exterior play.

The final upper-wall policy repeated all first and second responses and all due clock decisions. Eight longer WHITE-input exit games (five free, three blocked) later left through a roof pawn's existing vacancy on `(335,72)`. The other 31 continuations repeated every physical move. All 39 reached the same endpoint at the same ply.

For each board the probe retained up to four previously unplayed second choices from different surviving first prefixes and different attack/response families. It preferred captures of White queens, interpositions, offers and other captures. On the third turn it chose the strongest available continuation by the second actor and the strongest by a different actor. It ranked king captures, captures of the last White mover, other queen captures, offers, interpositions and other captures in that order. The 28 prefixes admitted 11 same-actor continuations and 28 switches. Black then played up to 220 physical waits. All 39 lines reached an endpoint. All three depths together played 7,396 plies per color. The next campaign below played the remaining 1,978 third candidates.

In the blocked exit White pushed the freed wall pawn from `(461,99)` to `(461,100)`. Black immediately took the exterior pawn on `(906,374)` and attacked a second pawn with another register. White captured the Black king 198 plies from the fork. In the clock gate the same Black register took a pawn and then a rook. White captured that register on `(-24,-1016)` and took the king on ply 20. In the kingless crossing White took two consecutive register offers on `(75,-726)` and `(-1516,193)`, then reached the original lock pawn on ply eight.

Each triple below gives the second moves played, third moves enumerated and third moves played for one original pocket. Template placements are combined. No other template contributed a local candidate.

| Template | Interior 1 through N, in order |
| --- | --- |
| Bishop lock | 87/49/0 |
| Fifty-move gate | 340/178/0, 424/207/3, 318/168/0 |
| Fifty-move gate start | 393/203/1, 350/200/0, 480/264/0 |
| HALT top | 80/38/0 |
| INC bottom | 10/10/0, 10/10/0 |
| JZDEC bottom | 69/18/1, 71/21/0, 80/30/0, 80/30/0, 80/30/0, 80/30/0 |
| Leaking right crossing | 1/1/0 |
| Right transition entrance | 1/0/0 |
| Right WHITE-input transition entrance | 99/44/0, 72/32/0 |
| Right WHITE-input transition exit | 54/24/0, 54/24/0 |
| WHITE-input transition exit | 96/48/0, 96/48/0 |

Full move sequences, placement-specific counts and the frozen runtime are retained locally. [Reproduction and trace hashes](audit-storage.md#all-second-replies-at-the-clock-fork)

### Third and fourth attacks after a clock reset

White answered all 2,017 third Black choices in the 28 retained two-challenge positions. For each position the probe then chose a previously unplayed surviving register move and a previously unplayed surviving local move. It preferred capturing the last White mover, capturing a queen, interposing, offering a register and other captures, in that order. It played all 3,723 fourth moves generated on those 56 boards. Each search checked both physical plies, including Black's ability to take a White king on the next turn. The quiet clock peaked at 93. No physical king capture by Black, missed White reply, draw or safety violation appeared.

| Board | Third moves | King / lock pawn / open | Fourth moves | King / lock pawn / open | Endpoints after selected fourth moves |
| --- | ---: | --- | ---: | --- | --- |
| Clock gate | 209 | 0 / 0 / 209 | 382 | 0 / 0 / 382 | 8 kings |
| Kingless crossing | 144 | 0 / 74 / 70 | 239 | 0 / 46 / 193 | 8 lock pawns |
| WHITE-input entrance, pawn blocked | 278 | 3 / 0 / 275 | 522 | 6 / 0 / 516 | 8 kings |
| WHITE-input entrance, pawn free | 284 | 3 / 0 / 281 | 534 | 6 / 0 / 528 | 8 kings |
| WHITE-input exit, pawn blocked | 230 | 1 / 0 / 229 | 426 | 2 / 0 / 424 | 8 kings |
| WHITE-input exit, pawn free | 220 | 1 / 0 / 219 | 406 | 2 / 0 / 404 | 8 kings |
| Reported four-state game | 652 | 0 / 0 / 652 | 1,214 | 0 / 0 / 1,214 | 8 kings |
| Two HALTs, right branch | 0 | 0 / 0 / 0 | 0 | 0 / 0 / 0 | Six earlier first replies already captured a king |
| Total | 2,017 | 8 / 74 / 1,935 | 3,723 | 16 / 46 / 3,661 | 48 kings and 8 lock pawns |

Of the 1,935 third prefixes still open, 56 received fourth challenges. Of the 3,661 fourth prefixes still open, 56 were followed with up to 220 physical Black waits. The resulting games included 54 fourth-turn switches of actor and two pursuits with the preceding actor. The longest continued for 282 plies from the original fork. Replayed prefixes and wait tails together took 9,766 plies per color. Coverage remains bounded by the first two sampled moves, the register-ray and local-pocket inventories, the selected prefixes and the waiting policy after turn four.

- In the clock gate a Black pawn captured White's queen on `(30,62)` after a register raid and two bishop attacks. The second White queen recaptured from `(22,62)` and White took the king 24 plies from the fork.
- In the kingless crossing a register took two pawns in succession, then crossed to `(−1432,193)`. White captured it from `(3,193)` and reached the lock pawn 78 plies from the fork.
- On the free WHITE-input exit, three different gate bishops attacked on consecutive turns. A register then took a fourth pawn. White took the Black king on `(25,19)` after 282 plies.

Black's third and fourth choices included 304 and 483 register moves respectively. R1 contributed 69/91, R2 108/159 and R3 127/233. There were 160/260 offers to travellers, four/four interpositions and four/seven captures of White queens. The inventory also contained 1,707/3,230 local moves and six/ten additional physical waits. Each pocket entry below counts third moves, fourth moves and the fourth moves selected for a wait tail. Other pockets contributed zero.

| Template | Interior 1 through N, in order |
| --- | --- |
| Bishop lock | 49/105/0 |
| Fifty-move gate | 178/362/0, 207/395/5, 168/336/0 |
| Fifty-move gate start | 203/273/2, 200/382/0, 264/528/0 |
| HALT top | 38/76/0 |
| INC bottom | 10/20/0, 10/11/0 |
| JZDEC bottom | 18/36/2, 21/42/0, 30/60/0, 30/60/0, 30/60/0, 30/60/0 |
| Leaking right crossing | 1/4/0 |
| Right WHITE-input transition entrance | 44/88/0, 32/64/0 |
| Right WHITE-input transition exit | 24/28/0, 24/48/0 |
| WHITE-input transition exit | 48/96/0, 48/96/0 |

[Frozen inputs, timing and reproduction](audit-storage.md#third-and-fourth-clock-forks)
