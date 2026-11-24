# First departure after a White queen release

The first-departure tests pick up at the end of a saved [White queen release](white-queen-release-results.md).
Each one stops when an original queen of the activated wall band crosses the opening and has a clear
outward or sideways square. The test inspects that next square without playing another move.
[Tests](../test/victory-march-release-exits.js) · [Assembled fixtures](../tools/march-release-escape.js)

## Which positions enter the test

A clean checkout exercises all 210 successful queen witnesses in the compact publication. Of these,
102 end with a physical queen move. The other 108 identify an actual square that has just become
available. The fixture plays that exact move to start the march. These cases cover 162 authored
starts, 31 component templates and 177 distinct combinations of component, queen origin and first destination.

The local full release report retains 895 representative witnesses from 311 starts. Of these, 449
end with a queen move and 446 with an available move. They cover 319 original queen squares and
335 distinct first moves. The release search counted 6,131,079 successful queen outcomes. It
retained one witness per outcome group, so these tests cannot reconstruct every branch counted
in that total. The separate king-capture endings are already terminal.

On November 24, 2026, all 895 fixtures reached a physical first departure. In 85 of them the
queen left on White’s first turn after activation, through an opening made during release.
The other 810 made an opening after activation. The compact set includes 21 immediate exits.
The collector recorded zero early king captures, draws, missing responses or unfinished cases.

One full-only BLACK input witness starts with a gate bishop taking the White pawn on
`(24,34)`. The queen on `(24,35)` recaptures there to activate the band. She exits to
`(23,33)` on the next White turn. Several central JZ witnesses use all 40 White moves
to put the vacancy in position, make the opening move on turn 41 and exit on turn 42.

## A narrow exit in BLACK input

In release 13, Interior 4, a rook clears the diagonal on White's 28th turn after
activation. On turn 29 the queen from `(31,69)` captures the Black pawn on
`(34,72)`. There is only one more empty square along that diagonal. The White
pawn on `(36,74)` prevents the lead queen from moving two squares clear of the
opening. On turn 30 she moves one square to `(35,73)`. Her partner then slides
from `(30,68)` to `(34,72)` on turn 31. Each queen guards the other.
This continuation after the first departure reached a fresh band on turn 40
and the middle wall on turn 80. Coordinates are local to the BLACK input block.

![Board positions after turns 29 and 31, with the blocking pawn, lead queen and escort highlighted](figures/black-input-queen-escort.png)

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
upper face. The test allows up to 40 White moves to reach the usable vacancy, followed by the
opening move. A boundary pawn can also have been removed earlier in the release. For example,
if a gate bishop takes a perimeter pawn and a native queen recaptures on that square, her next
move can go directly outside. On internal shelves in a large gate, the next move can instead go
below the breached pawn line. The test checks that the ray enters the original exterior or
passes below a horizontal shelf backed by the activated queen band. It tracks the traveller
back to her original square and band, checks forbidden
vertical pipes, and verifies a physical White queen guard for departures outside the transition
area. A quiet clock or terminal outcome cannot substitute for a departure. The fixture has a
50-White-turn cutoff from activation to first exit.

## Coverage by component and release interior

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

## Reproduce

Run the ordinary test from a clean checkout. A name filter selects an individual source, start
or ending, using the source and witness ID printed by the runner.

```powershell
node --test test/victory-march-release-exits.js
node --test --test-name-pattern "state_blocks/jz.txt.*release-11:" test/victory-march-release-exits.js
```

With the [complete local release evidence](white-queen-release-results.md) available, run the
same test file against all 895 witnesses.

```powershell
$env:MARCH_RELEASE_EVIDENCE = 'full'
node --test test/victory-march-release-exits.js
Remove-Item Env:\MARCH_RELEASE_EVIDENCE
```

The [first-departure collector](../tools/probe-march-release-exits.js) runs the same checks and
records the opening turn, first exit turn and physical queen move for each witness. It writes
the file under its SHA-256 in ignored `audit-results/march-first-exits/`. The compact collection
uses two workers and the full collection uses three.

```powershell
node tools/probe-march-release-exits.js --full
```

Node 22.14.0 produced 261,809 bytes of full first-departure evidence, SHA-256
`da6a8a8c8e284d6708d71d3c874ffd05e6904a37ade57ca35b11ef1541341f5b`, at
`audit-results/march-first-exits/da6a8a8c8e284d6708d71d3c874ffd05e6904a37ade57ca35b11ef1541341f5b.json`.
The original run took 13 minutes 14 seconds. A full rerun with the march's
register-capture priority took 14 minutes 6 seconds and reproduced the same
895 results and SHA-256. Both runs shared the host with other checks.
