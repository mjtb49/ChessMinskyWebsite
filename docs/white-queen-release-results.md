# White queen release evidence

Snapshot of the saved release report on **2026-10-31**. Open the
[Black deviation audit viewer](../dist/black-deviation-review.html) and select
**White queen release** to inspect each component, its candidate White sequences,
and alternating-move witnesses. The [sandbox](../dist/black-deviation-sandbox.html)
also supports arbitrary interior setup pages and Quick/Standard probes.

The [INC State Top inconclusive cases](../dist/black-deviation-review.html?report=release&component=state_caps%2Finc_state_top.txt&status=inconclusive)
separate different limitations. The first three authored phases include successful
White release witnesses; a pending-frontier row means that the Black-response search
used its budget before examining every branch. A representative pending position
has a replay and a list of legal Black replies still unexamined there. The counters
include all pending positions internally; the interface deliberately shows
representatives to stay easy to navigate. The button
for a successful endpoint in the same phase shows an actual alternating line
that already reaches a non-state queen move. White-only candidate sequences are
shown separately and do not assert that Black passed between their moves.

At the later stop `(66,14)`, White has finished the local U-turn. The manuscript's
tempo-losing-gate analysis explicitly transfers the threat to a critical crossing
in the outgoing pipe. An isolated cap contains neither that crossing nor its
register guard, so increasing its search budget cannot supply the missing board.
These outcomes are now **component context required**, rather than an unexplained
missing White response. The actual assembled INC route is separately regression
tested through the adjoining critical crossing to a first non-state queen move.

The White policy also checks newly vacated guardian squares throughout the
component. A pawn, rook or bishop reply can free an original wall queen away
from the state queen's current release pocket; when that queen has a safe legal
move, the requested endpoint is reached immediately. An available compulsory
capture of an undefended gate bishop still takes priority.

A compulsory pawn recapture can also change the original pawn staircase. The
policy now rebuilds a blocked clearance suffix from the actual vacated squares
while the state queen is still present. In the INC example, after the pawn from
`(97,33)` captures the gate bishop, the candidate clearance becomes
`P(97,32)–(97,33)`, then `Q(98,31)–(97,32)`. Focused regressions check every
immediate local Black reply to that pawn move; longer combinations remain subject
to the saved audit limits.

Some remaining policy gaps need more than a larger search budget. At transition
entrances, the conservative safety check can reject the authored advance
`Q(22,11)–(22,35)` because `B(20,13)` can reach `(22,11)` or `(22,15)`; the
manuscript instead relies on pawn confinement and subsequent play. In the BLACK
input gate, `Q(27,48)–(31,44)` can be an authored sacrifice to the register queen
at `(35,48)`, but that capture-and-recapture liberation sequence is not yet
verified by the programmed policy. These are missing or rejected implementation
continuations, not demonstrated counterexamples to the construction.

| Recorded coverage | Count |
| --- | ---: |
| Component rows | 52 |
| Authored phases and conditional critical-crossing entries | 342 |
| Actual local Black replies examined | 226,037 |
| Immediate Black replies after supported White openings | 10,378 / 10,378 |
| Branches reaching an actual first non-state queen move | 26,478 |
| Recorded safety or illegal-response failures | 0 |
| Pending continuation positions | 108,521 |
| Other unresolved branch stops | 3,185 |
| Exact-state transposition reuses | 82,348 |
| Distinct continuation positions reached | 114,456 |
| Retained example records replayed and checked | 753 |
| White-only candidate sequences replayed legally | 158 |

Endpoint counts include branches that share positions; they are not independent
proofs. **29 component rows are inconclusive, 20 require initial assembly context,
and 3 close their finite local model**: HALT and the two conditional leaky-crossing
entry fixtures. HALT ends by capturing Black's king. The crossing results do not
certify arbitrary later register-queen deployments or noninterfering moves
elsewhere. Their release candidates remain separate White-only plans.

The **111,706 unresolved internal outcomes** have this exact breakdown:

| Reason | Internal count |
| --- | ---: |
| Pending positions in 264 truncated phase searches | 108,521 |
| Unsupported White continuation | 2,241 |
| Additional assembly or external-turn context needed | 936 |
| White planning budget exhausted | 8 |

The 2,241 unsupported outcomes include 2,235 generic missing-plan results and
6 explicit safety rejections. The 936 context stops comprise 791 outgoing-route
stops, 106 positions requiring a real Black move elsewhere, and 39 moves beyond
the finite fixture. These counts describe encountered branches, not distinct
bugs. They are **not comparable by subtraction with the old 1,328 figure**:
that report counted one frontier event per phase, used smaller budgets and
could spend its budget in one opening subtree. The new report counts every
pending position and covers every immediate Black reply after supported White
openings. The lower endpoint count also reflects that different allocation of
the search budget.

The first three INC State Top phases were each tested with 32,768 Black replies:

| Phase | Immediate Black replies | Endpoints | Pending positions | Other unresolved stops |
| --- | ---: | ---: | ---: | --- |
| `release-0` | 44 / 44 | 4,049 | 12,630 | None |
| `release-1` | 39 / 39 | 3,714 | 13,169 | 39 adjoining-route contexts |
| `release-2` | 39 / 39 | 6,683 | 10,606 | None |

