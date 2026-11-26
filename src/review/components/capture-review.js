import { colorOf, kindOf, SparseGame } from "../../chess/game.js";
import { validateAuthorTree } from "./refutation-author.js";
import { finiteMoves } from "../../chess/finite-review-board.js";
import { analyzePawnChain } from "../../strategy/black/pawn-chain-review.js";
import {addGuardThreats,guardedMoves} from "./external-review-guards.js";
import {legacyComponentReferences} from "../../construction/component-sources.js";

const key = ([x, y]) => `${x},${y}`;
const inside = ([x, y], b) => x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY;
const diagonal = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const straight = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Finite review fixtures only. This deliberately does not enumerate a machine.
// Include defended friendly squares: White might capture their occupants later.
export function blackThreats(pieces, bounds, ignoredBlack = new Set()) {
  const occupied = new Set(pieces.map(([x, y]) => key([x, y]))), threats = new Map();
  const add = (to, from) => {
    if (!inside(to, bounds)) return;
    const k = key(to);
    if (!threats.has(k)) threats.set(k, []);
    threats.get(k).push(from);
  };
  for (const [x, y, piece] of pieces) {
    if (colorOf(piece) !== "B") continue;
    if (piece === "pawnsB" && ignoredBlack.has(key([x,y]))) continue;
    const from = [x, y], kind = kindOf(piece);
    if (kind === "pawn") { add([x - 1, y - 1], from); add([x + 1, y - 1], from); continue; }
    const directions = kind === "bishop" ? diagonal : kind === "rook" ? straight : [...straight, ...diagonal];
    if (kind === "knight") {
      for (const [dx, dy] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]) add([x + dx, y + dy], from);
    } else {
      for (const [dx, dy] of directions) for (let n = 1; ; n++) {
        const to = [x + n * dx, y + n * dy];
        if (!inside(to, bounds)) break;
        add(to, from);
        if (kind === "king" || occupied.has(key(to))) break;
      }
    }
  }
  return threats;
}

export async function geometryFingerprint(geometry) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(legacyComponentReferences(JSON.stringify(geometry)))))]
    .map(byte => byte.toString(16).padStart(2, "0")).join("");
}

// Hypothetical queen captures in the CURRENT finite fixture. White's state
// queen is placed at each target; reachability of that target is not asserted.
// Classify each capturer separately: Black only needs one harmless response.
export function classifyQueenCaptures(pieces, bounds, queen, threats = blackThreats(pieces, bounds), ignoredPawns = new Set(), chainOptions = null, query = {}) {
  return new Map(queenCaptureClassifications(pieces,bounds,queen,threats,ignoredPawns,chainOptions,query));
}

export async function classifyQueenCapturesCooperatively(args, {
  isCurrent=()=>true, yieldControl=()=>new Promise(resolve=>setTimeout(resolve,0)), batchSize=4,
}={}) {
  const result=new Map(); let count=0;
  // Yield before starting, so the board and pending-status can paint first.
  await yieldControl();
  const iterator=queenCaptureClassifications(...args);
  while (isCurrent()) {
    const next=iterator.next();
    if (next.done) return result;
    result.set(...next.value);
    if (++count % batchSize===0) await yieldControl();
  }
  return null;
}

