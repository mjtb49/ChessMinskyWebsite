# Historical queen-inclusive release investigation

This is the preserved 2026-11-04 investigation **before register queens were
removed from automated deviation searches**. Its policy descriptions and
remaining frontiers are historical, not current rules or current test results.
See [current release results](white-queen-release-results.md) and
[exposed squares](exposed-squares.md). The older partial refresh limitations and
failed witnesses below remain part of the investigation record.

# White queen release results

Partition model and review: **2026-11-04**. Release continuations are analyzed
separately for disjoint interiors, with explicit abstract Black passes. The
recorded projected baseline and previous joint snapshot are distinguished
below. Select **White queen release continuations** in
the [reviewer](../dist/black-deviation-review.html). For the policy itself, use
[White response priorities](white-guardian-roles.md), [square exceptions](white-guardian-exceptions.md),
and the [regions, criteria and test guide](black-deviations.md).

Deeper collection **ended at the author's request**. The complete projected
baseline is preserved from before the final HALT/JZ policy repairs. The
[separate follow-up](../dist/data/white-queen-release-deeper-followup.json)
records every completed deeper result, all **117 original pending IDs**, and
all **336 JZ variants not refreshed** under the corrected policy. No search is
still running, and no unfinished job is counted as completed evidence.

## What this audit establishes

The production audit now expands each authored phase into a separate variant
for each interior. A variant follows programmed White responses against the
original Black actors assigned to that area, every supplied register queen,
and any actor without a known area. Black actors assigned to other interiors
cannot initiate moves in that projection; White still acts on the full board
and can capture or alter those pieces. Black may also make an **abstract pass**, representing a move
in another interior or component; it changes no local piece and is recorded
separately from an actual chess move. A branch ends at the **first actual move by a queen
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

The distinct-interior criterion checks both actual travel and available moves.
An original local Black actor from area X must have **no legal target in
another area Y whenever Black is to move**, including the supplied setup and
after every White reply. Actual crossings and occupancy are checked after
every ply and remain failures after later capture or return. A potential
second consecutive Black move is not tested before White has its prescribed
recapture opportunity. Register queens are exempt. The checker examines the full position,
including actors outside the currently active projection; filtering the reply
list cannot hide a crossing. Area ownership follows original identity.

The search does not cover arbitrary later register-queen deployments or every
surrounding machine position. White-only candidate sequences are previews;
they are not alternating-move proofs. Missing adjoining geometry and authored
WHITE-input choices remain explicit obligations. An abstract Black pass supplies
the declared local tempo assumption; it does not supply missing board geometry.

These are **projected variants**, not an equivalence certificate for arbitrary
joint play. A guardian capture can change a wall, release another pawn, or alter
the response to a later register queen. Successful projections and spatial
confinement alone do not prove that all those White responses can be combined
in every interleaving. Joint mode remains available, and the old joint
frontiers are not relabelled as completed by a projected result.

## Partition and pilot validation

All **56 templates** now have a disjoint partition covering their existing
interior squares, with **88 areas** in total. The four single-piece templates
are excluded from the **52-component audit inventory**. Templates without an
interior have no artificial area. Each authored local gate bishop has one
area; the sole shared gate area contains JZ's two dual-gate bishops. JZ has
six areas in total. BLACK Input additionally splits its former fourth area at
**y <= 67 / y >= 68**, retaining the lower area's ID and adding upper
interior 7. That upper pocket has no authored gate bishop; its local Black
actors and all register queens still receive their own projected analysis.
The review tools color the areas separately.

The first pilot was `state_blocks/gate_bottom_to_top.txt`. Its 194 interior
squares divide into two sets of 97: the lower area has **y <= 21**, and the
upper area has **y >= 22**. The lower bishop's authored endpoints are
(14,17)/(18,13); the upper bishop's are (16,32)/(12,28). All original local
Black actors, including wall pawns, retain the corresponding original-side
assignment. The connector boundary does not make an unplayed bishop move legal.

