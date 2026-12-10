# First Black departures inside a BLACK input block

The original state queen reaches the BLACK input gate on the Halting Game
Simulator after **239,317 physical plies**. The first WHITE input takes one
iteration. From registers (0, 0, 51), the recorded machine executes 2,393
instructions before entering its only BLACK state, display state Z521
(internal state 520). The replay validated the moves on the original
2,106,382,126-piece board. Universal has no BLACK opcode among its 393 states.
[INC and JZ starts](march-component-starts.md)

After submitting the numerical choice 23 at offset 5 on the Simulator, a further three turns put the state queen in BLACK Input Interiors 2 and 1. All 139 local departures received safe White replies. Two complete games ended in physical Black king captures, 84 and 174 plies from departure. [Post-input squares and attacks](march-component-starts.md#simulator-black-input-after-accepting-23)

The first root is the Black turn after the state queen physically lands on
local (23,105) of `state_blocks/black_input_gate.txt`. Twenty more recorded
plies bring her to local (31,44). Black's first register queen then stands
on the X square (35,48), ready for an input. Both positions precede any
numerical BLACK choice. Coordinates below are zero-based world squares.

| Preset | Gate origin | Entry ply | State queen at entry | Prompt ply | State queen at prompt |
| --- | --- | ---: | --- | ---: | --- |
| Small BLACK I/O | (87,−118) | 17 | (110,−13) | 37 | (118,−74) |
| Four-state without clock | (747,−127) | 89 | (770,−22) | 109 | (778,−83) |
| Four-state with clock | (747,−127) | 117 | (770,−22) | 137 | (778,−83) |
| Collatz True | (3255,−127) | 17 | (3278,−22) | 37 | (3286,−83) |
| Collatz False | (4751,−127) | 289 | (4774,−22) | 309 | (4782,−83) |
| Halting Game Simulator | (143263,−127) | 239,317 | (143286,−22) | 239,337 | (143294,−83) |

## Physical responses and terminal games

The inventory enumerates moves of every original Black actor in the input
gate's interiors. It adds legal captures by all surviving register queens
and their legal destinations within two squares of the state queen. Each
departure is played on the assembled board and the ordinary viewer responder
must choose and execute White's reply. The check then looks for an immediate
physical Black capture of a White king. At entry, one of the 49 enumerated
local moves is the recorded continuation and is excluded.

| Preset | Distinct first departures at entry | Distinct first departures at prompt |
| --- | ---: | ---: |
| Small BLACK I/O | 54 | 60 |
| Four-state without clock | 54 | 60 |
| Four-state with clock | 54 | 60 |
| Collatz True | 54 | 60 |
| Collatz False | 53 | 59 |
| Halting Game Simulator | 53 | 59 |

Every one of these 680 departures received a legal White reply and preserved
the checked invariants. None left an immediate Black king capture. The
terminal runs selected the same four entry attacks on each board. The
Interior 6 bishop took the pawn on (16,106), with continued local pressure.
The Interior 7 pawn on (35,80) advanced to (35,79), followed by physical
waits. Another Interior 7 pawn captured a rook on (37,78), followed by
register captures and local ambushes. The fourth attack used R1 to capture
an exterior pawn, followed by register raids and local attacks.

| Preset | From bishop capture | From pawn advance | From rook capture | From exterior raid | Physical endpoint |
| --- | ---: | ---: | ---: | ---: | --- |
| Small BLACK I/O | 184 | 178 | 82 | 40 | Original lock pawn |
| Four-state without clock | 200 | 198 | 96 | 60 | Black king |
| Four-state with clock | 276 | 274 | 172 | 82 | Black king |
| Collatz True | 276 | 274 | 172 | 82 | Black king |
| Collatz False | 200 | 198 | 96 | 60 | Black king |
| Halting Game Simulator | 276 | 274 | 172 | 82 | Black king |

Counts are actual plies including the departure, with an 800-ply continuation
limit after it. At the second root, R1 could physically capture the **original
state queen** on (31,44). An eligible White pawn immediately captured R1 on
that square. The Simulator, Collatz True and clocked Four-state took the Black
king 82 plies from the departure. Collatz False and unclocked Four-state
took the king after 60 plies. Kingless Small BLACK I/O took its designated
lock pawn after 40, leaving the chess game open. In a separate clocked
Four-state game R1 moved from (35,48) to
(33,46) inside the same gate. White captured the king 174 plies from that
departure. Each game checks available Black king captures, actual Black
and White positions, original blockades and march confinement.

Across the six presets these are 31 distinct full games. White captured a
Black king in all 26 games with a king and the lock pawn in all five
kingless games. The simulator used the same original gate placement in all
five games. The register which captured the state queen did so on the
physical input square at (143294,−83). White's pawn came from (143293,−84).

## Reaching the simulator input

The original simulator replay exhausted a 7,000 MiB Node heap before
reaching the input. After 120,000 plies the sparse board had only 970
changed pieces, but earlier Undo snapshots occupied about 6,000 MiB.
The same physical prefix now stores shared checkpoints and up to 127
changes between the checkpoint and each historical board. Reading an
Undo position still supplies independently editable maps. On the separate
move-validated replay the process used 352 MiB at ply 120,000, reached
ply 230,000 within a 1,500 MiB heap limit, and then reached BLACK input.
None of these moves drew by the fifty-move rule.

At Collatz True ply 151 and Collatz False ply 423 an exterior rendezvous
originally took 3,949 and 4,660 ms. Restricting the roof candidates to
intersections of the two escort rays selected the same physical move in
384 and 538 ms respectively. These single profiled Node timings include
concurrent probe load. On the simulator, profiling the first reply to the
bishop capture attributed 94% of the samples to march confinement.
Reconstructing original piece identities for each affected square repeated
much of the 239,317-ply history. The responder now shares the history
index across those lookups and verifies the physical coordinates and actors
before reusing a prefix.

In the repeated full simulator game after the confinement change, the
first bishop-capture reply took 3,098 ms, down from 66,661 ms. Its next
137 White decisions had a median of 2,372 ms and a 95th percentile of
5,966 ms. The two full games reproduced all the same moves and reached
king capture on ply 239,593. On the repeated prompt-register line, the
slowest later White decision fell from 101,445 to 6,720 ms and the king
capture stayed on ply 239,419. These Node runs prechecked the prefix and
used concurrent probe processes.

A separate six-reply run at the bishop departure included the cold
history check. Its first reply took 11.16 s and its next five took
1.37, 0.59, 0.58, 0.42 and 0.65 s. A CPU profile of replies three through
six attributed about 36% of samples to identifying protected travellers
and 18% to reconstructing original actors for invariant checks. Both
sets of checks now reuse the physical history index validated for that
decision, including its extension through the candidate White move
and a possible Black pawn reply. Repeating the six decisions gave
4,254, 497, 102, 122, 116 and 96 ms, with identical moves and reasons.
The host had less concurrent work in this last run. These figures
measure Node strategy time on the constructed board. In a separate
back-to-back comparison under load, the median for replies three through
six was 443 ms with scoped lookups disabled and 340 ms with them enabled.
All six decisions again matched. Replaying the same main-line prefix
took 50 and 71 s respectively, illustrating the variation in host load.
[Raw traces and timing provenance](audit-storage.md#black-input-departures-from-the-stock-presets)

### Register recapture at the Simulator input prompt

After 239,337 main-line plies, R1 took the state queen on
`(143294,-83)`. White's pawn from `(143293,-84)` took R1 immediately.
Live capture checks now follow the original local actors directly in the
world history, including any actor that leaves its starting component.
The inspector can still request the complete translated history.

On the 2,106,382,126-piece board, the same Chrome 158 Pages build gave
the following results. Each run replayed the physical main line from
scratch and checked the prefix in the background. The timer sampled
event-loop responsiveness every 8 ms.

| First White reply at ply 239,339 | Preview | Longest timer gap |
| --- | ---: | ---: |
| Full translated history requested by control | 2,010.7 ms | 1,242.3 ms |
| Live actor tracking | 1,534.9 ms | 574.3 ms |

Both runs reproduced the eight physical White replies from the previous
accepted trace. Undo to R1's capture followed by exact manual play of
the programmed recapture reproduced the entire sparse position, side to
move, clock and outcome. In the live run, the last four wall shuffles
took 602–658 ms each. These deep decisions still exceed interactive
millisecond targets. A separate cold Node 22 CPU sample attributed
3.78 seconds to invariant inspection and 401 ms to register-target
defense on this first decision. Historical inspection still depends on
the length of the editable game. All timing samples are single runs per
condition on a shared host.

### Editing and replaying a deep Simulator history

The invariant checker now keeps an independent copy of the physical move
fields and pre-move position whenever it examines a ply. Previously, an edit
to a move already checked in the foreground could escape detection because
the recorded and checked entries were the same object. This also affected
new plies appended after a background checkpoint. Changing either the former
position of a pawn blockade or the recorded departure of a blocked Black rook
now forces replay from the first changed ply. Restoring the original entry
restores the original verdict.

In long histories, each unopened Undo position shares an immutable board
checkpoint and a count of physical changes. The checker verifies the original
move still exposes that checkpoint. Reading, assigning or redefining the
public position still supports ordinary mutable maps, clock edits, cloning,
and Undo. Later validation compares the actual public position whenever it
has been exposed or replaced.

Two paired Node 22 runs on the 2,106,382,126-piece Simulator replayed
239,317 main-line plies, then physically moved the BLACK-input bishop
from `(143278,-22)` to `(143279,-21)`. Each pair alternated which board
calculated first. The control explicitly read every main-line Undo position.
Both boards independently checked their histories, produced the same eight
White moves and explanations, and played the same eight physical Black waits.

| Median over the six wall shuffles after the initial two replies | Exposed Undo positions | Ordinary live positions |
| --- | ---: | ---: |
| Wall time, first pair | 613 ms | 325 ms |
| Final prefix comparison, first pair | 158 ms | 70 ms |
| Wall time, repeat under heavier load | 1,375 ms | 808 ms |
| Process CPU time, repeat | 578 ms | 376 ms |
| Final prefix comparison, repeat | 402 ms | 177 ms |

These are complete strategy previews on already assembled positions.
The benchmark ran on a shared Windows host, with separate construction
and prefix verification for each board. A fully editable history still
requires reading its checked moves before publishing a decision.
A separate check recorded the same 239,337 main-line plies twice with
each Undo implementation and compared the full resulting sparse boards.
Recording used 31.5–33.4 seconds of process CPU in the original and
32.2–32.9 seconds in the revised implementation.
[Probe inputs, source and raw measurements](audit-storage.md#december-10-editable-simulator-histories)

## Reproduction

```sh
node tools/diagnostics/probe-black-input-starts.js collatz
node tools/diagnostics/probe-black-input-starts.js collatz --prompt
node tools/march/probes/probe-march-component-starts.js collatz 17 3290,-47 3290,-48 wait 1 17 3 800
node tools/march/probes/probe-march-component-starts.js game-simulator 239317 143278,-22 143279,-21 local 1 17 3 800
node tools/march/probes/probe-march-component-starts.js game-simulator 239337 143298,-79 143294,-83 raid 1 17 3 800
```

The inventory accepts an optional main-line ply bound (default 250,000).
Every additional physical continuation past the first reply is sampled.
The finite inventory omits arbitrary distant register repositionings. The
kingless milestone and the games reaching a king capture establish their
individual outcomes. Other legal continuations remain open.
