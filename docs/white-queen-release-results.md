# White queen release results

Current snapshot: **2026-11-04**. Select **White queen release continuations** in
the [reviewer](../dist/black-deviation-review.html). For the policy itself, use
[White response priorities](white-guardian-roles.md), [square exceptions](white-guardian-exceptions.md),
and the [regions, criteria and test guide](black-deviations.md).

## What this audit establishes

Each phase follows programmed White responses against legal local Black moves
in the supplied fixture. A branch ends at the **first actual move by a queen
other than the state queen**, or at a terminal king capture. Original-actor,
capture and confinement checks apply throughout the actual prefix. Possible
blue or edge targets alone do not fail the actual-arrival tests. The original
transition Crossing rook and Bishop Lock bishop are exempt from blue entry;
pawns in all four pipe crossings are also exempt. BLACK Input additionally
permits its original pawn from (35,80) on (35,79), and local pawns on (35,78).
White prioritizes an available guardian capture on (35,78); (35,79) has no
mandatory capture priority. Other blue pawn arrivals require immediate White
capture. Pawn edge failures concern top/bottom only;
other local non-pawns retain all four edge checks.

The search does not cover arbitrary later register-queen deployments or every
surrounding machine position. White-only candidate sequences are previews;
they are not alternating-move proofs. Missing geometry or an external Black
turn is explicit context, and no legal chess pass is invented.

## Recorded coverage

| Measure | Count |
| --- | --- |
| Components / release phases | 52 / 371 |
| Actual local Black replies examined | 1,222,923 |
| Immediate Black replies tested / available | 12,367 / 12,367 |
| Branches reaching a first non-state queen move | 1,047,797 |
| Separate terminal Black-king captures | 18 |
| Failures | 0 |
| Pending continuation positions | 35,819 |
| Other unresolved branch stops | 2,268 |
| Exact-state transposition reuses | 73,470 |
| Completed short-tail searches | 37,573 |
| Completed-proof cache closures | 6 |
| Shorter-history state reopenings | 2 |
| White planning retries / rescued replies | 170 / 101 |
| Phases stopped after a counterexample | 0 |
| Untested queued positions retired after a counterexample | 0 |
| Retained histories / candidate previews | 794 / 176 |

Counts describe encountered branches, not independent proofs. A real
counterexample refutes its phase's all-replies claim. Its remaining queue can
then be retired, but retired work is neither tested nor passed; that phase's
search-complete flag remains false. Dropdown totals include all recorded
outcomes, while playback retains representative histories.

| Component result | Components |
| --- | --- |
| inconclusive | 21 |
| bounded-no-counterexample | 3 |
| context-required | 28 |

20 components have no separate authored
release phase and are expected context exclusions, not passed tests.

| Release-phase result | Phases |
| --- | --- |
| Contains inconclusive outcomes | 274 |
| Context or choice only | 87 |
| Resolved within the finite fixture | 10 |

The phase categories are exclusive: a failure takes precedence, then an
inconclusive outcome, then a context or input-choice obligation. A phase with
inconclusive outcomes may also contain context stops and successful branches.

| Recorded branch outcome | Occurrences |
| --- | --- |
| choice-required | 2 |
| context-required | 2,253 |
| defended | 18 |
| endpoint | 1,047,797 |
| inconclusive | 35,832 |

Branch outcomes include terminal stops and untested pending positions. They
are not a partition of the Black-reply count: a single branch may contain
several examined moves, and a pending position has untested replies.

| Unresolved reason | Encountered obligations |
| --- | --- |
| adjoining-context-required | 174 |
| authored-white-choice-required | 2 |
| component-context-required | 588 |
| external-black-turn-required | 1,491 |
| pending-frontier | 35,819 |
| release-planning-limit | 13 |

No failure was found in the examined release branches. Unfinished and context-dependent branches remain separate.

## Transition Exit recapture

When Black's gate bishop captures the White pawn on (13,15), the available
original White bishop on (14,16) recaptures it before the state queen considers
a detour to capture a different bishop. This leaves the bishop on (13,15)
blocking the original Black pawn on (13,16).

The concrete right-arrival prefix is exhaustively continued through **149
local Black moves**, reaching **87 non-state queen endpoints** and **6 positions
requiring an external Black tempo**. No local branch remains pending or violates
a criterion, and the original pawn never moves from (13,16). The regression
also covers the opposite arrival and both WHITE-input variants. External tempos
remain explicit context, not invented chess passes. See
[the executable recapture regression](../test/transition-exit-bishop-recapture.js).

## JZ coverage

The standard inventory has **16 JZ arrangements**. The release inventory tests
every authored JZ phase in both critical-pawn configurations:

| Critical-pawn configuration | Phases | Black replies | Pending |
| --- | --- | --- | --- |
| intact | 29 | 92,160 | 2,713 |
| both absent | 29 | 92,160 | 2,713 |

Absent pawns are explicit setup conditions, not assertions about an earlier
capture sequence. Each variant inherits its corresponding intact phase budget.

