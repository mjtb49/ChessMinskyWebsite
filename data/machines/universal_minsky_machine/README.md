# Universal Minsky Machine

This three-register machine simulates the Neary–Woods universal Turing machine U(15,2), so White can force a win exactly when the program encoded on the tape halts on its input.

**Chess pieces** · 1,321,903,054 without the fifty-move rule, 1,323,165,101 with it.

## How the tape moves

The preset starts in $u_1$ on a blank tape. JSON registers `1` and `2` hold the tape to the **right** and **left** of the head as binary stacks. The nearest square is the least significant bit. Register `3` holds the scanned bit, with 0 for blank `c` and 1 for `b`. In the chess viewer these three registers appear as R2, R3 and R1, respectively. [Machine definition](universal_minsky_machine.json)

To **push** bit $w$ onto a stack $S$, replace $S$ by $2S+w$. To **pop**, take $S\bmod 2$ as the new head bit and leave $\lfloor S/2\rfloor$ in the stack. Popping an empty stack reads a blank. A right move pushes the written bit onto the left stack and pops the right stack. A left move reverses the roles. [Minsky, *Computation: Finite and Infinite Machines*, §10.1](https://www.scss.tcd.ie/Martin.Emms/2062/PossReading/finite_and_infinite_machines_minsky.pdf) · [Schroeppel, MIT AI Memo 257](https://hdl.handle.net/1721.1/6202)

## One table entry in Minsky instructions

In $u_2$, reading `c` means **write `b`, move right, enter $u_3$**. Take JSON registers **(right, left, head) = (7, 2, 0)**.

| JSON states | What they do |
| --- | --- |
| `28` | Test the head bit. Zero selects the `c` branch at `29`. |
| `29–33` | Push 1 onto the left stack. States `29–31` count it down, adding two units to scratch register `3` per unit. States `32–33` transfer the total back and add one. The left stack becomes 5. |
| `34–41` | Pop the right stack. States `34–36` remove pairs, counting each in register `3`. Seven leaves an odd unit, so `37–39` return the quotient 3 to the right stack and set the head bit to 1. An even count uses `40–41` and leaves the head bit 0. |
| `55` | Enter $u_3$ with **(3, 5, 1)**. The `b` just written is now immediately left of the head. |

## The transition table

Each entry gives the symbol to write, the direction to move and the next Turing state. The JSON column locates each row in the 393-state Minsky program. The sole missing transition in the Turing table, $u_{10}$ reading `b`, goes directly to JSON state `0` (HALT). [Neary, thesis, §6.2.5, Table 6.2.14](https://tilde.ini.uzh.ch/users/tneary/public_html/tneary_Thesis.pdf#page=108) · [Neary and Woods, *Four Small Universal Turing Machines*](https://doi.org/10.3233/FI-2009-0036)

| Turing state | JSON entry | Read `c` | Read `b` |
| --- | ---: | --- | --- |
| $u_1$ | 1 | c R 2 | b R 1 |
| $u_2$ | 28 | **b R 3** | b R 1 |
| $u_3$ | 55 | c L 7 | c L 5 |
| $u_4$ | 82 | c L 6 | b L 5 |
| $u_5$ | 109 | b R 1 | b L 4 |
| $u_6$ | 136 | b L 4 | b L 4 |
| $u_7$ | 163 | c L 8 | b L 7 |
| $u_8$ | 190 | b L 9 | b L 7 |
| $u_9$ | 217 | c R 1 | b L 10 |
| $u_{10}$ | 244 | b L 11 | HALT |
| $u_{11}$ | 258 | c R 12 | b R 14 |
| $u_{12}$ | 285 | c R 13 | b R 12 |
| $u_{13}$ | 312 | c L 2 | b R 12 |
| $u_{14}$ | 339 | c L 3 | c R 15 |
| $u_{15}$ | 366 | c R 14 | b R 14 |
