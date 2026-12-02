# Black deviations and White responses

When Black deviates, White takes a legal physical king capture immediately;
otherwise she follows the response order below without freeing the construction's
originally immobile Black pieces. The tests ask
whether that policy works against every reply explored in a declared finite
model. A failed branch is evidence against that policy; an unfinished search
is not a success, and passing implementation tests is not a proof of the game.

**Local-piece tests** keep register queens absent and test each interior's
actors, including an abstract Black pass. **Register-queen combination tests**
admit up to three outside queens and follow relevant component attacks together
with pawns they activate, within the author's radius-15 and 26-half-move model.
Passing one question does not settle the other. Exposed-square classifications
guide White's captures; they do not impose an entrance pass/fail requirement.

This guide gives the response order, failure conditions and test obligations.
The complete planning tie-breaks are in
[guardian roles](white-guardian-roles.md), and the exact authored coordinates
are collected in [guardian exceptions](white-guardian-exceptions.md).
[White deviations](white-deviations.md) covers the opposite question: Black's
responses when White leaves her prescribed route.

## White's response order

First check the position Black actually left. An actual intrusion, edge arrival
or newly mobile originally immobile piece cannot be excused by a later White
capture. Check proposed nonterminal White moves as well. A legal physical king
capture ends the game without a capture-safety veto, but never erases a failure
already observed after Black. Coordinates below are local
to the named component; original identities survive movement and translation.

1. **Capture a Black king whenever a legal physical capture exists.** Any
   actual White piece may capture it, including stationary actors and the
   tracked state queen, even after a local release endpoint. This terminal win
   precedes all nonterminal responses and is not vetoed by guardian eligibility,
   original-immobility checks or a hypothetical blocker reply.
