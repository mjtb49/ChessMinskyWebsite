# Black-deviation validation record

This record accompanies the current local-piece, White queen release and
register-attack publications. Exact source/pocket counts and unresolved
identifiers are in [standard results](black-deviation-results.md),
[the JZ standard followup](black-deviation-local-followup.md),
[release results](white-queen-release-results.md), and
[register results](register-queen-audit.md).

## Rules under test

Exposed squares retain their original defended, vulnerable or unsafe
classification. White tries the current occupants of designated defender
squares in order, then other safe physical capturers. Every actual capture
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
cutoff. These scope decisions do not change live White play or terminate a
local queen-release search. Exact filtering rules and limits are recorded in
the register guide and report.

The exposed categories, square colors and defender safety calculations were
compared for all 56 templates during the cleanup and are unchanged. The
entrance/interior geometry is unchanged. No construction template changed.

## Evidence and checks on 2026-11-11

The final full implementation run passed **1,431 tests**, with no failures,
skips or cancellations. It ran every top-level `test/*.js` file with Node's
test runner at concurrency 1. `npm run verify` passed the six reference hashes
and three construction-count checks. `npm run web:white-strategy` regenerated
59,168 roles across all 56 templates successfully.

A fresh standard-audit comparison for HALT top, BLACK Input and
`gate_bottom_to_top` covered **68 arrangements, 13,553 Black turns and 2,787
abstract passes**. Every complete continuation row matched the retained evidence,
with no failed or pending branch. This comparison validates those three sources;
the remaining standard rows retain their recorded collection provenance.

The full-suite log is `.tmp/nov11-full-tests-final.log`; the three-source
comparison is `.tmp/nov11-standard-check.json`. The GUI provenance changes also
passed **125 focused GUI, report and Guardian tests** in
`.tmp/nov11-final-gui-mixed-provenance.log`. The final additional-example
publisher change passed **17 focused compactor, decoder and publication tests**,
including its new regression for explicitly retained closure witnesses.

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

The final working-tree size guard passed: **7 audit/log publications, 4.71 MiB
combined**. All 148 checked local Markdown links and 26 anchors resolve.
The component templates and `dist/data/templates.json` are unchanged.
