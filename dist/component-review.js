import { PositionStore } from "./position-store.js";
import { SparseGame } from "./game.js";

// Review fixtures are deliberately not opponent policies. Approval of a concrete
// example must not authorize an unclassified capture elsewhere in a machine.
export const REVIEW_FORMAT = "minsky-component-reviews/v1";
export const REVIEW_STORAGE_KEY = "minsky-chess.component-reviews.v1";
const same = (a, b) => a?.[0] === b?.[0] && a?.[1] === b?.[1];
const move = (from, to, piece, phase, text, captured = null) => ({ from, to, piece, phase, text, captured });
const q = (from, to, phase, text) => move(from, to, "queensW", phase, text);
const b = (from, to, phase, text) => move(from, to, "bishopsB", phase, text);
const queenStart = [22, 59], one = [22, 21], two = [8, 21];
const beta = [14, 21], alpha = [18, 17];
const lockOpen = [9, -23], lockClosed = [8, -24];
const enter = q(queenStart, one, "setup", "White enters square 1.");
const defendRight = b(beta, alpha, "setup", "Black guards the right critical pawn.");
const cross = q(one, two, "setup", "White crosses to square 2.");
const defendLeft = b(alpha, beta, "setup", "Black guards the left critical pawn.");
const closeLock = b(lockOpen, lockClosed, "response", "Close the upcoming lock, using White's free tempo.");
const quiet = q(queenStart, [22, 22], "deviation", "White stops one square short of the gate entrance.");
const gatePrefix = [enter, defendRight, cross, defendLeft];
const lockedPrefix = [quiet, { ...closeLock, phase: "setup" }];

export const gateReviewCases = [
  {
    id: "guard-right", title: "Guard the first critical pawn", prefix: [enter],
    conditions: "Queen on 1; right critical pawn threatened; gate bishop on beta. No other pending threats in this isolated fixture.",
    exceptions: "This is a mandatory defense, not a free tempo for a lock or a king move.",
    steps: [b(beta, alpha, "response", "Play B alpha to guard the right critical pawn.")], effect: "right-guarded",
  },
  {
    id: "guard-left", title: "Guard the second critical pawn", prefix: [enter, defendRight, cross],
    conditions: "Queen on 2; left critical pawn threatened; gate bishop on alpha.",
    exceptions: "Do not spend this defensive tempo somewhere else.",
    steps: [b(alpha, beta, "response", "Return the bishop to beta to guard the left critical pawn.")], effect: "left-guarded",
  },
  {
    id: "quiet-approach", title: "Early stop in the incoming pipe", prefix: [],
    conditions: "White stops short of 1, makes no critical-pawn threat, and the upcoming lock is still open.",
    exceptions: "Only a genuinely free tempo permits this response. Captures in pipes near locks are not classified by this example.",
    steps: [quiet, closeLock], effect: "lock-closed",
  },
  {
    id: "backtrack-entry", title: "Backtrack into the incoming pipe", prefix: [enter, defendRight],
    conditions: "After B alpha, White retreats from 1 to the incoming pipe instead of crossing. The bishop still guards the right pawn.",
    exceptions: "Do not extrapolate this to backtracking that creates a different critical threat.",
    steps: [q(one, [22, 22], "deviation", "White retreats one square upward."), closeLock], effect: "lock-closed",
  },
  {
    id: "gate-pawn-capture", title: "A specific proposed safe queen capture", prefix: [enter, defendRight],
    conditions: "After B alpha, White moves from 1 to local (20,19). The black pawn at (19,20) can capture her.",
    exceptions: "Approve only this internal gate example. Legality and removal of the queen do NOT establish that no useful white pawn can later escape; inspect that continuation yourself. Never infer permission for captures around bishop locks.",
    steps: [q(one, [20, 19], "deviation", "White stops on the internal diagonal."),
      move([19, 20], [20, 19], "pawnsB", "response", "Proposed response: capture the state queen with the pawn.", "queensW")], effect: "queen-captured",
  },
  {
    id: "quiet-outgoing", title: "Extra stop in the outgoing pipe", prefix: gatePrefix,
    conditions: "The gate is restored; White makes an extra stop just below 2. No critical-pawn threat is created.",
    exceptions: "This fixture has no downstream critical crossings. Full-machine application will need to check the enclosing instruction's threats.",
    steps: [q(two, [8, 20], "deviation", "White makes an extra one-square downward move."), closeLock], effect: "lock-closed",
  },
  {
    id: "post-lock-right", title: "After locking: still defend the right pawn", prefix: lockedPrefix,
    conditions: "The lock is closed, but White now enters 1 and threatens the right critical pawn.",
    exceptions: "Closing a lock is not permission to ignore pawn threats. The blockade is not a terminal draw declaration.",
    steps: [q([22, 22], one, "probe", "White enters square 1 despite the closed downstream lock."),
      b(beta, alpha, "response", "Continue defending: play B alpha.")], effect: "locked-right-guarded",
  },
  {
    id: "post-lock-left", title: "After locking: still defend the left pawn",
    prefix: [...lockedPrefix, q([22, 22], one, "setup", "White enters square 1."), defendRight],
    conditions: "The lock is closed; White crosses to 2 and threatens the left critical pawn.",
    exceptions: "Use a defensive bishop move here, not a king waiting move.",
    steps: [{ ...cross, phase: "probe" }, { ...defendLeft, phase: "response" }], effect: "locked-left-guarded",
  },
  {
    id: "post-lock-wait", title: "After locking: wait with the black king",
    prefix: [...gatePrefix, q(two, [8, 20], "setup", "White stops below 2."), { ...closeLock, phase: "setup" }],
    conditions: "The lock is closed; the gate bishop is restored; White returns to 2, whose critical pawn remains guarded. No other critical threats exist in this fixture.",
    exceptions: "A full machine must check all outstanding important-pawn threats before using a waiting move. King moves here use the generated HALT prison, not a fabricated mobile king.",
    steps: [q([8, 20], two, "probe", "White returns to 2 without creating an undefended threat."),
      move([95, 19], [95, 18], "kingsB", "response", "Make a waiting move with the black king.")], effect: "king-waited",
  },
  {
    id: "lock-pipe-unclassified", title: "Lock-pipe capture: needs your classification", prefix: gatePrefix,
    conditions: "White enters the pipe beside the lock. A nearby black pawn appears able to capture her.",
    exceptions: "No capture response is authored here. You specifically identified lock-pipe captures as needing exceptions. Explore manually and record notes; this case cannot be approved as a strategy yet.",
    steps: [q(two, [8, -20], "probe", "White stops beside the bishop lock; no automatic response is permitted.")], effect: null,
  },
];

