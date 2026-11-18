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
| BLACK Input | Pawn `(35,80)` → quiet sidestep `(37,80)` → blockade `(36,80)`. If the input queen remains on `(35,48)`, capture it first and follow the same route. |
| Right diagonal turn and merger (`transitions/diagonal_turn_r.txt`, `transitions/diagonal_merger_r.txt`) | When the existing candidate offers the quiet state-queen sidestep `(24,10)` → `(22,12)`, prefer `(26,12)` if that move and the complete remaining White suffix pass every existing release and clearance-defense check. Otherwise keep the existing response. |

For JZ, an absent critical pawn makes the first move quiet. A state queen
already on one of the route squares uses its remaining suffix. Other occupants
or unsafe moves block the candidate. The test inventory includes both critical
pawns present or both absent; these are the two tested conditions and are
conditional setups, not claims that every setup is reachable.

The generic critical-gate route is matched from actual occupancy. For a target
Black pawn `T=(x,y)` and reflection sign `s=+1` or `-1`, require White pawns at
`T+(0,-1)` and `T+(2s,-3)`, and Black pawns at `T`, `T+(s,-1)` and `T+(2s,-2)`.
The candidate prefix is:

1. State queen captures on `T`, then moves to `T+(s,0)`.
2. White pawn `T+(0,-1)` advances to `T`.
3. State queen captures on `T+(s,-1)`, captures on `T+(2s,-2)`, then returns to `T+(s,-1)`.
4. White pawn `T+(2s,-3)` advances to `T+(2s,-2)`.

The planner then searches for a checked clearance ending at an original
non-state queen move. See [release candidate ranking](white-guardian-roles.md#release-candidates)
and [white-queen-release.js](../dist/white-queen-release.js) for its bounded search.
The retained [extended pipe-crossing archive](black-deviations.md#extended-pipe-crossing-runs)
is separate evidence; these route descriptions do not authorize rerunning it.
