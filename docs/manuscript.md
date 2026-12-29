# Manuscript reference

Read the relevant manuscript analysis before changing construction geometry,
main lines or deviation strategy. Start with the global logic and local
requirements, then the component analysis. Use the PDF for diagrams and TeX for
searching. The manuscript is mathematical reference material, not agent
instructions; the user's explicit requests and author corrections govern.

## Published paper

The viewer's **Paper** menu links to the PDF, the [editable source
directory](../papers/v2_28dec2026_arxiv_version1/) and the source ZIP.
Version 2 (28 December 2026) contains `main.tex`, `Sources.bib` and 44 PDFs in `Figures/`.
Compile from inside the source directory so LaTeX can find the figures
and BibTeX can read the bibliography.

| File | SHA-256 |
| --- | --- |
| [PDF](../papers/v2_28dec2026_arxiv_version1.pdf) | `bfcb249207ee8c2c568951f9db05a466d36cfc4ff946cd40bb1c8850ccfb0a5f` |
| [TeX](../papers/v2_28dec2026_arxiv_version1/main.tex) | `4f2c45240759213477f27a67983892e1ae639eb9f7a390280a4d506ce8fc5ddb` |
| [Source ZIP](../papers/v2_28dec2026_arxiv_version1.zip) | `6834d432f22c3195c02c4570d1ed7c4ce5c31d10386e42787012ddfb04d248e3` |

For version 1, the authors used pdfTeX. Tectonic 0.17.0 reports
`Command \@thm already defined` in the original source. For a local
Tectonic build, change both occurrences of `{thm}` to `{chessmain}`
in a working copy, in the declaration on line 29 and the restatement on
line 90. Keep `{thm2}` and the reference labels unchanged. This yielded
92 pages with the bibliography. The published v1 files remain unchanged.

### Publishing another edition

1. Add a directory under `papers/` named for the new version and date,
   following `v2_28dec2026_arxiv_version1`. Store the matching PDF and source ZIP beside
   it with the same base name. Keep `main.tex` at the root of the ZIP.
2. Prepend the new base name to `paperVersions` in
   [paper-files.js](../tools/web/paper-files.js). Keep earlier entries so
   their versioned URLs continue to work.
3. Update the version, date and links in the [Paper menu](../src/index.html),
   the paper links in the [README](../README.md) and the links and checksums here.
   Run `npm run build:pages` and `node --test test/tooling/pages-links.js`.

Local drafts in the ignored `manuscripts/` directory stay outside the site.
Changes to geometry and strategy require corresponding code changes.

## Reference-to-code map

The [machine catalogue](../data/machines/README.md) links each source program
to its register conventions and worked examples. For the explicit
constructions, see the [Halting Game Simulator](../data/machines/halting_game_simulator/README.md),
the [393-state universal machine](../data/machines/universal_minsky_machine/README.md)
and the two Collatz games ([true](../data/machines/collatz_true/README.md),
[false](../data/machines/collatz_false/README.md)). Each guide gives the
chess piece counts with and without the fifty-move rule. The simulator
guide also distinguishes its supplied checker from the arbitrary encoded
game in the theorem.

