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
A White piece directly below a Black pawn must keep blocking its push if
that push would free a surviving, originally blockaded Black non-pawn.
Choose the next eligible capturer. In central JZ, after the White rook on
`(49,42)` recaptures a bishop, Black can push a different pawn to
`(53,42)`. White takes it with the rook on `(53,41)`, keeping the Black
pawn on `(49,43)` in front of the bishop on `(48,44)`. This condition
depends on the capturer's occupied square. The orange overlay continues
to mark fixed capture destinations.
In live play the release responder can play the first move of an original
White queen other than the tracked state queen. The queen-release audit also
recognizes the preceding ply if it gives a blockaded queen a legal destination.
From the next White turn after an actual non-state queen move, the assembled
responder checks the priorities below before choosing a [victory march move](victory-march.md).

The capture dispatcher uses this order. It skips an unavailable capture and
tries the next eligible guardian or target.

The finite reviewer checks the current board for Black register queens on
every White turn. A register present in the selected setup can already occupy
a defended or vulnerable square. Its capture takes priority after a pass or
an unrelated Black move, including when that move creates a local pawn obligation.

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
| 1 | Immediately capture a Black register queen on a defended or vulnerable exposed square when a safe actual capture is available. Use the current White occupants of the designated squares in order, then the safe physical alternatives. During a march recapture for a fallen non-state queen, try the queens in that order before other pieces. Keep the original unsafe-square exclusions throughout. |
| 2 | Apply authored capture targets: a Black bishop or pawn on local `(13,24)` in any transition entrance, even if defended; or any Black pawn on either BLACK-input `(35,79)` or `(35,78)`. Check both pawn targets even when Black's latest move was elsewhere. |
| 3 | In HALT, protect the available `(24,16)` to `(25,15)` approach with an existing guardian capture when the narrow threat rule below applies; otherwise play that authored quiet approach. |
| 4 | Capture Black's last moved piece with its prescribed guardian. Supported ordinary targets are Black queens, rooks, bishops and pawns. A moved Black knight has no generic target rule here; a king is handled by the terminal rule above. |

During the march the state queen retains her permitted gate-bishop capture.
White checks for it after the higher-priority captures on every turn, including
when Black moves elsewhere. The first occupied square on each of the state
queen's eight rays covers every bishop she can physically take.
On a threatened escape White can test the moved actor's square directly.
The usual original-identity, defended-bishop and blockade checks apply.
[Four-state entrance replay](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four&game=four-state-machine/transitions/transition_entrance_r.txt@308,54/interior-1&case=four-state-entrance-bishop)

