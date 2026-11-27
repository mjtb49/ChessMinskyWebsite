# Halting Game Simulator

White and Black take turns choosing numbers. After each pair of moves,
a program checks the game history. An output of zero ends the game in
White's favor. A positive output carries the history into the next round.
Different encoded programs can check different winning conditions using
the same machine. The JSON gives a particular starting program as well as
the interpreter that runs it. [Machine definition](halting_game_simulator.json)

## One round with the supplied program

The source has 49 named states and eight registers, `S0` through `S7`.
It starts at `White input` with `S1 = S2 = 1` and every other register
zero. All names in this section are from the JSON.

1. White adds a positive integer $w$ to the empty input register `S5`.
   The six states labeled `S2->(S2*2^S5)` consume one unit of `S5` per
   doubling of `S2`. To double, they empty `S2` into `S3` at two units
   per unit and transfer the result back.
2. Black writes a nonnegative integer $b$ into `S5`. The seven states
   labeled `S2->(S2*3^S5)` do the same with three increments per unit.
   If the round began with history value $h$ in `S2`, the interpreter at
   `q1` now sees $h\,2^w3^b$ in `S2`, with `S3 = S5 = 0`.
3. The interpreter uses the positive number in `S1` as its program.
   When it returns to `Victory checker`, the result is in `S0`. Zero
   leads to `White wins`, the unique HALT. For a positive result $v$, the
   same zero-test decrements it. The following states clear `S2`, move
   $v-1$ from `S0` into `S2`, clear `S3` and `S6`, and return to
   `White input`. The program can therefore return $1+h'$ to carry a
   new history value $h'$ into the next round.

**Try $w=1$ and $b=2$.** The initial history 1 becomes 2, then 18.
With program `S1 = 1`, the interpreter first tests the empty `S0` at
`q10`, then selects `q12`, which decrements `S2` to 17. It returns with
`S0 = 0`, so White wins. This also explains every other legal first pair
on the supplied preset. The number in `S2` is always positive when
`q12` tests it, and the first round always halts.

## Inside the interpreter

The states whose names begin with `q` implement an eight-register
universal Minsky machine based on the construction by Gregušová and Korec.
Its instruction word is an integer in `S5`. Here is how to read the
otherwise dense part of the JSON.

| Source states | Effect |
| --- | --- |
| `q1`–`q9` | Consume the instruction word $a$ in groups of four. Each complete group increments `S7`. The remainder selects an operation below. |
| `q10`, `q12`, `q14` | For remainder 0, 1 or 2, respectively, test `S0`, `S2` or `S3`. A positive value is decremented. A zero takes `q19` and increments `S7` once more. |
| `q16`–`q18` | For remainder 3, increment all three data registers `S0`, `S2` and `S3`. |
| `q20` | If `S7` is zero, return to `Victory checker`. Otherwise use its value to select the next instruction. |
| `q21`–`q37` | For program $P$ in `S1` and selector $k$ in `S7`, find the $k$th positive integer $d$ that does **not** divide $P$. Return to `q1` with the next instruction $d-(P\bmod d)$ in `S5`. |

The last loop tries divisors in ascending order. It transfers `S1` to
`S4` and counts its units back into `S1` in groups of size $d$.
At exhaustion, `S6` holds the remainder, and `S5` holds the space left
in the last group. A complete group advances straight to the next trial.
A partial group decrements the selector in `S7`. For example, if $P=1$
and $k=1$, the first trial divides exactly and the second leaves one space.
The next instruction word is 1, selecting the `S2` test at `q12`.
[Gregušová and Korec, *Small universal Minsky machines* (1979)](https://link.springer.com/chapter/10.1007/3-540-09526-8_28)

## From eight registers to three chess registers

The builder expands the source's plain zero tests and decrements into
increments and zero-test/decrements. This gives 54 states. It then compiles
those states into **521 states on three registers**. The chess registers
are R1 for the input `S5`, R2 for temporary arithmetic, and R3 for the
seven other register values, packed as prime exponents.

$$
\mathrm{R3}=2^{S3}\,3^{S2}\,5^{S7}\,7^{S6}\,11^{S0}\,13^{S4}\,17^{S1}.
$$

For example, incrementing `S2` multiplies R3 by 3. A zero-test/decrement
of `S2` tests divisibility by 3. If divisible, it keeps the quotient and
takes the positive branch. Otherwise it restores the original number and
takes the zero branch. The supplied chess registers start at **(0, 0, 51)**
because `S2 = S1 = 1` contributes $3\cdot 17$. [Register compiler](../../../src/construction/minsky-machine.js)
· [Minsky, *Computation: Finite and Infinite Machines*, chapter 14 (1967)](https://cba.mit.edu/events/03.11.ASE/docs/Minsky.pdf)

The manuscript uses a program that recognizes a finite witness for White's
winning condition and otherwise returns the updated history. In the proof,
the history is a power of 5 so the two new move exponents can be recovered
uniquely. The proof also subtracts one from White's positive input to number
her moves from zero. This JSON feeds her positive input directly to the
doubling loop. A checker using the proof's move numbering must interpret
the exponent $w$ as move $w-1$.

To play a different game, one needs its numerical checker program and
initial history. The repository supplies the interpreter and the seed above.
Translating a winning condition stated in ordinary mathematics into its
program number is a separate step. [Manuscript guide](../../../docs/manuscript.md)

## Chess position

| Construction | Pieces |
| --- | ---: |
| With the fifty-move rule (shipped preset) | 2,106,382,126 |
| Without the fifty-move rule | 2,104,710,455 |

Both constructions use fewer than 2.2 billion pieces. Encoding a different
game changes initial register values, represented by the locations of the
register queens. The same instruction blocks serve every encoded game.
[Shipped preset manifest](../../../src/data/positions/game-simulator/manifest.json)
· [Machine catalogue](../README.md)
