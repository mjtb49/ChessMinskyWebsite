# White guardian exceptions

The executable list is [white-guardian-exceptions.js](../dist/white-guardian-exceptions.js).
Each entry names an exact component, local coordinate, expected piece kind,
restriction, and reason. Generic capture roles consult this list when they are
compiled. It applies to the live White strategy, sandbox, inspector, and audit;
it does not change chess move legality for a human playing either side.

| Components | White piece | Restriction | Reason and source |
| --- | --- | --- | --- |
| Transition Entrance-R and -L, both with and without White Input | Pawn `(23,12)` | Never captures, even when a geometric capture is available. | The pawn stays in place to keep Black's local pawns contained. Author instruction of 2026-10-30. |
| Crossing | Pawns `(20,22)` and `(24,22)` | Never capture, including captures of a deviating crossing rook. | Author clarification of 2026-10-30. These coordinates refer to Crossing, not the transition entrances. |
| 50-Move-Rule Gate-START | Queen `(4,26)` | Excluded from fixed guardian captures. | This is the mobile state queen used by the manuscript's main line. |

The live viewer also excludes the tracked state queen and outside clock pawn
using their position-manifest identities. Explicit `stateQueenOrigins` template
annotations have the same exclusion. The tracked state queen may still make
the separate terminal capture of Black's king; this is not an ordinary wall
guardian response. The stationary-pawn rule has no such exception.

The guardian inspector's **Excluded actors** filter shows these pieces and the
reason they supply no capture-policy coverage. A stationary pawn remains an
occupied square and a blocker. Disabling its captures does not remove it or
allow other pieces to pass through it. Its physical chess attacks still exist;
the White strategy deliberately does not use them.

Add future authored exceptions here and in the executable list, with a focused
regression that checks both the forbidden response and unaffected nearby guards.
