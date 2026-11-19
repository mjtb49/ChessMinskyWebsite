# Streamed generation and position loading

Export streams fixed components, and the browser loads the spatial chunks it
needs to draw and play the selected machine.

## Main viewer download

A November 19 cold visit to the default Small INC machine took **122,755 bytes (0.123 MB)
with HTTP gzip**, or **488,569 bytes (0.489 MB)** on an uncompressed static
host. This includes drawing the board and preparing the yellow first-move
preview. Clicking **Move** played that move and displayed Black’s reply with
zero additional requests.

Chrome 157.0.8103.79 made 31 requests at 1280 × 800 with the cache disabled.
The White response rules and route catalogue load on demand when play reaches
a deviation. The catalogue of 298 physical routes takes 6,406 gzip bytes
(75,750 uncompressed) when requested. It contributes zero bytes to the
default machine's first move.

| Cold load at 1280 × 800 | HTTP requests | Uncompressed bytes | Gzip bytes |
| --- | ---: | ---: | ---: |
| Before optimization (`d5f691a`) | 57 | 1,951,273 | 365,424 |
| Current viewer | 31 | 488,569 | 122,755 |

The main viewer loads a 75,251-byte run-length encoding of all 56 component
templates. It expands these to the original 66,260 piece records, preserving
their coordinates and order. The exporter also generates the 1,183,436-byte
expanded catalog used by the development interfaces. Clipboard serialization
loads in its worker when requested. The viewer loads deviation strategies when
play needs them, including White’s terminal-capture search whenever a Black
king could be present. The green strategy overlay shares Black’s approval
download with the programmed responder.

After the first move, explicitly turning on the green capture-square overlay
downloaded an additional 353,891 gzip bytes (4,542,214 uncompressed). Other
machines, panning into new chunks, and opening debugging tools have their own
request sets.

### Reproduce the measurement

Serve the checked-in `dist/` with `npm run web`. The preview server negotiates
gzip for JavaScript, CSS, HTML, JSON and SVG. A static deployment can enable
the same compression on its host. In a fresh browser profile, disable the
network cache, load the main page with its default selection and wait for the
yellow preview. The following DevTools Console expression sums the document
and its same-origin resources, including dynamically fetched position chunks.

```js
const loaded = [
  ...performance.getEntriesByType("navigation"),
  ...performance.getEntriesByType("resource"),
].filter(entry => new URL(entry.name).origin === location.origin);
console.table({
  requests: loaded.length,
  encodedBodyBytes: loaded.reduce((sum, entry) => sum + entry.encodedBodySize, 0),
  decodedBodyBytes: loaded.reduce((sum, entry) => sum + entry.decodedBodySize, 0),
});
```

The current measurement uses Chrome 157.0.8103.79, a 1280 × 800 browser
window and HTTP gzip level 6. The local server recorded the original and
compressed byte counts of each requested file. The table counts HTTP response bodies
and uses decimal MB. Headers, TLS framing and browser cache metadata are
outside the measurement. Browser size can change the visible chunks.

## Export and custom builds

`StateMachineBuilder` emits components through its `onPart` callback.
`tools/export-web-positions.js` uses `retainParts: false` and a bounded disk
spool, writing one spatial JSON chunk at a time. Repeated pipes and generated
lines are represented algebraically rather than expanded into every piece.

The manifest contains template references, component-chunk locations, bounds,
markers, generated lines and register rays. `src/web-position.js` supplies the
shared representation. Browser custom builds use the same construction in
`dist/custom-position-worker.js`; generated chunks are held locally rather than
fetched from the bundled HTTP catalog.

The geometry builder still eagerly constructs its collision index and several
derived component families, including wall atoms and intersections. Streaming
avoids a second full component list; it does not make total build cost or memory
proportional only to the number of machine states.

## Browser queries

`dist/position-store.js` exposes the current provider operations:

```js
await store.describe();
await store.componentsFor(bounds);
await store.pieceAt(x, y);
```

The store accepts HTTP chunks or an in-memory custom build. It caches loaded
chunks, loads only the bounds or move segments needed by a query, and combines
fixed template placements with generated-line geometry. Fixed component
placements take precedence where they exclude a generated line.

Long slider queries use component bounds and algebraic line intersections to
find blockers without walking every distant empty square. The viewer marks an
unqueried ray continuation as unresolved until the required geometry has loaded.
Sparse removed-square and moved-piece overlays represent actual play over the
immutable construction.

## Programmed White response time

The main viewer loads White's release rules after a Black deviation needs
them. The viewer, sandbox and release audit check the same physical moves.
The selector consults fixed component routes, the current occupancy and the
capture and confinement rules. Missing coverage returns a result for the
current turn. The worker reuses the original component geometry and receives
current blockers on every request. A failed worker settles its pending requests.
A release worker that stops responding is terminated after 12 seconds.

The following Node wall times compare commit `fd76826` with the final
`0ed11986` release runtime on the same machine after the JZ searches finished.
Each revision ran in a fresh process. Subsequent times
are medians of eight decisions. For the INC gate they represent eight different
positions after the opening response. Both runs played the same nine White
moves. HTTP transfer, browser rendering and worker startup are outside this
measurement. CPU load and first-use initialization affect the timing.

| Position | First response before / after | Subsequent before / after |
| --- | ---: | ---: |
| Regular transition entrance, queen at (22,11) | 177 / 29 ms | 10.4 / 2.3 ms |
| Isolated file with no programmed response | 52 / 7 ms | 1.20 / 0.036 ms |
| Assembled INC gate after a remote Black move | 186 / 121 ms | 33.9 / 8.6 ms |

Run `node tools/benchmark-white-response.js` from the checkout. To compare
another revision, pass the path to that checkout as the final argument.

## Validation and limits

Construction verification compares saved materialized positions and large
count-only builds with the reference outputs. Provider and ray tests check
point queries, blocking pieces, generated-line exclusions, chunk boundaries and
dynamic overlays. See the [overview](overview.md) for commands.

A fully procedural layout/provider is not implemented. The present eager
collision and intersection work remains a scaling limit. This is separate from
the exact transpositions, parallel workers and continuation certificates used
by the [deviation audits](black-deviations.md#finishing-short-continuations).