All three have zero recorded failures. The pawn-staircase repair removed the
29 unsupported responses found in `release-2`; their continued positions now
belong to the pending search work. Each phase reached its 1,024-position and
32,768-reply limits. Their longest recorded witnesses use 17, 13 and 11 plies,
respectively, so the 48-ply limit is not the reason these searches remain open.

Most saved phases use at most **64 expanded positions, 512 Black replies, 48 plies,
and 64 planning nodes**. The first three INC State Top phases use **1,024 expanded
positions and 32,768 Black replies**, with the same 48-ply and 64-planning-node
limits. Each phase records its effective limits; normal report regeneration and
checking preserve these saved overrides. These offline budgets do not increase
the main viewer's runtime limits. The search follows the chosen White policy against legal
local Black replies, retaining pending work at limits. Exact transposition keys
preserve piece identities, original pawn ownership, remaining release moves and
clearance history. Cycles remain unresolved; a repeated position is not itself
a successful endpoint.

The scheduler descends for three replies, then serves the shallowest pending
position on the fourth. This prevents one large subtree from consuming the
entire budget before other immediate Black replies are examined. Existing move
lists continue even when the expanded-position limit has been reached.
`rootRepliesTested/rootRepliesTotal` records immediate-response coverage;
`depthCoverage` records tested and pending work at deeper levels. Pending states
store their history and continuation rather than copies of the full board, and
transposition keys share the unchanged policy and owner baseline within a phase.

The JSON records exact `unresolvedByKind` and `unresolvedByReason` counters while
displaying one representative per phase and outcome kind. Each representative
has `occurrences` and `reasonCounts` showing how many internal outcomes it stands
for. `retention.allUnresolved` and `retention.allPendingPositions` are explicitly
false; this is a presentation choice, not a reduction in the search performed.
An unresolved count is an encountered obligation, not a distinct bug:
`inconclusive = unresolvedBranchStops + pendingPositions`. `truncatedPhases`
counts affected searches separately.
`pendingPositions` includes both untouched and partially expanded positions.
The displayed representative stores a compact reply cursor; its legal move list
is reconstructed only when inspected, without running a search or adding those
moves to tested coverage. Untouched positions are not all enumerated merely for
display, and the report makes no claim to know the total number of their future
legal replies or descendants.

The separate complete finite setup inventory contains **335,796 configurations**:
194,285 have no immediate local attack on the placed state queen and 141,511 do.
These combine empty geometric interior squares, recorded Black arrangements
and each legal single prior gate-guard-pawn push. Every configuration receives
that initial attack check. **Their complete continuation trees have not all
been explored.** The saved authored-phase audit and on-demand sandbox pages are
separate continuation evidence. Arbitrary combinations of several earlier
deviations and all infinite-board Black moves remain outside this inventory.
Initial attack checks use the Black pieces already present in each fixture;
they do not quantify over every possible exterior register-queen placement.

The ordinary gate follows the manuscript pawn-clearance motif. An available
safe capture of an undefended gate bishop takes priority, even if the subsequent
release is still unresolved. Such a capture is an explicit incomplete prefix,
not a false endpoint. The critical-crossing pawn-recapture continuation can
survive capture of the state queen. A non-state queen must actually move before
the requested endpoint is recorded.

Live browser checks passed at 1440px and 390px, including a nine-White-move gate
release, a six-move assembled release, bishop-guard pushes, fallback play and
Undo/Redo. After the cache improvements, a Chrome check with the browser cache
disabled took **143.6 ms** for the first main-viewer proposal and **15.9–36 ms**
for subsequent proposals, excluding animation. The sandbox took **110.9 ms**
for its first proposal and **25.3–32.2 ms** subsequently. These are local
measurements with other audits sharing the machine, not latency guarantees. The main viewer fetched no audit report;
it uses a reusable worker and bounded caches.

The final audit viewer was checked at desktop and 390px widths: 31 component
endpoint examples replayed, with no JavaScript errors, failed requests or
overflow. Artifact checks replayed all 753 retained examples, verified the
first-non-state-queen cutoff for 273 endpoint witnesses, replayed 158 White-only
candidate sequences, and reconstructed 9,581 untested moves for the displayed
pending examples. Those reconstructed moves are **not** counted as searched
Black replies. The saved report is about 6.93 MB and loads only in the audit
viewer, not the main website.

The existing standard capture-only deviation audit still matches its saved
3,057,911 probes with zero recorded failures. Full generator verification passes
the Python-reference hashes and large count-only builds. The final full test
suite passes **864/864 tests** with `npm test -- --test-concurrency=2`.
The archived extended pipe-crossing search was not rerun. Its source-name metadata
was migrated while preserving the recorded probe evidence and bounded labels.

Regenerate or check the release evidence with:

```powershell
npm run audit:release
npm run audit:release:check
```

A targeted phase can be investigated without replacing the full saved report:

```powershell
npm run audit:release -- --source state_caps/inc_state_top.txt --arrangement release-0 --max-nodes 1024 --max-edges 32768 --max-plies 48
```

The JSON is generated; this document records the dated snapshot above. See
[the strategy scope and limits](black-deviations.md#state-queen-release-and-moved-bishop-guards)
for the distinction between a passing implementation test, a local candidate
line, bounded continuation evidence and a complete mathematical strategy.
