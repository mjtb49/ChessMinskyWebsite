# Black deviations and White responses

When Black deviates, White must follow the response order below without
freeing the construction's originally immobile Black pieces. The tests ask
whether that policy works against every reply explored in a declared finite
model. A failed branch is evidence against that policy; an unfinished search
is not a success, and passing implementation tests is not a proof of the game.

There are three separate questions. **Local-piece tests** keep register queens
absent and test each interior's actors, including an abstract Black pass.
**Exposed-entrance tests** check the original geometry for five safe successive
defenders on each required entrance. **Register-queen combination tests** admit
up to three outside queens and continue their attacks together with pawns they
activate. Passing one of these questions does not settle either of the others.

This guide gives the response order, failure conditions and test obligations.
The complete planning tie-breaks are in
[guardian roles](white-guardian-roles.md), and the exact authored coordinates
are collected in [guardian exceptions](white-guardian-exceptions.md).
[White deviations](white-deviations.md) covers the opposite question: Black's
responses when White leaves her prescribed route.

## White's response order

First check the position Black actually left. An actual intrusion, edge arrival
or newly mobile originally immobile piece cannot be excused by a later White
capture. Check every proposed White move as well. Coordinates below are local
to the named component; original identities survive movement and translation.

1. **Never capture a Black queen on an unsafe exposed square.** This is an
   absolute prohibition on every capture path, not a low-priority response.
   An original unsafe designation remains binding after later board changes.
   On other targets, reject unsafe actual captures and try another candidate;
   a shortage or problem later in a hypothetical chain does not forbid the
   first safe capture. The uncaptured queen remains an attacker on later turns.
2. **Capture an exposed register queen on a defended or vulnerable square
   immediately.** Visit the original designated defender squares in order and
   use their current White occupants, including replacement pieces. Skip empty
   squares and illegal or unsafe captures, then try another actual safe White
   capturer if the board has changed.
   This outranks king captures, authored targets, HALT's quiet move and a ready
   queen-release endpoint. Do not invent a missing capturer: if earlier attacks
   removed all physical defenders, continue to the other responses. The separate
   register-queen audit uses an explicit wait when none is required and continues
   Black's attack. These physical defenders can include pieces excluded from
   ordinary guardian roles.
