# Example Machine 2

This machine uses R3 as a countdown while White adds to R2 and Black can replace R1.

**Chess pieces** · 214,180 without the fifty-move rule, 222,793 with it.

Z2 asks White for a positive addition to R2, the register named by its WHITE instruction. [Input registers](../README.md#input-registers)

Z3 tests R3. If it is empty, Z1 halts. Otherwise Z3 spends one unit and Z4 lets Black set R1 before returning to Z2. In the supplied position R3 starts empty, so only White gets a turn.

[Machine definition](example_machine_2.json)