function template(templates, source) {
  const result = templates.find(item => item.source === source);
  if (!result) throw new Error(`Missing review geometry: ${source}`);
  return result;
}

export async function createReviewCatalogue(templates) {
  const middle = template(templates, "Misc/INC State Middle.txt");
  const bishopLock = template(templates, "Transitions/Bishop Lock.txt");
  const halt = template(templates, "State Caps/HALT State Top.txt");
  // Copy actual generated geometry. The extra pipes are explicit test context,
  // not a claim that this isolated fixture includes a whole machine's threats.
  const gate = middle.pieces.filter(([x, y]) => x >= 132 && x <= 162 && y <= 35)
    .map(([x, y, piece]) => [x - 132, y, piece]);
  const lock = bishopLock.pieces.map(([x, y, piece]) => [x + 4, y - 32, piece]);
  const pipes = [];
  for (let y = 36; y <= 59; y++) for (const x of [21, 23]) pipes.push([x, y, "pawnsW"]);
  for (let y = -14; y < 0; y++) for (const x of [7, 9]) pipes.push([x, y, "pawnsW"]);
  const pieces = [...gate, ...lock, ...pipes, [22, 59, "queensW"],
    ...halt.pieces.map(([x, y, piece]) => [x + 70, y, piece])];
  const unique = new Set(pieces.map(([x, y]) => `${x},${y}`));
  if (unique.size !== pieces.length) throw new Error("Review fixture has overlapping starting pieces.");
  const geometry = { source: "Review: downward gate, adjoining test pipes, extracted lock, and HALT prison",
    width: 158, height: 92, pieceCount: pieces.length,
    pieces: pieces.map(([x, y, piece]) => [x, y + 32, piece]) };
  const manifest = {
    id: "component-review", label: "Downward gate review", tutorial: true, pieceCount: pieces.length,
    bounds: { minX: 0, maxX: 158, minY: -32, maxY: 60 }, chunkSize: 16384,
    maxComponentWidth: 158, maxComponentHeight: 92, chunks: { "0,-1": { file: "in-memory" } },
    lines: [], registerRays: {}, states: [], stateEntries: [], startState: null, fiftyMoveRule: false,
    markers: { whiteQueenStart: [...queenStart], registerQueens: [] },
    kings: { white: [[95, 13]], black: [[95, 19]] }, overview: { components: [], walls: [] },
  };
  const cases = [];
  for (const item of gateReviewCases) {
    const bytes = new TextEncoder().encode(JSON.stringify({ revision: 1, geometry, item }));
    const fingerprint = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
      .map(byte => byte.toString(16).padStart(2, "0")).join("");
    cases.push({ ...item, fingerprint });
  }
  return { geometry, manifest, cases,
    landmarks: { one, two, alpha, beta, rightPawn: [19, 18], leftPawn: [11, 18], lockOpen, lockClosed, king: [95, 19] } };
}

