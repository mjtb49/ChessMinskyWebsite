# Exposed squares and register-queen defense

Register queens are separated from automated local-piece deviation searches.
Their structural obligation is geometric: every entrance outside the transition
area must be an exposed square with five successive defenders. Top state caps
require this only for entrances that a queen can reach from the south edge.
This check is independent of local continuation closure and interior confinement.
It does **not** replace the separate [register-queen combination audit](register-queen-audit.md),
which combines attacks at different targets and follows newly enabled local
pawns while originally mobile interior actors remain frozen.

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
45 and `(45,55)` is just outside its template rectangle. The entrance obligation
counts actual in-template entrance cells, not arbitrarily distant points on a
semi-infinite blue display ray. Existing entrance cells are not silently removed
when the new test finds fewer defenders. The author explicitly removed only
BLACK-input `(35,49)` and `(35,50)` in this change.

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

| Category | Definition and White response |
| --- | --- |
| **Defended**, green | Five distinct safe successive defenders can capture on the same target. A full safe alternative qualifies even if the nearest geometric sequence was rejected. Capture an arriving Black queen immediately. |
| **Vulnerable**, red | Fewer than five geometric defenders are available, and a safe sequence can use all of them. The shortage is geometric, not caused by the immobility check. Capture an arriving Black queen immediately with an available safe defender. |
| **Unsafe**, purple | Immobility safety reduces the available geometric sequence, and no full five-defender safe alternative exists. This includes an unsafe sequence that had fewer than five geometric defenders. White must never capture a Black queen on this square. |

An original unsafe designation is permanent: later captures, displacements or
newly available defenders do not lift the prohibition. A safe prefix at such a
target is diagnostic; its pieces are not designated capturers. The hypothetical
Black reply that rejects a defender is not a played audit witness.

The five-defender requirement is not reapplied as a failure condition after
every move. Moving, capturing or using a defender may leave four, three or fewer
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
five-defender obligation. The original structural check remains unchanged.

The published original-position inventory has **15,551 exposed squares**: **13,262** are
defended, **2,286** vulnerable and **3** unsafe. Of **1,576 applicable entrance
squares**, **945** pass and **631 fail** across **17 components**. Another **169**
top-cap entrances are inaccessible from the south and are explicitly excluded.
The 631 failures comprise 557 exposed squares with too few defenders and 74
entrances that are not exposed. The exact coordinates and per-component totals
are in [the entrance audit](../dist/data/exposed-entrance-audit.json).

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
`(77,45)`. These three squares are outside the entrance inventory, so the
**631 entrance failures remain unchanged**. The purple designation changes
White's response, not the underlying geometry or immobility requirement.

The author's four BLACK-input inspection examples are:

| Square | Designation |
| --- | --- |
| `(39,42)` | Unsafe: White must never capture a Black queen here. |
| `(38,41)` | Defended: five safe successive defenders. |
| `(35,49)` | Vulnerable: fewer than five geometric defenders, with a safe available sequence. It is no longer a designated blue entrance. |
| `(31,43)` | Not exposed: the White-control and permitted outside-access requirements are not both met. |

BLACK-input `(45,55)` has the chain:

1. Pawn `(44,54)`.
2. Queen `(43,53)`.
3. Queen `(42,52)`.
4. Queen `(41,51)`.
5. Queen `(40,50)`.

Its total Manhattan distance is 30. `(31,45)` is exposed; `(30,45)` is not.
The calculation uses physical White attacks. Ordinary guardian-ranking
exclusions do not remove physical defenders from this separate obligation.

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
designation and does not create a new entrance failure. The review panel calls
the structural result **Original entrance check** and lists the original square,
exposure reason and defender sequence. It needs no move history: the deficiency
was already present in that initial geometry. Camera movement reuses the cached
analysis.

In interactive play, a register queen arriving on a defended or vulnerable square
is captured before every other White response when a safe actual capture is
available. The responder visits the original designated defender squares in
their recorded order and tries the **current White occupant** of each square.
A replacement White piece may therefore defend from that square; it need not
be the original piece. Skip empty squares, Black occupants and illegal or unsafe
captures, then try another actual safe White attacker. This does not transfer
ordinary fixed-guardian identity or geometric exemptions to replacements.
If no safe legal capture survives, continue with another required response or
an explicit finite-audit wait, without inventing a defender or closing the
uncaptured queen's branch. The old BLACK-input state-queen preference on `(31,44)` is superseded:
the exposed-square defender captures immediately even if that occupies the
state queen's next authored route square.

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

White policy v8 introduced the original unsafe-square ban and corrected pawn
targets. Policy v9 separates immutable original classification from remaining
defenders and actual-capture safety, and uses current occupants of designated
defender squares. Earlier policy-v7/v8 local-only reports and version-1/v2
register-queen reports retain their recorded counts and witnesses. They are
not current-policy findings merely because they remain inspectable; the revised
register model is version 3.

Run `npm run audit:exposed` for the structural entrance check, and use
`npm run audit:black` and `npm run audit:release` for local-piece continuations.
The latter retain abstract Black passes and every strong original-interior
criterion, but no register-queen moves, occupancy, attacks or deployments.
The sandbox still permits queen experiments. Historical queen-inclusive reports
and witnesses remain labelled historical; their searches are not silently
reinterpreted under this new model. The extended pipe archive is not rerun.

The separate `npm run audit:register` collection restores register-queen attack
testing in its own inventory. It checks immediate interior entry, any gained
move by an original immobile Black non-pawn, and enabled pawns reaching the
bottom edge, rather than treating five same-target defenders as sufficient
evidence for every combination of outside attacks.

Five static defenders, finite continuation closure and a complete assembled-game
proof are different claims. In particular, these checks do not prove that
arbitrary interleavings of White wall changes across pockets commute. Exact
structural failures and unresolved continuation inventories are recorded in the
generated audit reports and their results documents.
