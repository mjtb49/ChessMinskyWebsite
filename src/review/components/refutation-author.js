import { SparseGame, colorOf } from "../../chess/game.js";
import {inBounds} from "../../chess/finite-review-board.js";

const coord = p => Array.isArray(p) && p.length === 2 && p.every(Number.isSafeInteger);
const pieceName = p => typeof p === "string" && /^(pawns|knights|bishops|rooks|queens|kings)[WB]$/.test(p);
export const pack = game => {
  const s = game.snapshot();
  return { removed: [...s.removed].sort(), dynamic: [...s.dynamic].sort(([a],[b]) => a.localeCompare(b)),
    turn: s.turn, halfmoves: s.halfmoves, outcome: s.outcome };
};
const unpack = s => ({ ...structuredClone(s), removed: new Set(s.removed), dynamic: new Map(s.dynamic) });
const moveData = e => ({ from: [...e.from], to: [...e.to], piece: e.piece, captured: e.captured ?? null });
const equalMove = (a,b) => JSON.stringify(a) === JSON.stringify(b);

export function validateAuthorTree(tree) {
  const validKey = k => typeof k === "string" && /^-?\d+,-?\d+$/.test(k) && k.split(",").every(v => Number.isSafeInteger(+v));
  if (!tree || typeof tree.id !== "string" || tree.id.length > 100 || typeof tree.caseId !== "string"
    || !coord(tree.target) || !coord(tree.capturer) || !tree.start || !["W","B"].includes(tree.start.turn)
    || !Array.isArray(tree.start.removed) || tree.start.removed.length > 50000 || tree.start.removed.some(k => !validKey(k))
    || !Array.isArray(tree.start.dynamic) || tree.start.dynamic.length > 50000
    || tree.start.dynamic.some(r => !Array.isArray(r) || r.length !== 2 || !validKey(r[0]) || !pieceName(r[1]))
    || !Number.isSafeInteger(tree.start.halfmoves) || tree.start.halfmoves < 0 || tree.start.outcome !== null
    || !Array.isArray(tree.nodes) || !tree.nodes.length || tree.nodes.length > 10000) throw new Error("Invalid refutation tree.");
  for (let i=0; i<tree.nodes.length; i++) {
    const n = tree.nodes[i];
    if (!n || (i === 0 ? n.parent !== null || n.move !== null : !Number.isInteger(n.parent) || n.parent < 0 || n.parent >= i
      || !n.move || !coord(n.move.from) || !coord(n.move.to) || !pieceName(n.move.piece) || (n.move.captured !== null && !pieceName(n.move.captured)))
      || !["open","contained"].includes(n.status) || typeof n.notes !== "string" || n.notes.length > 10000
      || (n.status === "contained" && !n.notes.trim())) throw new Error("Invalid refutation branch.");
    if (n.link && (typeof n.link.treeId !== "string" || !Number.isInteger(n.link.node) || n.link.node < 0 || n.status !== "open")) throw new Error("Invalid continuation link.");
    if (n.waitingAction !== undefined && !["close-next-lock","king-wait"].includes(n.waitingAction)) throw new Error("Invalid waiting obligation.");
  }
  for(const origins of [tree.pawnOrigins,tree.blackPawnOrigins]) if (origins !== undefined && (!Array.isArray(origins) || origins.length > 50000
    || origins.some(r => !Array.isArray(r) || r.length !== 2 || !validKey(r[0]) || typeof r[1] !== "string" || !r[1].length || r[1].length > 200)
    || new Set(origins.map(r => r[0])).size !== origins.length
    || new Set(origins.map(r => r[1])).size !== origins.length)) throw new Error("Invalid pawn identities.");
  if(tree.ignoredBlackPawns!==undefined && (!Array.isArray(tree.ignoredBlackPawns) || tree.ignoredBlackPawns.length>50000 || tree.ignoredBlackPawns.some(k=>!validKey(k)) || new Set(tree.ignoredBlackPawns).size!==tree.ignoredBlackPawns.length))throw new Error("Invalid expendable Black pawns.");
}