export class ReviewSession {
  static async create(catalogue, id, { atStart = false } = {}) {
    const item = catalogue.cases.find(candidate => candidate.id === id);
    if (!item) throw new Error("Unknown review case.");
    const store = new PositionStore(structuredClone(catalogue.manifest), [structuredClone(catalogue.geometry)], "",
      { "0,-1": [[0, 0, 0, -32]] });
    const session = new ReviewSession(catalogue, item, new SparseGame(store));
    // Inventory snapshots are explicit setups, not invented legal move histories.
    // Keep the immutable template identical across configurations: saved author
    // trees encode these overrides and can safely reopen from another snapshot.
    if(item.setup) {
      const snapshot=session.game.snapshot();
      for(const [square,piece] of item.setup) {
        snapshot.removed.add(square);
        if(piece===null) snapshot.dynamic.delete(square); else snapshot.dynamic.set(square,piece);
      }
      session.game.restore(snapshot);
    }
    if (!atStart) for (let i = 0; i < item.prefix.length; i++) {
      const result = await session.next();
      if (!result.ok) throw new Error(`Invalid review setup: ${result.message}`);
    }
    return session;
  }

  constructor(catalogue, item, game) {
    this.catalogue = catalogue; this.item = item; this.game = game;
    this.timeline = [...item.prefix, ...item.steps]; this.busy = false;
  }

  get cursor() {
    const history = this.game.history;
    if (history.length > this.timeline.length) return null;
    for (let i = 0; i < history.length; i++) {
      const actual = history[i], expected = this.timeline[i];
      if (!same(actual.from, expected.from) || !same(actual.to, expected.to)
        || actual.piece !== expected.piece || actual.captured !== expected.captured) return null;
    }
    return history.length;
  }

  get nextMove() { const cursor = this.cursor; return cursor === null ? null : this.timeline[cursor] ?? null; }
  get complete() { return this.cursor === this.timeline.length; }
  async next() {
    if (this.busy) return { ok: false, message: "A review move is already being checked." };
    const candidate = this.nextMove;
    if (!candidate) return { ok: false, message: this.cursor === null
      ? "Unclassified experiment: undo or reload before following the proposal. No guessed response."
      : "End of this review example. Explore manually, or select another case." };
    this.busy = true;
    try {
      if (await this.game.pieceAt(...candidate.from) !== candidate.piece
        || await this.game.pieceAt(...candidate.to) !== candidate.captured)
        return { ok: false, message: "The authored actor or capture target is not in its required position." };
      // Review playback ALWAYS checks legality, regardless of normal playback's
      // speed option. No recordedMove() escape hatch is permitted here.
      const result = await this.game.move([...candidate.from], [...candidate.to]);
      return { ...result, move: candidate, message: result.ok ? candidate.text : result.message };
    } finally { this.busy = false; }
  }
  previous() { return !this.busy && this.game.undo(); }
  async manual(from, to) {
    if (this.busy) return { ok: false, message: "A review move is already being checked." };
    this.busy = true;
    try { return await this.game.move(from, to); } finally { this.busy = false; }
  }

  positionOf(start, piece) {
    let position = start;
    for (const entry of this.game.history) {
      if (same(entry.to, position) && entry.captured === piece) return null;
      if (same(entry.from, position) && entry.piece === piece) position = entry.to;
    }
    return position;
  }

