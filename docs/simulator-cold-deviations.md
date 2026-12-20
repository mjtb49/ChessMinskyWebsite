# Cold programmed replies on the Halting Game Simulator

Fresh Chrome 158 profiles on Windows played the stock 2,106,382,126-piece
Simulator through the Move button, confirmed the displayed input prompts and made a legal departure
with board clicks. The opposing automatic side played its preview. Undo
and Move reproduced the physical move, capture, clock, first-deviator record
and next preview. Each of the four sampled forks ends after the first
physical response and its replay.

| Main-line plies | Departing side and square | Physical response |
| ---: | --- | --- |
| 93 | Black R2 (−175,−364054) → (−173,−364054) | White queen (66277,104) takes the pawn at (66277,103), from the transition exit. |
| 470 | White state queen (67138,−220376) → (67140,−220376), in the bottom-to-top gate | Black bishop (67167,53) → (67166,52). |
| 641 | Black R2 (−215,−364094) → (−213,−364094) | White queen on JZDEC State Bottom local (122,16), world (66562,−364037), takes the pawn at (66567,−364042). |
| 2,001 | Black R2 (−335,−364214) → (−333,−364214) | White queen (67360,62) takes the pawn at (67355,57), from the fifty-move-rule gate. |

## Paired browser timings

Each pair staged two independent fresh Chrome processes at the same
departure before either moved, then issued the two deviations serially.
The host also ran other project tests. The baseline was commit `73cc7ef`.
The integrated candidate included earlier history checking, sparse updates
outside a release crop, published component regions and the bundled release
worker. The two desktop runs at 641 used opposite execution orders.

| Main-line plies and CPU setting | Cold decision, baseline → integrated (ms) | Click to enabled preview (ms) | Decision after Undo (ms) |
| --- | ---: | ---: | ---: |
| 93, desktop | 447 → 273 | 457 → 286 | 26 → 18 |
| 641, desktop, baseline first | 940 → 536 | 950 → 554 | 137 → 87 |
| 641, desktop, candidate first | 989 → 633 | 1,005 → 652 | 155 → 111 |
| 641, Chrome 4× CPU slowdown | 4,395 → 1,368 | 4,432 → 1,452 | 625 → 535 |

The 4× case spent 982 ms before posting to the candidate worker, 330 ms
waiting for its answer, and 56 ms finishing the decision. A separate
diagnostic at that setting measured 430 ms checking the physical history
and candidate, 174 ms constructing the original local interior, and 72 ms
in the native worker post. The last figure is part of the worker round trip.
At 641 the largest foreground frame interval during the decision fell from
150 to 33–50 ms at desktop speed, and from 1,233 to 233 ms at 4×.
The unpaired baseline samples at 470 and 2,001 took 321 and 605 ms
respectively, dropping to 11 and 46 ms after Undo.

## Final build

This section identifies the final build in the paired cold-release experiment.
The [subsequent Simulator study](simulator-response-time.md) also changed
transition routing and the search for Black sliding pieces during activation.

The final build checks the early main line every 128 plies through ply
4,096 and shares more of the release calculation. Fresh staged pairs
compared it directly with the same original build. The reverse-order
641 pair and later roots overlapped a wider correctness and timing suite.

| Main-line plies and CPU setting | Cold decision, baseline → final (ms) | Click to enabled preview (ms) | Decision after Undo (ms) |
| --- | ---: | ---: | ---: |
| 93, desktop | 482 → 343 | 496 → 355 | 23 → 16 |
| 470, desktop, White departs | 279 → 242 | 287 → 249 | 7 → 12 |
| 641, desktop, baseline first | 695 → 559 | 704 → 571 | 90 → 99 |
| 641, desktop, final first | 805 → 362 | 813 → 369 | 90 → 67 |
| 641, Chrome 4× CPU slowdown | 2,047 → 1,450 | 2,087 → 1,589 | 266 → 255 |

Both desktop 641 comparisons produced the same JZDEC queen capture. The
largest frame interval during its decision was 33 ms on the final build in
both orders, versus 100 and 117 ms on the original. With 4× CPU slowdown,
the final build spent 1,066 ms before dispatch, 315 ms awaiting the worker
and 70 ms completing the decision. Its largest frame interval was 267 ms.
A separate 4× run confirmed that the final history check reached the 640-ply
checkpoint. It made four capture checks and three checks of changed squares.
The intermediate run made 132 and 131, respectively. In the final diagnostic
the ordinary capture proposal took 750 ms, the original interior setup
308 ms, and the worker round trip 388 ms. These measurements include time
spent yielding to other browser work.

