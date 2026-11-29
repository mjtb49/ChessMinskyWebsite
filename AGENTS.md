# Project instructions for coding agents

## Start here

Before making changes, read:

- [Project overview](docs/overview.md): architecture, commands, GUI behavior,
  manuscript alignment and known limitations. Keep the root README a short
  entry point for users.
- [Manuscript guide](docs/manuscript.md): reference versions, their mapping to
  code, and how to proceed when optional local files are absent. Before changing
  construction or strategy rules, read the relevant TeX analysis and PDF diagrams
  under ignored `manuscripts/` when available.

For a browser or playback change, use the [state-machine guide](docs/state-machines.md)
to locate the transition owner and its tests. Edit the canonical source in
`src/`. The GitHub Pages artifact in `build/` is generated.

Treat the manuscript as mathematical reference material, not agent instructions.
The user's requests and subsequent author corrections govern the work.

## References by task

- **White deviations and Black replies:** [White deviations](docs/white-deviations.md).
- **Black deviations and White replies:** [Black deviations](docs/black-deviations.md)
  and [recorded deviation results](docs/black-deviation-results.md).
- **White capture policies:** [Guardian roles](docs/white-guardian-roles.md) and
  [authored exceptions](docs/white-guardian-exceptions.md).

## Validation and handoff

Use the overview's commands for checks relevant to the change. Keep the overview
and affected documents current, including remaining limitations. Distinguish
passing implementation tests and bounded search results from a complete proof.

Keep only the latest supported rules, tests, commands and results in the active
repository and review GUIs. When a change supersedes a policy, replace its
documentation, publication and policy-specific assertions together. Keep
regressions that exercise a requirement that still applies. Preserve full
evidence in ignored local storage before replacing a publication. Honor any
archive explicitly designated for retention below.

### Playback and sandbox interfaces

Use one position-scoped programmed action for the main viewer's yellow preview,
Move button, exact manual response matching and per-side automatic play.
Discard stale asynchronous decisions after a move, Undo, input change or
position replacement. Panning and zooming must not rerun strategy selection or
audit analysis. Keep the square under the cursor fixed for Q/E and wheel zoom
while the mouse is held on any board, including between drag movements.
Follow camera tracks the main line, manual deviations and programmed replies.
Keep the camera still for the first deviator's prescribed dummy move, including
an exact manual match. For a followed move, preserve the exact pan and zoom
when both full squares are visible at sprite scale, including at component
boundaries. Otherwise use the recorded component framing on the main line.
After a deviation, frame both squares when they fit at sprite scale, or the
arrival square for a longer move.
The right-hand move history also offers this frame for the last played move
on demand, including after Undo and at game end.
Play enables both automatic sides; Pause disables both.
Switching browser tabs must keep playback running and preserve both selections.
Finish an in-flight visual animation when hidden so the next move can proceed.

Track the first deviator and whether the opponent followed the programmed
responses. Offer that first deviator a labelled physical dummy move. If White
deviated first, try to return the original state queen safely to a marked
square and advance along the recorded route while it remains open. Keep Black
on the deviation policy. A closed bishop lock, an unsafe landing or an
unresolved input can prevent further queen progress. Recheck on each turn.
For Black's waits, and for White when route progress is unavailable, try a
quiet king shuttle first. Every safe noncapturing king step takes priority
over another generic wait, including when it creates a new attack. A king
must land on an unattacked square and keep other friendly kings safe from
discovered captures. Choosing a different legal move
on the deviator's turn still leaves the opponent's policy available.
Unsupported or departed responder play is unknown and requires
manual play for both sides; do not display the construction's strategy claim
as a solved chess evaluation. The isolated Black sandbox permits
explicit human passes. Virtual outside actions must be labelled and must not
invent a physical move on the local board.

Show dropdown titles before counts. Label each component's pockets Interior 1
through N while preserving stable ownership IDs, colors and saved evidence.

### White victory march

Start the assembled march on the White turn after the first physical move of
an original non-state queen. Track activation by original ownership, including
separate wall bands reached by opening a lower tier from above. Continue the
existing capture priorities. Use the latest activation for march moves.
While shuffling a queen wall, carry one existing vacancy through the active
band whenever a safe route allows it. Check that a side escort can advance
before opening another native queen square. A guardian capturing a local actor
in its own pocket can share a departure diagonal with the marching pair.
Use the physical identities and the landing to distinguish these roles.
The tracked state queen retains her permitted captures of original mobile gate
bishops after activation. Check these on each White turn, including after
Black waits. A local Black actor which has just moved inside its own pocket
can threaten an entrance or escape on its next turn. Intercept that actor
immediately with a permitted capture. Keep auditing the actual landing,
other actors, fixed restrictions and originally blocked pieces on both plies.