  async checks() {
    if (this.catalogue.generic) return { rows:[{name:"Main-line setup uses legality-checked component moves",pass:this.cursor!==null}],canApprove:false };
    const l = this.catalogue.landmarks, game = this.game;
    const version = game.positionVersion;
    const cursor = this.cursor;
    // Compare sparse overrides as well as history. Changed starting pieces must
    // not sneak through an approval just because the authored moves still fit.
    const expected = new SparseGame(game.store);
    if (cursor !== null) for (const entry of this.timeline.slice(0, cursor))
      expected.recordedMove(entry.from, entry.to, entry.piece, entry.captured);
    const matchesPosition = cursor !== null && game.turn === expected.turn && game.halfmoves === expected.halfmoves
      && game.removed.size === expected.removed.size && [...game.removed].every(key => expected.removed.has(key))
      && game.dynamic.size === expected.dynamic.size && [...game.dynamic].every(([key, piece]) => expected.dynamic.get(key) === piece);
    const bishop = this.positionOf(beta, "bishopsB");
    const queen = this.positionOf(queenStart, "queensW");
    const lock = await game.pieceAt(...lockClosed) === "bishopsB";
    const guard = async pawn => Boolean(bishop && await game.pieceAt(...bishop) === "bishopsB"
      && await game.pieceAt(...pawn) === "pawnsB" && await game.validatePattern("bishopsB", bishop, pawn, "queensW"));
    const threatened = async pawn => Boolean(queen && await game.pieceAt(...pawn) === "pawnsB"
      && await game.validatePattern("queensW", queen, pawn, "pawnsB"));
    const [right, left, rightThreat, leftThreat] = await Promise.all([
      guard(l.rightPawn), guard(l.leftPawn), threatened(l.rightPawn), threatened(l.leftPawn),
    ]);
    const effects = {
      "right-guarded": right, "left-guarded": left, "lock-closed": lock,
      "locked-right-guarded": lock && right, "locked-left-guarded": lock && left,
      "queen-captured": queen === null && await game.pieceAt(20, 19) === "pawnsB",
      "king-waited": lock && await game.pieceAt(95, 18) === "kingsB",
    };
    const rows = [
      { name: "History matches this exact authored example", pass: this.cursor !== null },
      { name: "Sparse position matches the authored starting geometry and moves", pass: matchesPosition },
      { name: "Every currently threatened gate critical pawn is guarded", pass: (!rightThreat || right) && (!leftThreat || left) },
      { name: "No win or draw has been declared by the review", pass: game.outcome === null },
    ];
    if (this.complete && this.item.effect) rows.push({ name: "The proposed response achieved its stated local effect", pass: effects[this.item.effect] === true });
    return { rows, lock, right, left, rightThreat, leftThreat,
      canApprove: Boolean(version === game.positionVersion && this.complete && this.item.effect && rows.every(row => row.pass)) };
  }
}

export class ReviewDecisions {
  constructor(catalogue, storage = null) {
    this.catalogue = catalogue; this.storage = storage; this.records = {}; this.warning = "";
    try {
      const stored = storage?.getItem(REVIEW_STORAGE_KEY);
      if (stored) this.records = this.parse(stored);
    } catch (error) { this.warning = `Review decisions could not be loaded: ${error.message}`; }
  }
  parse(text) {
    if (text.length > 500_000) throw new Error("Review file is too large.");
    const data = JSON.parse(text);
    if (data?.format !== REVIEW_FORMAT || !Array.isArray(data.decisions)) throw new Error("Not a component review file.");
    const records = {};
    for (const item of data.decisions) {
      const definition = this.catalogue.cases.find(candidate => candidate.id === item?.id);
      if (!definition || (item.status === "approved" && !definition.effect) || Object.hasOwn(records, item.id)
        || !["pending", "approved", "rejected"].includes(item.status) || !/^[a-f0-9]{64}$/.test(item.fingerprint)
        || typeof item.notes !== "string" || item.notes.length > 10_000
        || typeof item.reviewedAt !== "string" || !Number.isFinite(Date.parse(item.reviewedAt)))
        throw new Error("Invalid or duplicate review decision.");
      records[item.id] = { id: item.id, fingerprint: item.fingerprint, status: item.status,
        notes: item.notes, reviewedAt: item.reviewedAt };
    }
    return records;
  }
  decision(item) {
    const record = this.records[item.id];
    return record ? { ...record, status: record.fingerprint === item.fingerprint ? record.status : "stale" }
      : { status: "pending", notes: "" };
  }
  persist() {
    try {
      if (!this.storage) throw new Error("Browser storage is unavailable");
      this.storage.setItem(REVIEW_STORAGE_KEY, this.export()); this.warning = "";
    } catch (error) { this.warning = `Saved only in memory; export your decisions. ${error.message}`; }
  }
  async set(session, status, notes) {
    if (!["pending", "approved", "rejected"].includes(status) || typeof notes !== "string" || notes.length > 10_000)
      throw new Error("Invalid review decision.");
    if (status === "approved" && !(await session.checks()).canApprove)
      throw new Error("Step through the response and pass its checks before approving this exact example.");
    const item = session.item;
    this.records[item.id] = { id: item.id, fingerprint: item.fingerprint, status, notes, reviewedAt: new Date().toISOString() };
    this.persist();
  }
  export() { return JSON.stringify({ format: REVIEW_FORMAT, decisions: Object.values(this.records) }, null, 2); }
  import(text) {
    const incoming = this.parse(text); // Validate everything before modifying anything.
    this.records = { ...this.records, ...incoming }; this.persist();
  }
}
