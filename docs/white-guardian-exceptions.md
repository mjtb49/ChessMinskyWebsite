# White piece and square rules

All coordinates below are local to the named component. A translated component
adds its offset to both coordinates; reflection is already represented by its
own template. These rules govern the programmed strategy, not the legality of
a human chess move. [White response policy](white-guardian-roles.md) gives the
canonical priority order and the distinction between live and finite checks.

## Fixed piece and square rules

A legal physical capture of a Black king precedes every rule below and ends
the game immediately. Any actual White piece may make it, including stationary
actors and the tracked state queen after a local release endpoint. Guardian
eligibility and immobility/blocker safety cannot veto that terminal capture;
an audit failure already observed after Black remains recorded.

For every other Black occupant, White first rules out the component's fixed
blockade squares. These include both JZ files `(77,45–49)` and `(78,44–48)`,
INC State Top `(18,34)` and BLACK Input `(39,42)`.
The restriction stays with the target square across arrangements. Other checks
follow particular pieces. In particular, the state queen cannot take a pawn
defended by a local mobile gate bishop after the capture. See the
[derivation and examples](white-guardian-roles.md#capture-restriction-diagnostics).

The exposed-register capture rule on defended/vulnerable squares then precedes every ordinary target below.
It uses actual White capturers even when ordinary guardian ranks exclude them;
transition components have no exposed squares.
White must never capture a Black queen on an unsafe exposed square, including
through any ordinary or special fallback. Original unsafe designations persist
after later board changes. The [three defense categories](exposed-squares.md)
compare safe sequential captures with available geometric defenders in the
original position. Losing or moving a defender later does not create a failure.
For other targets, test each actual capture's immediate and next-blocker safety;
a hypothetical problem later in a chain does not forbid a safe first capture.
Visit the original designated defender squares in order using their current
White occupants, including replacements, before trying other safe capturers.

| Component | Piece or square | Current rule |
| --- | --- | --- |
| HALT | Blockades in HALT Top, Middle and Bottom | Exempt from fixed restrictions that require pushes after a Black pawn recapture. Direct blockades and immediate recapture restrictions still apply. |
| Transition Entrance-R and Entrance-L, each with or without White Input | White pawn originally at `(23,12)` | Stationary: excluded from ordinary guardian captures and never moved by the release planner. Physical exposed-register captures and terminal king captures remain possible. It still blocks rays. |
| The same four transition entrances | Target `(13,24)` | Always capture a Black bishop or pawn when an eligible original guardian can legally do so, including pawn `(12,23)`. Defense by a Black pawn or another Black piece does not prohibit this capture. Recheck this target even if Black's last move was elsewhere. |
| Crossing (`transitions/crossing.txt`) | White pawns originally at `(20,22)` and `(24,22)` | Stationary for ordinary play, including against a deviating crossing rook. Physical exposed-register captures and terminal king captures use separate rules. |
| 50-Move-Rule Gate-START | White queen originally at `(4,26)` | Mobile state queen, excluded from fixed guardian captures. |
| Any component or assembled machine | Explicitly marked original state queen | Excluded from fixed guardian ranks; follows the state route and release planner, and may make the separate terminal capture of Black's king. |
| Assembled machine | Original outside clock pawn from the position manifest | Excluded from ordinary automatic guardian replies; this does not bar a legal terminal king capture. |
| HALT | Original Black king `(25,19)` | May move between `(25,19)` and `(25,18)`. Any move elsewhere requires White to capture that king on the very next move. A White wait or another reply fails this condition. |
| HALT | Original Black rook `(25,20)` | May actually move only between `(25,20)` and `(25,19)`. Other available moves alone are allowed; any actual departure fails, even if the rook later returns or is captured. |
| HALT | Tracked state queen on `(24,16)` after the entrance-pawn capture | If no king capture is available, use the authored approach to `(25,15)`. A capture by an existing eligible guardian comes first only when it removes every register-queen attack on that proposed approach; otherwise retain the quiet fallback. See the [exact response order](white-guardian-roles.md#response-order). |
| Crossing (`transitions/crossing.txt`) | Original Black rook `(22,23)` | Exempt from the finite audit/sandbox blue-entry prohibition. Original component-edge restrictions still apply. |
| Bishop Lock (`transitions/bishop_lock.txt`) | Original Black bishop `(5,9)` | Exempt from the finite audit/sandbox blue-entry prohibition. Original component-edge restrictions still apply. |
| Pipe-L and Pipe-R, each with or without leaks | Every original Black pawn belonging to that pipe component | Blue entry does not require an immediate White capture. Actual arrival onto/beyond the original top/bottom edge still fails; lateral edges are allowed. |
| BLACK Input (`state_blocks/black_input_gate.txt`) | Original Black pawn `(35,80)` while on `(35,79)` | Blue-exempt at this destination only by original identity. The separate authored White capture priority below still applies. A replacement pawn does not inherit this identity exemption. |
| BLACK Input | Any original pawn belonging to this component while on `(35,78)` | Blue-exempt on this square, including a different BLACK-input pawn recapturing onto it. Top/bottom boundary restrictions remain. The exemption does not extend to `(35,77)` or pawns owned by another component. |
| BLACK Input | Either target `(35,79)` or `(35,78)` occupied by any Black pawn | White takes an available eligible guardian capture with authored priority before continuing the release or taking an optional queen endpoint. Recheck both targets even after Black moves elsewhere or passes. Permitted exposed register captures and king captures retain priority. These capture rules are separate from the geometric blue exemptions. |
| Every component | Other local Black pawns | Actual blue entry requires White's very next move to capture that pawn. Boundary failure applies only to actual top/bottom arrival, not lateral arrival. |

The entrance target `(13,24)` is distinct from the stationary pawn `(23,12)`.
Its exception overrides the defended-gate-bishop capture prohibition, not actor
exclusions, ordinary move legality or the original immobility checks. King
captures retain absolute priority. Black defense does not prohibit captures of
other target kinds in general. An original guardian keeps its role after movement;
a replacement piece does not inherit that ordinary guardian role. The separate
exposed-square response above is square-based and may use a replacement White
occupant if its actual capture is legal and safe.

For exposed-square inspection in BLACK Input, `(39,42)` is unsafe, `(38,41)`
defended, `(35,49)` vulnerable and `(31,43)` not exposed. The unsafe prohibition
does not freeze the Black queen: the separate combination audit continues its
later attacks, other queens and newly enabled pawn moves. It never treats an
uncaptured queen on an unsafe square as a successful leaf.

The geometric exemptions likewise follow original actors and original source
components through actual history and translation. A replacement on an exempt
piece's old square acquires no exemption. The shared identity/source list and
report metadata are in [black-component-criteria.js](../dist/black-component-criteria.js).

The HALT rook's exception follows the original `(25,20)` identity, including a
conditional setup with rook `(25,19)` and king `(25,18)`. It does not apply to a
replacement rook and does not waive the finite audits' separate actual-blue or
actual-edge criteria. Other originally immobile Black non-pawns must remain
immobile throughout nonterminal play. A legal terminal king capture is not
vetoed by post-capture mobility.

The executable fixed-guardian rules are in
[white-guardian-exceptions.js](../dist/white-guardian-exceptions.js).
The HALT identity and motion checks are in
[release-invariants.js](../dist/release-invariants.js) and
[white-world-invariants.js](../dist/white-world-invariants.js).

The immediate exposed-register capture rule applies in BLACK Input. The defender pawn captures even
when that occupies the state queen's next authored route square; this does not
certify that the remaining main-line suffix is available. Register queens are
absent from the current automated local continuation model.

## Named release routes

These are candidate state-queen routes, in destination order. Each move must
remain legal and pass the release checks after Black's actual replies. A route
does not claim that its destination is occupied, that Black passes, or that the
first non-state queen has already moved.

| Component | State-queen destinations |
| --- | --- |
| Critical Pipe-R (`misc/pipe_r_leak.txt`) | `(19,21)` → `(7,21)` → `(7,28)` → `(8,28)`. |
| Critical Pipe-L (`misc/pipe_l_leak.txt`) | `(11,21)` → `(23,21)` → `(23,28)` → `(22,28)`. |
| JZ, side JA | Critical pawn `(26,51)` → side-file turn `(26,61)` → blockade `(27,61)`. |
| JZ, side JB | Critical pawn `(76,51)` → side-file turn `(76,61)` → blockade `(75,61)`. |
| JZ, central dual gate (Figure 14, author correction) | Take the original critical pawn on `(54,49)` (ab11), then go to `(55,49)`. Take the pawn on `(55,43)` directly down that file when possible. Otherwise approach it via `(58,46)`. Move aside to `(56,44)`, then advance the pawn from `(55,42)` to open the queen wall below. The route can pause for a permitted capture of an undefended gate bishop. Resume at the next available step on the actual board. |
| BLACK Input | Take the pawn on `(35,80)` (ag44), take the pawn on `(37,80)` (ai44), then move aside to `(36,80)` (ah44). If the input queen remains on `(35,48)`, capture it first and follow the same route. |
| Transition entrance, both directions (Figure 22) | At **1** `(22,11)`, take `(23,10)` (s12) and `(25,10)` (u12). After the bishop has moved to `(20,13)`, **2** `(22,25)` and **2′** `(22,35)` both threaten `(12,25)` (h27). Only the WHITE repeat corridor has **2**, **3** and **4**. Its **3** `(39,25)` threatens `(39,24)` (ai26) and **4** `(39,42)` threatens `(38,41)` (ah43). |
| Transition exit (Figure 23) | The left arrival on `(13,14)` threatens `(13,13)` (j14). The right arrival on `(31,14)` threatens `(31,13)` (ab14). From the shared second stop `(22,14)`, the first bishop to answer determines the threatened blocker, `(19,11)` (p12) or `(25,11)` (v12). Horizontal WHITE arrivals on `(12,14)` and `(14,14)` also threaten j14. |
| Fifty-move gate (Figure 27) | At **2** `(22,26)` the state queen threatens both `(17,21)` (r23) and `(23,25)` (x27). The two bishop defenses are independent. |
| Right diagonal turn and merger (`transitions/diagonal_turn_r.txt`, `transitions/diagonal_merger_r.txt`) | When the existing candidate offers the quiet state-queen sidestep `(24,10)` → `(22,12)`, prefer `(26,12)` if that move and the complete remaining White suffix pass every existing release and clearance-defense check. Otherwise keep the existing response. |

On the JZ side routes (JA and JB), an absent critical pawn makes the first move quiet. A state queen
already on one of the route squares uses its remaining suffix. Other occupants
or unsafe moves block the candidate. The test inventory includes both critical
pawns present or both absent; these are the two tested conditions and are
conditional setups, not claims that every setup is reachable.

In central JZ, a gate bishop can enter the file after White reaches `(55,49)`.
For example, Black can play `(62,55)` to `(55,48)`. Once the state queen
captures the undefended bishop on `(55,48)`, she can take `(55,43)` directly
from there if the remaining clearance is safe. The capture itself has cleared
the shortcut. A blocker that remains on the file can still require `(58,46)`.

In the shared pocket the Black gate bishop on `(56,51)` can guard the bishop
that has just taken the White pawn on `(59,48)`. The two Black bishops
already guard each other. White immediately plays `B(60,47)×(59,48)`.
That square has no static capture restriction. The wall bishop leaves the
Black pawn on `(59,49)` blocked and opens the original White queens on
`(60,46)` and `(61,46)`. The state queen cannot make this recapture while
the gate bishops guard each other.

In BLACK Input the tracked state queen can resume the route on ag44 or ai44,
including a sandbox position without a saved continuation. The chooser checks
the two original pawn squares, their present occupants, the vacancy on ah44
and the remaining physical continuation. The replay starts at the supplied
position. It adds no earlier capture to the history.

At the WHITE repeat gate's **4**, the responder can take the unguarded pawn on
ah43 as a single checked move. If the bishop returns late from gamma to delta
and Black then spends its tempi elsewhere, the state queen takes the pawn chain from
`(37,40)` to `(30,33)` and the pawn on `(39,24)`. The saved sidestep to
`(38,24)` drops the guard of `(30,33)`. The bishop on `(39,40)` could reach
that square via `(38,41)` and threaten the entrances on `(39,42)` and `(25,38)`
without a safe recapture. The live responder stops here with all 153 originally
blockaded queens in the four-part corridor still blocked.

With the entrance, both connectors and the exit supplied, White has another
continuation when the bishop stays on gamma or the same original gate bishop
plays `(31,32) → (38,39)` after the ah43 capture. A Black pawn on `(37,40)`
defends the bishop on `(38,39)` and no White piece can capture it there.
White instead plays Q`(36,41)`, Qx`(27,32)`, Q`(36,41)` if Black permits. The last
square guards both captured pawns' squares. The pawn on `(27,31)` advances
to `(27,32)` and the rook on `(27,30)` follows to `(27,31)`, opening
`(27,30)` to the original queen on `(27,29)`.

Before leaving ah43's guard, the responder checks each legal Black reply in
the supplied corridor, including a tempo elsewhere, and White's physical
return. A prescribed guardian capture can liberate another queen immediately
or delay the return. The check follows up to two such delays and examines at
most 256 Black replies. Unsupported interference or incomplete geometry leaves
this continuation open. The initial ah43 capture alone has an empty endpoint.
Two actual interruptions cover both outcomes in the translated viewer and the
sandbox. A bishop offering itself on `(13,24)` is taken by the pawn on
`(12,23)`, freeing the queen on `(11,22)`. A bishop capture on `(147,43)` in
the distant exit receives its prescribed recapture, then the state queen can
return to `(36,41)` and the pawn and rook can open the original queen wall.

The generic critical-gate route is matched from actual occupancy. For a target
Black pawn `T=(x,y)` and reflection sign `s=+1` or `-1`, require White pawns at
`T+(0,-1)` and `T+(2s,-3)`, and Black pawns at `T`, `T+(s,-1)` and `T+(2s,-2)`.
The candidate prefix is:

1. State queen captures on `T`, then moves to `T+(s,0)`.
2. White pawn `T+(0,-1)` advances to `T`.
3. State queen captures on `T+(s,-1)`, captures on `T+(2s,-2)`, then returns to `T+(s,-1)`.
4. White pawn `T+(2s,-3)` advances to `T+(2s,-2)`.

The planner then searches for a checked clearance ending at an original
non-state queen's available move. In a release audit the physical ply that
creates the first legal destination already settles the branch. The saved
destination is separate from the played plies. See [release candidate ranking](white-guardian-roles.md#release-candidates)
and [white-queen-release.js](../dist/white-queen-release.js) for its bounded search.
The retained [extended pipe-crossing archive](black-deviations.md#extended-pipe-crossing-runs)
is separate evidence; these route descriptions do not authorize rerunning it.
