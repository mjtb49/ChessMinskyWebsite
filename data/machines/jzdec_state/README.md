# JZDEC state

This one-state machine counts R1 down to zero and then keeps testing it.
Both branches return to Z1. A positive value loses one on the way back.
Zero returns unchanged. R2 and R3 stay at zero throughout.

All three registers start at zero, so the supplied position takes the zero
branch on every visit. To see both branches, start a copy with R1 set to 2.
The first two visits take the nonzero branch, yielding 1 and then 0. The
third takes the zero branch. The machine runs forever in both examples.

The viewer's **JZDEC state** preset has 97,454 pieces with the fifty-move
rule. Z1 is the state with key `"0"`. [Machine definition](jzdec_state.json)
