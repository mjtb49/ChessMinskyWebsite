# Streamed generation and position loading

Export streams fixed components, and the browser loads the spatial chunks it
needs to draw and play the selected machine.

## Main viewer download

A cold visit to the default Small INC machine took **122,059 gzip bytes
(0.122 MB)** across 30 requests, including the board and its first playable
yellow preview. Chrome 158.0.8127.88 loaded the viewer on November 26, 2026,
in a 1280 × 800 window with the network cache disabled. The figures below
are additional HTTP response-body bytes for each action.

| Action | Requests | Uncompressed bytes | Gzip bytes |
| --- | ---: | ---: | ---: |
| Open Small INC and wait for the first preview | 30 | 478,910 | 122,059 |
| Play the first move and display Black’s reply | 0 | 0 | 0 |
| Enable reviewed capture squares after that move | 23 | 2,621,277 | 289,305 |
| Switch to the second preset after opening the overlay | 15 | 273,640 | 74,439 |

With caching enabled, a repeat visit to the local server revalidated all
30 resources with HTTP 304 and transferred zero body bytes. The editor,
green overlay and a second preset were also exercised in Chrome.
The White response rules and route catalogue load on demand when play reaches
a deviation. The catalogue of 298 physical routes takes 6,431 gzip bytes
(75,822 uncompressed) when requested. It contributes zero bytes to the
default machine's first move.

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

Repeated capture rows share one copy, and the tab can reuse the decoded catalogue on another machine. Other
machines, panning into new chunks, and opening debugging tools have their own
request sets.

A direct link to a gate game, a four-state interior, or a first-departure fixture loads that review collection independently. The HALT-clock and crossing-rook reviews reuse the four-state histories. Each loads its own game endings on demand. The standard 30-game download supplies its own games and the alternative raids, wall-opening sacrifices and interpositions that share those histories. Background workers play the chosen local defenses, simulate register captures and reconstruct departures.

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

The current measurement uses Chrome 158.0.8127.88, a 1280 × 800 browser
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
immutable construction. Point queries, move rays and rendering include
components that can mask a pipe anchor across a chunk boundary. Analysis uses
the chunks returned for its own bounds so a concurrent pan or lookup cannot
evict its blockers mid-query.

The store caches up to 8,192 immutable square lookups per machine, including
empty squares. Long rays clip each dense template to the intersecting file,
rank or diagonal. Sparse templates can be cheaper to scan by piece. Actual
moves and Undo still consult the current board overrides first.

### Panning and zooming

The main viewer coalesces camera input into the next animation frame. It
reuses viewport dimensions, scaled piece images and position-dependent
landmarks while the camera moves. Move history appends new rows and removes
the changed suffix after Undo or switching positions.

Chrome 157 rendered the Small INC state top on a 1264 × 705 canvas with the
viewport's chunks already loaded. At each scale it panned in quarter-square
increments, with four warm-up frames and 24 measured frames. Render timings
cover the JavaScript drawing call. The browser's presentation and GPU time are
additional.

| Camera scale (CSS px/square) | Visible pieces | Median render | 95th percentile render |
| ---: | ---: | ---: | ---: |
| 3 | 10,921 | 3.4 ms | 4.9 ms |
| 8 | 4,244 | 1.6 ms | 2.6 ms |
| 18 | 1,756 | 2.0 ms | 2.2 ms |
| 36 | 230 | 0.3 ms | 0.5 ms |

Committing a warm camera change took at most 0.2 ms at the 95th percentile
across the measured scales. The warm frames performed zero per-piece canvas
layout reads and zero playback-status DOM updates. A long generated pipe skips the intervals
covered by fixed components in one pass. On a 1,081 × 1,081-square Small
JZDEC view, median piece enumeration took 11.7 ms in 26
Node samples. All 72 comparisons across three machines, three view widths,
two occupancy states and four draw limits returned the same pieces in order
and the same truncation result. New chunk downloads and heavier boards can
still take longer than a warm camera frame.

## Programmed White response time

The state queen's gate-bishop search checks the first occupied square on each
of her eight rays. Its blocker cache is shared with movement and stays valid
until a move changes the origin or the visible segment. A known escape threat
has one compulsory capture square. White can check that square directly,
trying the eligible guardians and the state queen.

The final clock planner loads when the chosen HALT lock is physically
breached or when a possible pawn-defended clock-bishop exchange needs
verification. The capture checker uses the target's spatial chunks and
the sole defender's guard square in the clock template before loading
the exchange rules.

