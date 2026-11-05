# Exposed-defense implementation and validation record

This section preserves the initial White-policy-7 collection. Its former
unsafe-capture stop and two-color counts are historical. The later policy-8
correction adds purple unsafe targets, forbids their captures, and requires
both BLACK Input pawn targets `(35,78)` and `(35,79)` to be captured. Current
definitions are in [exposed squares](exposed-squares.md); the subsequent
validation and refresh record appears below.

This records the 2026-11-04–05 change to register-queen access, successive safe
defenders, and automated local-piece audits. The implementation is the working
tree accompanying this record, based on `24f6e59`; the results are not evidence
for the older queen-inclusive rules at that commit.

## Changes checked

- Removed BLACK Input `(35,49)` and `(35,50)` from entrance classification.
- Included safe approach captures of undefended White pieces, with updated
  occupancy and attacks; retained south-only access for top caps.
- Selected five successive same-target defenders where possible, minimizing
  total Manhattan distance subject to immediate original Black immobility and
  the relevant local blocker reply. Unsafe nearest chains try alternatives.
- Added green/red exposed outlines, numbered target defenders and inverse
  piece-to-target inspection. Camera changes reuse cached analysis.
- Removed register-queen moves, deployments, occupancy and attacks from standard
  and release audits. Preserved sandbox queens, original trapped construction
  pieces, abstract Black passes, confinement checks and authored exceptions.
- Gave exposed-queen recapture highest live priority, with an explicit stop
  when every actual capture violates the immobility requirement.

The entrance criterion has **631 failures across 17 components**: 557 exposed
entrances have fewer than five safe defenders and 74 entrances are not exposed.
There are 945 passing entrances and 169 south-inaccessible top-cap entrances
excluded from this obligation. These are construction findings, not failing
implementation tests. The [exposed-square guide](exposed-squares.md) records
the two additional BLACK-input targets whose first capture frees a bishop.

The added pawn-response regression verifies that the INC-bottom rook captures
the newly enabled pawn immediately. A longer Black-only pawn cascade with no
intervening White responses is not a counterexample to that correct response,
nor does this example prove every possible longer continuation safe.

## Completed checks

| Command / check | Result |
| --- | --- |
| `node --test --test-concurrency=6` | Final published-data run: 1,331 tests passed; zero failures, skips or cancellations. |
| `npm run verify:full` | All six reference hashes and five piece-count checks passed. |
| `npm run web:white-strategy` | Derived guardian roles and authored exceptions validated. |
| `npm run audit:assembled` | Five positions, 39 templates, 66 deferred-gate-guard cases; these remain explicit obligations, not completed containment proofs. |
| `npm run audit:boundaries` and `npm run audit:boundaries:check` | Five positions, three sources, 56 cases all classified illegal in assembly; no missing sources. |
| `npm run audit:exposed` | Full inventory collected: 15,551 exposed targets, 13,262 safe five-defender chains, 2,289 vulnerable targets; the entrance criterion intentionally exits nonzero for its 631 failures. |
| `npm run audit:exposed:check` | Saved evidence exactly matches the current runtime and geometry; the same 631 structural failures still produce exit status 1. |
| Standard local-piece audit, two workers | 401,899 Black turns, 42,150 abstract passes, zero local failures; 38 bounded components, 13 context-required and one inconclusive. |
| Three larger standard JZ probes | 344,497 additional Black turns, zero local failures; all three still inconclusive after eight times the state budget. |
| Complete local-only release collection | 2,357,872 Black turns, 307,815 abstract passes, 1,019,364 endpoints and zero local failures. All 13,329 initial replies tested. Fifty-four JZ Interior 5 variants remain budget-limited, with 10,220 pending positions. BLACK Input has no budget frontier. |
| Published report and GUI checks | All 96 tests pass; all 225 published release examples and 74 candidate prefixes replay legally, including every-ply invariant and confinement checks. |

The last full-suite run is recorded locally in
`.tmp/exposed-final-published-suite.log`. Earlier diagnostic runs caught obsolete
queen-inclusive expectations and one old GUI label assertion; those were
corrected before the successful full run. Full logs and checkpoints are ignored.
Postpublication replay checks also corrected an old test assertion for the
White policy version; current criteria require policy 7 and historical criteria
retain policy 6. No strategy change was needed for that correction.
The GUI checks use controlled canvas/DOM fixtures; no usable browser surface
was available for a real-browser frame-rate or visual measurement.