Two further unthrottled Chrome processes each repeated the physical 641
departure without a worker debugger while the host ran the wider test suite.
Their click-to-preview times were 555 and 1,150 ms. In the slower case the
decision took 1,139 ms, with 389 ms before worker dispatch, 741 ms from
dispatch to the first worker answer and 9 ms after it. During that decision
the largest observed frame interval was 33 ms. The repeated preview after
Undo took 104 ms.

## Download and reproduction

The local preview server counted compressed response-body bytes. In the
641 sample the release worker went from 31 requests, 29 revalidated, to
one request. Its body transfer grew from 34,499 to 70,736 bytes. From the
departure through replay, all page and worker requests fell from 59 to 15
and body transfer fell from 111,272 to 106,622 bytes. From opening the
initial viewer through selecting the Simulator, playing 641 plies and
replaying the response, total body transfer grew from 271,418 to
315,441 bytes.

The final build also needed one worker request, with a 70,909-byte gzip body.
Its complete session used 133 requests and 315,612 body bytes, including
15 requests and 106,793 bytes after the departure. The network diagnostic
attached DevTools to the new worker before allowing its startup. At desktop
speed that run took 1,152 ms from click to preview, including 789 ms from
posting to the worker through receiving its answer.

The scripts, frozen packed sites, physical departure and reply records,
CPU profiles and HTTP traces are in ignored `audit-results/early-sim-browser/`.
The baseline and integrated packed-tree SHA-256 values are
`d53b2c1773527965713cd1c3da2b032329469bae045e9436deb17828c5ec5f1f`
and `9468d6d68264b66a1f776219747fec4ea4b3938735af53ed8fabf58991695460`.
The evidence index through the integrated comparisons has SHA-256
`18546601ae2bc99cfb668ac82ae55f837db07382e5ee8bc6059cd28cedae1b21`.
The actual HTTP-body logs have SHA-256
`d402741918ddeb48ca59b0a2f15e386bb766c01ceae84138cb3fbce66f54676b`
and `c7ab72105b6a407250fc6bd3a02bf6274d21cdf2cc6e9ed75f12576abcead157`.
The final packed-tree SHA-256 is
`a4e163828065b6065ef1af53b1441c76010ea99bed311c364057761e8044f19c`
and its HTTP-body log has SHA-256
`5366bc7f7534f051a2b719835d25f890ff4c0c762d0ce50f921529e87dbac431`.
The final evidence index has SHA-256
`5a37ae7e18003a37c2722e29ebcc98e0dfe20d3ce3371b3b6a36d2902b07ca02`.
The 1,150 ms desktop witness has SHA-256
`5e27e4e120ba228d03d5eaafc05ff6ba83b2a18f1b3c8649b8d5bf07d48e6a4d`.
From the project root, run the archived drivers with Node 22 or later. Set
`ply=93` or `ply=470` for the other paired roots, and replace `final` with
`integrated` to replay the intermediate candidate.

```powershell
node audit-results/early-sim-browser/paired.mjs order=baseline,final id=replay-final-a ply=641
node audit-results/early-sim-browser/paired.mjs order=final,baseline id=replay-final-b ply=641
node audit-results/early-sim-browser/paired.mjs order=final,baseline id=replay-final-4x ply=641 cpu=4
node audit-results/early-sim-browser/final/node_modules/runtime/.tmp/under10k-simulator.mjs --ply=641 --label=replay-native
node audit-results/early-sim-browser/stages.mjs final 641 4
node audit-results/early-sim-browser/transfer.mjs baseline 641
node audit-results/early-sim-browser/transfer.mjs final 641
```

## Repeated bishop locks after a diagonal turn

On the stock Simulator, the state queen reaches a diagonal turn at ply 91.
Black moved R2 from `(-175,-364054)` to `(-173,-364054)` and usually played
the prescribed king shuttle. White opened the turn and sent a wall queen through
successive transition bishop locks. The packed browser's initial 490-decision
sample included repeated approaches over a second. At plies 173 and 187,
profiling found that 2,413 and 2,406 second legs used just 12 and 14 distinct
rays from candidate bends. Each search found one clear leg. During a decision,
the engine now remembers the first physical blocker it finds on each such ray.
It still checks the intervening squares and landing for the chosen move.

All 490 physical moves, sides, response roles and march stages matched the
browser record in a subsequent Node 22.14.0 replay. The 212 bishop-lock
decisions had a median of 120 ms, a 95th percentile of 315 ms and a maximum
of 381 ms. Plies 173 and 187 took 134 and 156 ms. The maximum over all 490
decisions was 785 ms. In the regression, bypassing only the second-leg cache
already exceeds 64 remote segment queries on the same ray from `(66022,76)`.
The test counts physical index operations independently of machine speed.

