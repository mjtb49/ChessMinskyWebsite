# Component strategy review

This is the supervised review tool, not a proof that all deviations are covered.
The isolated reviewer does not modify the main viewer's game. The optional
full-machine integration described below consumes its saved approvals.

## Full-machine overlay and Black opponent

The main viewer now has a **Reviewed Black strategy** section:

- **Show green capture squares** checks nearby component instances against the shared approved export. Zoom in: overview scales do not scan the machine. Green means an approved local queen-sacrifice refutation is available with the current local arrangement; it does not assert that White can reach the square or that every external continuation is implemented.
- **Inspect refutations (click board)** turns board clicks into read-only previews instead of moves. Click green, choose a capturer and step with Previous/Next. A branch selector exposes White's alternatives. Local detail follows the refutation; Whole component shows the complete fixture. Closing the dialog leaves the live position and history unchanged. External waiting moves and pipe handoffs remain explicitly labelled.
- **Black replies automatically** responds to ordinary main-line White moves as well as deviations. Enabling it on a pending Black turn also requests a reply. A single White playback step gets a Black reply; Play and State jumps already supply their recorded Black turns and do not get duplicate replies. Undo does not immediately replay the undone Black move. **Play one Black response** requests a reply on demand. BLACK's numerical input still requires entering a value and S-square offset. Opponent moves always use chess legality checks, even if fast main-line playback is selected.
- An unsupported response displays a prominent **Black cannot reply** warning over the board, with its reason repeated in the sidebar. The game is unchanged; dismiss the warning, undo or inspect the position. It does not repeatedly retry the same unsupported turn.

The overlay uses the precompiled `dist/data/reviews/capture-overlay.json` table instead of rerunning pawn-chain search whenever the camera moves. Its keys include the reference local pieces (excluding the hypothetical state queen), ignored pawns, guard availability, analysis options and signed policy. An exact live snapshot is preferred. After other captures or pawn moves, a signed policy with the same bishop arrangement can still be used: its reference geometry supplies the approved responses, while live checks exclude missing capturers and blocked capture paths. An unavailable register guard is never synthesized. Results stay visible while panning, are published one component at a time, and use bounded caches. Full refutation trees are computed only when inspecting a square or requesting an opponent response; compact overlay entries cannot themselves be executed as certificates.

An approval asserts that its refutation strategy covers the component; it is not an exact-position whitelist. The opponent checks the prescribed moves against the live board, not whether every other pawn remains at its demonstration square, and does not re-prove the approved strategy by enumerating newly available White alternatives. The original template fingerprint, signed bishop configuration and red-square exclusions still apply. Every prescribed branch must remain executable, including the initial capture and any later recaptures; concrete waits and pipe handoff continuations still need their real resources. Reused reference previews explicitly say that earlier live captures/pawn moves are not shown. INC's reported history ending with (153,146) → (153,142), after advancing the ignorable pawn from (151,145) to (151,147), therefore accepts with (152,143) → (153,142), rather than waiting with R1. Tests cover zero/one/two pawn advances, Undo, removed approvals, red markings, and illegal recorded moves.

When the sacrifice captures a Black bishop, configuration matching accounts for that exact last queen capture: the signed arrangement describes the bishop before it was captured. This applies to both exact snapshots and reusable policies after earlier pawn captures/advances. Other missing bishops are not ignored. The START clock-gate history ending (166,104) → (162,104), after freeing and advancing the ignorable pawn on the 165 file, is answered by (163,105) → (162,104). Regression tests include Undo, an unrelated missing bishop, and continued ignorable-pawn play after the queen capture.

After changing shared reviews, component geometry or pawn-chain analysis, regenerate the derived table with `npm run web:reviews`. This is a local, one-time compilation, not part of machine generation or website publication. A missing/stale entry falls back to cancellable local analysis and is cached for subsequent views. No browser-local review drafts are incorporated by this command.

The 50-move gate additionally has six reactive critical-pawn defenses: upper bishop to alpha/beta for pawns (7,24)/(17,22), right bishop to gamma/delta for (23,26)/(23,14), and lower bishop to epsilon/zeta for (15,12)/(7,12), in template-local coordinates. Approved queen captures take priority. Each defense requires a real threat, the original tracked bishop at the appropriate endpoint, a legal move, and preservation of the other threatened-pawn defenses. Unrelated pawn changes and capture-review snapshots do not erase this pairing. The bishops may independently occupy either endpoint; this does not approve extra green capture arrangements. Backtracking reuses these rules, not a finite recorded sequence, and only the real game counter decides the 50-move draw.

Inside the 50-move gate, lock selection checks the current open corridors to same-state locks using bounded one- or two-segment queen paths. For example, INC's (154,104) to (172,104) selects the enclosing lock at (155,124), not the later (155,68) lock. Multiple reachable locks stop with an explicit diagnostic rather than choosing arbitrarily. Outside this case the recorded-route and reversal rules below still apply; this is not a general lock-reachability proof.

The response priority is approved capture/certificate continuation, the threatened square's prescribed main-line defense, closing the next concrete bishop lock, then a concrete enclosed-king move. An open ordinary bishop gate is restored when this preserves current defenses and does not consume a required register-preparation tempo. Gates are not locks. A quiet first deviation anchors lock discovery to the recorded pre-deviation route. JZDEC's explicitly equivalent bishop-first/register-first defenses do not make that route ambiguous. If the state queen reverses through a lock previously crossed on the main line, that lock becomes the closure target; this also updates an earlier cached target and follows Undo. Ambiguous WHITE continuations and unresolved BLACK numerical inputs are not guessed.

