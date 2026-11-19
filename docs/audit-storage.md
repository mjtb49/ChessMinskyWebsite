# Audit storage and reproduction

The repository contains compact review publications. Complete audit output,
search queues, checkpoints, runtime snapshots and verbose logs belong in
ignored `audit-results/` or `.tmp/`, never in a commit. This policy applies to
Git history as well as the working tree.

## Evidence available in a fresh checkout

Publications retain exact aggregate, component and pocket counts; complete
phase/setup inventories; effective limits; policy and runtime provenance;
unresolved-case identifiers; and small representative replay examples across
components, pockets and outcomes. Every retained failure witness remains
available. The GUI obtains totals from coverage metadata, independently of the
smaller sample of histories.

Repeated immutable metadata and inventory rows are stored using lossless shared
values and record tables. `decodeAuditReport` restores the ordinary data
structures. Header hashes and archive paths are directly readable. A fresh
checkout can display totals, regions, explanations and representative moves
without the ignored full records.

Each publication identifies its collection policy. Earlier full archives
preserve policy 9 results. Policy 10 added absolute
terminal king-capture priority. Policy 11 introduced static blockade and
state-queen capture rules, and policy 12 extended the blockade rule to
successive pawn pushes outside HALT. Policy 13 lets an eligible White piece
other than the state queen take one of two mutually guarding original mobile
gate bishops when the capture square and every independent defender permit
it. Policy 14 adds the JZ capture permission on (52,43). The queen-release endpoint version is
independent of these capture policies. Release audit 8 accepts newly acquired
mobility as well as an actual queen move. Version 9 also plays the eligible
guardian's recapture when a Black bishop has just taken a White pawn and
opened a non-state queen's move. The recapture can itself be that queen's
first actual move. See [validation](validation.md).

| Publication | Meaning |
| --- | --- |
| [Standard local audit](../dist/data/black-deviation-audit.json) | Local Black actors and abstract passes, with register queens absent. |
| [JZ local followup](../dist/data/black-deviation-local-followup.json) | Strongest recorded attempts for the sixteen central-pocket standard configurations. |
| [Full queen-release inventory](../dist/data/white-queen-release-audit.json) | Historical policy 13 audit of 371 authored bases and 1,777 pocket projections. |
| [Queen-release retest](../dist/data/white-queen-release-retest.json) | Policy 14, release audit 10. Both WHITE-input entrances, earlier unfinished JZ searches and two JZ controls. |
| [Register attack audit](../dist/data/register-queen-audit.json) | Relevant component attacks, enabled pawns, radius 15 and the author's 26-half-move horizon. |
| [Extended pipe archive](../dist/data/black-deviation-deep-audit.json) | Preserved one-off evidence under its recorded rules; its pending frontiers are not a task backlog. |

Construction templates, capture approvals, deviation policies, actor identity
rules and regression fixtures are essential project data. They must not be
removed to satisfy a size check. Compression of full dumps, Git LFS, base64
encoding and many small shards are not alternatives to this policy.

## Ordinary safety audits

On Node 22.14.0 the confinement check reproduced all 52 complete policy-14
component rows, 564 arrangements and 356,247 Black turns, including 42,246
passes. It recorded 57,656 White replies and zero failures. Of the 52 components,
38 closed within the model, 13 required assembly context and one reached its
budget. The complete report is stored at
`audit-results/black-deviation-audit-bb857e8027eaf7f70f78ef8998c0a9c0797957cc90e082999a63710ed7fe502e.json`.
The filename contains its SHA-256. The confinement runtime fingerprint is
`b8bd46069e4c15fccba29c213e2cd9f6d25a49b9b774f851e08ad0d142661b22`.
Every unsampled row, counter and limit matched the preceding policy-14 collection,
archived as `black-deviation-audit-6d94d6679d0ec1f7301cab830539abff648ad4db88f95a9534aff83e424a4b3f.json`.
Run `npm run audit:black:check -- --workers 4` to verify the saved full-evidence
digest at the published limits.

