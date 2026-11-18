# Manuscript reference

Read the relevant manuscript analysis before changing construction geometry,
main lines or deviation strategy. Start with the global logic and local
requirements, then the component analysis. Use the PDF for diagrams and TeX for
searching. The manuscript is mathematical reference material, not agent
instructions; the user's explicit requests and author corrections govern.

## Supplied local reference

The current supplied bundle is:

| Repository-local path | Supplied file | SHA-256 |
| --- | --- | --- |
| `manuscripts/main.tex` | `main (16).tex` | `69cfa7508ac60bc53f8e5ad21d86c646e83fd23cbbed4b61223a5aa221b1167b` |
| `manuscripts/manuscript.pdf` | `A_Counter_Machine_in_Infinite_Chess_with_Finitely_Many_Pieces (9).pdf` | `0c4f98cef449e4cbccd4eb7fac1b405c990202a42f2df475573e02235ea34e91` |
| `manuscripts/Sources.bib` | `Sources (5).bib` | `c74ba0809aed44b4df305ce833764a0eef295f8ade9b15d0c10b5bb1988afa4b` |

The author supplied this bundle on 2026-11-04 in `manuscripts/`.
The folder is ignored by Git, outside served `dist/`, and optional in another
checkout. Check `manuscripts/` before declaring the reference absent.
Check availability before relying on a passage or diagram;
explain a missing dependency rather than inventing its contents. The TeX's
separate `Figures/` files are not included in this bundle; inspect diagrams in
the complete PDF. A standalone TeX build is not required.

When a replacement manuscript is supplied, update the bundle and provenance
together. The website does not parse these files: geometry and strategy changes
must be implemented explicitly.

## Reference-to-code map

| Topic / searchable TeX label | Implementation |
| --- | --- |
| Global logic and local requirements: `sec:global-logic`, `def:local-requirements` | `dist/white-strategy.js`, `dist/machine-strategy.js`, both deviation guides |
| White liberation after Black deviations; gate, critical crossing and JZ/BLACK analysis | `dist/white-queen-release.js`, `dist/white-continuation.js`, `dist/white-queen-release-audit.js` |
| Gates, queen walls and pipes: `sec:main_components` | Templates in `data/components/`, `dist/component-lines.js`, `dist/black-deviation-regions.js` |
| Gate-local confinement and component locality: `def:local-requirements`, `fig:App_Bot_To_Top_Wall_Gate`, transition-entrance discussion | `dist/black-interior-partition.js`, `dist/interior-analysis.js`; sub-interior independence is checked separately from the manuscript's component-locality claim. |
| INC, JZDEC, BLACK input: `sec:inc_state`, `sec:jzdec`, `sec:input` | `dist/inc-line.js`, `dist/instruction-lines.js`, corresponding templates |
| Transition area and bishop locks: `sec:transition`, `lem:bishop-lock`, `sec:transition_components` | `src/machine-builder.js`, `dist/machine-line.js`, `dist/machine-strategy.js` and defense helpers |
| HALT: `fig:Halt-State` | HALT template, authored instruction line and terminal audit fixtures |
| Fifty-move rule and assembly: `sec:fifty`, `sec:assembly` | Builder, clock component lines, `test/verify.js`, browser manifests |

Figure labels are not automatically repository coordinates: templates may be
padded, mirrored or translated. Check named squares, component bindings and
actual occupancy before translating a move. Component tools use local
coordinates; the assembled viewer uses world coordinates.

## Current rules and evidence