A concrete guardian-clearance continuation is fully checked from its supplied
prefix in both intact and both-absent JZ. After a guardian pawn vacates (53,42),
White can play B(52,41) to (53,42), then Q(51,40) to (52,41). If Black instead
pushes P(53,43) to (53,42), the prescribed R(53,41) capture takes priority and
frees the adjacent queen. Each diagnostic covers **59 immediate Black replies,
2,911 Black edges and 2,860 queen endpoints**, with no pending branch within
two Black turns. This is a bounded proof from that concrete prefix, not every
possible pocket configuration.

Reproduce these current diagnostics with:

```powershell
node tools/analyze-jz-guardian-clearance.js
node tools/analyze-jz-guardian-clearance.js --phase release-20 --output .tmp/jz-intact-clearance.json
node tools/analyze-jz-release-pockets.js
```

## Remaining work and search limits

**The goal of eliminating all inconclusive results was not achieved.** There
are **35,832 inconclusive release outcomes**, including
**35,819 pending positions**. The separate standard audit
retains **1,675,694 pending positions** and
**104,085 states omitted at limits**. Missing context,
unsupported responses and authored input choices are different obligations;
none is counted as a successful proof.

The collection uses the saved phase-specific budgets and balanced scheduling
of short plans and shallow positions. General release phases allow 128 plies.
The first three INC-top phases have the larger recorded budgets shown here:

| Phase | Black replies | Endpoints | Failures | Pending | Other unresolved |
| --- | --- | --- | --- | --- | --- |
| release-0 | 65,536 | 60,734 | 0 | 781 | 0 |
| release-1 | 32,768 | 30,604 | 0 | 473 | 17 |
| release-2 | 32,768 | 31,226 | 0 | 377 | 0 |

Every phase records its effective limits and budget extensions. Ordinary
conditional pipe fixtures retain 512 replies and 48 plies. The preserved
extended pipe archive was not rerun.

Exact transpositions, shorter-history reopening, completed-proof caching and
selective identity replay avoid repeated work without dropping legal branches.
Concrete White planning failures are retried at 64, 256, 1,024 and 4,096 nodes.
Cycles, incomplete reply lists and resource cutoffs cannot prove eventual
queen release.

The 13 remaining planning-limit stops occur in these phases. Each reached the
4,096-node planning limit after retries at 256 and 1,024; no failed move or
confinement violation was demonstrated. They need a supported White
continuation or a justified search reduction, not a successful-outcome label.

| Component | Phase | Planning-limit stops |
| --- | --- | --- |
| transitions/transition_exit_r_with_white_input.txt | release-1 | 1 |
| transitions/diagonal_turn_r.txt | release-1 | 3 |
| transitions/diagonal_turn_r.txt | release-2 | 3 |
| transitions/diagonal_merger_r.txt | release-1 | 3 |
| transitions/diagonal_merger_r.txt | release-2 | 3 |

The pocket diagnostic identifies seven bishop/guard-pawn domains, but has not
proved they can be combined independently. A guardian recapture can release
another Black pawn, as at (53,43), and changes White's defenses against later
register queens. Confining Black pieces does not alone prove that these White
responses remain interchangeable. All joint actor placements and subsequent
guardian changes still need justification; no unproved pocket reduction is
used to close the saved frontiers.

## Interior setup inventory

This separate inventory places the state queen on each enumerated empty
interior square. It checks initial conditions, not that an assembled game can
reach the setup or that White can complete a release.

| Setup check | Count |
| --- | --- |
| Total / unexpanded continuations | 256,414 / 256,414 |
| No immediate attack on the queen / attacked | 148,957 / 107,457 |
| Original immobility and identity valid / invalid | 256,414 / 0 |
| Confinement valid / invalid / context required | 256,414 / 0 / 0 |

These are separate checks. A safe initial square is not a release pass.
Potential targets do not invalidate a setup; an actual original-actor
relocation is distinguished from an untouched piece that originally occupied
an edge. The sandbox's setup browsing and continuation testing remain separate.

## Validation

**All 1,127 implementation and saved-evidence tests passed**, with no failures
or skipped tests: 1,059 implementation tests and 68 fresh-report tests. They
check move legality, original identities, capture priorities, actual-arrival
timing, pawn recapture deadlines, queen endpoints and full counter accounting.
The release replay checks all 794 retained histories and 176 White-only previews;
it reconstructs 5,742 untested legal replies without counting them as tested
continuations. All 5,760 checked dropdown options contain representatives and
display their full recorded totals.

Generator verification passes all six reference hashes and both large
count-only builds (1,323,165,101 and 2,106,382,126 pieces). Guardian validation
passes 59,168 roles across 56 templates. The separate assembled diagnostics
pass 66 initial pawn cases and 56 boundary cases. These checks validate the
implementation and the stated finite fixtures; they do not resolve the
unfinished searches above or certify every continuation. See the
[standard results](black-deviation-results.md) and the [test commands](overview.md).
