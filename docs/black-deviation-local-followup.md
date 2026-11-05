# Local-only Black deviation followup

These larger probes were collected under White policy 7 and have not been
rerun for policy 8. They already exclude register queens, and the added pawn
capture target is specific to BLACK Input, so neither correction changes their
JZ response rules. Their original runtime, limits and inconclusive labels are
preserved; they are reused bounded evidence, not newly completed searches.

The current standard audit leaves **16 JZ variants inconclusive**, all in
Interior 5, the shared dual-bishop gate. Larger searches of three variants
checked **344,497 Black turns**, including **24,579 abstract passes**, with no
local counterexample. All three still reached the expanded-state limit; none
closed. The remaining thirteen variants were not retested at this larger budget.

The [compact followup](../dist/data/black-deviation-local-followup.json) records
all sixteen unresolved identifiers, exact counters, options, runtime and input
hashes, and representative witnesses. The standard report's original counts and
options remain unchanged. Earlier queen-inclusive
[standard followups](black-deviation-followups.md) are separate historical
investigations; their failures and pending frontiers are not current-model results.

## Completed searches

Every row below is `state_blocks/jz.txt`, Interior 5. Register queens and their
deployments are absent. Black can pass; other interiors' Black actors cannot
initiate moves, while White still acts on the full board. Original immobility,
component confinement and cross-interior checks remain enabled.

| Original arrangement | Black turns | Abstract passes | Expanded states, including root | Pending states | Omitted states | Local result |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| `arrangement-0` | 113,872 | 8,193 | 8,193 | 7,952 | 0 | Inconclusive |
| `arrangement-2` | 116,753 | 8,193 | 8,193 | 9,184 | 0 | Inconclusive |
| `arrangement-8` | 113,872 | 8,193 | 8,193 | 7,952 | 0 | Inconclusive |

Each search allowed 8,192 additional expanded states, 200,000 continuation
edges, 25,000 frontier positions and 256 plies. The original standard limits
were 1,024 additional states and 20,000 continuation edges. Increasing only
the edge budget would not resolve these stops: the state limit was reached
before the edge limit in every completed attempt.

The three new frontiers contain 25,088 pending positions. The public inventory
also retains the original frontiers for the thirteen untested variants;
combining those explicitly identified old and new counts gives 74,508 pending
positions. These are counts within separate conditional analyses, not unique
positions across every variant. No pending or interrupted work is counted as
a completed test or successful release.

The independent exposed-entrance check still fails at **19 JZ entrance squares**
(43 of 62 eligible entrances have five safe defenders). A larger continuation
budget does not repair that structural obligation. Separate pocket searches
also do not prove that arbitrary interleavings of White's wall changes commute.

## Reproduction and full evidence

Full reports, collection metadata and compressed frontier checkpoints are kept
under ignored `audit-results/local-only-standard-jz/`. Publication metadata
identifies the content-addressed full followup archive. The published file
contains the complete unresolved inventory and recorded counters; it does not
ship the full queued search graphs.

This command repeats the first completed attempt without replacing the standard
report. Replace `arrangement-0` with `arrangement-2` or `arrangement-8` for the
other recorded attempts, and use distinct checkpoint filenames.

```powershell
node tools/compile-black-deviation-audit.js --source state_blocks/jz.txt `
  --arrangement "arrangement-0@state_blocks/jz.txt@0,0/interior-5" `
  --max-queens 0 --max-nodes 8192 --max-edges 200000 `
  --max-frontier 25000 --max-plies 256 --stop-after-counterexample `
  --checkpoint audit-results/local-only-standard-jz/repro-arrangement-0.checkpoint.json.gz
```

The production CLI enables pocket isolation and abstract Black passes. Exact
options and reproduction commands also appear beside each completed attempt
in the JSON. Checkpoints require matching code, geometry and options; only the
edge budget may increase on resume. Raising the state limit requires a fresh
search. The three completed attempts took about five minutes each while run
concurrently; that is an observed duration, not a future runtime guarantee.

No extended pipe-crossing search was run, resumed or deepened.
