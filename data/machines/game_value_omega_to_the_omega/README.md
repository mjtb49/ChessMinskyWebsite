# The ω^ω countdown

White wins when the countdown ends, and Black can delay it by replacing tasks with smaller ones.

**Chess pieces** · 232,526,123 without the fifty-move rule, 233,067,012 with it.

Think of each task as a fish. Black chooses the starting bucket for a single fish. The machine removes one fish at a time from the **leftmost nonempty bucket**. A fish from bucket 0 disappears. After a removal from any other bucket, Black puts any finite number of fish, including zero, into its immediate left neighbor. White wins when all buckets are empty. In Hamkins’s original game either player may select any bucket and replenish any earlier buckets. Whoever takes the last fish wins. [Joel David Hamkins, *Buckets of fish!*](https://jdh.hamkins.org/buckets-of-fish/)

## Why the value is ω^ω

Count one step per fish removed. One fish in bucket 1 lets Black leave any finite number of fish in bucket 0. Each takes one more step, so the delay is finite but unbounded, giving value $\omega$. One fish in bucket 2 lets Black demand any finite number of these $\omega$ delays in succession, giving $\omega^2$.

In general, add $\omega^e$ for each fish at level $e$, from highest level to lowest. This sum gives the rank of the remaining countdown. The empty position has rank zero. Otherwise, take the rank after each possible removal, add one for that step, and take the supremum over those choices.

Removing a level-zero fish lowers the sum by exactly one. If the lowest occupied level is $e>0$, write the sum as $\beta+\omega^e$, where $\beta$ accounts for the other fish. Black can leave $\beta+\omega^{e-1}k$ for any finite $k$. Every option is smaller, so every play ends. As $k$ grows, those options approach $\beta+\omega^e$, so the bound is sharp. Black can open at any finite level, giving $\sup_{e<\omega}\omega^e=\omega^\omega$.

Counting only Black’s input choices also gives opening rank $\omega^\omega$. A level-zero fish requires no choice, level 1 requires one, and each higher level can repeat the preceding level arbitrarily often. The manuscript counts individual White moves in chess. A winning chess position with White to move has a successor value, since the first White move adds one.

## How the states implement the countdown

`Initialize L` transfers Black’s opening choice from `IN` to the level register `L`. The binary stack `U` starts with one task bit (1). **Push** appends bit $b$ by computing $2U+b$. **Pop** counts pairs in `AUX`, keeps the quotient in `U` and returns the remainder bit.

On popping a 1, `Popped 1 Test Exponent` finishes a level-zero task immediately. At higher levels the machine descends, reads Black’s choice, pushes a return marker (0), then pushes one task bit per child. On popping a 0, it resumes the previous level if work remains or enters `White Wins` if the stack is empty. [Machine definition](game_value_omega_to_the_omega.json) · [How the four source registers fit in three chess registers](../README.md#simulating-many-registers-with-three)
