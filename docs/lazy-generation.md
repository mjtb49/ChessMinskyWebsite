# Streamed generation and position loading

Export streams fixed components, and the browser loads the spatial chunks it
needs to draw and play the selected machine.

## Main viewer download

A cold visit to Small INC through its first playable preview used
**90,171 gzip bytes**, 639 bytes above the December 9 build. The first
move and its reply preview required no extra download. The two billion-piece
presets now encode each regular chunk using its coordinates, counts,
placement format and full geometry digest. The decoder reconstructs both
filenames and preserves custom filenames and extra fields. The build
compares every expanded record with the original.
Universal's compressed manifest fell from 20,044 to 18,695 bytes and the
Simulator's from 25,723 to 23,704. The viewer fetches the position
editor and clipboard worker client on first use. The Pages
build minifies scripts and styles while preserving module
and worker URLs. On December 10, 2026, Chrome
158.0.8127.108 loaded the site at a repository subpath, in a 1280 × 800
window with its network cache disabled. Each row counts the additional
HTTP response-body bytes for that action.

| Action | Requests | Uncompressed bytes | Gzip bytes |
| --- | ---: | ---: | ---: |
| Open Small INC and wait for the first preview | 31 | 293,362 | 90,171 |
| Play the first move and display Black’s reply | 0 | 0 | 0 |
| Enable reviewed capture squares after that move | 34 | 771,634 | 130,592 |
| Switch to the four-state preset and play its first move | 5 | 20,599 | 5,123 |

In the final all-presets pass, switching to Universal transferred a further
28,595 gzip bytes and playing its first move took 29 ms with no further
download. Switching to the Simulator transferred 31,453 gzip bytes. Its
first move and reply took 68 ms and fetched 1,139 gzip bytes. These switches
reused assets loaded earlier in the session.

Assembled machines load the 22 transition and clock bindings they traverse.
The full catalogue adds eight individual instruction gates and turns for reviews
and local play. Fetching that catalogue on demand saved 1,119 gzip bytes at
startup in the component-catalogue comparison. Historical component names
also load when a review or the zoomed-out board needs labels. Deferring the
two naming modules saved another 1,529 gzip bytes from the build that added
long-history Undo checkpoints. The final build with background history checks
added 471 gzip bytes to that naming-module build. The first programmed move
required no download.

The local preview server supports conditional requests for previously
downloaded files. An unchanged, cached representation receives HTTP 304.
The White responder loads its catalogue when a continuation needs a route.
The catalogue of 298 physical routes takes 6,300 gzip bytes
(74,019 uncompressed) when requested. It contributes zero bytes to the
default machine's first move.

