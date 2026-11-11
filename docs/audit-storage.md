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

The saved policy-9 publications predate policy 10's absolute terminal king-capture
priority. They retain their exact counts and recorded policy; current GUI capture
diagnostics use policy 10 and do not refresh those searches. The implementation
checks and remaining evidence limits are recorded in [validation](validation.md).

| Publication | Meaning |
| --- | --- |
| [Standard local audit](../dist/data/black-deviation-audit.json) | Local Black actors and abstract passes, with register queens absent. |
| [JZ local followup](../dist/data/black-deviation-local-followup.json) | Strongest recorded attempts for the sixteen central-pocket standard configurations. |
| [Queen-release audit](../dist/data/white-queen-release-audit.json) | Authored release phases and pocket projections, with exact continuation outcomes. |
| [Register attack audit](../dist/data/register-queen-audit.json) | Relevant component attacks, enabled pawns, radius 15 and the author's 26-half-move horizon. |
| [Extended pipe archive](../dist/data/black-deviation-deep-audit.json) | Preserved one-off evidence under its recorded rules; its pending frontiers are not a task backlog. |

Construction templates, capture approvals, deviation policies, actor identity
rules and regression fixtures are essential project data. They must not be
removed to satisfy a size check. Compression of full dumps, Git LFS, base64
encoding and many small shards are not alternatives to this policy.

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

Republish an existing full local report without searching:

```powershell
node tools/publish-audit-report.js --input audit-results/<full-report>.json --output dist/data/<public-report>.json
```

Use repeatable `--extra-case-id "<exact case ID>"` arguments to retain specified
replays in addition to the ordinary representative sample. The publication records
these IDs in `publication.extraCaseIds`; counts, limits, full-evidence hashes and
failure retention remain unchanged. The current release report retains the intact
and both-critical-pawns-absent `release-2` endpoint examples this way; its
[reproduction commands](white-queen-release-results.md#evidence-reproduction-and-validation)
include their exact IDs. Collection and replacement provenance remains separate
from this publication-only selection.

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
