# White guardian roles

White's automatic replies use compact roles derived from the component's
already-loaded pieces. No policy files, shards or square-by-guardian matrices
are downloaded. The runtime caches the derived policy for each template;
the component tools derive the selected arrangement's policy in a worker.
`npm run web:white-strategy` validates the roles without writing files.

Each actor records its original square, piece kind, enabled flag, role and
capture rule. The rules use ordinary capture geometry: sliding rays can reach
beyond the component, subject to the actual blockers. Only the inspector's
drawing is clipped to the component or joined corridor and its one-square rim.

| Piece | Role | Capture rule |
| --- | --- | --- |
| White queen | `wall-queen-guardian` | Rank, file and diagonal rays. |
| White pawn | `pawn-capture-guardian` | The two forward diagonals, toward increasing local Y. |
| White rook | `rank-file-guardian` | Rank and file rays. |
| White bishop | `diagonal-guardian` | Diagonal rays. |
| White knight | `knight-guardian` | Knight jumps. |
| White king | `adjacent-square-guardian` | Adjacent squares under the viewer's king-capture convention. |
| Mobile state queen | `state-queen` | Excluded from ordinary fixed-guardian replies. |
| Authored stationary pawn | `stationary-pawn` | Never captures; it remains an occupied blocking square. |

The [authored exception list](white-guardian-exceptions.md) overrides generic
roles for specific pieces. The inspector displays each restriction and reason.

These are implementation roles, not a complete semantic annotation of every
piece in the manuscript. Guardian candidates have deterministic priority:
queens, pawns, rooks, bishops, knights, then kings; within a kind, increasing Y
then X at the actor's original square. Surviving guardians keep this priority
after moving. The live viewer orders candidates across components by the same
piece-kind and original world-coordinate rule. An available Black-king capture
takes priority over capture of the last moved Black piece. Captured, blocked
and excluded actors are skipped, so a lower-ranked available guardian can reply.

Policy version 3 also skips every capture of a defended original gate bishop,
for every White piece kind. The defense test uses the position after the
hypothetical capture, so discovered defenders count. Gate identities follow
their recorded moves. The release, sandbox and live-game checks additionally
forbid giving any originally immobile Black non-pawn piece even one legal move
after either side's ply. Later interposition or recapture does not erase a
violation. These restrictions take precedence over guardian priority.

`compileWhiteCapturePolicy` creates the actor records.
`whiteCaptureCandidates(policy, target, {board})` finds potential capturers in
that fixed order. With a board it checks the nearest occupants of the relevant
rays instead of expanding a target matrix. Sliding captures have no historical
six-blocker cutoff: their legality depends on the current blockers.
`chooseWhiteCapture` then checks the original actor's identity, follows its
current square through history and checks legal capture. `whiteGuardianPositions`
exposes these tracked positions; captured actors return no position. A replacement
of the same piece kind on an original square does not inherit that guardian's
identity. Captures by displaced guardians are supported in the audit, sandbox
and live viewer, including captures outside the guardian's original component.

## Inspecting coverage

Run `npm run web` and open the
[White guardian inspector](../dist/white-guardian-review.html). Choose a component
and arrangement, then click any piece to see its guardians. Clicking a White
piece also selects its own role and coverage. You can
filter piece types, cycle through actors, locate the selected piece, pan and
zoom, or inspect an exact target coordinate and its ordered guardian candidates.
Joined horizontal-corridor arrangements include neighboring pieces and their
own component restrictions. The inspector identifies each neighbor's source
component and offset; authored exception coordinates remain local to that
source component. **Fit arrangement** includes the entire joined fixture.

The default **Wall support** view shows direct defense in green and reserve
support in blue. It looks beyond friendly blockers to the first Black piece.
Each deeper guardian lists the exact intervening blockers; those pieces must
leave or be captured before it can respond. This is conditional coverage, not
permission to capture through pieces or proof that a particular clearing sequence
is possible. It does not change the response policy. The selected guardian's
**Pieces supported** list includes directly defended White pieces and deeper
pieces behind friendly blockers; selecting an entry shows that piece's guardians.
Lists are expanded in small batches and computed only for the current selection.

**Current** shows immediate geometric defenses only. **Potential** ignores both
White and Black blockers and is deliberately more permissive than Wall support.
All target lists retain the policy's fixed priority order, with direct/blocked
status beside each candidate. An orange background and corner badge identify
every excluded actor, including mobile state queens; the badge remains visible
when the piece is selected or targeted. Stationary pawns additionally retain
their rose background and outline. Such a pawn can still be selected as a defended target.

`whiteGuardianSquares(policy, actorIndex, {board})` supplies the inspector's
finite drawing of the guard map. A sliding ray includes its first occupied square and stops
there. A friendly piece on that square is defended; White cannot capture it.
**Potential** coverage omits blockers and shows where the same rule could reach
if they vacated, within the drawing boundary. It does not establish a legal sequence that removes them.
The inspector is read-only and shows the chosen arrangement, not a claim about
every position reachable during play.

## Limits

The ordinary capture policy follows surviving guardian identities, including
displaced ones. The separate `white-queen-release.js` layer plans local
critical-pawn and critical-piece candidate sequences when no guardian capture
is required. It prioritizes an unguarded gate bishop and stops at the first
actual move by a non-state queen. Its bounded audit is separate from guardian
coverage; a candidate line is not a certificate against every Black reply.
Subsequent queen-army routes remain deferred. The state queen and outside clock pawn are excluded from
ordinary guardian replies. The tracked state queen can capture Black's king;
the HALT audit/sandbox fixture also supports its explicit final approach after
the authored pawn capture. This is not a general checkmate-search engine.

A missing response is a limitation of this partial policy, not a proof that no
White move exists. The [Black deviation tools](black-deviations.md) expose those
limits, retain altered positions after sacrifices and distinguish bounded
evidence from a proof of the manuscript's complete winning strategy.