export class RefutationAuthor {
  static async create(store, sourceGame, queen, target, capturer, caseId, pawnOrigins = null, blackContext = {}) {
    if (!coord(queen) || !coord(target) || !coord(capturer)) throw new Error("Choose a queen, target square and capturer.");
    const game = new SparseGame(store); game.restore(unpack(pack(sourceGame)));
    if (await game.pieceAt(...queen) !== "queensW") throw new Error("No state queen in this position.");
    const occupant = await game.pieceAt(...target);
    if (colorOf(occupant) === "W" && target.join() !== queen.join()) throw new Error("The target contains another White piece.");
    // Explicit hypothetical setup, never passed off as a legal queen move.
    game.removed.add(queen.join(",")); game.dynamic.delete(queen.join(","));
    game.removed.add(target.join(",")); game.dynamic.set(target.join(","), "queensW");
    game.turn = "B"; game.outcome = null;
    const tree = { id: crypto.randomUUID(), caseId, target: [...target], capturer: [...capturer], source: pack(sourceGame), start: pack(game),
      nodes: [{ parent: null, move: null, status: "open", notes: "" }] };
    if (pawnOrigins) tree.pawnOrigins = [...pawnOrigins];
    if(blackContext.origins)tree.blackPawnOrigins=[...blackContext.origins];
    if(blackContext.ignored?.size)tree.ignoredBlackPawns=[...blackContext.ignored];
    const author = new RefutationAuthor(store, tree);
    const result = await author.move(capturer, target);
    if (!result.ok) throw new Error(result.message);
    return author;
  }
  constructor(store, tree) {
    validateAuthorTree(tree); this.store = store; this.tree = structuredClone(tree); this.node = 0;
    this.game = new SparseGame(store); this.game.restore(unpack(tree.start));
  }
  get children() { return this.tree.nodes.map((n,i) => ({ ...n, id:i })).filter(n => n.parent === this.node); }
  async goTo(id) {
    if (!Number.isInteger(id) || !this.tree.nodes[id]) throw new Error("Unknown branch.");
    const path = []; for (let n=id; n !== 0; n=this.tree.nodes[n].parent) path.unshift(this.tree.nodes[n].move);
    const probe = new SparseGame(this.store); probe.restore(unpack(this.tree.start));
    for (const m of path) {
      if(this.store.manifest.sequenceBounds && [m.from,m.to].some(p=>!inBounds(p,this.store.manifest.sequenceBounds)))throw new Error("Saved branch leaves the approved component bounds.");
      if(m.piece==="pawnsB" && this.tree.ignoredBlackPawns?.includes(m.from.join()))throw new Error("Saved branch uses an expendable Black pawn as a defender.");
      if (await probe.pieceAt(...m.from) !== m.piece || (await probe.pieceAt(...m.to) ?? null) !== m.captured) throw new Error("Saved branch has changed actors.");
      const result = await probe.move(m.from,m.to); if (!result.ok) throw new Error(`Saved branch is illegal: ${result.message}`);
    }
    this.node = id; this.game = probe;
  }
  async move(from,to) {
    if(this.store.manifest.sequenceBounds && [from,to].some(p=>!inBounds(p,this.store.manifest.sequenceBounds)))return {ok:false,message:"Refutation moves must stay within the connector bounds."};
    if (this.tree.nodes.length >= 10000) return { ok:false, message:"Branch limit reached." };
    if(this.tree.ignoredBlackPawns?.includes(from.join()) && await this.game.pieceAt(...from)==="pawnsB")return {ok:false,message:"An expendable Black pawn cannot supply a defensive move."};
    const result = await this.game.move(from,to); if (!result.ok) return result;
    const move = moveData(this.game.history.at(-1));
    const known = this.children.find(n => equalMove(n.move,move));
    // Extending an approved leaf invalidates its terminal assertion.
    this.tree.nodes[this.node].status = "open";
    if (known) this.node = known.id;
    else { this.tree.nodes.push({ parent:this.node, move, status:"open", notes:"" }); this.node = this.tree.nodes.length-1; }
    return { ...result, move };
  }
  async back() { const parent = this.tree.nodes[this.node].parent; if (parent !== null) await this.goTo(parent); }
  get waitingLockClosed() {
    const path=[];
    for (let n=this.node;n!==0;n=this.tree.nodes[n].parent) path.unshift(this.tree.nodes[n]);
    let closedAt=null;
    for (const n of path) {
      const m=n.move;
      if (closedAt && (m.from.join()===closedAt || m.to.join()===closedAt)) closedAt=null;
      // This is the author's concrete realization of the named obligation,
      // not an inference that an arbitrary bishop move closes the right lock.
      if (this.tree.nodes[n.parent].waitingAction === "close-next-lock" && m.piece === "bishopsB") closedAt=m.to.join();
    }
    return closedAt!==null;
  }
  async recordContinuation(moves, notes) {
    return this.recordPawnStrategy({moves},notes);
  }
  async recordPawnStrategy(strategy, notes) {
    // Validate on a clone. Symbolic remote waits end the executable prefix;
    // they are obligations, never legal passes or invented king moves.
    const candidate = new RefutationAuthor(this.store,this.tree), start = this.node;
    await candidate.goTo(start);
    const record = async certificate => {
      for (const m of certificate.moves) {
        if(m.externalGuard) {
          candidate.tree.nodes[candidate.node].status="open";
          candidate.tree.nodes[candidate.node].notes=`External ${m.externalGuard} register-queen capture at (${m.to}) required. Supply the actual queen and clear approach in the adjoining machine context; a boundary marker is not an executable chess piece. ${notes}`;
          return;
        }
        if (m.kind === "wait") {
          if (m.color !== "B" || candidate.game.turn !== "B") throw new Error("Invalid waiting-turn obligation.");
          candidate.tree.nodes[candidate.node].status = "open";
          candidate.tree.nodes[candidate.node].waitingAction = m.action ?? "king-wait";
          candidate.tree.nodes[candidate.node].notes = `Black waiting move required here: ${m.action === "close-next-lock" ? "close the next bishop lock" : "wait with the black king"}. Record the concrete legal move, then click Record detected pawn chain again from the resulting White turn. Remaining strategy must be rechecked. ${notes}`;
          return;
        }
        if (await candidate.game.pieceAt(...m.from) !== m.piece || (await candidate.game.pieceAt(...m.to) ?? null) !== m.captured) throw new Error("Continuation actors changed; nothing recorded.");
        const result = await candidate.move(m.from,m.to);
        if (!result.ok) throw new Error(`Continuation replay failed: ${result.message}`);
      }
      candidate.tree.nodes[candidate.node].notes = `${certificate.handoff?.obligation ? `${certificate.handoff.obligation} ` : ""}${notes}`;
      if (certificate.branches?.length) {
        if (candidate.game.turn!=="W") throw new Error("Pawn choices must branch on White's turn.");
        const branchPoint=candidate.node;
        candidate.tree.nodes[branchPoint].notes = `All ${certificate.branches.length} White pawn choices were checked; recorded branches stop at external waiting obligations. ${notes}`;
        for (const branch of certificate.branches) {
          if (!branch.moves?.length || branch.moves[0].piece!=="pawnsW") throw new Error("Missing White pawn choice in certificate.");
          await candidate.goTo(branchPoint);
          await record(branch);
        }
      }
    };
    await record(strategy);
    validateAuthorTree(candidate.tree);
    await candidate.goTo(start);
    return candidate;
  }
  approve(notes) {
    if (this.node === 0) throw new Error("Play the capture before approving its refutation.");
    if (this.children.length) throw new Error("Approve a leaf, not a node with continuations.");
    if (this.tree.nodes[this.node].link) throw new Error("This leaf delegates to another continuation; it is not a containment endpoint.");
    if (!notes.trim()) throw new Error("Explain the containment condition, including pawns released earlier.");
    if (notes.length > 10000) throw new Error("Explanation is too long.");
    this.tree.nodes[this.node].status = "contained"; this.tree.nodes[this.node].notes = notes.trim();
  }
  reopen() { this.tree.nodes[this.node].status = "open"; }
  async legalMoves() {
    const bounds = this.store.manifest.bounds;
    const visible = this.store.visiblePieces(bounds,this.game.removed,this.game.dynamic);
    if (visible.truncated) throw new Error("Cannot enumerate branches in a truncated fixture.");
    const moves = [];
    for (const [x,y,piece] of visible.pieces) if (colorOf(piece) === this.game.turn) {
      if(piece==="pawnsB" && this.tree.ignoredBlackPawns?.includes(`${x},${y}`))continue;
      for (const m of await this.game.legalMovesInBounds([x,y],bounds)) moves.push({ from:[x,y], to:[m.x,m.y], piece,
        captured: await this.game.pieceAt(m.x,m.y) ?? null });
    }
    return moves;
  }
  async coverage() {
    const legal = await this.legalMoves(), children = this.children;
    return { legal, missing: legal.filter(m => !children.some(c => equalMove(c.move,m))),
      approved: this.tree.nodes[this.node].status === "contained" };
  }
  async linkTo(target) {
    if (this.children.length) throw new Error("Attach a continuation at a leaf.");
    if (this.tree.id === target.tree.id && this.node === target.node) throw new Error("Cannot link a node to itself.");
    const state = game => { const s = pack(game); delete s.halfmoves; return s; };
    if (JSON.stringify(state(this.game)) !== JSON.stringify(state(target.game))) throw new Error("The continuation requires a different board or side to move. Record moves to its entry position first; no teleporting pieces.");
    this.tree.nodes[this.node].status = "open";
    this.tree.nodes[this.node].link = { treeId:target.tree.id, node:target.node };
  }
  saveTo(review) {
    validateAuthorTree(this.tree);
    const index = review.authors.findIndex(t => t.id === this.tree.id);
    if (index < 0) { if (review.authors.length >= 1000) throw new Error("At most 1,000 capture trees per fixture."); review.authors.push(structuredClone(this.tree)); }
    else review.authors[index] = structuredClone(this.tree);
    review.persist();
  }
}
