# Four-state machine

Black sets R1 and White adds to it before the machine halts. R2 stays
zero throughout the run.
It starts at the countdown test Z3 with `(R1, R2, R3) = (0, 0, 1)`.
[Machine definition](four_state_machine.json)

| State (JSON key) | Action |
| --- | --- |
| Z3 (`"2"`), start | If R3 is zero, go to Z1. Otherwise subtract one from R3 and go to Z4. |
| Z4 (`"3"`) | Let Black set R1 to a nonnegative integer, then go to Z2. |
| Z2 (`"1"`) | Let White add a positive integer to R1, then go to Z3. |
| Z1 (`"0"`) | Halt. |

The first test consumes the 1 in R3. If Black chooses 7 and White chooses
2, the machine returns to Z3 with `(9, 0, 0)`. This time it takes the
zero branch to HALT. Every legal pair of inputs follows the same five
state visits, Z3 → Z4 → Z2 → Z3 → Z1.

The viewer offers this starting position both without the fifty-move rule
(214,180 pieces) and with it (222,793 pieces). With Black's 7 and White's 2,
White captures the king after 367 and 515 plies, respectively.
The [four-state march gallery](../../../docs/four-state-march.md) explores
what happens when Black deviates on either board.
[Example Machine 2](../example_machine_2/README.md) starts with White,
who adds to R2 there.