The release collection used:

```powershell
node tools/compile-white-queen-release-audit.js --workers 6 --phase-checkpoints audit-results/local-only-release-phases --checkpoint audit-results/local-only-release-progress.json
```

Independent phases were also computed in parallel into that same signed cache
to shorten the serial component tails. Each helper request was compared with
the production collector's request before use; geometry, context, options and
runtime had to match. A duplicated completed phase was reused only once.
These helpers changed scheduling, not the inventory or search limits. The
ordinary command above reproduces the collection without requiring the local
helper scripts. It does not rerun the extended pipe archive.

The current [standard results](black-deviation-results.md),
[JZ followup](black-deviation-local-followup.md) and
[release results](white-queen-release-results.md) contain the complete published
counts, remaining obligations, tested limits and exact unresolved inventories.
The [storage guide](audit-storage.md) identifies local full evidence and explains
the compact upstream publications. No search with an unfinished frontier is
relabeled successful by removing register queens or by sampling its output.

The separate hypothetical White-queen placement inventory contains 209
confinement-invalid setups among 257,569 placements. These are rejected starting
configurations, not played counterexamples in the authored release graph. All
257,569 preserve original Black immobility in their initial position; that
alone neither satisfies the distinct-interior rule nor proves a continuation.

## Inputs and scope

Node.js: **22.14.0**. Template-file SHA-256:
`471b43d09b9e7ddc0062f4d0fabaf3779e3121b118c863daf64fc2a320fb19a9`.

| Runtime digest | SHA-256 |
| --- | --- |
| Standard engine fingerprint, using the collector's absolute-module-URL scheme | `d92dd35dde1cd940b369b8baaf6163a6f0df4bbb8c71f8c42fb6af4dffe9d5e2` |
| Release runtime fingerprint, using its relative-path and Node-version scheme | `a1591f4d8a6b17cfcd69158b086614c2614759bac61b185b50c6671580778370` |
| Exposed-entrance runtime, relative-path import graph | `0ca72b0dbe3c8d5e2b55583648a2efc330d20263ccd12aeffe721c24601ba5d7` |

These digests use different input conventions and are not interchangeable.
The standard absolute-path fingerprint can differ in another checkout even
with identical source. Policy versions, geometry hashes, options and source
revision must accompany any comparison. The collectors checked their runtime
fingerprints again before accepting completed evidence.

The extended pipe archive was not rerun, resumed or deepened. Its SHA-256 remains
`047d3d6da45d57bde99ceb361265e01b56cd97fa9ecbb1bcfb2d2c00b426bb29`.
Ordinary-budget pipe regressions and the static exposed-square checks are
separate from that archived investigation.

## White policy 8: unsafe targets and both BLACK Input pawn captures

The final 2026-11-05 correction introduces three exposed-square categories.
Defended targets have five safe successive defenders; vulnerable targets have
fewer geometric defenders but a safe complete available chain; unsafe targets
cannot safely use all available geometric defenders, capped at five. White
never captures a register queen on an unsafe target. An original unsafe target
keeps that ban after board changes. Other defended/vulnerable queens retain
highest capture priority, including after another Black move or an abstract pass.
BLACK Input pawns on both (35,78) and (35,79) receive mandatory capture priority.

The four author checks are explicit regressions: BLACK Input (39,42) unsafe,
(38,41) defended, (35,49) vulnerable and no longer an entrance, and (31,43)
not exposed. The complete static inventory has 13,262 defended, 2,286 vulnerable
and three unsafe targets. The third unsafe target is JZ (78,45); all three lie
outside the entrance obligation. There are still 631 entrance failures.

Review also caught a distant-capture gap using an artificial 10-by-10 component:
White queen (3,1) could capture a register queen on (15,1), enabling Black pawn
(3,2)-(3,1) and freeing the boxed rook (3,3). The live final guard now rejects
that White capture before play. This tests newly enabled pawn replies at the
defender's origin even outside the displayed exposure domain. It is a synthetic
regression, not an asserted witness from an actual construction template.

