# Number game

White names a positive integer `w`. Black sees it and names a nonnegative
integer `b`. White wins exactly when `b ≤ w`. Black can always prevent a
White win by choosing `w + 1`.

## How the comparison works

The JSON names the three registers `"0"`, `"1"` and `"2"`. All start at
zero. The program starts in state `0` and has nine states in total.

| States | What they do |
| --- | --- |
| `0` | White adds `w` to register 0. |
| `1–2` | Move one unit at a time from register 0 into register 1. Register 1 now holds `w`. |
| `3` | Black writes `b` into register 0. |
| `4–5` | Try to remove one unit from each register. If register 0 is already empty at state 4, go to `8`. If register 0 had a unit but register 1 is empty at state 5, go to `6`. Otherwise repeat. |
| `6–7` | Increment register 2, decrement it, and repeat forever. |
| `8` | Halt. |

For example, if White names 3 and Black names 3, the pair of counters
falls from `(3,3)` to `(0,0)`. State 4 tests Black's counter first, so
equality gives White the win. If Black names 4, three rounds leave
`(1,0)`. State 4 removes Black's last unit, state 5 finds White's
counter empty, and play enters the loop.

The construction CLI target `number_game` builds a chess position with
993,078 pieces without the fifty-move rule.
[Machine definition](number_game.json) · [Machine catalogue](../README.md)