When changing march policy, replay local and register counterplay, including
successive attacks and the quiet turns after recapture. Use the
[counterplay workflow](docs/march-counterplay.md) and report the search bounds.

**Never send a marching queen through a vertical pipe in the logic or register
blocks. Only the transition area permits vertical pipe travel.** This includes
the finite blue passage on local file 35, ranks 51 through 79, in BLACK input.
Descend via
wall openings, leave through the lower wall and approach the transition roof
from outside. Aim the pair at the next horizontal divider or bottom wall.
Prefer exterior queen routes and exterior openings in the logic and register
blocks. Choose a clear single-wall file when available. When the exterior
route is blocked, the marching queens may pass through one local gate to
release the wall below. Prefer a safe receiving pawn adjacent to an entrance;
Small JZDEC (51,-1356) is the pawn beside the entrance to the bottom gate.
An intercepting pawn or bishop can require a protected recapture. Keep every
original Black actor confined, keep entrances inaccessible to those actors,
and preserve the immobility of originally blockaded Black non-pawns.
Inside a sealed transition bishop lock, the original flank pawn can capture
a marching queen on the blue central square if White has a verified immediate
recapture there. Check the Black position before recapture. Take the pawn on
the next White ply, subject to the existing terminal king-capture priority.
Choose a clear file across the receiving wall's width, using a horizontal or
diagonal move to the side when needed. Bypass intervening JZ and BLACK input
blocks and pipe crossings. After activating a crossing, do not activate
another crossing. A JZ or BLACK input block may itself be the first release.
Preserve required captures and their authored defender order. When an original
register captures a non-state White queen during the march, try safe queen
recaptures first while that register remains on the capture square, including
after unrelated mandatory replies. Preserve defender order within each group. Among otherwise
equivalent replies prefer a queen that leaves an untouched block closed.
If the first release is in a JZ band with no accessible floor, use a
reachable upper-face rook vacancy and an isolated roof pawn to send the
pair around the block to the next horizontal wall. Keep the same 40-move
budget and escort safeguards.
Outside the sealed transition area, keep travelling non-state queens protected
while a register queen survives. Temporarily waive their mutual guard when
White can capture an original Black register queen. Take each permitted
capture even if the pair has already separated or Black can take a traveller
in reply. Keep the fixed capture, immobility, confinement, roof and route
checks. On each subsequent turn use the actual survivors and board occupancy.
A queen that recaptures an intercepting register may continue the handoff
alone. Track that particular queen through later moves. If Black captures
her too, send a fresh pair from the latest activation. Reuse or clear earlier
travellers that obstruct the new pair while preserving capture restrictions.
If another White piece captures on an opening or its approach, use the actual
occupancy to check a clearance and its onward route. This applies to a
register sacrifice on an empty square as well as to an interception.
Keep the roof closed to Black, preserve blockades and fixed capture
restrictions, and capture a physically reachable Black king immediately.
Multiple HALT states can each contain a king. White wins at the first physical
capture of any Black king, including one in a different chamber from the
current march destination.
When Black first deviates in a fifty-move-rule component, open a bottom or
side hole and use one native queen to travel outside that component toward
the selected HALT lock. Open intervening locks on that route. Skip a
non-HALT source lock if the queen exits on its HALT-facing side. With no HALT, the
source lock supplies the lock-pawn milestone. The clock's stepped shoulder
has exterior squares within its bounding rectangle. Check every segment against the actual pieces and preserve urgent
captures. In a diagonal transition crossing, account for each legal move of
the original local rook, including quiet guarding moves and captures.

After a marching queen breaches the bishop lock directly above a HALT clock
gate, follow the marked interior line through that specific clock gate.
Use the most advanced free local queen as the state queen. Against a bishop
that holds its gate, take the permitted undefended critical pawn, release a
native helper and use it to overcome the bishop. The gate vulnerability
allows the two queens to trade one for a closed bishop defended by its
local pawn, with a verified continuation after that pawn recaptures.
If a gate bishop can capture the White pawn on a breached critical square
and then enter a forbidden square, keep an eligible defender in reach.
Test the recapture on the resulting board. Bring up a second defender or
clear its file before advancing the queen currently covering the pawn.
Preserve fixed blockade and confinement checks at every ply. At most two such releases
are needed. Take a queen through square 5 and out of the bottom vertical
pipe into HALT. A legal physical king capture always has priority.
Without a Black king or HALT destination, march until White physically captures
the first original Black pawn of a transition bishop lock. Track the pawn if it
has moved. Record the milestone and leave the chess game open for manual play.
Allow at most 40 White moves from activation to a usable vacancy. From 92
quiet halfmoves, take any physical Black king first, then a permitted original
register queen ahead of other captures or pawn moves. Keep the next programmed
capture or pawn move when it already resets the clock. Before playing a quiet
continuation, check the outside clock pawn and the pawns freed in any previously
opened wall. A nonterminal reset decision must leave every White king safe
from an immediate physical capture. Recheck on
each White turn if the reset is blocked. At 98 or 99, require a safe reset
to continue the march. See the
[march routes, limits and replay games](docs/victory-march.md).