The register audit recomputed all 30 component roots on the same frozen
sources. Its 799,040 Black turns and 655,786 White replies, including abstract
passes, reproduced the preceding policy-14 rows and limits exactly. Five
roots closed in the declared radius-15, 26-half-move model. The other 25
reached a resource limit, with 79,438 pending positions and zero observed
safety or policy failures. The complete report is stored at
`audit-results/register-queen-audit-050b34851b73690669935b6b0e71bb9a06bfd5191c7699dceeb0f11ea4f75058.json`.
Its register runtime fingerprint is
`b5d8b7cd8497cbbd1d78b4d0b05f55fa1e670e5441d07aaa26084ca149282062`.
Run `npm run audit:register:check -- --workers 6` to verify the full report at
the same per-component budgets, including the four ordinary pipe limits.
[Register results and budgets](register-queen-audit.md#collected-results-on-november-19-2026)

Both check logs and `verified-safety.json` are in
`audit-results/fixed-white-response-2026-11-19/0ed1198622aba3a8c2ee0b67d1fd8d22711a50128a6abfe6ca90ec9824fa4dee/`.
Each check hashes every newly collected row and its unsampled witnesses.
The separate `safety-import-comparison-0ee87eddf642.json` records the
dependency comparison with the preceding release revision. All 40 static
confinement imports and all 17 static register imports matched. The broader
fingerprints include the changed JZ route and release-selector modules.

## WHITE-input entrance retest

The policy 14 retest ran all 120 projections of the left and right WHITE-input
transition entrances on Node 22.14.0. The frozen runtime and full rows are in
`audit-results/white-input-gate-recheck/d35a79ccfe009d311d4f7477e9723e229a87f34bf8ccd6ac533e0657660959e1/`.
All 120 rows were checked against their file and row hashes. Each row records
the original setup, pocket, bounds, counters and its representative physical lines.

| Local file in the frozen collection | Contents | SHA-256 |
|---|---|---|
| `complete.json` | Index of `row-0.json` through `row-119.json`, with the individual files' hashes and effective parameters | `5c9d6268f420ab4594e26af24c53ff9b46b003f63304be5b0c28bedf7ebc513a` |
| `comparison.json` | All 120 and the 18 previously limited pockets, with disjoint outcomes, endpoint counts and unresolved IDs | `0745d98fcf47d3251015b9d8e92b11b02c4fd2e2d8a2a89fe473dd4b54183eb3` |
| `witnesses.json` | Four complete physical replays, both hands, with the bishop either captured on ah43 or returning to square 4 | `90800a02a2adb364c1c209f84f69bbc0ba7b052896844b19ccfd95fdbb8aac6a` |
| `geometry-diff.json` | Region and pocket comparison across all 167,246 component squares in the 56 templates | `ff62b27d86a000204dcebc2acb84813efb2b217f1722a19ab3b3ce3b49ff0014` |

An independent replay on the JZ runtime that tracks the original file-55 pawn
`0ed1198622aba3a8c2ee0b67d1fd8d22711a50128a6abfe6ca90ec9824fa4dee`
searched all 46,804 Black replies using each projection's original settings.
All 120 complete result rows matched their collection SHA-256, including the
witnesses and depth counters. The full replay manifest is
`audit-results/white-input-gate-recheck/<runtime>/verification.json`, SHA-256
`464628167e481ee5f8eaf643c170e47a7d39af146823e6ed9ae646a485c5ea7b`.
Independent replays on the intermediate runtimes `4c85de9f…`, `443c5b24…` and `0ee87edd…`
also matched all 120 rows. Each runtime's directory contains its verification
manifest and script. From the repository root, with the ignored source rows
and runtime present, run
`node audit-results/white-input-gate-recheck/<runtime>/verify-entrances.mjs`.

The comparison with pre-correction runtime `6bdd3d8f…` found exactly two
changes. Square `(39,42)` entered Interior 2 in each WHITE-input entrance.
The full path and coordinates of each difference are in the geometry file.
The regression also checks the finite corridor after translation and its
display when an older saved report is open.

All 120 entrance searches used shallow-first traversal, allowed an abstract Black
pass, isolated the selected original interior, and used a horizon of 128 plies. The fixed White responder uses its
programmed routes. The stored initial planning setting is 64 nodes. The Black
reply limits were 16 (12 projections), 64 (4), 512 (7), 1,024 (29), 2,048 (50),
4,096 (16) and 8,192 (2). Both release-5 Interior 2 roots were raised to
8,192 to finish the internal graph despite a known context obligation.

The following commands rerun the physical regressions and the right-hand
release-8 Interior 2 search in a fresh checkout. To rerun a different pocket,
use its exact source, arrangement and node/reply limits from the publication
or the complete manifest.

```sh
node --test test/manuscript-critical-targets.js test/black-deviation-regions.js
node tools/compile-white-queen-release-audit.js --source transitions/transition_entrance_r_with_white_input.txt --arrangement release-8@transitions/transition_entrance_r_with_white_input.txt@0,0/interior-2 --isolate-interiors --allow-black-pass --stop-after-counterexample --max-nodes 4096 --max-edges 4096 --max-plies 128 --max-plan-nodes 64
```

Within the ignored frozen collection, `run-roots.mjs` takes comma-separated
indices from `all-tasks.json` and saves each absent row against the recorded
runtime. `node witness.mjs` reproduces the four conditional replays.
[Entrance results](white-queen-release-results.md#both-white-input-transition-entrances)

## JZ target and wall retest

The complete policy 14 JZ retest ran on Node 22.14.0 against frozen release
runtime `0ed1198622aba3a8c2ee0b67d1fd8d22711a50128a6abfe6ca90ec9824fa4dee`.
Its 38 raw projection files, exact budgets and traversal settings, execution
snapshot, and independent physical move observer are under
`audit-results/jz-capture-2026-11-19/<runtime>/`. The two critical-pawn
setups at `release-4` each had a budget of 196,608 Black replies. The other
36 used their strongest published limits.

| File | Contents | SHA-256 |
|---|---|---|
| `audit-results/jz-capture-2026-11-19/retest-index-0ed11986.json` | All 38 projections, individual hashes, limits, exact prior and current outcomes | `f825d1e5db9422506e37061f88b823f1387bb336d77048ea896d98d84e2142b3` |
| `<runtime>/route-coverage-index.json` | Original state-queen identity, all actual White moves, subsequent pawn-capture squares and representative histories | `8e687eaa4fc9f9b4af10311d62324a983948fb1242138b84f16126e05395f2a8` |

The current [retest results](white-queen-release-results.md) combine these
38 searches with both complete WHITE-input entrance inventories. The 420,723-byte
compact publication has SHA-256 `4a0f0f7a9e2fd03994a3a9af82ad91642caa23f29d1d82ca9ed7264d09338501`.
The complete unsampled publication is in
`audit-results/white-queen-release-retest-40031f1ba77cca774ac74e263ce783b032310fe1b985f95fb474527a6049e3b5.json`,
with its SHA-256 in the filename. From a fresh
checkout, the following command reproduces a JZ projection using its saved
limits and verifies the coverage, setups and every witness the collector
retained before GUI sampling.

```powershell
node tools/publish-release-retest.js --check-projection state_blocks/jz.txt "release-17@state_blocks/jz.txt@0,0/interior-5"
```

## Full local records and provenance

Before replacing or compacting a report, preserve its exact bytes locally.
Ordinary collectors use content-addressed filenames such as
`audit-results/register-queen-audit-<SHA-256>.json`. The compact publication
records that full archive's path, original byte length and SHA-256 separately
from the sampled publication hash. Source-row hashes identify full archived
rows, not their shorter published samples.

Current outcome counts, limits and provenance are described in
[standard results](black-deviation-results.md),
[JZ followup results](black-deviation-local-followup.md),
[release results](white-queen-release-results.md),
[register results](register-queen-audit.md), and the
[validation record](validation.md). A bounded result, an accepted
horizon cutoff and an unfinished search are distinct outcomes. Publication
compaction does not turn one into another.

The policy 13 geometry inventory checked the original mobile gate bishops in
56 isolated and joined board geometries and the setups of all 371 authored
release bases. Nineteen of the 52 sources contain same-color candidate pairs
and JZ is the only source with both members in the same original interior.
The inventory includes candidates from different component placements and
found none of matching color in the supplied joins. No examined setup started
with mutual guarding. The release collector independently searches each base
under the actual capture rule. The original-geometry inventory is preserved at
`audit-results/mobile-gate-bishop-pairs-2026-11-19/inventory-c402275d2a3cca402040f3011991f2b910d5065b607c8bae0dd71463b4ce2aee.json`
with its reproduction script `inventory.mjs` in the same directory.

The final one-partner check is archived in
`5193f4426e2c6a47eef42bb431d1588af18f4ede71a7918b1b875c4ecf8fcca1/one-partner-equivalence/`
under `audit-results/queen-liberation-2026-11-18/`.
`geometry-449ea03ce3a0da3b9083f85871a3b5280ce6358f88fa9d591c5076d88c049068.json`
checks 56 isolated and joined geometries. Even after removing every blocker
except Black pieces known to stay put, 46 geometries have no connected
diagonal region that contains three original mobile gate bishops. On the
other ten sources the release collector reran all 238 authored starts on the
final policy. The rule for live captures applies to arbitrary actual boards.

The release collection retained the original runtime for each component. In
the same directory, `certify-release-sources.mjs` checks the full code graph,
the geometry inventory and four independently recomputed complete phase rows.
The resulting source certificates are
`unaffected-ccdd189b-57a1fc1f09edf5d247a14c31f978aa8b7a5d174812aa67dcaba1aedcecbf8227.json`
for 20 sources and
`unaffected-5aaaf744-94cc8c255b213b4a5366416f57f6c0c65ba3a9cc035ca58c1e551a02957c3294.json`
for the two joined WHITE entrances. The final ten-source searches use a fresh
phase cache. `source-controls/replays-00ddd02e8251b01a4621adf324f5ca24fbcab96751836ff2c71e020b7b2f1473.json`
contains the four real cross-runtime comparisons. The release results link the
exact full report and the catalogue of higher-budget attempts selected for
publication. The official whole-corpus reproduction uses the checked-in
publication's limits and compiles directly from the source and templates.
The subsequent sparse-viewer wording change leaves the finite move and search
code intact. Its complete graph comparison is
`viewer-wording/comparison-c582b0179dd95db326602d95a8cf956803c81b5568bf69db7ba5c6a27635521a.json`
under the final collection's `5193f442?` directory. It verifies the current
release graph `1357b5e0d1ccf831617f863ede130586ecb03313bfe78248410c83efabecef3c`.

Both mirrored Figure 22 continuations after the original bishop moved from
`(31,32)` to `(38,39)` are archived under
`audit-results/queen-liberation-2026-11-18/5aaaf744b6e3ce162a82f7dfa3ae0938f78fd358e7af6fcbde1a433eefe34c15/moved-repeat-gate-bishop/`.
The complete checked return branches, the subsequent quiet line to the
original White queen, and the unsupported later Black re-entry are in
`certificate-3f28d4bcc64bb5e64b7481bc09472c3dbb4b35e31c539d685d66d4ccb0de5c87.json`.
Run the adjacent `check-certificate.mjs` with Node from the repository root.

Release audit 9 executed the real phase searches on runtime
`ccdd189b56fc54158882b69711ebf5b4839baff69adc2ab025d7b330daa00c3c`.
The final compiler distinguishes a surplus replacement bishop from an
original gate bishop in custom setups. On the final runtime
`1f2b71f9c464c5037d6c5c0e5db2a1e171daa0ee54a6db9edcadcb226d50cf1c`,
the complete compiled policies matched all 371 real release base inputs and
their 1,777 pocket IDs. Under its directory inside
`audit-results/queen-liberation-2026-11-18/`, the inventory is
`gate-identity-equivalence/inventory-8d3489b3052a6101b9c4d0d37f342c83d9de677e21acd61e486397469c1c2fb5.json`.
Three independent complete phase replays across 4,280 actual Black replies
matched byte for byte. Their record is
`release-identity-controls/controls-9b2959d212620a87645cc6f8aa3c2265b0470cd6358716df51706ed20e439adc.json`.
Each subdirectory contains its reproduction script.

The same final directory contains the full normal-planning checks of the
left and right joined WHITE transition-entrance release-8 Interior 2 gap
in `joined-white-release-8/`. The complete report hashes are
`18d1d5feb6dc58298f64a5d2ad593140e8ea6c81356b5a5e7df2fbda9e4f0788`
and `1f8c1f9429662522a7dde5ad9cbf8fc291dded3d5ff7080e75749d51a216c740`.
From the checkout, run its `verify.mjs` with `l` or `r` to check the
selected physical bishop move, every physical White capture candidate and
the programmed White response with all normal planning retries.

The subsequent Figure 22 revision was collected on runtime
`5aaaf744b6e3ce162a82f7dfa3ae0938f78fd358e7af6fcbde1a433eefe34c15`
for both joined WHITE entrances. The audit recomputed all 120 projections
in those two sources. In the other sources the changed function returns at
its source check. The complete dependency comparison, checked source list and
independent full-row controls are
`unaffected-release-sources-34fbfbfc1cc5137064e05ec8e72b95be845c07b4c21540194e072ebb3827b6b2.json`
and
`release-identity-controls/controls-976a3d3ee72548ddae4eb1b69365af8d485a0ba0517ff909a2c8aae94d70c32e.json`
under this runtime. The later unsupported continuation through (39,40),
(27,32) and (38,41) is included for each hand in
`moved-repeat-gate-bishop/certificate-3f28d4bcc64bb5e64b7481bc09472c3dbb4b35e31c539d685d66d4ccb0de5c87.json`.

The previous White release strategy's last whole-corpus run, including its
21-ply JZ confinement counterexample, is preserved in
`audit-results/white-queen-release-audit-2a8c068ac688bbc2224eb14353c8f5f02cfa55eb5eca9bfda42a129d32a05076.json`.
It occupies 128,823,192 bytes. Its compact publication, guide, source hashes,
phase catalog and separately checked failing JZ play are indexed by
`audit-results/queen-liberation-2026-11-18/before-global-release-strategy/manifest-12077ec4e15ea82dba6e4e4f542a8ab138dc7490e1a2937685a02773234e9285.json`.
Both filenames include their exact byte SHA-256. The
[release results](white-queen-release-results.md) identify the strategy and
the complete search behind the tracked publication.

The November 18 shortened-route collection under runtime `31ef46ba…`
covered all 1,777 release projections. Its stronger 129,393,696-byte report is
`audit-results/white-queen-release-audit-2b8887c53fd91cce42a491752e6304a25053b9a64175d00163e196d9894b04af.json`.
Its catalog, compact publication and guide are indexed by
`audit-results/queen-liberation-2026-11-18/31ef46bad160ec184b460fe4b9456dbe287349d79307e3737e54990d3e2507ec/publications/manifest-6920f535c35d5bc994a0bcbe73c68b401e30d18ed322491e352e49c0c6d1bdca.json`.
It recorded 16 unsupported White responses at transition entrances and 46
in each of two JZ Interior 5 `release-4` starts. Both JZ frontiers exhausted
after 170,625 Black turns apiece, with those White responses unresolved. The
cases remain available alongside the results under that runtime.

The `unsupported-JZ-witnesses/` directory under that November 18 runtime
contains all 46 rejected-response histories for the `release-4` root with
both critical pawns and all 46 for the root with both absent. The two full
root reports matched the original collections byte for byte after passive
observation was added. The witness file SHA-256 digests are
`961d4472ac695a7ea20bbbd956343f50ab85963d31436dcc30e29b161605e2c2` and
`495fb2dadb90054f71c77f332d495337bca3ebe5abb41cbd787baa12532b9e65`.

An intermediate Figure 14 strategy used the square `(57,49)` and was
subsequently superseded by the author’s route through `(55,49)`. The same
two physical Black opening moves were checked under its historical runtime
`ecddd11a80f5730fc45104561f8fb316c2b60bc33fd8470b769b7298f6c0c826`.
Its `figure14-obstructed-opening/` directory holds both complete conditional
reports and the collector `check-prefix.mjs` (SHA-256
`2deea0cc17478c5b00ca7c74f0fac0b76460e629e202d9ec3c4cf8374f617112`).
The full report digests are
`b3ecdc792310580cf2b8fdd957a522d052b7a3d8edce44c375cdb661c86d1a95` and
`fab5e1d9af32df5ed2d6156c1363f6a03e191d610a557f456b1dd3ccf416a2aa`.
From the checkout, run the archived collector with the path to a text file
containing the absolute runtime directory and the base ID `release-4` or
`release-4-critical-both-absent`. It reads the preserved November 18 root
witness to select the two opening moves. Each resulting subtree tests every
legal local Black continuation from that opening.

The final JZ Figure 14 route uses `(55,49)` and can proceed directly to
`(55,43)` after capturing the bishop that obstructs the file. Its two complete
conditional searches and their portable collector, `check-prefix.mjs`, are
under `figure14-obstructed-opening/` in runtime
`487c1771ae32a3b3fb17595e1bc252ee13d9f03f269b9586b70d15d5316c96c4`.
The intact result has SHA-256
`e882c01b9e698ecfdafbcc8b0c864db8d546ae2f6785cc8e810502c020b27fc3` and
the both-absent result
`57a182bbbeae11cdd86b27efd1213f39e57e2206f087c5c1c1d43d161f6fa0c3`.
Each tested 3,832 downstream Black replies and reached 2,537 liberations,
with zero failures, unsupported responses or pending positions. On the
policy-13 play runtime
`07b1c310e5984e5ae8401dbbf20fc0b002326e59998b32deacbd96ebc2271c8a`,
the two fresh reports in the same subdirectory have SHA-256
`9a0fd3705c9f6459d9f98c996b1a8a2a7e4dd5ddd12acb396ebb3ee469508be0`
and `320a62422c77a0aa213065462a885acbaa3e3294aa9ebc39300c2d22a82e4f7f`.

In the policy-13 runtime the separate `conditional-mutual-bishop/verify.mjs`
replays the four physical Black moves that bring a defended bishop to
`(59,48)`. Both genuine starting positions end in liberation at ply 9
with the White wall bishop's immediate capture. The report SHA-256 is
`25c84759f85fcf976f12b51d36cc46ec30674f26dc73900494c20169d1f575d5`.
The report separately records 55 subsequent physical Black replies and one
pass per setup, including the original queen moves available afterward.

Release audit 9 reran those checks on runtime
`ccdd189b56fc54158882b69711ebf5b4839baff69adc2ab025d7b330daa00c3c`.
The two Figure 14 reports in `figure14-obstructed-opening/` have SHA-256
`d871deb2a4985c75453f7f59735cdf2cfb91780fa0b1235c216b83e5a0ab9277`
and `6426a767f01b4204d2aa303334d0aadf7fa951917f7f78c9625aca1942797e42`.
Each counts 2,371 newly mobile queens and 166 actual first queen moves
after required recaptures. The immediate wall-bishop report in
`conditional-mutual-bishop/` has SHA-256
`875a4c2967dadc5e8042f8cbb374c64ceeb6fb9bb96f0d9f95f9c73e54d18d56`.

All three conditional runs were repeated on the final
`5193f4426e2c6a47eef42bb431d1588af18f4ede71a7918b1b875c4ecf8fcca1` runtime.
Its `figure14-obstructed-opening/comparison-85b2c23f09ff1dc0a1927a70477e93c863a0afe31237ed66d303d96ab5abbe6e.json`
indexes the two complete search trees and the immediate ply-9 guardian
capture on both starts. Every searched row and physical witness matched.

In this historical Figure 22 collection, the release search recorded whether
the White queen took the pawn on `(38,41)` directly from `(39,42)`. The two
joined WHITE entrance sources used runtime
`73c93d7869f997d94f06cc4e49891dd25102fb6f632e427164278b3f45424af8`.
The two search-key variants have identical JZ behavior, as verified by the
local `jz-key-equivalence-12440f191fc4201f4eaad0244a4e8ed44f0454de951ab65c05d33ad29691f5ff.json`
certificate in that runtime. A complete eight-pocket JZ phase with 4,521
Black replies was also reproduced byte for byte under both versions.
The other 29 sources with authored release positions are covered by the
`source-equivalence-724f6726305155c00a3e8ef07c05a226feb76fba53cf35747e6be6a64130f9ad.json`
certificate in the `487c1771…` runtime. It records the specialized strategy
checks, the extracted capture compiler and two further complete independent
phase comparisons. The [release results](white-queen-release-results.md)
identify which actual collection supplied each part of the current report.

The November 19 policy-13 ordinary local collection is archived at
`audit-results/black-deviation-audit-d931bd8d5d29aeda0c3c4ec74b70b2c22fa3588660f8746b18740ddb4efc3426.json`.
It reproduced all 52 unsampled component rows, limits and totals after the
viewer diagnostic was updated. The immediately preceding collection under
the same one-partner rule is archived at
`audit-results/black-deviation-audit-09a477bf8428fe78b4efb8eadf70420e3bb6008abe7bc6afacd9a75b1d9ab1e8.json`.
All 52 complete component rows, totals and limits matched the preceding
collection with original gate-bishop identities at
`audit-results/black-deviation-audit-ceb67e6fc2cf18979de8ed9d0300fcab41fbb6908184a1fea04f03e3be4acc3a.json`.
Those rows also matched the earlier policy-13 collection at
`audit-results/black-deviation-audit-54d859f9d01426383d61c9c3e2d9766c2951cad86b4411c410f8494e2b780e8e.json`.
All 52 unsampled component rows and the effective limits matched the
November 19 policy-12 collection. Its full evidence is archived at
`audit-results/black-deviation-audit-1a1745fd58ddbccbaa543412684e3add9ee366a986fa83ce8b50be3d8f8fd874.json`.
All 52 full component rows, summary counters and search limits matched the
November 18 collection after recomputation on the `487c1771…` play runtime.
The November 18 ordinary local collection is archived at
`audit-results/black-deviation-audit-a201ef316f6d2f0d4bd97704f5c106ebc84dfd528ce49ac2b3db1bc64f2639f3.json`.
All 52 complete component rows matched the pre-repair ordinary collection
(`0269fe7603ba9094c38995414751067b16f72c62ec0da17afb52c712d55caaf4`).
Ordinary confinement uses its guardian response independently of release planning.
The November 19 policy-13 followup for all 16 larger JZ searches is archived at
`audit-results/black-deviation-local-followup-9a23bb6d3a8b2de33f102725ebc65be8724f3abf9570190522a541a49e75a327.json`.
The frozen collector, individual 32,768- and 1,600,000-edge attempts, original
input hashes, and the finite gate-geometry comparison for the final rule are
under `audit-results/nov19-confinement-policy13/`. All 16 complete larger rows,
including their recorded cases, matched the November 18 policy-12 archive at
`audit-results/black-deviation-local-followup-bd990bb746be5b8d2eaa9738204f452f08fec08882ed5d0bf609cff771d9fd3f.json`.
The filenames contain the full SHA-256 digests. Individual rows identify their
frozen runtime and exact limits. Earlier full archives include the policy-9
ordinary report `e443e4c4bd7f8ee15a4591614827ce513e0090e00af709bcf862a237d600f3d9`
and JZ followup `ba59664197d67aea4dc00cde2a1d96ddc1fad3c6d8e084d314435cebe9af0100`.

The November 18 release search before the clearance repair and its old limits
are archived locally under `audit-results/queen-liberation-2026-11-18/before-global-release-strategy/`.
The directory manifest has SHA-256
`12077ec4e15ea82dba6e4e4f542a8ab138dc7490e1a2937685a02773234e9285`.
The full archived search has SHA-256
`2a8c068ac688bbc2224eb14353c8f5f02cfa55eb5eca9bfda42a129d32a05076`.
Use the [release results](white-queen-release-results.md) for the current strategy.

The two conditional JZ searches that start at the actual decision on
`(36,51)` are under `conditional-clearance/` in release runtime
`31ef46bad160ec184b460fe4b9456dbe287349d79307e3737e54990d3e2507ec`
in `audit-results/queen-liberation-2026-11-18/`. The full file digests are
`5af452cd7a2233ce15270c347b0b970c7d1e665c6f4aea7e3f00fb5e8732fc18`
(both critical pawns present) and
`bdc7dff1ee74bad8ad2e190e486a0202c88bae84a7c03f5a8addd35d2dd37614`
(both absent). These subtrees verify the strategy at that reached position.
They are counted separately from the complete inventory's root searches.
The portable `conditional-clearance/run.mjs` in that archive has SHA-256
`8a3acf65476fe7880833020e9481f7b50f8d58d58bd1c50f598696881428d9ff`.
From its directory, run `node run.mjs 8` for the 16-ply prefix or
`node run.mjs 8 passes` for its all-pass continuation. Arguments 5, 6 and 7
repeat the 10-, 12- and 14-ply checks. The runner reads the frozen runtime
beside it. The two widest (10-ply) full reports have SHA-256
`dcdee475d504685832f09637bf65a2e2ada770ccd9979ec49e2288312ac27597`
and `a91217baa6738511b4dcb57b88da8004eaab4b116029de1058fcde267971d98b`
for the intact and both-absent cases, respectively.

The same runtime's `move-omissions/` directory contains the 371 unopposed
starting-position replays, SHA-256
`77466b1dfda7281014007437d3f8034e0a60b7ff8f88d4603b0faf1ccff3ed02`,
and the independent single-move removal results, SHA-256
`31225981cbf13ddff130738c07f81b3d9677e9e17f001175583cb79da5a03597`.
From that directory the following commands replay the selected interior and
check all quiet pawn and state-queen moves before liberation.

```powershell
node inspect-live-release-followthrough.mjs ../runtime ../options.json replays.json
node inspect-actual-release-shortcuts.mjs ../runtime replays.json omissions-check.json
```

The same two commands and verifier scripts are available under
`487c1771ae32a3b3fb17595e1bc252ee13d9f03f269b9586b70d15d5316c96c4/move-omissions/`
in the same collection. On this November 19 play runtime, `replays.json` has
SHA-256 `19a804ff520204293a06f4fac699846a6aa7f0368e4ba8a74927abdb6f059989`
and `omissions.json` has SHA-256
`c5a7c53fcb090992341dd6c22db0f990ed6d1807408f97259819207e6bada244`.
The first file records the live lines from all 371 authored openings with
Black passing. The second records the 1,389 individual removal trials and
the follow-up move check on all 302 queen liberations.
Both files reproduced byte-for-byte in `07b1c310…/move-omissions/` and
in `5193f442…/move-omissions/` on the final one-partner rule.

The JZ route's independent geometry checks are in
`audit-results/author-jz-route-2026-11-19/`. The full two-turn inventories
check both critical-pawn setups, each possible initial local Black turn,
the next turn after a pass, and each rank-41 clearance. The result on the
first implementation of the author's path has SHA-256
`7d089ea6bba865f3899306ac8586eb384622d4c2f06189084c139dfaba937bbd`.
Run `verify-route.mjs` in that directory with the absolute path of a frozen
`runtime/` as its argument. The script checks the runtime digest before
and after play.

`audit-results/queen-clearance-interventions-2026-11-19/` contains both
sampled timing cohorts and a standalone `compare.mjs`. Run it with the
`cohort-9c57efdb2dfa6211a1000ab2a4bc618c3044b4d197a433f45595121aa039cb11.json`
file followed by the November 18 and November 19 fingerprint directories.
The comparison of the November 18 strategy with the author's route and the
joined repeat-gate strategy (runtime `487c1771…`) has SHA-256
`c8bb852acd5a4b1cd01912578699ca0c1c33de40ab3785fa5cf0312d105df807`.
The earlier 169-intervention comparison on runtime `07b1c310…` has SHA-256
`9374f82dbba9cbf317a4e2103ba550c9393da7afaf6776ef94ca763b03d7dc82`.
Replaying all 169 cases on the final one-partner runtime `5193f442…` gave SHA-256
`517820cd6d7f3f072f10f8be87f73df639c9f65f31b3b50b949d50418b1c1d86`.
Every recorded move and outcome matched the earlier comparison. Against the
November 18 strategy, 166 cases reached the same intervening Black move.
Of those, 67 liberated a queen one White turn sooner and 99 took the same
number of turns, for a total of 1,558 White turns compared with 1,625.
In the other three JZ cases, the revised route departed from the recorded
prefix and liberated a queen on ply 11.

### Fixed White responses against passes and bishop interruptions

The frozen fixed-rule responder on Node 22.14.0 has fingerprint
`0ed1198622aba3a8c2ee0b67d1fd8d22711a50128a6abfe6ca90ec9824fa4dee`.
Its runtime, complete results and comparison script are under
`audit-results/fixed-white-response-2026-11-19/<fingerprint>/`.

Across 371 authored starts in 32 components, 302 original non-state White
queens became mobile, 6 lines ended in a Black king capture, 61 required
adjoining geometry and 2 required a WHITE input. After an additional abstract
Black pass, all 302 liberation positions supplied a physical move of an
original non-state queen. The collector probes that reply separately from
the played prefix. Every prefix and outcome matched the policy-13 run. Four
WHITE-input followthroughs in phases 7 and 8 now use the prescribed
`(27,29) → (27,30)`. Two HALT records differ in their response labels.

All 169 distinct bishop-interruption records matched policy 13 exactly,
including the subsequent moves and liberation squares. In 166 cases Black
reached the specified interruption and White freed a queen. In the three
remaining cases the programmed line had already departed from that prefix.
These runs cover the declared pass and single-interruption cohorts.

| Local evidence | SHA-256 |
| --- | --- |
| `replays.json` | `408fb26d13620b22bae6a379d8d1cdba4deb7261a031a169c2d8fb16770f5ada` |
| `before-after-f68cf476…json` | `f68cf4760e161e89958089e3702c06c938f926cb845c0d33b03f2a625e7de2e7` |
| `summary.json` | `28654f445b3174f8f31b074d68abb365b49d0d1363254811e99182772f408bf4` |

Reproduce the comparisons from the repository root with the archived inputs.

```powershell
$archive = 'audit-results/queen-liberation-2026-11-18'
$prior = "$archive/5193f4426e2c6a47eef42bb431d1588af18f4ede71a7918b1b875c4ecf8fcca1"
$first = "$archive/31ef46bad160ec184b460fe4b9456dbe287349d79307e3737e54990d3e2507ec"
$cohorts = 'audit-results/queen-clearance-interventions-2026-11-19'
$fixed = 'audit-results/fixed-white-response-2026-11-19/0ed1198622aba3a8c2ee0b67d1fd8d22711a50128a6abfe6ca90ec9824fa4dee'
node "$prior/move-omissions/inspect-live-release-followthrough.mjs" "$fixed/runtime" "$prior/options.json" "$fixed/replays.json"
node "$fixed/compare.mjs" "$cohorts/cohort-9c57efdb2dfa6211a1000ab2a4bc618c3044b4d197a433f45595121aa039cb11.json" $first $fixed
node "$fixed/compare-final.mjs" $fixed $prior $cohorts
```

The November 19 policy-13 register collection is archived at
`audit-results/register-queen-audit-f4724b4f8d95973d9a5898cb41bc1d11d65d13c4c50a10ec7ee4d64584328f44.json`.
It reproduced every complete row of the preceding one-partner collection at
`audit-results/register-queen-audit-65cad37322b451d9ebcd95729305cbcf6b0ff6a40e6c5857e5a3da5ac641fee0.json`.
All thirty full rows, their limits and summary matched the two preceding
policy-13 collections, with SHA-256
`5e709bedf5b085c4675bc444caf4552f8810d92db78aab76c4abcde4a4fed09e` and
`c87abf2fd423f77571cb8ca451991bfa9c9fb2210bc73b0e8a158c384bbfcbe4`.
The earlier policy-12 register report is archived at
`audit-results/register-queen-audit-095cb0579970dc7992f7dff844685e0946f2e7c419decc217bed3d1c3baeeb62.json`.
Every complete component row, the summary and the limits matched the
November 18 collection. The November 18 full report is archived at
`audit-results/register-queen-audit-faa71dce61b370bc5a1349c4beda5c37f39d1ef20983071935caebff0d8ec6a8.json`.
Every full component row matched the earlier collection under the same limits
and capture policy (SHA-256
`3fdc713b48d717340fe1cf3fd0476fa16ced0a45fb359ba4b2ded73e9b118bb1`).
The supplementary tactical samples are in `audit-results/nov18-register-targeted-unsafe/`.

An unchanged continuation may be retained after a metadata or scoped engine
change only with an explicit equivalence review. Record the original collection
runtime, changed files, exact retained-evidence digests, affected/reused source
inventories and validation. Do not claim that a retained graph was freshly
simulated. A sampled witness replay alone cannot justify equivalence of an
entire graph. If a search rule or White strategy changes, refresh its affected
evidence or leave that scope explicitly unresolved.

The 2026-11-11 cleanup preserves exact pre-change source/document bytes in
`audit-results/before-cleanup-2026-11-11/`, with a per-file SHA-256 catalog at
`catalog.json`. `archive-layout.json` maps original `test/` paths to the
non-discoverable `test-sources/` archive directory; the file bytes are unchanged.
Test snapshots must not be placed where Node's test discovery will execute
them. Replaced full reports and publication copies are also retained
locally with their digests. These optional archives are not needed to run the
current website. Concrete safety regressions remain in the tracked test suite.

The extended pipe archive remains byte-identical, SHA-256
`047d3d6da45d57bde99ceb361265e01b56cd97fa9ecbb1bcfb2d2c00b426bb29`.
It is the explicit exception to routine refresh: read, render or replay its
retained examples, but do not rerun, resume, deepen or reproduce its search
without an explicit user request for extended pipe-crossing testing.

## Reproduce or republish

Use the checked-out source revision, `dist/data/templates.json`, saved options
and recorded runtime together. Matching policy/schema numbers alone do not
identify the code that collected a report. Signed phase caches require matching
geometry, runtime and options; they are not automatically resumable frontiers.

These commands run actual bounded searches and may take substantial time:

```powershell
npm run audit:black
npm run audit:release
npm run audit:register
```

Their corresponding `:check` commands recompute full evidence and compare its
canonical digest against the saved publication. They do not merely check the
small retained sample. `npm run audit:black:report` renders saved JSON without
running any probe.

The release check bypasses phase checkpoints even if a directory is supplied.
When its runtime differs from the original, it reports both fingerprints and
compares all recomputed evidence with the original full digest, using the
recorded runtime attribution for that comparison. A different counter or
omitted witness changes the digest. Collection and checkpoint reuse continue
to require matching inputs.

Republish an existing full local report without searching:

```powershell
node tools/publish-audit-report.js --input audit-results/<full-report>.json --output dist/data/<public-report>.json
```

Use repeatable `--extra-case-id "<exact case ID>"` arguments to retain specified
replays in addition to the ordinary representative sample. The publication records
these IDs in `publication.extraCaseIds`. The November 11 release archive used
this option to retain the intact and both-critical-pawns-absent `release-2`
examples. The [release results](white-queen-release-results.md) list the
selection and reproduction details for the current publication. Selecting an
example changes neither the underlying search nor its full-evidence digest.

Use the recorded full filename and its corresponding publication. The publisher
archives the input, retains the declared representative coverage and rejects
an oversized output. Use `--sampling-scope report` for the current JZ standard
followup, whose sample covers the report-wide pocket/outcome/setup families.

A filtered diagnostic must write its report/checkpoint under ignored storage;
it does not replace the complete public inventory. For example:

```powershell
node tools/compile-register-queen-audit.js --source state_blocks/jz.txt --workers 1 --output .tmp/register-jz.json
```

Detailed release commands and effective per-phase limits are in
[release results](white-queen-release-results.md). Invoke Node directly when
passing flags from PowerShell, since an `npm.ps1` wrapper may consume them.
General testing and publication requests do not authorize the extended pipe
search; see [the archive policy](black-deviations.md#extended-pipe-crossing-runs).

The policy-11 JZ checks used the standard collector with
`--source state_blocks/jz.txt --arrangement "Interior 7"` and then
`--arrangement "Interior 8"`. Local coverage logs are
`.tmp/static-restrictions-jz-7.log` (SHA-256
`d94846813c68269a17052ad927bbb4ddefc7411291a9da95a0595b387f48ab94`)
and `.tmp/static-restrictions-jz-8.log` (SHA-256
`7e3789f4bb4203a89843b46afc7b5998d4cd6b779cc812f9e99b8392596e318d`).
Both used the ordinary ceilings of 1,024 nodes, 20,000 edges, 25,000 frontier
positions and 256 plies. These filtered runs have no effect on the published
standard inventory. The [validation record](validation.md) gives the counts and
the separate retained-example comparisons.

The policy-12 local checks use the same ordinary ceilings and Node 22.14.0.
Each command projects all interiors of the named component, permits Black
passes and prints the coverage for each projection.

```powershell
node tools/compile-black-deviation-audit.js --source state_caps/inc_state_top.txt > .tmp/white-pawn-chain-inc-standard.log
node tools/compile-black-deviation-audit.js --source state_blocks/black_input_gate.txt > .tmp/white-pawn-chain-black-input-standard.log
```

The respective log SHA-256 values are
`b19c4cb7448af89fdb0c33a17477ac5a6e869af54ad859da1a81c32bdd4441c3` and
`0d1493cbdba60d6e17c08fb52367f893659092fd4239c6c6d3a630de36888e9e`
(Windows PowerShell output encoding).

## Enforce size limits

Install the versioned hook once per checkout. Before each commit/push:

```powershell
npm run hooks:install
npm run check:size:worktree
git add --all
npm run check:size
```

The pre-commit hook checks the actual staged blobs and staged size policy, so
a small unstaged file cannot conceal a large staged file. Audit/log files are
limited to **3 MiB each and 6 MiB combined**, including unchanged tracked
files. Other new blobs are limited to **5 MiB**. An essential-data exception
requires an explicit path, size and rationale in
`tools/repository-size-policy.json`; bulk audit output cannot receive one.

If an unpublished commit contains oversized results, amend it before pushing.
A later deletion leaves its large blobs reachable in Git history. Inspect
`origin/main..HEAD` before a push. Do not increase limits, discard essential
policies or rewrite existing upstream history to evade this rule.