Across the repository, **523 authored standard and release setups** were
checked with no cross-area target violation and no missing area owner in a
component with an interior. All **72 authored earlier gate-guard pushes**
preserve the pawn's area. Regression tests also check that removing a White
wall detects a newly available crossing by a Black actor that never moved,
and that capture or replacement cannot erase an original actor's violation.

The pilot's eight authored phases produced sixteen projected variants.
At limits of 2,048 general states, 20,000 Black turns and 40 plies per variant,
the collection examined **27,460 Black turns**, including **4,342 abstract
passes**, reached **8,672 queen endpoints**, and retained **zero failures and
zero pending positions**. Four stops require adjoining component geometry.
No cross-area legal target appeared in an examined prefix.

The separate joint pilot kept both interiors' actors active. With a
1,024-state / 20,000-turn / 32-ply budget per phase, it examined **140,000 Black
turns** without a failure or cross-area target, but retained **5,338 pending
positions** and four context stops. The projected result is therefore useful
finite evidence and a substantial reduction in the local search, not closure
of that joint frontier or a proof of arbitrary later queen-army play.

The authored two-gate Transition Exit cut assigns **every interior square
with x < 22 to interior 1**, and **every square with x > 22 to interior 2**.
The x = 22 entrance remains blue; no interior square is discarded. This applies
to `transition_exit.txt`, `transition_exit_with_white_input.txt`, and the
matching two-gate `transition_exit_r_with_white_input.txt`. The cut preserves
the original quiet bishop domains and keeps each gate's pawn captures and
advances on its own side. It replaces the earlier allocation of squares exposed
after a hypothetical bishop capture followed by another Black move: correct
White recapture must be considered between those moves. Actual crossings
remain forbidden after every ply. All 21 authored phases of these three
templates, comprising 42 projected variants, were checked with the existing
White chooser: **36,015 Black turns, 8,737 passes, zero failures and zero pending
positions**, with 12 adjoining-component obligations.

The normal and START clock components now color the right bishop's complete
bounded quiet chamber as **interior 3**, including the bishop at (30,18) and
nearby reachable squares. The interior mask is extended to include that chamber;
it is no longer merely uncolored ownership metadata. Its capture-exposed
targets after B(24,24)xP(23,23), including (22,24), (21,25), (20,26) and (22,22),
remain in the same area. Both placements retain disjoint quiet chambers and
consistent ownership on their shared geometry; entrance squares remain blue.

## Guardian choice repaired during the projected audit

The new search found an actual policy failure in INC-top `release-8`, rather
than only exhausting a search budget. After the invading gate bishop reaches
(149,20), the former response P(150,19)xB(149,20) appears safe immediately.
Black can then play P(150,20)-(150,19), freeing the originally immobile bishop
at (151,21). There is no White pawn at (148,19), so a different pawn capture
cannot repair this position. The ten-ply counterexample is preserved in
[the regression](../test/white-release-guardian-safety.js).

During an active release, an optional non-queen guardian capture now also
checks every immediate local Black reply, including actors in other areas
and supplied register queens, for a newly mobile original immobile actor.
If such a reply exists, White declines that capture and tries the remaining
release responses. This changes White's choice; it neither removes Black
replies from the audit nor weakens the original immobility criterion.

From the exact eight-ply prefix of this failure, the existing continuation
starts P(147,21)-(147,22), retaining the blocking pawn at (150,19). Its active
area search completed with **149 positions, 346 Black turns** (149 passes),
**121 queen endpoints**, and no failure, stop, pending position or cycle.
A separate joint check examined **50,000 Black turns** without a failure or
unsupported stop, but left **13,280 pending positions**. These diagnostics
validate the repair from that supplied prefix; they do not assert closure of
the joint phase or replace the full report.