The 490-decision replay used `src/march/victory-march.js` SHA-256
`22bebf830696644dbfcb83ce122f78eaf3d52831ae29d25d4b30e0a669a1cde2`.
The raw Node replay in `audit-results/simulator-subsecond/` has SHA-256
`3253589c965670bd33fc962cd5dbbf4aa3d2f47d5ce4d407229071db4d8ec37c`.
The initial packed replay, original Node profiles, and instrumented second-leg
counts have SHA-256
`05176bfceb82f43a2e8b786314c1898ce476f2d3a977225241840b83e1d8dfa9`,
`c7fb87d47221c37473d2b432b32d8b3bb21836950ad046f17fdd52cf31a614ba`,
and `2614399e59f56a100bb9aa6ef6e9e6aeee28a76035fbdb4fab12d4b40df08c08`.
The regression runs from a fresh checkout. The longer replay commands use
the saved physical games and drivers in the ignored archive.

```powershell
node --test test/march/routes/victory-march-blocked-bends.js
Copy-Item audit-results/simulator-subsecond/march-periodic-lock-*.mjs .tmp/
node .tmp/march-periodic-lock-full.mjs confirm
node --max-old-space-size=2048 .tmp/march-periodic-lock-win.mjs confirm
```

The first complete continuation won at ply 4,455. White used 2,106
bishop-lock decisions and crossed the clock below HALT. Black's last wait
moved a register queen. White then played `Q(25,15)×K(25,19)`. The driver verified piece, capture, movement pattern,
side and programmed decision on all 4,363 plies after Black's departure. It
stopped at the first king capture under a 10,000-ply bound. Concurrent suite
and browser jobs made this a loaded run. It recorded 96 White decisions
above one second out of 2,182, including 4,804 ms at ply 4,077. The physical
journal and summary have SHA-256
`85bc7a0d9c91a4602361d2688a0aa72a33e1da3e6a2acccf34201551e3579913` and
`8ee0f94bf48455888dbe6db6858a552f0409fded38e770e47fec204dd3649257`.

Later locks exposed a separate cost. Internal march replay accessed public
Undo maps, causing later safety checks to reconstruct previously verified
boards. On plies 2,153, 2,159 and 2,327, switching that one internal read to
the compact physical checkpoint reduced board reconstructions from 3,750,
9,390 and 825 to one per reply. All three physical decisions matched.
The stock regression also checks that a user's later edit to an Undo map
still invalidates the compact comparison. The before and after operation
logs have SHA-256
`011cfec068f45fc341ae9480233eb90ff13549535969b8b9a073ab93143fa5df`
and `14c91b2afbfdd5f861c9b5170771123122ddefb5b60e179cd042bba13ce885df`.

```powershell
node --loader ./.tmp/march-periodic-lock-undo-counts-loader.mjs .tmp/march-periodic-lock-later.mjs check-private 2153 2159 2327
$env:MARCH_PROBE_PUBLIC_UNDO='1'
node --loader ./.tmp/march-periodic-lock-undo-counts-loader.mjs .tmp/march-periodic-lock-later.mjs check-public 2153 2159 2327
Remove-Item Env:MARCH_PROBE_PUBLIC_UNDO
```

The complete 4,363-decision replay after the history change matched every
physical piece, coordinate, capture, move clock, role and stage through the
same White win. Both measurements preceded the later change to bend
generation. The two full Node runs overlapped other suite and browser jobs
by different amounts.

| Complete-game measurement | First full run | After history change |
| --- | ---: | ---: |
| White replies over one second, out of 2,182 | 96 | 30 |
| White 95th percentile | 963 ms | 637 ms |
| Bishop-lock median / 95th percentile, 2,106 replies | 281 / 952 ms | 194 / 635 ms |
| Longest bishop-lock reply | 4,804 ms at ply 4,077 | 2,124 ms at ply 2,957 |
| Longest programmed reply | 4,804 ms at ply 4,077 | 3,118 ms at ply 103 (queen release) |

The after-change journal and summary have SHA-256
`eec071c30b6feb959f4b174fdbef49e990bbe1533a660c1cba594a129a7b761d`
and `074c876892df05fe1e991c1b8e3a8ee747f290ba50058de2a648d8dc8a1dc77b`.
The comparison record includes both engine hashes and every stage count,
with SHA-256 `4963487822a210fc64644e9bd768e0e06d48bed0c097eb8fd732dbfe1e9f551a`.

```powershell
node audit-results/simulator-subsecond/march-periodic-lock-compare.mjs ray-memo-a private-final
```
