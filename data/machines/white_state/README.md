# WHITE state

White chooses how much to **add** to R1 on every visit. The sole state Z1
starts with registers `(0, 0, 0)`. Each choice is a positive integer.
Choosing 3 on the first visit and 2 on the second leaves R1 at 5. In
general R1 holds the sum of White's choices, while R2 and R3 stay at zero.
Each completed input returns to Z1, so the machine runs forever.

The viewer's **WHITE state** preset has 63,368 pieces with the fifty-move
rule. In the JSON, `readwhite` selects register `"0"` (R1) and returns
to state `"0"` (Z1). [Machine definition](white_state.json)
