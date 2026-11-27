# Tic-tac-toe with one register per square (Andreas)

White plays first. Each player enters the number of an empty square.
Three marks in any row, column or diagonal win. Choosing an occupied
square or a number outside 1 through 9 loses immediately. Filling the
board without a winning line gives a draw.

```text
1 2 3
4 5 6
7 8 9
```

## Reading the 207 states

The eleven registers have names. `IN` holds the player's choice, `T`
counts down the turns, and `W1` through `W9` hold the squares. Each
square starts at 2 (empty). A White mark is 0 and a Black mark is 1.
The entry state is `White plays`, with `IN = 0` and `T = 8`.

1. **Select a square.** Each player's input is consumed one unit at a
   time. The value 1 reaches `plays W1 Part 1` for that player, 2 reaches
   the corresponding W2 state, and so on. Zero or a tenth unit gives the
   opponent the win. White's input instruction itself requires a positive
   number. Black can choose zero.
2. **Place the mark.** The machine tries to decrement the chosen square
   twice. Only an empty square supplies two units. White leaves its value
   at 0. Black puts one unit back to leave it at 1.
3. **Check the eight lines.** Starting at `VC Row One`, the program checks
   three rows, three columns and two diagonals. For example, three zeroes
   in `W1, W2, W3` reach `White Wins`. Three ones reach `Black Wins`.
   Each unsuccessful check restores all the counters it temporarily
   decremented before moving on to the next line.
4. **Pass the turn.** After a move with no winning line, `Turn Timer Test`
   declares a draw if `T` is already zero. Otherwise it decrements `T`.
   The states named `Halving loop` transfer the remainder into `IN`,
   testing parity on the way, and restore it to `T`. An odd remainder
   sends play to Black, an even one to White. This gives nine turns, with
   the win check taking priority even on the ninth.

For example, the inputs **1, 4, 2, 5, 3** mark the top row for White.
The row registers read `(0,0,0)` and the machine halts in `White Wins`.
A Black win and a drawn board reach two distinct states, `Black Wins`
and `Draw`. Each increments `IN` forever. Both outcomes deny White a halt.

This is an eleven-register source program. The chess builder takes three
registers, and the site ships no preset for this encoding. The Earth version
implements the same game using a single number for the board.
[Machine definition](tic_tac_toe_andreas.json) · [Earth version](../tic_tac_toe_earth/README.md) · [Machine catalogue](../README.md)
