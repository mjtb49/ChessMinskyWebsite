# Tic-tac-toe with a ternary board (Earth)

White and Black take turns entering square numbers on the following board.
The first player to complete a row, column or diagonal wins. An occupied
square or a number outside 1 through 9 loses immediately. A full board
with no winning line gives a draw.

```text
1 2 3
4 5 6
7 8 9
```

## Reading and rebuilding the board's digits

One counter holds all nine squares. Think of its base-three digits as a
stack with square 1 on top. A **pop** reads the remainder on division by 3
and keeps the quotient. A **push** multiplies the counter by 3 and adds
the new digit. Thus pushing digit 2 onto 6 gives 20, and popping 20
returns digit 2 and leaves 6. A digit of zero still represents a square.
The program scans a fixed nine digits so it can recover empty squares
even when the remaining counter is zero.

For example, after White plays 1 and Black plays 4, the board is **55**
(base three `2001`). To see what changing square 2 entails, pop 55 to
read digit 1 and leave 18. Pop 18 to read digit 0 and leave 6. Square 2
is empty. To place White's digit there, push 1 onto 6 and then restore
square 1 by pushing its original 1. The result is **58** (base three
`2011`). The full write routine below uses two scans to preserve the
order of all nine squares.

## How five registers hold the game

The program starts at state `0` with all registers zero. At the start of
each turn, register `"2"` contains the board as a base-three integer. The
lowest ternary digit represents square 1, the next represents square 2,
and square 9 has weight 3⁸. A digit is 0 for empty, 1 for White and 2 for
Black. Register `"0"` takes the input and serves as a counter.
During move selection, register `"1"` holds the square's zero-based index. Registers
`"3"` and `"4"` provide working space for copying and arithmetic.

For example, **1, 4, 2, 5, 3** gives board values **1, 55, 58, 220,
229**. Black's first move adds 2 × 3³ = 54. White's last move adds 3² = 9
and completes the top row.

## Finding a move in the 5,459 states

Each turn has its own copy of the input and board-update code. The nine
input states are a useful way to navigate the numeric labels.

| Turn | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Player | White | Black | White | Black | White | Black | White | Black | White |
| Input state | 1 | 138 | 277 | 414 | 553 | 1533 | 2515 | 3495 | 4477 |

On the first turn, states 2–19 consume the choice and reject out-of-range
values. White must supply a positive integer. Black can enter zero, which
immediately gives White the win. States 20–43 inspect the destination. They copy the board, divide
by three once per preceding square and check the remainder modulo three.
A nonzero remainder means the square is occupied. The write routine scans
the nine digits, inserts the player's digit and restores the digit order.
The later turn blocks repeat this logic. Starting with the fifth turn, a
legal three-in-a-row is possible and the program also tests winning lines.

State **5458** is White's win and the sole halt. State **5457** is a Black
win, and **5456** is a draw. The latter two states increment register
`"0"` forever. For example, **1, 1** reaches 5458 because Black tried to
take White's occupied square. The legal sequence **1, 2, 3, 5, 4, 6, 8,
7, 9** fills the board and reaches 5456.

This five-register source program has no shipped chess preset. The
Andreas version implements the same game with named states and a separate
register for each square.
[Machine definition](tic_tac_toe_earth.json) · [Andreas version](../tic_tac_toe_andreas/README.md) · [Machine catalogue](../README.md)
