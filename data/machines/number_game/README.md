# Number game

This machine halts for White exactly when White’s number is at least as large as Black’s.

**Chess pieces** · 993,078 without the fifty-move rule, 1,017,789 with it.

White enters a positive number in R1 at state `0`. States `1–2` move it to R2, freeing R1 for Black’s number at `3`. States `4–5` count the two numbers down together. They test Black’s counter first, so a tie or a smaller Black number reaches HALT at `8`. If White’s counter empties first, `6–7` loop forever.

[Machine definition](number_game.json)