Machines without a HALT state or black king use an R1-queen residue shuttle after the selected lock is closed. It keeps the same encoded value and current register/guarding diagonal, normally alternating residues 0 and 3. R2/R3-reserved offsets and JZDEC's JB-barrier offsets are excluded. Candidates must be empty, legally reachable, retain critical-pawn and accessible-leak defenses, and not expose the queen to White. The fixed X defense square is not an input residue. If no safe same-value move exists, the opponent stops explicitly instead of inventing a new input or abandoning a guard. Existing HALT kings retain priority; this is not a fallback for a captured king. External-guard refutations follow the real queen's position through waits and Undo.

Ignorability is a permanent annotation on the original pawn, separate from approval of a live component arrangement. The opponent traces a moved pawn back through its actual history and reads the marking from its original template's matching review fingerprint. Earlier queen captures, the queen leaving the component, changed bishops, and the pawn leaving its component do not revoke that marking. A different pawn occupying the same square does not inherit it. Capture/refutation policies still need their signed bishop configuration and legal prescribed moves; an ignorable annotation alone does not approve a capture. In particular, INC's (151,145) pawn remains ignorable after White captures the black pawn on (151,146) and moves the queen away.

Quiet advances by the tracked 50-move-rule prevention pawn, White king shuffles inside its original two-square waiting cell, and moves by signed ignorable pawn identities are treated as White passes. Before a sacrifice, the usual critical-defense/lock/king priorities still apply. During a certified refutation (including a pending pipe handoff), a pass gets a concrete lock/king waiting reply without advancing the refutation cursor. Once a certified leaf is reached, subsequent harmless moves continue to get waiting replies. Ignorable identities survive the sacrifice and later pipe certificates; an unrelated pawn entering the same square does not inherit approval. Pass/reply pairs are tied to actual history objects and only committed after a successful legal Black move, so Undo and branching do not reuse an old response. Unapproved pawn moves, king captures or king departures from its waiting cell still require a programmed response rather than being silently ignored.

BLACK input's numerical choice does not change its state-queen route. For lock discovery only, the opponent follows that route's fixed named queen squares through the state and into its departure pipe, without selecting a value or moving the register queen. A genuine main-line input turn still prompts for a value. The four-state quiet deviation (756,-72) → (756,-86) closes this outgoing lock; later quiet moves use the enclosed king once it is closed. Tests check Undo and agreement with checked main-line runs for several input values.

Bishop-lock routing uses crossings of the guarded squares in the central pipe, derived from the finite lock template's Black attacks, rather than only the bishop's closing square. The actual state-queen move updates route progress even when it is the first deviation, passes through without stopping, or leaves the original deviation anchor unchanged. Forward crossings advance lookahead past already-crossed locks; reversing through a lock restores that lock as the closure target, including locks first crossed after deviation. Undo restores the previous crossing history. In the four-state machine without the 50-move component, (506,95) → (506,22) therefore closes (331,55) → (330,54), not the already-passed (507,81) → (506,80). Approved captures and required critical-square defenses still take priority over actually closing the selected lock.

`main-line-defense.js` indexes the authored White cue, designated Black actor, and prescribed destination. Threat rays select these rules directly; the opponent no longer enumerates review-arrangement bishop destinations or tries arbitrary register moves. Actor identities follow the actual history, not the playback cursor frozen at the first deviation. JZDEC's dual gate uses its recorded register branch. The selected response is still checked for legality and preservation of critical-pawn defenses. For INC's (96,-986) → (96,-935), lock closure (23,98) → (22,97), then (96,-935) → (96,-402), Black responds (104,-402) → (100,-406), guarding the pawn at (99,-405). This defense does not depend on a black king being present.

Critical-pawn obligations come only from the main line: a gate's authored queen cue and bishop endpoint identify its pawn in the original geometry; JZDEC/BLACK register pawns and clock-gate pawns have explicit coordinates. Identification is independent of whether the defender is still present. Following the author's clarification, other pawns are harmless or covered by approved static defenses, so attacking them does not require a fresh guard or block a waiting move. This replaces the former geometric exceptions for harmless gate pawns. It does not approve new queen-sacrifice captures or bypass their saved refutations. In the four-state machine, (488,-706) → (489,-707) attacks the noncritical pawn (495,-707), while the critical pawn (493,-711) is already guarded by the bishop at (498,-706). Black leaves that bishop in place and closes the next lock, then shuffles the king on subsequent quiet turns. Tests cover both clock settings, Undo, and a missing critical-pawn defender.

Bishop-to-critical-pawn pairings are cached against the original construction, independently of live capture-review snapshots. The historical White cue identifies the pairing; it is not a required current queen position or a sight line that must remain clear forever. An obligation is satisfied when the original tracked bishop occupies its prescribed endpoint and has a clear live capture line to the critical pawn. Otherwise the named response is checked for legality and preservation of the other defenses. Unrelated captures, changed ignorable pawns, and missing sacrifice-tree sign-offs do not erase this main-line pairing. Actual sacrifice execution separately requires a signed policy and legal prescribed moves, not an unchanged snapshot. In particular, after INC's queen captures (151,146) and moves to (153,146), the bishop at (148,147) still guards (151,144), so Black can wait. Tests also reject missing and obstructed guards.

An ignorable pawn's move is not an unconditional Black pass: critical-square threats are recomputed from the resulting queen rays before choosing a lock closure or wait. A discovered attack therefore invokes the same paired defense as a direct queen move. The pawn itself retains its ignorable identity. A regression exercises this through the opponent's complete response dispatcher, rather than only testing the threat helper.

