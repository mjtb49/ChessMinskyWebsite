import { PositionStore } from "../../chess/position-store.js";
import { SparseGame } from "../../chess/game.js";

// Review fixtures are deliberately not opponent policies. Approval of a concrete
// example must not authorize an unclassified capture elsewhere in a machine.
export const REVIEW_FORMAT = "minsky-component-reviews/v1";
export const REVIEW_STORAGE_KEY = "minsky-chess.component-reviews.v1";
const same = (a, b) => a?.[0] === b?.[0] && a?.[1] === b?.[1];

export class ReviewSession {
  static async create(catalogue, id, { atStart = false } = {}) {
    const item = catalogue.cases.find(candidate => candidate.id === id);
    if (!item) throw new Error("Unknown review case.");
    const store = new PositionStore(structuredClone(catalogue.manifest), [structuredClone(catalogue.geometry)], "",
      { "0,-1": [[0, 0, 0, -32]] });
    const session = new this(catalogue, item, new SparseGame(store));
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
    return {rows:[{name:"Main-line setup uses legality-checked component moves",pass:this.cursor!==null}],canApprove:false};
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