BLACK-input `release-16` exposed a different obstruction: after the state queen
reaches (27,48), P(30,43)xQ(31,44) puts the guardian pawn on the queen's next
authored destination. The exact supported response now prefers
Q(27,48)xQ(31,44), when that is the actual next route move and passes the
existing safety checks. The guardian pawn stays in place and White can resume
the route to (31,33). The source, squares, pieces and inactive-release condition
are explicit; unrelated captures retain their previous priority. At the
original 8,192-turn budget in each of the seven new areas, this phase has no
criterion failure or unsupported response, but still has **433 pending
positions**. A six-area diagnostic with 32,768 turns per area likewise failed
to close its frontier; larger-budget investigations remain separate evidence,
not a reason to label pending positions successful.

## Diagonal turn and merger planning diagnostics

Increasing the right diagonal turn's White planning budget to **16,384** and
then **65,536** nodes did not settle its six planning stops in either
`release-1` or `release-2`. Both runs retained the full local Black replies,
abstract passes and invariant checks, with 8,192 general positions, 8,192
Black turns and 128 plies available per phase. At either larger planning
budget, phase 1 examined 2,569 Black turns (963 passes) and reached 894 queen
endpoints; phase 2 examined 1,615 turns (475 passes) and reached 731 endpoints.
Neither had a failure or pending Black frontier. Phase 1 also retained one
adjoining-context stop.

The retained interruption has White's queen on (22,12), attacked by a bishop
on (19,15). All six immediately safe queen evasions give up the guard on
(24,10). Black can then capture the White pawn there, obtaining the legal
entrance target (29,15), without an available prescribed guardian or state
queen recapture. The planner therefore rejects those evasions under its
existing clearance-defense check. This explains an unsupported continuation;
it is not a proof that every earlier White choice fails.

A separate diagnostic changes the earlier sidestep after Qx(24,10) to
**Q(24,10)-(26,12)** and keeps the pawn-clearance suffix. It validates each
replacement's complete White candidate sequence and then explores all actual
local Black replies and passes. At the original 64-node planning budget with
retries through 4,096, this conditional policy gives:

| Component | Phase | Black turns / passes | Queen endpoints | Remaining stops |
| --- | --- | --- | --- | --- |
| Right diagonal turn | release-1 | 1,338 / 343 | 508 | 1 adjoining-context stop |
| Right diagonal turn | release-2 | 1,049 / 253 | 460 | None |
| Right diagonal merger | release-1 | 1,338 / 343 | 499 | 1 adjoining-context stop |
| Right diagonal merger | release-2 | 1,049 / 253 | 452 | None |

All four diagnostics have zero failures, pending positions and planning
stops. The production chooser now uses this preference only in the two named
components, when it would otherwise offer the exact quiet state-queen move
(24,10)-(22,12). It rechecks the preferred move and every remaining White
move with the existing release and clearance-defense checks; any rejection
keeps the original response. The first non-state queen endpoint remains
unchanged. This is a checked local choice, not a proof of later queen-army
play or of missing adjoining geometry. No construction geometry changed.

## Recorded projected coverage

The completed partition-version-2 baseline contains **371 authored base phases**
expanded into **1,661 interior variants**. These counts come from the saved
[compact JSON publication](../dist/data/white-queen-release-audit.json).
Its exact full input is preserved locally with its original hash; the upstream
publication keeps all counts and representative examples, as explained in
[audit storage](audit-storage.md). This baseline predates the final HALT/JZ
repairs. Completed deeper
investigations are recorded separately in the follow-up; they do not turn this
older baseline into a complete current-policy rerun.

| Measure | Count |
| --- | --- |
| Components / authored phases / projected variants | 52 / 371 / 1,661 |
| Black turns examined | 2,796,972 |
| Actual chess moves / abstract Black passes | 2,488,994 / 307,978 |
| Immediate Black replies tested / available | 16,473 / 16,473 |
| Branches reaching a first non-state queen move | 1,463,718 |
| Separate terminal Black-king captures | 31 |
| Criterion failures | 0 |
| Pending continuation positions | 14,359 |
| Other unresolved branch stops | 26,468 |
| White planning-limit / unsupported-response stops | 0 / 0 |
| Retained histories / White-only candidate previews | 1,979 / 782 |

