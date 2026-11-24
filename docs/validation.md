# Implementation and deviation validation

The implementation suite exercises the programmed responders, board geometry,
browser controls, replay and audit accounting. The three searches answer
different questions and publish their own bounds and unresolved cases.

| Inventory | Question |
| --- | --- |
| [White queen release](white-queen-release-results.md) | Against every admitted Black reply, does White liberate or move an original non-state queen, or capture the Black king? |
| [Ordinary confinement](black-deviation-results.md) | Do local Black actors stay confined, including after a White queen gains a move? The [larger central JZ searches](black-deviation-local-followup.md) record their own policy and limits. |
| [Register attacks](register-queen-audit.md) | Can an outside queen enter an interior, free an immobile non-pawn or enable a pawn to reach the bottom edge within the declared model? |

The [assembled victory march probes](victory-march.md) play to physical king
capture on a HALT machine or the first original lock-pawn capture on a kingless
machine. The reviewer checks each played move, its clock and the reported endpoint.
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
Separate tests start on the receiving side of a visiting pair's breach,
both at systematically chosen files and at positions reconstructed from
complete game prefixes. [Outside activations](victory-march.md#tests-that-stop-at-the-first-exit)

On November 24, 2026, all 28 published games reproduced their starting
positions and complete records, including 4,354 physical plies after deviation,
component activations and move clocks. White captured a Black king in 26 games
and reached the first bishop-lock pawn capture on both kingless machines.

The full Node suite passed all 2,067 tests. An independent comparison with
materialized boards checked 8,000 squares, 8,000 sliding rays and 336 rendered
regions on four presets. Across those presets and ten synthetic boards, it
also checked 4,050 legal-move highlight sets, 1,966 physical moves and 343
Undos, covering all six piece types in both colors.

Chrome 157 exercised all six GUIs on desktop and at emulated portrait and
landscape phone sizes. The checks covered all ten main presets, manual moves
and Undo, automatic play, input choices, the editor, capture inspection and
camera controls. The five debug pages covered saved witness playback,
standard-budget probe paging, sandbox queen setup and history, guardian
inspection, White review authoring and file import/export, and all 28 march
replays. On the JZ gate, the release-phase button opened the seventh and
final ply of the selected witness. The extended pipe collection was opened
for saved playback. The tests sampled arrangements on each interface.
[GUI and strategy measurements](lazy-generation.md)

Machine-viewer tests covered manual matching and Undo at both king capture
and the kingless lock milestone. Generator verification and the repository
size check passed. Chrome 157 replayed the four JZDEC and BLACK input
bypasses from the first activation to the middle wall and then to king
capture. On all six boards it exercised held-mouse keyboard zoom, wheel
zoom, dragging again and releasing the button. The same board square stayed
under the pointer and the replay stayed on its selected ply.

In Chrome 157 all seven larger games opened at their individual replay links
and reached the recorded king capture. In the five games with planned
interpositions, **Next Black challenge** selected the blocking ply and
displayed both the intended White move and the reply White actually played.

In the main viewer, Chrome 157 also exercised a White clock-pawn deviation,
Black's programmed lock closure and White's subsequent dummy king move.
Automatic play then alternated physical waits and responses until paused.
In a separate live critical-crossing game, the controller supplied all of
Black's moves after the deviation and White captured the king on ply 251.
The controller chose 105 king waits. At the one register-queen wait, six
neighboring squares contained Black pawns and White's queen attacked both
empty squares. Separate positions with a safe king step and a quiet
non-king alternative tested the priority for both colors.
[Dummy-move tests](../test/deviator-wait.js)

The live march tests also play the full exchange between two mutually
defending registers and a guarded White pair. Separate tests put a register
on a fixed restriction or give White an exposed capture that would leave
her traveller unguarded. In each case White takes the other available
register. [March capture tests](../test/victory-march-safety.js)

Four two-HALT branch tests check that the game stays live after a lock pawn
is captured and ends on the first king capture, with the other king still
present. Chrome 157 replayed both clocked branches through ply 165 and showed
the final queen capture on (25,19) and (113,19), respectively.
[Multiple HALT tests](../test/victory-march-multiple-halts.js)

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
original actors. [Sandbox replay regression](../test/white-queen-release-evidence.js)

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
  bishop capture can interrupt this route. [JZ route tests](../test/white-queen-release.js)
- When a mutually guarded JZ bishop takes the pawn on `(59,48)`, the
  eligible wall guardian on `(60,47)` immediately recaptures. The pawn
  on `(59,49)` remains blockaded and the wall queens have legal moves.
  [Guardian recapture tests](../test/jz-guardian-endpoint-priority.js)
- In both joined WHITE-input entrances, Q×`(38,41)` is followed by
  Q`(36,41)`, Q×`(27,32)`, Q`(36,41)`, P`(27,32)`, R`(27,31)`,
  Q`(27,30)` against passes. The rook move already liberates the queen
  on `(27,29)`. If White takes a bishop from `(36,41)` onto `(37,42)`,
  a Black pass permits Q`(37,42)`×P`(27,32)` immediately. Both the sandbox
  and assembled viewer play that capture in each hand. A defended pawn or
  a cross-interior threat sends the queen back through `(36,41)`. Tests
  also cover the bishop's re-entry on the internal square `(39,42)`.
  [Entrance route tests](../test/manuscript-critical-targets.js)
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
  [Clock line regressions](../test/manuscript-critical-targets.js) ·
  [Boundary and original-owner checks](../test/clock-interior-numbering.js)

Across both clock components, the release audit exhausted all 20 setups
after 416,973 Black actions. It recorded 114,586 liberations and 33,804
played non-state queen moves. Ten setups reached an endpoint on every
branch. Each of the other ten exhausted its local replies with one
branch continuing into an adjoining component. On the final White strategy,
an independent run of every clock setup reproduced each count and every
unsampled replay at its published limits.

```powershell
0..10 | ForEach-Object { node tools/compile-white-queen-release-audit.js --check-start transitions/fifty_move_rule_gate.txt "release-$_" }
0..8 | ForEach-Object { node tools/compile-white-queen-release-audit.js --check-start transitions/fifty_move_rule_gate_start.txt "release-$_" }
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
[HALT mixed-attack regressions](../test/black-deviation-followup-evidence.js)

## Reproduce implementation checks

The implementation runs in this record used Node 22.14.0. The full generator
verification matched its reference positions and large piece counts.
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
locations. It serves `dist/` locally, opens all six GUIs with a temporary
profile, clicks a pair of controls on each, and checks their effects, duplicate
element IDs, page exceptions and missing HTTP resources. It also checks canvas
size and horizontal overflow at portrait and landscape phone dimensions.

The [overview](overview.md#validation-and-evidence) lists the individual test
families. The [audit storage guide](audit-storage.md) describes the full
search checks, independent of the Node suite. See the [performance record](lazy-generation.md#main-viewer-download)
for the main viewer's cold download measurement.