The author additionally approved register-queen captures at the leak centre: local (11,21) in Pipe-L (leak), (19,21) in Pipe-R (leak). This rule requires an intact signed component arrangement, a real designated register queen with an unobstructed capture, and a locally verified refutation. It does not approve other squares or capturers. These conditional green squares have inspectable previews; no new component sign-off is required. The ordinary precompiled overlay remains unchanged. A detailed single-square query is filtered after adding external guard rays, so it does not run pawn-chain analysis on every other square of a JA/JB/S diagonal.

### Auditing defense pairings

Open **Reviewed Black strategy → Audit defense pairings** in the main viewer. This pauses playback and lists the opponent's current authored defense rules without moving any pieces or changing the playback cursor.

Each entry shows its critical target, alternative threat triggers, prescribed defender/destination, branch restrictions, and a reference-template board with local coordinates. The historical White cue is shown for context: bishop defenses are not restricted to White remaining on that square. Register rules expose the same JA/JB/S, X, preparatory-threat and leak conditions used by the runtime. Unbound rules remain visible for correction rather than being silently counted as covered.

Select **Approve**, **Needs correction**, or **Save as pending** to save the decision locally. Notes autosave independently, including before navigation, closing, and export; editing a note does not approve a changed rule or revoke an existing decision. **Next unapproved** skips translated copies of the current rule. Export `minsky-pairing-audit.json` for backup or sharing; it includes note drafts and is separate from component capture-review exports. Identical translated rules share a decision. Changed template geometry or rule contents require renewed approval while retaining the old evidence. Older audit exports without drafts still import.

Use **Reference-board focus** to inspect the critical target, guarding endpoint, initial defender, White cue, or whole component. Markers show local coordinates. The board is an immutable reference, not the current live arrangement. While a modal review is open, playback keyboard shortcuts and automatic Black responses do not advance the game; the audit cannot open during a pending Black response.

This is a defense-rule audit, not a complete strategy editor or completeness proof. Decisions do not enable/disable defenses or alter main-line playback. Capture-policy approval and next-lock routing remain separate audits.

A required bishop arrangement or register queen on its guarding diagonal **or X** is an applicability condition. A sequence blocked by those unavailable resources is temporarily inactive, so the opponent considers its other priorities. If a signed sequence instead contains an impossible recorded White move with those conditions satisfied, automatic replies stop with a prominent **Approved strategy inconsistency** warning giving the move. The opponent does not silently discard that branch. Approved capture checks also run after an ignorable pawn moves, so an uncovered queen capture is not missed merely because the queen was not the last piece moved.

### Cross-reference to the supplied paper draft

Checked against *A Counter Machine in Infinite Chess with Finitely Many Pieces*, the 88-page PDF supplied in this conversation (file dated 2026-09-16). Page numbers below are the printed/PDF page numbers, not template coordinates. The paper's older transition entrance/exit terminology and older bishop-lock picture are not silently substituted for the current generator or later author clarifications.

| Draft argument | Live rule |
| --- | --- |
| Section 2.2, pp.14-19, especially Figure 5 | Guard the circled pawn with its designated bishop endpoint. The l21/t21 pawns merely confine that bishop: a threat to these pawns is not a critical-pawn emergency. The author's later clarification generalizes this: only main-line critical pawns create reactive guard obligations. |
| Figure 9 and Section 2.4, pp.23-30 | Protect the leak square before White enters it, not only the later queen-release pawn. Use the instruction's designated register queen and diagonal. A queen stopping on a guarded leak is capturable under the author's explicit additional approval. |
| Figures 13-15, pp.30-33; Lemma 7, p.36 | JZDEC prepares the JA/JB guard before the two-pawn threat at square 4. Its bishop-first/register-first orders are both authored. The dual gate's branch follows the register value, not whichever bishop move happens to defend the pawn locally. |
| Figure 17, pp.37-38 | BLACK prepares S, then enters X to protect ag50; a later attack on the queen at X requires its authored retreat/input, never an invented numerical value. These responses remain available after an earlier quiet White deviation and lock closure. |
| Figure 20, p.44; Figure 22, p.47; Lemma 14, pp.54-55 | Use the next lock on the committed route, including the WHITE repeat/continue distinction. The later author clarification also covers reversing through a previously crossed lock. |
| Figure 27 and Lemma 15, pp.57-58 | Repeated backtracking uses reactive bishop defenses and the actual fifty-move counter, rather than resetting the component's local sequence. |

King shuffling after lock closure and the preference for harmless ordinary-gate closure follow the author's explicit clarifications in this conversation. The tests cover these dispatch rules and representative deviations, not a machine-checked proof of all possible White play. In particular, matching altered local geometry and incoming pawn-chain certificates retains the conservative checks described below.

This is a conservative first live integration, **not yet a complete opponent for all White deviations**. It verifies a pawn certificate's concrete moves and White pawn alternatives on a private copy of the real sparse game before accepting the sacrifice. Standard NE/NW diagonal-pipe handoffs are executable: White advances the freed pawn and Black recaptures with the next pipe pawn. Only a fixed-size neighbourhood is loaded, independent of pipe length. On arrival at a component, the opponent matches its signed pre-chain arrangement (retaining bishop closures), uses its approved ignorable-pawn policy, and verifies a local pawn continuation against the actual changed board. Outgoing handoffs repeat the same rule. Undo selects the certificate belonging to the surviving game history.

