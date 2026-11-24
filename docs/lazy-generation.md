# Streamed generation and position loading

Export streams fixed components, and the browser loads the spatial chunks it
needs to draw and play the selected machine.

## Main viewer download

A cold visit to the default Small INC machine takes **117,428 bytes (0.117 MB)
with HTTP gzip**, or **464,092 bytes (0.464 MB)** on an uncompressed static
host. This includes drawing the board and preparing the yellow first-move
preview. These are response-body bytes across the 30 requests. HTTP headers
and connection overhead depend on the host. Clicking **Move** played the
move and displayed Black’s reply with zero additional requests.

On November 24, 2026, Chrome 157.0.8103.79 loaded the viewer at 1280 × 800
with the cache disabled. With caching enabled, a repeat visit to the local
server revalidated all 30 resources with HTTP 304 and transferred zero body
bytes. The editor, green overlay and a second preset were also exercised in Chrome.
The White response rules and route catalogue load on demand when play reaches
a deviation. The catalogue of 298 physical routes takes 6,431 gzip bytes
(75,822 uncompressed) when requested. It contributes zero bytes to the
default machine's first move.

| Cold load at 1280 × 800 | HTTP requests | Uncompressed bytes | Gzip bytes |
| --- | ---: | ---: | ---: |
| Earlier viewer (`d5f691a`) | 57 | 1,951,273 | 365,424 |
| Before this pass (`602ad24`) | 32 | 492,466 | 124,107 |
| Current viewer | 30 | 464,092 | 117,428 |

With 40 ms of simulated latency and a 10 Mbit/s connection, the median
time from navigation to the first playable preview fell from 734 to 621 ms.
Chrome alternated six cold navigations to each version on the same machine.

The main viewer loads a 58,390-byte catalogue of all 56 component templates
(8,363 gzip bytes). It encodes repeated ranks once and expands templates and
their occupancy indexes on demand. Switching presets reuses the indexes for
that shared catalogue. All 66,260 piece records round-trip in
their original order. The exporter also generates the 1,183,436-byte
expanded catalog used by the development interfaces. Clipboard serialization
loads in its worker when requested. The viewer loads deviation strategies when
play needs them, including White’s terminal-capture search whenever a Black
king could be present. The green strategy overlay shares Black’s approval
download with the programmed responder.

After the first move, turning on the green capture-square overlay downloaded
an additional 289,978 gzip bytes (2,623,556 uncompressed). Before this pass it
needed 353,891 gzip bytes (4,542,214 uncompressed). Repeated capture rows now
share one copy, and the tab can reuse the decoded catalogue on another machine. Other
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

The store caches up to 8,192 immutable square lookups per machine, including
empty squares. Long rays clip each dense template to the intersecting file,
rank or diagonal. Sparse templates can be cheaper to scan by piece. Actual
moves and Undo still consult the current board overrides first.

### Panning and zooming

The main viewer coalesces camera input into the next animation frame. It
reuses viewport dimensions, scaled piece images and position-dependent
landmarks while the camera moves. Move history appends new rows and removes
the changed suffix after Undo or switching positions.

Chrome 157 drew alternating samples from the previous and current viewers on
the Small INC state top, on a 1264 × 705 canvas. Each scale had
four warm-up frames and 36 measured frames per viewer. Times cover the
JavaScript render call. The browser's presentation and GPU time are additional.

| Camera scale | Previous median / 95th percentile | Current median / 95th percentile |
| --- | ---: | ---: |
| 3 px/square, 10,921 pieces | 23.3 / 46.0 ms | 4.4 / 7.9 ms |
| 8 px/square | 8.5 / 14.3 ms | 1.6 / 3.0 ms |
| 18 px/square, 1,756 sprites | 17.9 / 29.8 ms | 6.0 / 11.5 ms |
| 36 px/square | 4.0 / 6.3 ms | 0.9 / 1.5 ms |

