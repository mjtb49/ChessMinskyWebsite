# First departure after a White queen release

The first-departure tests pick up at the end of a saved [White queen release](white-queen-release-results.md).
Each one stops when an original queen of the activated wall band crosses the opening and has a clear
outward or sideways square, or when White first physically captures a Black king. The test inspects an onward square without playing another move.
[Tests](../test/march/routes/victory-march-release-exits.js) · [Assembled fixtures](../tools/march/fixtures/march-release-escape.js)

## Which positions enter the test

A clean checkout exercises all 210 successful queen witnesses in the compact publication. Of these,
102 end with a physical queen move. The other 108 identify an actual square that has just become
available. The fixture plays that exact move to start the march. These cases cover 162 authored
starts, 31 component templates and 177 distinct combinations of component, queen origin and first destination.

The victory march reviewer can also reconstruct every one of the 895 retained
activation positions in a fresh checkout. Choose **First departures after queen
release**, then choose the component and fixture. The worker checks the physical
release prefix, plays the live responder and verifies the last move against the
recorded departure. [Open the first-departure collection](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=exits)

The local full release report retains 895 representative witnesses from 311 starts. Of these, 449
end with a queen move and 446 with an available move. They cover 319 original queen squares and
335 distinct first moves. The release search counted 6,131,079 successful queen outcomes. It
retained one witness per outcome group, so these tests cannot reconstruct every branch counted
in that total. The separate king-capture endings are already terminal.

On November 25, 2026, all **895** full witnesses and all **210** compact witnesses reached a physical first departure. In the full set 142 used an opening made during release, including 140 departures on White's very next turn. The other 753 made an opening after activation. The compact set contained 34 immediate departures. Eight full witnesses and two compact witnesses used all 40 vacancy moves, opened the hole on turn 41 and departed on turn 42. The collector recorded zero early king captures, draws, missing responses or unfinished cases. Every component and release-scope count below is therefore also its successful first-departure count.

All 36 ordinary fifty-move gate releases and all 29 START releases reached the actual exterior through a bottom or side opening. Their latest opening occurred on White's 26th turn, and their latest departure on turn 28. The central and left queen groups share a wall across a row of bishops and rooks. The clock keeps counting from the original activation while White transfers its vacancy to the left pawn file. In the stepped right pocket a queen can take the side pawn on local (23,25) and play (25,27) on her next turn, crossing the empty shoulder on the way outside.

In a central JZ release, the only original-band vacancy starts on `(60,46)`. A breadth-first search over all 964 reachable original queen squares needs 42 shuffles to reach the nearest lower exterior face, at `(52,4)`. The live responder instead reaches an opening into a confined local gate within its 40-move vacancy allowance. [Distance and physical exit test](../test/march/routes/victory-march-jz-distance.js)

With the White rook on `(265,39)` in JZDEC State Bottom, the reviewer
replayed all 78 stored seeds for that cap through the recorded first
departure. Their 696 plies, counted from queen activation inclusive,
matched all 78 departure squares.
The checked endpoints are archived in
`audit-results/march-first-exits/e13c03c6fddbc93155f920635bb5abfe328234d0b33fc4f86bb331f108ec3f7e.json`.

## A narrow exit in BLACK input

All 102 BLACK-input release seeds also replayed from activation through their first departure against the current pipe rule, including the finite blue file at local x = 35, ranks 51–79. Every published endpoint matched. The 2,056 White queen segments passed the pipe check and the highest quiet clock was 81. The complete move records and seed fingerprint are archived under `audit-results/march-first-exits/a19c81caec3609a60f3ffd1cb2246adc360dc988ee3d4cd68b3a88b14e68b9f0.json`.

In release 13, Interior 4, a rook clears the diagonal on White's 28th turn after
activation. On turn 29 the queen from `(31,69)` captures the Black pawn on
`(34,72)`. There is only one more empty square along that diagonal. The White
pawn on `(36,74)` prevents the lead queen from moving two squares clear of the
opening. On turn 30 she moves one square to `(35,73)`. On turn 31 her escort follows from `(30,68)` to `(34,72)` through the same permitted local gate. The two queens protect each other, free a new band on turn 40 and activate the middle wall on turn 80. Coordinates are local to the BLACK input block.

The first-departure replay stops on the leading queen's exit. The escort regression continues through her partner's move. [Replay BLACK-input release 13](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=exits&game=state_blocks%2Fblack_input_gate.txt&case=41%3Arelease-13%3Astate_blocks%2Fblack_input_gate.txt%400%2C0%2Finterior-4%3Anon-state-queen-liberated) · [Physical escort regression](../test/march/routes/victory-march-active-transit.js)

## What is played

