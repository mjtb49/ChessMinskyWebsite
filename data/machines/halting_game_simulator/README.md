# Halting Game Simulator

This machine simulates any effectively open game by checking after each pair of moves whether White has won.

**Chess pieces** · 2,104,710,455 without the fifty-move rule, 2,106,382,126 with it.

## One round of Theorem 1

In the proof of Theorem 1 (pp. 68–70), a game is specified by a computable test for a finite history that witnesses a White win. If the test never finds such a witness, play continues forever. [Manuscript guide](../../../docs/manuscript.md) · [Machine definition](halting_game_simulator.json)

1. **Collect two moves.** If White names $w$ and Black names $b$, the input states read each number into `S5`. Their loops double `S2` $w$ times and triple it $b$ times. Starting from the history $5^h$, the result is $2^w 3^b 5^h$. Its prime factors identify both moves and the previous history. White’s positive input $w$ represents move $w-1$ in the paper. Black’s input $b$ can be zero.
2. **Run the checker.** The `q` states implement Gregušová and Korec’s eight-register universal Minsky machine. The surrounding states use it as a black box. They supply the program in `S1` and its argument in `S2`, and read its result from `S0` when it returns. [Gregušová and Korec (1979)](https://link.springer.com/chapter/10.1007/3-540-09526-8_28) · [Illustrated interpreter](https://esolangs.org/wiki/Gregu%C5%A1ov%C3%A1-Korec_universal_Minsky_machine)
3. **Halt or continue.** If the result is zero, `Victory checker` enters `White wins` (HALT). Otherwise the program has returned $1+5^{h'}$ for the updated history. `Victory checker` subtracts one, and the cleanup states copy $5^{h'}$ into `S2` before returning to `White input`.

The supplied starting values are **dummy values**. With `S1 = S2 = 1` and all other registers zero, White wins after the first pair of moves. Other games use different initial values for the checker and history and the same instruction blocks.

## The three chess registers

R1 holds the input register `S5`. R2 is scratch space. R3 packs the other seven registers, `S3, S2, S7, S6, S0, S4, S1`, as exponents of the primes 2, 3, 5, 7, 11, 13 and 17 in that order. This gives 521 chess-machine states. [Simulating many registers with three](../README.md#simulating-many-registers-with-three)