| Final check | Result |
| --- | --- |
| Full implementation suite after publishing the refreshed reports | 1,382/1,382 passed; zero failures, skips or cancellations. |
| Full generator verification | Six exact reference hashes and all five large piece-count checks passed. |
| Assembled and boundary checks | Exact saved evidence: 66 deferred guard cases and 56 illegal-in-assembly boundary cases; these labels are preserved. |
| Structural exposure publication and exact check | 15,551 targets; 945 of 1,576 applicable entrances pass, 631 fail; 169 south-inaccessible top entrances excluded. Exit status 1 reflects these real structural failures, not stale evidence. |
| Fresh standard audit, all 52 sources | 401,899 Black turns, 42,150 passes, zero local failures; 16 JZ configurations retain 61,166 pending positions. |
| Release refresh | All 203 BLACK Input and 14 gate-pilot variants rerun; 50 sources reuse explicitly reviewed earlier continuation evidence. Aggregate 2,357,968 turns, zero local failures, 54 JZ variants with 10,220 pending positions. |
| Fresh separate register-queen audit, all 30 sources | 460,457 turns, 24,458 activated-pawn moves, zero recorded failures. All 91,779 initial replies checked; all 30 sources remain inconclusive with 261,811 pending positions and no dropped states. |
| Unsafe noncapture continuations | Eight White waits avoid unsafe queens and leave them available for later attacks; the previous eight required-capture policy failures are no longer failures under this corrected rule. |
| Compact repository publications | 11 audit/report files, 5.84 MiB total; full reports and logs remain ignored. |

The release reuse is narrow: register queens are absent from these local graphs,
and the changed nonqueen target belongs only to BLACK Input. Every retained
phase request validates against its old runtime-signed checkpoint; every retained
source's continuation object matches its original full archive. Only entrance
classification and overallStatus are refreshed. The fresh gate pilot also matches
its earlier continuation evidence. The v2 provenance records original report,
runtime, phase-request and unchanged-continuation hashes; it explicitly discloses
the absence of an old per-file runtime snapshot. This is reviewed evidence reuse,
not a claim that 50 searches were rerun. JZ's larger policy-7 followups remain
separately labelled and were not repeated.

An independent archive comparison also verified that the freshly rerun standard
audit has exactly the same continuation objects for all 52 components, including
BLACK Input, after excluding the refreshed entrance metadata and overallStatus.
Both standard archive hashes validate. All 50 reused release continuation hashes
match both the old and new full archives, and the compact release publication's
canonical full-evidence digest and source-refresh provenance validate as well.

Current fingerprints:

- Release: `0201c1d9d125259c65b7ce6285d1c7bc976640f81b9b1126d2f5f80a6daa6eb4`.
- Register-queen audit: `586cf33484f3615adab08ae731438ce5206d9b9d88b5bb9a8121cc2dcdea74f1`.
- Exposed-entrance dependency graph: `015af3aaa44aee7c59d2d98f558c5b2ef5b1b7c9efdb8f71d58027fde551ce66`.
- Templates: `471b43d09b9e7ddc0062f4d0fabaf3779e3121b118c863daf64fc2a320fb19a9`; Node 22.14.0.

The full local archives and public byte sizes are recorded in
[audit storage](audit-storage.md). Logs include
`.tmp/unsafe-policy-published-suite.log`,
`.tmp/unsafe-policy-standard-audit.log`,
`.tmp/unsafe-policy-release-refresh.log`,
`.tmp/register-queen-unsafe-full-audit.log`, and
`.tmp/unsafe-final-verify-full.log`.
The source-selective validation details remain in
`audit-results/unsafe-release-refresh-validation.json`.

Use `npm run audit:black`, `npm run audit:release`, and
`npm run audit:register` to recompute the complete ordinary inventories under
the current source and saved limits; the corresponding `:check` commands
compare full evidence. These are actual searches, whereas the GUI and
`npm run audit:black:report` read saved data. Exposed-entrance checks continue
to exit nonzero while the 631 structural failures remain. Browser checks use
controlled DOM/canvas fixtures and retained-move replay; no real-browser frame
rate is claimed. The extended pipe archive was neither rerun nor altered and
still has SHA-256 `047d3d6da45d57bde99ceb361265e01b56cd97fa9ecbb1bcfb2d2c00b426bb29`.
