# White wins if the Collatz conjecture is true

Black names a positive starting number, and White wins exactly when its Collatz sequence reaches 1.

**Chess pieces** · 1,747,449 without the fifty-move rule, 1,785,016 with it.

State `0` lets Black name a nonnegative integer. State `5` adds one, so every positive starting number is possible. States `1–3` then count down R1 two at a time, adding one to R2 for every complete pair. R2 now holds the quotient $q$, and the state that encountered zero tells the machine whether $n=2q$ or $n=2q+1$.

- **Even.** States `4–5` move $q$ back to R1. The next value is $n/2$.
- **Odd.** If $q=0$, the value was 1 and state `6` goes to HALT at `12`. Otherwise `7–11` put two into R1, then add three for each of the $q$ pairs. This gives $3q+2=(3n+1)/2$, combining the odd Collatz step with the following division by two.

The machine repeats the same test on the new value. White can therefore win against every choice by Black exactly if the Collatz conjecture holds.

[Machine definition](collatz_true.json)
