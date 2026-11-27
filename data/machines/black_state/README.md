# BLACK state

This machine lets Black replace R1 with a number of their choice on every turn.

**Chess pieces** · 43,544 without the fifty-move rule, 45,131 with it.

The sole state, Z1, reads a nonnegative integer into R1 and returns to Z1. Each choice overwrites the last. R2 and R3 stay at zero and the machine runs forever.

[Machine definition](black_state.json)
