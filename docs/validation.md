# Implementation and deviation validation

This record accompanies the current local-piece, White queen release and
register-attack publications and the current viewer interfaces. Exact source/pocket counts and unresolved
identifiers are in [standard results](black-deviation-results.md),
[the JZ standard followup](black-deviation-local-followup.md),
[release results](white-queen-release-results.md), and
[register results](register-queen-audit.md).

## Rules under test

Exposed squares retain their original defended, vulnerable or unsafe
classification. White tries the current occupants of designated defender
squares in order, then other safe physical capturers. A legal capture of Black's
king has absolute priority and ends the game. Every nonterminal capture
preserves original Black non-pawn immobility, including the relevant next Black
blocker reply. Original unsafe targets remain forbidden. [Guardian rules](white-guardian-roles.md)
define the full priority order and mandatory capture targets.

Local standard and release audits exclude register queens and preserve
original construction actors, abstract Black passes, and all confinement
checks. Cross-interior occupancy and actual crossings are checked after every
ply; every legal cross-area destination is checked whenever Black moves next,
including setups. White still acts on the full board of each pocket projection.

The separate register audit uses three physical queens and originally
immobile pawns enabled by their attacks. It expands relevant component-contact
attacks, retains the author's Chebyshev radius 15, and marks a branch safe at
26 checked half-moves. Every actual ply is checked before a locality or horizon
cutoff, unless White's legal king capture has already ended the game. A violation
observed on Black's ply remains a failure. These scope decisions do not change live White play or terminate a
local queen-release search. Exact filtering rules and limits are recorded in
the register guide and report.

The exposed categories, square colors and defender safety calculations were
compared for all 56 templates during the cleanup and are unchanged. The
entrance/interior geometry is unchanged. No construction template changed.

## Viewer and sandbox validation

The final full implementation suite passed **1,450 / 1,450 tests**, with no
failures, skips or cancellations. Run: `node --test --test-concurrency=4` with
the current top-level `test/*.js` files. The complete local log is
`.tmp/king-priority-final-full-tests.log`. Focused GUI validation passed
**161 / 161** checks in `.tmp/capture-restriction-ui-final.log`.
Reference hashes/counts, all 59,168 guardian roles across 56 templates, and
the repository size guard also passed. HTTP checks returned 200 for the
current pages and capture-diagnostic assets; the removed page returned 404.

The main-line narration restoration passed **61 playback, viewer, status and
Undo checks**, recorded in `.tmp/mainline-narration-tests.log`. These verify full
selected-move reasoning for both sides, cached-action consistency, notices,
stale narration removal and the unchanged concise off-main-line status. This
presentation change does not alter strategy selection or audit results.

White capture policy **10** gives every physically legal capture of Black's king
absolute priority in live play, main-line playback, the Black sandbox and all
finite response adapters. Regression fixtures cover competing exposed/authored
captures, stationary and replacement capturers, blocked rays, stale proposals,
release endpoints and a terminal capture that would otherwise unblock a rook.
The audits retain violations already observed on Black's preceding ply.

The optional **Capture restrictions** overlay in the three Black-deviation
inspection tools uses the executable capture checks. Tests distinguish an
ordinary defended target from an original gate bishop defended only after the
White capturer vacates its square; they also check original identities, unsafe
exposure, authored exceptions and a pawn reply freeing a bishop. Candidate
reasons and permitted alternatives remain inspectable. Camera redraws and
hover reuse a cached position result; tests cover stale-result cancellation,
clipped inset outlines and preserving the exposure colors. Analysis yields
between target batches. No browser surface was available for a visual or
frame-rate measurement.

The saved publications below retain policy 9 and their recorded runtime
provenance. They were not recollected for the king-priority change. Current GUI
diagnostics and passing implementation tests do not relabel those bounded
results as policy-10 searches. New register collections now explicitly include
their White policy version as well as the runtime fingerprint.

Implementation checks cover the main viewer, review tools and Black sandbox.
The Black sandbox regressions include human passes, mandatory BLACK-input
captures, release-worker requests and whole-turn Undo/Redo.
`npm run verify` passed all six reference hashes and three construction count
checks.

The main viewer uses one cached programmed move for its yellow preview,
Move button, exact manual response matching and automatic side controls.
Tests cover White-only automatic travel across component boundaries; supported
and unsupported deviations in both directions; both-player deviations; Undo;
input choices; and actual handler behavior for Play, Pause and missing-response
notifications. They also cover cancelled asynchronous legality checks,
rejected manual takeover, stale position loads, worker disposal and failed
programmed moves without automatic retries. The retired response panels and
demo controls have no active interface code.

Interior names change only presentation. All 56 serialized region objects,
omitting their labels, retain SHA-256
`34dd0c60deebb7eb66e18f7a55e96e5ce19d55027cbcf201cd2edca6590a0564`.
`test/interior-area-view.js` also checks the exact area geometry/ownership
digest `e241cd1816bed8846d843ca99f2fef6b542a88af836a85ead8db489fae36870e`.
Saved audit examples normalize labels when displayed; saved search histories,
counts and provenance are unchanged. This interface work does not refresh
the bounded searches below. Presentation edits can change a whole-module runtime fingerprint without
changing the audited move inventory.

## Recorded policy-9 audit collection evidence on 2026-11-11

A fresh standard-audit comparison for HALT top, BLACK Input and
`gate_bottom_to_top` covered **68 arrangements, 13,553 Black turns and 2,787
abstract passes**. Every complete continuation row matched the retained evidence,
with no failed or pending branch. This comparison validates those three sources;
the remaining standard rows retain their recorded collection provenance.