The main viewer loads a 58,390-byte catalogue of all 56 component templates
(8,364 gzip bytes). It encodes repeated ranks once and expands templates and
their occupancy indexes on demand. Switching presets reuses the indexes for
that shared catalogue. All 66,260 piece records round-trip in
their original order. The review pages and their workers now load the same
packed catalogue. The expanded catalogue is 1,183,436 bytes (143,943 gzip) and remains
available to repository tools. A clipboard request passes the original packed
catalogue to the worker. The worker expands it and serializes the clicked
position or game. Previously the click handler expanded and cloned all 66,260
piece records before it could start the clipboard write.
[Measured exports](audit-storage.md#pausing-playback-and-copying-a-position)

On a machine with a Black king, the
recorded line checks for a legal king capture with the sparse board. The full
White strategy loads for a physical king capture, a deviation response or the
background history check after 128 plies of machine play. Custom-machine
validation loads when a saved machine exists or
the player uses the editor.

The editor form and its stylesheet also load on the first Create, Copy or
Edit action. The viewer reuses both after the dialog closes. Deferring them
removed 5,292 uncompressed bytes (922 gzip bytes) from the first visit.
[Transfer measurements and editor checks](audit-storage.md#position-editor-assets)

Black’s responder and the green overlay share approved reviews by geometry.
Each catalogue indexes the fixed local board and the original White pawns
once per field. The overlay checks live occupancy, pawn movements and the
current approval after each position change. While a programmed preview is
pending, that preview takes priority over background overlay work.
[Browser CPU profiles and matching checks](audit-storage.md#capture-overlay-work-during-a-programmed-decision)

The Pages build publishes a small index and one content-addressed file per
review. The source server (`npm run web`) serves the same representations
from the canonical approval bundle, updating them after local edits. A plain
static server pointing at `src/` can use the full bundle as a fallback.
Each downloaded review goes through the same validation as a bundled import.
When the overlay fetched the full approval bundle, this action required
289,071 gzip bytes and the four-state switch required another 52,037.

Repeated capture rows share one copy, and the tab can reuse the decoded catalogue on another machine. Other
machines, panning into new chunks, and opening debugging tools have their own
request sets.

A direct link to a gate game, a four-state interior, or a first-departure fixture loads that review collection independently. The HALT-clock and crossing-rook reviews reuse the four-state histories. Each loads its own game endings on demand. The standard 30-game download supplies its own games and the alternative raids, wall-opening sacrifices and interpositions that share those histories. Background workers play the chosen local defenses, simulate register captures and reconstruct departures.

### Reproduce the measurement

```sh
npm ci --ignore-scripts
npm run build:pages
node tools/web/measure-viewer.js --built
node tools/web/measure-viewer.js --built --all-presets
```

After the four actions above, the all-presets check switches through the
ten machines in the same tab. It accepts the displayed input where required
and disables animation. Each switch fetched one manifest. The switch
bytes include that manifest and any other newly downloaded resources.
Times include local transfers, rendering and calculation through each preview.

| Preset | Switch (ms) | First move and reply preview (ms) | Switch (gzip B) | First move and reply preview (gzip B) |
| --- | ---: | ---: | ---: | ---: |
| Small INC | 118 | 23 | 3,404 | 0 |
| Small DEC | 124 | 28 | 3,708 | 0 |
| Small BLACK I/O | 153 | 20 | 3,720 | 0 |
| Small WHITE I/O | 211 | 18 | 3,432 | 0 |
| Four-state | 190 | 33 | 5,123 | 0 |
| Four-state with clock | 219 | 20 | 5,236 | 0 |
| Collatz True | 251 | 33 | 6,891 | 0 |
| Collatz False | 77 | 70 | 6,072 | 75 |
| Universal Minsky Machine | 321 | 40 | 28,433 | 0 |
| Halting Game Simulator | 205 | 149 | 32,747 | 7,056 |

These end-to-end timings include other checks on the host. The switch
and first move together transferred 28,433 bytes on Universal and 39,803
on the Simulator. The corresponding December 9 measurements were 29,782
and 35,543 bytes. Each total includes resources requested by the viewer in
addition to the manifest. [December 10 checks](audit-storage.md#december-10-billion-piece-playback) · [Earlier download evidence](audit-storage.md#december-9-preset-downloads)

An earlier browser benchmark played 977 plies across the ten machines. It opened the
capture overlay, switched tabs during a move, resized the board and exercised
input, Pause, Undo and replay. Across 967 foreground requests for a fresh
programmed decision, the median wait was 0.3 ms and the 95th percentile was
0.9 ms. The longest wait was 25.8 ms on Collatz False at ply 97. Another
33 requests crossed or started in a hidden tab. These elapsed times include
asynchronous work and browser scheduling. Before the overlay began reusing
its reference geometry and giving a pending move priority, the same test
measured a median of 0.6 ms, a 95th percentile of 18.9 ms and a maximum
of 286.5 ms on Collatz False. Each run used a fresh Chrome profile.
[Final samples](audit-storage.md#pausing-playback-and-copying-a-position) · [Earlier run and reproduction](audit-storage.md#sustained-viewer-playback-and-interrupted-lookups)

On a 170-ply BLACK-input deviation, three fresh Node processes per revision
replayed the same 85 programmed White decisions and verified every chosen
move. In that earlier December 2 comparison, run medians ranged from 5.6 to 5.8 ms
and 95th percentiles from 30.1 to 42.3 ms. The first exposed-register
decision took 203–213 ms. On the preceding revision, the corresponding
ranges were 5.3–6.7 ms, 29.1–34.7 ms and 192–237 ms. These timings
measure strategy calculation alone, after the main line reaches the input.
[Paired samples](audit-storage.md#conditional-inputs-and-register-raids)

In the unclocked four-state game where Black first deviates on ply 2,
White's wall departure on ply 221 triggered all original defender chains
in JZDEC State Bottom. The register landing has no original White attacker.
Play now checks the live capturers at that square immediately. Six
alternating browser runs on the same Pages build timed the move at
1,195–1,246 ms using the preceding lookup and 75–107 ms with the revised
lookup. All six games reached the recorded king capture on ply 297.
Five complete browser replays of clocked and unclocked marches reproduced
811 physical plies. Across their 358 post-deviation White decisions, the
median calculation took 4.65 ms, the 95th percentile 31.9 ms and the
slowest cold queen-release decision 236.2 ms.
[Classifications, timing samples and reproducer](audit-storage.md#original-white-control-before-a-register-capture)

Black's first reply to a late White state-queen departure took 400 ms
at Universal ply 4,000 and 442 ms at Halting Game Simulator ply 12,000.
The preceding implementation took 2,927 and 14,507 ms respectively. The
three paired Node runs per board included selecting the physical defense
from the real playback history. Every tested reply was unchanged.
[Black-response profiles and replay bounds](late-white-departures.md)

The large presets share instruction graphs across translated copies of the
same gates. In the December 9 comparison, warm Black decisions to close a
lock took 22.5 ms on Universal and 23.3 ms on the simulator. The first
lock decision, including indexing and local chunk reads, took 678 ms and
1,007 ms respectively. Accepted queen sacrifices have a separate local
catalogue cost. [Paired timings and scope](late-white-departures.md#large-preset-departures-at-seven-more-turns)

On a late Black departure, White checks each previously unaudited physical
ply. The replay indexes identities as actors move and verifies both endpoints
before accepting a quiet move as harmless. It verifies a saved Undo board at
each checkpoint or changed setup. Nearby checked positions survive short
rewinds and alternate continuations. A fresh audit still grows with the
length of play. A Chrome profile took 4.12 seconds to check the first 239,318
plies of the Halting Game Simulator, then 55 ms to check the two new plies
on the following White turn. These timings isolate the historical invariant
check from move selection and march confinement.
[Replay measurements and parity checks](audit-storage.md#long-histories-at-the-simulator-black-input)

After a deviation, White can inspect a copy of the recorded route. The
copy now attaches each confirmed WHITE count as it visits that count's
original chapter. On Small WHITE I/O after 48,001 physical plies, copying
2,162 chapters and 242 confirmations took 0.61 ms median, down from
4.72 ms when each copy searched the preceding chapters for its input.
At 8,001 plies the same measurement went from 0.66 to 0.13 ms. All
confirmations and their original prompted moves matched on both copies.
[Timing samples and reproduction](audit-storage.md#conditional-inputs-and-register-raids)

The clock-pawn button, recorded clock gates and the march's deadline
reset now follow the original pawn from the latest retained 128-ply
checkpoint. On Small INC and Small WHITE I/O at ply 48,063, this reduced
the median lookup from 4.54 and 4.57 ms respectively to under 0.003 ms.
Previous state visits are also available directly from their prepared
chapters. Looking up the current visit at the same ply took under 0.001 ms
on each machine, compared with 0.077 and 0.188 ms to rebuild the complete
list of boundaries. These paired Node timings measure individual lookups.
Across the two machines and the Halting Game Simulator, both results
matched the full-history calculations at 6,508 sampled positions each,
including 208 Undos and their manual replays.
[Histories and timing samples](audit-storage.md#quiet-register-starts-and-long-playback)

The measurement uses Node.js 22 or later and a local Chromium browser.
It serves the built artifact at `/ChessMinskyWebsite/` and negotiates gzip
for JavaScript, CSS, HTML, JSON and SVG. To inspect an individual action,
start `npm run web -- --built --project-path` and open the printed URL. The
following DevTools expression sums the document and its same-origin resources,
including dynamically fetched position chunks.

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

Chromium's Resource Timing entries report compressed and decoded sizes.
The local server uses gzip level 6. Browser size affects the visible chunks.
GitHub Pages can negotiate a different transfer encoding. Headers, TLS
framing and browser cache metadata are outside the measurement.

Playback reuses the component cursor through the last matching physical
move. Undoing that move rebuilds the cursor from the surviving history.
When the viewer explores a future line, its next move gets a separate
actor map. On Node 22.14, 2,000 synchronization calls at ply 36 of Small
BLACK input dropped from 58,000 edge resolutions to zero and from 64 ms to
5 ms on this host. At the first White deviation on ply 37 the same calls
went from 61 ms to 4 ms. These times cover history synchronization alone.
[Cursor regression](../test/playback/component-lines.js), [speculative replay tests](../test/strategy/white/white-mainline-continuation.js)

Playback now compiles instruction lines as their states are visited. Seven
fresh stores per version timed attachment with the manifest already parsed
and move validation disabled. On Node 22.14.0, median attachment time on
Universal fell from 44.31 to 8.01 ms. On the Halting Game Simulator it fell
from 42.82 to 4.37 ms. The timer ended when the playback object was ready,
before the first move. [Per-run timings](audit-storage.md#december-2-pages-build-and-browser-measurements)

### Decoding a long game

The viewer, recorded playback and Black responder share the current positions
of the state and register queens. Each physical move extends their decoded
history. After Undo or a new branch, a checkpoint keyed to an actual move
limits the replay to the suffix after the last surviving 128-ply boundary.
Each caller receives a separate copy of the decoded coordinates. Independent
review histories can still be decoded from their first move.

Three paired runs played 12,000 legal plies on the 521-state simulator and
then undid 192. All six runs produced the same digest of moves, registers,
capture locations and state indices. The median of the three run medians
for decoding near the end fell from **4.90 ms to 0.016 ms**. During Undo it
fell from **5.58 ms to 0.054 ms**. The final 1,000 validated moves took a
median **348 ms**, down from **940 ms**, excluding the separate measurements
of the decoder. These are local Node measurements with placement data in
memory. [Timing samples and reproduction](audit-storage.md#generated-machines-and-long-playback)

### Large machine manifests

The Pages build publishes a compact manifest when it saves at least 2,048
gzip bytes. The viewer expands its component, generated-line, state and
state-entry tables in their original order. Format 2 also encodes lists of
register rays, register squares and input squares as columns when this saves
gzip bytes. The reader also accepts format 1. Each build decodes the published JSON
and compares every field with the canonical manifest. A missing or invalid
compact asset falls back to `manifest.json`. A cancelled load stays cancelled.

| Preset | Canonical JSON | Compact JSON | Canonical gzip | Compact gzip |
| --- | ---: | ---: | ---: | ---: |
| Collatz True | 31,098 B | 15,332 B | 6,527 B | 2,392 B |
| Collatz False | 38,442 B | 19,700 B | 7,889 B | 2,653 B |
| Universal Minsky Machine | 775,739 B | 334,895 B | 134,323 B | 20,044 B |
| Halting Game Simulator | 1,013,313 B | 421,114 B | 172,596 B | 25,723 B |

The decoder costs 1,159 gzip bytes and is shared with column-encoded
placement chunks and ray indexes. The four filenames add 79 gzip bytes to
the shared position catalogue. The other six presets and the source catalogue
load their ordinary manifest directly. The December 9 check reconstructed
all four compact manifests field for field with the published runtime, also
checking the previous decoder format and the ordinary-URL fallback for each.
[Download evidence](audit-storage.md#december-9-preset-downloads)

### Published placement chunks

The ten presets contain 2,623,296 ordered placements. Many consecutive
placements use the same template along a file, rank or diagonal. During the
Pages build, a group with consecutive IDs and a regular coordinate step can
be stored as its first placement, count and stride. Where IDs skip or
template placements interleave, the build also tries encoding the four
columns of the run starts and their strides separately. This reuses the manifest decoder and keeps
the original order, including overlapping placements. Each packed chunk must
expand to the original tuples and save at least 256 gzip bytes.
The build verifies every packed alternative before writing its URL to the
published manifest.

Across all presets, 294 chunks qualify. Downloading every placement chunk
once with gzip takes 163,223 bytes, down from 1,000,488 with the earlier
run encoding and 14,221,847 with the original arrays. A visitor only
loads the chunks required by the selected machine and viewport. The artifact
ships the original chunk URLs as well, adding 1,788,410 uncompressed bytes
for the packed alternatives. Existing consumers can continue reading
`chunk.file`. A browser whose packed asset is unavailable retries that URL.
Custom machines continue using their in-memory arrays.

For machines with at least 100,000 placements, the build publishes a ray
index with the bounds of each template's placement origins in each chunk.
A long-ray query uses these bounds and template geometry to skip chunks
that cannot affect the answer. Universal's 297 bounds take 7,040 bytes
(2,470 gzip). The simulator's 372 take 8,513 bytes (2,955 gzip). The ray
index reader costs 781 gzip bytes and the digest helper 536 gzip bytes.
They load on demand.

On HTTPS or localhost with Web Crypto, the reader checks the ray index's
SHA-256, machine ID and ordered chunk hashes. It falls back to the full
candidate set when it cannot verify the index. It checks each downloaded
chunk's decoded placement order against its manifest hash. A stale packed
chunk triggers a retry at the ordinary URL. Each board retains up to
1,048,576 characters of verified serialized chunk data, using the compact
form where available. Revisiting an evicted placement array can then decode
the saved body without another fetch or digest. The check reproduced all
2,623,296 placement tuples and all 669 ray-index bounds from the ordinary
chunk files. [Checks and reproduction](audit-storage.md#december-9-preset-downloads)

## First programmed replies after a deviation

The published White queen-release worker bundles its static imports and loads
optional modules on demand. The page supplies the verified original interior
regions and sparse updates around the local release board.
[Simulator timing and transfer measurements](simulator-response-time.md)

An earlier build bundled the local planner and its route tables while sharing
board geometry and capture-policy module URLs. In 20 alternating cold-cache selections across five
physical four-state branches, Chrome requested 42 resources during the first
release decision, down from 53. Compressed response bodies totaled 64,911
bytes, down from 66,321. Median decision time across the ten selections per
build fell from 389 to 339 ms. At entrance ply 71 the two decisions took
256 and 277 ms, compared with 370 and 359 ms before bundling. Individual
timings varied with machine load. The published worker replayed all five
games through king capture, covering 811 plies with shared prefixes.
[Measurement and reproduction](audit-storage.md#first-queen-release-worker)

Black now checks whether a physical actor can capture the live state queen
before looking up the signed sacrifice certificate. For the loose-pawn check,
the responder reads the ordinary template placement and the neighboring
landing squares. A mobile White pawn still triggers the approval and identity
checks. Repeated pipes and the horizontal connector retain their reviewed
geometry.

On the 521-state Halting Game Simulator, nine paired Node runs after each
recorded prefix gave these median Black decision times. Each measurement used
a new responder and store with the position chunks already in memory. The two
source versions ran in alternating order and selected identical moves and
reasons. [Source snapshots, full timings and replay](audit-storage.md#joint-interiors-and-state-queen-departures)

| Recorded plies before White departed | Before | After |
| ---: | ---: | ---: |
| 20 | 182 ms | 108 ms |
| 54 | 255 ms | 112 ms |
| 108 | 175 ms | 122 ms |

On November 29, Chrome 158 played the actual first programmed White and
Black replies on three built-in machines. White departed with the original
state queen from the initial position. In the other branch, Black moved a
register queen after the first recorded White ply. Each row used three
fresh browser profiles. The first decision includes loading the responder.
The next column is the median of nine recalculations after invalidating the
viewer decision on the same board. Every resulting move was legal.

| Preset | Responder | First decision median | Recalculation median | Additional gzip body bytes for the first reply |
| --- | --- | ---: | ---: | ---: |
| Small INC | Black | 165 ms | 9 ms | 85,509 |
| Small INC | White | 342 ms | 14 ms | 142,534 |
| Four-state | Black | 132 ms | 5 ms | 82,918 |
| Four-state | White | 455 ms | 44 ms | 140,590 |
| Halting Game Simulator | Black | 338 ms | 20 ms | 88,695 |
| Halting Game Simulator | White | 396 ms | 21 ms | 161,402 |

Each profile also requested the current preview 1,000 times. Median
per-call averages ranged from 0.4 to 1.8 microseconds. The local server counted
response bodies from the physical departure through selection, including
worker requests. All 54 recalculations transferred zero bytes. The Windows
host was finishing repository checks. The three cold Game Simulator results
were 409, 338 and 235 ms for Black and 448, 388 and 396 ms for White.
Chrome reported zero main-thread tasks of at least 50 ms during those first
Black calculations and a longest task of 52 ms for White. These samples
cover the selected opening departures. The separate
march benchmarks below exercise later capture and route decisions.

In a clocked BLACK-input game, Black used a second register to defend the
queen on X. Three fresh Node 22.14.0 processes each replayed all 123 White
responses through king capture. Across the 369 decisions, median selection
time was 4.9 ms and the 95th percentile was 25 ms. The cold first
response took 317–337 ms. Each selection used the viewer's programmed
action and was compared with the saved move. These timings exclude browser
rendering and network transfer.
[Timing samples and replay](audit-storage.md#physical-forks-at-the-black-input-prompt)

After the test, construction and browser-smoke jobs finished, six further
fresh Game Simulator profiles measured cold Black replies of 189, 179 and
178 ms and cold White replies of 222, 309 and 404 ms. Median warm
recalculations were 10 ms for Black and 13 ms for White. All six selected
the same moves as the earlier profiles and transferred the same first-use
response bodies.

The Game Simulator supplies 32,335 authored defense rules. Black collects
the original register-pawn targets once per rule set and checks the
current threats each turn. An empty bishop-threat list requires no scan,
and an original bishop can require a return to its starting square only
after a physical departure. [Benchmark archive](audit-storage.md#browser-timings-for-the-first-programmed-replies)

On the same Game Simulator board, the previous and optimized selectors
alternated for eight pairs in each of three Chrome profiles. All 24 pairs
chose the same bishop, destination and reason. Median warmed calculation
fell from 92.85 to 26.75 ms.

The viewer also yields to input while building the original defense index.
It publishes the index after the last rule and abandons a partial index if
the position changes. On the same board, three fresh index builds per mode
produced the same 32,335 rules. The median longest gap in an 8 ms page
timer fell from 90 to 25.5 ms for indexing alone and from 143.2 to 40.5 ms
for the full selector with a cold index. The latter selected the same
physical move in all six trials. Its median total duration was 143.2 ms
with synchronous indexing and 139.1 ms with cooperative indexing.

## Export and custom builds

`StateMachineBuilder` emits components through its `onPart` callback.
`tools/catalog/export-web-positions.js` uses `retainParts: false` and a bounded disk
spool, writing one spatial JSON chunk at a time. Repeated pipes and generated
lines are represented algebraically rather than expanded into every piece.

The manifest contains template references, component-chunk locations, bounds,
markers, generated lines and register rays. `src/construction/web-position.js` supplies the
shared representation. Browser custom builds use the same construction in
`src/viewer/custom-position-worker.js`; generated chunks are held locally rather than
fetched from the bundled HTTP catalog.

The geometry builder still eagerly constructs its collision index and several
derived component families, including wall atoms and intersections. Streaming
avoids a second full component list; it does not make total build cost or memory
proportional only to the number of machine states.

## Browser queries

`src/chess/position-store.js` exposes the current provider operations:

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

The two ends of a legal move can be farther apart than JavaScript's largest
exact integer. Long segments are split at exact squares. The capture selector
uses the coordinates of the first occupied square found by the search. This
also keeps adjacent destinations distinct when their distances round to the
same number. [Move and capture checks](../test/chess/game.js)

Area queries and rendering reuse the chunk's spatial index. They retain
the placements that can mask a generated pipe anchor beyond the requested
squares. In the 139-ply four-state bishop benchmark, including its repeated
bishop checks, 518 such queries returned 5,656 placement records in total.
Returning the full chunks passed 1,758,223 records to their callers. On machines
with at least 256 generated lines, each rank, file and diagonal indexes
the intervals occupied by its pipe anchors. A local move can build this
index for one chunk. Longer moves share the machine's index. Lookups allow
for offsets from each anchor and preserve source order where pipes overlap.
A ray travelling along a masked pipe skips to the edge of each
overlapping component. The eight-direction regression crosses two adjacent
billion-square masks and finds the first visible pawn beyond them.
[Ray regressions](../test/chess/position-store.js)

The outside file `x = -26` on Universal passes through 328,458 placement
rectangles. Of these, 328,258 are copies of one wall tile with an empty first
file. The blocker search uses the occupied bounds of each template. It uses
the complete physical rectangles to decide which pipe anchors they mask.
When several chunks supply a piece on one square, a ray and a point lookup
use the same placement precedence from either direction. A sparse piece
already on a ray can bound the placement search. Repeated searches of a
long segment recheck its sparse edits, including after Undo.

On December 9, 1,600 stock-preset queries matched the previous store.
Another 7,680 seeded queries matched an independent square-by-square walk.
Across seven alternating Node 22.14.0 runs with decoded placements in memory,
repeating the same 160 rays took a median 4.41 ms on Universal and 4.41 ms
on the Simulator. The previous store took 143.10 and 228.33 ms respectively.
The repetition exercises the segment cache. Acquiring geometry for a new ray
and loading a cold chunk take additional time.
[Query inventory and timing samples](audit-storage.md#viewer-ray-queries-on-the-ten-presets)

Two runs played the same 4,096 consecutive physical main-line plies per
machine. Median programmed previews took 0.165–0.169 ms on Universal
(1,323,165,101 pieces) and 0.104–0.111 ms on the Simulator
(2,106,382,126 pieces). Their 95th percentiles were 0.552–0.601 and
0.342–0.368 ms. The slowest previews took 45 and 39 ms.
The 95th-percentile time to commit the physical move was 4.92–7.35 and
1.14–2.83 ms respectively.
These Node runs used the viewer's programmed controller with decoded placements,
including king-capture checks and full move validation.
[Playback inventory and timing samples](audit-storage.md#viewer-ray-queries-on-the-ten-presets)

On all ten presets a comparison at seven component centres per machine
checked 420 drawings (three view widths, two draw limits and sparse overrides)
and 280 ray queries. Every ordered drawing, truncation flag and first blocker
matched the full candidate scans.

### Panning and zooming

For a wide viewport the store intersects each finite generated line with the
view and orders it by its first visible chunk. In a Node 22.14.0 check with
two generated lines, a 16,384-square-wide view covered 65,536 chunks and drew
215 pieces. Across five cold stores, median enumeration fell from 154.47 ms to
0.48 ms. The chunk-order regression also compares clipped views with the
smaller-window implementation. [Viewport regression](../test/chess/position-store.js)

The main viewer coalesces camera input into the next animation frame. It
reuses viewport dimensions, scaled piece images and position-dependent
landmarks while the camera moves. Animation and overlay redraws reuse the
visible piece list while the game, position version and visible square bounds
match. A partially loaded field is queried again after its chunks arrive.
Move history appends new rows and removes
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

On December 2, Node 22.14.0 replayed the 139-ply four-state bishop line
to king capture. Across 28 White march decisions, the median was 5.1 ms
and the 95th percentile was 31.4 ms. Node selected the first interception
in 15.5 ms. On the built site Chrome selected the same capture from
(334,64) to (331,64) in 22 ms. The 8 ms page timer recorded no tick during
that decision. [Timing logs](audit-storage.md#december-2-pages-build-and-browser-measurements)

Run `node tools/diagnostics/benchmark-march-bishop.js` to time the entrance-bishop interception on the current four-state program. The benchmark checks the prescribed physical moves through king capture. Add `--browser` for Chromium's first decision and the longest gap on an 8 ms page timer. [Benchmark](../tools/diagnostics/benchmark-march-bishop.js) · [Play the bishop defense](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four&game=four-state-machine/transitions/transition_entrance_r.txt@308,54/interior-1&case=four-state-entrance-bishop)

At a breached HALT clock, White may need to check whether a bishop can take
the shielding pawn and whether a guardian can recapture. Guardians considering
the same White move share the board after that bishop capture. White’s proposed
move and the bishop capture each get their own safety check. A fork can reuse
the preceding checks only if every move in its prefix is the same history
entry. Undo followed by replaying the same move forces a fresh check.
[Lower shield at ply 596](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=clock&game=halt-clock-wait&case=lowerShield-34-1&run=1&ply=596) · [History and cancellation tests](../test/march/clock/march-clock-shield-defense.js)

At first activation the march can load an index of possible confinement
violations in each original template. A SHA-256 check matches the material and
rule inputs. White checks each relevant line against the placed components
and sparse board changes. Where placements overlap, their actual chunk
records determine whether a White piece supplies a capture that was absent
from the isolated template. This includes repeated wall tiles and pieces
projecting across a component edge from a generated pipe. The template index
takes 4,453 gzip bytes. Changed templates and browsers without WebCrypto
compute the original geometry directly. Generate the index with
`node tools/march/evidence/build-march-setup-witnesses.js` and check it with `--check`.
[Index generator](../tools/march/evidence/build-march-setup-witnesses.js)

On the two largest stock machines a 302-gzip-byte index supplies the candidate
actor origins and contact squares from a complete scan of the original joins.
The viewer verifies the templates, generated lines and chunk partition, then
compares the ordered root of the published placement hashes with the indexed
scan. Each downloaded body is verified when first used. A mobile White queen
can offer a lock exchange only at her actual square, so the responder checks
the placement at that square on demand. An edited in-memory layout goes
through decoded-tuple verification. A changed layout, missing index or
unavailable WebCrypto falls back to the full join scan. That scan groups White pipe segments by
file, rank and diagonal to find potential contacts at the edges of placed
components. Both paths check sparse edits, actual moves and threatened actors
on the live board. Subsequent march turns reuse the original geometry.

| Machine | Physical placements | Chunk requests | Gzip chunk bytes | Cold Chrome setup | Longest gap on an 8 ms timer |
| --- | ---: | ---: | ---: | ---: | ---: |
| Four-state | 5,302 | 4 | 1,576 | 1.468 s | 153 ms |
| Universal Minsky Machine | 1,092,170 | 0 | 0 | 0.206 s | 99 ms |
| Halting Game Simulator | 1,458,648 | 0 | 0 | 0.055 s | 53 ms |

The December 9 Chrome 158 measurement used a local gzip server with its
browser cache disabled. The December 2 build needed 126 placement requests
on Universal and 174 on the Simulator for the same setup. Network latency
and concurrent work affect elapsed time. The table measures preparation for
assembled confinement in isolation. [Full move timings](validation.md#browser-time-for-a-programmed-white-response)
and [raw browser records](audit-storage.md#december-9-browser-replays-and-register-probes)
cover the complete responder. In the earlier representation benchmark, decoding the full
placement data from memory in five alternating Node runs took a median
77.3 ms on Universal and 76.2 ms on the Simulator. The previous run format
took 87.2 ms and 75.4 ms respectively. The main transfer gains are independent
of those timings. [Size comparison and samples](audit-storage.md#placement-downloads-and-cold-register-responses)

In the earlier march setup benchmark, under concurrent test load Node 22.14.0 took 1.69 s and 2.25 s on
Universal and the Simulator. The original implementation took 36.35 s and
26.28 s on this host. Forcing a fresh full join scan with the new segment
lookup took 6.66 s and 3.14 s. The full scan matched every indexed candidate
and all 1,948 and 2,520 lock targets on the respective machines.

Run `node tools/march/evidence/build-march-assembly-index.js --check`
to compare the original joins with the compact index. Omit `--check` to
regenerate it after construction changes. Run `npm run build:pages` then
`node tools/diagnostics/benchmark-march-setup.js --built` for cold browser timings.

A trial board copies the sparse state for a verified prefix of the same
move objects. The responder checks subsequent plies and editor overrides
against that board. In a measurement of `collatz-20-jz-entry` made with the
earlier four-state prelude, the
upper-wall decision at ply 157 took 295 underlying square reads and four
neighborhood safety checks. In a Node measurement it took 234 ms, with a
maximum gap of 79 ms in an 8 ms timer. Timings vary with host load.

The live viewer yields to browser input during target selection, vacancy
search and escorted travel, and cancels a decision after the position changes.
The 12 ms interval between opportunities to yield is a scheduling target.
An individual geometry or safety check can take longer.

When a register-queen encounter needs a template's original exposure
classifications, the Pages worker requests that template's classifications
and ordered defender squares. The build compares all 15,550 entries in
30 templates against the full classifier. The largest individual download
is 9,920 gzip bytes. The worker verifies SHA-256 for both the actual template
geometry and the fetched data. An edited template, a missing or mismatched
asset, or a source checkout runs the classifier in the worker. The viewer
checks the actual occupants, captures and blocker replies on the live board.
Cancelling a pending request or replacing the position releases the worker.
A worker failure or 30-second timeout on a still-current position falls back
to the synchronous classifier, which can briefly block input.

Run `node tools/web/measure-viewer.js --built --all-presets --exposures` to
measure the first playable preview and cold classification requests.

In three alternating Chrome comparisons per template, the median wait for
the JZDEC State Bottom classification fell from 441 to 27 ms. BLACK Input
fell from 118 to 16 ms, JZ from 138 to 20 ms, and Pipe-R with a leak from
83 to 18 ms. Each comparison used the same worker entry and compared every
classification and designated defender in order. These timings cover one
part of a programmed reply. [Paired browser measurements](audit-storage.md#placement-downloads-and-cold-register-responses)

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

Run `node tools/diagnostics/benchmark-white-response.js` from the checkout. To compare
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