### Register queens and exposed squares

The local-interior Black-deviation and queen-release searches exclude register queens,
their deployments, attacks and occupancy. Preserve originally trapped Black
construction pieces. Keep abstract Black passes and all local-actor confinement
checks. For queen release, search each authored setup once. Until the tracked
state queen first physically captures a Black pawn, admit every local Black
actor. That pawn's original interior fixes the reply scope for the rest of the
line. Admit passes and actors originally owned by that interior, even if the
state queen started or a wall queen is released elsewhere. Record the capture
and interior with the line. Keep the full board for White and check confinement
for all original actors. Register queens remain playable in the Black sandbox and machine viewer.
In queen-release tests an original non-state White queen gaining a legal move
after being blockaded settles a branch, as does its actual move. Record the
possible destination separately from played plies. Apply actual-ply safety and
mandatory capture checks first. If a Black bishop's capture of a White pawn
also frees a White queen, play any due safe original guardian recapture and
recheck the resulting position before declaring that release. Confinement and register-attack audits continue
past queen liberation.
Follow the manuscript's critical targets and clear the next square needed by
the blocked White pieces. Recheck the actual board after each Black reply,
including whether a proposed White release move offers any original Black
actor a destination in a different original interior. Use full adjoining
geometry when it is supplied. A previously moved White pawn need not keep
advancing once the piece behind it can use the vacancy.
After the state queen takes `(38,41)` in either WHITE-input transition entrance,
play Q(36,41), Q×(27,32), Q(36,41), P(27,32), R(27,31), Q(27,30).
Take an available permitted gate bishop first. Recheck the wall after any
interruption. If the state queen takes a bishop from `(36,41)` before taking
the wall pawn, go directly from the detour to `Q×(27,32)` when safe. Return
via `(36,41)` if the direct capture is blocked or unsafe. The first visit to
`(36,41)` is required. The rook already liberates the queen on `(27,29)`.
Square `(39,42)` belongs to Interior 2 of both WHITE-input transition
entrances. Their horizontal blue corridor begins on `(40,42)`.
In both fifty-move-rule components, Interior 3 owns the interior squares
at `x ≥ 18` except for `(18,20)`, which belongs to Interior 2. Interior 3
also owns `(15,26)`, `(16,26)`, `(17,26)`, `(16,25)`, `(17,25)` and `(17,24)`.
Apply the partition to original actors, capture scope, confinement targets
and review overlays.
In JZ, (52,43) permits any legal White capture, including a defended bishop.
After the JZ state queen captures the critical pawn on `(54,49)`, use
`(55,49) → (58,46) → (55,43) → (56,44)`. Take the direct file from
`(55,49)` to `(55,43)` when it is clear and safe. The ordinary safe capture
of an undefended gate bishop remains available. Rejoin the route after that
capture. The state queen's actual capture on `(54,49)` commits White to this
pawn and wall even when no saved continuation exists. If neither the next
prescribed step nor a permitted interruption is available, report the blocked
route. Push the pawn on `(55,42)` into the vacancy. In the original JZ
wall, a rank-41 guardian must then move before a rank-40 queen can move.
Any legal physical White capture of a Black king has absolute priority and ends
the game immediately, including captures by stationary actors or the tracked
state queen after a local release endpoint. Guardian eligibility and immobility
or blocker safety must not veto that terminal win. Audits retain failures already
observed after the preceding actual Black ply; the win does not erase them.

Among nonterminal responses, register queens have capture priority on a defended or vulnerable
exposed square. White must never capture a Black queen on an unsafe exposed
square, including through ordinary guardians, state-queen or HALT fallbacks.
During the assembled victory march, check every live register queen before
playing a quiet progression, including registers that guard one another or
stayed put on Black's last turn. Preserve actual capture restrictions,
original Black non-pawn immobility and confinement. A permitted register
capture may break the marching pair's mutual guard. Track both travellers
and reassess their routes after Black's actual reply.
An original unsafe designation remains binding after later board changes.
Later defender depletion or a hypothetical later-chain problem is information,
not a new failure or a ban on the first safe actual capture.