Missing guards, altered/unapproved geometry, unavailable waiting resources and departures from the certificate still stop with an explanation. An approved capture that fails integration checks is reported as such, including the specific mismatched move or pipe collar; it does not fall through to a misleading claim that a critical pawn has no defense. Receiver verification is lazy, not a claim that all distant endpoints were checked before the first capture. Transition entrances remain pending redesign. Manual Black deviations also require Undo before the opponent resumes. No capture is treated as an automatic game-ending draw. Regression tests include the four-state sacrifice (330,95) → (360,125) through final containment, both approaches to a transition crossing, mirrored billion-quantum pipes, changed collars, stale proposals and Undo.

Matching uses template-local coordinates, bishop configurations and the saved policy signature, allowing only the actual state-queen sacrifice and approved ignorable-pawn identity changes. Named JA/JB/S assumptions require a real register queen on the correct incoming half-ray with a clear approach; no second or imaginary queen is created. Only the shared exported baseline is used, never unexported browser review drafts. An unresolved or missing green square is not evidence of White safety.

Overlay classification runs in a cancellable browser worker. Only a bounded number of nearby templates and 33-quantum pipe windows are inspected; pipe lengths and register values do not determine the number of pieces loaded for a review. Moves, Undo, position changes and view changes discard stale results. This does not change how the position is generated or publish the site.

## Complete template inventory

### Register guards and connector boundaries

The four single-piece templates are no longer review scenarios. Their older exported records are retained, not deleted.

For **State Blocks · JZ** and **State Blocks · Black input gate**, choose a position, then use **Recapture diagonal for this arrangement** to choose JA/JB or S, respectively (or no external recapture). The choice is saved per physical arrangement and included in exports. It does not create extra component-menu entries or approval-queue scenarios. Changing it clears only that arrangement's approval and automatic amber-to-red exclusions; explicit square markings and shared ignorable pawns remain. Old independent guard-profile approvals are retained in saved data but are not silently transferred to a new assumption.

The assumption is **availability at the required recapture**, not continuous guarding while White traverses the component. Bishop moves and register-queen moves can occur in different orders: you are asserting that whenever White can make a relevant sacrifice, the required defense is available at the time it is used. The checker does not grant Black a preparation move or prove this timing from the instruction graph. A purple ray shows the conditional incoming defense up to its first blocker, including a defended Black pawn. The external queen can capture a hypothetical queen or recapture a released pawn on that ray; after entering, it becomes a single ordinary local queen. It is not a reusable remote capture service and cannot guard JA and JB simultaneously. Where the queen is already on X, the checker uses her actual local moves and disables the external selector to avoid duplicating her.

These are explicitly conditional certificates: the actual register queen must have a clear approach to the boundary, and moving it must not abandon another required defense. The boundary marker is not a real queen at an invented distance. Automatic previews label its captures; manual tree authoring requires the real external piece/context instead of recording a fictitious move. An incoming pawn-chain handoff or another component's guard obligation is still separate work.

The horizontal WHITE connector now includes a finite collar extracted from its real neighboring departure/connector/arrival templates. The first/second strip and distinct adjoining geometries produce four configurations. Shaded pieces are context, and only the outlined strip is approved. Existing connector coordinates, marks and ignorable identities stay unchanged; the new context changes approval identities, so the old isolated-strip sign-off cannot silently certify it. Captures or chains touching the collar's artificial cut edge remain unresolved. This is not an infinite continuation assumption or a blanket fix for every possible component join.

