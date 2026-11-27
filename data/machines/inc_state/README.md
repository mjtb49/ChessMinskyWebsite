# INC state

This one-state machine counts upward forever. It starts in Z1 with all three
registers at zero. Each visit adds one to R1 and returns to Z1. After
`n` visits the registers are `(n, 0, 0)`. Neither player supplies input.

The viewer's **INC state** preset shows how one register increment is
implemented on the board. It has 62,604 pieces with the fifty-move rule.
The single state in the JSON has key `"0"`. [Machine definition](inc_state.json)
