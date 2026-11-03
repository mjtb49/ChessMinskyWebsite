# Black deviations and White responses

This guide defines the current local tests of Black deviations against the
programmed White response policy. Exact White response ranks are in
[response order](white-guardian-roles.md#response-order),
[guardian order](white-guardian-roles.md#guardian-order) and
[authored exceptions](white-guardian-exceptions.md#fixed-piece-and-square-rules).
[White deviations](white-deviations.md) covers the opposite question: Black's
responses when White leaves her prescribed route.

## Inspect and experiment

Run `npm run web`, then open:

| Tool | Use |
| --- | --- |
| [Black deviation review](../dist/black-deviation-review.html) | Select the standard or queen-release inventory; inspect coverage, region overlays and retained alternating witnesses. |
| [Black deviation sandbox](../dist/black-deviation-sandbox.html) | Play legal Black moves against automatic White responses, or test explicit conditional setups. |
| [White guardian inspector](../dist/white-guardian-review.html) | Inspect direct and reserve guardians, exclusions, blockers and capture priorities. |

Dropdown counts describe all recorded tests of that type; retained example
counts are shown separately. Options without representative examples are
omitted. An example's occurrence count is not a count of distinct bugs.
[Standard results](black-deviation-results.md) and
[queen-release results](white-queen-release-results.md) contain the saved totals
and remaining limitations.

**Browse tested scenarios** recomputes a page using the report's saved settings
in a cancellable worker. It is new computation, unlike replaying a retained
witness. **Browse configurations** enumerates setups; **Test this page** runs
their bounded continuations. A preview of untested Black replies is not counted
as tested work. Reports with incompatible rule metadata are labelled and cannot
silently supply current-policy evidence.

The sandbox records every actual move, White response, setup relocation and
abstract wait. Undo/Redo restores the whole turn and continuation. A White wait
is a local experiment convention, not a legal chess pass. King capture ends a
branch; the sandbox has no fifty-move draw. The main viewer retains its own
fifty-move rule.

Before the first White response, supplied register queens may be relocated
between empty, physically unguarded exterior or entrance-ray squares. **Edit
exterior setup** restarts the experiment with such placements. Resident queens,
interior squares and finite special entrance thresholds are excluded. Relocation
is a setup assumption, not a legal queen move or proof of assembled reachability.

## Deviation types

| Black action | White response and test obligation |
| --- | --- |
| Register queen enters, captures or sacrifices | Apply the ranked capture policy. A surviving interior queen fails outside the pipe-crossing exception. Keep surviving queens, displaced guardians and spent reserve resources in later states. |
| Local bishop, knight, rook or king moves | Apply the ranked response; check original immobility, actual blue arrival, actual component-edge arrival and any HALT rule. |
| Pawn pushes or captures | Apply an available prescribed capture. Otherwise continue the pawn with every other attacker; being unrecaptured or blocked alone is not failure. Blue arrival and edge arrival have the distinct rules below. |
| Designated original gate-guard pawn makes its recorded quiet push | Record the deferred state-queen obligation. The changed gate remains part of the search; deferral exempts no invariant or geometric check. |
| Black disrupts an active queen release | Recheck the actual position, apply higher-priority captures, then resume or replan. A saved White sequence cannot be played through a changed blocker. |
| Black captures White's king | Terminal failure under the site's king-capture rules. White capturing Black's king is separately terminal success. |

Ordinary components use at most three register queens total; resident queens
consume this budget. HALT State Top also uses three. Transition components use
no register queens. Single-piece templates are excluded. Horizontal WHITE-input
fixtures include their entrance, both connector tiles and exit, with all those
pieces active.

JZ tests cover two conditions: both critical pawns present or both absent.
Each variant retains the authored queen and bishop arrangement and records
missing pawns as a conditional setup, without inventing a preceding capture
history. A different piece already occupying a critical square is preserved.
The standard inventory has 16 JZ arrangements; the release inventory has 58
phases, covering all 29 authored state-queen stops in those two conditions.

## State-queen release and moved bishop guards

The release layer follows the state queen and original guardians until the
**first actual move of a different White queen**, including a guardian queen's
capture. Geometric mobility alone is not an endpoint. Original identity is
tracked through moves and captures; a replacement cannot inherit it. Black-king
capture is a separate terminal outcome. Subsequent queen-army play is outside
this test.

The exact ordering of captures, newly freed queen moves, authored continuations
and replanning is in
[release continuation order](white-guardian-roles.md#release-continuation-order).
The main viewer, sandbox and release audit share this response policy. A remote
guardian capture can open a wall-queen move, and an original guardian may supply
a shorter two-move clearance; each proposed move is rechecked on the actual board.

A `candidateWhiteSequence` is a White-only plan. It is checked for move
legality but is neither an alternating witness nor a certificate against Black
replies. The bounded release search supplies the alternating evidence. Planning
can conservatively reject candidates that expose a possible future entrance or
outside move, while honoring the named original-actor blue exemptions; this is
distinct from the actual-arrival failure criteria below.
A policy with no supported continuation is reported explicitly.

Authored WHITE input requires a player choice. Both post-choice phases are
tested separately; the audit does not choose a branch on the player's behalf.
An exit needing another component, or a position needing a Black tempo outside
the supplied fixture, requires context. Neither is a fabricated local pass.

## Regions and square labels

Coordinates are zero-based component-local `(x,y)`: x increases rightward and y
upward. A component of width W and height H occupies
`0 <= x <= W-1, 0 <= y <= H-1`. Joined fixtures translate each component's
coordinates; each original Black piece keeps its own original rectangle.
The search rim and camera viewport do not redefine that rectangle.

| Display | Meaning |
| --- | --- |
| Orange: **Interior criterion** | Geometric state-queen chamber used for surviving register-queen tests and interior setup enumeration. |
| Blue: **Entrance rays / squares** | Union of finite authored entrance corridors/thresholds and semi-infinite external vertical entry rays. |
| Green: **Allowed transit** | Authored free register-queen diagonal through Pipe-L/Pipe-R crossings; it is not a new blue entrance. |
| Rose fill/outline: **Stationary pawn** | A White pawn forbidden to move or capture by an authored exception; this mark is independent of region colors. |
| Purple circle: **Reported survivor** | The piece highlighted by the selected witness; this is evidence annotation, not a region. |
| Exterior / unclassified coordinate label | Exterior lies outside the declared chamber; missing or inconsistent route metadata remains uncertain. No shading is not evidence of safety. |

Interior is computed from authored queen stops and ports by repeated one-square
queen reachability, with original White walls fixed and Black pieces treated as
capturable. Entry corridors and open boundary-connected exterior cut off this
traversal. Thus orange denotes geometry, not safe movement or eventual victory.
Changing a current blocker does not redraw the original region definition.

An external vertical pipe produces a semi-infinite blue ray. Its inward endpoint
is normally the first White piece, including that square; a pipe with no White
cap spans the local rectangle. Internal gate-to-gate connections are interior.
Finite diagonal/horizontal port corridors and special thresholds supply the
remaining blue squares. All supplied joined-component blue regions participate,
with their offsets; absent neighboring geometry is not presumed known.

| Authored square or threshold | Current interpretation |
| --- | --- |
| All four transition entrances: `x=22, y<=10` | Incoming blue ray. Q1 `(22,11)` and the original/return bishop square `(22,15)` are internal gate squares. |
| Transition entrances: `(13,24)` | Mandatory available White capture of a Black bishop or pawn, even defended; includes White pawn `(12,23)`. This target exception does not redefine the blue region. |
| Transition entrances: White pawn `(23,12)` | Stationary pawn; distinct from the mandatory capture target above. |
| JZ: `(28,49)`, `(74,49)` | Finite blue entrance thresholds. JA `(26,51)`, JB `(76,51)` and approaches `(27,50)`, `(75,50)` lie on the exterior side. The classification is unchanged when JA/JB are absent. |
| Black input: `(31,44)`, and `x=35, 49<=y<=79` | Finite blue thresholds. The outward side is exterior; reachable inward squares on the left remain interior. |

## Failure criteria

The audits check setup and every actual Black and White ply, including terminal
moves. **Checks immediately after Black occur before White can recapture.**
A later return, blocker or capture cannot erase an earlier failure.

| Criterion | Exact rule |
| --- | --- |
| Original Black immobility | Each surviving Black non-pawn that had zero legal moves in the original construction must retain zero legal moves. One newly available move already fails. Setup changes cannot redefine this baseline; actor identity is retained. The original HALT rook has the exception below. |
| Defended gate-bishop capture | White cannot capture an authored gate bishop defended after the proposed capture, including discovered recaptures. The transition-entrance `(13,24)` exception applies. Rejected proposed moves are labelled unplayed. |
| Local non-pawn on blue | Actual arrival fails immediately after Black, except for the original Crossing rook `(22,23)` and original Bishop Lock bishop `(5,9)`. An available but unplayed move onto blue is allowed. |
| Local pawn on blue | Original pawns of all four Pipe-L/Pipe-R variants, with or without leaks, are exempt. Any pawn originally belonging to BLACK Input is blue-exempt on `(35,78)`; its original pawn `(35,80)` is additionally exempt on `(35,79)`. Every other pawn arrival on blue requires immediate White capture; another move or a wait fails. |
| Original component edge | Non-pawns actually moving onto or beyond any original rectangle edge fail immediately after Black. Pawns fail only on arrival at or beyond the original top/bottom edges; lateral arrivals are allowed. These rules retain original ownership across joined-component seams. Merely having an edge move is allowed. |
| Register queen in orange | A register queen surviving the prescribed White reply in the interior fails, except inside the four pipe crossings where such entries remain continuations. Blue, green transit and exterior survival remain under investigation. |
| HALT king | The original king may shuttle between `(25,19)` and `(25,18)`. A move elsewhere is allowed only if White immediately captures it. |
| HALT rook | The original rook may move within `(25,20)` / `(25,19)`. Its other available moves alone are allowed; an actual departure fails, even if later captured or returned. |
| White king captured | The branch ends with Black's win. |

All Black queens are register resources and are exempt from the blue and
component-edge criteria; the separate interior-queen rule still applies.
The Crossing rook and Bishop Lock bishop exemptions apply only to blue; their
original-component edges still constrain them. Pipe pawns remain subject to the
top/bottom rule. Exemptions follow original identities and original component
sources, including translated joined fixtures; replacement pieces do not inherit
them. BLACK Input's exemption on `(35,79)` is identity-specific; its exemption on
`(35,78)` applies to any pawn owned by that component. Neither extends to
`(35,77)`. Its geometric exemption does not remove the authored White capture
priority: when an eligible guardian can capture a Black pawn on `(35,78)`,
White does so before continuing the release or taking an optional queen endpoint.
White's blue-pawn capture grace cannot repair a top/bottom arrival.

An untouched original piece already on a forbidden edge is allowed. Moving along
that forbidden edge fails; moving strictly inward is allowed. An explicit setup
relocating an original interior actor onto/beyond its forbidden edge is invalid
setup, not an invented played move. A pawn's lateral position alone is allowed.
Missing original ownership, identity or required adjoining path geometry is an
explicit context obligation.

For example, a bishop on `(23,12)` may have a future move to the component edge
at `(43,32)`. White pawn `(24,11)` may capture it on `(23,12)` first.
The possible edge move is not failure; actually playing it is.

The blue and component-edge requirements apply to deviation audits, interior
setup inventory and the Black-deviation sandbox. They are not additional chess
restrictions in the main viewer. The main viewer checks original immobility,
identity and authored capture rules, while allowing legal manual moves and
programmed recaptures to inspect positions.

## Test types and outcomes

| Test type | Coverage and success meaning |
| --- | --- |
| Standard inventory | All eligible local arrangements; initial local Black moves and incoming reserve-queen rays, followed by bounded interleavings. White uses guardian captures and the authored HALT continuation; an absent immediate reply is an explicit abstract wait. This does not certify queen liberation. |
| Queen-release inventory | Authored state-queen phases and conditional variants; programmed White play against all legal local Black replies at expanded states, ending at an actual non-state queen move or king capture. Each phase assumes a preceding noninterfering Black tempo. |
| Interior setup inventory | Every empty geometric interior square paired with the supplied Black arrangement, also each enabled legal single earlier gate-guard push. Counts initial attacks, original invariants and confinement; does not expand every continuation. |
| Sandbox page probes | Bounded release tests for the explicitly selected configurations, with recorded Quick/Standard limits. |
| Assembled pawn checks | Initially legal isolated unrecaptured pawn moves at representative placements in bundled small machines, with actual neighboring geometry. No extra queens or arbitrary later arrangements. |
| Assembled boundary checks | Finite boundary probes and retained witnesses replayed in selected assembled placements or an explicit connected corridor. Following one surviving actor is not a proof over every interleaving. |
| Regression and evidence replay | Verify implementation behavior, legality, identities, original checks and the declared criteria of saved actual witnesses. Passing tests do not establish an infinite-board strategy. |

Setup attack-safe/attacked counts and original-invariant valid/invalid counts
overlap. Confinement **valid**, **violation** and **context required** are exclusive
and sum to the setup total. Do not add these different inventories together.
A valid setup is not a successful release. Arbitrary multiple earlier deviations
and reachability of conditional setups remain outside this inventory.

| Outcome | Interpretation |
| --- | --- |
| Failure / counterexample | A concrete branch violates a stated criterion against the fixed White policy. It does not show that every White strategy loses. |
| Defended | The moved attacker was captured, or White captured the Black king. Capturing one attacker does not close all other branches. |
| Continued | No failure yet; surviving pieces and released pawns remain searchable. |
| Deferred | A designated guard push postpones the state-queen obligation without removing later search. |
| Successful endpoint | An actual first non-state White queen move, or separately a Black-king capture. One endpoint does not settle all replies. |
| Bounded no counterexample | The finite model closed without failure under its declared scope and limits; not a proof of the complete assembled game. |
| Inconclusive | Resource/planning limit, cycle or unresolved region classification leaves work open. |
| Unsupported policy | No supported safe programmed White continuation was found. |
| Choice required | Authored WHITE input awaits a player decision. |
| Context required | Supplied geometry, ownership or external-turn context is insufficient. |
| Expected exclusion | No applicable authored state-queen phase or standalone test obligation; not a tested success. |

Unresolved totals include inconclusive, unsupported-policy, choice and context
stops plus pending frontiers. Completed endpoints, tested Black moves and
retained examples are different counters. A White-only preview or an untested
pending reply contributes no tested outcome.

## Finishing short continuations

Exact transpositions preserve occupancy, original identities, pawn ownership,
spent queen resources and the remaining release obligation. Only supplied
reserve-queen serial IDs are interchangeable; original residents are distinct.
A shorter route reopens a state when it supplies more remaining ply allowance.
Complete continuation certificates are reused only after every legal successor
obligation resolves and the certificate fits the remaining horizon. Negative
outcomes never become successful closures.

Short finishing searches still enumerate Black replies and consume the same
edge budget. Forced pawn scheduling retains every real push and White response.
Validated setups permit reusing unchanged original actors; touched actors still
follow complete history. These accelerations remove repeated work, not rules or
legal branches. Candidate-generation retries use 256, 1024 and 4096 nodes only
for eligible unresolved openings; missing context and authored choices are not
budget problems.

Default standard limits per arrangement are 1,024 continuation states, 20,000
continuation edges, 256 plies and a 25,000-position frontier. The initial candidate
list is tested separately. Default release limits per phase are 32 expanded
states, 256 Black replies, 24 plies and 64 initial planning nodes. Saved phase
overrides and report settings are authoritative. Both searches are finite;
exterior deployments and the two-square enumeration rim do not cover arbitrary
outside play or establish global reachability.

With `--stop-after-counterexample`, a concrete failure settles the phase's
all-replies claim. Remaining continuation positions are explicitly retired:
`counterexampleStops`, `retiredPositionsAfterCounterexample` and
`knownRepliesAfterCounterexample` record this. They are not tests or passes;
zero pending after retirement does not mean `searchComplete`.
The standard audit still tests all initial candidates in a valid arrangement
before retiring continuations.

Independent components can run with `--workers 1` through `--workers 16`;
budgets and deterministic report ordering remain the same. Release
`--phase-checkpoints` reuse completed phase calculations only with identical
runtime, geometry and options, including their unresolved outcomes. They do not
resume an arbitrary frontier with new limits. Collectors reject publication if
the runtime fingerprint changes during a run.

## Commands and implementation

Run from the repository root:

```powershell
npm test
npm run audit:black -- --workers 3
npm run audit:release -- --workers 3 --phase-checkpoints .tmp/release-phases
npm run audit:black:check
npm run audit:release:check
npm run audit:black:report
npm run audit:assembled
npm run audit:boundaries
```

Use `--stop-after-counterexample` on either collector when settling failed
phases is sufficient. Unfiltered refresh/check commands retain saved options
unless overridden. Source-filtered diagnostics do not replace the full report.
`audit:black:report` renders saved JSON without running probes. Consult the
[overview](overview.md) for build/data refresh and platform test commands.

The main implementations are `dist/white-strategy.js` (captures),
`dist/white-queen-release.js` (candidate planning),
`dist/white-continuation.js` (response integration),
`dist/black-deviation-regions.js` (regions),
`dist/release-invariants.js` (original identity/immobility and gate captures),
`dist/black-component-confinement.js` (blue and original-edge checks), and
the standard/release audit modules. Current counts belong in the linked results
documents rather than this rule guide.

## Extended pipe-crossing runs

> **Preserved archive; explicit user request required for another extended run.**
> The author trusts Pipe-L/Pipe-R, with and without leaks, under the White
> recapture policy and designated their extended audit a one-off investigation.
> Do not rerun, resume, deepen or reproduce that search unless the user explicitly
> requests extended pipe-crossing testing. This includes `--deep-pipes --check`,
> saved `resumeCommand` values, equivalent large-budget filtered searches and
> automated extended-report probe paging. General testing, bug-fix or evidence-
> refresh requests do not authorize it.

Preserve `dist/data/black-deviation-deep-audit.json`, its bounded-search labels
and any local checkpoints. Its pending/inconclusive frontiers are archive
limitations, not a backlog. The archive is retained evidence under its recorded
rules, not a current-rule certification. If code changes affect it, state the
limitation without recomputing it. Reading summaries, replaying retained
witnesses, ordinary regressions, standard-budget audits and rendering saved
reports remain allowed.