function* queenCaptureClassifications(pieces, bounds, queen, threats = blackThreats(pieces, bounds), ignoredPawns = new Set(), chainOptions = null, query = {}) {
  const bounded=Boolean(chainOptions?.sequenceBounds);
  if(bounded)bounds=chainOptions.sequenceBounds;
  const ignoredBlack=new Set(chainOptions?.ignoredBlackPawns??[]);
  const transparentSquares=[...ignoredBlack].map(k=>k.split(",").map(Number));
  const initial = new Map(pieces.map(([x,y,p]) => [key([x,y]), p]));
  const guards=chainOptions?.externalGuards??[];
  if(guards.length) {
    threats=addGuardThreats(threats,pieces.filter(p=>key(p)!==key(queen)),bounds,guards);
    for(const g of guards) { if(initial.has(key(g.from))) throw new Error("External guard boundary marker overlaps a piece"); initial.set(key(g.from),"queensB"); }
  }
  const moves = (from,piece,board) => finiteMoves(from,piece,board,bounds,bounded,ignoredBlack);
  // All hypothetical captures retain these White actors at their original
  // squares. Cache their coordinates and alignment with expendable shields
  // once, not again for every candidate capturer on every target square.
  const aligned=(p,q,knight)=>{const dx=Math.abs(p[0]-q[0]),dy=Math.abs(p[1]-q[1]);return dx===0 || dy===0 || dx===dy || (knight && dx*dy===2);};
  const whiteActors=[...initial].flatMap(([k,white])=>{
    if(colorOf(white)!=="W" || k===key(queen) || (white==="pawnsW" && ignoredPawns.has(k)))return [];
    const position=k.split(",").map(Number),knight=kindOf(white)==="knight";
    return [{k,white,position,knight,transparent:transparentSquares.some(p=>aligned(position,p,knight))}];
  });
  for (const [targetKey, attackers] of threats) {
    // Apply the point query AFTER adding external guard threats. Otherwise
    // inspecting one square accidentally classifies the entire guarded ray.
    if(query.target!==undefined && query.target!==targetKey)continue;
    const to = targetKey.split(",").map(Number), occupant = initial.get(targetKey);
    if (colorOf(occupant) === "W" && targetKey !== key(queen)) continue;
    const before = new Map(initial); before.delete(key(queen)); before.set(targetKey, "queensW");
    const captures = [];
    for (const from of attackers) {
      if(bounded && (!inside(from,bounds) || !inside(to,bounds)))continue;
      const piece = before.get(key(from)); if (colorOf(piece) !== "B") continue;
      if (piece === "pawnsB" && ignoredBlack.has(key(from))) continue;
      const external=guards.find(g=>key(g.from)===key(from));
      if(external && !guardedMoves(from,piece,before,bounds,guards).has(targetKey)) continue;
      const cb=chainOptions?.contextBoundary;
      if(cb && [from,to].some(([x,y])=>x<=cb.minX+1 || x>=cb.maxX-1 || y<=cb.minY+1 || y>=cb.maxY-1)) {
        captures.push({from,safe:false,chain:{status:"unresolved",moves:[],reason:"Capture touches the cut boundary of adjoining context"}}); continue;
      }
      const after = new Map(before); after.delete(key(from)); after.set(targetKey, piece);
      let released = null;
      for (const {k,white,position,knight,transparent} of whiteActors) {
        if(k===targetKey || (!transparent && !aligned(position,from,knight) && !aligned(position,to,knight)))continue;
        const old = finiteMoves(position, white, before, bounds,bounded);
        const added = [...moves(position, white, after)].find(m => !old.has(m));
        if (added !== undefined) { released = { from: position, piece: white, to: added.split(",").map(Number) }; break; }
      }
      const chain = released?.piece === "pawnsW" && chainOptions && chainOptions.analyzeChains!==false
        ? analyzePawnChain(before,after,bounds,ignoredPawns,chainOptions) : null;
      captures.push({ from, safe: !released || ["contained","pipe-handoff"].includes(chain?.status),
        ...(ignoredBlack.size ? {ignoredBlackPawns:[...ignoredBlack]} : {}),
        ...(guards.length ? {externalGuards:guards} : {}),...(external ? {externalGuard:external.name} : {}),
        ...(released ? { released } : {}), ...(chain ? { chain } : {}) });
    }
    if (captures.length) yield [targetKey, { safe: captures.some(c => c.safe), captures }];
  }
}

export function captureSquareStatus(mark, classification) {
  if (mark === "unsafe") return "unsafe";
  if (classification) return classification.safe ? "safe" : "refutation";
  return "unclassified";
}

// Identity is the original pawn, not a square that another pawn may later enter.
export function trackWhitePawns(pieces, history, initial = null) {
  return trackPawns(pieces,history,"pawnsW",initial);
}
export function trackBlackPawns(pieces, history, initial = null) {
  return trackPawns(pieces,history,"pawnsB",initial);
}
function trackPawns(pieces,history,pawn,initial) {
  const origins = initial ? new Map(initial) : new Map(pieces.filter(p => p[2] === pawn).map(([x,y]) => [`${x},${y}`,`${x},${y}`]));
  for (const m of history) {
    const from = key(m.from), to = key(m.to), identity = origins.get(from);
    origins.delete(to);
    if (m.piece === pawn) { origins.delete(from); if (identity !== undefined) origins.set(to,identity); }
  }
  return origins;
}

