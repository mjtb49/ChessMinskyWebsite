# White wins if the Collatz conjecture is false

White names a possible counterexample to the Collatz conjecture, and Black names how many terms of its sequence to check for 1.

**Chess pieces** · 3,317,494 without the fifty-move rule, 3,371,159 with it.

At `13`, White names a positive integer $w$ in R1. States `16–17` transfer it to R3, freeing R1 for Black’s number at `0`. State `5` adds one to R3. The sequence starts at $w+1$, so White can name every candidate from 2 upwards.

States `1–3` remove pairs from R3 and count them in R2. For an even term $n=2q$, `4–5` copy the pair count $q$ back to R3. For an odd term $n=2q+1>1$, `7–11` start R3 at two and add three for each pair. This gives $3q+2=(3n+1)/2$, so one iteration includes the division by two after an odd Collatz step.

State `14` decrements R1 before checking each term of this accelerated sequence, including the starting term. If R1 is already zero, White wins at HALT (`12`). If the machine finds 1 among the terms Black asked it to check, `6` sends it into the endless loop at `15`. Thus White has a winning strategy exactly if a counterexample exists.

[Machine definition](collatz_false.json)
