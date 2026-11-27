# JZDEC state

This machine demonstrates a conditional decrement that counts R1 down to zero.

**Chess pieces** · 94,115 without the fifty-move rule, 97,454 with it.

Z1 tests R1. If it is positive, Z1 subtracts one. If it is zero, it stays zero. Both branches return to Z1. The supplied register starts at zero, so the machine keeps taking the zero branch.

[Machine definition](jzdec_state.json)