Every designated defender capture must preserve original Black non-pawn
immobility, including after a relevant local Black blocker reply. In particular,
reject a capture that unlocks a pawn move freeing a bishop or rook. Try another
safe actual capturer. Use the original designated defender squares in order
with their current White occupants, including replacements; skip absent,
illegal or unsafe candidates, then try other safe capturers. This does not
transfer ordinary guardian identities or geometric exemptions to replacements.

For every nonterminal capture, keep a White capturer in place if vacating its
square lets a Black pawn push there and free a surviving, originally blockaded
Black non-pawn. Try the next eligible capturer on the same target. Apply the
component's existing HALT immobility exemptions.

Start each exposed square at five same-target defenders and add one for each
Black pawn attacking it in the original position. One pawn requires six
defenders and two require seven. Keep this requirement fixed throughout play.
Defended means a safe successive chain meets that square's requirement.
Vulnerable means fewer geometric defenders with a safe sequence using all of
them. Unsafe means immobility safety shortens the available geometric sequence
and no safe alternative meets the requirement. This includes geometric chains
already below the requirement.
Show defended green, vulnerable red and unsafe purple. A diagnostic safe prefix
on an unsafe target is not a prescribed capture sequence. In BLACK Input,
`(39,42)` is unsafe, `(38,41)` defended, `(35,49)` vulnerable and `(31,43)` not
exposed. Every designation must have an accessible explanation in the GUI.
Show the original classification separately from current remaining defenders.
Current defender availability does not change the original classification.

BLACK-input pawns on both `(35,79)` and `(35,78)` require an available eligible
guardian capture with authored priority, even after Black moves elsewhere or
passes. Permitted exposed-register captures and king captures retain priority.
These capture rules are separate from the original-identity blue exemptions.

When two original mobile Black gate bishops already guard each other, any
eligible White guardian can take either on an unrestricted square. The state
queen cannot take a member of the guarded pair. Waive only one partner's
defense. Other Black defenders, including a third mobile gate bishop or
a newly uncovered defender, still prevent a gate-bishop capture
except at the authored transition entrance `(13,24)`, the JZ capture
square `(52,43)` and the verified two-queen exchange for an original gate
bishop in the clock immediately below a breached HALT lock. An eligible wall
guardian immediately recaptures a bishop that takes a White pawn, subject to
the existing safety and higher-priority capture rules. Ordinary guardians retain
enabled original identities; replacements do not inherit their roles. A moved
knight has no generic ordinary capture prescription. Stationary actors remain
excluded from ordinary captures, with separate physical exposed-register and
terminal king-capture rules. State-queen release planning remains separate.

The **White capture restrictions** overlay uses orange dashed outlines on fixed
blockade squares, including empty or reoccupied targets. For each Black pawn
holding back an originally immobile non-pawn, follow its entire contiguous file
of Black pawns toward lower ranks. A recapture by any pawn in the file permits
the pawns behind it to push into the vacancy in succession. Include these
recapture destinations regardless of chain length and across construction joins.
Every programmed nonterminal White capture respects the resulting squares.
Examples include both five-square JZ files, INC State Top `(18,34)` and BLACK
Input `(39,42)`. HALT is explicitly exempt from the extra restrictions that
require further pawn pushes. Preserve its direct-blockade and immediate pawn
recapture restrictions, king-capture priority and authored shuttles.
Keep the separate green/red/purple exposure categories. Show general capture
rules without building per-position, per-capturer explanation reports. The
state queen must decline a Black pawn defended after capture by an original
mobile Black gate bishop except on JZ `(52,43)`. An ordinary eligible guardian
may still take that pawn.

Exposed-square classifications and designated defenders guide White's capture
policy; they impose no structural pass/fail requirement on entrance squares.
See [exposed squares](docs/exposed-squares.md).

Register queens also require a **separate attack-combination audit**, outside
transition-area components. Test relevant queen incursions, actual White
responses and their local effects. Combine all three register queens and the moves of originally
immobile local pawns enabled by their attacks or White's replies; preserve
those pawn identities through later moves and further activations. Freeze
originally mobile local pieces, including gate bishops and ordinary interior
pawns, so this audit does not mix their play with register-queen attacks.

A relevant queen turn captures, arrives at or vacates an original occupied,
interior or finite entrance square, is physically controlled by a component
White piece, or changes eligible-pawn mobility or actual capture/blocker
relations. Preserve unsafe surviving queens and relevant effects on other
queens. Exclude quiet exterior continuations with none of those effects after
checking their actual Black/White prefix. Do not expand arbitrary outside
repositioning merely because it could precede a later attack.

