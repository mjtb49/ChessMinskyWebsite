# Project overview

This repository builds and displays the infinite-chess construction for a
three-register Minsky machine. It provides recorded machine playback, a Black
responder to White deviations, a White responder to Black deviations, component
review tools, and bounded automated audits. The mathematical reference and its
mapping to code are in [the manuscript guide](manuscript.md).

## Start and find the rules

Node.js 20 or newer is required. The project has no package dependencies.

```powershell
npm run web
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/). This serves the existing
`dist/` files without rebuilding them. Stop the server with **Ctrl+C**. The
[README](../README.md) links all five browser tools.

| Reference | Contents |
| --- | --- |
| [White deviations](white-deviations.md) | Exact Black response order, critical defenses, capture approvals, pawn refutations and the White-deviation reviewer. |
| [White guardian roles](white-guardian-roles.md) | Exact White response order, actor identities, guardian selection and queen-release planning. |
| [White guardian exceptions](white-guardian-exceptions.md) | Authored square-specific capture, stationary-piece and HALT exceptions. |
| [Black deviations](black-deviations.md) | Entrance/interior/exterior definitions, test inventories, failure criteria and audit workflow. |
| [Standard audit results](black-deviation-results.md) | Saved standard evidence, full outcome counts, retained failures and current limits. |
| [Queen-release results](white-queen-release-results.md) | Saved continuation evidence through the first non-state queen move. |
| [Lazy generation](lazy-generation.md) | Current generation and sparse-board architecture, performance scope and remaining construction limits. |

Coordinates in component documentation are template-local `(x,y)`, unless stated
otherwise. A placed component adds its origin to those coordinates. Recorded
world moves, actor identities and component ownership remain distinct from
hypothetical review placements.

## Architecture

| Area | Responsibility |
| --- | --- |
| `src/` | Browser-safe machine, component, ray and geometry builders; `build-chess-machines.js` and `node-machine-data.js` handle Node filesystem access. |
| `data/` | Inert machine descriptions and component templates. Component `.txt` files contain JSON. |
| `dist/builder/` | Browser copies of the shared construction modules, prepared by `web:builder`. |
| `dist/data/` | Browser templates, compact machine manifests/chunks, shared review approvals and saved audit reports. |
| `dist/position-store.js`, `dist/game.js` | Lazy static occupancy, algebraic ray queries, sparse moves/captures, legal moves and Undo. |
| `dist/component-lines.js`, `dist/inc-line.js`, `dist/instruction-lines.js`, `dist/machine-line.js` | Authored local moves, instruction traversals and assembly into machine playback. |
| `dist/machine-strategy.js` | Black's live response dispatcher, approved capture certificates, critical defenses and waiting resources. |
| `dist/white-strategy.js`, `dist/white-continuation.js`, `dist/white-queen-release*.js` | White guardians, live continuation adapter, bounded release planner and release audit. |
| `dist/black-deviation*.js`, `dist/black-component*.js`, `dist/release-*.js` | Finite setups, original component ownership, arrival exceptions, search queues, exact transpositions, completion certificates, review pages and sandbox. |
| `tools/` | Browser-data generation, audit collection/rendering, diagnostics and the local server. |
| `test/` | Implementation regressions, generator references and finite integration fixtures. |

Compact positions store translated component instances, repeated pipe rays,
register rays, bounds and semantic markers. The browser inspects local geometry
and applies sparse history overrides; it does not expand every pipe quantum or
register value. Construction still materializes some collision/intersection
geometry. See [lazy generation](lazy-generation.md) before making scalability
claims.

## Build and maintain data

| Command | Effect |
| --- | --- |
| `node src/build-chess-machines.js --compact-only --only small_example_inc` | Build one compact position in `chess_machines/`. |
| `node src/build-chess-machines.js --only small_example_inc` | Build that position including its materialized text output. |
| `npm run build` | Run the complete non-SVG generation sequence; large materialized examples need substantial memory. |
| `npm run web:builder` | Refresh the shared browser builder modules. |
| `npm run web:data` | Rebuild browser manifests and chunks from the construction. |
| `npm run web:reviews` | Compile the shared approved White-deviation capture overlay. Browser-local drafts are excluded. |
| `npm run web:white-strategy` | Validate derived White roles and exceptions against current templates; no policy files are generated. |
| `npm run audit:black:report` | Render saved audit JSON; does not run probes. |

Source templates and `dist/data/templates.json` must agree before collecting
evidence. Changes to geometry, policy or search semantics can invalidate saved
evidence; a successful test run does not refresh an audit report automatically.
Audit checkpoints require matching geometry, runtime and options.

## Validation and evidence

Run checks relevant to the changed behavior, then the full implementation suite
when the change spans shared policy or board logic:

```powershell
npm test -- --test-concurrency=2
npm run verify
```

| Test family | Command or representative test | What it establishes |
| --- | --- | --- |
| Generator compatibility | `npm run verify`; `npm run verify:full` for the larger count checks | Saved Python-reference hashes, dimensions and piece counts. |
| Sparse board and playback | `test/position-store.js`, `test/machine-line.js`, `test/abstract-machine.js` | Legal/sparse moves, instruction branches, inputs, clock behavior and Undo. |
| White deviations / Black replies | `test/machine-strategy.js`, `test/gate-wait-priority.js`, `test/redesign-register-defense.js`, `test/pawn-chain-review.js` | Dispatch order, approved certificates, defenses, locks, waiting and bounded pawn containment. |
| Black deviations / White replies | `test/white-strategy.js`, `test/white-guardian-exceptions.js`, `test/white-continuation.js`, `test/guardian-clearance-shortcut.js`, `test/transition-exit-bishop-recapture.js` | Capture priorities, original actor identity, authored exceptions and actual release continuations. |
| Finite confinement | `test/release-invariants.js`, `test/gate-bishop-entrance.js`, `test/black-component-boundary.js`, `test/black-component-exemptions.js`, `test/white-queen-interior-confinement.js` | Original immobility, actual blue/edge arrivals, identity and destination exceptions, pawn recapture timing and setup classification. |
| Search correctness | `test/release-search-queue.js`, `test/release-proof-graph.js`, `test/release-tail-equivalence.js`, `test/release-horizon.js` | Queue order, complete legal-reply obligations, bounded tail equivalence and transposition depth allowance. |
| Standard finite audit | `npm run audit:black`; `npm run audit:black:check` | Standard-budget component/queen probes and their bounded continuations. |
| Queen-release audit | `npm run audit:release`; `npm run audit:release:check` | Finite local release phases, including JZ with both critical pawns present or both absent. |
| Assembled fixtures | `npm run audit:assembled`; `npm run audit:boundaries`; `npm run audit:boundaries:check` | Explicit joins, ports and tested machine-boundary fixtures. |
| Review GUIs and saved reports | `test/black-deviation-review-ui.js`, `test/black-deviation-report.js`, `test/white-deviation-review-ui.js` | Counts, replay controls, filtering, annotations and evidence labels. |

For an individual implementation file, use `node --test test/name.js`.
The [audit guide](black-deviations.md) documents budgets, workers, resumable
frontiers, stop-after-counterexample behavior and report rendering. Current
aggregate results belong in the two results documents, not this command guide.

Implementation tests may pass by correctly detecting a construction failure.
A finite successful phase establishes only its declared inventory, geometry,
responses and termination criterion. A manually approved review is an author
assertion with explicit resource assumptions. None alone proves all deviations
on the infinite machine.

### Extended pipe-crossing archive

**Do not rerun, resume, deepen or reproduce the extended Pipe-L/Pipe-R search,
with or without leaks, unless the user explicitly requests extended
pipe-crossing testing.** This includes `--deep-pipes --check`, saved resume
commands, equivalent large-budget filtered searches and automated extended
probe paging. General testing, fixes or report-refresh requests do not authorize
it. The author trusts those four crossings under the current White recapture
policy and designated this audit a one-off investigation. Preserve its saved
evidence and bounded labels; its pending frontiers are not a backlog. Reading,
rendering, retained-witness replay, ordinary regressions and standard-budget
audits are permitted. See [the archive policy](black-deviations.md#extended-pipe-crossing-runs).

## Using the machine viewer

**Create New Position** builds INC, JZDEC, WHITE, BLACK and HALT programs with
three initial registers and an optional 50-move clock. Custom definitions remain
in that browser; copying, editing or rebuilding starts an independent initial
game. Existing examples are ready to open.

The recorded main line attaches automatically where supported. **Next/Previous**
step half-moves; **Play** and state jumps traverse recorded moves. Manual
deviations pause that continuation. Undo restores history, inputs, captures,
clock and response state. Checked playback validates chess moves; trusted
playback skips repeated geometry checks only for authored moves. Automatic
opponents always validate their actual moves.

WHITE input requests a positive number of increments for the current visit.
BLACK input assigns a nonnegative value to R1 and requires a permitted S-square
offset; the interface excludes offsets reserved for R2/R3 and applicable JZDEC
barriers. Neither opponent invents the user's input. Register moves are real
algebraic chess moves, not register assignments or teleports.

The viewer uses king-capture victory and, when enabled, an automatic draw at
100 halfmoves without a pawn move or capture. It does not enforce check. HALT's
recorded continuation ends by capturing the king. These conventions are distinct
from the manuscript's checkmate ending.

The two automatic response panels are independent. White's current endpoint is
the first actual move of an original non-state queen, or a terminal king capture.
Later queen-army play is not implemented. Manual play remains available for
investigation. The finite Black-deviation tools additionally enforce their
documented blue-entry and original-edge criteria; these are not general chess
legality rules in the machine viewer.

## Current goals and limits

The objective is to make every declared finite test either resolved or explicitly
classified by its remaining obligation. Resource-limited branches remain
inconclusive until examined or closed by a valid completion certificate.
Missing adjoining geometry, an explicit input choice, unsupported policy and a
concrete counterexample are different outcomes. A failure witness refutes an
all-replies claim without examining every remaining branch.

Exact transpositions and completed continuation certificates reduce repeated
work. Disjoint-looking remote bishop pockets have not been proved independent:
guardian captures can change their walls and release additional pawns. The
current reproducible JZ diagnostics are
`node tools/analyze-jz-release-pockets.js` and
`node tools/analyze-jz-guardian-clearance.js`; they state their finite scope and
write optional results under `.tmp/`. They do not replace full phase coverage.

The live Black opponent remains incomplete for arbitrary White deviations,
especially unreviewed non-pawn releases, unavailable remote resources and
unsupported receiver continuations. Supported branches stop with a concrete
reason when their assumptions fail. Consult the current policy and results
documents above before interpreting a green square or a completed search.
