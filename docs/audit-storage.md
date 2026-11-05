# Audit storage and reproduction

The upstream repository contains compact review publications, not complete
audit dumps. This policy applies to every commit pushed to the remote, not
just the final checkout. Full results, search queues, runtime snapshots and
verbose execution logs stay in ignored `audit-results/` or `.tmp/`.

## What is retained upstream

Publications keep exact aggregate, component and pocket counts; phase and
setup inventories; search limits; policy/runtime provenance; unresolved-case
IDs; and representative replay examples across components, pockets, setup
families and outcome types. All retained failure witnesses are preserved.
Sampled example frequencies are their original frequencies, not estimates or
reweighted totals. The GUI reads aggregate counts from coverage metadata,
never by adding up the smaller selection of examples.

Repeated immutable replay metadata is stored once and reconstructed by the
browser. Publication inventories also use these same lossless shared values
and record tables: `decodeAuditReport` restores their ordinary arrays. This
includes every sampling record, omitted-preview identifier and source-row hash;
it does not omit additional evidence. Header hashes and archive paths remain
directly readable. A fresh upstream checkout can display the totals, component interiors
and representative moves without access to the local full reports. Sampling
does not close an unfinished branch, update a historical policy, or turn a
candidate sequence into an alternating-move proof.

Construction templates, capture approvals, deviation-policy code, original
actor rules, regression fixtures and explanatory documentation are essential
project data. They are not bulk audit logs and must not be removed to make a
size check pass. Full-dump compression, Git LFS, base64 encoding, or splitting
an exhaustive log into many files is not an alternative to this storage policy.

## Local full evidence and publication hashes

Before compacting an existing report, save its exact bytes under a
content-addressed filename in `audit-results/`. The publication records that
archive's path, original byte length and SHA-256 hash separately from the
hashes of the sampled publication. Original source-row hashes refer to the
full archived rows. They must not be presented as hashes of sampled rows.

The initial 2026-11-04 storage migration preserved these complete **historical,
queen-inclusive** local inputs:

| Full input | Original bytes | Original SHA-256 |
| --- | ---: | --- |
| Standard Black audit | 34,745,396 | `280995449a45e53e0368bc5f743fc01f81e5e297e9a02667da1f6a1709182840` |
| Queen-release baseline | 128,610,830 | `5d1c1bb2f5e349842af681473ffeb2d1dfe05dfe6ef00bf6cb9d8ce171b775b6` |
| Deeper release followup | 8,312,020 | `fc667d26abc01a9d6805a41cd3d84850778425d57c6fed3bbc1dfe997b07f0e3` |
| Larger standard followups | 134,760 | `f75123182f99600a29f7177605eb3d2e2c407125daf3d508f1045375d016c2f4` |

Each filename is its original basename followed by `-<SHA-256>.json`.
These local archives are optional in another checkout. The smaller public
files preserve counts and selected evidence; they are not byte-identical
copies of the full input. The small extended pipe-crossing archive remains
unchanged, with its original bounded-search labels and no new investigation.

At that migration, all eight tracked audit/report files totaled **5.02 MiB**,
down from **164.37 MiB**. The largest compact publication is **2.20 MiB**.
The standard GUI retains all 313 existing examples; the release GUI retains
239 of 1,979 examples, covering every component and the declared pocket/outcome
families, including JZ's critical-pawn setup alternatives. All 52 components
remain selectable. Exact totals come from the unchanged coverage inventories.

That historical release baseline records 1,661 pocket variants and 117 inconclusive
variants. Its followup records 25 completed larger BLACK-input searches and
12 corrected-policy JZ projections; 336 JZ projections remain unrefreshed.
Publication changes do not change these outcomes. See
[historical release findings](white-queen-release-history.md) and
[standard followups](black-deviation-followups.md) for the actual results,
including the retained HALT failures after queen release.

## Reproduce or refresh

The current White-policy-9 local collections use partition version 3. Their
complete local inputs are identified below; published byte sizes include the
lossless metadata sharing described above.

