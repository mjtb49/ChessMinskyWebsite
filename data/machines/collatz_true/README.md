# White wins if the Collatz conjecture is true

Black chooses a nonnegative integer `b`. The program starts the Collatz
trajectory at **b + 1**, so every positive starting value is available,
including 1. There are no more player choices. The machine halts precisely
when that trajectory reaches 1. White therefore wins this halting game for
every Black choice exactly if the Collatz conjecture holds.
[Machine definition](collatz_true.json)

## How the 13 states compute a step

The numbers below are JSON state names. R1 (key `"0"`) holds the current
number and R2 (key `"1"`) is scratch space. R3 is unused. All start at zero.

| States | What happens |
| --- | --- |
| `0 → 5 → 4` | Black writes `b` to R1. State 5 increments it and state 4 finds the scratch register empty. The first parity test at state 1 sees `b + 1`. |
| `1, 2, 3` | Remove pairs of units from R1. Each complete pair adds one to R2. When the original number was even, state 1 runs out of units. When it was odd, state 2 runs out. |
| `4, 5` | On the even branch, move the quotient from R2 back to R1 one unit at a time. Return to state 1 with `n/2`. |
| `6, 12` | On the odd branch, a zero quotient means `n = 1`. State 6 goes straight to HALT at 12. |
| `7–11` | For `n = 2q + 1 > 1`, restore the unit spent testing `q`, add two to R1, then add three for each of the `q` units in R2. The next test starts with `3q + 2 = (3n + 1)/2` and an empty scratch register. |

For example, Black's input **2** selects **3**. The successive values at
the parity test are **3 → 5 → 8 → 4 → 2 → 1**, then the machine halts.
The odd case combines the usual `3n + 1` step with the ensuing division by
two. Black's input **0** goes straight to the trajectory starting at 1.

## Chess position

| Fifty-move rule | Pieces |
| --- | ---: |
| Without | 1,747,449 |
| With (viewer preset **Collatz · true**) | 1,785,016 |

The [other Collatz game](../collatz_false/README.md) gives White the choice
of starting number and Black a finite observation budget.
