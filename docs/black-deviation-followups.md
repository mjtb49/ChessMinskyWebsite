# Historical larger standard-audit followups

These runs predate the register-queen separation model. Their queen-inclusive
failures and pending frontiers are preserved historical evidence, not current
local-only search outcomes. See [current results](black-deviation-results.md).
Reproduction needs the recorded historical runtime; current audit entry points
reject queen-inclusive configurations. The extended pipe archive remains frozen.

The [retained followup evidence](../dist/data/black-deviation-followup-audit.json)
records a separate investigation of all 13 non-pipe sources that remained
inconclusive in the standard report. It preserves the collection runtime
`c89197e9ad3dda1f6124eaa7c76313939d93883c792ce3f6a76677fa6a3cbfad`:
criteria version 7, partition version 2, all three register queens and abstract
Black passes. The ordinary standard report keeps its original budgets. The four
archived pipe searches were excluded entirely from these larger followups.

The investigation tested 29 explicitly named arrangements/projections. It raised
the limits from 1,024 to 8,192 expanded states, 20,000 to 80,000 continuation
edges, 25,000 to 100,000 retained frontier states, and 256 to 512 Black turns.
For HALT's two arrival arrangements, exact checkpoints continued through
320,000, 1,280,000 and 5,120,000 edges while the edge limit was the only remaining
cutoff. There were 35 completed attempts including these six resumptions.

| Coverage at each arrangement's final limit | Count |
| --- | ---: |
| Sources / distinct arrangements | 13 / 29 |
| Black turns / abstract passes | 5,879,786 / 30,655 |
| Expanded / merged states | 31,885 / 1,311,203 |
| Inconclusive / failed / completely closed arrangements | 27 / 2 / 0 |
| Pending / omitted frontier states | 949,482 / 0 |

Resumed coverage is cumulative. This table counts each arrangement's final
result once; it does not add earlier checkpoints again. A counterexample stops
its search: the HALT failures retired 3,006 other positions with 12,946 already
enumerated but untested replies. Their zero pending counts are not closure.

All six pending projections were tested for each of gate_bottom_to_top,
INC-bottom and BLACK-middle. Both pending HALT arrival arrangements were tested.
One explicitly recorded pending projection was tested in each other non-pipe
inconclusive source: INC-top/middle, JZDEC-top/middle/bottom,
BLACK-top/bottom, BLACK-input and JZ. Testing one projection does not settle its
other pending projections.

The 27 non-HALT projections still hit the edge limit and retain the finite
exterior-motion limitation. Increasing a numerical budget cannot remove the
latter assumption. The collector already merges newly deployed queen approaches
with identical resulting positions. Extending that equivalence to resident
exterior queens requires preserving their mutual blocking, attacks and future
entry rays; identical immediate threats alone are insufficient.

## The two retained HALT failures

The larger search found two legal witnesses for `halt-king-left-shuffle` under
the collection policy. Both share the following prefix, in local coordinates:

1. Black deploys a register queen `(22,36)→(22,18)`.
2. White follows the HALT priority `(24,16)→(25,15)`.
3. Black's queen captures that state queen on `(25,15)`.
4. White's original pawn `(24,14)` recaptures on `(25,15)`.
5. A second register queen arrives from `(0,-1)` and captures the pawn `(0,24)`.
6. White's non-state queen `(0,25)` captures on `(0,24)`.
7. The third register queen captures that queen on `(0,24)`.
8. White's next queen `(1,25)` recaptures on `(0,24)`.
9. Black pushes `(24,17)→(24,16)`; White's pawn `(25,15)` captures it.

With the king initially on `(25,18)`, Black then plays `(25,18)→(24,17)`.
With the king initially on `(25,19)`, Black first pushes `(24,18)→(24,17)`
and then plays `(25,19)→(24,18)`. The capture-only response policy supplies no
immediate king capture in either case. The final White wait therefore violates
the required two-square king confinement.

Independent regression replay checks every move, all original actor and
confinement invariants, and the exact first failing ply. The first non-state
queen already moves at **ply 6** in both witnesses. These are genuine failures
of the stricter continuing standard audit under its recorded policy; they are
not failures to reach the separate queen-release endpoint. No winning strategy
for the liberated queen army is implemented by this audit.

The manuscript's HALT discussion (Figure 26 and its following paragraph) assumes
that register queens cannot reach this chamber through the assembled one-way
gates. The local standard audit deliberately permits arbitrary exterior queen
approaches. Its failure does not establish that the same approach is reachable
in the assembled machine, and it must not be hidden by changing the endpoint or
calling the unfinished queen-army strategy proved.

A preventive existing-guardian alternative was identified: after the first
arrival, pawn `(21,17)` can capture the register queen on `(22,18)`, preserving
the state queen and its HALT threat. This narrow priority correction is now
implemented, with king and authored captures still first. It removes the two
recorded old-policy paths. It is not a general winning policy for every exterior
HALT attack, and the original failures and collection fingerprint remain retained.

## Further testing of the corrected policy

The [corrected-policy followup evidence](../dist/data/halt-deviation-followup-audit.json)
records the next investigation separately. At the same 5,120,000-edge limit,
both formerly failed arrival arrangements had zero failures but retained
2,365 and 2,372 pending positions. Fresh runs then raised the limits to
32,768 expanded states and 20,480,000 edges. These were restarts, not checkpoint
resumptions. They retained all three register queens, passes and the same exact
invariant checks.

Those two final runs tested **21,347,777 Black turns**, including **13,424
passes**, and found **two further `halt-king-left-shuffle` failures**. They stopped
at their counterexamples, retiring 89 positions with 8,930 already enumerated but
untested replies. Their zero pending counts are not complete closure. The actual
frozen collection runtime is retained as
`27c5bad23f162690c8d0e7219fac9827c2fb870ef0ebe6296bdc3201cf795575`.
Later pure optimizations, scope-description corrections and authored-target
precedence do not change these standalone HALT fixtures; the saved compatibility
record and regressions check both witnesses against the current response policy.
The later two JZ-only release rules are recorded as an additional compatibility
review, preserving both the collection fingerprint and the earlier review.
All seven followup-evidence regressions passed again under that final runtime.

The new mechanism is a blocked king-capture file:

1. Black's first queen arrives on `(22,16)`; White plays `(24,16)→(25,15)`.
2. Black plays `Q(22,16)→(25,16)`; White's guardian pawn `(24,15)` captures it
   on `(25,16)`, blocking the state queen's direct approach to the king.
3. The same second and third queen sacrifices on `(0,24)` again produce the
   first non-state queen move at **ply 6**.
4. Black pushes `(24,17)→(24,16)→(24,15)`, then `(24,18)→(24,17)`.
   White's pawn `(25,16)` captures the latter pawn on `(24,17)`.
5. The king on `(25,19)` moves to `(24,18)`, or the king on `(25,18)` captures
   the White pawn on `(24,17)`. It survives the immediate White wait.

Here the state queen remains alive on `(25,15)` throughout. Independent replay
checks every prescribed White response and proves that the first invariant
failure is the final missed king capture. Replacing the pawn recapture in step 2
with `Q(25,15)×Q(25,16)` is not a forcing repair: Black's original pawn
`(24,17)` can immediately capture that state queen on `(25,16)`.

Thus the deeper attempts did not settle these standard branches positively.
They exposed a remaining limitation of continuing the local capture policy
after queen liberation. These are HALT king-confinement failures, not observed
cross-interior violations. The separate release endpoint was already reached in
every retained HALT failure. No endpoint was moved, no failure was relabelled as
passing, and no subsequent queen-army winning strategy was invented.
