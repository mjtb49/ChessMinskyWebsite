# Example Machine 3

This machine uses one countdown to repeat increments of R1 and another to give Black a chance to replace R1.

**Chess pieces** · 450,465 without the fifty-move rule, 465,514 with it.

Z2 increments R1. Z4 spends one unit of R2 to repeat Z2, or goes to Z5 when R2 is empty. Z5 likewise spends one unit of R3 to reach Z6, where Black sets R1 and restarts the loop. Empty R3 leads to HALT at Z1. With all registers initially zero, the machine increments once and halts.

Z3 is a separate White-input entry that adds to R1 and goes to Z4. No state jumps to Z3.

[Machine definition](example_machine_3.json)
