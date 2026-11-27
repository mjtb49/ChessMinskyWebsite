# White wins if the Collatz conjecture is false

White proposes a starting number. Black chooses how many values of its
Collatz trajectory to inspect. If Black finds 1 within that budget, the
machine loops forever and Black can draw the chess game. If the budget expires first, the
machine halts and White wins. White can guarantee a win against every
finite budget exactly when some positive starting number never reaches 1.
[Machine definition](collatz_false.json)

## Choices and countdown

The program has 18 states. State numbers below are JSON keys. All three
registers start at zero.
At state **13**, White adds a positive integer `w` to R1 (key `"0"`).
States **16** and **17** transfer it to R3 (key `"2"`). Each pass
decrements R1 and increments R3, so their sum stays equal to `w`.
After `w` transfers, state 16 finds R1 empty and the registers are
`(0, 0, w)`. State **0** then lets Black write a nonnegative budget
`b` to R1. State **5** adds one to R3. The first candidate is therefore
**w + 1**.
White can choose every number from 2 upwards. The omitted number 1 already
meets the stopping condition.

The viewer labels states in their physical order on the board. There the
input sequence begins at **Z9** (WHITE), loops through **Z17** (test and
decrement R1) and **Z8** (increment R3), then reaches **Z18** (BLACK).

| States | What happens |
| --- | --- |
| `14, 12` | Before each inspection, state 14 tests R1. A zero budget goes to HALT at 12. Otherwise it spends one unit and enters state 1. |
| `1–3` | Remove pairs from R3 and count them in R2 (key `"1"`). The test that first encounters zero reveals the parity. |
| `4, 5` | For an even value, transfer the quotient back to R3, empty R2 and return to the budget check. |
| `6, 15` | For an odd value, test the quotient. A zero quotient identifies 1. Both exits of state 15 lead back to 15, so HALT is unreachable from there. |
| `7–11` | For an odd value `2q + 1 > 1`, restore `q` in R2 and build `3q + 2` in R3. This is `(3n + 1)/2`. Return to state 14 with R2 empty. |

**Example.** White chooses **2**, giving the trajectory
**3 → 5 → 8 → 4 → 2 → 1**. A Black budget of **5** pays for the first five
inspections. State 14 sees zero and halts with the value 1 still untested.
A budget of **6** pays for inspecting 1 and reaches state 15. A budget of
zero lets White win before the first inspection.

## Chess position

| Fifty-move rule | Pieces |
| --- | ---: |
| Without (viewer preset **Collatz · false**) | 3,317,494 |
| With | 3,371,159 |

On the unclocked preset, White's choice of 2 reaches Black's input prompt
after 517 plies with registers `(0, 0, 2)`. A budget of 5 leads to a
physical king capture on ply 6,671. With a budget of 6 the state queen
enters the loop at state 15 a second time on ply 6,965.
[Physical replay tests](../../../test/playback/collatz-false.js) ·
[Bounded arithmetic checks](../../../test/construction/collatz-false.js)

### Export the position

The browser supports clipboard export for positions below 3,000,000 pieces.
To export the unclocked preset, run this command from the repository root
with Node.js 20 or later.

```sh
node tools/construction/build-chess-machines.js --only white_wins_iff_collatz_false
```

The builder writes the pieces to
`chess_machines/white_wins_iff_collatz_false.txt`. Naviary text represents
guide rays by their origin and direction. To preserve the finite endpoints
as well, add `--compact-only` to the command. It writes the component
placements, pipe runs and register guides to
`chess_machines/white_wins_iff_collatz_false.compact.json`.

In the [companion Collatz game](../collatz_true/README.md), Black alone
chooses a starting number and the calculation can continue without a budget.