Counts describe encountered branches, not independent proofs. One branch can
contain several Black turns; a pending position still has untested replies.
The reviewer retains representative histories rather than every examined move.
An actual counterexample refutes its phase's all-replies claim; an untested
queue retired after such a failure is neither tested nor passed. No phase in
this baseline stopped after a counterexample.

| Result category | Authored phases | Projected variants |
| --- | --- | --- |
| Resolved within the finite fixture | 175 | 1,171 |
| Context or authored choice required | 133 | 373 |
| Contains a pending frontier | 63 | 117 |

These categories are exclusive: failure takes precedence, then inconclusive,
then context or choice. An inconclusive phase may also contain successful
endpoints and context stops. At component level, 2 are inconclusive, 3 have a
bounded-no-counterexample result and 47 require context. Twenty components
have no separate authored release phase; their context exclusions are not
passed release tests.

For comparison, the previous joint snapshot had 274 inconclusive authored
phases, 87 context/choice phases and 10 resolved phases. Of its 274 inconclusive
phases, 147 are resolved in the new projected model, 64 now have only context
or choice obligations, and 63 remain inconclusive. Eighteen former context
phases are now resolved. The count of inconclusive phases has therefore fallen
substantially, but this is a comparison of different declared models: it does
not close the old arbitrary-interleaving frontier.

The baseline report combines nine sources rerun after the final authored
partition corrections with unchanged evidence retained for 43 sources.
Source inputs, regions, original ownership and scoped policy dependencies were
checked; the retained source rows were not rerun. The JSON's
`evidenceRefresh` preserves both runtime fingerprints, source request hashes
and exact retained-row hashes. The extended pipe archive was not rerun.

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
remain explicit context in this historical regression, which deliberately
enumerates chess moves only. The new audit can separately test the explicit
abstract-pass convention. See
[the executable recapture regression](../test/transition-exit-bishop-recapture.js).

## JZ coverage

The standard inventory has **16 original JZ arrangements**. The release
inventory has 29 authored state-queen stops in each of two critical-pawn
configurations. Each of these 58 base phases now receives six separate area
variants, with both dual-gate bishops active together in their shared area.
The projected baseline examines **812,456 Black turns**, including
**72,118 passes**, and retains **10,220 pending positions**, with no failure
or White planning stop. Only the shared dual-gate area has pending variants:
54 of its 58 variants remain open, covering phases 0–15 and 17–27 in both
critical-pawn configurations. The other 294 area variants have no pending
frontier, although some require surrounding context.

A subsequent deeper run, before the two JZ policy repairs below, **closed intact release-0's dual-gate variant** after
491,420 Black turns, including 24,181 passes, and 274,681 queen endpoints.
It retained zero failures, pending positions or other unresolved stops, with
at most 19 plies examined. The run had an adaptive allowance through 1,048,576
turns and completed during the 524,288-turn stage. This is a complete result
for that supplied projected variant under its collection policy. It is retained
as historical evidence; current JZ claims require fresh runs after the repairs.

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

## Remaining obligations and deeper searches

The projected baseline's **117 pending variants** are confined to two sources:
54 JZ dual-gate variants and 63 BLACK-input variants. BLACK-input phases 10–18
retain pending work in all seven areas, totalling 4,139 pending positions.
Together with JZ's 10,220, these account for the complete 14,359-position
baseline frontier. No other component has a pending release frontier.

| Other unresolved reason | Encountered obligations |
| --- | --- |
| Adjoining machine geometry required | 25,593 |
| Component exit or later route context required | 863 |
| Explicit authored WHITE-input choice required | 12 |

Those obligations are not budget failures and are not counted as successful
release proofs. In particular, passing locally supplies a tempo, not the
missing neighboring pieces or the author's input choice.

The deeper searches retained each actor scope, all supplied register queens,
abstract passes and every check. BLACK-input used adaptive limits through
131,072 turns, with one representative tested through 524,288. JZ investigations
also used larger limits, but their earlier closures preceded the two subsequent
policy repairs. Collection stopped when the author requested a prompt handoff.