| Collection | Full local bytes | Published bytes | Full archive SHA-256 |
| --- | ---: | ---: | --- |
| Standard audit | 35,216,984 | 1,591,202 | `1d529a1c573bdb7000e13b998ef08648ec3b964d55a1fbbe8d356f73173a6948` |
| Queen-release audit | 130,905,709 | 2,315,519 | `18b84512a6864952144f2a6fbbecbb2ce0d3134f35b538efd72fb21b910fd002` |
| Larger JZ standard followup | 6,546,381 | 162,176 | `2d42b09e388f1b2a666a605216accd4bc6fe7f40177cfb0820313a4bdb5d8a3b` |
| Register attacks, preserved full model 3 | 1,916,281 | 576,212 | `fc269557b2e140858728bbaba3a8d2aa3478dd9e3ceb76bd1432f77b54396aac` |
| JZ radius experiment, model 4 | 113,349 | 48,111 | `a062b177b2dd68f8169d86ff705ae81a24b2f9383ec71a09a67044d9abed9466` |

The standard report retains all 208 recorded examples and all 564 arrangement
inventories. The release report retains 233 of 1,969 examples across all 1,777
pocket variants. All 371 base phases were freshly collected under policy 9;
54 JZ phases incorporate separately tested deeper central-pocket projections,
with the other seven projections unchanged. Their composition was checked
against a genuine complete eight-pocket run. Publication `collectionEvidence`
records the signed-phase catalog and composition provenance; these are not
claims that every projection was rerun at the larger budget. A cache-only
recollection of all 371 signed phases exactly reproduced the full-evidence
digest above. No policy-8 continuation was reused.

The JZ followup retains 11 representative witnesses, every setup and ownership
map, and exact counts for all 16 completed attempts: one variant closed and
15 remain pending. Its opt-in report-wide sampling preserves each component,
pocket, outcome and critical-pawn setup family. Use `--sampling-scope report`
when republishing that followup from its full archive. Register-queen full and
radius-focused collections have separate scope and provenance in
[the register audit record](register-queen-audit.md).
The separate radius experiment preserves its actual model-4 runtime and
omitted-continuation counts. It does not replace or relabel the full model-3
inventory. All twelve tracked audit/log files total **6,223,139 bytes
(5.93 MiB)**, below the unchanged 6 MiB limit. Lossless sharing saved 179,506
bytes across the four refreshed main publications without changing any
published evidence or provenance inventory.

The following archives are **historical**, retained for provenance. The earlier
White-policy-8 standard collection preserves its full **33,649,118-byte**
report at
`audit-results/black-deviation-audit-69929d099db7abc406481ba10e07db4de90202304b19ba2bb872003f8ab0eecf.json`
(SHA-256 is the filename suffix). Its **1,608,704-byte** publication retains
208 representative records and exact totals for all 532 arrangements.
All 52 sources were rerun at their ordinary limits.
The policy-8 local-only release collection preserves its full **124,235,922-byte**
report at
`audit-results/white-queen-release-audit-eea3a168fb66abeca0079fd4c90771e57938cbde80c929d104e81567cff01c1e.json`.
Its **2,359,198-byte** publication retains 225 of 1,853 representative records,
all 1,661 variant inventories, and all 54 budget-limited IDs with their exact
10,220 pending positions. It does not publish the full search graph.
BLACK Input and the two-pocket gate pilot were rerun. Fifty sources retain
their previous continuation evidence after signed-input and exact-result
comparisons; only their entrance metadata was refreshed. The JSON's version-2
`evidenceRefresh` records that distinction, original and current runtime digests,
unchanged continuation hashes and the source-specific equivalence review. It
explicitly discloses that no old per-file runtime snapshot was available. The
previous policy-7 full archive remains preserved under hash
`f33e66931e89f972767a7ffd54f70fcd72dc864ff7f587057a81f4017f5f7cac`.
The version-2 register-queen audit preserves **1,616,191 bytes** at
`audit-results/register-queen-audit-5a5e1d747d82681b1c8c1ed5de5d96fbdb40083b7bdcbc319d6ae1efd4155bd5.json`.
Its **520,496-byte** publication retains 61 histories and exact coverage for
all 30 sources. Its earlier version-1 collection remains locally archived;
unsafe recapture failures in that old policy are historical.
The earlier JZ followup recorded sixteen unresolved standard identifiers and
three larger completed attempts in a 102,801-byte publication. The
[current JZ followup](black-deviation-local-followup.md) supersedes those attempts
and preserves their provenance separately.
The separate [exposed-entrance report](../dist/data/exposed-entrance-audit.json)
keeps every failing entrance coordinate and the exact coverage counts. Its
631 structural failures are not local-continuation counterexamples.

