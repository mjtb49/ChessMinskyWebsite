# Example Machine 3

This six-state example connects two countdown tests. R2 controls a loop
that increments R1. Once R2 is empty, R3 determines whether Black gets
to replace R1 and send the machine around again. The JSON names R1, R2
and R3 `"0"`, `"1"` and `"2"`, respectively. [Machine definition](example_machine_3.json)

| State (JSON key) | Action |
| --- | --- |
| Z2 (`"1"`), start | Add one to R1 and go to Z4. |
| Z4 (`"3"`) | If R2 is zero, go to Z5. Otherwise subtract one from R2 and return to Z2. |
| Z5 (`"4"`) | If R3 is zero, go to Z1. Otherwise subtract one from R3 and go to Z6. |
| Z6 (`"5"`) | Let Black replace R1 with a nonnegative integer and go to Z2. |
| Z1 (`"0"`) | Halt. |
| Z3 (`"2"`) | Let White add a positive integer to R1 and go to Z4. No state has a transition into Z3. |

All three registers start at zero. The supplied run is Z2 → Z4 → Z5 → Z1.
It ends with R1 equal to 1 and takes no input. Starting a copy with
R2 = 2 and R3 = 1 makes the first loop increment R1 three times.
The second test then spends the 1 in R3 and calls Black. If Black
chooses 7, the last pass increments R1 to 8 and halts at `(8, 0, 0)`.

To build the chess position from the repository root, run
`npm run build -- --compact-only --only example_machine_3`. This writes
`chess_machines/example_machine_3.compact.json`. The position uses 450,465
pieces and measures 3,874 files by 4,494 ranks without the fifty-move rule.
[Machine catalogue](../README.md)