The latest supplied export, `minsky-all-component-reviews (5).json`, is the shared default bundle: 60 records and 147 saved sign-offs, including legacy/unlisted records. All 134 unique current, approvable arrangements have matching policy signatures; none are missing or stale. The 10 pending-redesign transition-entrance arrangements remain excluded. The bundle preserves 531 ignorable-pawn identities, 78 explicit square markings, and four per-arrangement guard choices (S for Black input's initial/restored and B (26,32) arrangements; JB for JZ's B (70,38); JA for JZ's B (34,38)). Existing browser-local work (including empty records) continues to take precedence. No new context is approved automatically. These are local policy approvals, not an implemented whole-machine opponent or a proof of external timing/guard obligations.

The selector includes the loaded component templates, excluding the four single-piece building blocks. Use **Next unapproved scenario →**, inspect the overlay (click green squares for automatic refutations), and use **Approve & next**. This does not automatically sign off new cases. Existing approvals and shared ignorable-pawn markings are retained; the extra INC/WHITE upward exits use the same annotation identity as the already-reviewed top gates.

JZDEC, Black input, the optional paired delay gates and INC/WHITE top arrangements are extracted from the existing instruction graphs, including both JZDEC branches and its alternative defense order. Only arrangements appearing along those graphs are offered, not arbitrary combinations of bishop positions. New entries are explicit local snapshots, not fabricated legal move histories. Black input distinguishes queen-on-X context. HALT distinguishes both king squares before/after the pawn capture and excludes the terminal king-capture position; its review does not assert a Black drawing strategy in a White-winning state.

Static caps, walls, connectors and individual building-block templates have one arrangement. Approving an isolated building block does not approve the register/barrier assembly made from it. External critical-pawn defenses, incoming pawn-chain handoffs, joins and arbitrary pipe lengths still require their own strategy work. Transition entrances remain pending redesign and are skipped by the approval queue. Finite pawn-chain detection is available in the newly added fixtures, with external waiting resources remaining explicit assumptions, except HALT: its king is local, so assumed external king waits would not be justified. Saved author trees retain the snapshot overrides on the shared immutable template.

## Automatic transition pawn chains

Here a Black waiting turn means **close the next bishop lock on the first available tempo, then shuffle the black king on later tempos**. The next lock is outside ordinary component/pipe-crossing fixtures, so these actions leave that local board unchanged. In the **bishop-lock fixture**, the checker instead plays the actual local down-left closure, source-local `(5,9) → (4,8)`, and checks its effects. An unavailable closure cannot turn into an assumed external wait. The locked arrangement starts with king waits; those still require external waiting/guard resources. Certificates distinguish concrete closures from external obligations and never invent absent pieces. In recorded trees, an authored bishop move at a closure-obligation node records that closure; replay/undo tracks it so later stretches request king moves rather than repeated closures.

Choose **Bishop Lock · all approaches**, then **Open bishop lock** or **Locked bishop lock · down-left**. Each arrangement needs its own approval, while square markings and ignorable-pawn identities remain shared. The locked fixture is a defensive post-closure arrangement, not a claim that the main-line queen stops there. Existing annotations remain intact. Only pipe-crossing and bishop-lock policy sign-offs need renewed approval for this extended detection; other components, including the 50-move components, retain their existing policy signatures.

Pipe-crossing and bishop-lock pawn searches model the two White-pawn walls continuing upward from the known upper vertical port. This is lazy occupancy, not extra generated pieces or automatic ignorable-pawn markings. The two terminal quanta must be intact. Omitted wall pawns are immobilized by the continuing wall; if a local line damages its anchors, overlaps it, or gives an omitted pawn a capture, the result remains unresolved and needs adjoining-context review. Unknown exits elsewhere are unchanged. Certificates and previews state this intact-pipe boundary assumption. In particular, Pipe-L (leak) `(13,29)` now has a three-move pawn refutation after the initial queen capture, without marking its artificial endpoint pawns ignorable. The drawn finite fixture and manual sandbox remain finite; these continuation conditions belong to automatic certificates, not proof of arbitrary neighboring components.

Transition-component, diagonal through-route, all four leaky/non-leaky pipe-crossing, and open/locked bishop-lock overlays try a local pawn refutation when a queen capture frees a non-ignorable White pawn. The search counts **all currently mobile non-ignorable pawns**, including pawns freed earlier. It supports up to two at once and checks **every legal move of both pawns**, including capture/advance choices. Each White choice needs at least one successful Black response: recapture the last-moved pawn, or wait. **Black captures are always searched first.** Waiting may decline an available recapture, but is capped at four consecutive Black waits by default (`maxConsecutiveWaits`); a recapture resets the counter, and each White branch carries its own counter. The cap includes lock closures and king waits. A White move that completes containment needs no Black waiting tempo. Hitting the cap leaves the branch unresolved, never automatically safe. Newly released non-pawns, White capturing Black's king, more than two active pawns, or an uncertified White alternative prevents a green result. Ignorable-pawn moves are omitted under the user's waiting-move assertion; availability of remote Black waits and guards is still an external obligation.

Regression cases include the transition-crossing sacrifices at **(20,20), (30,20), (22,28), (28,28)** in review coordinates. With the four saved ignorable-pawn markings, all have locally contained strategies covering every pawn choice. Capture-first ordering may select a different valid strategy from the earlier blocker-preserving preference. Tests independently replay all certificate branches and check that no unmarked free pawn is discarded at a leaf. With no ignorable markings, all paired crossing squares have symmetric safe/uncertified classifications; the finite outer pipe tips are not exact mirror copies.

## Click-to-preview automatic refutations

Leave **Board tool** on **Inspect automatic refutation** (the default), then click a classified square. The **Automatic refutation** panel selects a supported capturer and places the state queen on that square in a hypothetical, read-only diagram. Use **Next / Previous** or the arrow keys to watch the capture and continuation. At a White branch, select either move under **White's choice** before stepping. The move history shows the current path; step back to the choice point to inspect another branch.

External waits are explicitly labelled assumptions and do not move any local piece. A pipe-handoff leaf displays its outstanding receiving-component obligation. An uncertified capturer shows the reason no complete preview is available. **Return to review position** restores the original display. Changing the component, configuration or board tool also ends the preview. No game history, saved tree, markings or approvals are changed by preview playback. Manual authoring, the legacy line recorder, and main-line probes/notes are collapsed until needed.

This capture-first/capped-wait update changes search heuristics, not the validity of previously checked proofs; it does not change approval-version signatures or invalidate saved reviews.

The review overlay computes in small batches so the camera remains usable. Approval is disabled while analysis is pending; obsolete results are discarded if you change the position or start a new review. New colors are published only after the current classification finishes.

Each successful capturer retains a branching certificate, including explicit symbolic Black waiting obligations. The hover identifies branch counts and waiting obligations across the tree, not a single forced line. Choose a green square with a `contained` or `pipe-handoff` result, choose the capturer, click **Start this capture**, then **Record detected pawn chain**. All executable branches are legality-checked on a clone before saving; each branch stops independently at its first symbolic wait and leaves an open node with instructions. Use **Play selected move** to step through it (recorded moves are preselected), or choose nodes in **Recorded branches**. At a waiting node, record a concrete legal Black wait, then click **Record detected pawn chain** on the resulting White turn to recompute from the actual board. This also works after reopening a saved tree. No illegal chess passes are recorded, and a Black move that changes local mobility can invalidate the rest of the proposed strategy. Generated leaves remain open until you approve them; a pipe handoff must not be approved as local containment.

Upper diagonal ports come from the construction's path flags, not the fixture bounding box. A two-quantum external collar checks the matching standard pipe pattern; the certificate stops at the last real pawn before any virtual move. Such a result is **local success conditional on the standard outgoing pipe**, with an explicit obligation to handle its arrival at the receiving component's lower diagonal port. A handoff is accepted only when it is the sole relevant pawn move; simultaneous local pawn activity is not silently delegated or discarded. Receiving-component entry strategies are not implemented by this change. A general boundary escape is not a handoff. Search uses memoization and increasing depth limits to find short local containment before long pipe continuations. Its total budget is 256 inspected states and 128 White-move/Black-response rounds per candidate, including waiting rounds. Expanded certificates exceeding 4,096 moves and branch edges also remain unresolved, never green. These bounds are review search limits, not game-coordinate limits.

Explicit unsafe markings still override all automatic results. Previously approval-generated exclusions no longer hide a newly successful pawn chain, but remain effective for unresolved squares. The policy-version change requires transition-configuration reapproval; non-transition sign-offs, annotations and saved trees are preserved.

The latest supplied review bundle is preserved in `dist/data/reviews/component-reviews.json` and provides defaults for matching geometries. Existing browser-local work takes precedence, including deliberately empty records. Export-all includes unvisited shared defaults as well as browser edits. Nothing is published or enabled as a whole-machine opponent.

## Navigation and saved trees

**Next unapproved scenario →** advances without approving; **Approve & next** approves the current bishop configuration and advances. The queue skips already reviewed arrangements, duplicates and components pending redesign, then wraps once. Through-route entries combine approach directions: one strategy must cover the piece arrangement regardless of direction. **Show optional queen-position / approach probes** exposes the original directional fixtures for experiments and old exact-position trees.

To remove an obsolete manual refutation, select it under **Saved capture trees**, click **Delete saved tree**, and confirm. **Undo delete** restores the most recently deleted tree during this page session. Deletion is refused if another saved tree links to it; remove those connections first. Export all reviews for a durable backup. No supplied tree is deleted automatically.

The board's **Coordinates** button labels columns (x) and rows (y), matching the hover readout. Zoom in to label every square; farther out, labels are spaced to remain readable.

## Reviewing an example

1. Select a situation. Its legal setup moves are played in the private sandbox,
   leaving the position immediately before the situation's demonstration.
2. Read the conditions, exceptions, and obligations. Use **Show setup from start**
   if you want to inspect how this position is reached.
3. Step with the buttons or Left/Right arrow keys. A cyan line marks the next
   authored move. Camera buttons locate the gate, lock, or black king. Moves have
   short animations, respecting the browser's reduced-motion preference.
4. Click rendered piece symbols to try manual continuations. Unknown moves stop
   the proposed line; they do not trigger guessed replies. Undo or reload to return
   to it. Pieces cannot be selected when rendered as small squares.
5. Complete the proposed response before approving the exact example. Local checks
   require matching history and sparse position, guarded currently threatened gate
   pawns, the stated local effect, and no terminal win/draw declaration.
6. Add notes and choose **Approve this example**, **Needs correction**, or
   **Save notes / pending**. Unclassified cases cannot be approved as strategies.

Approval is a human decision. The checks do not establish pawn containment after a
capture, permanent blockade, or correctness against every continuation. The tool
does not approve anything on the author's behalf.

## Initial scope

The gate is extracted from the actual right downward gate in
`Misc/INC State Middle.txt`. The lock uses the complete revised standalone
`Transitions/Bishop Lock.txt` component. King waiting uses the generated
`State Caps/HALT State Top.txt` prison. Two finite pipe extensions supply explicit
test context; these are not a full machine or a proof of its boundary enclosure.

Cases currently cover:

- First and second critical-pawn defenses.
- A premature incoming-pipe stop and a retreat after the first defense.
- One specific proposed internal pawn capture of White's queen.
- An extra outgoing-pipe stop, with no downstream crossing in this fixture.
- Both mandatory pawn defenses after a lock has been closed.
- A post-lock waiting move with the black king.
- An unclassified stop beside the bishop lock, with no authored capture reply.

Approval applies only to the recorded conditions, example, and geometry. In
particular, it cannot authorize all queen captures or all waiting moves in a full
machine. A closed lock is not treated as an immediate terminal draw.

## Decisions and sharing

Decisions are stored under `minsky-chess.component-reviews.v1` in browser storage.
Export saved decisions to `minsky-component-review-decisions.json` to back them up
or share with the coauthor. Save any unsaved notes first. Imports validate the whole
file before merging; a decision with the same ID replaces its previous saved
record. Review the source of an imported file: importing an approval records that
file's decision, not a new independent review by the current user.

Each case has a SHA-256 fingerprint of its definition and fixture geometry. Old
decisions become **Needs re-review** if these change. Notes are retained. If browser
storage is unavailable/full, decisions stay exportable in memory and the interface
warns that they are not persisted. Keep the local-check schema revision in
`createReviewCatalogue()` in sync with changes to the interpretation of effects or
approval checks.

## Next coverage milestones

Before automatic Black defense, catalogue the remaining capture exceptions,
post-capture pawn containment, all legal deviation classes and decision priorities,
actual neighboring critical threats, and all component variants. Translation and
mirror equivalence must be tested before approvals can be inherited.

White's response to Black deviations is deliberately deferred. A later review
milestone can be ten explicitly identified, mobilized queens with no newly freed
black non-king pieces except register queens. The definition of a mobilized queen
and the staging region need author agreement before that milestone is programmed.

## Regression tests

Run `node --test test/component-review.js`. Tests execute every case using real
move validation, undo/replay, preserve templates, reject unknown histories and
altered positions, enforce approval gates, invalidate fingerprints, and verify
storage/export/import behavior. They never fetch large-machine chunks and never
mark browser decisions approved.
# Capture-safety drafting

The sections below retain the isolated review tool's development history. Statements
that reviews do not enable a full-machine opponent describe that earlier tool;
the optional live adapter and its current limitations are documented above.

## Uniform component workflow

The special **Reviewed downward gate + lock** entry has been removed from the UI, along with its special-purpose local strategy button and Lock/King camera shortcuts. The page now starts with the ordinary right downward gate from the normal component registry. Its bishop configurations, annotations, approvals and optional probes use the same workflow as every other component.

The old combined-fixture export and browser storage are retained as an archive. When the normal right downward gate has no saved annotations, its gate-only markings and six ignorable pawns are translated into the INC-middle template coordinates (x + 132). Synthetic pipe, separate lock and HALT-prison annotations are not transplanted. Existing normal-component reviews always take precedence. Old approvals and exact move trees are not promoted to the different geometry. The legacy fixture/policy remain in regression tests only; descriptions of their former UI below are historical.

## Bishop configurations and through-routes

Component main-line reviews are now grouped by the actual Black-bishop placements encountered during legal main-line replay. Side to move and state-queen position are not part of the review configuration. No Cartesian product of bishop positions is generated. Several bishops are represented by their joint arrangement. The ordinary gate's five snapshots therefore require only two configuration approvals. The original downward-gate debug scenarios remain available separately.

The selector shows one representative per configuration by default. Enable **Show optional queen-position / early-stop probes** to inspect the underlying positions without needing separate approvals. Ignorable-pawn identities and manual markings are shared across configurations of the same review geometry. Old route-local annotations are preserved on migration; old phase approvals are intentionally not promoted into broader configuration approvals.

**Approve this bishop configuration** converts all remaining classified amber squares into capture-forbidden (red) squares for that configuration. These exclusions persist in `configurationUnsafe` and are used by the overlay and response tools. They do not forbid captures at the same square in another bishop configuration. Global explicit unsafe markings still apply everywhere. Changing the shared markings or ignorable-pawn assertions invalidates configuration sign-offs.

There are also 24 directional **Through-route** entries: both crossing diagonals, merger straight-through routes, leaky/non-leaky pipe crossings, the bishop lock, and vertical/diagonal repeated-pipe fixtures. Their guide lines identify entry and exit. Optional probes place the queen at legal early-stop squares; those are deviations, never advertised as main-line stopping points. Unchanged bishops require only one configuration approval; the bishop lock has separate open and locked configurations. Opposite directions and the two diagonals of a crossing share fixed geometry and configuration approval. Exact authored move trees retain their own starting fixture and cannot be replayed against another route's setup.

Repeated pipes use 33 quanta in a finite review fixture. This does not prove translation invariance, cover arbitrary pipe lengths, or approve endpoint interactions. Pipe-chain strategies and component connections still need explicit treatment. Through-route approval is a human review assertion about the displayed local geometry and exclusion policy, not an enabled whole-machine opponent.

## Component strategy review and coverage

The **Component / main-line route** selector includes the reviewed gate/lock fixture and all 30 routes currently registered in `component-lines.js`. Their 182 phase snapshots are generated by replaying the actual component main lines with legality checks. Alternative WHITE branches get separate paths. Only the selected parent template is loaded; a full machine and its pipes are not generated. This list is not a claim to cover every construction component: unregistered crossings, instruction-level register interactions, external pipe boundaries and future redesigned components still need adapters.

Select a route, then a **Situation / main-line phase**. Square and pawn annotations are shared between phases of that route, so mark once, then inspect their effects at each bishop placement. Click **Mark this phase reviewed** at the unmodified phase setup to sign it off. Each sign-off depends on that phase's geometry/moves and the current markings; changing markings makes previous sign-offs stale. A sign-off records human review, not proof of every deviation. Transition entrances are **pending redesign** and cannot be signed off. Annotations for each route have separate geometry-scoped storage. **Export all component reviews** backs them all up in one JSON bundle; the existing import control accepts bundles and individual files, validating all bundle records before application.

**Play local Black strategy** executes one legality-checked reply in the reviewed downward-gate/lock fixture only. It tries a queen capture (or recapture of the last-moved non-ignorable White piece) that is not excluded and grants no other non-ignorable White piece new moves, preserving critical-pawn defenses. Otherwise it defends threatened critical pawns, closes the lock on a free tempo, or waits with the generated HALT king after closure. An ignorable White pawn move takes the waiting/defense path, not the capture path. Missing critical pawns, unsupported deviations, unresolved previously moved non-ignorable pieces, geometry mismatches and unavailable replies stop the policy. The six imported ignorable-pawn assertions remain user-supplied assumptions.

The other component routes currently support marking, phase review and explicit refutation authoring, but do not yet have their defense/lock/wait rules enabled. Nothing here enables a full-machine opponent, infers remote guard resources, certifies indefinite pawn-chain containment, or declares a draw. The gate regression suite verifies the nine authored responses and an ignorable-pawn waiting case; this is not an exhaustive adversarial proof.

Shared classifications are checked into `dist/data/reviews/downward-gate-capture-review.json` from the author's export: 32 unsafe squares, 46 safe proposals, and 6 ignorable White pawns. New browser profiles initialize from this file only when no saved capture review exists for the geometry. Existing browser-local work, including deliberately empty markings, takes precedence. The geometry fingerprint is validated before applying the shared file. The export contains no sequences or capture trees and does not enable an opponent or establish complete strategy coverage.

## Direct capture authoring

Choose **Inspect automatic refutation**, click a square and select its Black capturer. To save an editable tree rather than just preview, expand **Manual refutation authoring** and click **Start this capture**. This preserves the source position and opens an explicitly hypothetical queen placement followed by a legality-checked Black capture. It does not assert that White can legally reach the setup. Earlier moved pieces are preserved.

Select a move under **Legal moves from here** and click **Play selected move**, or click the piece and destination on the board. Moves save automatically in a branching tree. **Back / add another branch** preserves existing continuations. Select any **Recorded branches** entry to replay to it with legality checks. **Open saved tree** restores a saved project; **Return to original position** restores the untouched source game.

**Play recorded Black reply / harmless recapture** uses a recorded child, otherwise captures the last-moved White piece only if no non-ignorable White piece gains a move. It stops instead of guessing a strategic waiting move. Record the appropriate king wait or lock move manually when necessary. If there are several recorded Black replies, the button uses the first; use the recorded-node selector to choose another.

**Approve leaf using explanation below** attaches a user-certified containment assertion to an endpoint. It is not an automated proof and does not silently approve other open branches. Extending that leaf reopens it. Unrecorded White replies remain visible. Saved projects appear as purple outlines for the exact source position; they do not turn incomplete trees green.

**Connect this leaf** links to a saved continuation only when its entry board and side to move match. **Follow connection** revalidates/replays it. Connections do not implement translated pipe schemas or automatically fill in missing geometry. A named pipe obligation in the legacy recorder is not executable. New trees, assertions and markings are included in **Export capture work**. Legacy example files remain importable.

## Ignorable White pawns

Select **Toggle ignorable White pawn**, then click a pawn; click again to unmark it. A cyan ring identifies marked pawns. This is your assertion that every move by that particular pawn may be treated as a White waiting move. It does not apply to other White moves. Capture classification excludes newly opened moves of marked pawns, but still checks every non-ignorable White piece. Explicit unsafe squares remain unsafe.

Changing a pawn's ignorable status resets configuration approvals and their automatic amber-to-red exclusions, then recalculates the overlay. Explicit red markings and authored trees are preserved. Re-approve the configurations after editing these assumptions. If a square remains amber, hover over it to see a newly available move for each candidate capturer that still requires refutation.

Markings follow original pawn identities through movement, capture and undo, not square coordinates. Newly created capture trees retain the source pawn identities. For legacy trees without identity history, relocated pawns have conservative tree-local identities rather than being guessed to be original pawns. Marks persist in browser storage and export/import, scoped to the geometry fingerprint.

The authoring move list labels these pawn moves as **IGNORABLE / White wait** and excludes them from the count of unrecorded non-ignorable moves. After such a move, Black's response button uses an already authored reply if one exists; otherwise it asks for the applicable gate-lock or king-wait move rather than automatically recapturing the pawn. This remains an authoring policy, not an enabled full-machine opponent.

The **Queen-capture policy** section adds a finite-fixture drafting overlay:

- Green squares have at least one hypothetical queen capture that gives no other White piece new moves in the current fixture. Amber means every tested capturer grants new moves; gray means unclassified, including squares occupied by another White piece. Hover identifies harmless capturers. Pawn diagonals, king/knight attacks, and blocked sliding rays are included. The state queen is hypothetically relocated to each tested target; this does not claim she can reach it. Explicit unsafe markings remain red and override automatic results.
- Select **Mark unsafe rectangle** and drag over the board. Marks apply even to currently unthreatened squares. Hold Shift to pan; scroll to zoom. **Undo marking** reverses the last rectangle. **Restore default rectangle** removes explicit marks.
- **Mark safe proposal rectangle** retains your intended classification, but its displayed color comes from the current mobility check, not the mark itself. It is green when a harmless capturer exists, amber when a refutation is needed, and gray if unclassified. Existing stored markings work with this rule without migration. Green does not discharge prior pawn-containment obligations or certify all histories.
- **All explored positions** accumulates attacks encountered while reviewing. It is not the union over all possible future play. Unsafe marks do not change chess legality; manually explore the extra continuations Black would permit by declining a capture.
- An actual Black capture of the white queen triggers a comparison of White's legal moves immediately before and after the capture throughout this finite fixture. Newly available moves require refutation; they block approval of the scripted capture example. This detects immediate mobility changes, not every eventual escape.
- Play a continuation manually (including black king waits), explain containment, and save a refutation example. For a pipe continuation, choose **Continue at pipe connection** and name its destination. A handoff is currently an obligation, not an executable connection. Stored lines do not approve unrecorded branches or enable an opponent.

Capture work uses separate browser-local storage and **Export capture work / Import capture work**. The geometry fingerprint prevents silently importing annotations onto changed geometry. Exported examples contain exact moves from the fixture's starting position. They are examples, not executable branching policies; imported lines are structurally checked but not automatically replayed or trusted as proofs. Existing example decisions keep their separate export format.

Current limits: 50,000 explicit square marks and 1,000 example lines per fixture. All loaded templates are exposed, but full neighboring-context coverage, a reachable-position exploration engine, general refutation approval, and executable pipe-connection strategies remain to be implemented. Reviews alone do not modify the generator or main playback path; the optional live opponent uses the separately validated adapter described above.
