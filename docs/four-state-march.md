# Four-state critical-pawn games

The four-state preset starts at JZDEC with R2 equal to one. The selected
main line takes the nonzero branch, visits BLACK, repeats WHITE once, takes
the zero branch on returning to JZDEC and enters HALT. The games use BLACK
input 7 and two WHITE iterations. The initial board, register values and all
moves come from the ordinary construction and machine viewer.

| Four-state preset | Main-line plies | Black turns probed | Placed interiors | Interiors with a first critical-pawn capture | Pass-through interiors |
| --- | ---: | ---: | ---: | ---: | ---: |
| Without the fifty-move rule | 367 | 183 | 84 | 69 | 15 |
| With the fifty-move rule | 515 | 257 | 110 | 95 | 15 |

| Physical long games | Trials ending in king capture | Games shipped with all moves | Additional games played from seeds | Register raids in the shipped records | Highest quiet halfmove clock after release in the shipped records |
| --- | ---: | ---: | ---: | ---: | ---: |
| Without the fifty-move rule | 153 / 153 | 88 | 65 | 19 | 81 |
| With the fifty-move rule | 208 / 208 | 128 | 80 | 33 | 81 |

Each trial starts immediately before an actual Black turn. Black omits the
prescribed defense and plays a legal king shuttle or an available bishop
wait. White plays the live programmed response on each turn. A capture
qualifies when the tracked state queen physically captures her first Black
pawn after the deviation. The original square of that pawn determines its
interior, including for wall pawns assigned to their adjacent gate. Each
translated copy has its own entry. The short probe records the moves up to
that capture or its other stopping point. The longer example for an interior
continues play from the same physical deviation.

The 15 pass-through entries in each construction are eight bishop locks,
five straight-through transition crossings and two horizontal WHITE
connectors. A single queen move crosses their open route between forcing
stops. The prescribed main line gives Black no turn inside those moves to
omit a local critical-pawn defense. Where the traced queen ray passes the
center, the inventory identifies the exact ply. A linked passage in another
game shows that geometry. A pawn taken in the next gate belongs to that
gate. The later act of breaking a bishop lock with a marching wall queen
is also a distinct event. Safe and critical pipe crossings in the logic and
register blocks have no original interiors under the manuscript convention.

Every one of the 69 unclocked and 95 clocked critical-pawn interiors has
a physical king-capture win with a passive Black reply and another with
the register-raid policy. Both
main-line HALT positions also contain a deviation where the state queen
can take the king before a non-state queen needs to move. Select an
interior in the victory-march reviewer to see its full game, other Black
defenses and the shorter missed-defense probes.

All 361 trials appear under their original interiors in a fresh checkout.
The reviewer includes 216 full records. For the other 145, choose **Play
full game** to run the live strategy from the recorded critical-pawn
capture. To inspect the archived moves directly, expand **Open full
four-state results** and choose the indicated file from
`audit-results/victory-march/`. The browser checks its SHA-256 and
keeps the file on your computer. A shared game link restores its selected ply.
[Inspect an additional register attack](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four&game=four-state-machine/state_caps/jzdec_state_top.txt@308,-17/interior-6&case=four-state-machine-ply-1-register&ply=51)

The scan examines up to 32 physical plies after a missed defense. The
longer examples allow 560 plies after deviation. The search covers the
listed input sequence and physical Black probes. Other legal replies and
other inputs can produce different continuations.

A passive continuation waits with the HALT king or a gate bishop. In
another example Black stages an original register along a clear exterior
file after the critical capture, waits until an original wall queen has
physically moved, then takes a guardian in the transition roof. A White
roof queen can recapture and activate that wall. The gallery includes
one such raid for each represented component type that actually allows
the roof capture, with additional games for different released clock-gate queens.
In a short HALT game White can take the king before the register reaches
the roof. The full branch archive retains each
tested register continuation and its runtime fingerprint.

The transition diagonals can trap a marching queen in a region from which
she cannot reach any bishop-lock pawn. In the clocked right diagonal-turn
example, she can instead breach the neighbouring WHITE exit. Native
queens descend through that exit into the **top** of its bishop lock. They
occupy the deepest safe holding squares first, supplying the three queens
needed to open the upper flank. The vertical moves here stay inside the
transition area. At the central entrance a lock pawn may take the lead
queen only when the position after that capture gives White a checked,
physical immediate recapture. The offer remains subject to rechecking if
Black waits or a supporting queen moves. Other gate pawns have the usual
entrance and original-interior confinement checks.

