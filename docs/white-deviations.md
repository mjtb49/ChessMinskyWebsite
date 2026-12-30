# White deviations and Black responses

This document specifies the current Black response policy and the supervised
[White-deviation reviewer](https://mjtb49.github.io/ChessMinskyWebsite/white-deviation-review.html). The executable
dispatcher is [machine-strategy.js](../src/strategy/black/machine-strategy.js), with authored
defense pairings in [main-line-defense.js](../src/strategy/black/main-line-defense.js).
The opposite direction is documented in [White guardian roles](white-guardian-roles.md).

The reviewer studies hypothetical state-queen sacrifices, approved local
refutations and actual bishop arrangements. Its sign-offs are separate from
the automated [Black-deviation tests](black-deviations.md). The JZ
missing-critical-pawn tests and actual blue/edge criteria do not expand this
manual approval inventory or certify an unreviewed Black defense.

## Exact live response order

Black must be to move in an unfinished game. Every proposed move is checked
against the actual sparse position, regardless of the playback legality toggle.
The dispatcher applies the following order; a stated stop is not permission to
skip the unresolved obligation and choose a lower-priority wait.

| Rank | Condition and response |
| ---: | --- |
| 1 | Capture a physically reachable White king, including a king in an unindexed position or one placed by an editor. |
| 2 | With the 50-move rule enabled and at least 99 elapsed halfmoves, try an enclosed-king wait, or a permitted R1 residue wait in a machine without HALT/Black king. Play it only if a copied game confirms an immediate 50-move draw. |
| 3 | If still on the attached main line, play its unique or explicitly equivalent recorded Black response. A numerical BLACK input stops for the user's value and offset. |
| 4 | Require an attached line paused by a White deviation. A Black move differing from the programmed reply ends supported automatic continuation until Undo. Manually playing the exact programmed move uses the same dispatcher and preserves its continuation. |
| 5 | Resume the newest applicable approved capture certificate. Match White's actual branch, play its recorded Black reply, resolve its real pipe handoff, or supply a concrete wait for an approved harmless White move. A departure from the certificate stops. |
| 6 | Accept an available approved state-queen sacrifice. Try all approved capturers, checking the complete local certificate and its resources on the live board. An inactive missing resource can make that capturer inapplicable; an impossible approved branch or unsupported required continuation produces an explicit stop. |
| 7 | Close an open Bishop Lock that the state queen actually retreated through. This precedes ordinary defenses and forward lock selection. |
| 8 | Stop for a free non-ignorable White pawn outside an active certificate, or a last White move by another unsupported piece. Approved harmless moves continue to the same threat checks as queen moves. |
| 9 | Apply a legal reactive defense of a threatened 50-move-component critical pawn, preserving the other required defenses. |
| 10 | Run the prescribed-defense selector below: eligible gate restoration, then named bishop/register defenses. If a required threat remains unanswered, stop. |
| 11 | Close the next forward-route Bishop Lock. Once it is verifiably closed, use the original enclosed Black king; only in a machine with no HALT and no Black king, try an R1 residue wait. The resulting move must preserve required defenses. If no concrete resource exists, stop. |

Within rank 10, compute current uncovered critical-pawn threats and applicable
register preparations first. If **no register response is due**, try an eligible
50-move gate restoration and then an eligible ordinary gate restoration, each
on a copy of the position with all defenses preserved. Next, try the named
bishop responses followed by the named register responses, in authored rule
order, deduplicating identical moves. A rule requiring BLACK input requests it.
The code does not search for an alternative defender or invent a destination.

An approved capture requires a current signed policy, its bishop configuration
and square exclusions, a real legal capturer and executable prescribed replies.
Earlier approved pawn moves or captures need not leave the entire component at
its reference snapshot. If the sacrifice itself captures a configuration
bishop, matching accounts for that exact capture; unrelated missing bishops
are not ignored. Waiting resources are checked on the post-capture position.
Capturing the queen is not itself a terminal draw or win.

For a nonterminal wait, Black checks whether White can immediately capture
any surviving Black king on the resulting board. An attacked king step can
leave another direction or a second HALT chamber available. When an approved
pawn continuation still needs a defender, Black also checks each candidate
wait against that continuation. In a kingless machine the same check applies
to the allowed R1 residues. A verified immediate fifty-move draw ends play
before White has a reply.

In long games the king-capture check and enclosed-king waits recover each
original king's location from the retained move history at 128-ply intervals.
Undo can replace a move at the same ply, so each checkpoint belongs to its
actual move. A king or clock-pawn shuttle is classified from the position
immediately before the shuttle. On clocked generated seed 149, the median
time to check for a Black capture of the White king at ply 24,999 fell from
3.50 ms to 0.021 ms. The Node timing used seven batches of 200 calls on
the same position. [Probe details](audit-storage.md#generated-and-joint-deviation-samples)

The original lock bishop owns its closure. Forward selection, retreat
closure and subsequent waiting all use its physical move history. A second
bishop on the native square or blocking square cannot discharge the
obligation. An isolated setup with the original bishop already on the
blocking square can use its enclosed king. Undo restores the original
piece's eligibility.
[Non-state White deviations and replacement tests](white-piece-departures.md)

At a state-queen departure, Black looks up the relevant bishop lines,
register cues, pawn guards and opened gates in their original authored
order. A current register value or previous JZDEC visit still determines
which branch applies. A verified capture of the state queen can bypass
this lookup. [Large-preset replies and bounds](late-white-departures.md#large-preset-departures-at-seven-more-turns)

### White's dummy moves in the machine viewer

After White deviates, the viewer can suggest a physical move back to a marked
square and then advance her original state queen along the recorded route.
Every landing is checked against the actual Black pieces. A bishop closing a
lock farther along the route can still leave several gates for White to pass.
If the queen has already passed the bishop when it closes, she can finish
the open part of that passage. A confirmed WHITE repeat count carries
through the deviation. The viewer leaves a new numerical input to its player.
When the next passage is closed or unsafe, White first looks for a safe king
move. Black keeps answering under the deviation policy throughout.
If a safe quiet queen move is available with 98 quiet halfmoves already
played, White tries a safe push of the independent clock pawn to buy time
to play that move. Once the queen is blocked, the usual king priority applies.

For an off-route queen the viewer checks direct moves, two-move returns and
the queen's own previously visited squares. If those paths are cut off, it
searches for a new detour of up to six queen moves. Per candidate mark, this
search expands at most 96 positions, using landings within 12 files and ranks
of either endpoint and allowing a final bend to the mark. Black's next reply
can change the board, so White checks the continuation again on her next turn.
A longer unfamiliar detour can fall outside these bounds.

If neither route progress, a king move, a clock pawn nor a short quiet
move is available, the viewer checks longer waits by already mobile
sliding pieces. It samples near both ends and the middle of a clear
segment, or near the origin of an unbounded ray. A candidate still has
to pass the quiet-move checks. This fallback can miss a lone distant
landing. It never searches every square of a long pipe.

If White reaches a new JZDEC instruction this way, Black's gate defenses use
the register value at the queen's entry. A register entering with value one
takes the nonzero branch through its final gate, even after its value falls
to zero. [Played deviation tests](../test/playback/white-deviator-route.js)

Small BLACK I/O gives an example of a limit on Black's replies. With the
White queen on `(114,-70)`, R1 on its input guard square X at `(122,-70)`
controls the next mark, `(118,-74)`. White waits. If the forward bishop
lock is already closed, the critical pawn is defended and R1 has no legal
same-value wait, this kingless preset has exhausted its prescribed Black
moves. The viewer leaves this position open for manual play.

When the state queen threatens the original R1 queen on X after a deviation,
Black can still choose a numerical input. Submit a nonnegative value and an
allowed S-square offset, or move R1 to the corresponding empty S square.
The responder checks the path, R1's safety and the critical defenses on the
resulting board. A later waiting move by White on the same cue keeps the
chosen input. Undoing the retreat reopens the choice.

Each BLACK state has its own S diagonal through its own X. The register
approach, defended leaks, numbered S squares, permitted manual landings and
return to R1 follow the current instruction's diagonal. This also applies
when an editor machine visits several BLACK inputs in succession.

For a physical example, play 36 recorded plies in Small BLACK I/O. Move
White's queen from `(114,-70)` to `(115,-71)`. After Black closes the lock
on `(22,61)`, play `(115,-71)` to `(118,-74)`. Black can now move R1 from
`(122,-70)` to `(1515,-1463)` for value 13 and offset 3, or to
`(995,-943)` for value 0 and the same offset.

## Deviation types and required handling

| White action | Black's obligation |
| --- | --- |
| State queen makes a recorded forcing move | Use the recorded response or the named live critical defense. |
| State queen sacrifices on an approved square | Follow the validated capture certificate before considering a defense or wait. |
| State queen stops early, retreats or takes another quiet square | Recompute actual threats; close a retreated lock first, otherwise apply defenses and the forward lock/wait policy. |
| State queen attacks a main-line critical pawn or exposes a reachable leak | Use its designated bishop endpoint or named register diagonal. Ordinary noncritical pawn threats create no new reactive obligation. |
| State queen reverses through an ordinary gate | Recompute threats and passage for this opening; a gate and a Bishop Lock have different roles. |
| A signed ignorable White pawn moves | Treat the original pawn's move as a White waiting move, but still check discovered queen threats. During a certificate, supply a concrete wait without advancing its cursor. |
| The tracked outside clock pawn quietly advances one square | Treat it as a waiting move and reset the actual halfmove counter through ordinary move execution. |
| The original White king quietly shuffles within its waiting cell | Treat it as a waiting move. King captures or departures are not exempt. |
| A non-ignorable White pawn moves in an active refutation | Select its actual certified branch, including all capture/advance alternatives covered there. |
| A free unapproved pawn, non-state queen or other unsupported White piece moves outside a certificate | Stop with the missing policy obligation. |
| A WHITE or BLACK input decision is required | Request that input; route discovery does not choose its numerical value or branch. |
| White omits the clock-pawn reset near the move limit | Rank 2 may supply a verified immediate draw. Backtracking does not reset the clock. |

Ignorability follows an original pawn through movement, capture and Undo. A
replacement on its square does not inherit the annotation. The mark alone
does not approve queen captures, supply a remote guard or waive discovered
critical threats.

## Defenses, locks and special squares

All coordinates below are template-local. Ordinary critical-pawn pairings come
from the authored state-queen cue and its following named Black move in
[component-lines.js](../src/playback/component-lines.js),
[inc-line.js](../src/playback/inc-line.js) and
[instruction-lines.js](../src/playback/instruction-lines.js). Original geometry binds
the pawn to that defender; current blockers determine whether its live defense
works. The state queen need not remain on the earlier cue square.

| Component / obligation | Exact local rule |
| --- | --- |
| Bishop Lock | Close the original bishop `(5,9) -> (4,8)`. Actual crossing of `(4,8)` determines route progress and reversal. Merely entering its surrounding pipe is insufficient. |
| WHITE entrance repeat decision | When both route locks are open, prefer the lower/repeat lock if White can reach `(39,25)` with pawn `(39,24)` undefended by the bishop at gamma `(31,32)`, or `(39,42)` with pawn `(38,41)` undefended by delta `(39,40)`, evaluated after that queen move. Otherwise choose the higher/continue lock. |
| JZDEC, positive branch | Prepare the actual register queen on JA before the lower-gate threat; critical pawn `(26,51)`, JA incoming ray from `(25,52)` in direction `(-1,+1)`. |
| JZDEC, zero branch | Prepare the actual register queen on JB; critical pawn `(76,51)`, JB incoming ray from `(77,50)` in direction `(+1,-1)`. |
| JZDEC sacrifice exception | The actual register queen may capture the state queen on `(26,51)` or `(76,51)` in every actual bishop configuration, with an unobstructed corresponding named-ray capture. This explicit authorization is independent of the review's selected single guard and automatic exclusions. It does not authorize arbitrary squares, pawn captures or synthesized queens. |
| BLACK input | Prepare R1 on S, whose local ray starts at X `(35,48)` in direction `(+1,-1)`; occupy X to defend pawn `(35,80)`. A threat against that queen at X invokes the authored retreat/input, requiring the user's value. |
| Pipe-L (leak) | Additional register-queen sacrifice capture at `(11,21)`, requiring a signed arrangement, the designated real guard, legal capture and verified local refutation. |
| Pipe-R (leak) | The same conditional exception at `(19,21)`. |
| 50-move upper bishop | Threats to `(7,23)` require endpoint `(8,22)`; threats to `(17,21)` require `(12,26)`. |
| 50-move right bishop | Threats to `(23,25)` require `(30,18)`; threats to `(23,13)` require `(24,12)`. |
| 50-move lower bishop | Threats to `(15,11)` require `(14,10)`; threats to `(7,11)` require `(10,14)`. |

Register preparations also trigger on their authored queen cue, on a legal
approach to the next forcing square, and on a reachable leak of the same named
diagonal. JZDEC uses the actual zero/nonzero branch; BLACK lock discovery follows
its fixed queen route without inventing an input. A queen already on its
required guarding diagonal, or X where prescribed, satisfies the obligation
only if the actual defending line is clear.

An ordinary gate may be restored on a free tempo only after the state queen
has crossed its authored return square for the current opening. Stopping on
that square is not passage. A reverse crossing clears passage, and reopening
does not inherit passage from a previous visit. Before passage, a nonforcing
move costs White the next lock instead of receiving a gratuitous restoration.
Real critical threats remain reactive throughout. In the 50-move component,
only the upper and lower gates are optionally restored; its right bishop is
the alternating critical-pawn defender.

Black selects the next lock directly from the placed transitions and
the most recent physical crossing by the original state queen. Before
her first crossing since the deviation, Black uses the recorded chapter
where White departed. An upward crossing leads from a state to its
successor's arrival lock. A downward crossing leads to the current
state's departure lock, also when a clock gate intervenes. For JZDEC the
register value at entry determines which departure to use. Beyond the
last lock at HALT there is no further forward closure. In the absence of
a higher-priority reply, the viewer leaves that position open for manual
play. Retreat through an open lock still calls for its closure.

For WHITE, the current corridor, reachable paired threats and actual
bishop positions decide between repeat and continue. The horizontal
connector commits to repeat. When both routes remain possible, Black
excludes an already closed lock from that choice. Two routes to the
same lock are unambiguous. Undo restores the previous physical choice.

A repeat makes an earlier lock relevant again. In the
[ply 67 regression](../test/strategy/black/lock-selection.js), the queen
leaves (330,23), visits (330,51) and (330,65) in either order, then
visits (330,79), (347,79), (347,96), (453,96), (462,96) and (462,35).
Both orders leave the same board. Black closes (331,45) to (330,44)
without playing any hypothetical future instructions.

King waits use only the original enclosure. R1 waits are available only without
HALT or a Black king: they preserve the encoded value and named guarding
diagonal, avoid reserved R2/R3 and applicable JB-barrier residues, retain
critical/leak defenses, and do not expose R1 to the state queen. A captured HALT
king does not create permission to substitute this resource.

Custom positions can omit their king index. Both terminal captures and
enclosed king waits locate their original kings from placed pieces in that
case. A live Black king added in the editor also rules out an R1 wait.

## Physical checks across the ten presets

On 29 November 2026, two legal White deviations were played in each of eight
lines per preset. Lines began after 0, 8, 26 or 52 recorded plies. The White
moves included 40 short queen advances, 11 queen retreats, 87 clock-pawn
pushes and 22 king shuttles. All 160 Black replies were legal. Rewinding
each reply invalidated the old proposal and selected the same physical move
and reason again. Black played 80 bishop moves, 48 king moves and 32 register
queen moves. No line stopped on a missing response.

| Preset | Two-deviation lines | Black replies | Reproduced after Undo |
| --- | ---: | ---: | ---: |
| Small INC | 8 | 16 | 16 |
| Small JZDEC | 8 | 16 | 16 |
| Small BLACK I/O | 8 | 16 | 16 |
| Small WHITE I/O | 8 | 16 | 16 |
| Four-state, clock off | 8 | 16 | 16 |
| Four-state, clock on | 8 | 16 | 16 |
| Collatz True | 8 | 16 | 16 |
| Collatz False | 8 | 16 | 16 |
| Universal | 8 | 16 | 16 |
| Halting Game Simulator | 8 | 16 | 16 |

These sampled two-reply lines establish local response and Undo behavior.
They end before a game result. The signed capture certificates and the
separate numerical-input, register-defense and terminal-priority tests cover
different obligations. [Physical probe evidence](audit-storage.md#white-deviation-physical-replies)

### Two successive state-queen departures

On December 2 each preset supplied checked main-line prefixes of 4, 14, 32,
54, 80, 108, 146 and 180 plies. At each prefix the state queen tried
distances 1, 3, 8 and 21 on every ray, plus the final and penultimate legal
landings on a bounded ray. This includes every immediate capture by that
queen. After a physical Black reply leaving her alive, she tried the same
inventory again from her actual square. WHITE confirmed two iterations
and BLACK chose value 7 on offset 17 whenever required.

| Preset | First departures | Second queen moves | Physical Black replies |
| --- | ---: | ---: | ---: |
| Small INC | 123 | 1,225 | 1,348 |
| Small JZDEC | 120 | 1,154 | 1,274 |
| Small BLACK I/O | 114 | 1,084 | 1,129 |
| Small WHITE I/O | 123 | 1,225 | 1,348 |
| Four-state, clock off | 126 | 1,234 | 1,360 |
| Four-state, clock on | 119 | 1,182 | 1,301 |
| Collatz True | 121 | 1,177 | 1,298 |
| Collatz False | 125 | 1,096 | 1,221 |
| Universal | 120 | 1,154 | 1,274 |
| Halting Game Simulator | 123 | 1,225 | 1,348 |
| **Total** | **1,214** | **11,756** | **12,901** |

Black captured the state queen 2,203 times. None of the physical replies
left a Black king open to immediate capture. The 69 remaining cases all
stopped for manual play in kingless Small BLACK I/O after the 32-ply prefix.
For example, White moved from (100,−55) to (101,−55), Black closed the
lock on (22,61), and White moved to (102,−55). R1 had no prescribed wait
that preserved its defenses. In the unclocked four-state game after 108
plies, two second moves forced Black's numerical input and both submissions
were played. The search stops after the second Black response or the loss
of the state queen. A December 9 replay matched all 12,970 decisions, including
the exact Black moves, reasons, numerical inputs and manual stops. Universal
again supplied 1,274 physical replies and the Halting Game Simulator supplied
1,348. [Reproduction and full traces](audit-storage.md#december-9-deviation-replays)

A [later survey of all ten presets](late-white-departures.md) tried every
legal square within 12 queen steps on each ray, and the far end of each
bounded ray, at later main-line turns. It also measured the Black response
after 4,000 plies on Universal and 12,000 on the Halting Game Simulator.

After an approved capture, an inserted king or pawn wait must preserve the
remaining signed replies on the resulting board. If closing the forward lock
would spend its bishop too early, Black can use an independent enclosed king
wait. The same-value R1 substitute requires both an absent Black king and
a machine without HALT, even if an available king wait fails the continuation
check. Black rechecks the physical actor,
victim and path before playing a later prescribed move. A component-wide JZ
approval also retains the original pawn annotations after the JA or JB
recapture. [Post-sacrifice probes on all ten presets](deviation-continuations.md)

## Local review and approval

Run `npm run web` and open the
[reviewer](https://mjtb49.github.io/ChessMinskyWebsite/white-deviation-review.html). Select a component and its actual
bishop arrangement. The inventory uses arrangements encountered in recorded
component/instruction routes, including the two JZDEC branches, BLACK's queen
on X and HALT's nonterminal positions. It does not form arbitrary Cartesian
products of bishops. Optional queen-position/approach probes expose additional
experiments without requiring duplicate arrangement approvals. The four
single-piece templates are not independent review scenarios.

| Mark / result | Meaning |
| --- | --- |
| Green square | At least one supported hypothetical queen capture is harmless or has a locally contained/conditional pawn refutation. Reachability by White is not asserted. |
| Amber square | Tested captures release movement without a complete supported refutation. Hover identifies newly available moves. |
| Gray square | Unclassified or no applicable capture. This is not evidence of safety. |
| Red exclusion | Explicitly forbidden for the reviewed capture policy. Explicit unsafe markings override automatic analysis. |
| Cyan White pawn | Original pawn marked ignorable; its moves are omitted under the author's waiting-move assertion. |
| Pink Black pawn | Expendable in review analysis: it remains a blocker for Black, cannot act as a defender, and does not shield Black from White sliding attacks. Actual chess legality is unchanged. |

Select **Recapture diagonal for this arrangement** to declare JA/JB for JZDEC,
S for BLACK, or no external guard. This is availability **at the recapture**,
not continuous guarding or an extra preparation tempo. A real queen must have
a clear incoming approach without abandoning another required defense. After
entering the component it becomes one ordinary local queen; it cannot serve as
two independent guards. A queen already on X is represented locally, with no
duplicate external resource.

The horizontal WHITE connector is reviewed as one standalone strip. Its signed
bounds contain every local refutation move; outward White moves remain
unresolved. Neighbor pieces, outside capturers and invented pipe handoffs are
not supplied. Full-machine execution checks those moves on the real strip.
Generic repeated-pipe policies apply only outside every placed component's
complete rectangle, including its empty cells.

**Next unapproved scenario** navigates without approval. **Approve & next**
records the author's arrangement sign-off and turns remaining classified amber
squares into arrangement-specific exclusions. Shared pawn marks remain
component-wide. Changing geometry, guarding assumptions or shared markings
invalidates the relevant sign-offs. Existing browser-local records, including
deliberately empty records, take precedence over shared defaults.

Use **Export all component reviews** for a backup. Shared approved policies
reside in `src/data/reviews/component-redesign-reviews.json`; the live overlay
uses `capture-redesign-overlay.json`. The viewer fetches that file on first
use and shares it across machines in the tab. Each signed scenario indexes
its ordered capture rows in a common table. Run `npm run web:reviews` after changing
shared approvals, geometry or analysis. Unexported browser drafts do not become
live shared policies automatically. Approval is a human assertion, never an
automatic proof of all reachable histories.

The seven JZDEC State Bottom bishop arrangements use the White rook on
`(265,39)` alongside the bishop on `(264,39)`. Recomputing the signed
arrangements reproduced all 3,672 ordered capture rows, including their
capturer origins, chain outcomes and external guards. The existing authored
exclusions therefore carry over to this geometry.

## Captures at diagonal joins

The last Black pawn at a signed upper port can capture the state queen on
the first square of the adjoining diagonal. For example, on the unclocked
four-state machine with BLACK input 0 and one WHITE iteration, play 216
recorded plies and move the queen from `(110,89)` to `(132,111)`. The entrance
pawn on `(131,112)` takes her. If White pushes `(131,111)` to `(131,112)`,
the pipe pawn on `(132,113)` recaptures.

At the other end, the signed crossing, turn or merger includes the incoming
pawn pair when checking a capture on its first diagonal square. This also
works with a single free pipe square between components. When two components
meet directly, the departing port and receiving arrangement must both match.
The green overlay and live responder check the same join against the actual
finite path. A nearby component's bishops belong to its own review even
when they appear inside a pipe's rectangular window. The ordinary masks,
explicit exclusions and checks on the live continuation still apply.

On a long diagonal the overlay uses as many 33-tile reviews as the visible
stretch needs. Consecutive windows share a tile so each attacking pawn and
its landing appear together, in either direction. A single-square lookup
still uses one window. When reusing an approved arrangement after pieces
move, both lookups exclude targets occupied by another White piece and
check that the local Black capturer has the reviewed piece type.

## Pawn refutations and pipe continuations

The automatic local analyzer tries a pawn refutation when a capture frees a
non-ignorable White pawn. It tracks all currently mobile non-ignorable pawns,
including previously released ones. Default limits are **2 active pawns, 256
inspected states, 128 White/Black rounds, 4 consecutive Black waits and 4,096
expanded certificate moves/edges**.

Every legal move of every tracked White pawn must have a successful Black
response. Black first tries captures of the last-moved pawn, then a wait; a
capture resets the consecutive-wait count. A White move completing containment
needs no further Black wait. New non-pawn mobility, king capture, too many free
pawns, an unhandled alternative or an exhausted limit leaves the result
unresolved. Ignorable moves are omitted only under their signed assertion.

A first waiting obligation closes the next Bishop Lock; later waits require a
real king or other explicitly supported resource. The isolated lock fixture
plays its local `(5,9) -> (4,8)` closure. Other finite fixtures label external
waiting obligations; HALT cannot assume a separate external king. A symbolic
wait never records a chess pass.

Standard diagonal exits use the generator's ports and an intact two-quantum
collar. A handoff is accepted only as the sole relevant remaining pawn action,
with the receiving-component obligation explicit. Vertical wall continuation
is conditional on intact anchors and no newly available omitted-pawn capture.
In the live machine, NE/NW pawn advances receive real successive pipe-pawn
recaptures; arrival checks the receiver's signed arrangement, actual blockers,
guardian resources and pawn alternatives. Receiver verification is lazy, not a
claim that every distant endpoint was checked before the first capture.

These White-deviation pawn certificates are separate from the archived
Black-deviation pipe audit. Its [no-rerun instruction](black-deviations.md#extended-pipe-crossing-runs)
still applies.

## Inspecting and authoring a refutation

**Needs correction** flags the selected example and saves its notes. **Save
notes / pending** clears that flag. The count above the examples follows
these decisions. Use **Approve & next** to approve the active capture arrangement.

Click a classified square in **Inspect automatic refutation** mode. Select a
capturer and step the read-only hypothetical capture with **Next/Previous**;
branch controls expose White alternatives. The preview does not assert that
White can reach its starting square and does not change the live game.

**Start this capture** opens an editable tree. Play legal moves, return to a
branch to add alternatives, and reopen saved nodes with legality checks.
**Record detected pawn chain** imports checked branches only up to a symbolic
waiting obligation; record a concrete Black wait and recompute from that actual
board. Generated leaves require explicit author approval. A pipe handoff is
not local containment.

**Play recorded Black reply / harmless recapture** uses the selected recorded
reply, otherwise a capture of the last-moved White piece only when it gives no
other non-ignorable White piece new moves. Unsupported strategic waits require
authoring. **Connect this leaf** requires identical entry occupancy and side
to move; it does not synthesize translated geometry or remote resources.
Changing an approved leaf reopens it. Export captures and component reviews to
retain browser work. Importing a replacement review returns an open tree editor
to its original board position. Select a tree from the imported review to
continue editing. Remove incoming links before deleting a referenced tree.

## Validation and limits

The main viewer's green overlay uses approved compact data; full certificates
are checked when previewing or requesting a reply. It checks a field padded
to eight-square boundaries, so a short pan or resize can reveal an approved
capture without recomputing the arrangement. The count describes that nearby
field. Closing a dialog resumes an interrupted lookup. A move, Undo or
machine switch retires results from the old board. An unsupported reply adds no guessed
opponent move; the triggering human move remains visible with an explanation.
The main viewer's **Move →** button,
yellow next-move highlight and **Black plays automatically** checkbox use one
cached response for the current position. Manually playing that exact move
also advances its certificate. If Black departs from the programmed reply
after a White deviation, the status becomes **Unknown — manual play** for both
sides until Undo restores a supported history. A supported White deviation is
labelled **Black can force a draw**, with the reason and next response shown.
An unchecked manual reply made while response selection is still pending is
labelled unknown without asserting that it differed from the strategy.
Unsupported Black responses produce a centered **No programmed Black response**
notification. Both sides' notifications clear when the game, position or
input decision changes.

One remaining manual position is the final Bishop Lock above HALT on the
four-state machine. With two WHITE iterations and BLACK input 0, White can
stop at local `(4,1)` on ply 361 or 363 without the clock, or 497 or 501
with it. Both attacking pawns are inside the lock. The signed arrangement
excludes both captures because the continuation exceeds the two-pawn
analysis limit. The queen has passed the blocking square and there is no
later lock on this route. The viewer leaves the reply to the players.

Relevant implementation tests include `test/strategy/black/machine-strategy.js`,
`test/strategy/black/gate-wait-priority.js`, `test/strategy/black/redesign-register-defense.js`,
`test/strategy/black/pawn-chain-review.js`, `test/strategy/black/pipe-policy-ownership.js`,
`test/ui/white-deviation-review-ui.js` and `test/review/review-pawn-marks.js`.
Run `npm test` for the implementation suite. The [overview test matrix](overview.md#validation-and-evidence)
also lists individual test files.
They cover supported dispatch and containment behavior, not every White move
on the infinite machine. Unavailable guards/waits, unapproved geometry,
unhandled non-pawn releases and unsupported receiving continuations remain
explicit strategy gaps.
