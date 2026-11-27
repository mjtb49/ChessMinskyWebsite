# The ω^ω countdown

Black chooses a nonnegative level `e`. The machine starts with one task at
that level. Finishing a level-zero task takes no further choice. At each
positive-level task, Black chooses a finite number `k` and replaces that
task with `k` tasks one level lower. White wins when the last task is
finished. Black controls how long the countdown lasts.

## Push and pop the pending work

The register `U` holds a stack of bits. Write it in binary with the
**rightmost bit on top**. Pushing a bit puts it at this end. Popping takes
it back off, so the latest task added is the first task processed.

| Stack operation | Example in binary and decimal | Source routine |
| --- | --- | --- |
| Push 0 | `1` (1) becomes `10` (2). | `Push 0 to U` doubles `U`. It transfers two units to `AUX` for each unit taken from `U`, then moves the result back. |
| Push 1 | `10` (2) becomes `101` (5). | `Push 1 to U` does the same doubling and adds one. |
| Pop | From `101` (5), return 1 and leave `10` (2). Pop again to return 0 and leave `1` (1). | `Pop U Main Loop` removes units in pairs. Each pair adds one to `AUX`. The `popped 0` or `popped 1` branch transfers this quotient back into `U`. |

The bits have distinct meanings. A **1** is one task at the current
level. A **0 with older work underneath it** tells the machine to return
one level up. In the example above, popping 0 from `10` uncovers the
older 1. `Popped 0 Test If Game Over` detects this nonempty remainder,
restores the unit it took to test it, and increments the level.

**An empty stack ends the game.** Popping from `U = 0` returns 0 with
quotient 0, and the same test jumps to `White Wins`. The all-zero value
serves as the end marker. Pushing a return marker onto an empty stack
doubles zero to zero. If the children above it finish with no older task
to resume, the machine can halt immediately. The initial value `U = 1`
supplies one actual task.

## Simulate the countdown

| Register | Initial value | Role |
| --- | ---: | --- |
| `IN` | 0 | Black's initial level or next choice of child count. |
| `L` | 0 | Current level. |
| `U` | 1 | Pending work as a binary stack, with the next bit at the low end. |
| `AUX` | 0 | Scratch space for division and multiplication by two. |

The entry state is `Black chooses omega exponent`. Its two `Initialize L`
states transfer Black's first number from `IN` to `L`. When the pop
returns a 1, `Popped 1 Test Exponent` checks the level. A level-zero
task is complete. A positive level is decremented and `Popped 1 Black
Input` requests the number of children. The machine pushes one return
marker, then `DEC IN` calls `Push 1 to U` once for each child. A choice
of zero children therefore leaves just the return marker or the empty
stack.

For a complete run, let Black choose level **2**, then **2** children.
Choose **1** child for the first level-one task and **3** for the second.
The rows show the stack just before each pop, with the top on the right.

| Level `L` | Stack `U` (binary) | What the machine does |
| ---: | --- | --- |
| 2 | `1` | Pop the starting task. Descend to level 1. Push 0 onto the empty stack, then push two 1s. The stack becomes `11`. |
| 1 | `11` | Pop a task, leaving `1`. Descend to level 0. Push 0 then one child, giving `1 → 10 → 101`. |
| 0 | `101` | Pop and finish one leaf task. The stack becomes `10`. |
| 0 | `10` | Pop the return marker and uncover `1`. Restore level 1 for the sibling. |
| 1 | `1` | Pop the sibling. Descend to level 0. Its three children give `0 → 1 → 11 → 111`. |
| 0 | `111` | Finish three leaf tasks, leaving `11`, then `1`, then `0`. |
| 0 | `0` | Pop the end marker. `Popped 0 Test If Game Over` enters `White Wins`. |

## Why the exponent appears

A level-`e` task can be assigned ordinal weight ωᵉ. For positive `e`,
any finite number of level-`e − 1` tasks has smaller combined weight.
A level-zero task simply disappears. Comparing the counts of pending
tasks from the highest level downward gives a strictly decreasing ordinal
at every task replacement. Every choice therefore leads to finite play.
Black can choose any finite starting exponent, and the supremum of the
starting weights is ω^ω.

These weights describe the abstract countdown. The JSON supplies four
registers and the site ships no assembled chess position for it. An exact
game value in chess would also need an analysis of the moves used to
simulate each instruction.
[Machine definition](game_value_omega_to_the_omega.json) · [Machine catalogue](../README.md)
