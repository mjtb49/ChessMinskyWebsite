# BLACK state

Black chooses a new value for R1 on every visit. The sole state Z1 starts
with registers `(0, 0, 0)`, accepts any nonnegative integer, assigns it
to R1, and returns to Z1. Choosing 7 and then 2 produces `(7, 0, 0)`
and then `(2, 0, 0)`. Each choice replaces the preceding value. There is
no halting state.

The viewer's **BLACK state** preset has 45,131 pieces with the fifty-move
rule. In the JSON, `defaultInputRegister` selects register `"0"` (R1)
and the link in `readblack` returns to state `"0"` (Z1).
[Machine definition](black_state.json)
