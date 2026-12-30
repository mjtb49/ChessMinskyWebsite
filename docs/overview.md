# Project overview

This repository builds and displays the infinite-chess construction for a
three-register Minsky machine. It provides recorded machine playback, a Black
responder to White deviations, a White responder to Black deviations, component
review tools, and bounded automated audits. The mathematical reference and its
mapping to code are in [the manuscript guide](manuscript.md).

## Start and find the rules

Node.js 20 or newer is required. The viewer, local server and strategy tests
run without installing packages. The Pages build uses esbuild to minify its
JavaScript and CSS.

```powershell
npm run web
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/). This serves the existing
`src/` files without rebuilding them. Stop the server with **Ctrl+C**. The
[README](../README.md) links the browser tools.

| Reference | Contents |
| --- | --- |
| [White deviations](white-deviations.md) | Exact Black response order, critical defenses, capture approvals, pawn refutations and reviewer. |
| [Large-preset White departures](late-white-departures.md#large-preset-departures-at-seven-more-turns) | Two successive queen departures at seven more turns on Universal and the simulator, post-sacrifice games, and timings for physical Black replies. |
| [King and pawn departures](white-piece-departures.md) | Black replies to 321 non-state first moves on 14 boards, with exposed king walks, sheltered shuttles and edited bishop-lock replacements. |
| [Sustained play after White sacrifices](sacrifice-waits.md) | Physical replies over ten presets, two-HALT king waits, and Small BLACK before and after three different numerical inputs. |
| [White guardian roles](white-guardian-roles.md) | Exact White response order, actor identities, guardian selection and queen-release planning. |
| [White guardian exceptions](white-guardian-exceptions.md) | Authored square-specific capture, stationary-piece and HALT exceptions. |
| [Black deviations](black-deviations.md) | Entrance/interior/exterior definitions, test inventories, failure criteria and audit workflow. |
| [Standard audit results](black-deviation-results.md) | Saved standard evidence, full outcome counts, retained failures and current limits. |
| [Current JZ followup](black-deviation-local-followup.md) | Results and remaining positions for the sixteen central JZ confinement arrangements. |
| [Queen-release results](white-queen-release-results.md) | Saved continuations through liberation or movement of an original non-state White queen, or capture of the Black king. |
| [Victory march](victory-march.md) | Guarded descent, routes to HALT or the first transition bishop lock, register sacrifices on machines up to 20 states, and playable local defenses by the transition rook and HALT clock pieces. |
| [March counterplay](march-counterplay.md) | Fork physical Black replies from a recorded march, including interior moves, exterior register captures and interpositions. Inspect White's subsequent moves and the resulting board. |
| [Attacks on the clock pawn](march-counterplay.md#attacks-on-the-clock-pawn) | From 92 quiet halfmoves, White prioritizes physical king and permitted register captures. Black tries to capture, blockade or pin the pawn White would otherwise use. |
| [Sustained Black pressure](march-pressure-results.md) | Physical king captures, kingless milestones and bounded continuations under local pawn, register and clock defenses, with results by machine and original pocket. |
| [Reuniting the marching queens](march-escort-reunions.md) | Two missing replies after register captures, the repaired escort policy, 1,496 counterplay branches and 62 games from component releases. |
| [Register withdrawals](march-register-withdrawals.md) | All 135 surviving first register moves followed through 595 king captures and 43 kingless milestones, with exact long-ray checks for the escort. |
| [Register raids on the viewer presets](march-opening-relays.md#register-raids-on-the-ten-viewer-presets) | End-to-end games on all ten presets, including the 393-state Universal machine and 521-state Halting Game Simulator. |
| [December 9 large-machine checks](validation.md#december-9-large-machine-checks) | Browser timings for complete physical games, late register raids, clock defenses and the limits of the searches. |
| [December 10 billion-piece checks](validation.md#december-10-billion-piece-checks) | Later component departures, deep programmed replies, editable history checks and whole-machine pan measurements. |
| [Simulator response times](simulator-response-time.md) | The one-second target through 10,000 full moves, complete games after INC and JZ attacks, and slow cold previews. |
| [Departures in INC and JZ](march-component-starts.md) | Local Black attacks in the state queen's pocket, later visits to separate INC, JZ and JZDEC placements on the large machines, and physical games through king capture. |
| [Departures in BLACK Input](black-input-march-starts.md) | Matched input-gate attacks on six presets, including the Simulator after 239,317 physical main-line plies and the register capture of its original state queen. |
| [Quiet register starts](march-opening-relays.md#quiet-register-moves-before-the-first-capture) | All three registers try threats and withdrawals before starting a capture sequence. The 120 played games cover all ten presets. |
| [Generated machines](generated-machine-checks.md) | Opening and late register raids, comparison of physical playback with the machine interpreter, and terminal positions reached before a planned ambush. |
| [Consecutive local and register captures](march-mixed-captures.md) | Black changes which piece captures on successive turns, including at recorded interceptions of a travelling White queen. |
| [Multiple HALT defenses](march-halt-chambers.md) | Black switches between chambers or clock gates. Starting-HALT games also test the original state queen on four consecutive clock marks. |
| [BLACK-input forks](release-frontier-probes.md#repeated-input-reserved-squares-and-the-return-to-r1) | Physical departures at a repeated input prompt, on reserved register rows and when R1 is due to return. |
| [First departures](march-component-escapes.md) | Physical exits from saved queen-release positions, with inventories and reproduction commands for the compact and full evidence. |
| [Audit storage](audit-storage.md) | Compact upstream summaries and examples, local full evidence, reproduction commands and enforced Git size limits. |
| [Exposed squares](exposed-squares.md) | Outside register-queen access, defended/vulnerable/unsafe definitions, designated capturers and inspector controls. |
| [Register-queen combinations](register-queen-audit.md) | Separate outside attacks, newly enabled pawn continuations and strict intrusion/liberation failures. |
| [Validation record](validation.md) | Current implementation and GUI checks, [victory-march stress tests](validation.md#victory-march-and-playback-stress-tests), audit provenance and remaining search bounds. |
| [Lazy generation](lazy-generation.md) | Current generation and sparse-board architecture, performance scope and remaining construction limits. |

Coordinates in component documentation are template-local `(x,y)`, unless stated
otherwise. A placed component adds its origin to those coordinates. Recorded
world moves, actor identities and component ownership remain distinct from
hypothetical review placements.

The JZDEC bottom cap contains a White bishop on `(264,39)` and a White rook
on `(265,39)`. The exposure inspector derives its targets and defender order
from that same geometry. [JZDEC exposed squares](exposed-squares.md)

## Architecture

Application code lives in `src/`. The page URLs and position, approval and evidence URLs are stable. Browser workers and Node tools import the same ES modules as the viewer. The [state-machine guide](state-machines.md) identifies who owns each transition, which events can change it and where to test it.

| Directory | Responsibility |
| --- | --- |
| `src/construction/` | Shared machine model, geometry and piece library. `index.js` exports the browser-safe construction API. The Node entry point is `tools/construction/build-chess-machines.js`. |
| `src/chess/` | Sparse board, occupancy, rays, legal moves, history and Undo. |
| `src/playback/` | Instruction graphs, recorded routes, inputs, per-side automation and position-scoped decisions. |
| `src/strategy/` | Black responses, White guardian policy and White queen-release planning in separate subdirectories. |
| `src/march/` | White march activation, escort, confinement, routes and the HALT clock. |
| `src/analysis/` | Component ownership, original actors, confinement criteria and bounded search engines. |
| `src/viewer/`, `src/ui/`, `src/styles/` | Main viewer, position editor and export, shared board interactions, rendering and styling. |
| `src/review/` | Component reviews, the Black sandbox and audit inspector, guardian inspector and march replay collections. |
| `data/`, `src/data/` | Authoring templates and the [machine catalogue](../data/machines/README.md) live in `data/`. Each machine has a directory containing its named JSON program and a guide to its instructions, inputs and outcomes. Runtime catalogues, spatial chunks, capture approvals and compact evidence live in `src/data/`. |
| `tools/` | Node construction and catalogue generation, audit collection, march probes, diagnostics, repository checks and the web server. |
| `test/` | Tests grouped by domain. Shared scaffolding, finite fixtures and frozen generator outputs are in `helpers/`, `fixtures/` and `reference/`. |

### Publish the manuscript companion

In the GitHub repository, select **Settings → Pages → Build and deployment → Source → GitHub Actions**. A push to `main` or a manual run of **Publish GitHub Pages** builds and deploys the static artifact. The deploy job reports the public URL. The [GitHub Pages workflow](../.github/workflows/pages.yml) also supports a project URL with a repository-name prefix.

To inspect the publication locally, run the following commands from the repository root.

```sh
npm ci --ignore-scripts
npm run build:pages
node tools/web/serve.js --built --project-path
```

Open the URL printed by the server. Run `node tools/web/check-browser-guis.js --built` for the browser checks against that artifact. Edit `src/` to change the website. The generated `build/` directory is ignored. The Pages build packages compact spatial chunks for all presets, compact manifests for every preset, and ray indexes for Universal and the Halting Game Simulator. It verifies that each compact representation expands to the full original data.

For the December 30 checks see [first-load transfers](lazy-generation.md#main-viewer-download),
[Black's lock choice on a WHITE return](white-deviations.md#defenses-locks-and-special-squares)
and [late-game responses](simulator-response-time.md#late-game-checks).
The samples include positions beyond a million plies. They provide bounds on
the tests, without a proof of every continuation or a fixed response time.

The [published manuscript files](manuscript.md#published-paper) live in `papers/`. Each edition has a PDF, a source ZIP and an editable source directory with the same base name. The preview and Pages build serve versioned PDF and ZIP URLs under `papers/`. The original `paper/` links still serve the latest edition. Local drafts in `manuscripts/`, raw audit evidence, development tools and tests stay in the checkout.

Compact positions store translated component instances, repeated pipe rays,
register rays, bounds and semantic markers. The browser inspects local geometry
and applies sparse history overrides; it does not expand every pipe quantum or
register value. Construction still materializes some collision/intersection
geometry. The main viewer expands each template on first use. The position
editor and the green capture overlay load when opened. The main viewer checks
for physical king captures before loading the White deviation strategy.
Black’s responder and the overlay share approvals loaded for the local
component geometry. At [diagonal joins](white-deviations.md#captures-at-diagonal-joins)
they check the actual path and its adjoining pawn pair. The green overlay
covers the visible diagonal with overlapping 33-tile reviews and checks
the current occupants when reusing an approval. White's
[guardian lookup](white-guardian-roles.md#guardian-order) includes original
pawns on generated pipe tiles. The Pages build also prepares each template's original
register defenses for on-demand use. At play time White checks the actual
capturers and blocker replies on the current board. The position editor
updates incoming state links as names change in long machine programs.
See the measured
[download sizes and response times](lazy-generation.md).

## Build and maintain data

| Command | Effect |
| --- | --- |
| `node tools/construction/build-chess-machines.js --compact-only --only small_example_inc` | Build one compact position in `chess_machines/`. |
| `node tools/construction/build-chess-machines.js --only small_example_inc` | Build that position including its materialized text output. |
| `npm run build` | Run the complete non-SVG generation sequence; large materialized examples need substantial memory. |
| `npm run web:builder` | Refresh the browser construction-piece catalogue from the source templates. |
| `npm run web:data` | Rebuild browser manifests and chunks from the construction. |
| `npm run web:reviews` | Compile the shared approved White-deviation capture overlay. Browser-local drafts are excluded. |
| `npm run web:white-strategy` | Check White guardian roles, capture exceptions and static blockade-square counts across the browser catalog. |
| `node tools/diagnostics/verify-exposed-defenses.js` | Count exposed squares by original pawn attacks and safe defenders, and replay the retained register witnesses. |
| `node tools/diagnostics/benchmark-march-bishop.js` | Time the state queen's gate-bishop search and all White march turns in the reported four-state game. Add `--browser` to measure the first interception in Chrome. |
| `node tools/diagnostics/benchmark-march-setup.js --built` | Measure cold whole-board confinement setup, responsiveness and chunk transfer on the four-state machine, Universal and Halting Game Simulator after building Pages. |
| `node tools/diagnostics/benchmark-preset-march.js --built --samples TRACE.json` | Recompute every White preview of a saved stock register raid in Chrome and verify each physical move through king capture. |
| `node tools/diagnostics/benchmark-preset-march.js --built --starts --verify-undo CASES.json` | Time first departures using the saved Black input offset. Rewind and replay the first White response by exact manual match, including its sparse board and clock. |
| `node tools/march/probes/probe-large-march-regressions.js` | Play 60 adverse openings from scratch on Universal and the Halting Game Simulator, including timed local interventions. A preset ID selects just that machine. |
| `node tools/march/probes/probe-large-march.js universal sample/16/20261421/13800/3/tactical 150 9600 4 25 11 5` | Generate physical deviations and compare possible replies for up to two Black turns. Save the selected game, timings, branches and outcomes under ignored `audit-results/victory-march/large-games/`. |
| `node tools/march/evidence/build-march-assembly-index.js --check` | Recompute all original joins on the two largest machines and compare them with the shipped assembly index. |
| `node tools/march/probes/probe-march-bishop-defenses.js` | Check legal Black bishop landings inside each gate-bearing release fixture and play the prescribed interceptions on the assembled board. |
| `node tools/march/probes/probe-victory-march.js --only=critical-crossing --timings` | Play the crossing example and report median, 95th-percentile and slowest White decision after activation. |
| `npm run probe:march:counterplay` | Exercise successive Black attacks and White replies on the assembled board. The [counterplay workflow](march-counterplay.md) describes the finite move inventory, bounds and replayable failure reports. |
| `node tools/march/probes/probe-march-final-defenses.js` | Play direct attempts to interrupt White's next move, including interpositions and flights by either HALT king. [Games, counts and limits](march-final-defenses.md) |
| `node tools/march/probes/probe-opening-register-relays.js example-3 clock raid next-instruction` | Play all immediate register captures at this root from the original setup. Reuse surviving registers against White. [Six boards and search bounds](march-opening-relays.md) |
| `node tools/march/probes/probe-march-pressure.js` | Attack the march from distant interiors and with register queens across 16 recorded positions. Replay the eight from-start regressions with `node tools/march/probes/probe-march-recovery.js`. [Recovery games](march-counterplay.md#sustained-counterplay) and [quiet register threats](march-quiet-threats.md) |
| `node tools/march/probes/probe-march-register-forks.js` | Stage register queens for a second attack while Black plays the clock and HALT chambers. Check both plies of each candidate actually previewed. [Late register and chamber attacks](march-counterplay.md#register-forks-and-chamber-defenses) |
| `npm run probe:march:release-counterplay -- --cases=all --tail=1` | Fork the live march immediately after each of the 895 saved physical queen activations. The seeds ship with the reviewer. |
| `node tools/march/evidence/test-march-captures.js --workers=8 --publish` | Fork every eligible travelling queen in the physical examples, play the live responder and publish the per-ply outcomes. Add `--four` for the four-state gallery. |
| `node tools/march/probes/probe-march-gate-witness.js` | Play the defended handoff at (51, −1356) on the stock Small JZDEC board from the visiting pair's prepared arrival. |
| `npm run audit:black:report` | Render saved audit JSON; does not run probes. |

Source templates and `src/data/templates.json` must agree before collecting
evidence. Changes to geometry, policy or search semantics can invalidate saved
evidence; a successful test run does not refresh an audit report automatically.
Audit checkpoints require matching geometry, runtime and options.

Full audit output belongs in ignored `audit-results/` or `.tmp/`. Collectors
archive full results locally and publish compact summaries and representative
GUI examples. Exact totals and unresolved inventories remain available upstream;
the smaller example lists do not represent complete search logs. Before a
commit or push, the agent checks the staged blobs with `npm run check:size`.
See [audit storage](audit-storage.md) for limits,
publication provenance and reproduction details.

## Validation and evidence

See the [large-machine campaign](large-machine-handoff.md) for
the current changes, bounded results, outstanding replays and performance checks.

Run checks relevant to the changed behavior, then the full implementation suite
when the change spans shared policy or board logic:

```powershell
npm test
npm run verify
npm run check:browser
```

| Test family | Command or representative test | What it establishes |
| --- | --- | --- |
| Generator compatibility | `npm run verify`; `npm run verify:full` for the larger count checks | Reference hashes, dimensions and piece counts. |
| Sparse board and playback | `test/chess/position-store.js`, `test/playback/machine-line.js`, `test/playback/abstract-machine.js` | Legal/sparse moves, instruction branches, inputs, clock behavior and Undo. |
| White deviations / Black replies | `test/strategy/black/machine-strategy.js`, `test/strategy/black/gate-wait-priority.js`, `test/strategy/black/redesign-register-defense.js`, `test/strategy/black/pawn-chain-review.js` | Dispatch order, approved certificates, defenses, locks, waiting and bounded pawn containment. |
| Black deviations / White replies | `test/strategy/white/white-strategy.js`, `test/strategy/white/white-guardian-exceptions.js`, `test/strategy/white/white-continuation.js`, `test/strategy/white/guardian-clearance-shortcut.js`, `test/strategy/white/transition-exit-bishop-recapture.js`, `test/strategy/white/jz-dual-fork-recovery.js`, `test/strategy/white/jz-guardian-endpoint-priority.js` | Capture priorities, original actor identity, authored exceptions and actual release continuations. |
| Finite confinement | `test/analysis/release/release-invariants.js`, `test/analysis/components/gate-bishop-entrance.js`, `test/analysis/components/black-component-boundary.js`, `test/analysis/components/black-component-exemptions.js`, `test/strategy/white/white-queen-interior-confinement.js` | Original immobility, actual blue/edge arrivals, identity and destination exceptions, pawn recapture timing and setup classification. |
| Interior partition | `test/analysis/components/black-interior-partition.js`, `test/analysis/components/interior-confinement-audit.js` | Disjoint complete areas, authored gate ownership, all supplied setup checks and legal cross-area destinations before reply filtering. |
| Search correctness | `test/analysis/release/release-search-queue.js`, `test/analysis/release/release-proof-graph.js`, `test/analysis/release/release-tail-equivalence.js`, `test/analysis/release/release-horizon.js` | Queue order, complete legal-reply obligations, bounded tail equivalence and transposition depth allowance. |
| Interior projections and abstract Black turns | `test/analysis/components/interior-analysis.js`, `test/analysis/components/interior-release-analysis.js` | Fixed actor ownership through moves/captures, excluded register queens and explicit no-board-change passes; a projected result is not an all-interleavings proof. |
| Exposed capture safety | `test/analysis/registers/exposed-squares.js`; exposed-capture policy regressions | Original category definitions, designated capturers, current occupants and immobility-safe replies. |
| Separate register-queen attacks | `npm run audit:register`; `npm run audit:register:check` | Multiple outside queens and newly enabled local pawns, with ordinary interior actors frozen; strict entry, immobility and bottom-edge checks within the declared finite model. |
| Standard finite audit | `npm run audit:black`; `npm run audit:black:check` | Standard-budget local-piece probes and their bounded continuations, without register queens. |
| White queen release | `npm run audit:release`; `npm run audit:release:check` | Collect the single inventory of authored setups or recompute the saved full-evidence digest at its recorded bounds. |
| Assembled fixtures | `npm run audit:assembled`; `npm run audit:boundaries`; `npm run audit:boundaries:check` | Explicit joins, ports and tested machine-boundary fixtures. |
| Review GUIs and saved reports | `test/ui/black-deviation-review-ui.js`, `test/analysis/components/black-deviation-report.js`, `test/ui/white-deviation-review-ui.js` | Counts, replay controls, filtering, annotations and evidence labels. |
| Unified viewer and Black sandbox | `test/playback/programmed-play.js`, `test/ui/main-viewer-controls.js`, `test/ui/ui-interactions.js`, `test/analysis/components/black-deviation-session.js`, `test/ui/black-deviation-sandbox-ui.js` | Shared next move, automatic side controls, manual adherence, cancellation, Black passes and reversible history. |

For example, `node --test test/chess/game.js` runs the piece movement and Undo tests.
`npm test` enumerates the active test files. `npm run check:browser`
exercises the six served pages in desktop Chromium and requires Node.js 22 or
later. Use `CHROME_PATH` to select a browser outside the usual install locations.
The register collector uses the author's trusted **Chebyshev radius 15** model
for all components. After the first physical queen turn establishes the focus,
every later queen turn is checked through its actual Black and White plies
before a distant continuation can be excluded. This includes moves by queens
already admitted. White capturer origins and affected blocker dependencies
remain in the footprint; activated pawns and passes are unrestricted. Accepted
radius exclusions are counted separately from unfinished budget work. A closed
result applies to this declared radius model, queen budget and finite exterior,
not arbitrary unbounded approaches. Only relevant component attacks and their
effects are expanded. Branches reaching 26 checked half-moves are safe under
the author's horizon rule; this outcome is separate from exhaustive closure
and from resource exhaustion before the horizon. See the
[register audit guide](register-queen-audit.md).
The [audit guide](black-deviations.md) documents budgets, workers, resumable
frontiers, stop-after-counterexample behavior and report rendering. Current
aggregate results are recorded in the standard, central JZ, queen-release and register reports linked above.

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

Use **W/A/S/D** to pan up, left, down and right. **Q** zooms in, **E** zooms
out and **F** fits the position to the board. On all six boards, hold the mouse
button to zoom about the square under the pointer with **Q/E** or the wheel.
You can keep dragging from that square. With the button released, keyboard
zoom uses the center. When a form field has focus, it receives the keystrokes.

**Create New Position** builds INC, JZDEC, WHITE, BLACK and HALT programs with
three initial registers and an optional 50-move clock. Custom definitions remain
in that browser; copying, editing or rebuilding starts an independent initial
game. Existing examples are ready to open.

The **Abstract machine** panel uses the paper’s instruction signatures with
uppercase register and state labels. For example, `Z3: JZDEC(R3, Z1, Z4)`
jumps to Z1 when R3 is zero. Otherwise it decrements R3 and jumps to Z4.
`WHITE(Z3)` adds White’s positive input to R1 and continues at Z3. In the
four-state preset, Black choosing 7 followed by two White increments leaves
R1 at 9. Example Machine 2 writes to R2 and displays `WHITE(R2, Z3)`.
`BLACK(Z2)` writes Black’s nonnegative input to R1 and continues at Z2.
Custom state names appear as entered.

The recorded main line attaches automatically where supported. Under
**Machine playback**, **Black plays automatically** and **White plays
automatically** control the two sides independently. **Play** enables both;
**Pause** disables both. It also stops a **State →** jump. In either
mode, a move already being checked finishes before playback stops.
The right control panel scrolls when its controls exceed the available height.
Move history reserves four rows even before the first move. From the fifth
move onward, scroll the list to see earlier moves. The panel keeps at most
28 rows in the document, even after a long state jump. Scrolling into earlier
history reads those moves from the game. Long coordinates stay on one line
and can be read by scrolling horizontally.
White's automatic play includes state-queen travel between components.
Playback speed ranges from **0.1×** to **8×**, including **0.25×** and **0.5×**
for slower inspection; it scales both move animations and the pauses between moves.
With only one side enabled, Play enables the other side too. Automatic settings
remain armed while waiting for human input or a manual move when the deviator
has no supported waiting move.
Switching browser tabs keeps playback running with the same sides selected.
Hidden tabs skip move animations. The browser may slow background timers.
Run `node tools/web/probe-viewer-transitions.js --built` after building Pages
to exercise actual tab changes, both single-side settings, modal interruption
and preset switching in Chromium. It also plays at least 96 plies on every
preset, resizes and zooms during play, then pauses, undoes and replays the
last move. [Browser controls and regression results](state-machines.md#main-viewer)

Run `node tools/web/probe-viewer-replacements.js --built` to replace a machine
while its editor or manifest is loading, exercise Undo at a BLACK prompt,
and switch between all 14 march review options under CPU throttling.
Add `--slow-network` for 120 ms of network latency and a 512 kB/s download.
[Worker fallbacks and interrupted moves](audit-storage.md#worker-failures-and-interrupted-decisions)

Run `node tools/web/probe-state-navigation.js --built` to advance and rewind
whole instructions on all ten presets, including repeated WHITE input and
BLACK input prompts reached partway through a jump.
Run `node tools/web/probe-state-interruptions.js --built` to pause a jump or
automatic play with the button or Space while a physical move is being checked.

**Follow camera** tracks the main line, programmed replies and manual deviations.
If both full squares are visible at piece-sprite zoom, it keeps your exact pan
and zoom, even when the move enters a new component. A square partly covered
by a control panel counts as out of view.
A move labelled **dummy move** leaves the camera in place, including when
you play that exact move on the board. You can inspect it with **Show last move**.
When a move after a deviation needs reframing, the camera shows both squares if
they fit at a zoom that shows piece sprites. On longer moves it shows the
arrival square. These rules apply with **Animate moves** on or off.
**Show last move**, **Undo** and **Reset** sit directly above **Move history**.
**Show last move** leaves the camera in place if both full squares are visible
at a zoom that shows piece sprites. Otherwise it frames both squares when
they fit, or just the destination for a long move. The camera stays there
when the 1.5-second cyan ray and destination highlight fade. Clicking again
restarts the highlight. The yellow dashed ray and circle still show the next
programmed move.
The button works with Follow camera off, after Undo and after the final move.

**Move →** plays the upcoming recorded move or supported deviation response.
That same move is highlighted in yellow. After a deviation, the viewer offers
the first deviator a **dummy move**. If White deviated, the viewer first tries
to return the original state queen to a marked square and advance her along
the recorded route. It checks each move on the current board. If Black has
closed a lock that the queen needs to cross, White looks for a waiting move.
Black continues to use the deviation policy after White rejoins the route.

For Black's dummy moves and for White's waiting moves, the viewer first tries
a quiet king shuttle, then other quiet steps by any friendly king. If the only
safe king step creates a new attack, it still takes priority over other waits. A
king must land on an empty, unattacked square and keep other friendly kings
covered against newly opened lines. When no king can do that, the viewer
looks for another quiet move, including a register-queen move.
Black kings belong to HALT chambers. The stock **JZDEC state** for example has one
self-looping instruction and no HALT, so Black has no king to shuttle.
On a position that omits its king index, playback finds the kings in its placed components
and checks live occupancy, including moved or newly placed kings.
The viewer labels the wait and uses it for **Move** and
automatic play. The deviator can also play another legal move. The opponent
continues to use its programmed responses. Manually playing the exact
programmed response also follows the policy. Undo restores history, inputs,
captures, clock and response state. Checked playback validates chess moves;
trusted playback skips repeated geometry checks only for authored moves.
Automatic opponents always validate their actual moves.
Undo, backward navigation and Reset pause both automatic sides. Selecting a
piece takes manual control of that side while leaving the opponent's setting
available for its response.

WHITE input requests a positive number of increments for the current visit.
BLACK input assigns a nonnegative value to R1 and requires a permitted S-square
offset; the interface excludes offsets reserved for R2/R3 and applicable JZDEC
barriers. Neither opponent invents the user's input. Register moves are real
algebraic chess moves, not register assignments or teleports.

After White deviates, a threat to the original Black input queen on X can
still require a numerical reply. Submit the value and offset in the input
panel or move that queen to a permitted S square on the board. Both paths
check the landing and the remaining critical-square defenses. An immediate
king capture, or Black's available terminal clock wait, takes priority over
an input prompt.

When Black deviates at the input prompt, White can follow the fixed exit
marks while a second register guards X. If Black takes the state queen,
White can use the recapturing guardian's vacancy. Before the first wall
queen moves, White checks the assembled position for an original actor
that could reach a forbidden entrance. [Input-prompt games](release-frontier-probes.md#black-deviates-at-the-input-prompt)

The viewer uses king-capture victory and, when enabled, an automatic draw at
100 halfmoves without a pawn move or capture. It does not enforce check. HALT's
recorded continuation ends by capturing the king. These conventions are distinct
from the manuscript's checkmate ending.

On the main line, the bottom status reads **Following the main line** and shows
the upcoming player's full authored move description and reasoning. It uses
the same cached action as Move and the yellow preview; notices do not replace
that explanation. Click the next-move coordinates below it to center the camera
on the moving piece at a readable piece-level zoom; a closer zoom is preserved.
The text is keyboard accessible and inactive when no physical next move is available.

Outside the main line, the bottom status explains the position's strategy
evaluation and the next available programmed move. A first Black deviation
with White following its supported responses is labelled **White winning** on
a machine with a Black king. With several HALT states White can head for any
of their chambers. Capturing the first Black king ends the game even while
other kings remain on the board. A kingless machine shows **White pursuing the
first bishop lock** until the first physical capture of an original lock pawn.
The viewer then records the milestone and allows manual play or Undo. A
first White deviation with Black following its supported responses is
labelled **Black can force a draw**. If the responding side departs from its
programmed response, or that response is unsupported, the position becomes
**Unknown** and requires manual play by both sides. Undo can restore the
supported branch. A manual reply made before its programmed response could be
verified is also unknown, with that uncertainty stated explicitly rather than
asserting that both players deviated. Actual game outcomes take precedence over these strategy
evaluations. A missing programmed response has a centered notification for
either side; loading and explicit input choices are separate states.

The queen-release test succeeds when an original non-state White queen gains a
legal destination after being blockaded, when one actually moves, or when White
captures the Black king. A liberation replay ends on the ply that opened the
square and identifies the available move. The viewer can still play the queen's
move. If a Black bishop takes a White pawn and an eligible original guardian
can safely recapture, that White move is checked before counting a newly
mobile queen. The separate confinement and register-attack audits continue their
safety checks after liberation. On the assembled board the first physical move
of an original non-state queen starts the [victory march](victory-march.md).
Throughout the march the responder checks every surviving register queen
before advancing. A permitted capture of a register takes priority over
keeping the travelling queens in mutual guard. After Black replies, White
continues with the pair, a survivor or replacements from the active wall.
At activation and on each march decision, White protects every White king.
A move by a king or by a piece screening it from a rook, bishop or queen
is checked on the resulting board. A kingless lock-pawn milestone still
leaves Black a physical turn.
The pair prefers an exterior descent to the next horizontal wall. A boxed-in
wall band may use a local gate. Vertical pipes in the logic and register
blocks remain closed to the march. White checks Black's original actors on
both sides of every exchange, including the position immediately after a
Black capture. A sealed bishop lock admits its designated entrance-pawn
exchange when White can immediately recapture. The reviewer includes
physical games, the interior census of the current four-state R1 position
and simulated register captures.
[March evidence and controls](victory-march.md)
In the central JZ gate, after the state queen takes the critical pawn on
`(54,49)`, she goes to `(55,49)` and then directly to `(55,43)` whenever
the file is available. The prescribed detour goes through `(58,46)`. From
`(55,43)` she goes to `(56,44)`, freeing the file for the White pawn and the
piece behind it. The physical capture on `(54,49)` commits White to that
pawn and wall. A permitted gate-bishop capture can interrupt the route. If
the next prescribed move is blocked, the viewer reports the blocked route.
When the two mobile gate bishops guard one another, an eligible wall
guardian can still recapture on an unrestricted square. At `(59,48)` the
bishop from `(60,47)` does so immediately, opening two original White queens.
The [manuscript checks](validation.md#manuscript-release-routes) give the
actual moves that open the first non-state queen's square.
The finite Black-deviation tools additionally enforce their
documented blue-entry and original-edge criteria; these are not general chess
legality rules in the machine viewer.

The expandable **Debugging tools** section begins with the
review and sandbox links, **Show green capture squares**, and **Inspect
refutations (click board)**. The [Black sandbox](https://mjtb49.github.io/ChessMinskyWebsite/black-deviation-sandbox.html)
selects a local release setup. The human can move Black pieces or pass and
inspect White's programmed response. Use the White reviewer for component
capture approvals and the main viewer to play White deviations.

## Current goals and limits

The objective is to make every declared finite test either resolved or explicitly
classified by its remaining obligation. Resource-limited branches remain
inconclusive until examined or closed by a valid completion certificate.
Missing adjoining geometry, an explicit input choice, unsupported policy and a
concrete counterexample are different outcomes. A failure witness refutes an
all-replies claim without examining every remaining branch.

Exact transpositions and completed continuation certificates reduce repeated
work. Every component names its pockets **Interior 1, Interior 2, …**, starting
at 1, with stable IDs and colors.
Each local gate bishop has its own area except JZ's shared dual gate.
JZ's vertical bands are `x <= 36` (Interior 7),
`36 < x < 66` (Interior 5) and `x >= 66` (Interior 8). Both dual-gate
bishops occupy the center; the component has eight interiors.
BLACK Input's lower gate pocket at `y <= 67` is Interior 4; its upper chamber
at `y >= 68` is Interior 7. The full
two-gate Transition Exit variants split at the central blue `x=22` entrance.
Review overlays distinguish these areas. In both fifty-move gates the right
bishop's enclosed chamber belongs to Interior 3. All interior squares at
`x ≥ 18` lie in Interior 3 except `(18,20)`, where the upper-left bishop
remains in Interior 2. Six squares on files 15–17 also belong to Interior 3.
The [complete boundary](black-deviations.md#regions-and-square-labels) includes
Black confinement squares beyond the state queen's route.
The criterion checks every actual cross-area arrival after
each ply and every legal cross-area target whenever Black moves next, including
Black-to-move setups. It runs on the full board, including actors omitted from
an individual projected reply inventory.

On phones, the Black deviation reviewer, Black sandbox and White guardian
inspector put the board above the sidebar in one scrolling page. The board
has its own height so that wrapped controls and longer status messages leave
room to inspect the position and pan the board. Scroll outside the canvas to reach the
component controls and reports below it.

Review canvases reuse a world-aligned checkerboard tile, draw only visible
compressed pocket rows, and retain legend nodes while panning. The Black review,
sandbox and guardian inspector combine pointer and wheel events into one draw
per animation frame; camera changes reuse parsed piece coordinates and do not
recompute audit or guardian coverage. The White reviewer also batches drawing
and omits the fine checkerboard below four pixels per square. GUI regressions
cover clipping, stable colors, frame coalescing and cache refresh after play.
In a 1200×800 mock-canvas benchmark of the Black review and sandbox, a burst
of 100 pan and 100 wheel events uses one paint and one layout read.
The guardian inspector's full gesture test
includes pointerdown and pointerup: those two commit events refresh layout,
while the 200 motion events and their single paint share those measurements.
The cached canvas origin expires after each frame and on resize or nested
scroll, so moving the container does not leave stale pointer coordinates.
JZ uses 4,070 drawing calls and INC top 5,111 in this fixture. These are
deterministic drawing-operation counts, not measured browser frame rates.
Loading a large saved report still requires parsing its JSON, but pan and zoom
operate on the selected fixture without rescanning other report cases.

The Black reviewer has one **Register queens** inventory for relevant
component attacks, radius 15 and the author's 26-half-move safe horizon.
Component coverage shows checked candidate prefixes, retained state expansions,
accepted exclusions, horizon-safe branches, pending search
positions, exterior stops and actual limits separately. A retained exclusion
example ends at the checked Black/White prefix; it invents no later moves.
Structural criterion certificates remain distinct from an exhausted search.

The Black reviewer has one **White queen release** inventory. Each authored
setup starts once with all local Black actors eligible. The first Black pawn
captured by the tracked White state queen fixes the original interior whose
Black pieces can move for the rest of that line. For example, JZ
Q`(68,55)`×`(65,52)` selects Interior 5. Black can also pass. White uses the
whole board, and confinement is checked for all original Black actors. The
ordinary confinement inventory still projects each original interior and
continues checking after liberation. [Release results](white-queen-release-results.md)

Exposed-square categories describe the original position and guide captures.
Green requires five safe successive White defenders plus one for each Black
pawn attacking the square in the original position, up to seven defenders.
In the two WHITE-input transition entrances, (39,42) belongs to Interior 2.
The four horizontal entrance squares run from (40,42) through (43,42).
BLACK Input has separate geometry and its own White capture restriction on (39,42).
Current defender availability is displayed separately from that classification.
Any legal physical capture of a Black king has absolute priority and ends the
game, including captures by stationary actors and the state queen after a local
release endpoint. Nonterminal capture-safety checks cannot veto it; an audit
failure already observed after Black remains recorded.
On a later queen attack, White tries the current White occupants of the
designated defender squares in order, skipping absent, illegal or unsafe
capturers. The remaining physical queen count governs practical defense
diagnostics, while every nonterminal actual capture must preserve Black immobility and
the relevant next pawn reply. Original unsafe targets remain forbidden.

Toggle **White capture restrictions** in the Black reviewer, Black sandbox or Guardian
inspector to see orange dashed outlines on fixed blockade squares, including empty
squares where a pawn recapture could start a series of pushes. For HALT
blockades the outlines cover direct captures and immediate pawn recaptures. Every nonterminal
White capture skips those destinations. On other squares, the responder still
checks original guardian eligibility, defended gate bishops and the safety of
vacating the capturer's origin. The state queen leaves a Black pawn defended
by a local mobile gate bishop in place, except on JZ `(52,43)`, where White
may capture any Black occupant. The green/red/purple exposure overlay
describes the separate register-queen rule. See the [examples and square derivation](white-guardian-roles.md#capture-restriction-diagnostics).

The current reproducible JZ diagnostics are
`node tools/diagnostics/analyze-jz-release-pockets.js` and
`node tools/diagnostics/analyze-jz-guardian-clearance.js`; they state their finite scope and
write optional results under `.tmp/`. They do not replace full phase coverage
or prove that JZ's interior analyses can be combined under arbitrary joint play.

The live Black opponent remains incomplete for arbitrary White deviations,
especially unreviewed non-pawn releases, unavailable remote resources and
unsupported receiver continuations. Supported branches stop with a concrete
reason when their assumptions fail. Consult the current policy and results
documents above before interpreting a green square or a completed search.
