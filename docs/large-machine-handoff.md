# Large-machine debugging and verification, December 21, 2026

Work began on `2de17cf` after the December 20 handoff. The results here
are bounded experiments on successive source snapshots. A game win requires
a physical king capture. Reaching a bishop lock during a local probe is a
separate, shorter test. Neither result proves the strategy for all play.

## Recovery and counterplay

The last December 20 run finished 64 games with six stalls. The two remaining
escort repairs and two later stalled openings were replayed on the updated
source and all four ended in king capture. The first expanded matrix on
`s1` finished all 30 Universal and 20 Simulator games with White wins.
The previous inventory and the full historical failures remain available
in [local audit storage](audit-storage.md).

- Delayed challenges (`s1`) sampled 96 openings per preset. All Simulator
  games and 95 Universal games ended in king capture. The exception at
  `18889/station/escort/136` led to two bishop-defended entrances. The
  repaired route verifies both the supported capture and the immediate
  reply to an exchange. All four initial replays won on `s4`. Two earlier
  bishop offers then revealed a guardian vacancy before arrival. On `s5`,
  159 bishop attacks and one wait reached the lock within the probe bound.
- At Universal ply 18,889, 85 further departures won on `s9`. At Simulator
  ply 239,337, 57 of 59 won on that snapshot. In two openings the second
  register followed the first into the cleared BLACK-input file and White
  stalled. The repair rechecks the remainder of the release after the
  register capture. Both affected openings won on replay, including
  `239337/local/pocket/3` on `s10` and `239337/local/pocket/41` on `s22`.
- At the Simulator fork after ply 15,991, White formerly travelled to
  the junction's far exit and took 2,239 White moves to win. A nearer
  crossing reduced this to 169 through physical king capture at ply
  16,329. The separate historical game at ply 91 retained its 2,182
  White moves. Both were replayed with Undo in Chromium. The related
  `s20` probes won 85 games per preset and `s21` won six more Simulator
  games. Several departure indices select the same physical move.

- The `s26` pressure run ended with 64 wins for the Simulator and
  63 for Universal. The stalled Universal register sacrifice after ply
  137,989 left both local exits blocked. White now checks the far end of
  a long clear descending channel when the junction has no local exit.
  The replay on `s35` took 204 additional plies through king capture.
  All seven related turn probes won. A separate Simulator clock raid at
  ply 127,251 exposed a 19-second search across a wide roof. Computing
  the candidate files from the actual travellers, blockers and altered
  stacks reduced the same decision to 52 ms on replay.
- The additional `s35` mixed games won all 64 per preset after starts
  as late as ply 284,429 on Universal and 302,595 on the Simulator.
  Black pursued, switched targets, kept a register in reserve or attacked
  the chamber. Earlier Simulator BLACK-input entry tests on `s15` won
  48 local games and five register games. The two barrier-return probes
  on `s35` each had 114 White wins and one prescribed main-line return.

```powershell
node tools/march/probes/probe-large-march-regressions.js
node tools/march/probes/probe-large-march.js universal sample/64/202612216/287500/145000/mixed 164 14000 6 53 24 8
node tools/march/probes/probe-large-march.js game-simulator sample/64/202612217/304200/162400/mixed 164 14000 6 53 24 8
node tools/march/probes/probe-large-march.js universal sample/96/202612210/36400/41/finish 96 10500 3 19 9 8
node tools/march/probes/probe-large-march.js game-simulator sample/96/202612211/36400/41/finish 96 10500 3 19 9 8
node tools/march/probes/probe-large-march.js game-simulator 239337/local/pocket/3,239337/local/pocket/41 80 9000 1 17 3 2
```

The six numeric arguments specify the attack budget, additional physical
ply limit, White input, Black input, square offset and number of turns
allowed a second trial. The finish policies can wait for lock contact,
the HALT clock, a helper or an escort. See [timed attacks](march-counterplay.md)
for scripted interventions followed by a fresh search.

## Transition gates

The local probe forked each of 14 Black turns from two turns before the
arrival through 11 after. It used the receiving placement's original local
actors, the finite candidate generator with two squares of padding, and
physical waits after one or two consecutive attacks. It checked the
actual board, confinement, king threats, first vacancy and crossing count
after moves, stopping at first lock-pawn contact. Counts include the
one-attack parents. They overlap other campaigns.

| Preset and departure ply | Snapshot | First attacks | Second attacks | Reached lock within 80 additional plies | Longer lines |
| --- | --- | ---: | ---: | ---: | ---: |
| Universal 789 | s23 | 84 | 353 | 437 | 0 |
| Universal 1,789 | s23 | 168 | 1,739 | 1,907 | 0 |
| Universal 18,889 | s24 | 173 | 1,557 | 1,730 | 0 |
| Simulator 91 | s23 | 168 | 1,762 | 1,802 | 128 |
| Simulator 15,991 | s23 | 84 | 353 | 437 | 0 |

