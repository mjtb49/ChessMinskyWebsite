# White queen release evidence

Current strict-policy snapshot, **2026-10-31**. Open the
[Black deviation review](../dist/black-deviation-review.html), choose **White queen
release continuations**, and filter by failure or inconclusive. The interface
shows representative histories and the exact number of internal outcomes each
represents. It does not claim that every future branch has been explored.

## Construction rules and the withdrawn repair

An originally immobile Black non-pawn must have **zero legal moves after every
ply**, including captures of adjacent White pieces. Original identities survive
movement and replacement; a setup cannot redefine a protected piece as already
mobile. White must never capture a defended gate bishop, with any White piece.
Defense is measured after the hypothetical capture, including discovered rays.
An earlier violation cannot be repaired by a later block or recapture.

The previous transition-exit bishop-block proposal was wrong and is withdrawn.
The root error was earlier: White played `P(19,11)×B(18,12)` while Black's pawn
on `(19,13)` defended the gate bishop. The new policy refuses that capture.
Regressions for both mirrored exits follow an alternative legal release to an
actual first non-state-queen move, and reject the old history at its first
forbidden capture.

These screenshots remain only as **rejected historical evidence**, not an
accepted repair:

![Rejected historical continuation and rook escape](images/exit_previous_unsafe.png)

![Withdrawn bishop-block proposal](images/exit_corrected_block.png)

The later [state-queen recapture](images/exit_state_queen_recapture.png) and
[wall-queen endpoint](images/exit_wall_queen_endpoint.png) belong to the same
invalid history. Reaching a queen endpoint does not erase the earlier violation.

## Saved coverage

| Measure | Count |
| --- | ---: |
| Component rows | 52 |
| Authored phases and conditional crossing entries | 342 |
| Actual local Black replies examined | 1,128,961 |
| Immediate Black replies tested / total | 10,464 / 10,464 |
| Branches reaching an actual first non-state queen move | 943,175 |
| Recorded failures | 7 |
| Pending continuation positions | 34,718 |
| Other unresolved branch stops | 3,468 |
| Exact-state transposition reuses | 84,050 |
| Distinct continuation positions reached | 94,310 |
| Closed short-tail searches | 37,382 |
| Retained representative records | 759 |
| White-only candidate sequences | 160 |

Endpoint counts are encountered branches, not independent proofs. Component
statuses: **29 inconclusive**, **1 failure**, **20 context-required**, **2 bounded-no-counterexample**.
Components without a main-line state-queen stop are expected context exclusions;
their classification is not an implementation defect. A route that leaves an
isolated component still requires its actual adjoining geometry.

There are **38,186 unresolved internal outcomes**:

| Reason | Count |
| --- | ---: |
| pending-frontier | 34,718 |
| component-context-required | 572 |
| external-black-turn-required | 1,478 |
| release-planning-limit | 76 |
| unsupported-white-continuation | 1,169 |
| authored-white-choice-required | 2 |
| adjoining-context-required | 171 |

These count encountered obligations, not distinct bugs. Pending positions have
untested replies or descendants; an unsupported response means that this policy
has not supplied a continuation. Neither means that no White strategy exists.
External-turn requirements cannot be closed by inventing a chess pass.

Recorded failures by component:

| Component | Failures |
| --- | ---: |
| state_caps/halt_state_top.txt | 7 |

HALT has no exception to the stronger invariant. Its legal king shuffle
`K(25,19) → (25,18)` gives the originally immobile rook on `(25,20)` a move
to `(25,19)`. The review records this as failure, including setup phases that
already contain the shuffle. A later king capture does not turn it into a pass.

The seven HALT failure outcomes comprise three invalid setups, one Black king
departure, and three tested White king-capture branches whose final board exposes
that rook. Those last three are terminal under the viewer's king-capture ending;
they fail the stronger **geometric immobility invariant**, with no terminal
exception applied. They do not claim that Black can play after the game ends.

