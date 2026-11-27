# Four-state critical-pawn games

The current four-state machine starts at JZDEC with R3 equal to one. JZDEC
decrements R3, BLACK supplies a value to R1, and WHITE chooses how many
increments to add to R1. On its next visit JZDEC finds R3 empty and enters
HALT. With BLACK input 7 and two WHITE increments the final registers are
(9, 0, 0). [Four-state machine and worked example](../data/machines/four_state_machine/README.md)

Two physical march regressions follow this current program beyond the first
WHITE increment. In the unclocked position, Black misses the INC-bottom
defense on ply 196, then raids the roof with a register. White takes the
king on ply 245. In the clocked position, Black misses a WHITE transition
entrance defense on ply 286 and shuttles the king. White passes through the
HALT clock and captures the king on ply 403.
[Replay the current-board regressions](../test/march/replays/four-state-white-input.js)

## Coverage on the R1 board

Both preset boards use the program linked above. Each short probe starts on
a different Black turn of the main line with Black input 7 and two White
increments. The longer games follow up on the missed defense.

| Clock gates | Main-line plies | Black turns probed | Placed interiors | Interiors with a critical capture | Pass-through interiors | Long games ending in king capture | Stored games | Games recreated from seeds |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Off | 367 | 183 | 84 | 69 | 15 | 153 | 88 | 65 |
| On | 515 | 257 | 110 | 95 | 15 | 208 | 128 | 80 |

Of the 361 physical games, 166 tested Black's register-raid policy. The
highest quiet clock observed after release was 81 halfmoves on either board.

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
capture. To inspect the stored moves from this R1 board, expand **Open full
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

In the simulated capture collection, a trial starts after an eligible
physical ply. The test places a live Black register on the travelling
queen's square, removes the White queen and plays White's response on that
board. A successive-capture trial can inject up to three distinct register
queens. Across the 216 stored games, 145 offer an interception. The
inventory contains 8,886 distinct trials and allows 500 plies per continuation.
All 464 measured trials ended in king capture, including the first eligible
successive-capture trial in every one of those 145 games. Of the measured
trials, 329 involved one register and 135 involved three. The remaining
8,422 are available to run on demand in the reviewer.
[Current capture inventory](../src/data/four-state-capture-tests.json) · [Open the collection](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html?collection=four-captures)

### Interceptions at guarded entrances

A register can take a visitor immediately after White opens a defended
gate. When the guard pawn recaptures on the opening, check that the next
traveller can clear the file and resume the march. The same controls allow
additional registers to attack the replacement pair. All 18 guarded-entrance
trials involved three distinct registers and ended in king capture.
[Guarded-entrance results](../src/data/four-state-guarded-capture-tests.json) · [Gate clearance regressions](../test/march/safety/march-blocked-exit-recapture.js)

## Reproduce

Run the following from the repository root. Discovery uses both clock
settings and tests up to 32 plies after each deviation. The long games
allow 560 plies after deviation. The publisher checks the program and
stores a content-addressed copy of the full evidence locally.

```sh
node tools/march/probes/probe-four-state-interiors.js discover
node tools/march/probes/probe-four-state-interiors.js repeat
node tools/march/probes/probe-four-state-interiors.js repeat --bishop-waits
node tools/march/probes/probe-four-state-interiors.js repeat --register-raid
node tools/march/evidence/publish-four-state-interiors.js --cases --repeat --publish
node tools/march/fixtures/four-state-live-seeds.js --publish
node tools/march/fixtures/four-state-live-seeds.js
```

Use `node --test test/march/replays/four-state-white-input.js` for the
two worked R1 examples. The complete collection uses Node 22.14.0.
[Evidence and SHA-256](audit-storage.md#four-state-march-gallery)
