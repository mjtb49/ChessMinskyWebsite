# Local-only Black deviation followup

These searches used **White policy 9**. They predate terminal king priority
(policy 10), the static blockade and state-queen capture rules (policy 11)
and their extension to successive pawn pushes outside HALT (policy 12).
Counts, witnesses and collection provenance below describe those searches.

All sixteen JZ central-pocket variants received fresh, larger searches under
White policy 9 and interior partition 3. They checked **3,484,150 Black
turns**, including **286,534 abstract passes**, with
**0 local failures**. **1 variant closed and
15 remain inconclusive**, with 44,488 pending
positions and 0 omitted positions. These totals select one
strongest completed attempt per variant; they do not count repeated prefixes
from earlier attempts twice.

The [compact followup](../dist/data/black-deviation-local-followup.json) records
every variant identifier, exact counters, actual options, evidence hashes and
eleven representative witnesses, covering both critical-pawn setup families.
The standard report retains its ordinary-budget counts. Criteria metadata was
updated to version 10 without rerunning these searches; the exact continuation
records and original collection fingerprints remain unchanged. The compact
publication records the prior full-report hash and retained-continuation digest.

## Scope and completed searches

The central JZ band, 36 < x < 66, is Interior 5 and contains both local gate
bishops. The left
band is Interior 7; the right band is Interior 8. All other areas keep their
identities. Every row below belongs to `state_blocks/jz.txt`, central Interior 5.

Register queens and their deployments are absent. Black may pass. Black actors
in other interiors cannot initiate moves in a projection, while White still
acts on the full board. Original immobility and confinement checks remain
enabled. Actual crossings are checked throughout the history; all available
cross-area targets are checked whenever Black is to move.

| Original arrangement | Black turns | Abstract passes | Expanded states, including root | Pending states | Omitted states | Local result |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| `arrangement-0` | 483,758 | 41,150 | 41,150 | 0 | 0 | Bounded search complete |
| `arrangement-1` | 200,026 | 16,374 | 16,375 | 2,882 | 0 | Inconclusive |
| `arrangement-2` | 200,027 | 16,351 | 16,355 | 3,666 | 0 | Inconclusive |
| `arrangement-3` | 200,026 | 16,374 | 16,375 | 2,882 | 0 | Inconclusive |
| `arrangement-4` | 200,026 | 16,374 | 16,375 | 2,882 | 0 | Inconclusive |
| `arrangement-5` | 200,026 | 16,284 | 16,286 | 2,727 | 0 | Inconclusive |
| `arrangement-6` | 200,026 | 16,374 | 16,375 | 2,882 | 0 | Inconclusive |
| `arrangement-7` | 200,026 | 16,374 | 16,375 | 2,882 | 0 | Inconclusive |
| `arrangement-8` | 200,026 | 16,374 | 16,375 | 2,882 | 0 | Inconclusive |
| `arrangement-9` | 200,026 | 16,374 | 16,375 | 2,882 | 0 | Inconclusive |
| `arrangement-10` | 200,027 | 16,351 | 16,355 | 3,666 | 0 | Inconclusive |
| `arrangement-11` | 200,026 | 16,374 | 16,375 | 2,882 | 0 | Inconclusive |
| `arrangement-12` | 200,026 | 16,374 | 16,375 | 2,882 | 0 | Inconclusive |
| `arrangement-13` | 200,026 | 16,284 | 16,286 | 2,727 | 0 | Inconclusive |
| `arrangement-14` | 200,026 | 16,374 | 16,375 | 2,882 | 0 | Inconclusive |
| `arrangement-15` | 200,026 | 16,374 | 16,375 | 2,882 | 0 | Inconclusive |

Every variant was first allowed 32,768 additional expanded states, 200,000
continuation edges, 100,000 frontier positions and 256 plies. None closed at
that budget. Arrangement 0 then resumed with the same state cap and a 400,000
edge cap: 390,110 Black turns left 1,194 pending
positions. Because that frontier had shrunk, a final fresh search raised its
limits to 65,536 additional states and 600,000 continuation edges. Its actual
result, 483,758 Black turns and
0 pending positions, is the arrangement-0
row above. Earlier genuine reports and their checkpoint hashes remain archived;
their counters are excluded from the current total.

The sixteen operational setups are distinct. Matching counts in several rows
do not justify treating their searches as a single proof. Pending positions are
counts within separate conditional analyses, not globally unique chess positions.
Separate pocket searches do not establish that arbitrary interleavings of
White's wall changes commute.

## Hypothetical queen placements

The JZ release setup inventory also rejects **640 hypothetical White-queen
placements**, versus 128 before the split: **512 newly rejected configurations**.
Every one places the White queen where an original Black pawn already attacks
it. There are 128 configurations at each of five squares: (28,44), (36,49),
(66,49), (36,53) and (66,53). None is an authored release-stop square. For
example, placing the White queen at (36,49) immediately permits the original
Black pawn at (37,50), owned by Interior 5, to capture into Interior 7.
The pre-placement Black setups pass confinement. These rejected, already
attacked queen placements are distinct from the authored continuation searches,
which recorded no local failure; they are not evidence that the prescribed
White policy actually chose those placements.

## Reproduction and full evidence

Full current reports, exact input metadata and compressed frontier checkpoints
are retained under ignored `audit-results/jz-bands-v3/`. Publication metadata
identifies the content-addressed full followup archive. The tracked compact
file retains every unresolved identifier and exact aggregate counters without
shipping full queued search graphs.

This fresh command repeats the larger ordinary attempt for one variant without
replacing the standard report. Substitute another arrangement number from the
table to repeat its corresponding setup.

```powershell
node tools/compile-black-deviation-audit.js --source state_blocks/jz.txt `
  --arrangement "arrangement-1@state_blocks/jz.txt@0,0/interior-5" `
  --max-queens 0 --max-nodes 32768 --max-edges 200000 `
  --max-frontier 100000 --max-plies 256 --stop-after-counterexample
```

For the final arrangement-0 attempt, use its identifier with
`--max-nodes 65536 --max-edges 600000`; other options remain the same.
The CLI enables pocket isolation and abstract Black passes. Exact commands are
also stored beside every result. A CLI-created checkpoint can be requested
with a new `--checkpoint` path. Checkpoints require matching runtime, geometry
and options; only the edge budget may increase on resume. Raising the state
limit requires a fresh search. The private collection's release-dependency
fingerprint is recorded explicitly and is not presented as a CLI checkpoint
signature.

The compact publication samples nonfailure examples across all sixteen attempts;
every counter, setup identifier, option and failure witness remains recorded.
It can be regenerated from its full archive without running searches:

```powershell
node tools/publish-audit-report.js `
  --input audit-results/black-deviation-local-followup-ba59664197d67aea4dc00cde2a1d96ddc1fad3c6d8e084d314435cebe9af0100.json `
  --output dist/data/black-deviation-local-followup.json --sampling-scope report
```

No extended pipe-crossing search was run, resumed or deepened.