3. **Capture Black's surviving original king if possible.** Prefer the tracked
   state queen, then an eligible original guardian. A king capture ends the
   branch; an ordinary capture by a higher-ranked guardian does not outrank it.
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
   targets are queens, rooks, bishops, pawns and kings; there is no generic
   moved-knight target rule. Rank eligible original guardians as wall queen,
   pawn, rook, bishop, knight, king; break ties by original Y, then X. Actual
   blockers and surviving identities determine legality. The state queen and
   explicitly stationary pawns are excluded from these ordinary ranks. A
   recorded first quiet push by an intact gate's original guard pawn can be
   deferred in the live viewer before this step, under the exact
   [guard-push conditions](white-guardian-roles.md#response-order); none of
   the earlier capture priorities is deferred.
7. **Use the release continuation when needed.** Before a release is active,
   a successful prescribed capture takes priority. During an active release,
   exposed-register captures, White-queen captures, king captures and authored
   targets stay immediate. An ordinary non-queen guardian proposal instead
   enters the release chooser: a checked gate-bishop capture or a ready
   non-state queen endpoint can precede it. Then try the safe guardian capture,
   a checked short clearance, the revalidated saved continuation, new release
   openings and the authored route, followed by supported recovery. The
   [full release order](white-guardian-roles.md#release-continuation-order)
   specifies the narrow JZ and moved-bishop recapture rules. A release succeeds
   only on an actual move by an original White queen other than the state
   queen, not merely because such a move is available. Missing adjoining
   geometry and an unresolved WHITE-input choice remain explicit stops.
8. **Enforce immediate pawn and king obligations before accepting the
   response.** A non-exempt pawn that actually arrived on blue must be captured
   on this White turn; a different move or an abstract wait fails that
   obligation. A HALT king outside its permitted shuttle likewise requires
   immediate capture. The exact exemptions are listed below. These are
   deadlines checked on the selected response, not permission to bypass an
   earlier priority. A pawn's top/bottom-edge arrival already fails before
   White can respond.

Every accepted capture must preserve the applicable original-immobility checks.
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
| [Black deviation review](../dist/black-deviation-review.html) | Select the standard or queen-release inventory; inspect coverage, region overlays and retained alternating witnesses. |
| [Black deviation sandbox](../dist/black-deviation-sandbox.html) | Play legal Black moves against automatic White responses, or test explicit conditional setups. |
| [White guardian inspector](../dist/white-guardian-review.html) | Inspect direct and reserve guardians, exclusions, blockers and capture priorities. |

Dropdown counts describe all recorded tests of that type; retained example
counts are shown separately. Options without representative examples are
omitted. An example's occurrence count is not a count of distinct bugs.
[Standard results](black-deviation-results.md) and
[queen-release results](white-queen-release-results.md) contain the saved totals
and remaining limitations.

The release viewer also links the [historical deeper followup inventory](../dist/data/white-queen-release-deeper-followup.json).
Its queen-inclusive runtime, original baseline hashes and incomplete JZ refresh
remain historical. They are not current local-only counterexamples, pending
inventories or completed certificates. The earlier investigation is preserved in
[the release history](white-queen-release-history.md).

**Browse tested scenarios** recomputes a page using the report's saved settings
in a cancellable worker. It is new computation, unlike replaying a retained
witness. **Browse configurations** enumerates setups; **Test this page** runs
their bounded continuations. A preview of untested Black replies is not counted
as tested work. Reports with incompatible rule metadata are labelled and cannot
silently supply current-policy evidence.

The sandbox records every actual move, White response, setup relocation and
abstract wait. Undo/Redo restores the whole turn and continuation. A White wait
is a local experiment convention, not a legal chess pass. King capture ends a
branch; the sandbox has no fifty-move draw. The main viewer retains its own
fifty-move rule.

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
| Register queen enters an exposed square (interactive play and the separate register-queen audit) | On a defended or vulnerable target, give a safe capture highest priority. On an unsafe target, White must never capture that queen, including through fallback policies. Preserve an original unsafe prohibition after later board changes. Continue the queen's attacks and newly enabled pawn moves; leaving it uncaptured is not a successful endpoint. The ordinary local-interior searches still exclude register queens. |
| Local bishop, knight, rook or king moves | Apply the ranked response; check original immobility, actual blue arrival, actual component-edge arrival and any HALT rule. |
| Pawn pushes or captures | Apply an available prescribed capture. Otherwise continue the pawn with every other attacker; being unrecaptured or blocked alone is not failure. Blue arrival and edge arrival have the distinct rules below. |
| Designated original gate-guard pawn makes its recorded quiet push | Record the deferred state-queen obligation. The changed gate remains part of the search; deferral exempts no invariant or geometric check. |
| Black disrupts an active queen release | Recheck the actual position, apply higher-priority captures, then resume or replan. A saved White sequence cannot be played through a changed blocker. |
| Black captures White's king | Terminal failure under the site's king-capture rules. White capturing Black's king is separately terminal success. |
| Abstract Black pass | Leave occupancy and actor identities unchanged, then ask White for the prescribed response. This models a move elsewhere; it does not discharge a missing White policy or geometry obligation. |

The ordinary local-piece and release tests contain no register queens, queen deployments, or queen moves.
Their occupancy and attacks do not affect local continuations. Protected original
immobile construction pieces remain present. The separate exposed-square test
requires five successive defenders for every applicable entrance square; top
state caps require this only for entrances accessible from the south. The sandbox
still permits register queens. Single-piece templates are excluded. Horizontal WHITE-input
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
are explicit. The static five-defender check alone does not establish this claim.

An unsafe-square queen stays on the actual board. White uses another prescribed
response or the audit's explicit abstract wait, then Black can move that queen,
another admitted queen or an eligible activated pawn. The same intrusion,
original-nonpawn mobility and pawn-bottom checks still apply after every ply.

JZ tests cover two conditions: both critical pawns present or both absent.
Each variant retains the authored queen and bishop arrangement and records
missing pawns as a conditional setup, without inventing a preceding capture
history. A different piece already occupying a critical square is preserved.
The standard inventory has 16 JZ arrangements; the release inventory has 58
phases, covering all 29 authored state-queen stops in those two conditions.

## State-queen release and moved bishop guards

The release layer follows the state queen and original guardians until the
**first actual move of a different White queen**, including a guardian queen's
capture. Geometric mobility alone is not an endpoint. Original identity is
tracked through moves and captures; a replacement cannot inherit it. Black-king
capture is a separate terminal outcome. Subsequent queen-army play is outside
this test.

The exact ordering of captures, newly freed queen moves, authored continuations
and replanning is in
[release continuation order](white-guardian-roles.md#release-continuation-order).
The main viewer, sandbox and release audit share this response policy. A remote
guardian capture can open a wall-queen move, and an original guardian may supply
a shorter two-move clearance; each proposed move is rechecked on the actual board.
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
An exit needing another component still requires context. A missing local Black
move no longer forces a context stop when abstract Black passes are enabled:
the audit explicitly supplies the requested irrelevant external tempo.

## Regions and square labels

Coordinates are zero-based component-local `(x,y)`: x increases rightward and y
upward. A component of width W and height H occupies
`0 <= x <= W-1, 0 <= y <= H-1`. Joined fixtures translate each component's
coordinates; each original Black piece keeps its own original rectangle.
The search rim and camera viewport do not redefine that rectangle.

| Display | Meaning |
| --- | --- |
| Distinct colored fills: **Interiors** | Disjoint areas covering the declared component chambers, including the clock's separate right bishop chamber; used for setup enumeration and original local-actor confinement. Area labels and swatches are shown in the review tools. |
| Green outline: **Defended exposed** | White-controlled, externally accessible square with five safe ordered successive defenders. |
| Red outline: **Vulnerable exposed** | Fewer than five geometric defenders are available, and all can participate in a safe successive same-target capture sequence. Capture an arriving Black queen immediately. |
| Purple outline: **Unsafe exposed** | Original Black immobility checks shorten the available geometric sequence, with no full safe five-defender alternative. White must never capture a Black queen here; an original unsafe designation survives later changes. |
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

Subdivision was first tested on `state_blocks/gate_bottom_to_top.txt`, whose
two local gate bishops have distinct interiors, and then applied throughout
the component inventory. Each authored local gate bishop has its own area;
the two bishops of JZ's dual gate share one area. JZ's former Interior 5 is now
split into three vertical bands: the center, `37 <= x <= 65`, retains ID/color 5
and both gate bishops; the left, `x <= 36`, is Interior 7; the right, `x >= 66`,
is Interior 8. All other JZ area IDs and colors are unchanged. JZ therefore has
eight areas. This author-specified division is an obligation to check under the
same strong confinement criterion, not an assumption that the new boundaries
are safe. BLACK input has one further
explicit subdivision: former interior 4 becomes a lower gate pocket at y≤67
and an upper chamber at y≥68. The lower pocket retains ID/color 4; the upper
chamber uses ID/color 7, leaving all other IDs and colors unchanged. The three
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
For both fifty-move clock placements, the lower-left gate is Interior 1,
the upper-left gate is Interior 2, and the right bishop's `(30,18)` / `(24,12)`
chamber is Interior 3. Its complete quiet domain and adjacent empty cells in
finite orthogonally connected chambers are included in the colored interior.
Fixed pieces and blue corridors bound those cells; an edge-connected flood
cannot add exterior space. The 44 chamber cells are serialized separately as
`blackChamberRuns`. This additional Black chamber is not asserted reachable
by the state queen, and normal and START retain the same chamber ownership.
The resulting areas are disjoint and cover the declared interior exactly;
this geometric covering is separate from the dynamic confinement checks.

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

With `isolateInteriors` enabled, each arrangement is expanded into one analysis
per area. Local actors from that area and unassigned non-register actors
remain movable; other areas retain their supplied placement. The full board
remains present for legality, White responses and safety checks. In particular,
the strong crossing check below examines all original actors, including actors
excluded from that projection's reply list. Each result records its area and
original arrangement so independent counters are not confused with joint play.

These are **separate projected variants**, not a proof that all interleavings
between interiors can be discarded. Guardian captures can open walls or release
additional Black pawns. Successful area projections alone do not establish that
those White changes remain compatible under arbitrary joint play. Joint audit
mode remains available to check the stronger condition on combined histories.

An external vertical pipe produces a semi-infinite blue ray. Its inward endpoint
is normally the first White piece, including that square; a pipe with no White
cap spans the local rectangle. Internal gate-to-gate connections are interior.
Finite diagonal/horizontal port corridors and special thresholds supply the
remaining blue squares. All supplied joined-component blue regions participate,
with their offsets; absent neighboring geometry is not presumed known.

| Authored square or threshold | Current interpretation |
| --- | --- |
| All four transition entrances: `x=22, y<=10` | Incoming blue ray. Q1 `(22,11)` and the original/return bishop square `(22,15)` are internal gate squares. |
| Transition entrances: `(13,24)` | Mandatory available White capture of a Black bishop or pawn, even defended; includes White pawn `(12,23)`. This target exception does not redefine the blue region. |
| Transition entrances: White pawn `(23,12)` | Stationary pawn; distinct from the mandatory capture target above. |
| JZ: `(28,49)`, `(74,49)` | Finite blue entrance thresholds. JA `(26,51)`, JB `(76,51)` and approaches `(27,50)`, `(75,50)` lie on the exterior side. The classification is unchanged when JA/JB are absent. |
| Black input: `(31,44)`, and `x=35, 51<=y<=79` | Finite blue thresholds. `(35,49)` and `(35,50)` are no longer entrances. The outward side is exterior; reachable inward squares on the left remain interior. |

## Failure criteria

The audits check setup and every actual Black and White ply, including terminal
moves. **Actual arrival checks immediately after Black occur before White can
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
| Defended gate-bishop capture | White cannot capture an authored gate bishop defended after the proposed capture, including discovered recaptures. The transition-entrance `(13,24)` exception applies. Rejected proposed moves are labelled unplayed. |
| Unsafe register-queen capture | Every White capture path respects the permanent original-unsafe prohibition. At other targets, each actual proposed capture must preserve original immobility immediately and after the relevant local blocker reply; a pawn vacating a bishop's or rook's blocking square is enough to reject that candidate. Try another safe actual capture if one exists. A hypothetical later-chain problem or reduced defender count alone does not forbid it. The hypothetical capture and reply are unplayed. |

### Independent entrance-defense requirement

Every applicable non-transition entrance must be exposed and have five safe
successive captures onto the same target by distinct defenders. Top state caps
restrict this requirement to entrances accessible from the south. Neither a
vulnerable target with too few defenders nor an unsafe target whose geometric
chain is shortened by immobility checks satisfies it. An alternative complete
safe chain does satisfy it. Single-piece templates are excluded.

This is a check of original component geometry, independent of the searched
move history. A deficiency makes the component's overall result fail even if
its local continuation search closes. It must not be represented as a fabricated
Black move or included twice in local failed-branch counts. A move history is
not needed to exhibit an original deficiency: the GUI lists the initial entrance
square, its exposure reason and original defenders. Later using or moving one
of five defenders leaves four without creating a new structural failure or
changing the original green classification.

### Separate register-queen combination requirements

The outside-attack audit starts from the original component and keeps originally
mobile local actors frozen. It admits at most three physical register queens
through legal moves from the finite exterior ring, then explores their moves
together with original immobile pawns whose moves become enabled. It checks
these conditions after every actual ply, before a later recapture:

1. A register queen must never actually enter an original interior, even as a
   sacrifice. The four pipe crossings have no interiors in this model; their
   legacy local-review masks do not create an intrusion failure.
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

### Timing, identity and historical evidence

Register queens are absent from the ordinary local-interior continuation searches. In interactive
play they remain exempt from the local-actor blue, component-edge and distinct-
interior criteria. Immediate capture on defended/vulnerable exposed squares and
the unsafe-square noncapture rule replace their old audit survival obligation.
Historical queen-inclusive reports retain their
original scope and are not evidence for the new model.
For example, a Transition Exit bishop may capture on `(19,11)` while the state
queen is on `(20,10)`. White's prescribed `Q(20,10) x B(19,11)` removes the
bishop before it has another turn. Its off-turn diagonal targets are not played
crossings. If White instead waits and a cross-area move remains available when
Black moves next, the condition fails before the move is selected.

Criteria version 9 records interior partition version 3, including JZ's new
left/center/right bands. Criteria version 8 added the local-only attacker model
and safe exposed-entrance defense obligation. Version 7 introduced the turn-aware
distinction. Partition version 2 recorded the earlier revised pocket geometry,
including the BLACK-input subdivision. Criteria-v8/partition-v2 reports retain
their original local-only scope and geometry; they are historical, not
queen-inclusive evidence.
Saved v7 evidence with partition version 1 remains historical and uses its
recorded boundaries and turn-aware checks. Earlier version 6
also tested hypothetical Black targets during White's turn; those saved results
retain their historical scope. The separate version 5 pipe archive is unchanged.

White policy versions are separate from those invariant-criteria versions.
White policy v8 adds the permanent unsafe-square capture ban and mandatory
BLACK-input captures on both `(35,79)` and `(35,78)`. Policy-v7 reports already
used the local-only attacker model; they remain earlier-policy evidence, not
queen-inclusive reports. Policy v9 keeps original exposed classifications fixed,
treats remaining-defender chains as information, checks actual capture safety,
and tries current White occupants of the original designated defender squares.
Register-queen version 3 uses that correction; version 1 retains its older
mandatory-capture semantics, and version 2 retains its superseded dynamic
full-chain restriction. Saved reports keep their recorded policy until refreshed.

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
| Exposed-square inventory | Outside access, physical White control and ordered five-defender chains, with exact per-component entrance failures. This geometric obligation is separate from continuation outcomes. |
| Register-queen combinations | Up to three outside queens and all activated original immobile pawns, with actual occupancy, physical reserve accounting and both sides' explicit waits. Check immediate queen entry, original non-pawn liberation and pawn bottom arrival. Original mobile local actors remain frozen; this is not the local-interior or state-queen release model. |
| Queen-release inventory | Authored state-queen phases and conditional variants, optionally expanded into area projections; programmed White play against every scoped Black reply and abstract pass at expanded states, ending at an actual non-state queen move or king capture. Each phase assumes a preceding noninterfering Black tempo. |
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
| Successful endpoint | An actual first non-state White queen move, or separately a Black-king capture. One endpoint does not settle all replies. |
| Bounded no counterexample | The finite model closed without failure under its declared scope and limits; not a proof of the complete assembled game. |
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

Exact transpositions preserve occupancy, original identities, pawn ownership
and the remaining release obligation. Register resources are not present in
the ordinary local-interior model; the separate outside-attack model tracks its
three physical register resources explicitly. Historical queen-inclusive witnesses retain their
recorded identities.
A shorter route reopens a state when it supplies more remaining ply allowance.
Complete continuation certificates are reused only after every legal successor
obligation resolves and the certificate fits the remaining horizon. Negative
outcomes never become successful closures.

Short finishing searches still enumerate Black replies and consume the same
edge budget. Forced pawn scheduling retains every real push and White response.
Validated setups permit reusing unchanged original actors; touched actors still
follow complete history. These accelerations remove repeated work, not rules or
legal branches. Candidate-generation retries use 256, 1024 and 4096 nodes only
for eligible unresolved openings; missing context and authored choices are not
budget problems.

Default standard limits per arrangement are 1,024 continuation states, 20,000
continuation edges, 256 plies and a 25,000-position frontier. The initial candidate
list is tested separately. Default release limits per phase are 32 expanded
states, 256 Black replies, 24 plies and 64 initial planning nodes. Saved phase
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

Independent components can run with `--workers 1` through `--workers 16`;
budgets and deterministic report ordering remain the same. Release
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
document states which searches were reused. In a version-2 source refresh,
retained sources can receive fresh entrance metadata and overall status while
their continuation counts, moves and unresolved inventory remain unchanged.
Those continuations retain their original collection runtime. Signed original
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
3. **Keep the independent obligations separate.** Run the required entrance
   inventory as well as local continuation and register-combination searches.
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

Run the complete implementation suite with `npm test`. On machines where many
parallel test processes compete with collectors, `node --test --test-concurrency=2`
runs the same discovered suite with fewer workers. A passing suite and successful
saved-evidence replay establish implementation checks, not closure of all audit
frontiers. Audit collectors and `:check` commands below execute bounded searches;
rendering saved reports does not. None of these general validation requirements
authorizes another extended pipe-crossing run.

### Commands

Run from the repository root:

```powershell
npm test
npm run audit:exposed
node tools/compile-black-deviation-audit.js --workers 3
node tools/compile-white-queen-release-audit.js --workers 3 --phase-checkpoints .tmp/release-phases
npm run audit:black:check
npm run audit:release:check
npm run audit:black:report
npm run audit:assembled
npm run audit:boundaries
```

The independent outside-queen inventory uses `npm run audit:register`; its
recomputing comparison is `npm run audit:register:check`. Use
`npm run audit:exposed:check` to compare the independent entrance publication.
The [register guide](register-queen-audit.md#run-and-review) and
[storage guide](audit-storage.md) distinguish full local evidence from compact
published examples.

Use `--stop-after-counterexample` on either collector when settling failed
phases is sufficient. Unfiltered refresh/check commands retain saved options
unless overridden. Source-filtered diagnostics do not replace the full report.
Invoke Node directly when supplying flags in PowerShell; an `npm.ps1` wrapper
can consume arguments before they reach the collector.
Both production collectors enable interior isolation and Black passes by
default. `--joint-interiors` retains all local actors in one search, and
`--no-black-pass` restores the earlier local-move-only inventory for a controlled
comparison. Low-level `auditBlackDeviation` and `auditWhiteQueenRelease` callers
opt into the new modes with `isolateInteriors:true` and `allowBlackPass:true`.
Saved results collected before these modes and the strong crossing criterion
remain historical until refreshed; passing implementation tests do not refresh
their coverage or settle their pending branches.
`audit:black:report` renders saved JSON without running probes. Consult the
[overview](overview.md) for build/data refresh and platform test commands.

The main implementations are `dist/white-strategy.js` (captures),
`dist/white-queen-release.js` (candidate planning),
`dist/white-continuation.js` (response integration),
`dist/black-deviation-regions.js` (regions),
`dist/black-interior-partition.js` (fixed area owners and cross-area checks),
`dist/interior-analysis.js` (separate reply inventories and abstract Black passes),
`dist/release-invariants.js` (original identity/immobility and gate captures),
`dist/black-component-confinement.js` (blue, original-edge and interior checks), and
the standard/release audit modules. Current counts belong in the linked results
documents rather than this rule guide.

## Extended pipe-crossing runs

The separate [larger standard followups](black-deviation-followups.md) record
targeted non-pipe attempts, their remaining limits and the retained HALT
failures found after the first non-state queen had already moved. Their budgets
and collection policy are distinct from the ordinary standard report.

> **Preserved archive; explicit user request required for another extended run.**
> The author trusts Pipe-L/Pipe-R, with and without leaks, under the White
> recapture policy and designated their extended audit a one-off investigation.
> Do not rerun, resume, deepen or reproduce that search unless the user explicitly
> requests extended pipe-crossing testing. This includes `--deep-pipes --check`,
> saved `resumeCommand` values, equivalent large-budget filtered searches and
> automated extended-report probe paging. General testing, bug-fix or evidence-
> refresh requests do not authorize it.

Preserve `dist/data/black-deviation-deep-audit.json`, its bounded-search labels
and any local checkpoints. Its pending/inconclusive frontiers are archive
limitations, not a backlog. The archive is retained evidence under its recorded
rules, not a current-rule certification. If code changes affect it, state the
limitation without recomputing it. Reading summaries, replaying retained
witnesses, ordinary regressions, standard-budget audits and rendering saved
reports remain allowed.
