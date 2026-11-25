# Exposed squares and register-queen defense

Register queens are separated from automated local-piece deviation searches.
Exposure categories guide White's capture policy; a square having fewer than
five defenders is not an audit failure. Five safe successive defenders define
the green category only. The separate [register-queen combination audit](register-queen-audit.md)
checks actual attacks and newly enabled local pawns while originally mobile
interior actors remain frozen.

An exposed square is White-controlled and accessible to a Black register queen
from outside. Before the final move, every landing square must be unthreatened
by White. A queen may cross threatened empty squares during a sliding move;
occupied squares still block her ray. An undefended White piece may be captured
on the approach, with its removal reflected in subsequent control and access.
Transition-area components have no exposed squares. Top state caps admit only
south access; the bounding side walls cannot be bypassed through the left or
right edge.

The finite display includes a one-square halo around the component so that
adjacent exposed squares remain inspectable. For example, BLACK Input has width
45 and `(45,55)` is just outside its template rectangle. On BLACK Input's
file 35, the blue entrance spans ranks 51 through 79. The exposure
calculation also covers squares outside that entrance.

This is a finite original-position designation inventory, not a classification
of every square in the infinite plane. Live capture checks gather component
context around targets inside the component and its one-square halo. Every
actual proposed White capture of a Black queen is checked for immediate
original immobility and a newly enabled Black pawn reply, including at distant
exterior targets and across component boundaries. A regression rejects a queen
capture from `(3,1)` to `(15,1)` outside a width-10 synthetic component because
it permits Black pawn `(3,2)` to advance and free rook `(3,3)`. This move-level
guard does not extend the complete five-defender classification to every square
in the infinite plane. The GUI leaves those distant squares unclassified;
original unsafe squares inside the declared inventory retain their capture ban.

For one target, defender 1 captures the first arriving queen. The next queen
captures that defender on the same target; defender 2 then captures her. Repeat
through defender 5. Each previous defender's original square is empty and that
defender is gone. A defender is not reused. These are successive legal captures
onto the **same target**, not a chain of captures onto different vacated squares.
Every designated capture must preserve the zero mobility of original immobile
Black non-pawns. It must also leave no local Black blocker able to move away
and free one of those pieces on the next turn. This includes a Black pawn
advancing into the defender's vacated square and thereby unblocking a bishop
or rook. The check follows original identities and preserves the authored
HALT rook exception; it does not freeze already mobile gate bishops.

This is an immediate immobility check plus one relevant Black blocker reply,
not a proof against arbitrary pawn cascades with White repeatedly passing.
For example, after the first two defenders of INC-bottom `(10,51)` capture,
Black can advance the pawn `(11,51)` to `(11,50)`. Without any further White
responses, a legal 22-move pawn sequence can eventually free bishop `(11,33)`.
The programmed White response instead captures the first advancing pawn with
rook `(11,49)` and preserves the blockade. A regression checks that response;
it does not certify every possible longer pawn cascade.

The chosen chain minimizes total Manhattan distance among safe chains of five;
when five are unavailable, it finds the longest safe chain, with the same
distance preference. Deterministic coordinate order breaks ties. If the nearest
geometric chain is unsafe, the search tries other defender orders. The three
categories compare the geometric sequence with the safe sequence in the
**original component position**:

The capture responses in this table follow any available legal Black-king
capture, which ends the game immediately.

| Category | Definition and White response |
| --- | --- |
| **Defended**, green | Five distinct safe successive defenders can capture on the same target. A full safe alternative qualifies even if the nearest geometric sequence was rejected. Capture an arriving Black queen immediately. |
| **Vulnerable**, red | Fewer than five geometric defenders are available, and a safe sequence can use all of them. The shortage is geometric, not caused by the immobility check. Capture an arriving Black queen immediately with an available safe defender. |
| **Unsafe**, purple | Immobility safety reduces the available geometric sequence, and no full five-defender safe alternative exists. This includes an unsafe sequence that had fewer than five geometric defenders. White must never capture a Black queen on this square. |

An original unsafe designation is permanent: later captures, displacements or
newly available defenders do not lift the prohibition. A safe prefix at such a
target is diagnostic; its pieces are not designated capturers. The hypothetical
Black reply that rejects a defender is not a played audit witness.

Five is a category definition, not a failure threshold. Moving, capturing or using a defender may leave four, three or fewer
defenders without changing the original classification. When a queen actually
arrives, check the available White captures: reject an individual capture if it
frees an original immobile non-pawn immediately or through the next relevant
Black blocker reply. If another safe actual capture exists, take it. A problem
later in a hypothetical multi-capture chain does not prohibit that first safe
capture. If every actual capture is unsafe, leave the queen uncaptured and
continue the attack analysis; do not call the reduced defender count a failure.

In the separate register audit, the practical number of queens still available
is the unused reserve plus the admitted queens still alive, including the queen
on the target. A chain for that remaining number is informative, not a new
failure threshold.

The immobility check rejects the following original targets. The two BLACK-input
targets have five geometric defenders; JZ's target has four. Each has zero safe
first defenders, and the unsafe classification is independent of whether the
geometric chain reached five:

| Exposed target | Rejected White capture | Black reply that frees bishop `(37,43)` |
| --- | --- | --- |
| `(39,41)` | Pawn `(38,40)` captures the register queen | Pawn `(38,42)` captures that pawn on `(39,41)`, vacating `(38,42)`. |
| `(39,42)` | Pawn `(38,41)` captures the register queen | Pawn `(38,42)` advances into the vacated `(38,41)`. |