The three-source comparison is `.tmp/nov11-standard-check.json`.
`npm run web:white-strategy` validated 59,168 roles across all 56 templates.

All **30 register roots** were freshly collected under the component-contact,
radius-15 and 26-half-move rules. HALT top then received one larger search;
the other 29 fresh rows were preserved exactly. The final inventory has
**0 detected failures, 2 structural certificates and 28 inconclusive roots**.
It checked **478,767 candidate Black turns**, including **26,312 enabled-pawn
moves**, and expanded **21,394 retained states**. It accepted **255,063 contact
exclusions, 41,378 radius exclusions and 30,774 horizon-safe branches**. Remaining
work comprises **53,777 pending positions** and **5,376 finite-exterior context
stops**, with no dropped frontier states. Candidate checks include the immediate
prefixes of excluded turns; they are not a count of expanded attacks.

All **143 retained register examples / 1,517 plies** passed physical replay,
including **751 exact White-response/resource checks**. Contact decisions,
radius footprints and the 26-ply safe examples were checked independently.
The final HALT replacement changed one source row; hashes verified that the
remaining 29 rows were identical. GUI replay used the published compact data
and dispatched no new probes. Its final limits and totals matched the report.

The retained ordinary local audit has **0 played failures**. Its strongest JZ
followup leaves **15 inconclusive central-pocket arrangements / 44,488 pending
positions**; one of the original sixteen arrangements closed. The ordinary
report also identifies **13 components requiring adjoining context**. These
records retain their original search provenance, apart from the fresh
three-source comparison described above. Their continuation counts were not
increased merely by updating criteria metadata.

All **54 previously inconclusive JZ release projections** received genuine
larger searches: 53 used a 131,072-Black-reply cap, and the release-0 pilot
used 262,144. **Eight closed; 46 remain inconclusive.** The other **1,723
projection records** were verified unchanged and retain their original
collection provenance. No White continuation strategy or local confinement
rule was weakened. The updated release inventory has **1,350 closed variants**,
**8,616,228 checked Black replies**, **631,684 passes**, **5,165,258 endpoints**
and **0 played failures**. It records **108,536 pending positions** separately
from **871 adjoining-context stops and 12 WHITE-input choice stops**.

The 54 new attempts themselves checked **6,698,632 Black replies**, including
**341,049 passes**, and found **4,523,568 endpoint outcomes**. They replace their
earlier records in the complete inventory. The newly closed phases are
release-2, release-8, release-11 and release-20, each with both critical pawns
present and with both absent.

The final release publication passed **21 saved-evidence/publication tests**
and **117 independent GUI, retention and replay tests**. All **235 published
examples / 879 plies** were checked, including **492 exact current White
choices**, both explicitly retained 11-ply closure witnesses and all eight JZ
pocket overlays. Every replayed final board agreed with the GUI; no audit probe
was dispatched. Logs include `.tmp/nov11-final-release-artifact-tests.log`,
`.tmp/final-release-policy-replay.log`, `.tmp/final-release-dom-smoke.log` and
`.tmp/final-release-publication-tests.log`.

These are the remaining budget-inconclusive cases, counting each audited
arrangement, projection or original register root once:

| Audit | Played failures | Inconclusive cases | Pending positions |
| --- | ---: | ---: | ---: |
| Local standard inventory, using the strongest JZ followup | 0 | 15 arrangements | 44,488 |
| White queen release | 0 | 46 projections | 108,536 |
| Register combinations | 0 | 28 component roots | 53,777 |

There are **89 budget-inconclusive cases across these three inventories**.
Context/choice obligations are separate from this total. Increasing the
release budget uncovered more positions in some open variants, even while
eight variants closed. All remaining release truncations are reply-budget
limits, rather than the 128-half-move local release limit. The author's
26-half-move safe cutoff applies only to the register audit.

Source metadata updates must preserve exact continuation counters, histories,
options and unresolved inventories. Such an update is not a new simulation.
Changed continuation semantics require refreshed affected searches or a
documented equivalence argument. Reports retain these distinctions in their
publication provenance.

The setup-only interior placement inventory is distinct from authored release
continuations. It rejects **721 of 257,569 hypothetical placements** for
confinement, including 640 JZ configurations placing White's state queen on
already attacked squares; none is an authored state-queen stop. For example,
a queen placed at `(36,49)` allows pawn `(37,50)` to cross from central Interior
5 into left Interior 7. That conditional invalid setup is not a played failure
of an authored continuation. Full inventory counts remain in release results.

GUI validation uses deterministic DOM/canvas fixtures and actual retained-move
replay. It checks totals, available sources, annotations, resulting boards and
the distinction between accepted limits and unfinished work. It does not claim
measured real-browser frame rates.

Complete output, snapshots and verbose logs remain in ignored `audit-results/`
or `.tmp/`; the upstream GUIs read compact publications. See
[audit storage](audit-storage.md) for the archive locations and size policy.
The extended pipe archive remains byte-identical, SHA-256
`047d3d6da45d57bde99ceb361265e01b56cd97fa9ecbb1bcfb2d2c00b426bb29`.
No extended pipe-crossing search was rerun, resumed or deepened.

The working-tree size guard passed: **7 audit/log publications, 4.71 MiB
combined**. All 154 checked local Markdown links and 29 anchors resolve.
The component templates and `dist/data/templates.json` are unchanged.