The left diagonal turn encloses another triangle. If ordinary gates and
locks cannot be reached, a native queen can breach the upper band of the
diagonal crossing within the sealed transition area. White shifts the
vacancy above a wing rook, lifts the rook and pushes its pawn. If Black
leaves the local rook in reach, White takes it. In the unclocked ply-153
patrol the rook survives while White takes the flank pawn and reaches
the lower band on a diagonal. A queen leaving that band can
reach the lock line. [Play the original rook's legal replies](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=rook)

When a clock component releases the first queen, White opens a bottom or
side passage. One native queen travels outside toward the bishop lock above
HALT and captures intervening flank pawns as needed. In the clocked four-state
game with a deviation on ply 2, White exits from the clock on file 506.
She attacks the locks on files 330, 242, 110 and 22 in order and captures
the king on ply 181. Across the 20 games starting in a clock on another
file, every route ended in king capture.
[Replay the departure on ply 69](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four&game=four-state-machine-fifty/transitions/fifty_move_rule_gate_start.txt@502,36/interior-2&case=four-state-machine-fifty-ply-1&ply=69)

Before the queen can leave, a register can demand a response elsewhere. In the clocked
ply-497 and ply-499 roof raids it captures a bishop on (4,393). A roof
queen recaptures immediately, activating the roof before either clock-gate
queen can begin the exterior journey.

At HALT's own lock, the front queen takes the remaining flank pawn when
it guards the entrance. With both flanks open she can cross back to the side
from which the central file is safe. She enters the fifty-move gate below
the lock at local (4,26). Its five marked squares are (4,26), (22,26),
(22,14), (18,14) and (4,14). A closed gate can require capturing its
critical pawn and freeing a native queen to take the bishop. At the upper
gate the visitor takes (7,23) and moves to (5,25), where she covers the
opened square until the pawn on (7,22) occupies it. The lower clearance
uses (15,11), (17,13) and the pawn on (15,10). From square 5 a queen exits
on the central file into the HALT chamber and pursues the king. In the full
archive, all 206 games that reached this clock made the five marked moves
and the downward exit. The other two clocked games ended in an immediate
king capture.
[Physical five-square descent check](../test/march/clock/march-halt-clock-paths.js)

The WHITE-input entrance has another flank whose rook can release a queen
diagonally. A traveller under its wall can take the pawn on local
`(39,24)`, clear the pawn file and let the rook step up. The queen on
`(40,21)` can then move onto `(39,22)`. The physical regression starts
from a separate legal entrance route and follows this handoff through
king capture.

## Interceptions during the march

All 8,856 four-state capture trials ended when White physically captured the
Black king. Each single trial starts immediately after a different eligible
White queen move in its source game. On the first breach, a second trial
allows successive captures. All 145 of these trials used three distinct
original registers. The remaining source games have no eligible
interception. They include clock releases inside the sealed transition
area and immediate king captures before the first native activation.

| Construction | Games with an eligible move | Single captures | Successive captures | Longest continuation |
| --- | ---: | ---: | ---: | ---: |
| Without the fifty-move rule | 65 of 88 | 3,835 | 65 | 304 plies |
| With the fifty-move rule | 80 of 128 | 4,876 | 80 | 380 plies |

At the INC-top breach on ply 233, a register takes the arriving queen and
a second takes her recapturer. A third register takes the replacement at
the exit. A native queen recaptures and follows the original visitors'
turn onto the contested file. When the remaining register leaves the
breach to take her, the receiving wall's pawn can advance. White activates
that wall and captures the king 126 plies after the first interception.
The record for each branch identifies the responder used to play it.
[Replay the three interceptions](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four-captures&game=four-state-machine-ply-185&case=233-chain)

### Interceptions at guarded entrances

Nine supplementary branches in the **Four-state capture tests** selector
start immediately after a queen takes a pawn at a guarded entrance. They
cover two INC-bottom pockets, four JZDEC-bottom pockets, two BLACK-bottom
pockets and one BLACK input block across the two clock settings. Up to
three distinct original registers successively capture the last moved
non-state queen, with a continuation limit of 500 physical plies. The
ordinary per-game capture inventory and the supplementary counts are
displayed separately. All nine trials used all three registers, and
White captured the Black king after 96 to 262 continuation plies.
The independent trace check inspected 1,166 White queen moves in these histories.
The longest quiet run was 71 halfmoves, and the latest witnessed opening was
ready within 31 White moves of activation. No traveller used a forbidden pipe.
Each supplementary test has a direct replay link.
[Inspect the INC-bottom interception at ply 431](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four-captures&game=four-state-machine-ply-209&case=431-chain)

A pawn that recaptures a register on a floor opening can temporarily seal
that file. In the unclocked ply-185 game, White can open the neighbouring
pawn and send a replacement to join the original traveller on the outer
rank. At the BLACK input upper entrance, a third register can capture
the last queen on the open diagonal. A fresh queen inside the active
wall can occupy a vacant square on that ray, with a defender available
if the register takes her. After the last exchange, another queen refills
the same diagonal. Together the visitors reach the adjoining wall without
travelling down the BLACK input's finite vertical passage.
[Replay the three interceptions at the upper exit](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four-captures&game=four-state-machine-ply-101&case=157-chain)

## Reproduce

Run these commands from the repository root with Node.js. Omitting clock
flags includes both constructions.

```powershell
node tools/march/probes/probe-four-state-interiors.js discover
node tools/march/probes/probe-four-state-interiors.js games --retry
node tools/march/probes/probe-four-state-interiors.js games --register-raid --retry
node tools/march/evidence/publish-four-state-interiors.js four-state-machine-games-retry.json four-state-machine-fifty-games-retry.json four-state-machine-games-retry-register.json four-state-machine-fifty-games-retry-register.json --publish
node --test test/march/replays/march-four-interiors.js test/march/routes/march-transition-gate-roof.js
node tools/march/evidence/test-march-captures.js --four --workers=8 --publish
node tools/march/evidence/check-march-capture-traces.js four --complete --check-recaptures --replay
node tools/march/evidence/test-march-captures.js --four --guarded --workers=1 --publish
node tools/march/evidence/check-march-capture-traces.js guarded --complete
node --test test/march/safety/march-blocked-exit-recapture.js test/march/replays/march-guarded-capture-report.js
```

Use `--clocked` or `--unclocked` to run one preset, and `--prefix=131` with
`games` to try a particular Black-turn position. The prefix is the number of
already played main-line plies. `--retry` tries later matching turns if the
earlier representative stalls. `--bishop-waits` prefers the waiting bishop
after the critical capture. Discovery files, per-case caches and full
collector batches live under `.tmp/four-state-interiors/`. Each full game
cache is keyed to the collector and responder version. Publishing archives
the complete evidence under `audit-results/victory-march/four-interiors-<sha256>.json`
and saves the hash in the compact review collection. Use `--cases` to
collect the per-case cache, including individually rerun prefixes. Publishing
with `--recorded-sources` retains the individual responder fingerprints for
physical games collected under different revisions.

To update the clock routes from a retained full collection, run
`node tools/march/probes/probe-four-state-interiors.js clock-routes --clocked` once for
each Black policy (default, `--bishop-waits` and `--register-raid`).
`--range=0-200` restricts a batch by original main-line ply. Initial clock
releases start at the same Black deviation. For a later approach to HALT,
the collector verifies the original pieces, captures and clock through
the first capture of a HALT-lock flank pawn or arrival below its flank.
It then plays both sides through the new outcome. Publish with
`node tools/march/evidence/publish-four-state-interiors.js --refresh-clock-routes --publish`.
The full evidence records the source collection, the last retained ply
and the responder used for each continuation.

For a change to the approach from an initial clock release, run the same
three Black policies with `clock-releases --clocked`. This checks every
release away from the HALT file, resuming just after the first physical
native move. Publish with
`node tools/march/evidence/publish-four-state-interiors.js --refresh-clock-releases --publish`.

To replay all 361 complete physical trials, including those outside the
review sample, run `node tools/march/evidence/scan-march-clock-arrivals.js full-four --check-marked-route --replay-full`.
This checks piece movement, the halfmove clock, forbidden pipe segments,
observed vacancy bounds and the five marked squares wherever applicable.

Run `node tools/march/fixtures/four-state-live-seeds.js` to play the 145 on-demand
games from a fresh checkout. This needs only the bundled critical-pawn
probes and the two machine definitions. White plays the critical
capture through the live responder so she retains its local release plan.
The checker compares piece types, captures, coordinates and halfmove
clocks with the original physical record on every deviation ply.

At clocked ply 391 the current queen reaches the king on ply 569. The
recorded game reaches it on ply 595. Both choices appear under the same
interior. On ply 471 the live queen moves from (241,76) to (239,78);
the recorded queen plays (241,76) to (242,75). The recorded game shares
its final 180 plies with the shipped clocked ply-389 game. The browser
checks its SHA-256 and replays the resulting 204 deviation plies on the
original position before displaying it. [Inspect the right diagonal turn](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four&game=four-state-machine-fifty/transitions/diagonal_turn_r.txt@285,272/interior-1&case=four-state-machine-fifty-ply-391)

