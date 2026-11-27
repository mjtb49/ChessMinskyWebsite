# Tic-tac-toe with a ternary board (Earth)

This machine plays tic-tac-toe using the base-three digits of one counter as its board and halts exactly when White wins.

Register `"2"` stores the nine squares. Its least significant digit is the top-left square, followed by the others in row order. A digit is 0 for empty, 1 for White or 2 for Black. **Pop** reads the remainder on division by three and keeps the quotient. **Push** multiplies by three and adds a digit.

- **Choose and mark.** Each turn has its own input and update states. State `1` reads White’s first choice and state `138` reads Black’s first. On the first turn, states `2–19` check the square number and `20–43` check occupancy. An invalid choice loses immediately. For a legal choice, the write routine pops the digits, replaces the chosen digit and pushes them back into board order.
- **Check and finish.** From the fifth turn, the machine checks whether the mover has completed a row, column or diagonal. State `5458` halts for a White win. A Black win (`5457`) or a full-board draw (`5456`) loops forever.

The source uses five registers. Its three-register encoding keeps input register `"0"` in R1 and packs registers `"1"` through `"4"`, including the ternary board, in R3. [Simulating many registers with three](../README.md#simulating-many-registers-with-three)

[Machine definition](tic_tac_toe_earth.json)