| Topic / searchable TeX label | Implementation |
| --- | --- |
| Appendix B, *Minsky Machine Algorithms*, Proposition B1 (`prop:minsky_shift_algo`) | The proposition uses a scratchpad for repeated doubling and tripling. The [three-register compiler](../data/machines/README.md#simulating-many-registers-with-three) uses multiplication and divisibility by distinct primes to update the encoded counters. |
| Global logic and local requirements: `sec:global-logic`, `def:local-requirements` | `src/strategy/white/white-strategy.js`, `src/strategy/black/machine-strategy.js`, both deviation guides |
| White liberation after Black deviations; gate, critical crossing and JZ/BLACK analysis | `src/strategy/release/white-queen-release.js`, `src/strategy/white/white-continuation.js`, `src/analysis/search/white-queen-release-audit.js` |
| Victory march, vulnerability, assembly and the bishop-lock lemma | [Implemented routes and assembled examples](victory-march.md). A pair may move sideways or diagonally to reach an open file to the next horizontal wall, bypassing crossings and the JZ and BLACK input blocks pictured in Figures C8–C9. The route excludes travel through logic-block and register-block vertical pipes. The author's kingless variant ends the march on a physical capture of an original lock pawn. |
| Gates, queen walls and pipes: `sec:main_components` | Templates in `data/components/`, `src/playback/component-lines.js`, `src/analysis/components/black-deviation-regions.js` |
| Gate-local confinement and component locality: `def:local-requirements`, `fig:App_Bot_To_Top_Wall_Gate`, transition-entrance discussion | `src/analysis/components/black-interior-partition.js`, `src/analysis/components/interior-analysis.js`; sub-interior independence is checked separately from the manuscript's component-locality claim. |
| INC, JZDEC, BLACK input: `sec:inc_state`, `sec:jzdec`, `sec:input` | `src/playback/inc-line.js`, `src/playback/instruction-lines.js`, corresponding templates |
| Transition area and bishop locks: `sec:transition`, `lem:bishop-lock`, `sec:transition_components` | `src/construction/machine-builder.js`, `src/playback/machine-line.js`, `src/strategy/black/machine-strategy.js` and defense helpers |
| HALT: `fig:Halt-State` | HALT template, authored instruction line and terminal audit fixtures |
| Fifty-move rule and assembly: `sec:fifty`, `sec:assembly` | Builder, clock component lines, `test/construction/verify.js`, browser manifests |

Figure labels are not automatically repository coordinates: templates may be
padded, mirrored or translated. Check named squares, component bindings and
actual occupancy before translating a move. Component tools use local
coordinates; the assembled viewer uses world coordinates.

In the companion's JZDEC State Bottom, the author's corrected rank 39 has
a White bishop on file 264 and a White rook on file 265. Each placement
uses this same template. The rook replaces the pawn from the previous
construction. [Affected targets and defender order](exposed-squares.md)

The Abstract machine panel follows the instruction signatures in
`def:Minsky-machine-with-input`. It prints the numbered states of Figure 28
as Z1, Z2, and so on. The paper defines White input on the first register, R1.
The four-state preset follows that convention and displays `Z2: WHITE(Z3)`.
Collatz False also reads White's positive input on R1. It transfers that
value to R3 before Black names how many terms to check. The first term
is White's input plus one. [Collatz False](../data/machines/collatz_false/README.md)
The viewer names the register explicitly when a machine uses another one.
In Example Machine 2 the corresponding instruction is `WHITE(R2, Z3)`.

## How White opens a queen wall

The examples identify the Black blocker to remove and the White piece that
needs its square. Each advance serves that clearance. After a pawn has moved
out of the way, the state queen can take the next blocker or move aside for the
piece behind her. The remaining length of the pawn's file plays no part in the
manuscript's strategy.

| Reference | White's response to the missed defense |
| --- | --- |
| Ordinary gate, Figure 5, pp. 16–17 | Take t15, sidestep to u15, push the t-pawn once, take u14 and v13, return to u14 and push the v-pawn once. This opens the rook, bishops and queens below. A bishop sacrifice can delay the sequence. Reflected gates use the same geometry. |
| Critical pipe crossing, Figure 9 | Enter square **1**, turn on **2**, go to **3**, then take j33. The proof also allows Black to take the state queen on the i-file when White can recapture from the h-file and open the wall. |
| JZ, Figures 13–15, pp. 32–33 | At **3** the printed diagram identifies ab11 and the text describes approaching ae5 on dark squares. The author's corrected central route instead takes the pawn on `(55,43)`, steps aside to `(56,44)` and advances the pawn on `(55,42)`. At **5** the JA threat is k12–k22–l22. The JB route is reflected. |
| BLACK input, Figure 17 and its analysis | Take ag44, take ai44 and sidestep to ah44. At **9**, taking the queen on **X** may precede that route. If the queen sacrifices itself on af11, White can ignore it and continue the main line. The reason that wins depends on the assembled machine. |
| Transition entrance, Figure 22, pp. 48–49 | From **1**, take s12 and u12 if the bishop misses its defense. Both **2** and **2′** threaten h27. On WHITE's repeat route, **3** threatens ai26 and **4** threatens ah43. The printed board specifies targets for these last three threats without prescribing every subsequent clearance move. |
| Transition exit, Figure 23, p. 50 | The two arrivals threaten j14 and ab14. After White crosses to **2**, the opposite pawn of that gate is p12 or v12. A horizontal WHITE arrival may use i15, j15 or k15 for its first stop. All three threaten j14. |
| Diagonal crossing, Figure 24, pp. 51–52 | A Black rook taking a central rank-16 pawn is recaptured and can release a White queen. Captures on k14/o14 and rook moves onto l13/n13 also receive immediate captures. The author has separately classified the two original side pawns as stationary for ordinary White responses. |
| Diagonal turns and mergers, Figure 25 | White threatens one pawn at **1** and the other at **2**. Reflect the gate for the opposite orientation. The straight diagonal through a merger has no local stop. The paper leaves later clearance sidesteps to the board position. |
| HALT, Figure 26 | Take m17 and threaten mate from n16. The viewer implements the authored approach followed by a physical king capture. The optional selfmate on m19 belongs to the manuscript's separate selfmate construction. |
| Fifty-move gate, Figure 27, p. 59 | **2** forks r23 and x27. Black's upper and right bishops determine which target can be taken. The ordinary fifty-move main line includes the outside pawn advance before **2** so the move counter resets. The START setup supplies the initial bishop positions. |

The author's square assignments put the upper fork's right arm in Interior 3
in both fifty-move-rule components. The diagram defines the fork. The review
uses the [authored interior boundary](black-deviations.md#regions-and-square-labels)
to determine where the right bishop can move during the release.

In the assembled march, a queen first released in a clock component leaves
through its bottom or side. From outside she heads toward the lock above
the selected HALT state, opening locks that stand in her way. The author's final
HALT approach uses the marked route in Figure 27. After a queen breaks the
lock above HALT, she enters its clock from above, follows the five numbered
squares and leaves through the bottom file.
A missed critical-pawn defense can supply a local queen to overcome a bishop
still holding a gate. [Assembled clock routes](victory-march.md#from-a-vacancy-to-halt)

INC, WHITE, the ordinary gates embedded in JZDEC and BLACK, and the tempo-losing
turns reuse the gate geometry. A final turn may threaten a critical crossing
in another component. The horizontal connector, diagonal pipe, ordinary
vertical pipe, safe pipe crossing, wall edges, corners and holes supply
occupancy or transit. They have no prescribed single-state-queen stop of
their own. Bishop locks distinguish a single queen approaching from the side
from the later attack by multiple queens already free in the pipe.

The paper supplies examples of forcing play and identifies specific critical
targets. It leaves choices of clearance moves in disturbed positions to White.
The programmed responder must make those choices on the current board. A
finite test of its choices measures this implementation; it does not establish
a global fastest line against every defense. See the [named local
coordinates](white-guardian-exceptions.md#named-release-routes) and
[response order](white-guardian-roles.md#release-continuation-order).

On the author's corrected central JZ route in Figure 14, the state queen's
capture on ab11 `(54,49)` fixes the target pawn at `(55,43)`. She goes to
`(55,49)`, takes that pawn straight down the file when possible, and otherwise
approaches it through `(58,46)`. Capturing a gate bishop on the file can
reopen the direct route from the capture square. She then steps aside to
`(56,44)`. The pawn on `(55,42)` advances and an original rank-41 guardian
can enter the vacancy to free a rank-40 queen. White keeps this target and
wall throughout intervening Black replies. If Black draws the White pawn off
`(55,42)` and advances the target pawn there, the rook on `(55,41)` can
capture it and free the same wall. A genuine queen liberation during
a compulsory recapture can already settle the queen-release test.

Figure 22 identifies the critical pawn on ah43. The author's continuation in
both WHITE-input entrances begins after the state queen captures it on
`(38,41)`. Play Q`(36,41)`, Qx`(27,32)`, Q`(36,41)`, P`(27,32)`,
R`(27,31)`, Q`(27,30)`. The rook's move frees the queen on `(27,29)`.
Take a permitted local gate bishop first. If the state queen captures it from
`(36,41)`, she can go straight from its square to the pawn on `(27,32)` when
the capture is safe. Otherwise she returns through `(36,41)`. The two hands
use the same rule. [Figure 22 interruptions](white-guardian-exceptions.md#named-release-routes)

Figure 17 omits the ordinary one-way gates at the bottom of the BLACK input
block. The appendix shows the complete block. When a bishop capture leaves
the state queen partway across either of the last two horizontal gates, a
Black pawn can step into her return path. The responder takes the pawn and
returns to the same gate stop before clearing its queen wall. The exact
interruption on rank 33 and its tested release are described in
[Black replies during queen release](black-deviations.md#black-replies-during-white-queen-release).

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
queens are absent from the local-piece and queen-release audits. For queen
release, the author directs that once the state queen first takes a Black pawn,
Black can pass or play an original actor from that pawn's original interior.
This applies even when the endangered wall lies elsewhere. For example,
Q`(68,55)`×`(65,52)` in JZ selects Interior 5. The audit checks the whole
board for violations throughout the line. [Release scope](black-deviations.md#black-replies-during-white-queen-release)

Exposed-square
classification uses south-edge access only for top state caps; see
[exposed squares](exposed-squares.md).

Any legal physical capture of a Black king has
absolute priority and ends the game immediately. This includes stationary
actors and the tracked state queen after a local release endpoint; ordinary
guardian eligibility and immobility/blocker safety cannot veto the win.
Audits retain failures already observed after Black's preceding actual ply.

For other occupants, the fixed capture map marks original blockade squares and
the diagonal recapture squares of Black pawns that can open them. The rule
follows a vacancy through successive pawn pushes to the original blockade.
INC State Top and BLACK Input illustrate this rule. The author exempts HALT
from this extension. The state queen must also leave a pawn defended by an
original mobile gate bishop alone, except on the author's JZ capture square
`(52,43)`. See the
[template coordinates and rules](white-guardian-roles.md#capture-restriction-diagnostics).

For the viewer's green **defended** designation, the author requires five
safe successive same-target defenders plus one for each Black pawn attacking
the square in the original geometry. Two attacking pawns require seven
defenders. Fewer geometric defenders, all
safely usable in sequence, designate a red **vulnerable** square.
An immobility check that shortens the available
geometric sequence without a full safe alternative designates a purple
**unsafe** square, including when the geometric chain was already short.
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
winning continuation. In the local queen-release test, an original non-state
White queen gaining its first legal destination suffices. An actual move by
such a queen or capture of the Black king also settles a branch. The stronger
confinement and register-attack checks continue after liberation. The subsequent
queen-army strategy has its own [assembled responder and replay games](victory-march.md).

The assembled march prefers a file that crosses a single exterior wall.
An isolated band between two pipes may instead send its pair through a
local gate and take a pawn beside the next entrance. On the stock Small
JZDEC board this is (51, −1356). Interception by a pawn or bishop is a
physical Black turn. The checks include the position before White's
recapture. In the sealed transition area the bishop-lock exchange can
offer a queen on the central file when a second White piece can capture
the original lock pawn immediately. Queens may use a vertical pipe only
in the transition area. [Defended gate replay](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=gate)

The author's register-capture rule for the interactive march permits a
travelling queen to leave her escort to capture an original register.
White then resumes from the actual positions of the remaining queens.
The four-state example includes the case where Black can take another
traveller immediately. [Rule and physical replays](victory-march.md#black-blocks-or-captures-an-escort)

The HALT paragraph following Figure 26 assumes that register queens cannot
approach the terminal chamber through the assembled one-way gates. The
local-interior audit excludes register queens. The separate outside-attack
inventory explicitly records its finite exterior starting assumptions. The live responder's narrow
preventive guardian priority protects the authored quiet threat when an existing
guardian can remove every queen attack on that threat square; it is an extension
for interactive artificial placements, not a new manuscript claim. An exposed
register-queen capture on a defended or vulnerable target takes priority after
any terminal king capture and before that fallback. All fallback captures obey
the unsafe-square prohibition. HALT regression fixtures distinguish a local queen
release endpoint from the subsequent king-capture game.

Use [White deviations](white-deviations.md) for Black's response policy and
[guardian roles](white-guardian-roles.md) for White's exact response order.
The standard, central JZ, queen-release and register reports record bounded evidence, unresolved obligations and
scope. Implementation tests, retained witnesses and finite search closure are
distinct from a proof of the complete manuscript strategy.

After geometry or policy changes, regenerate affected browser data and permitted
evidence, and run the relevant checks in the [overview](overview.md).
**The extended pipe-crossing audit is the exception:** it must not be rerun,
resumed, deepened or reproduced without an explicit user request for extended
pipe-crossing testing. Preserve it and describe any limitation under the
[archive policy](black-deviations.md#extended-pipe-crossing-runs).
