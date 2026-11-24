# Audit storage and reproduction

The repository contains compact review publications. Complete audit output,
search queues, checkpoints, runtime snapshots and verbose logs belong in
ignored `audit-results/` or `.tmp/`, never in a commit. This policy applies to
Git history as well as the working tree.

The [victory march replay collection](victory-march.md) contains selected
physical self-play games. Run `npm run probe:march` to write a fresh collection
to `.tmp/victory-march-games.json`. Running
`node tools/probe-victory-march.js --publish` replaces the
served examples and saves the preceding publication under
`audit-results/victory-march/<sha256>.json`. The served JSON identifies the
machine definitions, runtime digest and per-game bound.
The November 24 collection has 28 sampled games in 931,936 bytes, SHA-256
`2bd21dd0855f78b5baf2f46e47a1be49257d808cf99b60488b87dad386921bca`.
Node 22.14.0 collected them with source and geometry digest
`b4d19f0caa99335662b4c1c7c5b3db066ca0cd036a38288b7f172a8ed08fd737`.
Twenty-seven games retained their physical plies. The JZDEC pair-exchange
game changed on ply 119 when a replacement queen took the surviving
interceptor after Black moved its king.
The preceding 28-game collection, before White checked every register ahead
of a quiet march move, is archived at
`audit-results/victory-march/692c6740ffa9485b076e15e2e45673af7f21dcb69fcd6a8eb389b338e3493d9a.json`.
The 26-game collection before the two-HALT examples is archived at
`audit-results/victory-march/58510009fb09cb055d642bd2323dea43e6c8dbf500bd04f10774292bb82d8269.json`.
The earlier 19-game collection is archived at
`audit-results/victory-march/ea17b868567f6b8e6534a50b07e962c82e2a0e2acb0c1b898dfa3c4c91e4c1fa.json`.
Use `node tools/probe-victory-march.js --large` to regenerate just the seven
larger-board games in `.tmp/victory-march-large.json`. In each scripted
interposition the record includes the real Black waiting move used on the
comparison board, the proposed White ray, and White’s reply to the actual
Black move. Interceptions in those scripts identify the traveller’s origin.

The [first-departure inventory](march-component-escapes.md) gives the source
release witnesses, reproduction commands and the location of the full
activation-to-exit results in ignored local storage.

The independent crossing geometry inventory can be reproduced with
`node tools/probe-march-crossing-geometry.js`. The full result is saved in
`.tmp/march-approach-inventory.json`, SHA-256
`beb96596964b106f06e3ef0c2ddfd7b0ee80862893e3ade996fcb7c44cf08d1f`
(8,975,170 bytes, Node 22.14.0). The previous three-machine inventory is
preserved at `audit-results/victory-march/84374bd4233fd8f3bea97d8da37d499f84888578f103d430f46a70963c1dcca6.json`.
The [march notes](victory-march.md) give the results for all 3,997 crossings
and 15,988 sectors across nine machines. A positional argument such as
`collatz-20` runs one board and saves a separate file in `.tmp/`.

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

## Current publications

The main viewer's optional green capture overlay compiles the shared signed
reviews with `npm run web:reviews`. Format 2 shares identical capture rows
across signatures. All 29,974 rows under the 143 signatures were compared
with the preceding publication, including their order and move details.
The packed file contains 4,818 distinct rows and has SHA-256
`f3039927d1b35ae0ad2788250a50da7e2ee42b3853847c7506aecd1f978813d1`.
The preceding expanded publication is archived locally at
`audit-results/capture-overlay/fbdfab5a0e76c410e3c0d922d6e38019a0cdb28065f285450f1e2ef0bb7a7f20.json`.

| Audit | Scope and evidence |
| --- | --- |
| [Ordinary confinement](black-deviation-results.md) | Local Black actors and passes. The standard run covers 52 components. |
| [Central JZ confinement](black-deviation-local-followup.md) | Larger searches of the sixteen central-pocket configurations at the policy and bounds recorded there. |
| [White queen release](white-queen-release-results.md) | One current result per authored setup. After the first state-queen capture of a Black pawn, physical Black replies come from its original interior. |
| [Register attacks](register-queen-audit.md) | Three outside queens and enabled local pawns, with radius 15 and the author's 26-half-move horizon. |
| [Extended pipe crossings](black-deviations.md#extended-pipe-crossing-runs) | Author-designated archive. The four crossings retain their recorded evidence and scope. |

`publication.archivePath` identifies the full local JSON. Use
`publication.originalReportHash` to verify the exact file bytes.
`publication.fullEvidenceSha256` identifies the canonical evidence used by
the full reproduction checks. A source-selective refresh records its
provenance separately from those deterministic results.

| Full local evidence | SHA-256 |
| --- | --- |
| Ordinary confinement | `2c7ef4be007356e8d1d8f12176f6e32ca18b339eb12c95b285a9935424ecc5f5` |
| Central JZ confinement | `0a728de1a87900da30cbc1de857e5a32f41c31bbb9008cd333a883fc6139e52b` |
| Register attacks | `eca7804ed0efbbb2a2a0069697501382990113b0cc3ee5583e06f927e0caece5` |

After the WHITE entrance shortcut, the ordinary confinement audit reproduced
both entrance rows, each with 5,041 Black turns. The register audit excludes
transition components. Both safety collectors use synchronous capture rules.
The publications record the collection runtime and full request and result
hashes for all 52 ordinary components, all 30 register roots and all 16
central JZ searches. Each hash in the table identifies the full local report.

The queen-release publication covers 371 authored starts. Both WHITE-input
transition entrances use fresh searches for all ten starts per hand. For the
other 351 starts, a content-addressed certificate links each original native
checkpoint to the current rules. It verifies the source guards, the frozen
executable dependency graphs, the full phase inputs and limits, and every
unsampled witness group. The compact publication records each reused start's
original runtime fingerprint and SHA-256 of the full measured phase row.
The certificate also records the native checkpoint file hashes. The current
totals, full evidence path and
SHA-256 appear in the [queen-release results](white-queen-release-results.md).
A full `audit:release:check` recomputes every start using the installed runtime.
[Release publication](../dist/data/white-queen-release-audit.json)

## Reproduce a collection

```powershell
npm run audit:black:check
npm run audit:release:check
npm run audit:register:check
```

These commands run the ordinary audits and compare full evidence, including
unsampled rows, with the corresponding publication. The release check
bypasses saved phase checkpoints. Use the corresponding commands without
`:check` to collect and publish a fresh inventory. Use
`npm run audit:black:report` to render the saved standard report. See the
[deviation guide](black-deviations.md#commands) for worker options and
single-source diagnostics.

Preserve full records under ignored `audit-results/` before replacing the
public file. Keep temporary filtered probes and checkpoints there or in
`.tmp/`. To compact a complete local report:

```powershell
node tools/publish-audit-report.js --input audit-results/<full-report>.json --output dist/data/<public-report>.json
```

The publisher records the full digest and the samples it retained. Use
repeatable `--extra-case-id` arguments to retain particular witnesses.
Keep the current policy, geometry and unresolved inventory visible in the
public report. General audit commands do not authorize extended pipe testing.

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
