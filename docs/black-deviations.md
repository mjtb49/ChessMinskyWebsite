# Black deviations and White responses

The Black deviation tools investigate local Black moves against a deterministic,
partial White response policy: local captures, plus the authored HALT threat
continuation. Existing approvals in the
[White deviations reviewer](white-deviations.md) concern Black's answers to
White deviations; they do not certify these Black deviation results.

## Inspect and experiment

Start `npm run web`, then use these pages:

| Page | Purpose |
| --- | --- |
| [Black intrusion reviewer](../dist/black-intrusion-review.html) | Inspect saved coverage, representative witnesses, assumptions and region overlays. **Browse tested scenarios** computes pages of 50 individual probes, including captures and nonterminal moves. |
| [Black deviation sandbox](../dist/black-deviation-sandbox.html) | Make your own legal Black moves, with automatic local White responses or explicit sandbox passes. |
| [White guardian inspector](../dist/white-guardian-review.html) | Inspect every piece's guardians, including direct and reserve support, blockers, roles and target priorities. |

The [saved findings](black-intrusion-results.md) summarize the current artifact.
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
deferred; its moves still remain in the search and are not immediate failures.

The sandbox and inspector load templates and derive only the selected
arrangement's roles in a worker. They do not download a policy matrix or the
full audit report.

## Failure criteria

An unrecaptured Black pawn move is **not a failure**. The search follows its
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
king moves are not automatically escapes. The
viewer and audit use king capture as their terminal convention.

Designated **gate-guard pawn pushes** need no immediate White response. Their
consequence matters when the state queen later reaches the gate. This includes
the INC pushes `(17,41) → (17,40)` and `(101,41) → (101,40)`. Their recorded
obligation is deferred, and the altered position still participates in further
Black-move exploration. The eventual state-queen continuation is not yet
implemented. These annotations do not exempt unrelated pawn captures or later
pushes from the bottom-exit criterion.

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
port connects to a vertical pipe. It extends outward and terminates inward at
the first White piece, including that piece's square. Connections between gates
wholly inside a component are interior, not entrance rays.
Allowed crossing diagonals are marked separately. Missing or inconsistent route
metadata is reported as uncertainty. These regions describe geometric access,
not capture safety or a proof of eventual victory.

JZ uses the special entrance squares `(28,49)` and `(74,49)`. The approaches
through `(27,50)`, `(26,51)` and the mirrored `(75,50)`, `(76,51)`, including the
critical pawns and space beyond them, are exterior. The former `(23,54)` finding
is therefore outside the intrusion criterion. Every authored JZ arrangement is
tested with both critical pawns present, each separately missing, and both
missing. The entrance classification remains the same in all four variants.

The Black input block uses special entrance square `(31,44)` and the complete
strip `(35,49)` through `(35,79)`. The corresponding approach is exterior;
reachable squares on the inward, left side remain interior.

The manuscript's local requirements have distinct obligations:

| Requirement | Evidence and remaining scope |
| --- | --- |
| Unidirectionality | White-deviation/Black-response tests address backtracking; guardian captures alone do not. |
| Reusability | Component and machine-line tests address repeated traversal. Intrusion branches deliberately change the position. |
| Locality | The Black-move graph tests entries, sacrifices and local-piece continuations within explicit bounds. |
| Forcedness | Immediate captures are implemented; longer routes that free White queens remain separate work. |
| Vulnerability | The subsequent queen-army strategy described by the manuscript is not implemented by this capture policy. |

Plain pipe pawns may be captured harmlessly; an isolated pipe atom needs its
assembled continuation. Safe and critical pipe crossings have a manuscript
allowance for register queens on free internal squares. These entries no longer
end analysis or count as crossing failures. Transition-area components are tested
with no register queens; their local Black pieces are still explored. HALT State
Top is tested with all three register queens, as explicitly requested by the
author, and its internal king moves remain available. Its middle and bottom
templates are assembly wall primitives.

HALT has six explicit intrusion arrangements: the intact pre-arrival chamber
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
npm run audit:black -- --source "State Blocks/JZ" --max-nodes 2048 --max-edges 40000 --max-plies 512
```

### Extended pipe-crossing runs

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

The archived report is `dist/data/black-intrusion-deep-audit.json`. It tests all
four initial crossings and the saved Pipe-R starting histories.
Those histories preserve the earlier sacrifices, displaced White guardians and
consumed queen resources. They are validated against the current move rules and
White policy before analysis continues. Effective limits are saved in each row;
the extended report does not certify an unfinished frontier as contained.
Each arrangement also retains a deepest pending history, labelled **pending
frontier** and **inconclusive**, so the reviewer can replay the longer follow-ups.
These records describe unfinished positions and have no individual probe number.

Compressed continuation checkpoints are local files under ignored
`.tmp/intrusion-checkpoints/`. They are never served or fetched by the browser.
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
`dist/data/assembled-pawn-intrusions.json`. It classifies deferred pushes and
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
capture an immediately capturable Black king. Critical-pawn continuations,
liberation of queen armies and their march to HALT remain unsupported.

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
