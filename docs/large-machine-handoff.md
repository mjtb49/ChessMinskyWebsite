# Large-machine debugging handoff, December 20, 2026

Work is in the working tree based on f9381ba. Include the untracked source,
tests and tools when reviewing the diff. Nothing was pushed or deployed.
The user requested an early wrap-up. All results below are bounded, from
successive development snapshots. No proof covers every deviation, nor is
every cold decision below a second.

## Resume here

1. Check the existing jobs before starting new ones. In `.tmp/dec20/`,
   `finish26-universal.txt` and `finish26-game-simulator.txt` are delayed
   attacks on **pre-repair** wave26, 32 per preset. At 16:40:47 UTC 22 and 30
   had finished, with four and two missing replies respectively. Two
   more failures arrived during handoff. **Also replay Universal
   `16143/local/lock/98` and Simulator `25937/station/lock/512`** with
   the same parameters as step 2. Neither has been checked against the
   repair or included in the 48-case matrix yet. The
   original command sessions were 20348 and 85153. Check subsequent
   `finish` lines for new failures. The two large WHITE-input entrance
   comparisons were still on release 5, followed by 7, in
   `entrance-check25l.txt` and `entrance-check25r.txt` (20428 and 13351).
   Sessions may expire. Recover arguments from `handoff-parameters.json`
   keys `finals26` and `check-entrances25.mjs` arguments
   `entrance_l_with`, `entrance_r_with`. Check logs before repeating.
2. First run the two commands below from the repository root. On wave26,
   `13937/register/lock/478` and `23635/station/lock/116` stopped before
   White 14059 and 23757. With the repair, exact saved positions now play
   `rejoin-escort` to (3,43076) and (3,65670). See `handoff13937.txt`
   and `handoff23635.txt`. **Both still require full adaptive replay**.
   Universal 7341 and 8685 and two alternative attacks already ended in
   physical king capture on wave27 (`recover27-universal.txt`).
3. Recheck all 48 cases on current source. The prior 44-case matrix on
   wave24 won all 26 Universal and 18 Simulator games. The new four
   lock cases were added after that run. Use immutable snapshots if
   editing concurrently. The runner checks source fingerprints.

```powershell
node tools/march/probes/probe-large-march.js universal '13937/register/lock/478' 50 8600 1 13 3 6
node tools/march/probes/probe-large-march.js game-simulator '23635/station/lock/116' 50 8600 1 13 3 6
node tools/march/probes/probe-large-march-regressions.js
```

4. Rerun the final checks below. Run browser timings without heavy CPU
   competition. Review the new immutable-history caches under Undo,
   changed branches and editable histories, especially Black gate
   restoration. Add a long locked bishop shuttle regression. Check that
   the two updated published games still reproduce. Keep original
   evidence in ignored storage. **Do not run the archived extended pipe
   search.** No extended pipe work was done.

```powershell
npm test
npm run verify:full
node tools/march/evidence/build-march-assembly-index.js --check
npm run probe:march:counterplay
npm run build:pages
npm run check:browser
node tools/web/check-browser-guis.js --built
node tools/web/probe-viewer-transitions.js --built
node tools/web/probe-state-navigation.js --built
node tools/web/probe-state-interruptions.js --built
node tools/web/probe-viewer-replacements.js --built --slow-network
node tools/web/measure-viewer.js --built --all-presets
node tools/diagnostics/benchmark-preset-march.js --built --starts --verify-undo .tmp/dec20/long23.json
git diff --check
npm run check:size:worktree
```

Run `npm run check:size` on staged blobs before committing. Refresh
`simulator-response-time.md` and `lazy-generation.md` after measuring the
final build. The generated build predates the last source changes.

## Changes to review

- March routing now searches verified multi-leg descents from tall roofs,
  handles staggered locks in the HALT direction, follows diagonal turn,
  merger and crossing exits after opening a wall, and keeps a visitor
  through a different guardian's capture. Side-wall sorties account for
  vacancies created by departing pawns, recaptures beyond a hole, earlier
  openings and travel outside the bottom corners.
- After compulsory captures, escorts can reunite before first lock
  contact or at a blocked clock. Gate retreats check the original entry
  pocket and physical recapture. A pawn advance that blocks an entrance
  can be met by a checked detour through that pawn and the original
  critical target. See [march cases](victory-march.md) and
  [capture exceptions](white-guardian-exceptions.md).
- Placement runs, compact column access, spatial lookup, bounded segment
  caches and sparse edits avoid expanding huge placements. Assembly
  index version 3 adds verified approach limits and register lanes.
  Lock ordering, reachable goals, pawn threats and opening progress are
  cached or filtered before candidate checks. Fallbacks remain for
  unindexed boards and later edits.