export function ignoredPawnSquares(origins, ignored) {
  return new Set([...origins].filter(([,id]) => ignored.has(id)).map(([square]) => square));
}

const validCampaign = campaign => typeof campaign === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(campaign);
const MAX_ARCHIVED_REVIEWS = 32;
const MAX_REVIEW_CHARACTERS = 5000000;

export class CaptureReview {
  constructor(fingerprint, storage = null, sharedDefaults = null) {
    this.fingerprint = fingerprint; this.storage = storage; this.warning = "";
    this.marks = new Map(); this.seen = new Set(); this.lines = []; this.authors = []; this.ignoredPawns = new Set(); this.undoStack = [];
    this.ignoredBlackPawns = new Set();
    this.storageKey = `minsky-capture-review.v1.${fingerprint}`;
    this.phaseReviews = {};
    this.configurationUnsafe = {};
    this.configurationGuards = {};
    this.campaign = null;
    this.archivedReviews = [];
    try { const raw = storage?.getItem(this.storageKey) ?? sharedDefaults; if (raw) this.import(raw); }
    catch (error) { this.warning = `Could not load capture annotations: ${error.message}`; }
  }
  observe(threats) { for (const k of threats.keys()) this.seen.add(k); }
  markRectangle(a, b, status, configuration = null) {
    if (!["unsafe", "safe", "default"].includes(status)) throw new Error("Unknown capture marking.");
    if (![...a, ...b].every(Number.isSafeInteger)) throw new Error("Invalid square.");
    if (configuration !== null && (typeof configuration !== "string" || !configuration.length || configuration.length > 2000)) throw new Error("Invalid capture configuration.");
    const area = (Math.abs(a[0] - b[0]) + 1) * (Math.abs(a[1] - b[1]) + 1);
    if (area > 50000) throw new Error("Mark at most 50,000 squares at once.");
    if (status !== "default" && this.marks.size + area > 50000) throw new Error("Capture review supports at most 50,000 explicit markings; restore defaults before adding more.");
    const previous = [];
    for (let x = Math.min(a[0], b[0]); x <= Math.max(a[0], b[0]); x++) {
      for (let y = Math.min(a[1], b[1]); y <= Math.max(a[1], b[1]); y++) {
        const k = key([x, y]); previous.push([k, this.marks.get(k)]);
        if (status === "default") this.marks.delete(k); else this.marks.set(k, status);
      }
    }
    let exclusions = null;
    if (status !== "unsafe" && configuration !== null && Object.hasOwn(this.configurationUnsafe,configuration)) {
      const before = this.configurationUnsafe[configuration], painted = new Set(previous.map(([k]) => k));
      const after = before.filter(k => !painted.has(k));
      if (after.length !== before.length) {
        this.configurationUnsafe[configuration] = after;
        exclusions = {configuration,before,after};
      }
    }
    this.undoStack.push({marks:previous,exclusions}); this.persist();
  }
  undo() {
    const previous = this.undoStack.pop(); if (!previous) return false;
    for (const [k, status] of previous.marks) { if (status === undefined) this.marks.delete(k); else this.marks.set(k, status); }
    const exclusions = previous.exclusions;
    // A later pawn/guard change or reapproval replaces this array. Do not
    // restore exclusions based on assumptions that no longer apply.
    if (exclusions && this.configurationUnsafe[exclusions.configuration] === exclusions.after)
      this.configurationUnsafe[exclusions.configuration] = exclusions.before;
    this.persist(); return true;
  }
  export() {
    return JSON.stringify({ format: "minsky-capture-review/v1", fingerprint: this.fingerprint,
      marks: [...this.marks], seen: [...this.seen], lines: this.lines, authors: this.authors, ignoredPawns: [...this.ignoredPawns], phaseReviews:this.phaseReviews,configurationUnsafe:this.configurationUnsafe,configurationGuards:this.configurationGuards,
      ignoredBlackPawns:[...this.ignoredBlackPawns],campaign:this.campaign,archivedReviews:this.archivedReviews }, null, 2);
  }
  // A campaign changes which sign-offs count, not the identity of the fixture.
  // Keep the complete previous record as evidence and reuse only its drafts.
  beginCampaign(campaign) {
    if (!validCampaign(campaign)) throw new Error("Invalid review campaign.");
    if (this.campaign === campaign) return false;
    const next = JSON.parse(this.export()), previous = { ...next };
    delete previous.archivedReviews;
    const meaningful = this.marks.size || this.ignoredPawns.size || this.ignoredBlackPawns.size || this.lines.length || this.authors.length
      || Object.keys(this.phaseReviews).length || Object.keys(this.configurationUnsafe).length || Object.keys(this.configurationGuards).length;
    if (meaningful) {
      if (next.archivedReviews.length >= MAX_ARCHIVED_REVIEWS)
        throw new Error("Review archive limit reached. Export the existing evidence before starting another campaign; nothing was changed.");
      next.archivedReviews.push(previous);
    }
    next.campaign = campaign;
    next.phaseReviews = {};
    next.configurationUnsafe = {};
    // The ordinary importer validates the entire candidate before mutation,
    // including size limits and all prior evidence. Never trim an archive.
    this.import(JSON.stringify(next,null,2));
    return true;
  }
  import(raw) {
    if (raw.length > MAX_REVIEW_CHARACTERS) throw new Error("Capture review file is too large.");
    const data = JSON.parse(raw), validKey = k => typeof k === "string" && /^-?\d+,-?\d+$/.test(k)
      && k.split(",").every(n => Number.isSafeInteger(Number(n)));
    if (data.format !== "minsky-capture-review/v1" || data.fingerprint !== this.fingerprint) throw new Error("Capture annotations belong to different geometry.");
    if (!Array.isArray(data.marks) || data.marks.length > 50000 || data.marks.some(row => !Array.isArray(row) || row.length !== 2 || !validKey(row[0]) || !["safe", "unsafe"].includes(row[1]))
      || new Set(data.marks.map(row => row[0])).size !== data.marks.length
      || !Array.isArray(data.seen) || data.seen.length > 50000 || data.seen.some(k => !validKey(k))
      || !Array.isArray(data.lines) || data.lines.length > 1000) throw new Error("Invalid capture annotations.");
    for (const line of data.lines) validateLine(line);
    const authors = data.authors ?? [];
    if (!Array.isArray(authors) || authors.length > 1000 || new Set(authors.map(t => t?.id)).size !== authors.length) throw new Error("Invalid authoring projects.");
    for (const tree of authors) validateAuthorTree(tree);
    const ignored = data.ignoredPawns ?? [];
    if (!Array.isArray(ignored) || ignored.length > 50000 || ignored.some(id => typeof id !== "string" || id.length > 200 || !id.length) || new Set(ignored).size !== ignored.length) throw new Error("Invalid ignorable pawn markings.");
    const ignoredBlack=data.ignoredBlackPawns??[];
    if(!Array.isArray(ignoredBlack) || ignoredBlack.length>50000 || ignoredBlack.some(k=>!validKey(k)) || new Set(ignoredBlack).size!==ignoredBlack.length) throw new Error("Invalid ignorable Black pawn markings.");
    const phases=data.phaseReviews ?? {};
    if(!phases || Array.isArray(phases) || typeof phases!=="object" || Object.keys(phases).length>1000 || Object.entries(phases).some(([k,v])=>k.length>2000 || !/^[a-f0-9]{64}$/.test(v))) throw new Error("Invalid phase coverage.");
    const configurationUnsafe=data.configurationUnsafe ?? {};
    if(!configurationUnsafe || Array.isArray(configurationUnsafe) || typeof configurationUnsafe!=="object" || Object.keys(configurationUnsafe).length>1000
      || Object.entries(configurationUnsafe).some(([k,v])=>k.length>2000 || !Array.isArray(v) || v.length>50000 || v.some(s=>!validKey(s)) || new Set(v).size!==v.length)) throw new Error("Invalid configuration capture exclusions.");
    const configurationGuards=data.configurationGuards ?? {};
    if(!configurationGuards || Array.isArray(configurationGuards) || typeof configurationGuards!=="object" || Object.keys(configurationGuards).length>1000
      || Object.entries(configurationGuards).some(([k,v])=>!k.length || k.length>2000 || !["JA","JB","S"].includes(v))) throw new Error("Invalid configuration guard choices.");
    const campaign = data.campaign ?? null;
    if (campaign !== null && !validCampaign(campaign)) throw new Error("Invalid review campaign.");
    const archivedReviews = data.archivedReviews ?? [];
    if (!Array.isArray(archivedReviews) || archivedReviews.length > MAX_ARCHIVED_REVIEWS)
      throw new Error("Invalid review archive: at most 32 prior records are supported.");
    for (const archived of archivedReviews) {
      if (!archived || typeof archived !== "object" || Array.isArray(archived) || Object.hasOwn(archived,"archivedReviews"))
        throw new Error("Invalid review archive: nested archives are not supported.");
      // Archive geometry is immutable. A different template's evidence belongs
      // in its own bundle entry, never relabelled as this fixture's approval.
      const previous = new CaptureReview(this.fingerprint);
      previous.import(JSON.stringify(archived));
    }
    // Enforce the limit on our saved representation too: a compact import must
    // not become an export/storage record that this same importer cannot read.
    const saved = {format:"minsky-capture-review/v1",fingerprint:this.fingerprint,
      marks:data.marks,seen:data.seen,lines:data.lines,authors,ignoredPawns:ignored,
      ignoredBlackPawns:ignoredBlack,phaseReviews:phases,configurationUnsafe,configurationGuards,campaign,archivedReviews};
    if (JSON.stringify(saved,null,2).length > MAX_REVIEW_CHARACTERS)
      throw new Error("Capture review file is too large to preserve all evidence; nothing was changed.");
    this.marks = new Map(data.marks); this.seen = new Set(data.seen); this.lines = structuredClone(data.lines);
    this.authors = structuredClone(authors);
    this.ignoredPawns = new Set(ignored);
    this.ignoredBlackPawns = new Set(ignoredBlack);
    this.phaseReviews = Object.fromEntries(Object.entries(phases));
    this.configurationUnsafe=structuredClone(configurationUnsafe);
    this.configurationGuards=structuredClone(configurationGuards);
    this.campaign=campaign;
    this.archivedReviews=structuredClone(archivedReviews);
    this.undoStack = []; this.persist();
  }
  setConfigurationGuard(configuration,name) {
    if(typeof configuration!=="string" || !configuration.length || configuration.length>2000 || !["","JA","JB","S"].includes(name)) throw new Error("Invalid configuration guard choice.");
    const previous=Object.hasOwn(this.configurationGuards,configuration) ? this.configurationGuards[configuration] : "";
    if(previous===name) return false;
    if(name && !previous && Object.keys(this.configurationGuards).length>=1000) throw new Error("At most 1,000 guard choices per fixture.");
    if(name) Object.defineProperty(this.configurationGuards,configuration,{value:name,enumerable:true,writable:true,configurable:true});
    else delete this.configurationGuards[configuration];
    delete this.phaseReviews[configuration];
    delete this.configurationUnsafe[configuration];
    this.persist(); return true;
  }
  saveLine(line) { validateLine(line); if (this.lines.length >= 1000) throw new Error("At most 1,000 examples per fixture."); this.lines.push(structuredClone(line)); this.persist(); }
  deleteAuthor(id) {
    const index=this.authors.findIndex(t=>t.id===id);
    if (index<0) throw new Error("No saved capture tree selected.");
    const dependents=this.authors.filter(t=>t.id!==id && t.nodes.some(n=>n.link?.treeId===id));
    if (dependents.length) throw new Error(`Cannot delete: ${dependents.length} other saved tree(s) link here. Remove those connections first.`);
    const [removed]=this.authors.splice(index,1); this.persist(); return removed;
  }
  restoreAuthor(tree) {
    validateAuthorTree(tree);
    if (this.authors.some(t=>t.id===tree.id)) throw new Error("A tree with that identity already exists.");
    if (this.authors.length>=1000) throw new Error("At most 1,000 capture trees per fixture.");
    this.authors.push(structuredClone(tree)); this.persist();
  }
  effectiveMarks(configuration, classifications = null) {
    const result=new Map(this.marks);
    for(const k of this.configurationUnsafe[configuration]??[]) {
      // Old automatic exclusions must not hide a newly detected continuation.
      // Explicit user exclusions in marks still win; unproved cases stay red.
      if (!classifications?.get(k)?.captures.some(c => c.safe && c.chain)) result.set(k,"unsafe");
    }
    return result;
  }
  setPawnIgnored(identity, ignored, color="W") {
    if (typeof identity !== "string" || !identity.length || identity.length > 200) throw new Error("Invalid pawn identity.");
    if(!["W","B"].includes(color))throw new Error("Invalid pawn color.");
    if(color==="B" && (!/^-?\d+,-?\d+$/.test(identity) || !identity.split(",").every(n=>Number.isSafeInteger(Number(n)))))throw new Error("Invalid Black pawn identity.");
    const markings=color==="B" ? this.ignoredBlackPawns : this.ignoredPawns;
    if (markings.has(identity) === ignored) return false;
    if (ignored) markings.add(identity); else markings.delete(identity);
    // Approval's amber-to-red exclusions depend on the old pawn assumptions.
    // Recompute from scratch across all bishop configurations, but preserve
    // explicit unsafe markings and authored continuations.
    this.configurationUnsafe = {};
    this.phaseReviews = {};
    this.persist();
    return true;
  }
  forbidAmber(configuration, classifications) {
    const forbidden=new Set(this.configurationUnsafe[configuration]??[]);
    for(const [k,c] of classifications) if(!c.safe) forbidden.add(k);
    this.configurationUnsafe[configuration]=[...forbidden].sort();
    this.persist();
    return forbidden.size;
  }
  persist() {
    try { this.storage?.setItem(this.storageKey, this.export()); this.warning = this.storage ? "" : "Browser storage unavailable; export to keep annotations."; }
    catch { this.warning = "Browser storage failed; export to keep annotations."; }
  }
}

