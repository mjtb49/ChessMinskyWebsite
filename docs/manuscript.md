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

The author supplied this bundle on 2026-11-04; its folder is now named
`manuscripts/`. All three hashes match the previously documented bundle.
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
White capture of a Black pawn on `(35,78)`, and actual original-component-edge
arrivals (top/bottom only for pawns). The new distinct-interior condition assigns
each original local Black actor a fixed area, checks actual cross-area arrivals
after every ply, and rejects every legal cross-area target whenever Black moves
next, including Black-to-move setups, before move filtering. Register
queens remain active in every projected analysis. An explicit abstract Black pass
represents a move elsewhere and still requires White's programmed response.
These rules govern current tests.
JZ tests use both critical pawns present or both absent. The absent-pawn
configurations are explicit conditional setups, not asserted manuscript move
histories.

The viewer uses king capture, permits moving into check and has no general
checkmate search. HALT fixtures retain the actual state queen and authored
winning continuation. Release tests stop at the first actual non-state queen
move; they do not implement the subsequent queen-army strategy.

The HALT paragraph following Figure 26 assumes that register queens cannot
approach the terminal chamber through the assembled one-way gates. The local
standard audit deliberately permits exterior queen approaches. Its narrow
preventive guardian priority protects the authored quiet threat when an existing
guardian can remove every queen attack on that threat square; it is an extension
for this stronger local test, not a new manuscript claim. Two preserved failures
of the earlier priority occurred after queen release; see the
[larger standard followups](black-deviation-followups.md).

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