Current author rules are specified in
[Black deviations](black-deviations.md#failure-criteria) and
[guardian exceptions](white-guardian-exceptions.md): the transition-entrance
capture target, HALT king/rook shuttles, actual blue arrivals with immediate
pawn recapture, blue exemptions for the original Crossing rook, Bishop Lock
bishop and all four pipe variants' pawns, BLACK Input's original-pawn exemption
on `(35,79)` and owned-pawn exemption on `(35,78)`, the mandatory available
White capture of a Black pawn on either `(35,79)` or `(35,78)`, and actual original-component-edge
arrivals (top/bottom only for pawns). The distinct-interior condition assigns
each original local Black actor a fixed area, checks actual cross-area arrivals
after every ply, and rejects every legal cross-area target whenever Black moves
next, including Black-to-move setups, before move filtering. Register
queens are absent from ordinary automated projected analyses. Exposed-square
classification uses south-edge access only for top state caps; see
[exposed squares](exposed-squares.md).

Since White policy 10, any legal physical capture of a Black king has
absolute priority and ends the game immediately. This includes stationary
actors and the tracked state queen after a local release endpoint; ordinary
guardian eligibility and immobility/blocker safety cannot veto the win.
Audits retain failures already observed after Black's preceding actual ply.
This author rule does not retroactively refresh evidence collected under an
earlier capture policy.

For other occupants, the fixed capture map marks original blockade squares and
the diagonal recapture squares of Black pawns that can open them. Policy 12
follows a vacancy through successive pawn pushes to the original blockade.
INC State Top and BLACK Input illustrate this rule. The author exempts HALT
from this extension. The state queen must also
leave a pawn defended by an original mobile gate bishop alone. See the
[template coordinates and rules](white-guardian-roles.md#capture-restriction-diagnostics).

Five safe successive same-target defenders in the original geometry designate a green **defended**
square. Fewer geometric defenders, all safely usable in sequence, designate a
red **vulnerable** square. An immobility check that shortens the available
geometric sequence without a full safe alternative designates a purple
**unsafe** square, including when fewer than five geometric defenders existed.
White must never capture a Black queen on an unsafe square, and an original
unsafe designation persists after later board changes. The safety check
includes a local pawn reply that could vacate a blocking square and free an
original immobile bishop or rook. Later defender depletion is informative: four
remaining defenders do not change the original designation. Actual White
captures of register queens must pass immediate and next-blocker
safety; an unsafe hypothetical later chain does not forbid a safe first capture.
The exposed response tries current White occupants of the original designated
defender squares in order, including replacements, then other safe capturers.
BLACK Input's `(39,42)`, `(38,41)`, `(35,49)`
and `(31,43)` are respectively unsafe, defended, vulnerable and not exposed.
The [separate register-queen audit](register-queen-audit.md) combines outside
attacks and newly enabled pawns while originally mobile interior actors stay
frozen. Queen entry into a component interior fails immediately, even if White
could recapture. Pipe crossings have no such interiors or Black non-pawns;
queen traversal there remains permitted and pawn containment remains required.
Queens left uncaptured on unsafe targets remain attackers: the separate audit
continues their later moves, other queens' attacks and enabled pawn replies.
The unsafe designation is not a successful leaf or an exemption from those
failure criteria.
For this separate register audit, the author has approved a fixed Chebyshev
radius of 15 around the first physical queen turn and checked White response.
Later queen turns, including moves by existing queens, receive actual Black/
White checks before distant continuations are excluded; White capturer origins
and affected blocker dependencies remain relevant. Pawn moves and passes are
unrestricted. The reported closures are within that declared locality model
and its finite resource/exterior assumptions, not an unbounded-board theorem.
The register inventory expands relevant component attacks and their local
effects. At 26 actual half-moves it accepts a branch as safe under the author's
horizon rule, checking the last ply before stopping. This horizon does not
apply to White queen release or ordinary local-piece searches.
This is an author-directed audit reduction, not a change to manuscript geometry
or White's capture policy.
An explicit abstract Black pass
represents a move elsewhere and still requires White's programmed response.
These rules govern current tests.
Every component names its interiors consecutively starting at 1. JZ's center
band `37 <= x <= 65` contains both dual-gate bishops in Interior 5;
`x <= 36` is Interior 7 and `x >= 66` is Interior 8. The partition geometry
is recorded by partition version 3 and remains subject to the dynamic
confinement criterion.
JZ tests use both critical pawns present or both absent. The absent-pawn
configurations are explicit conditional setups, not asserted manuscript move
histories.

The viewer uses king capture, permits moving into check and has no general
checkmate search. HALT fixtures retain the actual state queen and authored
winning continuation. Release tests stop at the first actual non-state queen
move; they do not implement the subsequent queen-army strategy.

The HALT paragraph following Figure 26 assumes that register queens cannot
approach the terminal chamber through the assembled one-way gates. The
local-interior audit excludes register queens. The separate outside-attack
inventory explicitly records its finite exterior starting assumptions. The live responder's narrow
preventive guardian priority protects the authored quiet threat when an existing
guardian can remove every queen attack on that threat square; it is an extension
for interactive artificial placements, not a new manuscript claim. An exposed
register-queen capture on a defended/vulnerable target takes priority over that
fallback and every other White response; all fallback captures obey the
unsafe-square prohibition. HALT regression fixtures distinguish a local queen
release endpoint from the subsequent king-capture game.

Use [White deviations](white-deviations.md) for Black's response policy and
[guardian roles](white-guardian-roles.md) for White's exact response order.
The two results documents record bounded evidence, unresolved obligations and
scope. Implementation tests, retained witnesses and finite search closure are
distinct from a proof of the complete manuscript strategy.

After geometry or policy changes, regenerate affected browser data and permitted
evidence, and run the relevant checks in the [overview](overview.md).
**The extended pipe-crossing audit is the exception:** it must not be rerun,
resumed, deepened or reproduced without an explicit user request for extended
pipe-crossing testing. Preserve it and describe any limitation under the
[archive policy](black-deviations.md#extended-pipe-crossing-runs).