| Completed follow-up evidence | Black turns | Passes | Pending | Failures |
| --- | --- | --- | --- | --- |
| 25 of 63 BLACK-input variants | 3,670,016 | 62,392 | 21,899 | 0 |
| 12 of 348 JZ variants under the corrected policy | 79,762 | 4,822 | 1,247 | 0 |
| Six HALT release phases under the final policy | 34 | 9 | 0 | 0 |

All 25 completed BLACK-input deeper runs still have pending work. Of the other
38 planned higher-budget runs, five were interrupted and 33 had not started;
their completed baseline evidence remains explicitly lower-budget evidence.
The final JZ refresh completed base phases 0 and 1: ten nondual projections
resolved, while the two dual-gate projections remain pending. The other
**336 JZ projections have not been refreshed** after the policy changes.
Four unfinished base-phase jobs were retired without completed result rows.

Thus **none of the 117 original pending variants can be declared settled under
the final policy**: all 63 BLACK-input variants remain pending, two JZ variants
have fresh pending frontiers, and 52 original JZ pending variants lack a final
policy refresh. The 336 unrefreshed JZ projections also include 284 that had
no pending frontier under the older policy. The follow-up lists these exact
IDs and preserves all collection fingerprints, budgets and historical outcomes.
Three earlier JZ closures are retained as **old-policy evidence**, not certified
closures of the final policy. This limitation does not erase the substantial
baseline reduction from 274 to 63 inconclusive authored phases, but it prevents
a claim that the remaining continuations have all been settled.

The larger BLACK-input release-16/interior-3 probe examined **524,288 turns**,
including 7,942 passes, and reached 421,038 queen endpoints without a failure.
It still retained **1,906 pending positions** and 28,982 adjoining-context
stops. That 64-fold budget increase did not close its frontier. Pending counts
can grow as a wider search discovers more continuations; they are not a
monotone measure of distance from completion.

The deeper JZ `release-3` dual-gate run under the earlier policy found **four unsupported White
responses** by 131,072 turns, despite zero criterion failures. In the retained
prefix, White captures the bishop on (40,55), returns its state queen to
(48,55), and Black's other gate bishop moves from (62,55) to (55,48).
The programmed chooser then finds no supported local candidate, including
after planning retries through 4,096 nodes. This is a policy limitation rather
than a demonstrated loss, and increasing the Black search budget cannot by
itself supply the missing White response. Its remaining 2,164 pending positions
are a separate obligation. These deeper findings are distinct from the
completed baseline's zero unsupported-response count.

The corrected chooser can now recover this specific ambiguity. After all
existing responses and safety/context diagnostics have been exhausted, it
may enter an authored branch from `(48,55)` only with a complete checked
critical-gate-pawn clearance suffix. It applies only to an active JZ bishop
detour without an endpoint; it does not choose a normal machine branch or a
WHITE input. From the retained six-ply position, the repaired projected
continuation closed with **796 states, 8,276 Black turns, 796 passes and
4,080 queen endpoints**, with zero failures, unsupported stops, pending
positions or cycles. All 57 immediate full-board Black replies to the branch
entry also preserve the checks. These are prefix diagnostics. The later
current-policy refresh completed only the twelve variants listed above;
old-policy closures were not relabelled as current.

The deeper JZ `release-4` dual-gate run under the earlier policy found an **actual original-immobility
failure** after 107,609 turns. After White's state queen recaptures the bishop
on (59,48) and leaves that square, Black can advance P(59,49)-(59,48), giving
the originally immobile bishop on (60,50) a legal move to (59,49). The search
stopped on this counterexample and explicitly retired 1,250 untested positions.
Its zero pending count is **not a successful closure**. This failure is separate
from the missing White response in phase 3.

