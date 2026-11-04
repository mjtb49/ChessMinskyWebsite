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
browser. A fresh upstream checkout can display the totals, component interiors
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

The 2026-11-04 migration preserved these complete local inputs:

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

After this migration all eight tracked audit/report files total **5.02 MiB**,
down from **164.37 MiB**. The largest compact publication is **2.20 MiB**.
The standard GUI retains all 313 existing examples; the release GUI retains
239 of 1,979 examples, covering every component and the declared pocket/outcome
families, including JZ's critical-pawn setup alternatives. All 52 components
remain selectable. Exact totals come from the unchanged coverage inventories.

The release baseline still records 1,661 pocket variants and 117 inconclusive
variants. Its followup records 25 completed larger BLACK-input searches and
12 corrected-policy JZ projections; 336 JZ projections remain unrefreshed.
Publication changes do not change these outcomes. See
[release findings](white-queen-release-results.md) and
[standard followups](black-deviation-followups.md) for the actual results,
including the retained HALT failures after queen release.

## Reproduce or refresh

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
example, this reproduces a bounded current-policy BLACK-input pocket probe:

```powershell
node tools/compile-white-queen-release-audit.js --source state_blocks/black_input_gate.txt --arrangement "release-16@state_blocks/black_input_gate.txt@0,0/interior-3" --max-nodes 524288 --max-edges 8192 --edge-schedule 32768,131072,524288 --max-plies 128 --allow-black-pass --isolate-interiors --checkpoint audit-results/black-input-release-16.json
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
