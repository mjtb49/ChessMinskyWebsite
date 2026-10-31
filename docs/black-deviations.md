# Black deviations and White responses

The Black deviation tools investigate local Black moves against a deterministic,
partial White response policy: local captures, plus the authored HALT threat
continuation. A separate state-queen release layer now supplies local candidate
sequences and recorded White continuations, stopping at the first move by a
non-state White queen. Its bounded evidence is separate from the capture-only
deviation reports. Existing approvals in the
[White deviations reviewer](white-deviations.md) concern Black's answers to
White deviations; they do not certify these Black deviation results.

## Inspect and experiment

Start `npm run web`, then use these pages:

| Page | Purpose |
| --- | --- |
| [Black deviation review](../dist/black-deviation-review.html) | Inspect saved coverage, representative witnesses, assumptions and region overlays. **Browse tested scenarios** computes pages of 50 individual probes, including captures and nonterminal moves. |
| [Black deviation sandbox](../dist/black-deviation-sandbox.html) | Make your own legal Black moves, with automatic local White responses or explicit sandbox passes. |
| [White guardian inspector](../dist/white-guardian-review.html) | Inspect every piece's guardians, including direct and reserve support, blockers, roles and target priorities. |

The [saved findings](black-deviation-results.md) summarize the current artifact.
The artifact keeps compact representative cases, not every move history. Probe
pages replay the deterministic search in a background worker using the saved
settings. Later pages can take longer because earlier work must be replayed.
Cancelling a page stops its worker. A page shows tested outcomes within those
settings, not every possible continuation of the game.

The reviewer's audit selector switches between the standard component inventory
and the extended pipe-crossing analysis. Only the selected report is downloaded.
Switching reports cancels pending probe work and resets the previous selection.
Extended rows retain their own search settings and starting histories, so probe
pages replay the selected experiment rather than an unrelated default search.

In the sandbox, select a component and a recorded arrangement. Ordinary
components have three register queens in total, counting any resident queen;
the supplied exterior queens start next to one another. HALT State Top also uses
all three register queens in every arrangement. Transition components have zero. Single
Pieces are omitted. Select a Black piece and its
destination, or enter exact coordinates. Each accepted turn records the Black
move and White's response, or a clearly labelled sandbox pass. White passing is
an experiment convention, not a legal chess pass.

Before the first actual White response, moving a register queen between empty,
unguarded exterior or entrance-ray squares can relocate it even without a legal queen path.
This is explicitly recorded as an exterior relocation, not a legal chess move.
Finite special entrance thresholds and interior squares are excluded; all physical White attacks count
as guards, including attacks of pawns whose policy forbids captures. Ordinary
legal moves can still enter attacked squares for sacrifice experiments. The
first White response locks relocation; Undo restores the lock state of that turn.

**Edit exterior setup** also restarts the experiment and lets you place supplied
queens on safe empty exterior squares or unguarded entrance-ray squares. It
still rejects interior and physically guarded squares. This additional ray
placement is also available in automatic relocation before White first responds.
Both endpoints must be safe exterior or actual entrance-ray squares. Resident queens keep their authored
squares. Turn setup off before playing. **Undo turn** and
**Redo** reverse or restore the whole Black/White turn; a history entry restores
that point, and a new move there replaces later history. **Reset** keeps your
chosen exterior setup. Pan, zoom, **Fit all**, **Local view** and region overlays
help inspect large components. There is no human move limit or fifty-move draw;
king capture ends the experiment and can be undone. Selected pieces remain
movable after panning them offscreen; unseen intervening blockers still count.
Starting queens use a nearby safe adjacent group around the component's boundary.
Stationary White pawns that never capture have a rose background and outline in
the sandbox, audit reviewer and guardian inspector, independent of region layers.

Horizontal WHITE-corridor arrangements include the entrance, both connector
tiles, and a transition exit. Their actual neighboring pieces appear on the
board and participate in moves and White responses; selecting a component does
not erase the next tile's boundary pawns.
Gate-guard deferral labels currently refer to the selected component. A guard
pawn in a neighboring tile may therefore be labelled continued instead of
deferred; its moves still remain in the search. Deferral never exempts a move
from the original-immobility invariant.