function validateLine(line) {
  const coordinate = p => Array.isArray(p) && p.length === 2 && p.every(Number.isSafeInteger);
  const piece = p => /^(pawns|knights|bishops|rooks|queens|kings)[WB]$/.test(p);
  if (!line || typeof line.caseId !== "string" || line.caseId.length > 200
    || !["contained", "pipe-handoff"].includes(line.endpoint)
    || typeof line.explanation !== "string" || !line.explanation.trim() || line.explanation.length > 10000
    || typeof line.connection !== "string" || line.connection.length > 1000
    || (line.endpoint === "pipe-handoff" && !line.connection.trim())
    || !Array.isArray(line.moves) || !line.moves.length || line.moves.length > 10000
    || line.moves.some(m => !coordinate(m.from) || !coordinate(m.to) || !piece(m.piece) || (m.captured !== null && !piece(m.captured)))) {
    throw new Error("A line needs valid moves, a containment explanation, or a named pipe handoff.");
  }
}

export function parseReviewBundle(raw) {
  if(raw.length>25000000) throw new Error("Component review bundle is too large.");
  const data=JSON.parse(raw);
  if(data.format!=="minsky-component-review-bundle/v1" || !Array.isArray(data.reviews) || data.reviews.length>1000) throw new Error("Invalid component review bundle.");
  const seen=new Set(), reviews=[];
  for(const entry of data.reviews) {
    if(!/^[a-f0-9]{64}$/.test(entry?.fingerprint) || seen.has(entry.fingerprint)) throw new Error("Invalid or duplicate review geometry.");
    const review=new CaptureReview(entry.fingerprint);
    review.import(JSON.stringify(entry)); seen.add(entry.fingerprint); reviews.push(review);
  }
  return reviews;
}

