# Black intrusion audit results

Generated from the saved v2 audit reports. `npm run audit:black:report` renders these saved files without executing any probes.

**Author instruction, 2026-10-30: the extended L/R pipe-crossing investigation (with and without leaks) is an archived one-off. Do not rerun, resume, deepen, or reproduce it without an explicit user request for extended pipe-crossing testing.** This includes `--deep-pipes --check`, equivalent large-budget filtered searches and automated extended probe paging. General requests to run tests or refresh reports do not authorize those operations. The author has high confidence in these four crossings under the current White recapture policy. Preserve the bounded-search labels as historical evidence; pending frontiers are not a task backlog. See [the archive policy](black-deviations.md#extended-pipe-crossing-runs).

Inventory: **52 tested components** and **164 local arrangements**. Single Pieces are excluded. Components, including HALT before and after state-queen arrival, use at most three register queens total, including resident queens. Transition-area components use zero register queens.

The audit evaluated **3,057,911 Black-move probes** and **580,664 White replies**, including **4,483 authored quiet HALT continuations**. Initial coverage comprises **530,780 queen-entry destinations** and **5,277 local Black moves**; the graph then evaluated **2,521,854 continuation probes**.

Pawn exploration includes **66,808 moves**, **6,564 captures**, **18,608 blocked outcomes**, and **0 surviving arrivals on the bottommost row**. An unrecaptured move or temporary blockage is not itself a pawn failure. Other attackers remain available to unlock a pawn.

The search expanded **74,607 states**, merged **874,724 repeated states**, and reached at most **128 Black turns**. There are **1,963,276 pending frontier states** and **104,131 states omitted at depth/frontier limits**. **38 tested components have an unfinished search**. These counts describe the bounded graph, not independent construction bugs.

Per-arrangement limits: 256 plies, 1,024 additional expanded states, 20,000 continuation probes, 25,000 pending states, and a work quantum of 16 moves. Finite exterior motion and uncertain region metadata can impose additional limitations. A failure is a counterexample to the selected local criterion and White replies, not proof that Black wins an assembled machine.

## Outcomes of every recorded probe

Each probe receives exactly one outcome label below. Each complete column sums to its saved Black-move count; the renderer checks that equality. The two searches overlap, and earlier budget passes and reproducibility checks revisit the same probes. Do not add these columns or earlier runs as independent scenarios. Pawn-move, capture and blockage counters elsewhere are overlapping measures, not additional outcomes.

| Outcome | Standard inventory | Extended crossings (archived) | Meaning |
| --- | ---: | ---: | --- |
| `black-king-captured` | 44,938 | 0 | White captures Black's king under the viewer's ending convention. |
| `existing-gate-guard-push` | 33,924 | 0 | An originally available guard push is deferred; the altered gate context remains unverified. |
| `gate-guard-pawn-push` | 520 | 0 | The designated guard push defers its obligation until the state queen arrives. |
| `halt-winning-continuation` | 4,483 | 0 | The HALT state queen makes its authored quiet threat. |
| `local-piece-recaptured` | 174,536 | 162,929 | White captures the moved local Black piece. |
| `pawn-blocked` | 17,942 | 209,725 | The pawn is blocked for now; other attackers can still unlock it. |
| `pawn-continues` | 2,321 | 241,604 | The surviving pawn remains unresolved by this probe. |
| `permitted-crossing-entry` | 27 | 74,763 | A permitted internal crossing queen remains live for follow-up analysis. |
| `queen-entry-continues` | 1,764,977 | 2,935,695 | Queen survives on an allowed approach/transit square; follow-ups remain relevant. |
| `queen-recaptured` | 199,085 | 60,835 | White captures the moved register queen; fewer than three queens have been captured in this line. |
| `quiet-local-move` | 657,536 | 0 | Local Black motion continues without a supplied capture. |
| `third-queen-recaptured` | 157,622 | 1,096,085 | White captures the third register queen in this line; local Black pieces can remain active. |
| **Total** | **3,057,911** | **4,781,636** | Counts cover all saved probes, not just retained witnesses. |

## Standard probe coverage by component

| Component | Arrangements | Black probes | White replies | Pawn moves | Pawn captures | Maximum Black turns |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| State Caps/INC State Top | 6 | 162,383 | 17,120 | 847 | 0 | 76 |
| State Caps/JZDEC State Top | 8 | 261,345 | 24,876 | 1,512 | 0 | 103 |
| State Caps/Black Input State Top | 5 | 126,738 | 16,844 | 1,204 | 0 | 35 |
| State Caps/HALT State Top | 6 | 93,454 | 53,556 | 43 | 0 | 38 |
| Misc/INC State Middle | 5 | 119,128 | 18,506 | 1,158 | 0 | 43 |
| Misc/JZDEC State Middle | 7 | 183,830 | 27,468 | 1,826 | 0 | 58 |
| Misc/Black Input State Middle | 3 | 70,506 | 9,033 | 437 | 0 | 28 |
| Misc/HALT State Middle | 1 | 21,860 | 2,607 | 0 | 0 | 10 |
| State Caps/INC State Bottom | 3 | 81,584 | 16,485 | 2,659 | 0 | 18 |
| State Caps/JZDEC State Bottom | 7 | 259,306 | 47,897 | 6,297 | 0 | 30 |
| State Caps/Black Input State Bottom | 4 | 107,217 | 21,270 | 3,802 | 0 | 21 |
| State Caps/HALT State Bottom | 1 | 20,364 | 7,236 | 1 | 0 | 12 |
| Transitions/Transition Entrance-R | 2 | 369 | 66 | 20 | 8 | 7 |
| Transitions/Transition Entrance-L | 2 | 369 | 66 | 20 | 8 | 7 |
| Transitions/Transition Entrance-R with White Input | 3 | 54,509 | 5,561 | 1,683 | 300 | 31 |
| Transitions/Transition Entrance-L with White Input | 3 | 54,509 | 5,561 | 1,683 | 300 | 31 |
| Transitions/Transition Exit | 3 | 19,160 | 6,017 | 3,226 | 0 | 14 |
| Transitions/Transition Exit-R | 2 | 222 | 70 | 44 | 0 | 5 |
| Transitions/Transition Exit-L | 2 | 222 | 70 | 44 | 0 | 5 |
| Transitions/Transition Exit-START | 1 | 0 | 0 | 0 | 0 | 0 |
| Transitions/Transition Exit with White Input | 3 | 19,160 | 6,017 | 3,226 | 0 | 14 |
| Transitions/Transition Exit-R with White Input | 3 | 19,160 | 6,017 | 3,226 | 0 | 14 |
| Transitions/Transition Exit-L with White Input | 2 | 222 | 70 | 44 | 0 | 5 |
| Transitions/Transition Exit-START with White Input | 2 | 222 | 70 | 44 | 0 | 5 |
| Transitions/Horizontal White Input Connector | 2 | 35,656 | 3,742 | 994 | 160 | 31 |
| Transitions/Diagonal Turn-L | 2 | 669 | 211 | 243 | 0 | 10 |
| Transitions/Diagonal Turn-R | 2 | 687 | 211 | 261 | 0 | 10 |
| Transitions/Diagonal Merger-L | 2 | 669 | 211 | 243 | 0 | 10 |
| Transitions/Diagonal Merger-R | 2 | 687 | 211 | 261 | 0 | 10 |
| Transitions/Crossing | 1 | 46 | 22 | 12 | 0 | 6 |
| Transitions/Diagonal Pipe Quantum | 1 | 0 | 0 | 0 | 0 | 0 |
| Misc/Wall Bottom Right Corner | 1 | 20,133 | 8,547 | 11 | 1 | 9 |
| Misc/Wall Bottom Left Corner | 1 | 20,336 | 4,807 | 1 | 0 | 10 |
| Misc/Wall Hole-R | 1 | 20,087 | 9,395 | 223 | 34 | 23 |
| Misc/Wall Hole-L | 1 | 20,087 | 10,113 | 205 | 38 | 12 |
| Misc/Wall Right T | 1 | 20,128 | 10,480 | 22 | 2 | 14 |
| Misc/Wall Left T | 1 | 20,331 | 5,154 | 2 | 0 | 14 |
| Misc/Wall Top Right Corner | 1 | 20,111 | 9,927 | 41 | 12 | 13 |
| Misc/Wall Top Left Corner | 1 | 20,296 | 4,176 | 3 | 0 | 16 |
| Misc/Wall horizontal | 1 | 20,188 | 6,604 | 1 | 0 | 12 |
| Misc/Wall vertical | 1 | 11,645 | 6,689 | 0 | 0 | 9 |
| State Blocks/Black input gate | 8 | 173,613 | 37,910 | 4,163 | 664 | 44 |
| State Blocks/JZ | 32 | 729,528 | 108,624 | 15,996 | 2,788 | 50 |
| State Blocks/Gate Bottom to Top | 3 | 61,266 | 13,684 | 523 | 6 | 22 |
| Misc/Pipe-L (leak) | 1 | 20,427 | 6,215 | 339 | 300 | 10 |
| Misc/Pipe-L (no leak) | 1 | 20,350 | 6,839 | 72 | 22 | 9 |
| Misc/Pipe-R (leak) | 1 | 12,151 | 4,251 | 1,812 | 345 | 60 |
| Misc/Pipe-R (no leak) | 1 | 11,682 | 4,373 | 1,962 | 194 | 59 |
| Misc/Pipe Quantum | 1 | 20,003 | 8 | 0 | 0 | 128 |
| Transitions/50-Move-Rule Gate  | 5 | 55,620 | 14,372 | 3,469 | 797 | 27 |
| Transitions/Bishop Lock | 1 | 4 | 0 | 0 | 0 | 2 |
| Transitions/50-Move-Rule Gate-START | 4 | 45,672 | 11,405 | 2,903 | 585 | 21 |

Zero probes means the selected zero-queen fixture had no legal local Black move; it is not evidence about every assembled context. Maximum depth describes the deepest explored line, not all move orders at that depth. The component findings below retain pending and omitted counts.

## Saved evidence and inspection

| Saved artifact in `dist/data/` | Coverage | Retained records |
| --- | --- | ---: |
| [black-intrusion-audit.json](../dist/data/black-intrusion-audit.json) | 3,057,911 probes; 52 components; 164 arrangements | 273 representative histories |
| [black-intrusion-deep-audit.json](../dist/data/black-intrusion-deep-audit.json) | 4,781,636 probes; 4 crossings; 6 arrangements; archived one-off | 46 representative histories |
| [assembled-pawn-intrusions.json](../dist/data/assembled-pawn-intrusions.json) | 39 placements across 5 positions | 66 initial pawn cases |
| [assembled-boundary-verification.json](../dist/data/assembled-boundary-verification.json) | 3 component sources across 5 positions | 56 placement/witness combinations |

The JSON records `coverage.outcomesByKind` for every component, `byDepth` probe totals, `arrangementCoverage` counters/limits reached and frontier counts, plus representative `cases`. Search settings reside in `options` and each row's `effectiveOptions`. The summaries account for every probe; a separate history for every probe was deliberately not stored. Reading those counters or replaying a retained case needs no search. Browsing other individual probes reconstructs search prefixes and is not an archive-only inspection; automated extended paging requires the explicit request above. Local compressed checkpoints preserve unfinished search state, not a complete historical probe log, and stay outside the served website.

## Inspectable records

The artifact retains **273 representative witnesses**, with up to 8 case kinds per component. This is a storage limit, not the number of searched probes. In the [Black intrusion reviewer](../dist/black-intrusion-review.html), **Browse tested scenarios** computes pages of 50 individual outcomes in a worker, including ordinary moves, captures and nonterminal continuations. The worker replays the bounded search to the requested page; the browser does not download every move history.

Use the [manual sandbox](../dist/black-deviation-sandbox.html) to continue an experiment with your own Black moves, and the [guardian inspector](../dist/white-guardian-review.html) to inspect the compact White response roles. Region overlays show authored geometric interior, finite entry rays through their first White cap, special entrance thresholds and allowed transit; uncertain regions remain explicit.

## Altered JZ phases and connected corridors

JZ is tested intact and with the critical pawn at `(26,51)`, `(76,51)`, or both absent, crossed with every authored local phase. The absence is an explicit initial condition, not an asserted earlier capture sequence. JZ and Black-input outward-facing pockets use their authored entrance/exterior thresholds.

The WHITE-input entrance and horizontal connector tests include a concrete entrance–connector–connector–exit chain. Each neighboring Black actor can move; White guardian exceptions retain their original component coordinates. Crossing a template seam is a continuation, not an automatic escape. Unresolved departures beyond the joined fixture remain explicit. Gate-guard deferral annotations currently identify the primary component's pawns; a neighboring guard push can be labelled continued instead of deferred, without changing its explored moves.

## Guardian identities and HALT

Surviving White guardians continue to capture after moving. Their original identity, role, stationary exceptions and priority remain attached to the piece; another piece arriving on a captured guardian's old square does not inherit its identity. The live strategy, sandbox and audit share these rules.

HALT includes both intact pre-arrival king phases and four phases with the actual state queen after capturing the entrance pawn. The queen on `(24,16)` continues to `(25,15)`, the manuscript's Qn16 threat, and then captures Black's king under the viewer's ending convention. The removed-pawn fixtures no longer omit this queen. All actual legal Black continuations remain in the graph.

## Pawn movement and continued crossing entries

A pawn succeeds only after reaching its original component's actual bottommost row and surviving White's response. The semantic interior/exterior mask and a joined fixture's distant bottom do not replace that row. Register queens are permitted inside all four pipe crossings; those entries remain live and their subsequent moves, sacrifices and pawn continuations are explored.

Replacing every pawn run with one long move is not equivalent: an intermediate pawn position can unblock one queen route while the final pawn position blocks another. The implementation only combines scheduling for a unique quiet pawn push after all reserve queens are used. It still records and evaluates every intermediate Black move and White response, stopping compression when another move, a capture, a reply or a resource limit intervenes. Ordinary plies and every legal interleaving remain represented.

## Extended pipe-crossing follow-through

The separately loaded [extended report](../dist/data/black-intrusion-deep-audit.json) covers **4 crossings** and **6 arrangements**, including the exact two previously retained Pipe-R entry witnesses. It evaluates **4,781,636 Black probes**, **614,258 pawn moves**, **44,046 pawn captures**, and **74,763 permitted interior queen entries**. It records **0 failures** and **0 surviving bottom-row arrivals**.

There are **9,479 closed states with all register resources used** and **794,996 pending states**, plus **0 states omitted at explicit limits**. A closed branch does not certify the other branches. The prefix arrangements are conditional continuations of exact earlier lines; their initial probes mean every next move from that supplied position, not exhaustive histories leading to it.

Extended per-arrangement limits: 1,024 plies, 50,000 additional expanded states, 800,000 continuation probes and 250,000 pending states. Select **Extended pipe crossings** in the reviewer to read its saved summaries and replay retained witnesses. Do not start automated probe paging without an explicit request.

| Component | Arrangements | Black probes | White replies | Pawn moves | Pawn captures | Maximum Black turns |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Misc/Pipe-L (leak) | 1 | 800,427 | 211,280 | 155,284 | 13,603 | 56 |
| Misc/Pipe-L (no leak) | 1 | 780,392 | 220,823 | 153,714 | 9,860 | 105 |
| Misc/Pipe-R (leak) | 2 | 1,600,451 | 448,086 | 148,104 | 11,781 | 122 |
| Misc/Pipe-R (no leak) | 2 | 1,600,366 | 439,660 | 157,156 | 8,802 | 153 |

| Component / starting phase | Seed Black turns | Depth reached | Continuation probes | Closed with queens used | Pending | Omitted |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Misc/Pipe-L (leak) / arrangement-0 | 0 | 56 | 800,000 | 1,422 | 141,884 | 0 |
| Misc/Pipe-L (no leak) / arrangement-0 | 0 | 105 | 780,042 | 2,214 | 148,693 | 0 |
| Misc/Pipe-R (leak) / arrangement-0 | 0 | 122 | 800,000 | 1,951 | 138,535 | 0 |
| Misc/Pipe-R (leak) / prior-interior-entry | 17 | 119 | 800,000 | 805 | 126,879 | 0 |
| Misc/Pipe-R (no leak) / arrangement-0 | 0 | 123 | 800,000 | 2,211 | 132,393 | 0 |
| Misc/Pipe-R (no leak) / prior-interior-entry | 23 | 153 | 800,000 | 876 | 106,612 | 0 |

Compressed frontier checkpoints stay in ignored `.tmp/intrusion-checkpoints/`; the website receives only this small report and its representative witnesses. The checkpoint preserves every pending actor state, original guardian identity and scheduler cursor. Increasing only the edge budget reproduces uninterrupted probe order; engine or other search-setting changes invalidate that checkpoint for a future explicitly requested run.

Historical continuation command, retained for provenance only; execute it only after an explicit request for another extended run:

```powershell
node tools/compile-black-intrusion-audit.js --deep-pipes --resume-deep --max-edges 1600000
```

A node/frontier/depth bound cannot be repaired by increasing edges alone. A future explicitly requested investigation may need a fresh profile with larger `--max-nodes`, `--max-frontier` or `--max-plies`; states previously omitted remain explicitly unresolved. `--deep-pipes --check` performs the whole search again despite not writing checkpoints, so it requires the same explicit request. If later code or geometry changes make this archive stale, document that limitation instead of regenerating it automatically.

## Initial assembled pawn check

The separate assembled check inspected **39 representative template placements** across **5 small positions**. It recorded **66 deferred gate-guard pushes**, **0 moves recapturable in assembly**, and **0 moves needing further continuation analysis**.

This initial check does not follow pawn continuations to the bottom boundary. Designated guard pushes, including INC `(17,41) → (17,40)` and `(101,41) → (101,40)`, require no immediate White response; their state-queen obligation is deferred until arrival at the changed gate.

## Assembled boundary verification

The independent boundary replay checked **56 placement/witness combinations** across **3 template sources** and **5 bundled positions**. It found **56 moves or histories invalid in the actual neighboring geometry**, **0 immediate permitted recaptures**, and **0 confirmed departures beyond the assembled position bounds**.

Every initially legal isolated bishop/rook/king boundary move within the audit rim is included, together with all retained boundary continuations. The apparent horizontal-corridor bishop exits land on, or pass through, Black pawns belonging to the next connector or exit. LEFT-WHITE cases without a bundled occurrence use a concrete chain independently checked against the construction's path attachments.

A surviving actor is followed through actual neighboring geometry, with up to 64 expanded states, four further Black moves and 4,096 continuation probes. A limited search or containment of that actor alone does not rule out another Black piece unlocking it. Missing sources: none. The complete evidence is in [assembled-boundary-verification.json](../dist/data/assembled-boundary-verification.json).

## Component findings

Component statuses: **0 failure**, **25 inconclusive**, **13 context required**, and **14 bounded no counterexample**.

**0 components have recorded failing probes**. Counts can repeat the same issue across arrangements. A defended probe does not close other branches, and a component with missing context or unfinished work is not certified. Pipe-crossing register-queen entries are permitted continuations. HALT records the actual state queen and its authored continuation; its before-arrival phases retain the entrance pawn.

| Component | Result | All probes | Failing probes | Deferred probes | Pending states | Omitted states | Search complete |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| State Caps/INC State Top | inconclusive | 162,383 | 0 | 613 | 150,000 | 2,166 | No |
| State Caps/JZDEC State Top | inconclusive | 261,345 | 0 | 1,168 | 200,000 | 58,320 | No |
| State Caps/Black Input State Top | inconclusive | 126,738 | 0 | 944 | 92,331 | 0 | No |
| State Caps/HALT State Top | inconclusive | 93,454 | 0 | 0 | 22,766 | 0 | No |
| Misc/INC State Middle | inconclusive | 119,128 | 0 | 898 | 80,828 | 0 | No |
| Misc/JZDEC State Middle | inconclusive | 183,830 | 0 | 1,386 | 158,192 | 0 | No |
| Misc/Black Input State Middle | inconclusive | 70,506 | 0 | 328 | 41,984 | 0 | No |
| Misc/HALT State Middle | context-required | 21,860 | 0 | 0 | 11,887 | 0 | No |
| State Caps/INC State Bottom | inconclusive | 81,584 | 0 | 1,716 | 56,187 | 0 | No |
| State Caps/JZDEC State Bottom | inconclusive | 259,306 | 0 | 5,261 | 175,000 | 43,552 | No |
| State Caps/Black Input State Bottom | inconclusive | 107,217 | 0 | 2,521 | 66,947 | 0 | No |
| State Caps/HALT State Bottom | context-required | 20,364 | 0 | 0 | 10,360 | 0 | No |
| Transitions/Transition Entrance-R | bounded-no-counterexample | 369 | 0 | 0 | 0 | 0 | Yes |
| Transitions/Transition Entrance-L | bounded-no-counterexample | 369 | 0 | 0 | 0 | 0 | Yes |
| Transitions/Transition Entrance-R with White Input | inconclusive | 54,509 | 0 | 0 | 12,382 | 0 | No |
| Transitions/Transition Entrance-L with White Input | inconclusive | 54,509 | 0 | 0 | 12,382 | 0 | No |
| Transitions/Transition Exit | inconclusive | 19,160 | 0 | 1,311 | 697 | 0 | No |
| Transitions/Transition Exit-R | bounded-no-counterexample | 222 | 0 | 20 | 0 | 0 | Yes |
| Transitions/Transition Exit-L | bounded-no-counterexample | 222 | 0 | 20 | 0 | 0 | Yes |
| Transitions/Transition Exit-START | bounded-no-counterexample | 0 | 0 | 0 | 0 | 0 | Yes |
| Transitions/Transition Exit with White Input | inconclusive | 19,160 | 0 | 1,311 | 697 | 0 | No |
| Transitions/Transition Exit-R with White Input | inconclusive | 19,160 | 0 | 1,311 | 697 | 0 | No |
| Transitions/Transition Exit-L with White Input | bounded-no-counterexample | 222 | 0 | 20 | 0 | 0 | Yes |
| Transitions/Transition Exit-START with White Input | bounded-no-counterexample | 222 | 0 | 20 | 0 | 0 | Yes |
| Transitions/Horizontal White Input Connector | inconclusive | 35,656 | 0 | 0 | 7,872 | 0 | No |
| Transitions/Diagonal Turn-L | bounded-no-counterexample | 669 | 0 | 48 | 0 | 0 | Yes |
| Transitions/Diagonal Turn-R | bounded-no-counterexample | 687 | 0 | 48 | 0 | 0 | Yes |
| Transitions/Diagonal Merger-L | bounded-no-counterexample | 669 | 0 | 48 | 0 | 0 | Yes |
| Transitions/Diagonal Merger-R | bounded-no-counterexample | 687 | 0 | 48 | 0 | 0 | Yes |
| Transitions/Crossing | bounded-no-counterexample | 46 | 0 | 0 | 0 | 0 | Yes |
| Transitions/Diagonal Pipe Quantum | bounded-no-counterexample | 0 | 0 | 0 | 0 | 0 | Yes |
| Misc/Wall Bottom Right Corner | context-required | 20,133 | 0 | 0 | 8,024 | 0 | No |
| Misc/Wall Bottom Left Corner | context-required | 20,336 | 0 | 0 | 7,816 | 0 | No |
| Misc/Wall Hole-R | context-required | 20,087 | 0 | 0 | 6,085 | 0 | No |
| Misc/Wall Hole-L | context-required | 20,087 | 0 | 0 | 7,390 | 0 | No |
| Misc/Wall Right T | context-required | 20,128 | 0 | 0 | 8,077 | 0 | No |
| Misc/Wall Left T | context-required | 20,331 | 0 | 0 | 7,759 | 0 | No |
| Misc/Wall Top Right Corner | context-required | 20,111 | 0 | 0 | 6,972 | 0 | No |
| Misc/Wall Top Left Corner | context-required | 20,296 | 0 | 0 | 7,055 | 0 | No |
| Misc/Wall horizontal | context-required | 20,188 | 0 | 0 | 7,841 | 0 | No |
| Misc/Wall vertical | context-required | 11,645 | 0 | 0 | 1,648 | 0 | No |
| State Blocks/Black input gate | inconclusive | 173,613 | 0 | 2,548 | 130,388 | 0 | No |
| State Blocks/JZ | inconclusive | 729,528 | 0 | 10,812 | 569,244 | 0 | No |
| State Blocks/Gate Bottom to Top | inconclusive | 61,266 | 0 | 386 | 28,625 | 0 | No |
| Misc/Pipe-L (leak) | inconclusive | 20,427 | 0 | 0 | 9,095 | 0 | No |
| Misc/Pipe-L (no leak) | inconclusive | 20,350 | 0 | 0 | 8,563 | 0 | No |
| Misc/Pipe-R (leak) | inconclusive | 12,151 | 0 | 0 | 6,666 | 0 | No |
| Misc/Pipe-R (no leak) | inconclusive | 11,682 | 0 | 0 | 6,192 | 0 | No |
| Misc/Pipe Quantum | context-required | 20,003 | 0 | 0 | 10,495 | 93 | No |
| Transitions/50-Move-Rule Gate  | inconclusive | 55,620 | 0 | 841 | 12,889 | 0 | No |
| Transitions/Bishop Lock | bounded-no-counterexample | 4 | 0 | 0 | 0 | 0 | Yes |
| Transitions/50-Move-Rule Gate-START | inconclusive | 45,672 | 0 | 817 | 11,243 | 0 | No |

## Representative failure witnesses

Each row selects one saved witness for a component/finding pair. Its prefix preserves earlier captures, guardian displacements and queen resources. Use its witness ID to locate the exact sequence in the reviewer. Alternative earlier White replies or assembled geometry can change the outcome.

| Component | Finding | Final Black move | Witness | Qualification |
| --- | --- | --- | --- | --- |
| — | No retained failure witness | — | — | Consult coverage for unfinished obligations. |

See [scope and failure criteria](black-deviations.md) and [White guardian roles](white-guardian-roles.md) for interpretation. Passing implementation tests verify legal replay and reproducible reports; they do not convert these findings into locality or winning-strategy proofs.
