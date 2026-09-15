# Lazy generation architecture

The web exporter now receives every fixed component through `StateMachineBuilder`'s
`onPart` sink. It spools a bounded number of tuples to disk, assembles one JSON chunk at a
time, and runs the builder with `retainParts: false`. Chunking therefore does not make a
second in-memory copy of the position. This is an important memory improvement, but it is
not yet the final custom-machine architecture: the legacy builder still eagerly constructs
its collision index and several families of derived components.

For the universal machine, the largest eager families are vertical wall atoms, pipe/register
intersections, and transition-path crossings. These are consequences of a much smaller
layout, so they should be rules rather than stored components.

## Target representation

A browser-facing `MachineLayout` should contain only:

- one state-column descriptor per machine state;
- a constant-size set of fixed component descriptors per state;
- transition, pipe, register, and wall line families;
- rules describing which component template appears where two families intersect;
- symbolic markers and a sparse game-history overlay; and
- a spatial interval index over line and state-column bounds.

Loading and relabelling this representation is `O(states)`: the chess construction now enforces
exactly three registers, so register setup is constant-sized. Machines with additional virtual
registers must first use the existing prime-power reduction to three construction registers.
Initialization does not enumerate wall atoms, pipe atoms, crossing blocks, or leak/no-leak
blocks. A viewport query first finds
the state columns and line segments intersecting the requested chunk, then evaluates only
the relevant local intersections. Its cost is proportional to the geometry visible in that
chunk, not the size of the complete chess position.

## Late offsets

Offsets that currently become known near the end of `build()` should be represented as
named anchors and affine expressions during the layout pass. After state widths, transition
heights, and register bands are known, a linear resolution pass assigns concrete coordinates
to those anchors. Component and line descriptors retain references to anchors until that
pass, so no previously emitted pieces need to be translated or revisited individually.

## Chunk provider contract

The viewer should depend on a provider with three operations:

```js
await provider.describe();              // templates, bounds, markers, line families
await provider.componentsFor(bounds);   // fixed and locally derived components
await provider.pieceAt(x, y);            // exact static-position point query
```

The current HTTP `PositionStore` can implement this contract with pre-generated JSON. A
future Web Worker provider can implement the same contract directly from a user-supplied
machine description. Generated chunks may be cached in IndexedDB, but cache population is
optional and must remain demand-driven.

Long move-ray analysis uses the same provider contract. The viewer keeps a confirmed local
segment and renders its still-unqueried continuation with a dashed line. In the background,
the HTTP provider loads only chunks crossed by the chess ray, rejects component bounding boxes
that cannot intersect it, and intersects generated-line families algebraically. The resolved
blocker is cached for move validation, so intervening empty squares are never enumerated.

## Exactness requirements

The procedural provider must preserve the existing placement precedence:

1. fixed state and boundary components;
2. endpoint turns and mergers;
3. transition crossings;
4. leak components; then
5. no-leak components where no earlier component's bounding box excludes them.

Point-query and viewport-query tests should compare procedural results against the existing
materialized Python/JavaScript outputs on many random chunks before the eager intersection
families are removed from production exports.