All 128 longer branches reached the lock with the 240-ply cap on `s24`.
The longest took 100 plies. The first two-attack trials exposed four
blocked horizontal passages and six attacks on a receiving queen's
landing. White now checks the central passage and an adjacent file
respectively. Delaying a third Black move by zero to nine turns exposed
three further stalls. A rook capture forced a new activation while the
previous visitor occupied the lock file. On `s25` all 384 branches of
that exit probe reached the lock. The 270 fourth attacks delayed up to
14 turns from the three affected positions reached the lock on `s25`
and `s26`. The [route tests](../test/march/routes/large-preset-march.js)
preserve representative openings including the recapture and clearance.

## Search and response work

The extra descent search used to trace a ray at each staging rank from
every eligible launch before returning its first move. It now shares a
sorted list of component edges, clips whole groups at a vertical pipe
and retains possible masked openings and both ends. Each offered bend
still needs its physical obstruction and route checks. On eight saved
late boards the 64 searches returned the same 488 candidates in order
on `s37` and `s40`, taking up to 12 per search. This included empty results,
both gate tiers, shallow and staged routes, and removing a traveller
for route planning. The median of three calls per search on `s40` ranged
up to 9.24 ms. These deliberately forced fallback calls measure one part
of route selection. They exclude the rest of the response.

The browser worker now packs regular large piece lists and the verified
shared move prefix in typed arrays. Values outside signed 32-bit range
keep the original representation. Nine saved requests matched the full
worker replies on first use and reuse. In Node the median across those
nine first-request copy medians fell from 39.38 to 3.92 ms. This measures
in-process copying separately from network and browser scheduling.
The local release board reuses exact original crops, with live placements
and removals applied anew. All 252 comparisons against fresh physical
crops matched including iteration order, across nine saved boards and
edits seeded with `2026122142`. The two- and three-turn comparisons and
the browser measurements are bounded tests.

## Other verification

- The two WHITE-input transition entrances matched their complete saved
  release-5 and release-7 evidence on `s0`. Each side checked 721,114
  and 671,866 Black replies, respectively, including unsampled branches.
- In the `s2` White-deviation run, each machine had 54 sampled prefixes
  up to ply 120,176 and a radius of ten plus selected ray endpoints.
  Universal had 1,579 first deviations, 23,376 replies across both turns
  and 1,253 fifty-move endings. The Simulator had 1,591 first deviations,
  24,132 replies and 1,388 fifty-move endings. No missing Black reply or
  immediate White win was reported.
- The independent exposure comparison checked 178,716 positions across
  56 templates. A sparse-board oracle checked 245,760 queries. The local
  release-history comparison matched 10,800 projections including edits
  and Undo. The long main lines matched earlier physical digests for
  260,000 plies apiece with 26 blocks of 32 Undo/replay moves.
- The named-diagonal defense filter avoids unrelated register instructions
  while retaining direct cues and pawn threats. On the busiest diagonals,
  200 synthetic queen queries per preset had matching result hashes on
  `s26` and `s28`. The median register search fell from 11.30 to 0.39 ms
  on Universal and 15.38 to 0.39 ms on the Simulator. An additional
  280 mixed queries per preset matched the unfiltered responses. These
  Node 22.14 measurements isolate one subsystem under variable host load.

## Follow-up and evidence

The ignored `.tmp/dec21/inputs32.json` records the opening lists, seeds,
scheduled moves and benchmark inputs. `inventory.mjs` verifies each large
game's SHA-256, prefix length, trace length, scheduled moves and terminal
capture. Keep intermediate failures, run limits and repeated cases separate.
A timed local attack on `s32` was preempted by the runner's default ambush.
Explicit scheduled waits now suppress fallback attacks. After replaying both
affected scripts on `s33`, all 60 timed games across five forks had a White
win, using 12 profiles per fork. At the newly covered Universal merger
after ply 8,589, a separate local check of the original rook across
26 Black turns reached the lock in all 256 branches including 52 parents
and 204 follow-ups within 160 plies.

## Resume here · December 21, 19:32 UTC

The user requested an immediate handoff. The working tree includes all
changes through s52, uncommitted. The current Pages build and browser
profiles are from s50 and predate the camera and final clock changes.
Use the working tree for the next build. The numbered copies are for
comparison. Preserve the archived extended pipe investigation without
rerunning it.