2. **Respect fixed capture restrictions.** White skips nonterminal captures on
   [static blockade squares](white-guardian-roles.md#capture-restriction-diagnostics).
   White also never captures a Black queen on an unsafe exposed square. This is an
   absolute prohibition on every capture path, not a low-priority response.
   An original unsafe designation remains binding after later board changes.
   On other targets, reject unsafe actual captures and try another candidate;
   a shortage or problem later in a hypothetical chain does not forbid the
   first safe capture. The uncaptured queen remains an attacker on later turns.
3. **Capture an exposed register queen on a defended or vulnerable square
   immediately.** Visit the original designated defender squares in order and
   use their current White occupants, including replacement pieces. Skip empty
   squares and illegal or unsafe captures, then try another actual safe White
   capturer if the board has changed.
   After any available king capture, this outranks authored targets, HALT's quiet move and a ready
   queen-release endpoint. Do not invent a missing capturer: if earlier attacks
   removed all physical defenders, continue to the other responses. The separate
   register-queen audit uses an explicit wait when none is required and continues
   Black's attack. These physical defenders can include pieces excluded from
   ordinary guardian roles.
4. **Take an available authored capture.** In a transition entrance, capture a
   Black bishop or pawn on `(13,24)`, even if defended. In BLACK Input, capture
   a Black pawn on either `(35,79)` or `(35,78)`. Recheck both pawn targets even
   after Black moves elsewhere or passes. Use ordinary eligible guardians;
   these exceptions do not enable a stationary pawn or turn the state queen
   into a wall guardian. Exposed-register and king captures remain earlier.
5. **Apply HALT's guarded quiet approach when applicable.** With the state
   queen at `(24,16)`, a surviving Black king and empty `(25,15)`, the authored
   move is `Q(24,16)-(25,15)`. First use an eligible guardian to capture a
   threatening register queen if that capture removes every queen attack on
   the approach, including rays uncovered by vacating `(24,16)`. If no such
   capture exists, the existing quiet fallback remains. This narrow rule does
   not guarantee safety against every artificial exterior HALT attack; the
   manuscript assumes those queens cannot approach HALT in the assembly.
6. **Try the prescribed capture of Black's last moved piece.** Ordinary
   targets are queens, rooks, bishops and pawns; there is no generic
   moved-knight target rule. Kings use the terminal rule above. Rank eligible original guardians as wall queen,
   pawn, rook, bishop, knight, king; break ties by original Y, then X. Actual
   blockers and surviving identities determine legality. The state queen and
   explicitly stationary pawns are excluded from these ordinary ranks. A
   recorded first quiet push by an intact gate's original guard pawn can be
   deferred in the live viewer before this step, under the exact
   [guard-push conditions](white-guardian-roles.md#response-order); none of
   the earlier capture priorities is deferred.
7. **Use the release continuation when needed.** Before a release is active,
   a successful prescribed capture takes priority. During an active release,
   king captures, exposed-register captures, White-queen captures and authored
   targets stay immediate. An ordinary non-queen guardian proposal instead
   enters the release chooser: a checked gate-bishop capture or a ready
   non-state queen endpoint can precede it. Then try the safe guardian capture,
   a checked short clearance, the revalidated saved continuation, new release
   openings and the authored route, followed by supported recovery. The
   [full release order](white-guardian-roles.md#release-continuation-order)
   specifies the narrow JZ and moved-bishop recapture rules. The live responder
   plays through the original non-state White queen's move. The release audit
   can finish on the earlier ply that first opens a legal square for her.
   Missing adjoining geometry and unresolved WHITE-input choices remain
   explicit stops.
8. **Enforce immediate pawn and king obligations before accepting a
   nonterminal response.** A non-exempt pawn that actually arrived on blue must be captured
   on this White turn; a different move or an abstract wait fails that
   obligation. A HALT king outside its permitted shuttle likewise requires
   immediate capture. The exact exemptions are listed below. These are
   deadlines checked on the selected response, not permission to bypass an
   earlier priority. A pawn's top/bottom-edge arrival already fails before
   White can respond.

Every accepted nonterminal capture must preserve the applicable original-immobility checks.
Exposed defenders must also survive the check for a local Black reply that
vacates a blocker and frees an original immobile non-pawn. An optional non-queen
guardian capture during release has the corresponding one-reply safety check.
A rejected capture and its hypothetical Black reply are diagnostics, not
played moves. White tries the remaining supported choices; the release adapter
must not restore a rejected unsafe capture or invent a wait to conceal a stop.

## Inspect and experiment

Run `npm run web`, then open:

| Tool | Use |
| --- | --- |
| [Black deviation review](https://mjtb49.github.io/ChessMinskyWebsite/black-deviation-review.html) | Select the standard, queen-release or register-queen inventory; inspect coverage, region overlays and retained alternating witnesses. |
| [Black deviation sandbox](https://mjtb49.github.io/ChessMinskyWebsite/black-deviation-sandbox.html) | Play legal Black moves or pass against automatic White responses, or test explicit conditional setups. |
| [White guardian inspector](https://mjtb49.github.io/ChessMinskyWebsite/white-guardian-review.html) | Inspect direct and reserve guardians, exclusions, blockers and capture priorities. |
| [Victory march replays](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html) | Follow the assembled machine from a Black deviation through wall activation to the recorded outcome. |

Dropdowns show the scenario title first and its counts afterward. Counts
describe all recorded tests of that type; retained example
counts are shown separately. Options without representative examples are
omitted. An example's occurrence count is not a count of distinct bugs.
[Standard results](black-deviation-results.md) and
[queen-release results](white-queen-release-results.md) contain the saved totals
and remaining limitations. Further tests from every retained JZ and BLACK-input
frontier example follow actual White responses through a wall queen's first move.
[Before the victory march](release-frontier-probes.md)

**White capture restrictions** shows fixed blockade squares with orange dashed
outlines. These include empty squares where a Black pawn could recapture and
allow a series of pushes that frees a trapped piece. Both five-square files in
the JZ right chamber are marked before Black moves, as are INC State Top
`(18,34)` and BLACK Input `(39,42)`. HALT is exempt from restrictions that
require additional pawn pushes. A Black non-king on a marked square is left alone regardless of
its identity or which White piece could capture it.

A guardian can take either of two original mobile gate bishops that already
guard each other. Their mutual protection excludes the state queen. Only one
partner's defense can be waived. Other Black defenders, including a third
gate bishop, still prevent that capture except on the authored
transition-entrance target `(13,24)` and JZ `(52,43)`. Outside the JZ
exception the tracked state queen also leaves a Black pawn alone when a local
mobile gate bishop would recapture her.
Other guardians can still take that pawn if eligible. Original unsafe
exposure, guardian identity and capturer-origin safety continue to apply.
See the [square derivation and worked example](white-guardian-roles.md#capture-restriction-diagnostics).

**Browse tested scenarios** computes a page in a cancellable worker using
the standard report's saved settings. The arrangement menu includes all 564
measured arrangements, including the 506 with counts but no sampled witness.
The extended pipe collection offers saved playback only. In a release report,
**Show a successful endpoint from this phase** opens the final recorded ply
of an available witness for the selected phase.

**Browse configurations** enumerates setups. **Test this page** runs their
bounded continuations. The reviewer labels untested Black replies separately.
Each report displays the policy and criteria under which it was collected.

In exterior setup mode, the queen locator, dropdown and board selection choose
the same register queen. Dragging her or submitting new coordinates sets her
starting square. Loading an interior configuration restores its Black
arrangement and its state-queen coordinates.

Setup placements define turn zero. Once play starts, the sandbox records
physical moves, Black passes and White responses, including abstract waits.
**Pass & White response** keeps the local position in place for Black's
turn and then asks White for a response, including any mandatory capture.
Undo and Redo restore the whole turn and continuation. Passes and waits
represent play elsewhere in this local experiment. King capture ends a
branch. The fifty-move draw applies in the main viewer.

Production audits additionally enumerate an **abstract Black pass** at every
Black turn. It represents a move in another component or interior that leaves
the current board unchanged. It consumes one audited Black turn and still
requires the programmed White response, including mandatory capture rules.
Witnesses label it explicitly; it is not introduced as a legal chess move in
the main viewer. `abstractBlackPasses` separates these turns from piece moves
within the total Black-turn counter.

In the sandbox, before the first White response, supplied register queens may be relocated
between empty, physically unguarded exterior or entrance-ray squares. **Edit
exterior setup** restarts the experiment with such placements. Resident queens,
interior squares and finite special entrance thresholds are excluded. Relocation
is a setup assumption, not a legal queen move or proof of assembled reachability.

## Deviation types

| Black action | White response and test obligation |
| --- | --- |
| Register queen enters an exposed square (interactive play and the separate register-queen audit) | After any available terminal king capture, give a safe capture on a defended or vulnerable target highest priority. On an unsafe target, White must never capture that queen, including through fallback policies. Preserve an original unsafe prohibition after later board changes. Continue the queen's attacks and newly enabled pawn moves; leaving it uncaptured is not a successful endpoint. The ordinary local-interior searches still exclude register queens. |
| Local bishop, knight, rook or king moves | Apply the ranked response; check original immobility, actual blue arrival, actual component-edge arrival and any HALT rule. |
| Pawn pushes or captures | Apply an available prescribed capture. Otherwise continue the pawn with every other attacker; being unrecaptured or blocked alone is not failure. Blue arrival and edge arrival have the distinct rules below. |
| Designated original gate-guard pawn makes its recorded quiet push | Record the deferred state-queen obligation. The changed gate remains part of the search; deferral exempts no invariant or geometric check. |
| Black disrupts an active queen release | Recheck the actual position, apply higher-priority captures, then resume or replan. A saved White sequence cannot be played through a changed blocker. |
| Black captures White's king | Terminal failure under the site's king-capture rules. White capturing Black's king is separately terminal success. |
| Abstract Black pass | Leave occupancy and actor identities unchanged, then ask White for the prescribed response. This models a move elsewhere; it does not discharge a missing White policy or geometry obligation. |

The ordinary local-piece and release tests contain no register queens, queen deployments, or queen moves.
Their occupancy and attacks do not affect local continuations. Protected original
immobile construction pieces remain present. The sandbox still permits register
queens. Single-piece templates are excluded. Horizontal WHITE-input
fixtures include their entrance, both connector tiles and exit, with all those
pieces present. Joint mode keeps every local actor active; an area projection
uses its declared local actor inventory.

The separate [register-queen combination audit](register-queen-audit.md)
restores outside-attack testing in its own inventory. It combines all three
register queens and original immobile pawns whose moves their attacks or
White's replies enable, while originally mobile interior actors stay frozen.
Immediate queen entry into an original interior, any gained move by an original
immobile Black non-pawn, and an enabled pawn reaching the bottom edge are
failures before any later recapture. Its finite exterior and resource assumptions
are explicit. Exposed classifications alone do not establish this claim.

The author-approved register model uses a fixed **Chebyshev radius of 15**.
The first physical queen turn and checked White response establish its focus.
Every later queen turn, whether a new admission or a move by an existing queen,
undergoes its actual Black/White safety checks before its distant continuation
may be excluded. White capturer origins and affected blocker dependencies count
in the interaction footprint. All eligible pawn moves and abstract passes remain
unrestricted. The resulting radius exclusions are accepted reductions of this
model and are **not pending budget positions**. A search can therefore close
within the declared radius while retaining exclusion counts and representative
checked prefixes. At **26 actual half-moves**, the branch is marked safe under
the author's horizon rule after checking the final ply. This is distinct from
exhaustive closure. Node/edge budgets exhausted before that horizon, exterior
context stops, physical queen budgets and conditional outside arrivals still limit that claim. Closure
does not assert safety for every unbounded exterior approach. This audit
restriction changes neither live White captures nor the local-interior tests.

An unsafe-square queen stays on the actual board. White uses another prescribed
response or the audit's explicit abstract wait, then Black can move that queen,
another admitted queen or an eligible activated pawn. The same intrusion,
original-nonpawn mobility and pawn-bottom checks still apply after every
nonterminal ply; a legal White king capture ends the game without a post-win veto.

JZ tests cover two conditions: both critical pawns present or both absent.
Each variant retains the authored queen and bishop arrangement and records
missing pawns as a conditional setup, without inventing a preceding capture
history. A different piece already occupying a critical square is preserved.
The standard inventory has 16 JZ arrangements; the release inventory has 58
phases, covering all 29 authored state-queen stops in those two conditions.

## State-queen release and moved bishop guards

The queen-release audit accepts either **liberation or an actual move of an
original non-state White queen**. Liberation occurs when a surviving queen
goes from having no legal destination to having one, including a capture.
For a slider, one reachable adjacent square suffices. A queen already mobile
before the change does not qualify again just for remaining mobile. The replay
ends on the actual ply that opened the square and records a possible queen
move separately. A guardian queen's actual capture also qualifies. Replacements
do not inherit the original queen's identity. Capturing the Black king is a
separate terminal outcome. The confinement and register-attack audits keep
checking after queen liberation or movement.

The exact ordering of captures, newly freed queen moves, authored continuations
and replanning is in
[release continuation order](white-guardian-roles.md#release-continuation-order).
The main viewer, sandbox and release audit share this response policy. A remote
guardian capture can open a wall-queen move, and an original guardian may supply
a shorter two-move clearance; each proposed move is rechecked on the actual board.
When choosing a clearance, White also examines the resulting Black turn. A
legal destination in a different original interior rules out that proposed
move, even if the Black actor has stayed on its setup square throughout. A
capture newly offered to a neighboring pawn is sufficient. The release audit
still checks both sides' actual plies independently, including the ply that
first gives a White queen mobility.

The printed openings specify which pawn White threatens and, in some cases,
each move of an entire gate or crossing sequence. In Figure 27 the state queen
on square **2** takes whichever of r23 and x27 Black has left unguarded. On
the x27 side she can then take the pawn blocking the White pawn file while
keeping x27 on her diagonal. Every subsequent clearance uses the board after
Black's reply. The [manuscript guide](manuscript.md) identifies which moves the
paper specifies in each family.
During an active release, an optional non-queen guardian capture is also declined
when an immediate finite Black reply would free an originally immobile Black
non-pawn. White tries another supported continuation; a rejected proposal is
not a played failure or permission for the live responder to restore that capture.

A `candidateWhiteSequence` is a White-only plan. It is checked for move
legality but is neither an alternating witness nor a certificate against Black
replies. The bounded release search supplies the alternating evidence. Planning
can conservatively reject candidates that expose a possible future entrance or
outside move, while honoring the named original-actor blue exemptions; this is
distinct from the actual-arrival failure criteria below.
A policy with no supported continuation is reported explicitly.

Authored WHITE input requires a player choice. Both post-choice phases are
tested separately; the audit does not choose a branch on the player's behalf.
An exit needing another component still requires context. When the model
allows abstract Black passes, the audit can supply the spent tempo even
if Black has no local move.

## Regions and square labels

Coordinates are zero-based component-local `(x,y)`: x increases rightward and y
upward. A component of width W and height H occupies
`0 <= x <= W-1, 0 <= y <= H-1`. Joined fixtures translate each component's
coordinates; each original Black piece keeps its own original rectangle.
The search rim and camera viewport do not redefine that rectangle.

| Display | Meaning |
| --- | --- |
| Distinct colored fills: **Interiors** | Disjoint areas used to enumerate setups, assign original actors and check confinement. The review tools show the same square ownership and area labels as the audits. |
| Green outline: **Defended exposed** | An exposed square with five safe successive defenders plus one for each original Black pawn attacking it. A square attacked by both pawns needs seven. |
| Red outline: **Vulnerable exposed** | Fewer geometric defenders are available than the square requires, and all can safely capture in succession. Capture an arriving Black queen immediately. |
| Purple outline: **Unsafe exposed** | Original Black immobility checks shorten the geometric sequence and no safe alternative meets the requirement. White must never capture a Black queen here, including after later moves. |
| **Not exposed** | White control, permitted outside access or component eligibility is absent. Top state caps permit only southern approaches; transition components are excluded. |
| Blue: **Entrance rays / squares** | Union of finite authored entrance corridors/thresholds and semi-infinite external vertical entry rays. |
| Green: **Allowed transit** | Authored free register-queen diagonal through Pipe-L/Pipe-R crossings; it is not a new blue entrance. |
| Rose fill/outline: **Stationary pawn** | A White pawn excluded from ordinary captures and release-planner moves. Separate safe exposed defense may use its physical attack. This mark is independent of region colors. |
| Purple circle: **Reported survivor** | The piece highlighted by the selected witness; this is evidence annotation, not a region. |
| Exterior / unclassified coordinate label | Exterior lies outside the declared chamber; missing or inconsistent route metadata remains uncertain. No shading is not evidence of safety. |

Exposed means White-controlled and reachable by a permitted outside queen
approach, including safe captures of undefended White pieces. A defender's
capture must preserve original Black non-pawn immobility immediately and after
the next relevant local blocker move; a pawn vacating and freeing a bishop or
rook is sufficient to reject it. A full safe alternative still makes a target
defended even if the nearest geometric sequence was rejected. Unsafe diagnostic
prefixes do not designate capturers. The Guardian inspector explains each
category and numbers only permitted defenders. In BLACK Input, `(39,42)` is
unsafe, `(38,41)` defended, `(35,49)` vulnerable and `(31,43)` not exposed.
See [exposed squares](exposed-squares.md) for the exact static inventory.

The base interior is computed from authored queen stops and ports by repeated one-square
queen reachability, with original White walls fixed and Black pieces treated as
capturable. Entry corridors and open boundary-connected exterior cut off this
traversal. Thus interior shading denotes geometry, not safe movement or eventual victory.
Changing a current blocker does not redraw the original region definition.

Each component names its areas **Interior 1, Interior 2, …**, starting at 1.
The names follow stable area IDs and colors. Each authored local gate bishop
has its own area; the two bishops of JZ's dual gate share Interior 5.
`state_blocks/gate_bottom_to_top.txt` has two local gate interiors. JZ has
eight areas, including the central band `37 <= x <= 65` (Interior 5), the
left band `x <= 36` (Interior 7) and the right band `x >= 66` (Interior 8).
These boundaries remain subject to the strong dynamic confinement criterion.
BLACK Input's lower gate pocket at `y <= 67` is Interior 4; its upper chamber
at `y >= 68` is Interior 7. The three
full two-gate Transition Exit variants use the author's vertical cut: existing
interior squares with `x<22` belong to Interior 1 and those with `x>22` to
Interior 2; the central `x=22` entrance remains blue. These authored cuts
override the generic capture-exposed-domain assignment. An off-turn target
beyond a cut can be removed by White's immediate response, but an actual
crossing or a target available on Black's turn still fails.

Components without multiple gate domains retain a single area when they have
an interior. The default partition reserves complete diagonal bishop domains
and their immediate interior targets after one original White capture before
allocating remaining squares. The authored cuts and all default assignments
are checked dynamically under the same confinement criterion.
Both fifty-move-rule components use the same ownership boundary. The lower-left
gate belongs to Interior 1 and the upper-left gate to Interior 2. Interior 3
contains the right bishop's chamber around `(30,18)` and `(24,12)`. It owns
every interior square at `x ≥ 18` except `(18,20)`, which belongs to Interior 2.
It also owns `(15,26)`, `(16,26)`, `(17,26)`, `(16,25)`, `(17,25)` and `(17,24)`.
The right bishop on `(22,26)` can reach `(20,24)`, `(19,23)` and `(18,22)`
within Interior 3. The upper-left bishop on `(12,26)` can reach `(18,20)`
within Interior 2 when the state queen moves off `(17,21)`.
The 44 cells derived from the right bishop's enclosed chamber are stored in
`blackChamberRuns`. The full Interior 3 also includes its share of the gate
squares reachable by the state queen. Fixed walls and blue corridors bound
the region; the colored areas together cover the declared interior exactly.

| Fifty-move-rule layout | Interior 1 squares | Interior 2 squares | Interior 3 squares |
| --- | ---: | ---: | ---: |
| Regular | 88 | 86 | 133 |
| START | 88 | 86 | 131 |

Every original non-register Black actor receives an immutable area owner.
Authored gate-bishop identities use their original gate even after a setup
relocation. Wall actors use authored area ownership where provided, otherwise
the nearest original interior of their component. The assignment is an
obligation to test, not a confinement proof.
A piece never acquires a new owner merely by moving onto a different square,
and a replacement piece does not inherit a captured actor's identity.
Ordinary pawns in conditional setups take their owner from the supplied setup
square; all 72 authored earlier guard-pawn pushes are checked to keep the same
area as their original square. Arbitrary unrecorded pawn relocations are not
validated prior move histories. The explicit original-origin mapping for
authored bishop and HALT setup relocations is retained separately.

In the ordinary confinement audit, each arrangement is expanded into one analysis
per area. Local actors from that area and unassigned non-register actors
remain movable; other areas retain their supplied placement. The full board
remains present for legality, White responses and safety checks. In particular,
the strong crossing check below examines all original actors, including actors
excluded from that projection's reply list. Each result records its area and
original arrangement.

### Black replies during White queen release

On the assembled BLACK-input board, the second register can defend the
queen on X while the White state queen follows the fixed exit marks. A
register sacrifice can instead lead to a guardian recapture, clearance and
a physical wall-queen move. The input-prompt probes play those choices
through the assembled board, including a pawn that threatens the protected
entrance on the first activation. [Physical input-prompt games](release-frontier-probes.md#black-deviates-at-the-input-prompt)

The release audit searches each authored setup once. Every local Black actor
can move before the tracked White state queen first captures a Black pawn.
That capture commits the branch to the pawn's original interior. On every
subsequent turn Black can pass or move a piece originally owned by that
interior. A later capture, a change of occupant, White's departure from the
pocket or a queen gaining a move in another pocket leaves the commitment in
force. In JZ, after Q`(68,55)`×`(65,52)`, Black plays from **Interior 5**.
The queen's approach from the right-hand band gives Black no extra actors.

In BLACK Input, the state queen can take a bishop on `(27,33)` before
capturing any pawn. Black can still use every local actor to answer. After
the pawn from `(22,34)` advances to `(22,33)`, White takes it from
`(27,33)`. That capture selects Interior 2. In this position Black then
has only passes. White returns to `(13,33)`, takes `(18,28)`, steps to
`(16,30)` and pushes three successive pawns on file 18. The last push
gives the original queen on `(19,24)` a legal move to `(18,25)`.

The full board remains in play for White, including blockers and defenders in
other pockets. Confinement checks still examine every original local Black
actor. This models the author's local-response assumption. A run with joint
interiors permits moves from multiple interiors throughout the same line.

An authored main-line exit before the first pawn capture transfers play to
another component. No critical interior has been selected. A successor
template alone does not specify the physical crossing. For example, the
BLACK Input Middle queen goes from `(96,17)` to BLACK Input Bottom's
`(96,50)` in both the small BLACK-input machine and Collatz. The moves span
534 and 3,649 squares respectively.

Ten representative exit positions were replayed with their adjoining
geometry. In six WHITE repeat positions across both hands, the queen moved
from `(39,42)` across the two supplied connectors to `(145,42)`. The exit
bishop defended, White crossed to `(154,42)`, and Black restored the bishop.
In four BLACK Input Top positions, the queen went from `(110,17)` to
`(23,105)` in the adjoining BLACK Input block and crossed the defended
gate. Neither line captured a Black pawn or gave an original wall queen a
move. These ten replays establish the next traversal for those positions.
A normal transfer cannot count as a queen-release endpoint. Beyond the
supplied board, the audit retains a context stop.

The ten clock exits all reach Figure 27's square **5** `(4,14)` before any
critical capture. Four starts in each clock layout end with Q`(18,14)` to
`(4,14)` and B`(14,10)` to `(10,14)`. The fifth starts in that exit
position. Figure 27 sends the queen down the pipe into the attached state.
After the first defending reply, replays on five shipped machines matched
the White-to-move setups INC Top release-6, JZDEC Top release-1, BLACK Input
Top release-1 or HALT Top release-1. On Simple INC, one Black deviation then
lets the state queen take `(141,35)` in INC Interior 5 and free the queen on
`(142,31)` to move to `(141,32)`. The four-state machine's HALT exit instead
led to a Black-king capture. Each continuation depends on the attached state
and Black's replies. The clock template alone specifies neither.

An external vertical pipe produces a semi-infinite blue ray. Its inward endpoint
is normally the first White piece, including that square; a pipe with no White
cap spans the local rectangle. Internal gate-to-gate connections are interior.
Finite diagonal/horizontal port corridors and special thresholds supply the
remaining blue squares. All supplied joined-component blue regions participate,
with their offsets; absent neighboring geometry is not presumed known.

| Authored square or threshold | Current interpretation |
| --- | --- |
| All four transition entrances: `x=22, y<=10` | Incoming blue ray. Q1 `(22,11)` and the original/return bishop square `(22,15)` are internal gate squares. |
| WHITE-input transition entrances: `(39,42)` | Square **4** belongs to Interior 2. The horizontal blue corridor starts at `(40,42)` and extends through the port on `(43,42)`. This applies in both hands and at their translated positions. |
| Transition entrances: `(13,24)` | Mandatory available White capture of a Black bishop or pawn, even defended; includes White pawn `(12,23)`. This target exception does not redefine the blue region. |
| Transition entrances: White pawn `(23,12)` | Stationary pawn; distinct from the mandatory capture target above. |
| JZ: `(28,49)`, `(74,49)` | Finite blue entrance thresholds. JA `(26,51)`, JB `(76,51)` and approaches `(27,50)`, `(75,50)` lie on the exterior side. The classification is unchanged when JA/JB are absent. |
| Black input: `(31,44)`, and `x=35, 51<=y<=79` | Finite blue thresholds. The outward side is exterior. Reachable inward squares on the left belong to the interior. |

## Failure criteria

The audits check setup and actual play. A legal White capture of a Black king
is terminal and is not vetoed by nonterminal capture-safety checks.
**Actual arrival checks immediately after Black occur before White can
recapture.** A later return, blocker or capture cannot erase a played crossing.
Available cross-area targets are checked whenever Black is next to move,
including after an abstract White wait. During White's turn, the prescribed
response may remove a threat before Black can play it.

### Played moves and immediate response deadlines

These checks concern an actual move or setup placement, not merely a move that
could be played. Their exceptions belong to the local-piece and release audits.

| Criterion | Exact rule |
| --- | --- |
| Actual interior crossing | An original local Black actor owned by area X may not occupy another area Y. Check actual occupancy and played crossings after every ply; a later capture or return never erases them. Setup relocations retain the original area owner. Register queens are exempt from this local-actor criterion. |
| Local non-pawn on blue | Actual arrival fails immediately after Black, except for the original Crossing rook `(22,23)` and original Bishop Lock bishop `(5,9)`. An available but unplayed move onto blue is allowed. |
| Local pawn on blue | Original pawns of all four Pipe-L/Pipe-R variants, with or without leaks, are exempt. Any pawn originally belonging to BLACK Input is blue-exempt on `(35,78)`; its original pawn `(35,80)` is additionally exempt on `(35,79)`. Every other pawn arrival on blue requires immediate White capture; another move or a wait fails. |
| Original component edge | Non-pawns actually moving onto or beyond any original rectangle edge fail immediately after Black. Pawns fail only on arrival at or beyond the original top/bottom edges; lateral arrivals are allowed. These rules retain original ownership across joined-component seams. Merely having an edge move is allowed. |
| HALT king | The original king may shuttle between `(25,19)` and `(25,18)`. A move elsewhere is allowed only if White immediately captures it. |
| HALT rook | The original rook may move within `(25,20)` / `(25,19)`. Its other available moves alone are allowed; an actual departure fails, even if later captured or returned. |
| White king captured | The branch ends with Black's win. |

### Available moves and proposed White captures

These conditions can fail without Black playing the newly available move.
Keep such a diagnostic target separate from the actual witness.

| Criterion | Exact rule |
| --- | --- |
| Original Black immobility | Each surviving Black non-pawn that had zero legal moves in the original construction must retain zero legal moves. One newly available move already fails. Setup changes cannot redefine this baseline; actor identity is retained. The original HALT rook has the exception above. |
| Available cross-interior move | An original local Black actor owned by area X must have no legal destination in another area Y whenever Black moves next, including Black-to-move setups and after a White wait, before reply filtering. A possible target during White's turn may be removed by the prescribed immediate White response. Register queens are exempt from this local-actor criterion. The separate actual-crossing check always applies. |
| Defended gate-bishop capture | An eligible guardian may take either of two original mobile gate bishops that already guard each other. Their mutual defense excludes the state queen. Any additional defender, including one revealed by the proposed capture, prevents that capture. The authored transition-entrance square `(13,24)` and JZ square `(52,43)` permit defended captures. The review labels rejected proposals as unplayed. |
| Unsafe register-queen capture | Every White capture path respects the permanent original-unsafe prohibition. At other targets, each actual proposed capture must preserve original immobility immediately and after the relevant local blocker reply; a pawn vacating a bishop's or rook's blocking square is enough to reject that candidate. Try another safe actual capture if one exists. A hypothetical later-chain problem or reduced defender count alone does not forbid it. The hypothetical capture and reply are unplayed. |

### Separate register-queen combination requirements

The outside-attack audit starts from the original component and keeps originally
mobile local actors frozen. It admits at most three physical register queens
through legal moves from the finite exterior ring, then explores their moves
together with original immobile pawns whose moves become enabled. Until a
terminal king capture, it checks these conditions after every actual ply,
before a later recapture:

1. A register queen must never actually enter an original interior, even as a
   sacrifice. The four pipe crossings have no interiors in this model.
2. No original immobile Black non-pawn may gain a legal move. There is no HALT
   rook exemption in this separate criterion. The gained move is diagnostic
   and need not be played.
3. An enabled original Black pawn must not reach the original bottom edge or
   beyond it (`y <= minY`). Its movement remains searchable after activation.

Unsafe-square queens remain on the board and their later attacks still count.
White makes the prescribed captures or an explicit abstract wait; this model
does not insert authored state-queen traversal or release planning. A conditional
exterior admission consumes a real reserve queen and a Black turn. It is not
proof of that queen's earlier assembled route. The finite halo, southern-only
top-cap approach and unresolved outside context limit the claim. See the
[complete register-queen model](register-queen-audit.md).

### Timing and identity

Register queens are absent from the ordinary local-interior continuation searches. In interactive
play they remain exempt from the local-actor blue, component-edge and distinct-
interior criteria. They follow the immediate capture rule on defended/vulnerable
exposed squares and the permanent unsafe-square noncapture rule.
For example, a Transition Exit bishop may capture on `(19,11)` while the state
queen is on `(20,10)`. White's prescribed `Q(20,10) x B(19,11)` removes the
bishop before it has another turn. Its off-turn diagonal targets are not played
crossings. If White instead waits and a cross-area move remains available when
Black moves next, the condition fails before the move is selected.

Current local criteria use interior partition 3, including JZ's left, central
and right bands. White policy 15 gives every legal physical Black-king
capture absolute terminal priority, without guardian or immobility-safety
vetoes. For nonterminal responses it keeps original exposed classifications
fixed, treats remaining defenders as information, checks each actual capture's
safety, and tries current White occupants of the original designated defender
squares. A White capturer must stay in front of a Black pawn when its departure
would let that pawn push and free another originally blockaded Black piece. White
tries another eligible capturer. If two original mobile gate bishops guard each other, an eligible
guardian may recapture on an unrestricted square when every independent
defender permits it. The state queen still respects their mutual defense.
JZ (52,43) permits a legal White capture even under a gate bishop's defense.
The release audit plays an available recapture of a pawn-taking bishop
before counting a queen liberation on the same line.
Both BLACK-input pawn targets retain their mandatory capture rules. The separate
register model applies relevant-attack filtering, radius 15 and a 26-half-move
horizon to the same White capture policy. The pipe archive keeps its recorded
criteria and is not reinterpreted as a register-queen result.

The exhaustive empty-interior candidate inventory deliberately uses the strict
Black-to-move target check as an initial safety diagnostic. An authored release
phase instead starts with White to move: actual wrong-area occupancy is still
forbidden, but White may remove a potential target before Black's next turn.
An unsupported White continuation stops unresolved; it does not invent a White
wait to make that off-turn target a failure.

The Crossing rook and Bishop Lock bishop exemptions apply only to blue; their
original-component edges still constrain them. Pipe pawns remain subject to the
top/bottom rule. Exemptions follow original identities and original component
sources, including translated joined fixtures; replacement pieces do not inherit
them. BLACK Input's exemption on `(35,79)` is identity-specific; its exemption on
`(35,78)` applies to any pawn owned by that component. Neither extends to
`(35,77)`. Its geometric exemption does not remove the authored White capture
priority: when an eligible guardian can capture a Black pawn on either `(35,79)`
or `(35,78)`, White does so before continuing the release or taking an optional
queen endpoint. Recheck both targets even if Black's latest move was elsewhere.
Permitted exposed-register captures and king captures remain earlier.
White's blue-pawn capture grace cannot repair a top/bottom arrival.

An untouched original piece already on a forbidden edge is allowed. Moving along
that forbidden edge fails; moving strictly inward is allowed. An explicit setup
relocating an original interior actor onto/beyond its forbidden edge is invalid
setup, not an invented played move. A pawn's lateral position alone is allowed.
Missing original ownership, identity or required adjoining path geometry is an
explicit context obligation.

For example, a bishop on `(23,12)` may have a future move to the component edge
at `(43,32)`. White pawn `(24,11)` may capture it on `(23,12)` first.
The possible edge move is not failure; actually playing it is.

The blue and component-edge requirements apply to deviation audits, interior
setup inventory and the Black-deviation sandbox. They are not additional chess
restrictions in the main viewer. The main viewer checks original immobility,
identity and authored capture rules, while allowing legal manual moves and
programmed recaptures to inspect positions.

## Test types and outcomes

| Test type | Coverage and success meaning |
| --- | --- |
| Standard inventory | All eligible arrangements or area projections; initial local Black moves, followed by bounded local replies including abstract Black passes. Register queens are absent. White uses guardian captures and the authored HALT continuation; an absent immediate reply is an explicit abstract wait. This does not certify queen liberation. |
| Exposed-square classification | Outside access, physical White control, safe ordered defenders and unsafe-capture bans used by the live policy and inspector. |
| Register-queen combinations | Up to three outside queens and all activated original immobile pawns, with actual occupancy, physical reserve accounting and both sides' explicit waits. Expand relevant component-contact attacks, checking immediate queen entry, original non-pawn liberation and pawn bottom arrival after every actual ply. Accept contact and radius-15 exclusions only after those checks, retaining affected capturer origins and blockers. A checked branch is safe at 26 half-moves under the author's rule. Pawns and passes remain eligible regardless of distance. Original mobile local actors stay frozen. |
| White queen release | One search per authored setup, including conditional variants. After the tracked state queen first takes a Black pawn, its original interior determines Black's replies. A pass is available at every Black turn. The branch succeeds on queen liberation, an actual non-state queen move or capture of the Black king. Each setup assumes a preceding noninterfering Black tempo. |
| Interior setup inventory | Every empty geometric interior square paired with the supplied Black arrangement, also each enabled legal single earlier gate-guard push. Counts initial attacks, original invariants and confinement; does not expand every continuation. |
| Sandbox page probes | Bounded release tests for the explicitly selected configurations, with recorded Quick/Standard limits. |
| Assembled pawn checks | Initially legal isolated unrecaptured pawn moves at representative placements in bundled small machines, with actual neighboring geometry. No extra queens or arbitrary later arrangements. |
| Assembled boundary checks | Finite boundary probes and retained witnesses replayed in selected assembled placements or an explicit connected corridor. Following one surviving actor is not a proof over every interleaving. |
| Regression and evidence replay | Verify implementation behavior, legality, identities, original checks and the declared criteria of saved actual witnesses. Passing tests do not establish an infinite-board strategy. |

Setup attack-safe/attacked counts and original-invariant valid/invalid counts
overlap. Confinement **valid**, **violation** and **context required** are exclusive
and sum to the setup total. Do not add these different inventories together.
A valid setup is not a successful release. Arbitrary multiple earlier deviations
and reachability of conditional setups remain outside this inventory.

| Outcome | Interpretation |
| --- | --- |
| Failure / counterexample | A concrete branch violates a stated criterion against the fixed White policy. It does not show that every White strategy loses. |
| Defended | The moved attacker was captured, or White captured the Black king. Capturing one attacker does not close all other branches. |
| Continued | No failure yet; surviving pieces and released pawns remain searchable. |
| Deferred | A designated guard push postpones the state-queen obligation without removing later search. |
| Successful queen-release endpoint | An original non-state White queen gains a legal destination after being blockaded, one actually moves, or White captures the Black king. Each endpoint settles the recorded branch. |
| Bounded no counterexample | The finite model closed without failure under its declared scope and limits; not a proof of the complete assembled game. |
| Trusted radius exclusion | A later register-queen turn and White reply passed their actual checks; further continuation is outside the author's radius-15 model. Counted separately from budget pending positions, with a representative checked prefix. |
| Irrelevant exterior continuation | The actual queen turn and White response passed their checks and have no defined component-contact effect. Its continuation is excluded from the relevant-attack model. |
| Author horizon safe | The register branch passed its actual checks through 26 half-moves. Safe under the author's cutoff rule; later play was not searched. |
| Inconclusive | Resource/planning limit, cycle or unresolved region classification leaves work open. |
| Unsupported policy | No supported safe programmed White continuation was found. |
| Choice required | Authored WHITE input awaits a player decision. |
| Context required | Supplied geometry, ownership or external-turn context is insufficient. |
| Expected exclusion | No applicable authored state-queen phase or standalone test obligation; not a tested success. |

Unresolved totals include inconclusive, unsupported-policy, choice and context
stops plus pending frontiers. Completed endpoints, tested Black moves and
retained examples are different counters. A White-only preview or an untested
pending reply contributes no tested outcome.

## Finishing short continuations

In the ordinary confinement audit, each original Black actor has a cached
list of setup moves and a record of the squares the move generator inspected.
These include blocking pieces and pawn capture destinations. Changing any
inspected square regenerates that actor’s moves. Moved, replaced and newly
unblocked actors are checked with their current identities and original area
assignments. The resulting candidate order and the abstract Black pass are
preserved.

Within a single setup, a full Black-to-move confinement check can also be
reused when occupancy and all actor identities match a previously checked
position. Each earlier ply must already have passed. A Black arrival on a
component perimeter always receives its own check, because returning to the
square of an originally untouched edge occupant can fail. An actual crossing
into another interior violates occupancy even before White can respond. After
White replies, strict confinement again requires safe blue-square occupancy
and every surviving Black actor’s available cross-interior moves to pass.
The audit still evaluates protected-piece immobility after the actual plies
and applies the usual White response policy. These checks are scoped to each
arrangement independently.

Exact transpositions preserve occupancy, original identities, pawn ownership
and the remaining release obligation. They retain whether the state queen
interrupted the route to capture a bishop and which White pawns already
captured from their prescribed wall squares. The transition entrances also
record the individual blocker moves played there. JZ records each guard-pawn
push from `(39,56)` and `(63,56)`, even if the pawn is later captured.
Both WHITE-input entrances track the queen that captured the pawn on
`(38,41)` and whether she subsequently left `(36,41)` to capture a bishop.
That distinction matters even when the board looks identical. Only the queen
that already made the bridge detour can proceed directly to `(27,32)`.
Register resources are not present in
the ordinary local-interior model; the separate outside-attack model tracks its
three physical register resources explicitly. Concrete regression witnesses retain their
recorded identities.
A shorter route reopens a state when it supplies more remaining ply allowance.
Complete continuation certificates are reused only after every legal successor
obligation resolves and the certificate fits the remaining horizon. Negative
outcomes never become successful closures.

For a White clearance plan, the chooser finds candidate actors for each cleared
square by following its eight rays to the first occupant and checking the
knight origins. It also enumerates the legal destinations of already displaced
non-queens. A displaced pawn with room ahead can yield to the state queen
when she occupies the square a waiting piece needs. Proposed continuations
can omit quiet moves if the shortened line still reaches the queen with the
required defenses. Each candidate keeps the same original-identity, movement and
safety checks. The planner compares speculative positions using the setup
differences and the origins and destinations in the proposed sequence.
Main-viewer responses, sandbox responses and release audits share this chooser.

Short finishing searches still enumerate Black replies and consume the same
edge budget. Forced pawn scheduling retains every real push and White response.
Validated setups permit reusing unchanged original actors; touched actors still
follow complete history. These accelerations remove repeated work, not rules or
legal branches. The release audit applies the same fixed White routes and
capture rules as physical play. Only an explicitly supplied diagnostic planner
uses the planning-retry budgets. Black's branching search has explicit limits.

Default standard limits per arrangement are 1,024 continuation states, 20,000
continuation edges, 256 plies and a 25,000-position frontier. The initial candidate
list is tested separately. Default release limits per phase are 32 expanded
states, 256 Black replies and 24 plies. Saved phase
overrides and report settings are authoritative. Both searches are finite;
the finite enumeration rim does not establish a global strategy or arbitrary
interleavings of independently analyzed interiors.

With `--stop-after-counterexample`, a concrete failure settles the phase's
all-replies claim. Remaining continuation positions are explicitly retired:
`counterexampleStops`, `retiredPositionsAfterCounterexample` and
`knownRepliesAfterCounterexample` record this. They are not tests or passes;
zero pending after retirement does not mean `searchComplete`.
The standard audit still tests all initial candidates in a valid arrangement or projection
before retiring continuations.

Both collectors accept `--workers 1` through `--workers 16`. The release
collector distributes individual starts across those workers and combines
the results in the authored order. Release
`--phase-checkpoints` reuse completed phase calculations only with identical
runtime, geometry and options, including their unresolved outcomes. They do not
resume an arbitrary frontier with new limits. Collectors reject publication if
the runtime fingerprint changes during a run.
Full audit dumps and frontiers stay in ignored local storage. The tracked
reports retain exact counters and phase/pocket inventories with representative
replay examples. See [audit storage](audit-storage.md) for publication hashes,
local archives, reproduction and staged-file size enforcement. Removing an
example from the published sample does not change an outcome or settle work.

An explicitly reviewed source-level refresh can also retain unchanged source
continuations after checking their complete templates, options, setups, joined
contexts, regions, actor ownership and the scope of changed capture policies.
The review must explain why the changed semantics cannot alter those searched
branches; agreement on the few published examples is insufficient. All sources
affected by a scoped continuation change are rerun. The report's
`evidenceRefresh` records both runtime hashes, the affected
and retained source lists, request hashes and retained-row hashes; the results
document states which searches were reused. Retained continuations keep their
original collection runtime and unchanged counts, moves and unresolved inventory. Signed original
phase requests and full retained-evidence comparisons are recorded; an absent
previous per-file runtime snapshot is explicitly not claimed.
A later full `--check` recomputes
the evidence and compares its canonical full-evidence digest, omitting only
this validated provenance block. Sampling the public examples does not reduce
that check to a comparison of the selected witnesses alone.
The review GUI identifies whether the selected source was rerun or retained in
the latest refresh. Its scope panel shows the recorded collection runtime,
reuse review and any separately verified runtime equivalences; matching policy
schema or criterion versions alone does not mean a search used the latest code.
Standard continuation checkpoints require one exact projected arrangement ID,
or `--joint-interiors` with one original arrangement; selecting an original ID
that expands to several areas is not a single resumable search.

## Commands and implementation

### What a complete validation run must cover

The implementation suite must check the response order and its exceptions,
original identities through captures and setups, legal move replay, every
failure condition above, and the GUI/report distinction between played moves,
rejected proposals and available diagnostic moves. In particular, regressions
must cover unsafe-square capture prohibition through every fallback, both
BLACK-input pawn targets, actual crossings that a later capture cannot erase,
and a cross-area threat removed on White's turn versus one still present before
Black's next turn.

The audit obligations are broader than those regression examples:

1. **Retain every applicable actor and reply within the declared model.** Local
   projections restrict which area's Black actors can move, while preserving
   the full board, White responses and a Black pass in each projection. Check
   cross-area destinations before filtering replies. The separate register
   model retains all admitted queens and activated pawns; an uncaptured unsafe
   queen must not become a successful endpoint.
2. **Check the actual sequence, including its last move.** Recheck after each
   Black and White ply, including passes, short finishing searches, reused
   continuation certificates and a proposed release endpoint. A White-only
   plan is not an alternating proof, and an actual non-state queen move does
   not excuse a failure earlier in that move's history.
3. **Keep the independent obligations separate.** Run the local continuation
   and register-combination searches under their respective actor models.
   Exercise valid setups, guard-pawn pushes and supplied adjoining contexts.
   Missing geometry or player choice stays unresolved; it is not repaired by
   assuming a move or silently changing original ownership.
4. **Report the limits and all outcomes.** Preserve exact totals and source,
   phase and interior coverage even when only representative witnesses are
   published. Retain failure kinds and actual examples. State pending frontiers,
   unsupported White continuations, context stops and retired work separately;
   zero pending after a failure stop does not mean complete exploration.
5. **Use the evidence's actual policy and provenance.** Replay saved witnesses
   under their recorded criteria. A changed engine does not make old searches
   current merely because implementation tests pass. Refresh affected evidence
   or document a verified source-level reuse; keep historical evidence labelled.

Run the complete implementation suite with `npm test`. A passing suite and successful
saved-evidence replay establish implementation checks, not closure of all audit
frontiers. Audit collectors and `:check` commands below execute bounded searches;
rendering saved reports does not. None of these general validation requirements
authorizes another extended pipe-crossing run.

### Commands

Run from the repository root:

```powershell
npm test
node tools/audits/compile-black-deviation-audit.js --workers 3
node tools/audits/compile-white-queen-release-audit.js --workers 3 --phase-checkpoints .tmp/release-phases
npm run audit:black:check
npm run audit:release:check
npm run audit:black:report
npm run audit:assembled
npm run audit:boundaries
```

The reviewer has one **White queen release** inventory. A full
`audit:release:check` recomputes the unsampled evidence at its recorded
limits. To recompute one setup at its published bounds and check its counters
and published replays, specify the component and phase. When the full local
archive is present, this also verifies its SHA-256 and compares every retained
line for that start, including the examples omitted from the website.

```powershell
node tools/audits/compile-white-queen-release-audit.js --check-start transitions/transition_entrance_r_with_white_input.txt release-8
```

The independent outside-queen inventory uses `npm run audit:register`; its
recomputing comparison is `npm run audit:register:check`.
The [register guide](register-queen-audit.md#run-and-review) and
[storage guide](audit-storage.md) distinguish full local evidence from compact
published examples.

Use `--stop-after-counterexample` on either collector when settling failed
phases is sufficient. Unfiltered refresh/check commands retain saved options
unless overridden. Source-filtered diagnostics do not replace the full report.
Invoke Node directly when supplying flags in PowerShell; an `npm.ps1` wrapper
can consume arguments before they reach the collector.
Production defaults use fixed area projections for confinement and the
[first captured pawn](#black-replies-during-white-queen-release) for release.
Both include abstract Black passes. `--joint-interiors` keeps all local actors
eligible throughout a search, and
`--no-black-pass` excludes passes for a controlled comparison. Low-level
`auditBlackDeviation` and `auditWhiteQueenRelease` callers opt into isolation
and passes with `isolateInteriors:true` and `allowBlackPass:true`. Each saved
report identifies the model actually used; passing implementation tests does
not refresh its coverage or settle its pending branches.
The component's unfinished-work labels include the limits reached in every
arrangement. A later closed arrangement preserves earlier pending work. The
[joint-interior results](validation.md#black-deviations-across-several-interiors)
give the scope and remaining positions for eight tested components.
`audit:black:report` renders saved JSON without running probes. Consult the
[overview](overview.md) for build/data refresh and platform test commands.

The main implementations are `src/strategy/white/white-strategy.js` (captures),
`src/strategy/release/white-queen-release.js` (candidate planning),
`src/strategy/white/white-continuation.js` (response integration),
`src/analysis/components/black-deviation-regions.js` (regions),
`src/analysis/components/black-interior-partition.js` (fixed area owners and cross-area checks),
`src/analysis/components/interior-analysis.js` (separate reply inventories and abstract Black passes),
`src/analysis/components/release-invariants.js` (original identity/immobility and gate captures),
`src/analysis/components/black-component-confinement.js` (blue, original-edge and interior checks), and
the standard/release audit modules. Current counts belong in the linked results
documents rather than this rule guide.

## Assembled guard and boundary checks, December 2, 2026

The five presets below extend the five small-machine diagnostics in the saved
publication. Each starts on Black's turn after the first actual main-line
White move. For each distinct template in each machine, the pawn check tries
every initially legal isolated Black pawn move lacking an immediate local
White recapture at one actual placement. All 301 played moves were original
gate-guard pushes whose consequences become relevant when the state queen
reaches the associated gate. Each had zero legal immediate assembled White
captures of that pawn. Further interleaved play remains outside this check.

| Machine | Templates inspected | Templates with guard pushes | Guard pushes | Boundary attempts at real placements | Boundary attempts in connected fixtures |
| --- | ---: | ---: | ---: | ---: | ---: |
| Four-state machine | 34 | 16 | 58 | 24 | 8 |
| Collatz | 38 | 21 | 65 | 0 | 24 |
| False Collatz | 37 | 19 | 61 | 24 | 8 |
| Universal | 33 | 17 | 50 | 0 | 24 |
| Game Simulator | 40 | 22 | 67 | 24 | 8 |
| **Total** | **182** | **95** | **301** | **72** | **72** |

The following inventory assigns each played guard push to its original pawn's
interior. Counts are per component, summed across the five machines. Each
number in a sequence corresponds to Interior 1, 2 and so on. Omitted
interiors supplied zero moves. Components sharing a row have the same counts
individually.

| Component | Guard pushes per interior |
| --- | --- |
| INC top | 5, 5, 5, 5, 5 |
| JZDEC top | 5, 5, 5, 5, 5, 5, 5 |
| BLACK-input top | 4, 4, 4, 4 |
| INC middle | 5, 5, 5, 5 |
| JZDEC middle and JZDEC bottom | 5, 5, 5, 5, 5, 5 |
| BLACK-input middle | 4, 4 |
| INC bottom | 5, 5 |
| BLACK-input bottom | 4, 4, 4 |
| BLACK-input gate | 4, 4, 4, 4, 4, 4 |
| JZ | 5, 5, 5, 5, 10, 5 |
| Bottom-to-top gate and fifty-move gate | 3, 3 |
| Starting fifty-move gate | 3 |
| Transition exit | 4, 4 |
| Transition exits R and L, diagonal turns R and L | 5 |
| Diagonal mergers R and L | 4 |
| Right transition exit with WHITE input | 2, 2 |
| Starting transition exit with WHITE input | 1 |

The boundary check tries isolated bishop, rook and king exits within the
two-square rim, together with retained boundary witnesses. The inventory
here comprised eight initial bishop moves apiece for the two WHITE-input
entrances and the horizontal WHITE-input connector. It used every matching
placement in each machine. For missing sources it used the same
builder-connected corridor fixture, so the 72 fallback attempts include
repeats. All 144 attempts were illegal on the first ply. In 72, the expected
empty landing was occupied. In the other 72 the ray was blocked. The
right entrance contributed 40 attempts and the left entrance 40, all from
Interior 2. The connector contributed 64, all from Interior 1. No actor
remained to trace against the follow-up budget of
64 positions, four further Black moves by the same actor and 4,096 edges.

For example, the Game Simulator connector's Black bishop on (65955,107)
cannot move to (65956,108), which contains a Black pawn. The same pawn
blocks the longer move to (65957,109). Universal's remote INC-top pawn
on (105,24) can legally push to (105,23). It removes a gate bishop's guard
and requires no immediate White recapture.

The pawn collector now loads the actual chunks for each inspected rectangle
before checking the original guard geometry. Using the chunks retained by
the opening viewport had left 31 Universal and 34 Game Simulator pushes
unclassified. All 65 received their authored guard classifications after the
fix. The five-machine published report also reproduces byte-for-byte.
[Evidence and commands](audit-storage.md#prepositioned-registers-and-assembled-boundaries)

## Extended pipe-crossing runs

> **Preserved archive; explicit user request required for another extended run.**
> The author trusts Pipe-L/Pipe-R, with and without leaks, under the White
> recapture policy and designated their extended audit a one-off investigation.
> Do not rerun, resume, deepen or reproduce that search unless the user explicitly
> requests extended pipe-crossing testing. This includes `--deep-pipes --check`,
> saved `resumeCommand` values, equivalent large-budget filtered searches and
> automated extended-report probe paging. General testing, bug-fix or evidence-
> refresh requests do not authorize it.

Preserve `src/data/black-deviation-deep-audit.json`, its bounded-search labels
and any local checkpoints. Its pending/inconclusive frontiers are archive
limitations, not a backlog. The archive is retained evidence under its recorded
rules, not a current-rule certification. If code changes affect it, state the
limitation without recomputing it. Reading summaries, replaying retained
witnesses, ordinary regressions, standard-budget audits and rendering saved
reports remain allowed.