The sandbox and inspector load templates and derive only the selected
arrangement's roles in a worker. They do not download a policy matrix or the
full audit report.

## State-queen release and moved bishop guards

The main viewer's **Play one White response** and **White replies automatically**
combine guardian captures, local release play, and legal recorded White
continuations. During an active release, an available safe capture of an
unguarded gate bishop takes precedence over the release sequence. This includes bishops whose guard pawn
has advanced. The continuation is then rechecked or replanned from the actual
board. A gate-guard push away from the state queen still need not receive an
immediate local capture; White can advance along her recorded route. Otherwise,
a safe actual move by an original non-state queen ends the requested
continuation immediately, before an optional pawn, rook or bishop recapture
can prolong the line. If no such endpoint is available, the prescribed guardian
capture retains priority over ordinary release moves. Actual queen captures
and king captures remain immediate responses. The game, sandbox and offline
release audit use this same ordering.

The author's 2026-10-31 correction strengthens the earlier entrance-ray test.
The original board defines which Black non-pawn pieces are immobile. After
every ply, each surviving such piece must still have **no legal move**, including
a capture of an adjacent White piece. A later block or recapture cannot repair
an earlier violation. The check preserves original identities through moves,
captures and replacements; a setup cannot redefine the baseline.
The geometric check also runs on terminal king-capture boards. A failure there
does not assert that Black receives a move after the game has ended; no terminal
exception to the author's stronger invariant has been assumed.

White must never capture a defended gate bishop, regardless of the capturing
piece. Defenders are evaluated after the hypothetical capture, including lines
uncovered when White vacates its origin. Policy version 3 applies this restriction
to guardian captures and queen-release planning. A rejected candidate can be
replaced by another safe move; an already violated position stops continuation.
The previously suggested transition-exit bishop interposition is withdrawn:
the earlier defended gate-bishop capture was already forbidden.

The sandbox retains an actual Black move that violates the invariant, labels
White's response **stopped**, and requires Undo or Reset before another move.
It never turns an invariant failure into a pass or an artificial game victory.
Live automatic responses validate the assembled sparse board before proposing
and committing moves, without enumerating the entire generated position.

The ordinary gate prefix follows the manuscript's Qxt15, Qu15, t15, Qxu14,
Qxv13, Qu14, v13 motif, translated to actual template coordinates. Further
clearance moves and critical-crossing or branch-pawn openings are searched
locally. Every proposed move is checked on the current board. A saved line is
a **candidate**, not a certificate against every Black response. A changed Black
move can obstruct it, require an intervening capture, or leave an unresolved
continuation. The viewer stops explicitly when it cannot supply a response.

The first actual move of any White queen other than the identity-tracked state
queen is the endpoint, including a guardian queen's capture. Being geometrically
mobile alone does not count. Undo restores the previous continuation and endpoint
state. Subsequent queen-army play remains deferred. King capture and the main
viewer's existing fifty-move rule still apply.

In the sandbox, state-queen setup is optional. The configuration selector covers
empty geometric interior squares paired with recorded Black arrangements and
optional moved gate-guard pawns. These are experimental setups, not claims that
every pairing is reachable in the assembled game. Paged probes run in a worker
and show tested counts and unresolved branches. The existing capture-only mode
and exterior register-queen experiments remain available.

The page-probe selector offers **Quick** and **Standard** limits. Standard uses
32 expanded positions, 256 Black replies, 24 plies and 64 planning nodes per
configuration; Quick uses 4, 32, 20 and 32 respectively. Both are cancellable.
Reaching any limit leaves an unresolved result, even when the retained line
contains successful endpoints.

The Black deviation review's **White queen release** report loads
`dist/data/white-queen-release-audit.json` on demand. It records explicit local
Black-response branches, replayable endpoints, failures and context gaps.

To find the INC top examples directly, open
[INC State Top release results](../dist/black-deviation-review.html?report=release&component=state_caps%2Finc_state_top.txt).
Each selected phase shows its completed endpoints and unresolved search stops.
**Show a successful release from this phase** opens a retained alternating
witness even when the selected record is an inconclusive frontier. The report
counts unresolved stops before grouping representative records; these counts
are not numbers of distinct bugs or independent positions.

Regenerate or verify the saved release report with:

```powershell
npm run audit:release
npm run audit:release:check
```

The [dated release evidence snapshot](white-queen-release-results.md) summarizes
the saved results and separates initial setup checks from continuation coverage.

The release report and configuration probes have finite node, edge, ply and
planning budgets. They do not certify all infinite-board Black moves or all
possible altered positions. In particular, remote register-queen deployments,
unresolved joined geometry and unexamined configurations remain coverage gaps.
The main viewer validates proposed moves and immediate state-queen safety
against the actual sparse assembled position, including distant attackers. It
loads release code only when needed and runs planning in a cancellable worker;
it never downloads audit reports or runs the combinatorial audit during play.
Pawn and other clearance moves still use a finite local safety model; global
containment of distant pieces is not certified by validating one live move.

Exact transposition keys retain guardian identities, original Black pawn owners
and the remaining release obligation. The planner also reuses matching release
suffixes after equivalent openings. These reduce repeated work without treating
different bishop-guard states as interchangeable. The complete finite setup
inventory receives a separate immediate-attack check: an initially unguarded
queen square is not a passing release continuation. Continuation counts and
unexpanded obligations remain separate in the report. Multiple arbitrary prior
deviations are beyond the single-guard-push setup inventory.

Live planning is deliberately separate from that audit. A general geometric
gate motif supplies the manuscript pawn-clearance prefix; live blockers,
guardian captures and unguarded-bishop priority determine how to continue after
each actual Black move. There is no response table indexed by every Black move.
An idle worker retains bounded geometry/position caches between turns; active
work is cancelled on position changes, and obsolete workers are disposed.
Only components containing the queen or an actually reachable target are
probed, rather than all candidates in a broad spatial-index chunk.

The older standard and archived extended deviation reports retain their original
capture-only meaning. The release inventory is separate; none of its commands
reruns or resumes the archived extended pipe-crossing investigation.

### Finishing short continuations

The release search prioritizes short remaining candidate sequences while still
serving the shallowest pending position every fourth ordinary reply. Before
leaving a nearly finished position pending, it can check up to two complete
Black turns, including White's actual responses. Every tested Black edge uses
the same phase budget. A bishop sacrifice that forces White to capture first
therefore remains a branch to check, even when a wall queen can already move.

Only a fully enumerated position whose branches all reach an actual endpoint
or a terminal king capture earns a reusable positive certificate. Finishing
the untested suffix of a partially expanded move list does not certify the
earlier branches. Failures, missing responses, cycles, exhausted budgets and
positions with no local Black move never become successful certificates.
The latter require a real move elsewhere in the assembled game, not a chess
pass. Reused certificates are counted separately from newly tested endpoints.

Exact keys preserve actor identities, pawn ownership, relevant clearance and
capture history, and the remaining release obligation. Descriptive plan text
does not distinguish otherwise identical play. An internal index of squares
touched by the actual history accelerates key construction; tests compare it
against a full-board scan. This optimization changes the cost of equality,
not which positions are equal.

