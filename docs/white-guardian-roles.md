# White response policy

This page defines White's current automatic response to Black deviations.
The exact component coordinates are in [piece and square rules](white-guardian-exceptions.md).
[Black deviations](black-deviations.md) defines the tested deviations, board
regions, outcomes and search coverage. Human chess moves remain separate from
the programmed policy: the viewer uses king capture and permits moves into check.

## Response order

Any legal physical capture of a Black king ends the game immediately and has
absolute priority. Every actual White piece may make it, including the tracked
state queen, a stationary pawn or a piece excluded from ordinary guardian roles.
Neither immobility safety nor a completed local release endpoint vetoes this
terminal win. Audits still retain a failure already observed after Black's
preceding actual ply; a later king capture does not erase that evidence.

For every other capture, first rule out a [static blockade square](#capture-restriction-diagnostics).
Then apply the rules for the participating pieces and the actual position.
A release continuation ends when an
original White queen other than the tracked state queen actually moves.

The capture dispatcher uses this order. It skips an unavailable capture and
tries the next eligible guardian or target.

No response may capture a Black queen on an unsafe exposed square. This is a
target prohibition across all capture paths, including ordinary guardians,
state-queen captures and HALT fallbacks. An original unsafe designation remains
binding after later changes to the board. For other targets, reject unsafe
actual captures and try the remaining candidates; a shortened hypothetical
later chain does not forbid a safe first capture. White chooses another permitted response, while the separate
register-queen audit continues the uncaptured queen's subsequent attacks.

| Order | Response |
| --- | --- |
| 0 | Capture a Black king with any actual White piece that can legally reach it. This terminal physical capture precedes every policy restriction and does not require guardian eligibility or immobility safety. |
| 1 | Immediately capture a Black register queen on a defended or vulnerable exposed square when a safe actual capture is available. Visit the original designated squares in order, using their current White occupants; skip empty, illegal and unsafe candidates, then try another actual safe White capturer. This precedes authored targets, HALT moves and queen-release endpoints. Original unsafe targets are forbidden, including in all later fallback paths. |
| 2 | Apply authored capture targets: a Black bishop or pawn on local `(13,24)` in any transition entrance, even if defended; or any Black pawn on either BLACK-input `(35,79)` or `(35,78)`. Check both pawn targets even when Black's latest move was elsewhere. |
| 3 | In HALT, protect the available `(24,16)` to `(25,15)` approach with an existing guardian capture when the narrow threat rule below applies; otherwise play that authored quiet approach. |
| 4 | Capture Black's last moved piece with its prescribed guardian. Supported ordinary targets are Black queens, rooks, bishops and pawns. A moved Black knight has no generic target rule here; a king is handled by the terminal rule above. |

Target priority is separate from guardian priority: an available king capture
beats every nonterminal response. Authored captures on `(13,24)`
and BLACK-input `(35,79)` / `(35,78)` use
the normal eligible-guardian order; it does not enable stationary pawns or turn
the state queen into a wall guardian.

The HALT threat rule applies only to the tracked state queen at local
`(24,16)`, with a surviving Black king and empty approach square `(25,15)`.
Inspect every register-queen ray after the hypothetical quiet move, including
rays exposed by vacating the state queen's origin. A threatened approach may be
preceded by a capture of a threatening queen with an existing eligible guardian,
provided that capture removes every register-queen attack on the approach.
Current legality, original identity and invariant checks still apply. Exposed
register captures and king captures remain earlier. If no such guardian capture exists, including two
independent surviving threats, the existing quiet fallback remains; this narrow
rule is not a general guarantee against all artificial HALT attacks.

This remains an interactive fallback for hypothetical exterior queen arrivals;
register queens are absent from the ordinary local-interior deviation model.
Their separate combination audit follows outside attacks and newly enabled
local pawns under the same capture priorities; see [register-queen testing](register-queen-audit.md).
The manuscript assumes those queens cannot approach HALT in the assembled
construction. Concrete HALT regression fixtures check the capture priorities
and distinguish a release endpoint from the subsequent king-capture game.

The ordinary construction has one Black king; physical king-capture eligibility
does not depend on that king's original identity.
Multiple live authored exception targets are ordered by world Y then X; joined
finite policies retain their compiled exception order.

There is one live-viewer deferral before the ordinary moved-piece response. A recorded first quiet push by
an original gate-guard pawn may be left alone when the surrounding original gate
is intact, its bishop remains on an authored phase square, and no earlier
capture, deployment or displacement invalidates that classification. Its purpose
is to weaken the bishop's defense for the arriving state queen. The exact
source/destination pairs are the `guards` records in
[black-deviation-obligations.js](../dist/black-deviation-obligations.js).
This does not defer permitted exposed register captures, king captures or authored `(13,24)` / `(35,79)` / `(35,78)` captures. The standard finite
audit still tries its guardian reply and uses this obligation to classify a
surviving pawn; a changed gate is not thereby certified safe.

The standard deviation audit uses the local-piece portions of this policy,
including HALT's quiet approach. Register queens are instead handled by the
separate relevant-attack combination audit.
The queen-release audit, sandbox and live continuation add
the [release policy](#release-continuation-order) when needed. Before release is
active, a successful prescribed capture takes priority. The exposed-register
rule remains immediate on defended/vulnerable targets, even if a defender
occupies the state queen's next route square. During an active release,
king captures, exposed-register captures, captures by a White queen, and authored
`(13,24)` / `(35,79)` / `(35,78)` captures remain immediate. An ordinary non-queen guardian capture is passed to
the release chooser so a ready queen endpoint can take priority over it.

## Guardian order

Exposed squares use a separate ordered five-defender chain chosen by total
Manhattan distance. Its defenders use physical chess attacks, including pieces
excluded from ordinary guardian ranks. Prior defenders are removed in sequence;
all captures are onto the same exposed square. Five safe captures classify a
target as **defended** in the original component. With fewer geometric defenders, a sequence that can use
all of them safely is **vulnerable**. If immobility checks shorten the available
geometric sequence and no full safe alternative exists, it is **unsafe**. This
last rule also applies when fewer than five geometric defenders existed.
Each safe capture preserves original Black non-pawn immobility immediately
and after a relevant local blocker reply, including a pawn vacating a bishop's
or rook's blocking square. Unsafe prefixes are diagnostics, not assigned captures.
The live responder validates actual occupancy and moves before any permitted
capture. These original categories do not change merely because a defender
moves or is captured. Four remaining defenders are not a new failure. The
current multi-capture chain is informative, including when its later moves
would be unsafe; only the safety of an actual proposed capture can reject that
candidate. If all actual captures are unsafe, leave the queen uncaptured.
A static exposure label never invents a defender removed by earlier attacks.
The ordered exposed response uses the current White occupant of each original
designated square, including replacements, before trying other safe capturers.
This square-based rule is separate from ordinary guardian identities below.
If no physical capturer remains,
White tries another required capture; the finite register-queen audit otherwise
waits explicitly and continues Black's attack, while a live release may remain
unsupported. An available mandatory authored capture cannot be dismissed as a
wait. Rejected unsafe capture proposals retain their diagnostic reason. See
[exposed squares](exposed-squares.md).

The complete live classification is limited to targets within a component and
its one-square halo. Every proposed White capture of a Black queen additionally
passes the world move-level safeguard: it may neither free an original immobile
non-pawn immediately nor enable a Black pawn reply that does so. That safeguard
also checks distant targets and neighboring components, including ordinary and
injected release captures. It does not classify every distant target's complete
five-defender sequence. The GUI labels squares beyond its inventory as
unclassified, not as safe or not exposed. Original unsafe designations within
the inventory remain binding; see [exposure scope](exposed-squares.md).

For an ordinary target, use the first legal, enabled, surviving original guardian in
this order. Within a piece kind, sort by its **original** Y coordinate, then X.
Joined fixtures and the live viewer use translated world coordinates for this
comparison. Movement does not change a guardian's rank.

| Rank | White piece | Capture geometry |
| --- | --- | --- |
| 1 | Wall queen | Rank, file and diagonal rays. |
| 2 | Pawn | One square diagonally forward: `(x-1,y+1)` or `(x+1,y+1)`. |
| 3 | Rook | Rank and file rays. |
| 4 | Bishop | Diagonal rays. |
| 5 | Knight | The eight knight jumps. |
| 6 | King | The eight adjacent squares. |

Sliding rays stop at actual blockers; capture legality is not clipped to the
component rectangle. Guardians can recapture after displacement and outside
their original component. Captured identities stay captured: a same-kind
replacement on the old square does not inherit the original guardian's role.

The mobile state queen is excluded from these six ordinary ranks. The live viewer also
excludes the original outside clock pawn. Explicitly stationary pawns never
make ordinary guardian captures, and the release planner never moves them.
The higher-priority exposed-register rule uses safe physical capturers; the
terminal king-capture rule uses every legal physical capturer without a safety veto.
These pieces remain
occupied blocking squares with their normal physical chess attacks. See the
[exact exclusions](white-guardian-exceptions.md#fixed-piece-and-square-rules).

An original authored gate bishop may be captured only when no Black piece
defends the capturing White piece **after** that proposed capture. Vacating the
White source can uncover a defender, so checking the position before capture
is insufficient. The target-square exception at `(13,24)` overrides this
defended-bishop restriction. Other Black bishops do not acquire gate identity
merely by occupying a former gate square. The tracked state queen must also
leave a Black pawn alone if an original mobile gate bishop defends that pawn
after the proposed capture. Other White guardians can capture the pawn if
their own rules permit it.

Black defense does not prohibit captures in general. The post-capture defender
test above belongs specifically to original gate bishops. For other targets,
ordinary guardian eligibility, actual legality, applicable immobility checks
and the separate queen-target rules determine the response. A legal move that
has no programmed ordinary response is not automatically a forbidden move.

## Capture restriction diagnostics

Turn on **White capture restrictions** in the Black sandbox, Black deviation
review or White guardian inspector. Each orange dashed square forbids White to capture any
Black occupant except the king. The mark stays when the square is empty,
when another piece occupies it and when a new arrangement moves the original
defenders. A quiet move onto the square still uses the ordinary movement rules.

The map comes from the original construction. For each originally immobile
Black non-pawn that must stay immobile, mark its blocked first steps (a
knight's landing squares for a knight). Replacing one of those Black blockers
with a White capturer would give the trapped piece a legal capture. When the
blocker is a Black pawn, follow its file toward lower ranks to the first gap
or other piece. Mark both diagonal capture destinations of every pawn in that
uninterrupted file. If any of them recaptures a White arrival, the next pawn
can push into its vacated square, and so on until the original blocking pawn
can push. The file length sets the depth. A captured trapped piece cannot
serve as its own witness.

**HALT is exempt from the extra pawn-push restrictions.** Its original
blockades still forbid a White capture that directly frees a protected piece
or offers the blocking pawn an immediate recapture. In HALT Top,
`(25,15)` and `(25,16)` remain available to the earlier capture rules.
The exception follows the protected piece's original component across joins.
The original HALT king and rook keep their authored shuttles.

In JZ the five Black pawns at `(77,45)` through `(77,49)` hold bishops and
rooks in place. White capturing on any of those squares breaks the blockade
immediately. A White capture one file farther right, at `(78,44)` through
`(78,48)`, lets the pawn one file left and one rank up recapture. For example,
after a capture on `(78,44)`, `(77,45) × (78,44)` frees the bishop at
`(76,46)`.

| Component | Restricted square | Black continuation after a White capture there |
| --- | --- | --- |
| INC State Top | `(18,34)` | The pawn on `(17,35)` recaptures on `(18,34)`. The pawn on `(17,36)` pushes to `(17,35)`, freeing the bishop on `(16,35)`. |
| BLACK Input | `(39,42)` | The pawn on `(38,43)` recaptures on `(39,42)`. The pawn on `(38,44)` pushes to `(38,43)`, freeing the bishop on `(37,43)`. |
| JZ | `(44,45)` | The pawn on `(43,46)` recaptures. The pawns on file 43 at ranks 47, 48 and 49 can then each push one square in order, freeing the bishop on `(42,50)`. |

Each mark needs only the target, the original blocker and the protected piece.
The inspector reconstructs the sequence from these coordinates when a square
is selected. The same rule uses original world coordinates across component joins.

On unmarked squares White still checks the actual move. Vacating the White
origin can uncover a gate defender or let a blocking pawn advance. Which
guardian moved matters in those cases. For example, in JZ a White pawn
capturing on `(34,49)` from `(33,48)` opens a Black pawn push into
`(33,48)`. Taking the same target from `(35,48)` leaves that square
blocked. If Black then recaptures on `(34,49)` from `(35,50)`, White's
queen on `(36,47)` can take that pawn. The destination alone would give
the wrong answer. The original green, red and purple
exposed-square classifications separately govern captures of register queens.

## Release continuation order

The release objective is the first actual move of an original non-state White
queen. The planner proposes White moves; the audit separately explores Black's
responses. A proposed sequence or a quiet state-queen move alone is not success.

After the immediate captures above, the chooser takes the first supported row:

| Order | Candidate or response |
| --- | --- |
| 1 | Safely capture an original unguarded gate bishop with the state queen. Before detouring to a different bishop, first take the safe prescribed original-guardian recapture of Black's just-moved bishop, if supplied during an active release. In JZ, also prefer the prescribed original White bishop's recapture of the same pawn-taking gate bishop when it opens a checked wall-queen endpoint and passes the guardian safety check. Otherwise prefer a checked capture-and-return continuation for the state queen; take her safe bishop capture even if its later continuation still needs replanning. |
| 2 | Move an original non-state queen onto an empty square vacated by an original non-queen White guardian. This is the endpoint. |
| 3 | Play the supplied ordinary non-queen guardian capture during an active release, if it passes the release checks and no immediate local Black reply can free an originally immobile Black non-pawn. |
| 4 | If the active suffix has more than two White moves remaining and the configured White-move budget allows at least two, try a checked two-move shortcut: move an original pawn, rook, bishop or knight into a square vacated earlier in the current line, then move the queen it releases. Kings and stationary actors are excluded. |
| 5 | Continue the next saved move, rechecking legality, identity and defense of cleared squares. Replan that clearance if its defense changed; otherwise try the return from a pending bishop-capture detour. |
| 6 | If the state queen was captured during an active release, try the remaining guardian clearance from the actual recorded vacancies. Stop if unsupported; do not assign her identity to another queen. |
| 7 | Try new release openings in the ranked order below. |
| 8 | Take a safe authored main-line move. If the route exits the supplied component, report missing adjoining geometry. |
| 9 | For an active release, try a safe state-queen evasion followed by a validated suffix, then recovery from the actual guardian-clearance history. |
| 10 | Try an authored state-queen move with a verified guardian recapture and candidate release continuation for every current immediate local capture of that queen. |
| 11 | Request an explicit authored WHITE-input choice when applicable. Preserve concrete invariant, guardian-safety, missing-endpoint-context and rejected-authored-move diagnostics. |
| 12 | As a final recovery in JZ only, an active unfinished bishop detour at `(48,55)` may leave both authored branches open. If all earlier responses and concrete safety/context diagnostics are exhausted, choose a branch with a complete checked critical-gate-pawn clearance candidate. This does not choose a normal machine input. Otherwise report the remaining unsupported response or planning limit. |

Every saved move is checked again after Black's actual reply. The two-move
shortcut supplies a candidate, not permission to skip Black's intervening turn.
Both ordinary guardian-capture branches also inspect every finite local Black
reply after the proposed capture, including actors in other interiors and
register queens. They decline a capture if one such reply makes an originally
immobile Black non-pawn mobile or moves that actor. White then tries the
remaining release candidates. An abstract Black pass leaves the already checked
post-capture position unchanged. This is a one-reply precaution in White's
selection policy; the audit still considers every applicable Black reply.
If no supported alternative remains, the live responder and sandbox stop with
the rejected capture recorded. They do not reinstate it or invent a White wait.
The proposed capture and the hypothetical Black reply are unplayed diagnostics,
not an actual invariant violation.

The bishop recapture preference prevents a Transition Exit invader from escaping
while White captures the other gate bishop: after `B(15,13)×P(13,15)`, White
plays the original `B(14,16)×B(13,15)` before a state-queen detour to `(30,12)`.
The White bishop then blocks the Black pawn on `(13,16)`. The same rule applies
to the mirrored gate and to the exit with a WHITE-input corridor; it is an
identity-checked response rule, not a square-specific confinement exemption.
In JZ's retained failure, Black plays `B(57,50)×P(59,48)`. White now uses
the prescribed `B(60,47)×B(59,48)` instead of the state queen's capture and
return. The bishop keeps Black's pawn on `(59,49)` blocked, while vacating
`(60,47)` for an original wall queen. From that exact repaired prefix, all
60 legal full-board Black replies, including a pass, preserve the criteria
and allow an actual queen endpoint on White's next turn. The rule is limited
to JZ and checks the original guardian, same target, pawn-taking last move,
new endpoint and immediate Black-reply safety; it does not exempt any actor
from confinement.

For step 2, empty vacancy keys are considered in string order, then eligible
queens by current Y and X. The queen must retain an original wall-queen identity;
pre-existing exterior mobility is not evidence that it was newly freed.

The shared planning wrapper starts at the configured budget (normally 64
positions), then retries unresolved concrete openings at 256, 1024 and 4096.
It does not resolve missing geometry or choose a WHITE input by increasing the
budget. The live viewer can retain its original non-queen guardian capture if
the local continuation is merely unsupported; invariant failures and unsafe
guardian proposals are not bypassed. The finite release audit and sandbox use
the returned release response directly.

## Release candidates

New openings are ordered by this table, then target Y and X. Their exact named
routes are in [release squares](white-guardian-exceptions.md#named-release-routes).

| Rank | Opening |
| --- | --- |
| 1 | Critical gate pawn matching the translated or reflected pawn-staircase pattern. |
| 2 | Critical Pipe-L or Pipe-R crossing route. |
| 3 | JZ critical-register-pawn route, or BLACK-input critical pawn/queen route. |
| 4 | Another locally capturable Black bishop or queen whose removal admits a complete clearance candidate. |
| 5 | A Black blockade pawn adjacent to a White piece, again requiring a complete clearance candidate. |

Within a clearance search, a safe non-state queen move into a newly cleared
originally occupied square takes priority. Otherwise try waiting/displaced
non-state pieces: pawns before rooks, bishops and knights. Kings and stationary
pawns are excluded. Only when none of these moves exists does the planner try
further state-queen captures or useful repositioning. It searches the opening's
local pocket (Chebyshev distance at most 16), extended by distance 4 around
cleared squares. Distance here is `max(|dx|,|dy|)`. Candidates prefer shorter
White sequences; equal lengths prefer the larger value of
`4 × moved guardians + cleared squares`. This is a bounded candidate generator, not an
exhaustive search over every possible White strategy.

The precise within-position clearance scores are: wall-queen endpoint 1000;
waiting pawn 50; waiting rook/bishop/knight 20. Those moves are considered before
state-queen options. Within the latter, a quiet reposition that opens a waiting
White move scores 100, a capture directly above a White pawn 80, another capture
35, and other useful repositioning 0. Equal scores use target Y, target X,
source Y, source X, then piece name. The two-move shortcut separately prefers
shorter guardian movement, then the same coordinate ordering.

In `diagonal_turn_r` and `diagonal_merger_r`, a supplied clearance sidestep
from `(24,10)` to `(22,12)` is replaced by `(24,10)` to `(26,12)` only when
the entire remaining candidate still passes the move, blockade-defense and
endpoint checks. This keeps the captured pawn's square guarded from the incoming
diagonal and avoids the gate bishop's attack during clearance. It is a specific
move preference with a checked suffix; Black's intervening replies remain in
the audit.

## Checks and scope

| Check | Live automatic White | Finite audits and sandbox |
| --- | --- | --- |
| Static blockade destination for a nonterminal capture | Enforced. | Enforced for programmed White moves. |
| State queen capturing a pawn defended by an original mobile gate bishop | Forbidden. | Forbidden. |
| Original Black non-pawn immobility and identity | Enforced for nonterminal responses; cannot veto a legal king capture. | Enforced at setup and on actual nonterminal play; an already observed Black-ply failure survives a later king capture. |
| Defended original gate-bishop capture restriction, with `(13,24)` exception | Enforced. | Enforced. |
| HALT king pair and original rook pair | Enforced; exact pairs below. | Enforced; exact pairs below. |
| Actual local Black arrival on blue entrance squares | Not a general live-viewer restriction. | Non-pawns fail immediately except the original Crossing rook and Bishop Lock bishop. Pawns of all four pipe variants and BLACK-input pawns on `(35,78)` are blue-exempt; original BLACK-input pawn `(35,80)` is additionally exempt on `(35,79)`. Other pawn arrivals require immediate White capture. |
| Actual local Black move onto/beyond its original component edge | Not a general live-viewer restriction. | Non-pawns fail at any edge; pawns fail only at top/bottom, with lateral arrivals allowed. Untouched original edge occupants are allowed. |
| Local Black move from its original interior to another interior | Not a general live-viewer restriction. | Any legal cross-area destination fails whenever Black moves next, including Black-to-move setups, even before it is played. Actual crossings and occupancy are checked after every ply, including actors omitted from a projected reply inventory. White may remove an off-turn threat before Black's next move. |

The exact HALT rules and their original identities are in the
[exception table](white-guardian-exceptions.md#fixed-piece-and-square-rules).
Register queens are exempt from these three ordinary local-actor criteria.
The separate register-queen audit instead rejects any actual queen interior
arrival before recapture; its strict original-nonpawn and pawn-bottom criteria
have no HALT exception. Pipe crossings have no interiors or Black non-pawns,
so queen traversal there is permitted while enabled-pawn containment remains.
Its trusted radius-15 continuation reduction is an audit scope rule, not a
capture-policy exception. It checks the actual queen turn and White response
before excluding a distant continuation, retains capturer-origin/blocker
dependencies, and leaves eligible pawns and passes unrestricted. Reported
closure is within that declared model and its finite resource/exterior bounds.
The register search expands relevant component attacks and marks a branch
safe at 26 checked half-moves under the author's horizon rule. This limit does
not terminate White's live play or a local queen-release continuation.
Original
component ownership and blue exemptions persist in joined fixtures; replacements
do not inherit them. The two exempt non-pawns still have all-edge restrictions,
and blue-exempt pipe pawns still have top/bottom restrictions. White waiting or supplying no
reply does not satisfy a required immediate pawn/king capture.

Release **candidate safety** is deliberately more conservative than these
actual-arrival tests. It rejects an exposed state queen before the endpoint,
and candidate positions giving a local Black bishop, rook or knight an entrance
target or an unsupported exterior move, while honoring the named original-actor
blue exemptions. Thus a legal candidate can remain
unsupported or require context although no actual blue/edge violation occurred.
The audits do not turn these hypothetical targets into played counterexamples.
At a non-state-queen endpoint, a later capture of the state queen is deferred;
the other candidate and actual-position checks still apply.

## Guardian inspector

Open the [White guardian inspector](../dist/white-guardian-review.html) after
`npm run web`. Select a component, arrangement and target to see the ordered
guardians and their current blockers. Joined arrangements retain each piece's
component source and translated exception coordinates.

| View | Meaning |
| --- | --- |
| Exposed defense | Original geometry: green means five safe successive defenders, red fewer geometric defenders all safely usable, purple unsafe and never a Black-queen capture target. Select a target for its original definition and current remaining defenders; a reduced count is not a new failure. Unsafe targets show the rejected-capture diagnostic. Select a White piece for its exposed-target assignments. |
| White capture restrictions | Orange dashed outlines on fixed destinations where a nonterminal White capture allows a trapped Black piece to move, immediately or through a pawn recapture and successive pushes. Includes empty squares. |
| Current | Immediate geometric defense, stopping at the first blocker. |
| Wall support | Direct defense in green and reserve support in blue, looking through friendly blockers to the first Black piece. The listed blockers must disappear before reserve support becomes a legal response. |
| Potential | Geometry with all blockers ignored; not a claim that those blockers can be removed. |
| Excluded actors | State queens and stationary pawns, with the reason they are not ordinary capture guardians. Physical exposed-register captures and terminal king captures have separate eligibility. |

The inspector is read-only. Its finite overlay is a drawing limit, not a limit
on actual guardian rays or a proof about every reachable position.
The BLACK-input examples `(39,42)`, `(38,41)`, `(35,49)` and `(31,43)` are,
respectively, unsafe, defended, vulnerable and not exposed. Panning and zooming
reuse cached maps; changing the selected arrangement updates defender availability
without removing the original unsafe prohibition.

## Validation

The executable capture order is in [white-strategy.js](../dist/white-strategy.js);
the release order is in [white-queen-release.js](../dist/white-queen-release.js)
and its [shared budget wrapper](../dist/white-queen-release-response.js).
`npm run web:white-strategy` validates derived roles against current templates.

Focused regressions cover [guardian order and identity](../test/white-strategy.js),
[exact square exceptions](../test/white-guardian-exceptions.js),
[release routes and interruptions](../test/white-queen-release.js),
[short guardian clearance](../test/guardian-clearance-shortcut.js),
[diagonal clearance sidesteps](../test/diagonal-release-sidestep.js),
[original invariants](../test/release-invariants.js),
[live invariants](../test/white-world-invariants.js), and
[actual blue/edge audit behavior](../test/black-confinement-audits.js).
Passing these implementation tests and bounded audits does not prove the full
assembled machine's winning strategy or the later queen-army route.