The warm camera frames performed zero per-piece canvas layout reads and zero
playback-status DOM updates. A long generated pipe now skips the intervals
covered by fixed components in one pass. On a 1,081 × 1,081-square Small
JZDEC view, median piece enumeration fell from 140.0 to 11.7 ms in 26 paired
Node samples. All 72 comparisons across three machines, three view widths,
two occupancy states and four draw limits returned the same pieces in order
and the same truncation result. New chunk downloads and heavier boards can
still take longer than a warm camera frame.

## Programmed White response time

In the 20-state Collatz game `collatz-20-jz-entry`, the proposed upper-wall
move at ply 157 used to recheck 156 already inspected plies when trying a
one-move continuation. A trial board now inherits independently copied sparse
state only for a verified prefix of the same move objects. Changes to that
board, editor overrides and new plies still receive the safety checks. That
decision went from 5,845 to 295 underlying square reads and from 160 to 4
neighborhood safety checks. In separate Node runs it took 12.78 s before
this pass and 234 ms after it. The longest observed gap in an 8 ms timer
during that decision fell from 2,110 to 79 ms. Timings vary with host load.

The live viewer yields to browser input during target selection, vacancy
search and escorted travel, and cancels a decision after the position changes.
The 12 ms interval between opportunities to yield is a scheduling target.
An individual geometry or safety check can take longer.

The first register-queen encounter that needs a template's original exposure
classifications starts a module worker. The viewer keeps just the resulting
classifications and ordered defender squares for future turns. It checks the
actual occupants, captures and blocker replies on the live board. Cancelling
a pending request or replacing the position releases the worker. If the worker
fails or misses its 30-second deadline, a still-current position falls back
to the same synchronous classifier. That fallback can briefly block input.

In a headless Chrome 157 comparison at ply 161 of `critical-crossing`, White
chose the same exit from (162, −1166) to (164, −1168) in both runs. With
cooperative scheduling enabled in both, the longest gap in an 8 ms page timer
fell from 1,076 to 133 ms. The page received 155 ticks during the calculation,
up from 10. Creating the worker and transferring the result increased the
total wait for this first decision from 1,165 to 1,404 ms. Later decisions
reuse that template's classification.

The main viewer loads White's release rules after a Black deviation needs
them. The viewer, sandbox and release audit check the same physical moves.
The selector consults fixed component routes, the current occupancy and the
capture and confinement rules. Missing coverage returns a result for the
current turn. The worker reuses the original component geometry and receives
current blockers on every request. A failed worker settles its pending requests.
A release worker that stops responding is terminated after 12 seconds.

The November 20 run used Node 22.14.0 with White policy 15 on the final
BLACK Input responder while release-audit work was starting on the same machine.
Each position had one first-use measurement and eight subsequent decisions.
The assembled INC line played nine White moves. The other two fixtures
queried the same board nine times. The timer runs inside Node around each
call to select a White response.

| Position | First response | Median subsequent response |
| --- | ---: | ---: |
| Regular transition entrance, queen at (22,11) | 80 ms | 6.54 ms |
| Isolated file with no programmed response | 15 ms | 0.12 ms |
| Assembled INC gate after a remote Black move | 294 ms | 19.9 ms |

Run `node tools/benchmark-white-response.js` from the checkout. To compare
another revision, pass the path to that checkout as the final argument.

In Chrome 157, the main viewer's worker played eight White moves in each
joined WHITE-input entrance. With the long audits finished, the first
response took 1,000 ms on the left. The right-hand run in the same tab
started in 136 ms. Those first decisions include worker and geometry setup.
The fourteen subsequent responses took 5–13 ms. The direct capture from
`(37,42)` onto `(27,32)` took 8 ms on the left and 13 ms on the right.
All sixteen decisions matched the sandbox. [Entrance validation](validation.md#queen-release-scope-and-checks)

## Validation and limits

Construction verification compares saved materialized positions and large
count-only builds with the reference outputs. Provider and ray tests check
point queries, blocking pieces, generated-line exclusions, chunk boundaries and
dynamic overlays. See the [overview](overview.md) for commands.

A fully procedural layout/provider is not implemented. The present eager
collision and intersection work remains a scaling limit. This is separate from
the exact transpositions, parallel workers and continuation certificates used
by the [deviation audits](black-deviations.md#finishing-short-continuations).
