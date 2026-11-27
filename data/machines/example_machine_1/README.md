# Example Machine 1

This example uses all five instruction types to show how a register test decides whether Black gets another turn.

**Chess pieces** · 290,119 without the fifty-move rule, 301,942 with it.

Z2 increments R3, then Z3 lets White add to R2. The WHITE instruction names R2 explicitly, while Black uses the default input register R1. [Input registers](../README.md#input-registers)

Z4 tests R1. An empty R1 leads to HALT at Z1. A positive R1 is decremented and sends play to Z5, where Black replaces R1 before the loop repeats. All registers start empty, so the supplied run halts after White’s first choice.

[Machine definition](example_machine_1.json)
