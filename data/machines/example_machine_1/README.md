# Example Machine 1

This example puts each of the five instruction types in its own state.
R1 decides whether the machine halts, R2 accumulates White's choices,
and R3 counts the visits to the increment state. Execution starts at Z2
with registers `(0, 0, 0)`. [Machine definition](example_machine_1.json)

| State (JSON key) | Action |
| --- | --- |
| Z2 (`"1"`), start | Add one to R3 and go to Z3. |
| Z3 (`"2"`) | Let White add a positive integer to R2 and go to Z4. |
| Z4 (`"3"`) | If R1 is zero, go to Z1. Otherwise subtract one from R1 and go to Z5. |
| Z5 (`"4"`) | Let Black replace R1 with a nonnegative integer and go back to Z2. |
| Z1 (`"0"`) | Halt. |

With the supplied start, White's first input is the only choice. For
example, choosing 3 gives `(0, 3, 1)` at Z4. R1 is still zero, so the
machine enters HALT before Black has a turn.

Starting a copy with R1 positive instead reaches Z5. A zero there makes
the machine halt at its next test. Black can keep the loop going by
choosing a positive value on every visit. The construction's unclocked
reference position has 290,119 pieces.