The repair changes the earlier recapture: White's original bishop plays
`B(60,47)×B(59,48)`, keeping the Black pawn blocked and vacating `(60,47)`
for the wall queen on `(60,46)`. The chooser requires this to be the prescribed
original bishop's capture of the same pawn-taking gate bishop, with a checked
new wall-queen endpoint and the existing immediate Black-reply safety check.
From the actual repaired prefix, **all 60 legal full-board Black replies**,
including a pass, lead to an actual queen endpoint on the next White turn.
There are no failures or unresolved branches in that prefix diagnostic.
This changes successful White decisions, so all JZ phases need fresh evidence;
the old failure remains a regression witness, not a current-policy result.

General release phases retain a 128-ply limit and their saved phase-specific
budgets. Ordinary conditional pipe fixtures retain 512 replies and 48 plies;
the preserved extended pipe archive is excluded from this deepening.
White planning failures are retried at 64, 256, 1,024 and 4,096 nodes.
Exact transpositions, shorter-history reopening, completed-proof caching and
selective identity replay avoid repeated work without removing legal replies.
Cycles, incomplete reply sets and resource cutoffs cannot prove eventual
queen release.

The implementation also reduces repeated checking without dropping audit
replies. Guardian-capture lookahead uses the blocker dependencies of surviving
original immobile actors: a Black move can free one only by vacating a square
that blocks its movement. The actual audit still enumerates its complete
declared Black reply set. An independent randomized comparison retained all
902 immobility violations among 32,152 legal replies while avoiding 31,250
irrelevant lookahead checks. Cached coordinate parsing and direct tracked-bishop
lookups preserve their earlier results. On an 8,192-turn BLACK-input comparison,
all coverage and retained witnesses matched exactly, with CPU time falling
from 38.3 to 30.8 seconds. This is a measured optimization of that probe, not
a general complexity bound.

## Interior setup inventory

This separate inventory places the state queen on each enumerated empty
interior square. It checks supplied initial conditions, not reachability from
an assembled game or successful release.

| Setup check | Count |
| --- | --- |
| Total / unexpanded continuations | 257,569 / 257,569 |
| No immediate attack on the queen / attacked | 149,632 / 107,937 |
| Original immobility and identity valid / invalid | 257,569 / 0 |
| Confinement valid / invalid / context required | 257,360 / 209 / 0 |

The **209 invalid hypothetical placements** enable a legal capture into a
different interior: 128 in JZ, 45 in the normal clock and 36 in START. They
are reported as failed initial conditions and are not silently admitted to a
release proof. They do not contradict the zero cross-area violations in the
523 authored standard/release setups. Placing a queen arbitrarily can itself
create a new capture target.

A safe initial queen square is not a release pass. The sandbox keeps setup
browsing and continuation testing separate, and distinguishes a moved original
actor from an untouched actor initially occupying an edge.

## Validation

The final full run passed **1,258 tests** and caught a syntax error in a newly
edited test file. After correction, the affected JZ/guardian and GUI rerun
passed **28/28**. Further final GUI checks passed **111/111** and **57/57**,
and saved standard-artifact checks passed **37/37**. All existing tests passed;
this is not a claim of one uninterrupted all-green final full run. Independent
validation of the published follow-up confirmed every pending ID, completed
row hash, runtime fingerprint and counter, the 336-variant JZ complement, and
the unchanged locally archived complete-baseline hash. The later compact
upstream publication retains these totals and selected examples, with separate
publication hashes and an explicit sampling inventory.

Regression coverage includes fixed original identities, White response
priorities, queen endpoints, actual blue/edge timing, the stronger cross-area
rule, every authored setup, and dependency-selected checking against the full
checker. The final suite and saved-evidence replay are reported separately
from bounded search outcomes; passing implementation tests does not complete
an unfinished continuation frontier.

The final generator verification passed all six reference hashes and all five
count-only cases, including the large builds with 1,323,165,101 and
2,106,382,126 pieces. Guardian validation
passes 59,168 roles across 56 templates. The separate assembled diagnostics
pass 66 initial pawn cases and 56 boundary cases. These checks validate the
implementation and the stated finite fixtures; they do not resolve the
unfinished searches above or certify every continuation. See the
[standard results](black-deviation-results.md) and the [test commands](overview.md).
