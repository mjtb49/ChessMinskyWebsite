# State transitions and their owners

The machine program, chess game, playback controls and audits each have a different clock. One Minsky instruction can take many chess plies. A camera frame advances on a scaled timer. A search cursor advances when a reply has been examined. Keep those clocks independent when changing the application.

## Construction and play

| State | Event and transition | Implementation |
| --- | --- | --- |
| Minsky instruction, three register values and the current state | INC advances its register and follows its target. JZDEC branches on zero and decrements the nonzero branch. WHITE accepts a positive iteration count and BLACK accepts a nonnegative input. HALT selects its terminal chamber. The construction compiles this program into components. During play, the board history supplies the positions of the state and register queens. | [Construction](../src/construction/), [abstract machine projection](../src/playback/abstract-machine.js) |
| Chess turn, sparse board, halfmove clock and outcome | Both checked moves and trusted recorded moves reach `commitMove`. A successful ply updates occupancy and switches the turn. A pawn move or capture resets the clock. A physical king capture wins immediately. With the fifty-move rule enabled, 100 quiet halfmoves produce a draw. Undo restores the saved board, turn, clock and outcome, and advances the position version. | [SparseGame](../src/chess/game.js), [game regressions](../test/chess/game.js) |
| Component traversal | Each line supplies a start node and labelled edges for its actors. Matching an edge advances the node and its actor. A branch chooses among edges, including equivalent alternatives. A mismatching legal move records a deviation at that ply. A node without outgoing edges completes the chapter. Reconciliation uses the actual move history and the identity of the entry move. | [ComponentPlayback](../src/playback/machine-components.js), [instruction lines](../src/playback/instruction-lines.js) |
| Machine chapter | Arrival → optional clock gate → instruction → departure → transition components → arrival at the selected state. A WHITE repeat returns to the current state's entrance with the same input visit. The initial START gate has its own entry. Missing geometry or an unsupported transition stops recorded playback with a reason. | [MachinePlayback.plan and prepare](../src/playback/machine-line.js), [machine playback tests](../test/playback/machine-line.js) |
| Player input | A WHITE visit requests one count. Confirmation before its prompted move also plays that move. After a matching manual move the prompt follows the queen to the repeat decision. A physical repeat raises the smallest valid total until undone. Undoing the confirmed entry move reopens the input. BLACK resolves its input edge from the value and permitted S-square offset. Missing non-equivalent edge choices also stop automatic playback. | [Chapter input state](../src/playback/machine-line.js), [prompt selection](../src/playback/playback-controls.js) |

## Main viewer

One `ProgrammedPlay` decision supplies the yellow preview, Move, exact manual comparison and the next automatic move. Each decision captures the game object, board version and invalidation generation. A separate execution ticket protects an asynchronous commit. The two automatic-side selections are independent user preferences. [Decision owner](../src/playback/programmed-play.js)

After a move finishes animating, Undo, the input fields and the machine picker
are available while the next programmed response is calculated. Automatic play
waits for that response before starting its usual timer. Undo or a machine
switch during the calculation supersedes it and cancels that timer.