The design was checked against [finite reachability-game analysis](https://arxiv.org/abs/2406.05245)
and [formalized partial-order reduction](https://isa-afp.org/entries/Partial_Order_Reduction.html).
Merely calling a Black move distant or harmless is insufficient justification
for omitting it: later guard-pawn moves and bishop sacrifices can interact.
Any future reduction of those move combinations needs an explicit independence
and confinement argument. The exact finishing search enumerates the legal
Black replies instead.

### Expected context and authored decisions

Components with no main-line state-queen stop retain **context required**, with
`contextExpected: true`. They are expected exclusions from this local release
inventory, not construction defects or failed searches. A stopped continuation
after the queen has entered an active phase is a different outcome and retains
its specific reason and witness.

At a WHITE transition entrance, **continue** and **repeat** are authored input
choices. The response policy exposes both safe legal moves when a decision is
needed; it does not silently choose the machine's input. These decisions are
distinct from exhausted planning limits.

The BLACK-input queen threat has a different meaning: the manuscript permits
the state queen to be attacked because capturing her lets a prescribed guardian
recapture and clear a queen blockade. A guarded authored-move record contains
that capture-response candidate. The main viewer checks every actual attacker,
including displaced register queens beyond the drawing bounds, and revalidates
the original guardian and wall-queen identities on a shadow of the assembled
board. Its White-only clearance suffix is not presented as an alternating
adversarial proof; subsequent Black moves still require their own responses.

## Failure criteria

An unrecaptured Black pawn move is **not a failure merely because it was not
captured**. The original-immobility check still takes precedence: a pawn move
that gives a protected Black non-pawn any legal move fails immediately.
Otherwise, the search follows its
legal pushes and captures together with other Black moves and remaining queen
entries. A blocked pawn remains on the board: a queen or another piece may
later remove its blocker. A pawn fails containment only when it survives White's
response and reaches the bottommost row of its original component (local Y=0).
Joined fixtures retain each pawn's original component and translated bottom row;
crossing a seam does not itself count as escape. Leaving a side boundary
alone is not a pawn escape. A finite search ending before these continuations
are resolved remains incomplete.

A register queen entering the interior is a failure only if it survives the
prescribed White response, except in pipe crossings, where the manuscript allows
internal register queens. Those crossing entries remain live continuations so
their later pawn moves and sacrifices are explored. Immediate capture is a defended probe. Surviving on
an entry file, an authored corridor, permitted crossing transit or an exterior
square continues the search. Capturing a White wall piece alone is not a
failure; the resulting holes and moved guardians are retained in later states.
Crossing a component rectangle is not by itself evidence that another confined
Black piece escapes: adjacent components can block or recapture it. Such moves
continue within the available joined context and finite exterior halo. Reaching
an unresolved outer boundary remains a context limitation. Internal bishop and
king moves are not automatically escapes; they still undergo the strict
original-immobility check. The
viewer and audit use king capture as their terminal convention.

Designated **gate-guard pawn pushes** need no immediate White response. Their
consequence matters when the state queen later reaches the gate. This includes
the INC pushes `(17,41) → (17,40)` and `(101,41) → (101,40)`. Their recorded
obligation is deferred, and the altered position still participates in further
Black-move exploration. The capture-only audit retains this deferred annotation;
the separate release layer tests the state queen's response when she is present.
These annotations do not exempt any move from the immobility invariant, or
unrelated pawn captures and later pushes from the bottom-exit criterion.

| Result | Meaning |
| --- | --- |
| Failure | A recorded local criterion is violated against the selected White replies. |
| Defended | This moved attacker was captured, or White captured Black's king. Other attackers can still require exploration. |
| Continued | No failure has occurred; further Black moves remain relevant. This includes pawn advances and blocked pawns. |
| Deferred | A designated gate-guard push postpones the state-queen obligation. |
| Inconclusive | Search limits or uncertain region metadata leave an obligation open. |
| Context required | An assembly primitive needs surrounding geometry to interpret containment. |
| Bounded no counterexample | The finite local model closed without a recorded failure; this does not prove the assembled game's winning strategy. |

A failure of this fixed response policy does not show that every possible White
strategy loses. Exterior queen placement and abstract White waits do not prove
that the fixture is reachable in a complete machine.

## Regions and manuscript scope

The region overlay starts from authored state-queen stops and component ports.
It follows queen geometry with White walls fixed and Black pieces treated as
capturable. Entry corridors and open, boundary-connected exterior space cut off
the traversal, so it cannot go around an outside corner and turn that exterior
into a chamber. A vertical entrance ray exists only where an external component
port connects to a vertical pipe. Normally it extends outward and terminates
inward at the first White piece, including that piece's square. The four
transition entrances have an explicit manuscript boundary: their incoming ray
is `x = 22, y <= 10`. Figure 22 places the queen's arrival `(22,11)` and the
bishop's starting/return square `(22,15)` inside the gate. Extending the external
ray to the distant wall at `(22,36)` incorrectly classified ordinary internal
play as an escape. Connections between gates wholly inside a component are
interior, not entrance rays. Black access to the actual incoming pipe remains
a failure under the release criterion.
Allowed crossing diagonals are marked separately. Missing or inconsistent route
metadata is reported as uncertainty. These regions describe geometric access,
not capture safety or a proof of eventual victory.

JZ uses the special entrance squares `(28,49)` and `(74,49)`. The approaches
through `(27,50)`, `(26,51)` and the mirrored `(75,50)`, `(76,51)`, including the
critical pawns and space beyond them, are exterior. The former `(23,54)` finding
is therefore outside the deviation criterion. Every authored JZ arrangement is
tested with both critical pawns present, each separately missing, and both
missing. The entrance classification remains the same in all four variants.

The Black input block uses special entrance square `(31,44)` and the complete
strip `(35,49)` through `(35,79)`. The corresponding approach is exterior;
reachable squares on the inward, left side remain interior.

The manuscript's local requirements have distinct obligations:

| Requirement | Evidence and remaining scope |
| --- | --- |
| Unidirectionality | White-deviation/Black-response tests address backtracking; guardian captures alone do not. |
| Reusability | Component and machine-line tests address repeated traversal. Deviation branches deliberately change the position. |
| Locality | The Black-move graph tests entries, sacrifices and local-piece continuations within explicit bounds. |
| Forcedness | Immediate captures and separate local queen-release candidates are implemented. The release report exposes remaining branches and context gaps; universal forcedness is not established by the tests. |
| Vulnerability | The subsequent queen-army strategy described by the manuscript is not implemented by this capture policy. |

Plain pipe pawns may be captured harmlessly; an isolated pipe atom needs its
assembled continuation. Safe and critical pipe crossings have a manuscript
allowance for register queens on free internal squares. These entries no longer
end analysis or count as crossing failures. Transition-area components are tested
with no register queens; their local Black pieces are still explored. HALT State
Top is tested with all three register queens, as explicitly requested by the
author, and its internal king moves remain available. Its middle and bottom
templates are assembly wall primitives.

HALT has six explicit deviation arrangements: the intact pre-arrival chamber
with either local Black-king square, and the actual White state queen at local
`(24,16)` or `(25,15)` with either king square. Once the entrance pawn has been
captured, the state queen remains in the fixture. Its authored quiet approach
`(24,16) → (25,15)` threatens the subsequent king capture under the viewer's
rules. It is identified as the mobile state queen, not an ordinary wall guardian.
The fixture is shared by the audit and component GUIs; it does not alter the
assembled construction or implement general check/checkmate rules.

The author confirmed that “Q4 or Q4′” in Figure 27 contains a leftover reference:
Q4 is the sole intended route. The fifty-move component is below the transition
exit's lock and has no additional Bishop Lock beneath it.

## Search coverage

All eligible components and recorded arrangements are tested. Initial probes
enumerate local Black moves and incoming queen rays from all eight directions.
The first exterior square represents farther points on the same unobstructed
incoming ray. Equal destinations can share a newly deployed queen state.
Ordinary components have at most three register queens total; resident queens
consume that budget. HALT State Top also has three; transition components have none, and Single Pieces are
omitted from the component inventory.

The graph interleaves remaining queen entries, surviving queens, pawn pushes
and captures, and other local Black moves. Earlier sacrifices and guardian
displacements persist. State deduplication retains piece identity as well as
occupancy and used queen resources. Complete candidate lists are resumed across
depths in small work quanta, so a wide shallow level does not by itself prevent
deeper pawn/queen continuations from being considered.

Pawn acceleration does not change chess legality or replace a sequence with an
illegal long pawn move. It advances a forced chain only while Black has exactly
one legal candidate, that candidate is a quiet pawn push, and all register-queen
resources have been used. Every intermediate White response, capture, terminal
event and opportunity to branch is still checked and retained in the witness.
Simply replacing all pushes with the farthest safe destination is unsound:
intermediate pawn positions can open or obstruct queen routes, and White's
terminal replies still consume real turns. Other move orders remain available.

Default limits are per arrangement:

| Setting | Default | Meaning |
| --- | ---: | --- |
| `maxPlies` | 256 | At most 128 Black turns with a White capture or abstract wait after each nonterminal move. |
| `maxNodes` | 1,024 | Additional expanded states after the opening state. |
| `maxEdges` | 20,000 | Continuation probes after the initial candidate list. |
| `maxFrontier` | 25,000 | Pending continuation states. |
| `workQuantum` | 16 | Moves processed at a depth before yielding search work to other depths. |

The initial candidate list is tested independently of continuation budgets,
except when a requested probe page deliberately stops early. Local motion uses
the component or joined corridor plus a two-square rim; reaching that exterior motion boundary
leaves an explicit limitation. Depth, node, edge and frontier limits also leave
explicit truncations. The saved report retains at most eight representative
case kinds per component by default; that storage limit does not cap the
number of probes searched. Coverage counters and probe pages expose the
difference.

Reserve-queen deployments enumerate incoming destinations inside the component
rectangle. They do not newly deploy a queen directly onto a White guardian that
has moved outside that rectangle; queens already present can still move in the
finite exterior rim. A broader exterior model is needed to cover those attacks.
The bounded results therefore do not certify every possible outside approach
after arbitrary guardian displacements.

```powershell
npm run audit:black
npm run audit:black:check
npm run audit:black:report
npm run audit:boundaries
npm run audit:boundaries:check
npm run audit:black -- --source "state_blocks/jz" --max-nodes 2048 --max-edges 40000 --max-plies 512
```

### Extended pipe-crossing runs

The 2026-10-31 naming migration updated the report filename, schema name,
component-source references and related labels only. A structural comparison
against the saved archive confirms that all moves, coordinates, counters,
budgets and outcomes are unchanged after those name substitutions. No archived
probe was rerun. Historical component aliases remain only where needed to read
saved reviews and preserve their approval identities.

**Archived one-off; explicit user request required for another run.** On
2026-10-30 the author stated high confidence in Pipe-L and Pipe-R, both with and
without leaks, under the current policy of taking available White recaptures.
Do not rerun, resume, deepen or reproduce their extended search without an
explicit request for extended pipe-crossing testing. This covers
`--deep-pipes`, `--deep-pipes --check`, `--resume-deep`, saved `resumeCommand`
values, equivalent large-budget filtered runs, and automated probe paging of
the extended report. A general instruction to run tests or refresh evidence
does not override this rule. Pending frontiers are archived limits, not a
request to continue. Leave the honest `inconclusive` statuses intact.

Normal `npm test` runs replay the retained histories and run small regression
fixtures; they do not recompute the extended search. `npm run audit:black` and
`npm run audit:black:check` use the standard budget. Reading the saved reports,
replaying retained witnesses and `npm run audit:black:report` are also allowed;
the report renderer only reads saved JSON. Browser probe paging performs new
computation, unlike simply opening the report or replaying a retained record.
If geometry or policy changes make the archive stale, document that fact rather
than regenerating it automatically. Preserve local checkpoints when available;
their absence is not a reason to recreate the run.

The archived version-2 policy evidence predates the version-3 defended-gate
capture restriction and the every-ply original-immobility invariant. It is
historical evidence, not validation of these stronger rules. The reviewer
labels that limitation and disables new probe paging of the old report;
retained witness playback and downloads remain available.

The archived report is `dist/data/black-deviation-deep-audit.json`. It tests all
four initial crossings and the saved Pipe-R starting histories.
Those histories preserve the earlier sacrifices, displaced White guardians and
consumed queen resources. They are validated against the current move rules and
White policy before analysis continues. Effective limits are saved in each row;
the extended report does not certify an unfinished frontier as contained.
Each arrangement also retains a deepest pending history, labelled **pending
frontier** and **inconclusive**, so the reviewer can replay the longer follow-ups.
These records describe unfinished positions and have no individual probe number.

Compressed continuation checkpoints are local files under ignored
`.tmp/deviation-checkpoints/`. They are never served or fetched by the browser.
Each row records a historical `resumeCommand` with a larger edge budget, not an
instruction to execute it. If the author explicitly requests another extended
run, resumption preserves the exact candidate cursor and probe ordering.
Changed geometry, response code, depth/state/frontier limits or starting
histories would require a fresh run instead; a checkpoint cannot silently be
reused for a different analysis. Previously omitted states remain explicit
limitations. `--deep-pipes --check` also reruns the entire search and requires
the same explicit request, even though it does not write checkpoints.

The two motivating Pipe-R entries are also analyzed as separate saved prefixes,
so increasing general opening coverage cannot starve their specific follow-ups.
Closure requires the finite successor graph to be exhausted without truncations;
the report separately counts positions with no Black moves after all queen
resources have been consumed. A cyclic or capped search is not a proof that
Black has no possible continuation on the infinite board.

A filtered run prints its findings without replacing the complete artifact.
`--arrangement` selects a recorded arrangement by ID or label. `--strict`
requires every included component to have no failure, unresolved search or
missing context. `audit:black:check` reruns the audit and compares the saved
artifact. Implementation tests verify reproducibility and legal replay; they
do not make failing or incomplete components pass.

`npm run audit:assembled` separately checks initially unrecapturable pawn moves
at representative placements in five small machines, after the first authored
White move. It searches all immediate White capturers on the actual sparse
board, independently of the guardian roles. Its saved report is
`dist/data/assembled-pawn-deviations.json`. It classifies deferred pushes and
moves needing continuation analysis; this initial check does not follow a pawn
to a bottom exit.

`npm run audit:boundaries` replays every initially legal isolated bishop, rook,
or king move across a component edge, plus retained boundary-continuation
witnesses, against matching placements in those five machines. A missing
left-facing WHITE corridor uses its concrete connected tiles. This catches
apparent escapes that actually land on a neighboring Black pawn or cross a
blocker. A surviving actor is followed using the real surrounding board and
permitted White captures, with explicit continuation limits. That diagnostic
follows one released actor; it does not certify all interleavings with other
pieces. The joined local audit separately interleaves the corridor's Black
pieces. Evidence is saved in `dist/data/assembled-boundary-verification.json`;
`npm run audit:boundaries:check` verifies reproducibility.

## White response scope

The main viewer's **White replies automatically** and **Play one White response**
controls use the [compact guardian roles](white-guardian-roles.md). Roles derive
once from already-loaded template geometry and are cached in memory. There are
no policy files or shards to download. `npm run web:white-strategy` validates
these roles and prints a summary; it does not export files.

The [authored exceptions](white-guardian-exceptions.md) exclude pawn `(23,12)`
in all four transition entrances and pawns `(20,22)`, `(24,22)` in Crossing from
every capture. They remain blockers. The inspector exposes the restriction and
its reason instead of presenting those pawns as available capture guardians.

Capture rays can extend beyond the component; the inspector's finite drawing
does not limit those legal captures. Live blockers, guardian identity and
capture legality are checked before a reply. Captured guardians cannot be replaced by same-kind pieces on their old
squares. The ordinary policy follows each original guardian's identity through
moves and captures, including captures from displaced positions. Its priority
stays tied to its original kind and coordinates. The mobile state queen
and outside clock pawn are not ordinary guardians; the tracked state queen may
capture an immediately capturable Black king. The separate release layer also
handles critical-pawn and critical-piece continuations through the first actual
non-state queen move, within the [recorded scope and limits](#state-queen-release-and-moved-bishop-guards).
Later queen-army play and its march to HALT remain deferred.

Unsupported main-viewer replies leave the board available for manual play;
they do not automatically pass. Undo suppresses immediate repetition of the
undone automatic reply. Turning automatic replies off, changing positions or
starting playback cancels a pending reply before commit. The sandbox's explicit
White passes are a separate convention for continuing an experiment.

## Displaced-guardian regression

The previous Black-input finding exposed a missing displaced-guardian response.
Its history reduces to the following four Black moves from Black input gate
`arrangement-3`, labelled **BLACK input · step-20**, with the resident Black
queen on `(35,48)`. No additional register queens are needed for this reduction.

| Black move | White response |
| --- | --- |
| Pawn `(35,80) → (35,79)` | Pawn `(36,78) × (35,79)` |
| Pawn `(37,80) × rook (38,79)` | Queen `(38,78) × (38,79)` |
| Pawn `(36,79) → (36,78)` | Queen `(37,77) × (36,78)` |
| Queen `(35,48) × pawn (35,79)` | **Queen `(36,78) × (35,79)`**, retaining its identity after the previous capture. |

Square `(35,79)` is an entrance threshold; `(34,79)` is interior. The displaced
White queen now captures the intruder before it leaves that threshold. Previously,
the original-square restriction caused White to wait, permitting Black's next
move to `(34,79)` where no immediate capture remained. Both the local policy and
live strategy now test the real four-move sequence and capture.
