# Direct defenses against the victory march

White captured a king or reached the kingless lock-pawn milestone on every
tested continuation. Four tested Black moves captured the queen White
intended to move. Each time White continued with the surviving pieces.

The first campaign branches from all 29 games in the march gallery with a
recorded activation. It checks the Black turn 2, 6, 18 and 48 plies before
the recorded ending whenever the march has already started. The second
campaign uses the activation itself and the nearest preceding White ply to
the midpoint between activation and the recorded ending in eight games.
Several gallery routes converge on the same HALT chamber.

At each root the probe searches two successive Black turns. It checks
for a physical capture of the White king and enumerates legal steps by
every surviving Black king. If White already attacks a king, the target is
White's highest-priority physical win on the current board. Otherwise the
prediction is White's live response to a physical Black wait on a copy.
Black can capture that mover, occupy its landing, interpose on its slider
ray, or move the piece White intends to capture. For a victim that slides,
quiet retreats cover three squares in each direction and captures can
reach the first opposing blocker at any distance. Interpositions cover
up to 40 squares from each end. The candidate list also includes the
physical wait and any still-applicable recorded reply.

Every distinct candidate is played. White chooses afresh after the actual
Black move. The checker inspects both resulting boards, including original
confinement, fixed capture restrictions, traveller offers and forbidden
vertical pipes. After those two Black turns the late campaign allows up to
80 physical waits and the earlier campaign allows 220. The search does not
enumerate arbitrary remote quiet moves, unbounded slider retreats or a
third independent attack.

```sh
node tools/march/probes/probe-march-final-defenses.js
node tools/march/probes/probe-march-final-defenses.js --from-activation clock-gate critical-crossing two-halts-right kingless-entrance black-input-bypass pair-exchange jz-pipe-side collatz-20-jz-branch
```

## Physical examples

* In `clock-gate`, branch from ply 167. On its second turn Black used the
  clock's Interior 2 pawn on (31,63) to take the intended queen on (30,62).
  White's queen on (22,62) recaptured there and White ultimately took the
  king on (25,18). When the same pawn instead interposed on (31,62), the
  queen on (30,62) took it herself.
* In `two-halts-right`, after ply 213 Black could move the threatened
  king from (113,19) to (113,18). White captured it from (113,15).
  Every legal flight of the other chamber's king was considered as well.
* In `kingless-crossing`, after ply 193 Black moved a register from
  (−220,−1021) to (−220,−1022). White's queen on (4,82) captured the
  original bishop-lock pawn on (21,65). The chess position remained open.

## Coverage

| Search | Roots | Black decision positions | Branch endings | Black plies | White plies | King captures | Lock pawns | Highest clock |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Approach to ending | 109 | 251 | 375 | 2557 | 2557 | 359 | 16 | 21 |
| Activation and midpoint | 16 | 57 | 98 | 3615 | 3615 | 92 | 6 | 71 |

No branch in either campaign drew, lost, exceeded its continuation limit or
stopped on a failed safety check. Each count includes shared moves once per
played search edge. A branch that finishes before its second Black turn has
a single challenge. A kingless milestone leaves the game open for manual play.

The table gives played challenge moves by the original owner. Continuation
waits are included in the ply totals above. All unlisted pockets contributed
zero challenge moves.

| Component and original pocket | Late | Activation and midpoint |
| --- | ---: | ---: |
| `R1` | 15 | 7 |
| `R2` | 14 | 1 |
| `R3` | 5 | 0 |
| `state_caps/halt_state_top.txt/interior-1` | 345 | 89 |
| `state_caps/inc_state_top.txt/interior-3` | 133 | 16 |
| `transitions/bishop_lock.txt/interior-1` | 4 | 0 |
| `transitions/fifty_move_rule_gate.txt/interior-2` | 0 | 26 |
| `transitions/transition_entrance_l.txt/interior-1` | 1 | 0 |

A physical move can have several roles. For example, an escaping king can
also land between the attacking queen and the king's previous square.

| Black move role | Late | Activation and midpoint |
| --- | ---: | ---: |
| capture White king | 0 | 0 |
| king flight | 345 | 89 |
| capture mover | 0 | 4 |
| occupy landing | 0 | 0 |
| move intended victim | 31 | 14 |
| interpose | 27 | 8 |
| reference | 189 | 32 |
| wait | 251 | 57 |

White already had a legal king capture at 27 of the late decision positions
and 0 of the earlier ones. The 40-square endpoint bound left a middle
section unchecked on 3 late rays and 3 earlier rays. The longest
rays had 123 and 333 intermediate squares respectively.

Each entry below gives the physical root plies and completed branch count.
The eight earlier searches use the same game definitions as their late counterparts.

| Recorded game | Late roots | Branches | Earlier roots | Branches |
| --- | --- | ---: | --- | ---: |
| `black-input-bypass` | 281, 311, 323, 327 | 8 | 31, 179 | 4 |
| `black-pipe-side` | 205, 235, 247, 251 | 9 | — | — |
| `clock-gate` | 171, 201, 213, 217 | 15 | 115, 167 | 21 |
| `collatz-13-exterior` | 309, 339, 351, 355 | 15 | — | — |
| `collatz-20-crossing` | 255, 285, 297, 301 | 15 | — | — |
| `collatz-20-jz-branch` | 407, 437, 449, 453 | 15 | 137, 295 | 8 |
| `collatz-20-jz-entry` | 401, 431, 443, 447 | 15 | — | — |
| `critical-crossing` | 237, 267, 279, 283 | 15 | 51, 167 | 8 |
| `halt-counterattack` | 115 | 4 | — | — |
| `halt-exit` | 167, 197, 209, 213 | 15 | — | — |
| `jz-bypass` | 289, 319, 331, 335 | 8 | — | — |
| `jz-pipe-side` | 307, 337, 349, 353 | 9 | 27, 191 | 4 |
| `jzdec-bottom` | 175, 205, 217, 221 | 9 | — | — |
| `kingless-crossing` | 147, 177, 189, 193 | 11 | — | — |
| `kingless-entrance` | 101, 105 | 5 | 99, 103 | 6 |
| `nice-5-logic` | 243, 273, 285, 289 | 15 | — | — |
| `nice-5-roof` | 261, 291, 303, 307 | 15 | — | — |
| `number-9-register` | 285, 315, 327, 331 | 15 | — | — |
| `open-exit` | 167, 197, 209, 213 | 15 | — | — |
| `pair-exchange` | 183, 213, 225, 229 | 8 | 57, 143 | 6 |
| `register-raid` | 217, 247, 259, 263 | 15 | — | — |
| `repeated-raids` | 213, 243, 255, 259 | 15 | — | — |
| `three-register-logic` | 267, 297, 309, 313 | 15 | — | — |
| `three-register-lower` | 261, 291, 303, 307 | 15 | — | — |
| `transition` | 155, 185, 197, 201 | 15 | — | — |
| `two-halts-left` | 167, 197, 209, 213 | 21 | — | — |
| `two-halts-right` | 167, 197, 209, 213 | 21 | 111, 163 | 41 |
| `unclocked-entrance` | 77, 89, 93 | 11 | — | — |
| `unclocked-exit` | 89, 101, 105 | 11 | — | — |

Node 22.14.0 ran the probes on Windows x64. The local index and per-root
traces record the game inputs, code fingerprints, candidate origins, chosen
plies, clocks and endpoints. [Evidence locations and digests](audit-storage.md#direct-defenses-against-the-march)