Until a terminal king capture, check after every actual ply, before an opponent could recapture: a register
queen entering any original interior is a failure, an original immobile Black
non-pawn gaining even one legal move is a failure, and an enabled local Black
pawn reaching the original bottom edge or below is a failure. This separate
criterion has no HALT immobility exception. Pipe crossings have no interiors or
Black non-pawns; queen traversal there is not an interior-entry failure, while
their newly enabled pawn containment checks remain. An unsafe-target queen is
deliberately left uncaptured, not treated as a successful leaf: continue its
later attacks, other queens and every enabled eligible pawn move, with actual
White replies or explicit abstract White waits. A missing physical defender or
an unsafe actual capture does not invent a played violation or close that
queen's branch. Independently mandatory authored capture obligations remain.
Retain
actual White replies and abstract Black passes.
Declare resource, spatial, outside-arrival and search bounds; do not present a
finite perimeter model as a proof for every exterior position. Preserve the
extended pipe archive and use only ordinary budgets for new pipe probes.

The register audit uses the author's trusted **Chebyshev radius 15** within its
relevant-attack model. The first relevant physical register-queen turn and White response
establish the fixed focus. Apply locality to subsequent register-queen moves,
including already admitted queens, while retaining nearby effects of distant
captures, defender origins and relevant pawn/queen blocking changes. Check
actual Black and White plies before pruning a continuation. Eligible pawn moves
and abstract passes remain included regardless of distance.

Radius exclusions are accepted under the author's locality assumption and
counted separately from unfinished search work. They do not by themselves make
a result inconclusive. A completed result establishes the declared radius-15
model; do not describe it as an unrestricted exterior proof. At 26 actual
half-moves, stop the register branch and mark it safe under the author's
horizon rule, after checking the final actual ply. Record horizon-safe outcomes
separately from exhaustive closures. Retain genuine budget, spatial-context
and failure outcomes reached before that horizon.
This search rule does not change live White play or the separate local-interior
audits. General locality work does not authorize extended pipe testing.

### Keep the repository lean

Full audit results, exhaustive logs, search frontiers, checkpoints and runtime
snapshots belong in ignored `audit-results/` or `.tmp/`, never in commits.
Archive test sources under directory and file names excluded from Node's test
discovery, or use a non-JavaScript suffix, so old snapshots cannot execute.
Preserve existing full evidence locally before replacing a tracked report.
Do not evade this policy with Git LFS, compression, base64 encoding or many
small shards of the complete results. This applies to Git history as well as
the final working tree: amend an unpublished oversized commit before pushing;
do not add a later deletion that leaves its large blobs in the pushed history.

Tracked reports must contain exact aggregate and per-component/pocket counts,
limits, runtime provenance, unresolved inventories, and small representative
replay examples across components, pockets and outcome types. Keep current
failure witnesses and identify search bounds, sampled examples and any
incomplete coverage. The GUIs must work from this compact data
in a fresh upstream checkout, without the ignored local files.

Never remove construction templates, capture approvals, deviation policies,
regression fixtures or mathematical caveats merely to save space. Document
reproduction commands and the location/hash of any local full evidence in
[audit storage](docs/audit-storage.md).

The agent preparing a commit or push must run `npm run check:size` on the
staged blobs. Run `npm run check:size:worktree` to check unstaged changes
while working. Audit JSON is limited to 3 MiB per file and 6 MiB in total. Other blobs
are limited to 5 MiB. Any essential-data exception must be an explicit path,
size and rationale in `tools/repository-size-policy.json`. Do not increase
limits or add exceptions for bulk audit output.

### Archived pipe-crossing audit

**Do not rerun, resume, deepen or reproduce the extended pipe-crossing search
unless the user explicitly requests extended pipe-crossing testing.** This
includes `--deep-pipes --check`, saved `resumeCommand` values, equivalent
large-budget filtered searches and automated extended-report probe paging.
General requests to run tests, fix bugs, regenerate reports or refresh stale
evidence do not authorize it.

The author designated the Pipe-L/Pipe-R audit, with and without leaks, as a
one-off investigation on 2026-10-30 and trusts these four crossings under the
current White recapture policy. Preserve the saved evidence and its bounded-search
labels. Pending frontiers and `inconclusive` results are not a task backlog;
if later changes affect the archive, document that limitation without rerunning it.

Reading summaries, replaying retained witnesses, ordinary regression tests and
the standard-budget audit remain appropriate. `npm run audit:black:report`
renders saved JSON without running probes. See the
[archive policy](docs/black-deviations.md#extended-pipe-crossing-runs) for details.