In the 139-ply four-state entrance replay, Node 22.14.0 took a median of
0.007 ms over 270 warm checks with no target and 1.98 ms over ten warm checks
of the permitted interception, including its safety checks. The 28 full White
decisions during the march had a median of 14.8 ms and a 95th percentile of
102.5 ms. Those include other captures, confinement and route selection.
The first decision included board setup and took 337 ms in Node. Three fresh
Chrome sessions measured the same first interception while local audits were
running. The decision took 558–591 ms. The viewer posts an ordinary browser
task between batches of strategy work. Its longest gap in an 8 ms page timer
was 43–50 ms per run. The maximum round trip for a real pointer input event
ranged from 42 to 61 ms per run.
Run `node tools/benchmark-march-bishop.js` to repeat the measurement or add
`--browser` to time the first interception and an 8 ms timer in headless Chrome.
[Benchmark](../tools/benchmark-march-bishop.js) · [Replay the position](http://127.0.0.1:4173/victory-march-review.html?collection=four&game=four-state-machine/transitions/transition_entrance_r.txt@308,54/interior-1&case=four-state-entrance-bishop)

At a breached HALT clock, White may need to check whether a bishop can take
the shielding pawn and whether a guardian can recapture. Guardians considering
the same White move share the board after that bishop capture. White’s proposed
move and the bishop capture each get their own safety check. A fork can reuse
the preceding checks only if every move in its prefix is the same history
entry. Undo followed by replaying the same move forces a fresh check.
[Lower shield at ply 596](http://127.0.0.1:4173/victory-march-review.html?collection=clock&game=halt-clock-wait&case=lowerShield-34-1&run=1&ply=596) · [History and cancellation tests](../test/march-clock-shield-defense.js)

At first activation the march can load an index of possible confinement
violations in each original template. A SHA-256 check matches the material and
rule inputs. White checks each relevant line against the placed components
and sparse board changes. Where placements overlap, their actual chunk
records determine whether a White piece supplies a capture that was absent
from the isolated template. This includes repeated wall tiles and pieces
projecting across a component edge from a generated pipe. The template index
takes 4,444 gzip bytes. Changed templates and browsers without WebCrypto
compute the original geometry directly. Generate the index with
`node tools/build-march-setup-witnesses.js` and check it with `--check`.
[Index generator](../tools/build-march-setup-witnesses.js)

The first march on each board also reads its placement chunks. The four-state
setup check took 143 ms for 5,302 placements and four chunks (24,781 gzip
bytes). Universal took 9.93 s for 1,092,170 placements and 126 chunks
(5,923,522 gzip bytes), and Game Simulator took 8.21 s for 1,458,648
placements and 174 chunks (7,939,938 gzip bytes). These one-time local
measurements include parsing and cooperative yields under concurrent test
load. Fetching uncached chunks over a network can add time. Subsequent march
turns reuse the verified geometry and check the squares changed by play.

A trial board copies the sparse state for a verified prefix of the same
move objects. The responder checks subsequent plies and editor overrides
against that board. In the 20-state Collatz game `collatz-20-jz-entry`, the
upper-wall decision at ply 157 took 295 underlying square reads and four
neighborhood safety checks. In a Node measurement it took 234 ms, with a
maximum gap of 79 ms in an 8 ms timer. Timings vary with host load.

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

At ply 161 of `critical-crossing`, headless Chrome 157 selected the exit
from (162, -1166) to (164, -1168). Including worker startup and the transfer
of the first result, the decision took 1,404 ms. An 8 ms page timer fired
155 times during the calculation, with a maximum gap of 133 ms. Later
decisions reuse that template's classification.

The main viewer loads White's release rules after a Black deviation needs
them. The viewer, sandbox and release audit check the same physical moves.
The selector consults fixed component routes, the current occupancy and the
capture and confinement rules. Missing coverage returns a result for the
current turn. The worker reuses the original component geometry and receives
current blockers on every request. A failed worker settles its pending requests.
A release worker that stops responding is terminated after 12 seconds.

The November 24 run used Node 22.14.0.
Each position had one first-use measurement and eight subsequent decisions.
The assembled INC line played nine White moves. The other two fixtures
queried the same board nine times. The timer runs inside Node around each
call to select a White response.

| Position | First response | Median subsequent response |
| --- | ---: | ---: |
| Regular transition entrance, queen at (22,11) | 24 ms | 2.13 ms |
| Isolated file with no programmed response | 6 ms | 0.037 ms |
| Assembled INC gate after a remote Black move | 97 ms | 8.26 ms |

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
