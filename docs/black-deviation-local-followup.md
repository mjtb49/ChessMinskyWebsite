# Local-only Black deviation followup

This is the policy 13 confinement record. The current ordinary confinement
run and the current release retests have their own budgets and results.
[Ordinary confinement](black-deviation-results.md) · [Queen release](white-queen-release-results.md)

**16 of the 16 central JZ arrangements closed, 0 failed and 0 remain inconclusive.** White policy 13 and interior partition 3 produced 7,501,946 tested Black turns, including 639,506 abstract passes. The strongest completed attempt for each original arrangement contributes once. Together they retain 0 pending and 0 omitted positions.

Central Interior 5 covers 36 < x < 66 and contains both local gate bishops. Black can move actors in this pocket or spend a tempo elsewhere. White responds on the full component. The search continues checking confinement and original non-pawn immobility after White liberates a queen. Joint play across original pockets lies outside this model.

| Arrangement | Continuation edge budget | Black turns | Abstract passes | Expanded states | Pending | Omitted | Outcome |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 0 | 1,600,000 | 483,758 | 41,150 | 41,150 | 0 | 0 | bounded-no-counterexample |
| 1 | 1,600,000 | 483,758 | 41,150 | 41,150 | 0 | 0 | bounded-no-counterexample |
| 2 | 1,600,000 | 466,669 | 40,275 | 40,275 | 0 | 0 | bounded-no-counterexample |
| 3 | 1,600,000 | 483,758 | 41,150 | 41,150 | 0 | 0 | bounded-no-counterexample |
| 4 | 1,600,000 | 483,758 | 41,150 | 41,150 | 0 | 0 | bounded-no-counterexample |
| 5 | 1,600,000 | 381,756 | 32,578 | 32,578 | 0 | 0 | bounded-no-counterexample |
| 6 | 1,600,000 | 483,758 | 41,150 | 41,150 | 0 | 0 | bounded-no-counterexample |
| 7 | 1,600,000 | 483,758 | 41,150 | 41,150 | 0 | 0 | bounded-no-counterexample |
| 8 | 1,600,000 | 483,758 | 41,150 | 41,150 | 0 | 0 | bounded-no-counterexample |
| 9 | 1,600,000 | 483,758 | 41,150 | 41,150 | 0 | 0 | bounded-no-counterexample |
| 10 | 1,600,000 | 466,669 | 40,275 | 40,275 | 0 | 0 | bounded-no-counterexample |
| 11 | 1,600,000 | 483,758 | 41,150 | 41,150 | 0 | 0 | bounded-no-counterexample |
| 12 | 1,600,000 | 483,758 | 41,150 | 41,150 | 0 | 0 | bounded-no-counterexample |
| 13 | 1,600,000 | 381,756 | 32,578 | 32,578 | 0 | 0 | bounded-no-counterexample |
| 14 | 1,600,000 | 483,758 | 41,150 | 41,150 | 0 | 0 | bounded-no-counterexample |
| 15 | 1,600,000 | 483,758 | 41,150 | 41,150 | 0 | 0 | bounded-no-counterexample |

Each search allowed 131,072 expanded states, 100,000 frontier positions and 256 plies. Initial Black replies are counted separately from the continuation edge budget. The full report records source data, exact limits, individual counters and hashes for each selected and superseded attempt.

The previous policy-12 searches closed all 16 variants in 7,501,946 Black turns. Their full archive is preserved at `audit-results/black-deviation-local-followup-bd990bb746be5b8d2eaa9738204f452f08fec08882ed5d0bf609cff771d9fd3f.json`. Earlier policies and partitions remain identifiable in the report history.

## Hypothetical queen placements

The JZ release setup inventory also rejects **640 hypothetical White-queen
placements**, including **512 newly rejected configurations** since the split.
Every one places the White queen where an original Black pawn already attacks
it. There are 128 configurations at each of five squares: (28,44), (36,49),
(66,49), (36,53) and (66,53). None is an authored release-stop square. For
example, placing the White queen at (36,49) immediately permits the original
Black pawn at (37,50), owned by Interior 5, to capture into Interior 7.
The pre-placement Black setups pass confinement. These 640 cases test hypothetical placements of the state queen. The prescribed White replies in the 16 central JZ confinement searches produced zero failures.

## Reproduction and full evidence

The [compact followup](../dist/data/black-deviation-local-followup.json) contains all 16 inventories and representative replay cases. To repeat a particular row, use its arrangement number and continuation edge budget. For example, arrangement 0 used the following command.

```powershell
node tools/compile-black-deviation-audit.js --source state_blocks/jz.txt --arrangement "arrangement-0@state_blocks/jz.txt@0,0/interior-5" --max-queens 0 --max-nodes 131072 --max-edges 1600000 --max-frontier 100000 --max-plies 256 --stop-after-counterexample
```

The archived full report is `audit-results/black-deviation-local-followup-9a23bb6d3a8b2de33f102725ebc65be8724f3abf9570190522a541a49e75a327.json`. Per-attempt wrappers, input hashes, collector and original component hashes are in `audit-results/nov19-confinement-policy13/`. Node v22.14.0 used standard graph SHA-256 `43fce5e61cc0e06ae0a99a303c48d054dd6773618625ae09741acbc2bf136743`, from the frozen release snapshot `07b1c310e5984e5ae8401dbbf20fc0b002326e59998b32deacbd96ebc2271c8a`.

The final ordinary baseline is archived under SHA-256 `d931bd8d5d29aeda0c3c4ec74b70b2c22fa3588660f8746b18740ddb4efc3426` and uses standard graph `d3088379d00c9f1cbeda708d78098f663ded08ec28244b150cfd149707bfc4d3`. The gate-identity compiler preserved every ordered policy for 148 standard bases and 564 pocket projections. The subsequent single-partner rule yields identical play here. The two active gate bishops are the only ones on their square colour. The other five gate bishops stay on their setup squares unless captured, and none share a diagonal in any central JZ arrangement. The last runtime change revised a viewer message shown after a refused capture. The archived comparisons are `audit-results/queen-liberation-2026-11-18/1f2b71f9c464c5037d6c5c0e5db2a1e171daa0ee54a6db9edcadcb226d50cf1c/gate-identity-equivalence/inventory-8d3489b3052a6101b9c4d0d37f342c83d9de677e21acd61e486397469c1c2fb5.json` and `audit-results/nov19-confinement-policy13/one-partner-equivalence-5df0874d47082ee643e376aaaaef931b1382a3e91a8885186ebda97e08911cb0.json`.

All 16 independently repeated larger searches reproduced their complete policy-12 result rows, including all recorded cases. The row-by-row comparison is archived at `audit-results/nov19-confinement-policy13/comparison-policy12-669e5713cac4eb9ddd6e7437786c37ef7ede909cf157caa0b8d442090b2468ab.json`.
