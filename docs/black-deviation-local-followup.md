# Central JZ confinement

**16 of the 16 central JZ arrangements closed under White policy 15. 0 failed and 0 remain inconclusive.** The searches tested 7,412,686 Black turns, including 654,618 abstract passes. They expanded 654,618 states and retained 0 pending and 0 omitted positions.

Each arrangement starts with the original configuration of central Interior 5 in JZ. Black can use the pieces originally owned by this interior or pass. White responds on the full component. The audit checks confinement after each played move, including after a non-state White queen gains mobility. Each arrangement has one result below.

| Arrangement | Black turns | Abstract passes | Expanded states | Pending | Omitted | Result |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 0 | 475,674 | 41,984 | 41,984 | 0 | 0 | Closed |
| 1 | 475,674 | 41,984 | 41,984 | 0 | 0 | Closed |
| 2 | 469,489 | 41,808 | 41,808 | 0 | 0 | Closed |
| 3 | 475,674 | 41,984 | 41,984 | 0 | 0 | Closed |
| 4 | 475,674 | 41,984 | 41,984 | 0 | 0 | Closed |
| 5 | 382,810 | 33,597 | 33,597 | 0 | 0 | Closed |
| 6 | 475,674 | 41,984 | 41,984 | 0 | 0 | Closed |
| 7 | 475,674 | 41,984 | 41,984 | 0 | 0 | Closed |
| 8 | 475,674 | 41,984 | 41,984 | 0 | 0 | Closed |
| 9 | 475,674 | 41,984 | 41,984 | 0 | 0 | Closed |
| 10 | 469,489 | 41,808 | 41,808 | 0 | 0 | Closed |
| 11 | 475,674 | 41,984 | 41,984 | 0 | 0 | Closed |
| 12 | 475,674 | 41,984 | 41,984 | 0 | 0 | Closed |
| 13 | 382,810 | 33,597 | 33,597 | 0 | 0 | Closed |
| 14 | 475,674 | 41,984 | 41,984 | 0 | 0 | Closed |
| 15 | 475,674 | 41,984 | 41,984 | 0 | 0 | Closed |

Each search allowed up to 1,600,000 continuation edges, 131,072 expanded states, 100,000 frontier positions and 256 half-moves. Initial Black replies count separately from continuation edges. The [review GUI](https://mjtb49.github.io/ChessMinskyWebsite/black-deviation-review.html) lists every arrangement, and the [compact report](../src/data/black-deviation-local-followup.json) contains its exact search counts and limits.

The separate [queen-release audit](white-queen-release-results.md) covers authored state-queen setups and checks their first actual or potential non-state queen move.

## Reproduction

The following command tests arrangement 0. Substitute any arrangement number from the table to reproduce that row.

```powershell
node tools/audits/compile-black-deviation-audit.js --source state_blocks/jz.txt --arrangement "arrangement-0@state_blocks/jz.txt@0,0/interior-5" --max-queens 0 --max-nodes 131072 --max-edges 1600000 --max-frontier 100000 --max-plies 256 --stop-after-counterexample
```

The WHITE entrance shortcut changes how the state queen resumes a release after capturing a gate bishop. The confinement collector uses its own guardian responses. Blocking imports of the release code still allowed it to run 94 JZ turns in a targeted check. All 16 original full result files and their request hashes, including geometry and options, matched the current baseline. The 7,412,686 Black turns are the original searches.

The compact report identifies the runtimes used for collection and for the subsequent verification, with the file paths and hashes of all 16 searches. The full report is `audit-results/black-deviation-local-followup-0a728de1a87900da30cbc1de857e5a32f41c31bbb9008cd333a883fc6139e52b.json`. [Audit storage](audit-storage.md)
