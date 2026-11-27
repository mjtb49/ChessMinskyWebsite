# Machine catalogue

These programs accompany Appendix A of the manuscript, *Open Source Repository*. Each has a JSON definition and a guide to its states. The four-state machine is a short example of both players entering numbers before HALT.

## Instructions and small positions

| Machine | What to follow |
| --- | --- |
| [INC state](inc_state/README.md) | One counter increases forever. |
| [JZDEC state](jzdec_state/README.md) | A countdown returns to the same test on both branches. |
| [WHITE state](white_state/README.md) | White repeatedly adds a positive input. |
| [BLACK state](black_state/README.md) | Black repeatedly replaces a register's value. |
| [Four-state machine](four_state_machine/README.md) | Black sets R1, then White adds to it before the countdown reaches HALT. |
| [Example Machine 1](example_machine_1/README.md) | White adds to one counter, while a test on another decides whether Black gets a turn. |
| [Example Machine 2](example_machine_2/README.md) | White adds to R2. The countdown starts empty, so Black gets no turn in the supplied position. |
| [Example Machine 3](example_machine_3/README.md) | R2 counts increments, and R3 counts Black inputs. The White input state has no incoming jump. |

## Number and board games

| Machine | What determines the outcome |
| --- | --- |
| [Number game](number_game/README.md) | White's number must be at least Black's for the machine to halt. |
| [Collatz conjecture true](collatz_true/README.md) | Black chooses a starting number. White wins if its Collatz sequence reaches 1. |
| [Collatz conjecture false](collatz_false/README.md) | White proposes a counterexample. Black chooses how many terms to check for 1. |
| [Tic-tac-toe, Andreas](tic_tac_toe_andreas/README.md) | Each board square has its own register. |
| [Tic-tac-toe, Earth](tic_tac_toe_earth/README.md) | A single integer stores the board using nine ternary digits. |
| [Game value ω to the ω](game_value_omega_to_the_omega/README.md) | Black chooses how many smaller tasks replace a task at the next level up. |

## Universal constructions

| Machine | What it simulates |
| --- | --- |
| [Universal Minsky Machine](universal_minsky_machine/README.md) | A three-register simulation of a 15-state, two-symbol universal Turing machine. |
| [Halting Game Simulator](halting_game_simulator/README.md) | An eight-register interpreter tests the move history for a finite witness of a White win. |

## Reading a definition

`start` names the initial JSON state. The chessboard labels states Z1, Z2, … in physical order. **INC** adds one. **JZDEC** takes its first exit on zero, or subtracts one and takes its second exit. **HALT** wins for White.

## Input registers

`defaultInputRegister` selects by name which source register becomes **R1** on the chessboard, wherever it appears in the JSON register list. Its name is `"0"` in the four-state machine and `"S5"` in the Halting Game Simulator. A **BLACK** instruction gives only the next state. It replaces the contents of R1 with the nonnegative integer Black chooses.

A **WHITE** instruction names its target register and adds the positive integer White chooses to the value already there. The manuscript uses R1 for this operation. Here WHITE can write to any directly represented register. Example Machines 1 and 2 both add White’s number to R2 while Black writes to R1.

## Simulating many registers with three

For a program with more than three registers, the compiler keeps the input in **R1**, uses **R2** as a scratchpad and stores the remaining counters in **R3**. Give each of those counters its own prime $p_i$. If its value is $a_i$, its contribution to R3 is $p_i^{a_i}$. Unique prime factorization guarantees that their product determines every counter exactly. For example, $12=2^2\cdot3$ encodes values 2 and 1 for the counters assigned 2 and 3. A missing prime means its counter is zero. When every packed counter is zero, the product is 1.

- **INC on the counter for $p$.** Multiply the product by $p$. For each unit removed from R3, add $p$ units to R2, then transfer the result back. This raises just the exponent of $p$ by one.
- **JZDEC on that counter.** Remove units from R3 in groups of $p$. R2 counts the complete groups, and the state that encounters zero records the remainder. If division is exact, transfer the quotient from R2 to R3. This removes one factor of $p$ and takes the positive branch. Otherwise the exponent was zero. Restore R3 by adding $p$ for each group in R2 and adding back the remainder, then take the zero branch. Both branches leave R2 empty.

Appendix B of the manuscript, *Minsky Machine Algorithms*, gives the scratchpad construction explicitly. Proposition B1 uses repeated doubling or tripling to turn $(a,b,0)$ into $(0,2^a b,0)$ or $(0,3^a b,0)$. The compiler uses the same transfer method to multiply by each counter’s prime. [Manuscript guide](../../docs/manuscript.md#reference-to-code-map) · [Register compiler](../../src/construction/minsky-machine.js) · [Minsky, *Computation: Finite and Infinite Machines*, §14.1](https://cba.mit.edu/events/03.11.ASE/docs/Minsky.pdf)