![Main viewer detects the HALT rook's first available move](images/halt_immobility_failure.png)

## INC and search limits

The first INC State Top phases now have these saved results:

| Phase | Black replies | Endpoints | Failures | Pending | Other unresolved |
| --- | ---: | ---: | ---: | ---: | ---: |
| release-0 | 65,536 | 59,677 | 0 | 910 | 0 |
| release-1 | 32,768 | 30,342 | 0 | 510 | 20 |
| release-2 | 32,768 | 31,226 | 0 | 377 | 0 |

The planner retains already-cleared critical squares, prefers shorter clearance
suffixes, and checks that queen evasions preserve the blockade at an opened
entrance. An unsafe evasion now stops explicitly instead of abandoning that
defense. The BLACK-input state-queen sacrifice carries a checked guardian
recapture and pawn-clearance continuation; it does not authorize a defended
gate-bishop capture.

Remaining planning stops are not all short display cutoffs. Examples include a
new guard-pawn advance blocking the queen's return diagonal after an undefended
bishop capture, and an attacked state queen whose evasion would abandon an
entrance blockade. Some other stops require pieces beyond the isolated fixture.
These remain explicit limitations; increasing only the Black-reply budget
cannot supply a missing White plan or adjoining geometry.

Closure candidates use adaptive Black-reply limits of **512, 2,048 and 8,192**,
with 128 plies and 64 White planning nodes. Completed and already-running
8,192-reply phases were preserved. Later large phases whose component's earlier
searches still had growing frontiers receive an explicit **2,048-reply cap**;
their pending work is retained in the counts, not silently treated as covered.
The first three INC phases retain their larger selected limits. Each phase
records its actual limits and extensions. The ordinary four
conditional pipe fixtures keep their standard 512-reply, 48-ply budget. The
archived extended crossing investigation was not rerun.

Exact transposition keys preserve original actors, pawn ownership, remaining
release moves and clearance history. Short-tail proofs are cached only after
every legal local Black reply closes successfully; incomplete cursors and
cycles cannot establish success. Tail work shares the same recorded search
budget. The scheduler periodically serves shallow pending positions to avoid
spending the entire budget in one opening subtree. These optimizations do not
omit independent-looking Black moves: geometric distance alone does not prove
that two gate pockets are independent.

## Interior setups and presentation

The finite inventory contains **336,030 configurations**:
**335,845 satisfy the initial immobility check** and
**185 violate it**. Separately,
194,333 have no immediate local attack on the placed state
queen and 141,697 do. These are initial-position checks,
not completed continuation proofs: all 336,030 interior setups are marked
unexpanded in this inventory. The 342 authored phases above have separate
continuation searches. Arbitrary combinations of earlier deviations
and every exterior register-queen placement are outside this finite inventory.

The GUI retains representatives for ease of use. The JSON stores exact outcome
counts, `occurrences` and `reasonCounts`; `allUnresolved` and
`allPendingPositions` are false. A displayed pending position can reconstruct
its legal replies for inspection without running a search or increasing tested
coverage. White-only candidate sequences are labelled separately from actual
alternating-move witnesses.

## Validation and runtime

The full implementation suite passed **952/952 tests** with
`npm test -- --test-concurrency=2`. The saved evidence regression replays all
retained setups, every actual ply and candidate sequences under the strict
invariants; it verifies actual endpoints and representative pending-reply
cursors. Passing tests include tests that correctly identify construction
failures; they do not imply that the construction has no counterexamples.

After the final artifacts were assembled, all 54 evidence, reviewer and report
checks passed again. The release JSON reproduces byte-for-byte from 342 exact
current phase checkpoints, with zero Black replies recomputed. Strict replay
checks cover 759 representatives, 279 retained certified endpoints, 160
candidate sequences and 4,692 reconstructed untested replies. Reconstructing
those replies validates the inspection controls; it does not test their outcomes.

The refreshed standard capture review contains **3,108,823
Black probes**, **22,734 failures**, and
**3 invalid initial arrangements** included in
that failure count but excluded from probe counts. See
[its generated results](black-deviation-results.md). Full generator verification
passes the Python-reference hashes and billion-piece count-only builds. The
56 assembled boundary checks also pass.

Actual Chrome checks cover the worker-backed BLACK-input continuation through
the first non-state queen, plus a manual HALT violation with automatic White
replies off and Undo. Desktop 1440px and mobile 390px views have no horizontal
overflow or JavaScript errors. The main viewer fetches no audit JSON. Its live
invariant checks examine changed neighborhoods of the sparse board, not all
generated pieces. The release report (8.67 MB) loads only in the review page.

The extended version-2 crossing archive remains historical: it predates both
strict rules and was neither rerun nor relabelled as current evidence.

Regenerate or verify current release evidence with `npm run audit:release` and
`npm run audit:release:check`. These are bounded audits, not a complete proof of
the infinite-board strategy. The saved per-phase options preserve the limits
used for this snapshot.