Each fixture uses a normal assembled machine with three register queens, the fifty-move gates
and a Black king. The component starts at its recorded local setup, including the state queen,
any previously cleared pawns and the original gate bishops in their specified positions.
Actual witness plies use the sparse board's normal move and capture checks. In place of an
abstract Black pass, the HALT king makes a legal shuttle inside its chamber. It continues
shuttling after activation. The fixtures exercise release positions under this one Black reply
policy. The [resistance games](victory-march.md#black-blocks-or-captures-an-escort) exercise
register interference.

White uses the viewer's responder. A pawn push can open a floor and a rook move can expose an
upper face. A queen can traverse the hole in one move or stop on the vacated square first. The verifier checks her direction of arrival and her next physical move out of that square. The test allows up to 40 White moves to reach the usable vacancy, followed by the
opening move. A boundary pawn can also have been removed earlier in the release. For example,
if a gate bishop takes a perimeter pawn and a native queen recaptures on that square, her next
move can go directly outside. If the exterior route is blocked, the responder may designate a particular original gate and open an internal shelf into that gate. The test checks that the adjoining gate is the permitted one, and that the physical ray enters the original exterior or
passes below a horizontal shelf backed by the activated queen band. It tracks the traveller
back to her original square and band, checks forbidden
vertical pipes, and verifies a physical White queen guard for departures outside the transition
area. A physical capture of a Black king ends the test as a separate successful outcome. A draw, an unavailable move or the 50-White-turn cutoff leaves the first departure unresolved.

## Coverage by component and release interior

On December 2, 2026, Black tried a capture-first policy for four turns
at **all 895 activations**, followed by two physical waits. From one seed
in each of the 102 component and release-scope groups, Black instead
prioritized pawn play for eight turns, followed by four physical waits.
The first campaign played 5,370 moves per side, the second 1,224. All
997 continuations passed the checks through the final White reply and
stopped at the requested horizon. Their later outcomes remain open.

The final responder reproduced all 997 traces, including every candidate
list, selected move, reply and quiet clock. The capture-first branches
selected 3,580 of 97,169 challenge move occurrences. The pawn-first branches
selected 816 of 21,332. The waits and replies after each challenge phase
are included in the physical move totals above.

Both campaigns used width one and the legal actors in the activation
component and placements touched by White's last move. The table's
full-witness counts also give the capture-first counts. The pawn-first run
played one line for each listed full-witness scope with a nonzero count.
[Commands and full witnesses](audit-storage.md#december-2-preset-and-release-checks)

Each pair in the last column gives the compact and full witness counts. I1 means Interior 1,
and so on. Before means the release occurred before the state queen first captured a Black pawn.
The interior is the owner of that first pawn. It can differ from the wall actually activated.

| Component | Compact | Full | Witnesses by release scope (compact/full) |
| --- | ---: | ---: | --- |
| `state_caps/inc_state_top.txt` | 12 | 51 | Before 2/13, I1 2/6, I2 2/10, I3 2/10, I4 2/6, I5 2/6 |
| `state_caps/jzdec_state_top.txt` | 16 | 71 | Before 2/17, I1 2/6, I2 2/10, I3 2/6, I4 2/10, I5 2/6, I6 2/6, I7 2/10 |
| `state_caps/black_input_state_top.txt` | 10 | 42 | Before 2/10, I1 2/6, I2 2/10, I3 2/10, I4 2/6 |
| `misc/inc_state_middle.txt` | 9 | 28 | Before 1/4, I1 2/6, I2 2/6, I3 2/6, I4 2/6 |
| `misc/jzdec_state_middle.txt` | 13 | 42 | Before 1/6, I1 2/6, I2 2/6, I3 2/6, I4 2/6, I5 2/6, I6 2/6 |
| `misc/black_input_state_middle.txt` | 5 | 14 | Before 1/2, I1 2/6, I2 2/6 |
| `state_caps/inc_state_bottom.txt` | 5 | 16 | Before 1/4, I1 2/6, I2 2/6 |
| `state_caps/jzdec_state_bottom.txt` | 14 | 78 | Before 2/18, I1 2/6, I2 2/6, I3 2/18, I4 2/14, I5 2/10, I6 2/6 |
| `state_caps/black_input_state_bottom.txt` | 8 | 40 | Before 2/10, I1 2/14, I2 2/10, I3 2/6 |
| `transitions/transition_entrance_r.txt` | 2 | 6 | I1 2/6 |
| `transitions/transition_entrance_l.txt` | 2 | 6 | I1 2/6 |
| `transitions/transition_entrance_r_with_white_input.txt` | 6 | 18 | Before 2/4, I1 2/6, I2 2/8 |
| `transitions/transition_entrance_l_with_white_input.txt` | 6 | 18 | Before 2/4, I1 2/6, I2 2/8 |
| `transitions/transition_exit.txt` | 4 | 15 | I1 2/8, I2 2/7 |
| `transitions/transition_exit_r.txt` | 2 | 6 | I1 2/6 |
| `transitions/transition_exit_l.txt` | 2 | 6 | I1 2/6 |
| `transitions/transition_exit_with_white_input.txt` | 4 | 15 | I1 2/8, I2 2/7 |
| `transitions/transition_exit_r_with_white_input.txt` | 4 | 15 | I1 2/8, I2 2/7 |
| `transitions/transition_exit_l_with_white_input.txt` | 2 | 6 | I1 2/6 |
| `transitions/transition_exit_start_with_white_input.txt` | 2 | 6 | I1 2/6 |
| `transitions/diagonal_turn_l.txt` | 2 | 6 | I1 2/6 |
| `transitions/diagonal_turn_r.txt` | 2 | 6 | I1 2/6 |
| `transitions/diagonal_merger_l.txt` | 2 | 6 | I1 2/6 |
| `transitions/diagonal_merger_r.txt` | 2 | 6 | I1 2/6 |
| `state_blocks/black_input_gate.txt` | 15 | 102 | Before 2/28, I1 2/17, I2 2/18, I3 2/10, I4 2/6, I5 2/10, I6 2/6, I7 1/7 |
| `state_blocks/jz.txt` | 33 | 176 | Before 4/52, I1 4/20, I2 4/20, I3 4/12, I4 4/12, I5 5/28, I6 4/12, I7 2/10, I8 2/10 |
| `state_blocks/gate_bottom_to_top.txt` | 6 | 21 | Before 2/5, I1 2/6, I2 2/10 |
| `misc/pipe_l_leak.txt` | 2 | 4 | Before 1/2, I1 1/2 |
| `misc/pipe_r_leak.txt` | 2 | 4 | Before 1/2, I1 1/2 |
| `transitions/fifty_move_rule_gate.txt` | 8 | 36 | Before 2/8, I1 2/12, I2 2/8, I3 2/8 |
| `transitions/fifty_move_rule_gate_start.txt` | 8 | 29 | Before 2/7, I1 2/12, I2 2/4, I3 2/6 |
| **Total** | **210** | **895** | |

## Arrivals from outside

A separate collection starts with two supplied queens on adjacent squares above an intact wall. The visitor takes its isolated Black roof pawn, clears the file and lets the native pawn and rook move. The receiving wall first activates on ply 9 when one of its original queens moves. The reviewer opens at that activation. Step back to inspect the arrival, or forward to see the vacancy route and the guarded first departure. The 105 runs played 3,487 physical plies. After activation the first native queen left on White turn 6 through 38. Black waited with the HALT king while all three original register queens stayed on the board. [Inspect outside arrivals](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=outside) · [Physical tests](../test/march/routes/victory-march-outside-activation.js)

| Receiving wall | Tested files |
| --- | ---: |
| INC middle / bottom | 15 / 14 |
| HALT middle / bottom | 3 / 3 |
| Left / right T wall | 3 / 3 |
| Bottom left / right corner | 3 / 3 |
| JZDEC middle / bottom | 21 / 21 |
| BLACK input middle / bottom | 9 / 7 |

The inventory chooses each end and the midpoint of each continuous run of eligible entry files. The compact file records the machine, wall placement, entry file, activation, opening and departure. The browser worker reconstructs each move using the same routine as the tests and checks the result against those endpoints. The full 672,009-byte record is stored under `audit-results/march-outside-entries/6ceab824ee5a47b1bb54239ba1ed2cda4481e5748001141f00aa9f8125a9ca8b.json`. Regenerate the collection with `node tools/march/probes/probe-march-outside-entries.js --publish`. Run `node --test test/march/routes/victory-march-outside-activation.js` to verify all 105 published seeds.

## Reproduce

Run the ordinary test from a clean checkout. A name filter selects an individual source, start
or ending, using the source and witness ID printed by the runner.

```powershell
node --test test/march/routes/victory-march-release-exits.js
node --test --test-name-pattern "state_blocks/jz.txt.*release-11:" test/march/routes/victory-march-release-exits.js
```

With the [complete local release evidence](white-queen-release-results.md) available, run the
same test file against all 895 witnesses.

```powershell
$env:MARCH_RELEASE_EVIDENCE = 'full'
node --test test/march/routes/victory-march-release-exits.js
Remove-Item Env:\MARCH_RELEASE_EVIDENCE
```

The [first-departure collector](../tools/march/probes/probe-march-release-exits.js) runs the same checks and
records the opening turn, first exit turn and physical queen move for each witness. It writes
the file under its SHA-256 in ignored `audit-results/march-first-exits/`. The compact collection
uses two workers and the full collection uses three.

```powershell
node tools/march/probes/probe-march-release-exits.js
node tools/march/probes/probe-march-release-exits.js --full
```

Node 22.14.0 collected these files from the live responder on November 25, 2026. The compact source release publication has SHA-256 `9d7b4d9c63faf248cf73c871c0bc3d769a5a99f3bfd87011748344ce5fcd344c`. The full source release archive has SHA-256 `37563b71d2b77c7bfeacf64fd6f97d2fe615fd73ea60e567dcb2b75872d55b9e`. The collector writes each output to `audit-results/march-first-exits/<sha256>.json`. Elapsed times include contention with other verification work.

| Evidence | Physical departures | Elapsed | Bytes | Output SHA-256 |
| --- | ---: | ---: | ---: | --- |
| Compact | 210/210 | 1 min 51 s | 62,470 | `379be9c305040ebbaca3b6e846d332963c75eb13e2bab79b0be54535d604da10` |
| Full | 895/895 | 3 min 13 s | 261,867 | `c796a608d2ec430a6a941e101b603639243df02f0bc4c4c928c0d6d498e4df8d` |
