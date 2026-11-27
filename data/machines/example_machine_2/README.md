# Example Machine 2

White moves first in this four-state example. R3 is a countdown that
limits the number of times Black gets to choose a value. The supplied
start has `(R1, R2, R3) = (0, 0, 0)`. [Machine definition](example_machine_2.json)

| State (JSON key) | Action |
| --- | --- |
| Z2 (`"1"`), start | Let White add a positive integer to R2, then go to Z3. |
| Z3 (`"2"`) | If R3 is zero, go to Z1. Otherwise subtract one from R3 and go to Z4. |
| Z4 (`"3"`) | Let Black set R1 to a nonnegative integer, then go to Z2. |
| Z1 (`"0"`) | Halt. |

For example, White can choose 4, leaving `(0, 4, 0)`. Z3 sees zero and
the machine halts. More generally, starting at Z2 with R3 equal to `n`
gives Black exactly `n` choices and White exactly `n + 1` choices.
Neither player's input changes the countdown.

The unclocked reference position has 214,180 pieces. In the
[four-state viewer preset](../four_state_machine/README.md), White adds to
R1. That preset enters at Z3 with R3 set to 1, giving Black the first input.
