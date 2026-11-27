# Four-state machine

This machine lets Black set R1 and White add to it, then halts with their sum.

**Chess pieces** · 214,180 without the fifty-move rule, 222,793 with it.

Play starts at Z3 with one unit in R3. Its JZDEC spends that unit and goes to Z4 (BLACK), then Z2 (WHITE). Both players use R1. On returning to Z3, R3 is empty and the machine goes to Z1 (HALT). R2 stays at zero.

[Machine definition](four_state_machine.json)
