# Tic-tac-toe with one register per square (Andreas)

This machine plays tic-tac-toe by keeping a separate counter for each square and halts exactly when White wins.

The squares are numbered 1–9, left to right from the top row. Counters `W1` through `W9` hold 2 for empty, 0 for White or 1 for Black. The three-register encoding keeps `IN` in R1 and packs these nine counters together with the turn counter `T` in R3. [Simulating many registers with three](../README.md#simulating-many-registers-with-three)

- **Choose and mark.** `White plays` and `Black plays` read a square into `IN`. The `plays W…` states try to decrement its counter twice. Only an empty square allows both decrements. White leaves zero and Black puts one back. An occupied square or an out-of-range choice loses immediately.
- **Check the board.** The `VC` states test each row, column and diagonal for three matching marks, restoring the counters after each unsuccessful test. `Turn Timer Test` and `Halving loop` use the remaining turn count to choose the next player or declare a draw after nine moves.
- **End the game.** `White Wins` halts. `Black Wins` and `Draw` loop forever.

[Machine definition](tic_tac_toe_andreas.json)