All 52 components remain available in both primary review inventories. The
current release publication covers every authored phase, including both JZ
critical-pawn conditions. A budget-exhausted individual phase is still inconclusive; complete
inventory coverage does not mean complete search closure. [Validation details](exposed-audit-run.md)
record the runtime digests, commands and separate structural failures.

Use the checked-out source revision, `dist/data/templates.json`, saved options
and declared runtime fingerprint together. A current-policy rerun need not
reproduce historical-policy counts. Exact historical reproduction requires
the matching archived runtime; a hash alone does not supply its source files.
The public unresolved inventory identifies each arrangement and pocket, its
tested limits, collection policy and incomplete work.

Ordinary collectors archive their complete results locally and publish only
compact GUI data. These commands run actual searches and can take substantial
time; rendering saved reports does not:

```powershell
npm run audit:black
npm run audit:release
npm run audit:exposed
npm run audit:register
npm run audit:black:report
```

Republish a locally preserved full report without running any search:

```powershell
node tools/publish-audit-report.js --input audit-results/<full-report>.json --output dist/data/<public-report>.json
```

Use the recorded content-addressed filename for `<full-report>` and the
corresponding public report name. Publication archives the input before
writing the compact output and rejects an output above the per-file limit.
White-only candidate previews may also be sampled for arrangements without a
published replay case; their IDs, setups, counts and limits remain available,
and omitted preview IDs are recorded explicitly.

Use a filtered diagnostic when investigating one declared obligation. For
example, this runs an ordinary-budget current-policy BLACK-input pocket probe:

```powershell
node tools/compile-white-queen-release-audit.js --source state_blocks/black_input_gate.txt --arrangement "release-16@state_blocks/black_input_gate.txt@0,0/interior-3" --max-nodes 8192 --max-edges 8192 --max-plies 128 --allow-black-pass --isolate-interiors --checkpoint audit-results/black-input-release-16.json
```

Filtered diagnostics do not replace the complete public inventory. Keep their
checkpoint paths and redirected output under ignored local storage. Completed
phase caches require matching runtime, geometry and options; they are not
automatically resumable frontiers. `--check` recomputes evidence and checks
its canonical full-evidence digest against the recorded publication, rather
than pretending a sample contains every searched branch.

Do not run or resume the archived extended pipe-crossing audit as part of
publication, size reduction or routine validation. Its separate explicit
authorization rule in [AGENTS.md](../AGENTS.md) still applies.

## Enforce the limits before committing

```powershell
npm run hooks:install
npm run check:size:worktree
git add --all
npm run check:size
```

The versioned pre-commit hook checks the actual staged blobs and staged size
policy, so a smaller unstaged working copy cannot conceal a large staged file.
Audit/log files are limited to 3 MiB each and 6 MiB together, including
unchanged tracked files. Other newly staged blobs are limited to 5 MiB.
An essential-data exception requires one explicit path, maximum size and
rationale; bulk audit output cannot receive an exception.

If an unpublished commit contains oversized results, amend that commit before
pushing. Adding a later deletion leaves the large blobs reachable in Git
history. Inspect the commits and blobs in `origin/main..HEAD` before the final
push. Existing upstream history is not rewritten by this migration.