- The s40 regression matrix won 34 Universal and 23 Simulator games.
  The current matrix has 60 cases and still needs an end-to-end rerun.
  The s28 White-deviation campaign covered 64 prefixes per machine up
  to ply 291,778 with radius 13. Universal had 2,182 departures and
  41,868 replies, Simulator 2,236 and 43,478. Each had 493 fifty-move
  endings. See the two white28 logs for inputs and individual results.
- Universal 69003 exposed a clock clearance and an interrupted pawn
  release. Track quiet visits per queen, verify clearance from the
  original seat and resume the authored release. On s46 both sets
  of local branches reached the lock, 1,481 within 110 plies and
  1,169 within 88. These include the one-attack parents. The longer
  two-bishop script won after 4,634 further plies.
- Simulator 239341 with Black input 100000000000033 and offset 5
  stalled after successive register attacks opened an end rook's file.
  The wall exit now accounts for the actual aperture and return square
  on either face. White won the original sustain replay in 114 further
  plies and the four scheduled attacks in 130. The 280,000-ply Simulator
  main line with this input had a median decision of 0.09 ms, p95 of
  0.24 ms and maximum of 109.18 ms on s42. This does not measure deviations.
- s47–50 stream march history, reuse checked projections and avoid
  copying a sparse board twice per speculative pawn reply. Same-size
  edits to either collection invalidate the board shortcut. The long
  Universal replay after 2,060 White turns took 9.57 seconds cold,
  down from 50.86 seconds. The next 157 decisions measured median
  37 ms and p95 73 ms under load. Cold reconstruction remains slow.
- s50 Chromium 159 passed all six deep forks with Undo and exact manual
  replay, including 65 replies through the Simulator king capture.
  Per-fork median decisions were 14–54 ms, maximum 503 ms. The longest
  observed timer gap was 249 ms. s51 fixed distant clicks, sub-square
  drag and zoom, framing and overlay clipping. All 285 UI and move
  visual tests passed. s52 reuses immutable history for HALT exchanges
  and skips only verified quiet blocks before flank activity. All 167
  focused tests and eight overlapping flank and identity tests passed.
  The 65-reply Node replay matched. Its overall median varied under
  load, so remeasure before claiming a general speedup.

### Running at handoff

Check the tails in ignored `.tmp/dec21/` first. The five long jobs were
still writing isolated results. They may finish or stop after handoff.
Counts below are lower bounds at 19:31 UTC, not final results.

| Log | Session | Last observed |
| --- | ---: | --- |
| wide48-universal.txt | 15233 | 25 of 80 wins so far |
| wide48-game-simulator.txt | 19829 | 17 of 80 wins so far |
| huge44-game-simulator.txt | 36689 | 6 of 10 finished, one stall fixed on s48 |
| nodes36-universal.txt | 62612 | 117 of 130 finished, no stalls seen |
| compare37.txt | 27255 | 56 of 64 searches, 418 candidates |

The companion nodes36 Simulator run won 45 games. Inspect mixed41 and
denial41 logs for bounds before reporting. Preserve all earlier failures.
Use the saved opening lists to run only missing cases. Check current
results against archived moves, including after Undo and quiet continuations.

### Next tasks in priority order

1. Rebuild and replay the six forks below using the same profile settings
   when CPU load falls. Investigate repeated matchingPrefix scans in
   white-world-invariants.js, vacancy search in victory-march.js,
   first worker startup, exposure checks and cold history. Do not remove
   protection against edited history. The s29 history proxy was slower.
   Check actual distant register clicks and automatic play in Chrome.
2. Finish the current regression matrix, test suites, GUIs and size
   checks below. Measure actual download and warm and cold latency.
   There is no uniform millisecond bound. History length, sparse edits
   and legal alternatives still matter.
3. Refresh the ignored inventory using inventory.mjs, review residual
   failures and update overview, lazy generation, response timings and
   audit storage. Do not publish full traces or count repeated games
   as independent evidence. No commit or push was requested.

```powershell
node tools/march/probes/probe-large-march.js universal 69003/local/wait/467 1 12200 4 25 11 0 --attack=69006,77352,58,77351,59 --attack=69008,77351,59,77350,58
node tools/march/probes/probe-large-march.js game-simulator 239341/station/sustain/0 132 11000 1 100000000000033 5 6
node tools/march/probes/probe-large-march.js universal sample/80/202612219/345000/268000/pressure 136 12600 1 100000000000033 5 6
node tools/march/probes/probe-large-march.js game-simulator sample/80/202612218/319000/239350/pressure 136 12600 1 100000000000033 5 6
node tools/march/probes/probe-large-march-regressions.js
npm run build:pages
node .tmp/dec21/played.mjs next 0,1,2,3,4,5 --built --starts --verify-undo .tmp/dec21/deep50.json
```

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