In JZ, capturing on `(78,45)` with White pawn `(77,44)` permits Black pawn
`(77,45)` to advance to `(77,44)`, freeing original bishop `(76,46)` to move to
`(77,45)`. The purple designation controls White's response; it does not change
the geometry or original immobility criterion.

The author's four BLACK-input inspection examples are:

| Square | Designation |
| --- | --- |
| `(39,42)` | Unsafe: White must never capture a Black queen here. |
| `(38,41)` | Defended: five safe successive defenders. |
| `(35,49)` | Vulnerable. All geometric defenders can capture safely in succession, and fewer than five exist. |
| `(31,43)` | Not exposed: the White-control and permitted outside-access requirements are not both met. |

BLACK-input `(45,55)` has the chain:

1. Pawn `(44,54)`.
2. Queen `(43,53)`.
3. Queen `(42,52)`.
4. Queen `(41,51)`.
5. Queen `(40,50)`.

Its total Manhattan distance is 30. `(31,45)` is exposed; `(30,45)` is not.
The calculation uses physical White attacks. Ordinary guardian-ranking
exclusions do not remove physical defenders from exposure classification.

The Black reviewer, sandbox and Guardian inspector use the three outline colors
above and show separate category counts. Their descriptions also explain
**not exposed**: White control, permitted outside access or component eligibility
is absent. In the Guardian inspector, select a defended or vulnerable target to
see its available safe defenders numbered on the board, or select a White piece
to see precisely its permitted exposed-target assignments. Select an unsafe
target to inspect the rejected-capture reason; it has no numbered designated
defenders. The underlying exposed domain is tied to the component geometry;
an invading queen does not erase her target's outline. Current defender
availability is recomputed when the position changes and shown separately from
the original category. A reduction from five to four keeps the original green
designation. Camera movement reuses the cached analysis.

In interactive play, a legal physical capture of a Black king comes first and
ends the game immediately, regardless of ordinary guardian eligibility or
immobility/blocker safety. An audit failure already observed on Black's actual
ply is still retained. Among nonterminal responses, a register queen arriving
on a defended or vulnerable square is captured first when a safe actual capture is
available. The responder visits the original designated defender squares in
their recorded order and tries the **current White occupant** of each square.
A replacement White piece may therefore defend from that square; it need not
be the original piece. Skip empty squares, Black occupants and illegal or unsafe
captures, then try another actual safe White attacker. This does not transfer
ordinary fixed-guardian identity or geometric exemptions to replacements.
During the assembled march, if the register just took an original non-state
White queen, White tries the safe queen recaptures first. The designated
order applies within each group. Every candidate still passes its actual
capture, confinement and blockade checks.
If no safe legal capture survives, continue with another required response or
an explicit finite-audit wait, without inventing a defender or closing the
uncaptured queen's branch. The exposed-square defender captures immediately even if that occupies the
state queen's next authored route square.

The **White capture restrictions** overlay marks fixed blockade squares for any
nonterminal White capture, including targets that are currently empty. It is
independent of the exposed defense overlay. For example, BLACK Input
`(39,42)` is both an unsafe exposed square for register queens and a fixed
restriction for every nonterminal White capture. BLACK Input `(31,43)` has a
blockade restriction even though it has no exposure category.
Captures on unmarked squares still need an eligible White actor and a safe
actual move.
See [capture restriction diagnostics](white-guardian-roles.md#capture-restriction-diagnostics).

On an unsafe square White leaves the Black queen uncaptured and proceeds to
another permitted response, or an explicit abstract wait in the separate audit.
The ban applies to ordinary guardians, state-queen captures and HALT fallbacks
as well as the exposed-defense rule. It is not a successful endpoint: the
queen remains a real attacker. The register-queen audit continues its later
moves, other queens' attacks and every newly enabled eligible pawn move, with
the same immediate intrusion, non-pawn mobility and pawn-bottom checks.

BLACK-input pawns on **both `(35,79)` and `(35,78)`** require an available
eligible guardian capture with authored priority, even if Black's latest move
was elsewhere. Defended/vulnerable register-queen captures and king captures
remain earlier. These mandatory pawn responses are separate from the named
blue-arrival exemptions; an exemption does not permit White to ignore a capture.

The White policy separates immutable original classification from remaining
defenders and actual-capture safety, and uses current occupants of designated
defender squares. Run `npm run audit:black` and `npm run audit:release` for
local-piece continuations. They retain abstract Black passes and every strong
original-interior criterion, but no register-queen moves, occupancy, attacks or
deployments. The sandbox still permits queen experiments. The extended pipe
archive is preserved without a rerun.

The separate `npm run audit:register` collection restores register-queen attack
testing in its own inventory. It checks immediate interior entry, any gained
move by an original immobile Black non-pawn, and enabled pawns reaching the
bottom edge, rather than treating five same-target defenders as sufficient
evidence for every combination of outside attacks.
The register search retains queen turns with actual component contact, captures
or relevant blocker effects. Other exterior turns are excluded only after their
actual Black and White plies pass the immediate checks. The first relevant queen
turn fixes the focus; later relevant queen turns use the trusted radius 15.
Capturer origins and affected blockers remain relevant. Eligible pawn moves and
passes are not distance-filtered. A branch passing every actual check through
half-move 26 is accepted safe under the author's horizon rule. These accepted
contact/radius exclusions and horizon-safe branches are separate from genuine
node, edge and frontier budget work. Closure establishes this declared model,
not an infinite-exterior proof or a change to live capture priority.

Five static defenders, finite continuation closure and a complete assembled-game
proof are different claims. In particular, these checks do not prove that
arbitrary interleavings of White wall changes across pockets commute. Actual criterion failures and unresolved continuation inventories are recorded in the
generated audit reports and their results documents.
