# Universal Minsky Machine

This three-counter program simulates one step at a time of Neary and Woods's
15-state, two-symbol universal Turing machine, U(15,2). The program and data
to be simulated are encoded on the initial tape. The counter instructions
stay the same for every tape. The supplied position starts on a blank tape
and makes no calls for White or Black input. [Machine definition](universal_minsky_machine.json)

## Push and pop with a single counter

A **stack** stores items so that the last one put in is the first one taken
out. Each item here is a single bit. Write the counter in binary with its
top bit at the **right-hand end**. Pushing a bit appends it on the right.
Popping reads that bit and removes it.

| Operation | Arithmetic | Example |
| --- | --- | --- |
| Push 0 | Double the counter. | `101` (5) becomes `1010` (10). |
| Push 1 | Double it and add 1. | `1010` (10) becomes `10101` (21). |
| Pop | Divide by 2. Return the remainder and keep the quotient. | From 21, return 1 and leave 10. Pop again to return 0 and leave 5. |

The machine implements doubling by taking one unit at a time out of the
counter and putting two into scratch space. It transfers the total back,
adding the extra 1 for a push of 1. For a pop it takes units out **in
pairs**, adding one to scratch space per pair. It transfers this quotient
back and remembers whether a single unit was left over. This needs only
increments and zero-test/decrements.

## Build a tape from two stacks and a head bit

At the start of a simulated Turing step, the three **JSON register names**
have the following meanings. The binary digit 0 represents the paper's
symbol `c` and 1 represents `b`.

| Register | At a Turing-state entry |
| --- | --- |
| `1` | Stack of squares to the **right** of the head. The nearest square is on top. |
| `2` | Stack of squares to the **left** of the head, also nearest square on top. |
| `3` | The scanned bit, either 0 or 1. The program reuses this counter for temporary arithmetic during a step. |

For example, with `b, c, b` immediately to the right of the head, nearest
first, register `1` holds $1 + 0\cdot 2 + 1\cdot 4 = 5$. Beyond the last
1, every square is blank. Popping an empty stack returns 0 and leaves 0,
so the tape can supply as many blank squares as the head visits. Pushing
a blank onto an all-blank side also leaves its value at 0. The chess viewer orders the default input register
first, so its **R1, R2, R3** correspond to JSON **`3`, `1`, `2`** here.

## Simulate a move right, then a move left

At each entry the machine tests the old head bit. Taking that branch
remembers which symbol was read and frees register `3` for scratch space.
The chosen transition specifies which bit to write over the old head
square and which way to move. It **pushes the written bit** onto the side
the head is leaving and **pops the new head bit** from the side it enters.

For a worked example, enter $u_2$ at label `28` with JSON registers
**(right, left, head) = (6, 2, 0)**. The current symbol is `c`.

| Turing step | Push behind the head | Pop ahead of the head | Next entry and registers |
| --- | --- | --- | --- |
| $u_2$ reads `c`, writes `b`, moves **right**. | Labels `29`–`33` push 1 onto the left stack, making $2\times2+1=5$. | Labels `34`–`41` pop the right stack. Six gives quotient 3 and remainder 0. | $u_3$ at `55` with **(3, 5, 0)**. |
| $u_3$ reads `c`, writes `c`, moves **left**. | Labels `56`–`60` push 0 onto the right stack, making $2\times3=6$. | Labels `61`–`68` pop the left stack. Five gives quotient 2 and remainder 1. | $u_7$ at `163` with **(6, 2, 1)**. |

The head is back on its original square. Its bit is now 1 because the
first step wrote `b` there. The write survived the trip in the left stack.

## Find a simulated state

The **393 instructions** labeled `0` through `392` in the JSON comprise
203 increments, 189 zero-test/decrements, and one halt. The following are
the entry labels for the 15 simulated states. Each entry tests register
`3` to select one of the two symbol transitions.

| Turing state | JSON entry labels, in order |
| --- | --- |
| $u_1$ through $u_5$ | `1`, `28`, `55`, `82`, `109` |
| $u_6$ through $u_{10}$ | `136`, `163`, `190`, `217`, `244` |
| $u_{11}$ through $u_{15}$ | `258`, `285`, `312`, `339`, `366` |

The supplied example begins at label `1` with all counters zero. It reads
`c`, writes `c`, moves right and reaches `28` with all counters still zero.
There it reads `c`, writes `b`, moves right and reaches `55` with the JSON
counters **(0, 1, 0)**. The 1 marks the square immediately behind the head.
The unique halting transition occurs at `244` when the scanned bit is 1.
That is the missing transition for $(u_{10}, b)$ in the Turing table. It
goes directly to `0`, the chess machine's HALT instruction.

## Chess position

| Construction | Pieces |
| --- | ---: |
| With the fifty-move rule (shipped preset) | 1,323,165,101 |
| Without the fifty-move rule | 1,321,903,054 |

These are counts for the same 393-state program. Varying the initial tape
poses different halting questions for that program. In the manuscript's
chess simulation, White can force a win exactly when the simulated
computation halts. [Shipped preset manifest](../../../src/data/positions/universal/manifest.json)
· [Machine catalogue](../README.md)

The universal computation requires the initial tape encoding for the
program being simulated. Neary's thesis gives a worked tape encoding
and the complete transition table in §6.2.5, Table 6.2.14. Schroeppel's
construction explains how three counters can represent the tape and head.
[Neary's thesis (2008)](https://tilde.ini.uzh.ch/users/tneary/public_html/tneary_Thesis.pdf)
· [Neary and Woods, *Four Small Universal Turing Machines* (2009)](https://doi.org/10.3233/FI-2009-0036)
· [Schroeppel, MIT AI Memo 257 (1972)](https://hdl.handle.net/1721.1/6202)