The evaluation tracks the first deviator, whether the responder followed its
prescription, and a played lock-pawn milestone. It reuses the result for a
retained history prefix and checks the latest physical move again while its
response record can still arrive. Undo follows the surviving moves. Changing
the recorded departure reuses the evaluation before that ply and rechecks
the affected moves. Each WHITE chapter identifies the original input prompt
by its index in that branch, including after a repeat or an Undo.
[Long-history and rewind measurements](audit-storage.md#replacing-a-position-during-loading)

After 128 physical plies on a machine's main line, playback starts checking
the actual history for White's capture and immobility restrictions in the
background. It checks every 128 plies through the first 4,096, then every
512 plies. The interval grows further on very long histories.
A move can proceed while that check runs. The checker copies
the move coordinates, actors, captures and pre-move positions, checks every
new ply, and compares the completed prefix with the live history. The first
Black departure can then reuse that prefix and inspect the remaining plies.
Undo, edited moves and edited historical boards invalidate the affected
suffix. An earlier recorded violation still reaches the foreground response.
Switching machines cancels the outstanding job.

On long adopted histories, the browser checks the prefix in slices before
selecting a White reply. Intermediate candidate checks on that same board
share the result. Before publishing a move or a failure, White compares
the entire mutable prefix again in one uninterrupted check. Playing a
proposal also checks the position independently. An editor can change an
earlier move or its Undo board even while the viewer yields to input.

**State →** becomes available when the current position has a programmed
move. It plays and checks each physical ply until the next instruction entry,
input prompt or game end. The move list, camera and landmark rays update at
the end of the jump. Between plies, a long jump gives the browser time for
input and rendering. The toolbar shows Pause during a jump. Clicking it or
pressing Space turns off both automatic sides and finishes the current ply
before stopping. The same rule applies to automatic play.
The history panel reads a window from the current game's physical moves.
Playing or undoing a move shows the latest four rows. Scrolling updates the
displayed move numbers and coordinates independently of the programmed action.
The browser regression checks the first, middle and last rows of histories
up to ten million plies. [Browser checks](../tools/web/check-browser-guis.js)
Both WHITE submit buttons require a positive exact count and display the
playback owner's reason if earlier manual moves require a larger value.
[Browser and rewind checks](audit-storage.md#whole-state-navigation) · [Pause during a physical move](audit-storage.md#pausing-playback-and-copying-a-position)

Each prepared chapter records its state visit. During a jump, playback
reads the visit from the latest chapter that still fits the physical
history, including immediately after a direct Undo. Clock-pawn lookup
resumes at the last retained 128-ply checkpoint and tracks the original
pawn through movement or capture. The viewer, recorded clock gates and
the march's deadline reset use this same result.
[Long-game comparisons](audit-storage.md#quiet-register-starts-and-long-playback)

Each strategy also binds a selected physical reply to the game that produced
it. Two forks can share a store, version number and even the same occupants
on the move's endpoints. Trying a proposal on the other fork leaves the
original proposal available. Cancelling the White selector retires its ready
and in-flight replies. [White fork and cancellation tests](../test/strategy/white/white-king-priority.js) · [Black fork test](../test/strategy/white/black-king-capture.js) · [Numerical replies](../test/strategy/black/machine-strategy.js)

Forty sampled late-game lines across the ten presets exercised both choices
of first deviator. On each of 200 responder turns, a different legal move
put both players into manual play. Undo restored the same prescribed move
and reason, and manually matching it kept the first-deviator policy available.
[Bounds, input choices, examples and replay commands](audit-storage.md#mixed-deviations-and-rewinds-on-the-ten-presets)

The recorded line checks for an immediate king capture and, on Black's turn with the clock at 99, a verified drawing wait before displaying an input prompt. After White deviates, a prescribed X-to-S reply can still request Black's value and offset. The input panel and a manual queen move validate the same destination on the current board and record the same Black response. Changing the input retires the pending decision. [Black responder](../src/strategy/black/machine-strategy.js), [viewer input tests](../test/ui/main-viewer-controls.js)

On Black's dummy turn, the selector tries the live kings before other pieces.
The king origins come from the manifest or its placed components. Current
occupancy and sparse edits determine which kings can move. A fallback
records whether Black has a king and whether any safe step was available.
[King discovery](../src/chess/king-squares.js) · [Physical viewer replays](../test/playback/jzdec-register-wait.js)

The missing-response warning belongs to its game, board version and decision
generation. The capture overlay uses a separate request for each game and
eight-square viewport boundary. It prepares the whole boundary region and
clips it to the current view at draw time. Dismissing an editor retries
an interrupted request, and moving beyond all components clears the count.
The browser regression interrupts a real lookup, replaces the game while
another lookup is pending, and exercises tab switches, resizes and Undo
through at least 96 plies on each preset.
[Overlay tests](../test/strategy/black/machine-strategy-ui.js) · [Browser results](audit-storage.md#sustained-viewer-playback-and-interrupted-lookups)

| Owner and state | Events |
| --- | --- |
| Decision cache · `idle`, `checking`, `ready` | Refresh starts a check or shares an existing check for the same position. Only the current check can publish its result. A ready result can be an action, input request, terminal result or reason for manual play. Invalidating a decision retires any pending check and execution. A rejected execution retains its failure until invalidation. |
| Transport · `idle`, `auto-ready`, `auto-step`, `finishing-step`, `manual-step`, `state-jump` | Play arms an automatic sequence. A tick enters an awaited step and returns to ready between moves. Pause during that step enters finishing-step until completion. Pause between moves cancels the timeout immediately. A state jump checks for a stop before starting each move. Speed changes retime the remaining delay. [Transport and clock](../src/playback/playback-controls.js) |
| Adherence · `mainline`, `checking`, `input`, `strategy`, `unknown`, `march-complete`, `outcome` | The first departure records a side and ply. A physical dummy move or a different legal move by that side leaves the responder available. A numerical Black defense waits in `input` until the user selects a move. An exact responder move preserves adherence. An unverified human reply, unsupported response or different verified reply leads to unknown. A kingless march milestone opens manual play. The chess outcome has priority over these evaluations. Undo re-evaluates the surviving history. [Evaluation and move records](../src/playback/programmed-play.js), [deviator waits](../src/playback/deviator-wait.js) |
| Move animation · `framing`, `moving`, `tour-framing`, `departure`, `arrival`, `pawn`, `finished` | A visible move animates directly or tours the departure and arrival of a distant register queen. A clock-pawn tour has one segment. Hiding the tab or taking over the view finishes the animation and releases its waiters, including during camera preparation. Follow and Show last move use the current position and their own camera requests. [Animation and camera geometry](../src/ui/move-visuals.js), [viewer integration tests](../test/ui/main-viewer-controls.js) |
| Position, viewport and pointer | The picker remains available during loading. A new selection retires its predecessor and any pending editor opening. The viewer prepares the replacement store, game and playback together before installing them, then requests visible chunks and a fresh decision. A failed manifest leaves the last installed game playable. The viewport keeps its current and desired frames while a request is pending. A pointer press establishes an anchor for dragging or zooming. Release, cancellation or lost capture ends the gesture. Selection and legal-ray checks discard results for superseded requests. [Viewer handlers](../src/viewer/app.js), [canvas interaction tests](../test/ui/ui-interactions.js) |
| Static occupancy and rendered chunks | A first read expands the template's occupancy map. Chunk queries share an in-flight load, cache its result and evict older unpinned chunks. Sparse chess overrides take precedence. Moving, resetting and undoing invalidate position-dependent rays. [PositionStore](../src/chess/position-store.js) |
| Custom position and export | New, copy and edit populate the same form. Submit moves the editor from editing to validation, then to a cancellable worker build. During opening, the editor locks dismissal while it saves the definition locally and loads the game. Success closes the dialog. An error restores editing with the form values intact. Cancelling a build aborts its worker and closes the dialog. Position and game exports serialize the selected snapshot. [Editor](../src/viewer/position-editor.js), [clipboard](../src/viewer/position-clipboard.js) |

The position editor keeps a stable destination ID for each instruction branch.
Renaming a state updates the closed selectors that refer to it. Removing a
state clears its incoming links, and focusing a selector opens the full list
of remaining destinations. The browser regression exercises all three events
on a copy of the 521-state Halting Game Simulator. In Chrome 158, over 20
edits per machine in an unthrottled desktop session, median input-handler
time fell from 31.4 to 2.9 ms for Universal and from 39.5 to 3.2 ms for
the simulator. [Browser regression](../tools/web/probe-viewer-replacements.js)

### Panning the machine overview

The board renderer retains component and route paths for the current store,
zoom and active state. A margin of one quarter of the viewport on each side
lets nearby pans translate the paths. Changing the zoom or active state, or
leaving the margin, rebuilds them. The renderer draws dense overviews into
one reusable image when the padded area fits within 4,194,304 physical
pixels. Larger displays can use the same vector paths directly. The renderer
projects the visible labels again on each frame to keep the text sharp.

On the two largest presets, 60 Chrome whole-machine pans per preset took
4.3 ms median JavaScript paint time for Universal and 4.5 ms for the
Simulator, down from 22.5 and 27.7 ms. The camera checks also exercised the
mouse-held zoom anchor and checked that panning reused the position's
programmed decision. [Browser samples, controls and limits](audit-storage.md#large-preset-camera-and-pointer-controls)

## Response policies and physical milestones

| History owner | Events and scope |
| --- | --- |
| Black responder | The first White departure selects the Black response policy. Each Black turn checks the actual position and the ordered response rules. Capture approvals, refutation-tree nodes, local lock progress, required clock defenses and wait resources supply candidate replies. A verified physical reply records its certificate. White returning to marked squares retains the first-deviation history. [Black dispatcher](../src/strategy/black/machine-strategy.js), [White deviations](white-deviations.md) |
| White guardian and release policy | Capture priority is recomputed from current occupancy, original identities, fixed restrictions and actual history. The local continuation tracks its route and cursor. A permitted interruption can consume a turn, commit White to a specific wall or require replanning. The state queen and local actor ownership survive physical moves. The assembled adapter checks the board again before committing the proposal. [White continuation](../src/strategy/white/white-continuation.js), [release chooser](../src/strategy/release/white-queen-release.js), [guardian rules](white-guardian-roles.md) |
| Victory march | The first physical move of an originally owned non-state queen records an activation. A new original wall or eligible band becomes the latest activation. A native guardian can recapture inside its own pocket. An actual departure subjects that queen to the traveller escort rules. The march tracks the wall vacancy, lead queen and escort, intercepted travellers, recapturing queen, new releases, opened locks and HALT-clock progress through physical history. Capture of a king ends the game. With no king or HALT destination, capture of the first original lock pawn ends the programmed march. [Activation history](../src/march/victory-march-state.js), [march dispatcher](../src/march/victory-march.js), [route and limit details](victory-march.md) |
| Travellers after a register capture | A permitted register capture can separate a marching pair. White checks for another capture on each turn. The physical history identifies surviving partners, earlier travellers that can rejoin, and the active band for replacements. Undo restores those choices from the shortened history. [Escort and handoff](victory-march.md#black-blocks-or-captures-an-escort), [replay tests](../test/march/replays/four-state-clock-register-march.js) |
| Exposed squares and defender resources | Defended, vulnerable and unsafe are classifications of the original geometry. As pieces move, the available occupants of the designated defender squares and the safe replies change. The original classification remains attached to the square. [Exposed squares and inspector](exposed-squares.md) |

## Review, replay and search

| Owner | State transitions |
| --- | --- |
| Black deviation sandbox | `BlackDeviationSession.phase` selects `black-turn`, `stopped`, `release-complete` or `game-over` for the history cursor. A legal Black ply or explicit pass goes through post-Black checks, White response selection and post-White checks. Setup relocation has its own turn record. Undo and Redo restore saved physical turns. Playing from an earlier cursor replaces its redo branch. [Sandbox session](../src/review/deviations/black-deviation-session.js), [session regressions](../test/analysis/components/black-deviation-session.js) |
| White deviation reviewer and capture authoring | A case follows its setup prefix and chosen deviation, then reviews the prescribed response. Case decisions can be pending, approved, rejected or stale. Changed fingerprints invalidate the corresponding sign-off. A refutation has a current tree node, open or contained leaves, and validated links. The preview traverses a branch read-only. [Component reviewer](../src/review/components/component-review-ui.js), [refutation author](../src/review/components/refutation-author.js), [capture preview](../src/review/components/capture-preview.js) |
| Guardian inspector | Selecting a component replaces the model. Piece/target selection, the display mode and the current board select the visible ordered defenders. Rendering reads that selection. [Guardian model](../src/strategy/white/white-guardian-model.js) |
| Report selection and replay | Selecting a report, fixture or worker request supersedes its predecessor. Replay reconstructs the selected position at a cursor. A displayed pending reply is a preview. The audit witness player and sandbox share one replay timer per view. The march gallery uses its own fixture, physical replay and activation/challenge cursors. Seeking or changing games stops the active replay. [Witness and sandbox timer](../src/review/deviations/replay-timer.js), [march gallery](../src/review/march/victory-march-review.js) |
| Local-deviation search | Each setup supplies original actor identities and a search frontier. A legal local Black turn or abstract pass generates an actual White response or an explicit outside action. Checks after each actual ply can record a failure. A missing context, unsupported response or unfinished frontier has its own reported status. The separate extended pipe archive retains its original evidence. [Black deviation search](../src/analysis/search/black-deviation-audit.js), [bounds and archive](black-deviations.md) |
| Queen-release search | Before the tracked state queen first captures a Black pawn, every local actor is in scope. That capture fixes the original interior for future Black replies. White's board and the checks on all original actors remain in scope. A physical king capture, an actual non-state queen move, or an eligible newly liberated queen settles a release branch after the applicable safety and capture checks. [Release search](../src/analysis/search/white-queen-release-audit.js), [saved results](white-queen-release-results.md) |
| Release closure | An exact position opens with its entire legal reply inventory. Each edge is pending, a child obligation or a terminal outcome. An opened node receives a completion certificate only when every edge settles. Unknown children and cycles remain open. Queue cursors, transposition depth allowances and resource limits govern which work can resume. [Proof graph](../src/analysis/search/release-proof-graph.js), [queue](../src/analysis/search/release-search-queue.js) |
| Register-queen search | A branch tracks deployed and surviving registers, enabled original pawns and whose turn comes next. The first relevant physical queen turn and checked White response fix the focus. Actual plies are checked before applying the radius-15 relevance rule. Failure, context requirement, horizon-safe at 26 halfmoves, exhaustive closure and unfinished search retain separate evidence. [Register search](../src/analysis/search/register-queen-audit.js), [register audit](register-queen-audit.md) |

Collector checkpoints persist their search state and the identity of the runtime, geometry and options that produced it. The published counts and replay samples describe the recorded searches at their recorded bounds. The validation guide identifies the tests and evidence appropriate to each change. [Audit storage](audit-storage.md), [validation](validation.md)