- Playback opts into immutable physical moves. Origin checkpoints,
  incremental invariant and march state, shared local release history,
  worker tail messages and gate-only lookups reduce repeated replay.
  Black now caches bishop departures over immutable prefixes and reuses
  the pre-wait queen position on quiet trials. Some work still scales
  with history, changed squares, template geometry or candidate count.
- Pages bundles shared viewer modules, preloads the initial manifest
  and delta-encodes the optional capture overlay. Live approval data
  stays separate. Tests reconstruct all 4,818 rows and 143 configurations.
  The source viewer retains bounded compact strides for large raw chunks.

## Evidence and bounds

All log names below are relative to ignored `.tmp/dec20/`. See
[audit storage](audit-storage.md) for hashes. `handoff-parameters.json`
saves exact opening lists, seeds, benchmark commands and chronological
notes. Its SHA-256 is
`ff687457a31d1d680db0abc92f19104590a395827bbc4f7c8f597cd0ab886e24`.
Earlier notes there are historical. The status above takes precedence.
Once writers finish, `node .tmp/dec20/inventory.mjs inventory` checks game
hashes and king captures and creates a new local inventory. Keep repeats,
short diagnostics, bounds and earlier failures separate from final wins.

- Baseline 2,567 tests and full generation passed, including clocked
  1,323,165,101 and 2,106,382,126 pieces. `suite25.tap` passed 2,621
  before the latest escort and Black edits. `escort27.tap` passed two
  focused cases and `black28.tap` passed all 223 Black tests. Source
  and built six-page browser runs passed at different revisions
  (`gui-source25.txt`, `browser-all5.txt`). Randomized sparse ray checks
  passed 384,000 comparisons with `node .tmp/dec20/oracle.mjs 20261221 800`.
- `early.json` covers 1,523 exploratory runs, 1,389 wins, 69 bounded
  stops and 65 missing replies across 43 distinct configurations.
  Repeated configurations overlap. The original matrix also includes
  a corner search that stalled. Additional turn, merger, pressure,
  gate and tactical probes are recorded by snapshot. New wave22
  `comb22-*.txt` runs won 128 per machine with two-turn lookahead.
  `latch25-*.txt` won 12 per machine. Six forks around ply 100,000
  also won. These groups used separate inputs and bounds.
- `component18-*.txt` checked 4,480 and 4,466 safe Black alternatives
  at 116 and 114 local starting positions. `white19-*.txt` sampled
  White queen departures with radius 7, obtaining 47,775 and 50,054
  replies and 824 and 928 fifty-move endings. `deadlines27-*.txt`
  checked 516 and 534 local Black options at 17 clock deadlines up to
  ply 99,997 without a failed reply. `entrance-check25.txt` matched
  all 24 smaller release comparisons including unsampled evidence.
  Other logs include `generated-*`, `white-side.txt`, `white-sheltered.txt`,
  `black-input1.txt` and `counterplay1.txt` through `counterplay3.txt`.
- `main100-*.txt` ran 100,000 main-line plies per machine with preview
  matching and ten Undo/replay blocks each. Node medians were 0.2 and
  0.1 ms, p95 0.4 and 0.2 ms. Chrome 159 `browser-hot2.txt` measured
  179 Universal and 73 Simulator march decisions, medians 24.2 and
  10.5 ms, p95 79.5 and 70.9 ms. `browser100-23.txt` still had
  409–553 ms first decisions. Cold reconstruction can take seconds.
  Host contention varied. Profile files `cpu24-*`, `cpu25-*`,
  `plan24.txt`, `plan25b.txt` and `perf-b27.txt`, `perf-b28.txt` isolate
  worker and Black costs. Repeat paired before/after runs on an idle
  host using the archived `base-repo` and the same inputs.
- `bytes-before.txt` and `capture6.txt` measured initial requests
  falling from 31 to 12 and estimated gzip bytes from 90,171 to
  84,083. Optional overlay transfer fell from 130,592 to 94,404
  gzip bytes. These measurements predate the final edits.

To reproduce the tactical sample, substitute `game-simulator` and seed
20261422 for the second run. Arguments after the sample are the attack
turn budget, physical ply cap, White input, Black value, offset and
number of turns with second-turn trials. Black chooses among a bounded
set of physical alternatives. Recorded games include the actual line.

```powershell
node tools/march/probes/probe-large-march.js universal sample/128/20261421/13800/3/tactical 150 9600 4 25 11 5
node tools/diagnostics/probe-late-clock-gates.js universal 197 297 497 797 1497 1997 2897 3897 7397 9997 14997 18997 23997 29997 50197 74997 99997
```