During the assembled victory march, White also checks every surviving register
queen before playing a quiet HALT approach or advancing a wall or escort.
An eligible original guardian or the tracked state queen can take a register
that stayed on its square while Black played elsewhere. A second register
guarding that square does not prevent the capture. A travelling queen can
leave her partner's guard to take a register, even if Black can capture
one of them in reply. The actual move must preserve the blockade and
confinement and obey the original capture restrictions.
[Victory march](victory-march.md#black-blocks-or-captures-an-escort)

On an active march turn beginning at 92 or more quiet halfmoves, White takes
a king first and a permitted original register before any other capture or
pawn move. An immediate confinement obligation still limits the permitted
targets. If the ordinary programmed move would already reset the clock, White
keeps it after checking these priorities and the safety of all White kings.
[Reset rule and reserve pawns](victory-march.md#clock-reserves-after-a-wall-opens)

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
[black-deviation-obligations.js](../src/analysis/components/black-deviation-obligations.js).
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

An exposed target needs five successive White defenders plus one for each
Black pawn attacking it in the original position. One pawn requires six
defenders and two require seven. Each defender uses a
physical chess attack, including pieces excluded from ordinary guardian ranks.
All captures land on the same square and remove the previous defender. The
safe sequence with the lowest total Manhattan distance that meets the target's
requirement classifies it as **defended**. With fewer geometric defenders, a sequence that can use
all of them safely is **vulnerable**. If immobility checks shorten the available
geometric sequence and no full safe alternative exists, it is **unsafe**. This
last rule also applies when the geometric chain was already short.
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
During the march, when an original register takes a non-state White queen,
safe queen recaptures have priority for as long as that register remains on
the capture square. White retains the designated square order
within the queen and other-piece groups. A pawn can take when every queen
is blocked or unsafe. [March exchanges](victory-march.md#black-blocks-or-captures-an-escort)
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
defender sequence. The GUI labels squares beyond its inventory as
unclassified, not as safe or not exposed. Original unsafe designations within
the inventory remain binding; see [exposure scope](exposed-squares.md).

For an ordinary target, use the first legal, enabled, surviving original guardian in
this order. Within a piece kind, sort by its **original** Y coordinate, then X.
Joined fixtures and the live viewer use translated world coordinates for this
comparison. Movement does not change a guardian's rank.

For a pawn on a repeated pipe, the viewer recovers the original pipe tile
using the same finite ray and component masks as the board. A pawn can
therefore guard across a join even after moving. An inserted pawn on a
masked tile gains no guardian role. On the unclocked four-state machine,
the pawn at `(227,-1986)` can take a register on `(226,-1985)` immediately
below a crossing, subject to the usual capture restrictions.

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

When two original mobile Black gate bishops already guard each other, an
eligible White guardian can take either on an unrestricted square. White's
state queen must still respect their mutual defense. Any additional Black
defender, including a third original mobile gate bishop or a defender
uncovered by the departing White piece,
still prevents a gate-bishop capture. At the authored transition entrance
`(13,24)` the authored exception allows a defended capture. The state queen
still cannot take a member of a mutually guarding pair there. When a Black bishop takes
a White pawn, an available safe original wall guardian recaptures immediately.
If the first candidate's departure would allow a Black pawn to free an
originally trapped piece, White checks the next guardian on that square.
The tracked state queen must also
leave a Black pawn alone if an original mobile gate bishop defends that pawn
after the proposed capture. Other White guardians can capture the pawn if
their own rules permit it. On JZ `(52,43)` White may capture any Black occupant.
This includes a state-queen capture of a gate bishop defended by a pawn, another
gate bishop, or both. The exception permits an eligible capture when the position
offers it. It creates no standing capture obligation after a pass.

At the end of an assembled march, the clock gate directly below the breached
HALT lock permits a two-queen exchange. After a critical-pawn capture has
released a native helper, she may take the original gate bishop on either
square of the marked rank defended by its original guard pawn. The upper
pawn on `(13,27)` guards `(12,26)` and `(14,26)`. The lower pawn on
`(9,15)` guards `(10,14)` and `(8,14)`. The responder
checks the position after the sacrifice, the actual pawn recapture, and the
other free queen's safe capture of that pawn. Fixed capture restrictions and
Black confinement apply throughout. [Final HALT route](victory-march.md#from-a-vacancy-to-halt)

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

The live planner seeks an actual move of an original non-state White queen.
The release audit explores Black's replies and can finish earlier if an actual
change in occupancy gives a previously blockaded queen a legal destination.
A proposed sequence alone is insufficient.

In the WHITE-input entrances, the safe capture at **4** and the author's
six following moves take precedence over generic clearance. A permitted
gate-bishop capture interrupts the route. The prescribed rook move opens
`(27,30)` for the original wall queen immediately below it.
[Figure 22 moves and interference](white-guardian-exceptions.md#named-release-routes)

After the immediate captures above, the general release chooser uses this order.

| Order | Candidate or response |
| --- | --- |
| 1 | When a Black bishop has taken a White pawn, recapture with the first eligible and safe original wall guardian. This also applies when a release has just begun and when the recapture leaves a White queen blockaded. If no such response is due, the state queen may take an unguarded original gate bishop. She may also take a defended bishop on JZ (52,43). An original guardian's recapture of Black's last bishop move has priority over a queen detour to a different bishop. |
| 2 | Move an original non-state queen onto an empty square vacated by an original non-queen White guardian. This is the endpoint. |
| 3 | Play the supplied ordinary non-queen guardian capture during an active release, if it passes the release checks and no immediate local Black reply can free an originally immobile Black non-pawn. |
| 4 | If the active suffix has more than two White moves remaining and the configured White-move budget allows at least two, try a checked two-move shortcut: move an original pawn, rook, bishop or knight into a square vacated earlier in the current line, then move the queen it releases. Kings and stationary actors are excluded. |
| 5 | Resume the next saved move if the piece, destination, capture and defense of the cleared squares fit the current board. Following a bishop capture, the state queen can rejoin the next waypoint directly when safe. If a wall pawn already left its square to make a capture, skip its prescribed push when the next wall piece can enter the vacancy and the remaining moves safely free the original queen. |
| 6 | If Black captured the state queen, check the actual vacancy for a liberated original queen or a two-move guardian clearance. |
| 7 | Match a named opening or a recorded clearance in component coordinates. Prefer a complete short route among interchangeable blockade captures. Check the next move against the actual position. |
| 8 | Try the safe authored main line. At an exit the next move can need adjoining geometry. |
| 9 | Check the remaining guardian clearance. In diagonal turns and mergers, a bishop detour can vacate (24,10) on the right or (20,10) on the left. The pawn immediately below it starts the recorded file clearance. |
| 10 | For an authored offer of the state queen, verify the required guardian recapture and release continuation against each immediate local attacker. |
| 11 | Request an explicit authored WHITE-input choice when applicable. Retain the actual missing context, invariant or guardian-safety diagnosis. |
| 12 | Before the central JZ capture on `(54,49)`, a bishop detour can leave the queen on rank 55 after both Black guard pawns advance. Take the advanced guard pawn and use the diagonal it opens toward the side-gate pawn on `(37,52)` or `(65,52)` when the recorded clearance fits. |
| 13 | In an ordinary gate, a Black pawn can interpose on the state queen's return after a bishop capture. Start the remaining pawn clearance immediately if it safely opens the original wall. Otherwise, take the interposed pawn and continue to the next named pawn or wall move. If a bishop attacks the state queen on the critical square and prevents the ordinary sidestep, she may vacate it via her approach square. |
| 14 | A Black pawn can obstruct either final BLACK-input gate, including after the state queen takes a bishop partway across. On the crossing from `(31,33)`, take the intervening pawn on `(22,33)`, continue to `(13,33)` and open the wall on file 18. On the crossing from `(13,17)`, take the pawn on `(18,17)`, continue to `(23,17)` and begin the next clearance with Q×`(20,14)`. |

Every saved move is checked again after Black's actual reply. A distant
register can guard a proposed state-queen landing from outside the local
view. When the assembled position rules out the landing, White tries
the remaining permitted moves in priority order. The rejection applies
only to that board. On Universal, a register 32,080 ranks away guarded
the return after a bishop capture in a bottom-to-top gate.

In INC State
Middle, after `Q(154,17)×P(151,14)` and `B(146,17)–(149,14)`, White takes
the bishop on `(149,14)`. The queen can then reach the manuscript's next
square, `(152,14)`, directly. If the bishop instead landed on `(150,13)`,
the queen needs the return via `(151,14)` to reach that same square. A saved
version-1 plan at this decision uses its recorded bishop capture, the proposed
return and the current board to make the same check.

In the transition entrance, a bishop on `(11,26)` can attack the state queen
on `(10,25)` after she has taken two blockade pawns. White can evade to
`(11,24)` and keep the clearance already opened on file 12. Advancing the
pawns from `(12,24)` and `(12,23)` in turn opens the original queen on
`(11,22)`. Each advance still depends on Black's intervening move.

For a proposed guardian capture, identify Black actors physically blocking an
originally immobile Black non-pawn, including blockers in other interiors or
register queens. Check every finite move of those blockers. They decline a capture if one such reply makes an originally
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

The viewer, sandbox and release audit use the same physical move selector.
It looks up routes in component coordinates, checks occupancy and applies
capture priorities and safety to the proposed move. If no rule applies,
it returns that result on the current turn. Missing geometry and WHITE input
have their own messages. The live viewer can retain its original non-queen guardian capture if
the local continuation is merely unsupported; invariant failures and unsafe
guardian proposals are not bypassed. The finite release audit and sandbox use
the returned release response directly.

## Release candidates

New openings use the following priorities. Target Y and X break ties.
The named routes are listed in the [release squares](white-guardian-exceptions.md#named-release-routes).

| Rank | Opening |
| --- | --- |
| 1 | The author's central JZ route. Capturing the pawn on `(54,49)` commits White to the pawn on `(55,43)` and the file-55 wall. |
| 2 | Critical gate pawn matching the translated or reflected pawn-staircase pattern. |
| 3 | Critical Pipe-L or Pipe-R crossing route. |
| 4 | JZ critical-register-pawn route, BLACK-input critical pawn/queen route, or the unguarded r23/x27 arm of the fifty-move gate fork from square **2**. |
| 5 | Another locally capturable Black bishop or queen whose removal admits a complete clearance candidate. |
| 6 | A Black blockade pawn adjacent to a White piece, again requiring a complete clearance candidate. |

White first looks for a safe move by a wall queen. Moving a blocker can also
give a previously trapped queen a move immediately, even if its destination
was outside the planned sequence of vacancies. Otherwise White looks for a
waiting pawn, rook, bishop or knight that can use a cleared square. If the
state queen occupies the square that an unmoved piece needs, she can move
aside or capture the next blocker while an already-displaced pawn still has
space to advance.

The rule selector indexes recorded physical moves by component, piece, origin
and destination. A sparse overlay checks which fixed sequences fit the current
occupancy. After each Black move, White rechecks the actual next step, immediate
capture priorities, protection of cleared squares and confinement. An
interrupted line can finish faster when a wall queen already has a move or a
guardian can vacate the last blocker. The offline route-generation tool retains
the bounded search used to derive the compact rule book.
[Route generation](../tools/catalog/compile-white-release-routes.js)

After the JZ state queen takes the unguarded pawn on `(54,49)`, White uses
`(55,49) → (58,46) → (55,43) → (56,44)`. On the original board she can take
the pawn on `(55,43)` directly from `(55,49)`. An undefended gate bishop may
be captured en route. If Black interposes on `(55,48)` after the queen has
reached `(55,49)`, White can take the bishop and continue directly down the
file from `(55,48)`. White rechecks the remaining waypoints after each Black
reply. If Black blocks every permitted continuation, the viewer reports that
White has no programmed response. It identifies the JZ placement from the
state queen's actual capture, including a manually played capture. Undoing
that move removes the commitment. Higher-priority capture obligations still
apply. Once the state queen reaches `(56,44)`, the clearance advances the pawn
from `(55,42)` to `(55,43)`.
A rank-41 bishop or rook can enter the vacated square, opening a rank-40
queen. The direct line reaches liberation on White's sixth turn against passes.
In the separate left-gate release, before any central commitment, the pawn can clear `(36,50)` without advancing
beyond `(36,51)`. The state queen and the pieces behind the blockade can then
open the queen on `(36,47)`. The planner applies this clearance rule across
components. It checks every proposed move for cross-interior targets before
playing it. See the [manuscript examples](manuscript.md#how-white-opens-a-queen-wall).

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
| State queen capturing a pawn defended by an original mobile gate bishop | Allowed on JZ `(52,43)` only. | Same. |
| Original Black non-pawn immobility and identity | Enforced for nonterminal responses; cannot veto a legal king capture. | Enforced at setup and on actual nonterminal play; an already observed Black-ply failure survives a later king capture. |
| Defended original gate-bishop capture restriction | Enforced with the transition entrance `(13,24)` and JZ `(52,43)` exceptions above. During the final assembled HALT-clock traversal, the locally released queen may take its closed bishop with a physically verified pawn exchange. | The local audits apply the transition-entrance and JZ exceptions. The assembled HALT-clock regressions also reconstruct the exchange on manual physical plies. |
| HALT king pair and original rook pair | Enforced; exact pairs below. | Enforced; exact pairs below. |
| Actual local Black arrival on blue entrance squares | Not a general live-viewer restriction. | Non-pawns fail immediately except the original Crossing rook and Bishop Lock bishop. Pawns of all four pipe variants and BLACK-input pawns on `(35,78)` are blue-exempt; original BLACK-input pawn `(35,80)` is additionally exempt on `(35,79)`. Other pawn arrivals require immediate White capture. |
| Actual local Black move onto/beyond its original component edge | Not a general live-viewer restriction. | Non-pawns fail at any edge; pawns fail only at top/bottom, with lateral arrivals allowed. Untouched original edge occupants are allowed. |
| Local Black move from its original interior to another interior | The programmed release rejects a White move that offers such a destination and tries another supported continuation. It uses original actors and the supplied joined geometry. | Any legal cross-area destination fails whenever Black moves next, including Black-to-move setups, even before it is played. Actual crossings and occupancy are checked after every ply, including actors omitted from a projected reply inventory. White may remove an off-turn threat before Black's next move. |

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

Open the [White guardian inspector](https://mjtb49.github.io/ChessMinskyWebsite/white-guardian-review.html) after
`npm run web`. Select a component, arrangement and target to see the ordered
guardians and their current blockers. Joined arrangements retain each piece's
component source and translated exception coordinates.

| View | Meaning |
| --- | --- |
| Exposed defense | Green requires five, six or seven safe successive defenders when zero, one or two Black pawns initially attack the square, respectively. Red has fewer geometric defenders, all safely usable. Purple marks an unsafe target where White must leave a Black queen. Select a target to see its original definition, current remaining defenders or rejected-capture diagnostic. Select a White piece for its exposed-target assignments. |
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

The executable capture order is in [white-strategy.js](../src/strategy/white/white-strategy.js);
the release order is in [white-queen-release.js](../src/strategy/release/white-queen-release.js)
and its [shared budget wrapper](../src/strategy/release/white-queen-release-response.js).
`npm run web:white-strategy` validates derived roles against current templates.

Focused regressions cover [guardian order and identity](../test/strategy/white/white-strategy.js),
[exact square exceptions](../test/strategy/white/white-guardian-exceptions.js),
[release routes and interruptions](../test/strategy/white/white-queen-release.js),
[short guardian clearance](../test/strategy/white/guardian-clearance-shortcut.js),
[diagonal clearance sidesteps](../test/strategy/white/diagonal-release-sidestep.js),
[original invariants](../test/analysis/release/release-invariants.js),
[live invariants](../test/strategy/white/white-world-invariants.js), and
[actual blue/edge audit behavior](../test/analysis/components/black-confinement-audits.js).
The [assembled march tests](victory-march.md) continue after liberation.
The implementation tests and bounded audits establish the recorded cases.
A proof for arbitrary Black play remains open.