// Compare legal mobility before/after a REAL queen capture, including newly
// opened rays anywhere in this fixture. Newly available moves are obligations,
// not a proof that a piece can escape. Outside-fixture behavior is not certified.
export async function captureObligations(game, entry) {
  if (entry?.piece?.endsWith("B") !== true || entry.captured !== "queensW") return [];
  const before = new SparseGame(game.store), after = new SparseGame(game.store);
  before.restore(structuredClone(entry.before)); after.restore(structuredClone(game.snapshot()));
  const bounds = game.store.manifest.bounds;
  const visible = game.store.visiblePieces(bounds, before.removed, before.dynamic);
  if (visible.truncated) throw new Error("Fixture is truncated; capture mobility cannot be checked.");
  const released = [];
  for (const [x, y, piece] of visible.pieces) {
    if (colorOf(piece) !== "W" || (x === entry.to[0] && y === entry.to[1])) continue;
    const from = [x, y];
    const old = new Set((await before.legalMovesInBounds(from, bounds, { analysis: true })).map(m => `${m.x},${m.y}`));
    const added = (await after.legalMovesInBounds(from, bounds, { analysis: true })).filter(m => !old.has(`${m.x},${m.y}`));
    if (added.length) released.push({ from, piece, moves: added });
  }
  return released;
}
