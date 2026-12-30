import { keyOf, piecesInBounds } from "./position-store.js";
import { clipBoardRay, sameDiagonal } from "./board-geometry.js";
import { MovedPieces, VacatedSquares, editKeysOnLine } from "./sparse-lines.js";

const colorOf = (piece) => piece?.endsWith("W") ? "W" : piece?.endsWith("B") ? "B" : null;
const kindOf = (piece) => piece?.replace(/[WB]$/, "").replace(/s$/, "");
const other = (color) => color === "W" ? "B" : "W";
const isSquare = (point) => Array.isArray(point) && point.length === 2 && point.every(Number.isSafeInteger);

// A long continuation should not copy the whole opening again on its
// first push. Leave room for the private moves on each independent fork.
const probeSpace=Array(64).fill(null);
export function forkMoveHistory(history,end) {
  if(end!==undefined || history.length<4096)return history.slice(0,end);
  const copy=history.concat(probeSpace);
  copy.length=history.length;
  return copy;
}

function updateOccupancy(removed,dynamic,from,to,piece,captured) {
  if (!dynamic.delete(from)) removed.add(from);
  if (!dynamic.delete(to) && captured) removed.add(to);
  dynamic.set(to,piece);
}

function sameEntries(current,expected) {
  if (current.size!==expected.size) return false;
  const keys=expected.keys();
  for (const key of current.keys()) {
    if (keys.next().value!==key || current instanceof Map && current.get(key)!==expected.get(key)) return false;
  }
  return true;
}

const savedPositions=new WeakMap();
const recordedPositions=new WeakMap();
const unreadBefore=Symbol("unread Undo position");
const sealedBoards=new WeakMap();
const privateCheckpoint=Symbol("private replay position");
function boardAtStep({group,count},onEdit) {
  const removed=onEdit?new VacatedSquares(group.base.removed,onEdit):new Set(group.base.removed);
  const dynamic=onEdit?new MovedPieces(group.base.dynamic,onEdit):new Map(group.base.dynamic);
  for(let i=0;i<count;i++) updateOccupancy(removed,dynamic,...group.steps[i]);
  return {removed,dynamic};
}

function exposePosition(position) {
  if(sealedBoards.has(position)) return sealedBoards.get(position);
  const boards=boardAtStep(savedPositions.get(position));
  savedPositions.delete(position);
  for (const name of ["removed","dynamic"]) {
    const field=Object.getOwnPropertyDescriptor(position,name);
    if(field?.get!==boardFields[name].get)continue;
    if(field.configurable)Object.defineProperty(position,name,{value:boards[name],writable:true,configurable:true,enumerable:true});
    else sealedBoards.set(position,boards);
  }
  return boards;
}
const boardFields=Object.fromEntries(["removed","dynamic"].map(name=>[name,{
  enumerable:true,configurable:true,
  get(){return exposePosition(this)[name];},
  set(value){
    if(Object.isFrozen(this)) throw new TypeError("The snapshot is frozen");
    const boards=exposePosition(this);
    if(sealedBoards.has(this))boards[name]=value;
    else this[name]=value;
  },
}]));

// An audit may read positions in sequence without retaining hundreds of
// thousands of mutable Undo boards. Public access to either map still owns it.
function savedPosition(position) {
  if(position?.[privateCheckpoint])return position[privateCheckpoint];
  const saved=savedPositions.get(position);
  return saved && Object.getOwnPropertyDescriptor(position,"removed")?.get===boardFields.removed.get
    && Object.getOwnPropertyDescriptor(position,"dynamic")?.get===boardFields.dynamic.get ? saved : null;
}
// A public move still exposes a normal, independently editable Undo position.
// Until anyone reads it, even its clock and board properties are private.
// A single descriptor check detects deletion or redefinition of move.before.
// Opening a locked move's Undo position can make it editable exactly once.
// Keep only recent slot numbers, never references to old games. Opening one
// position shouldn't require a WeakMap lookup for every other recorded ply.
let exposureVersion=0;
const openedSlots=new Uint32Array(256);
const recordedBefore={
  enumerable:true,configurable:true,
  get(){
    const saved=recordedPositions.get(this);
    if(saved.publicBefore===unreadBefore){
      if(saved.locked)openedSlots[exposureVersion++%openedSlots.length]=saved.index;
      const before=Object.defineProperties({turn:saved.turn,halfmoves:saved.halfmoves,outcome:saved.outcome},boardFields);
      savedPositions.set(before,saved);
      saved.publicBefore=before;
      publishBefore(this,before);
    }
    return saved.publicBefore;
  },
  set(before){
    if(Object.isFrozen(this))throw new TypeError("The move is frozen");
    recordedPositions.get(this).publicBefore=before;
    publishBefore(this,before);
  },
};
function publishBefore(move,before){
  const field=Object.getOwnPropertyDescriptor(move,"before");
  if(field?.configurable&&field.get===recordedBefore.get&&field.set===recordedBefore.set)
    Object.defineProperty(move,"before",{value:before,writable:true,configurable:true,enumerable:field.enumerable});
}
function unopened(move,saved=recordedPositions.get(move)){
  return saved?.publicBefore===unreadBefore&&(saved.locked||Object.getOwnPropertyDescriptor(move,"before")?.get===recordedBefore.get)?saved:null;
}

// The main viewer can finish a recorded ply once playback has attached
// its metadata. Own the coordinates, since the route can reuse its arrays.
// Only the physical move is fixed. Reading and editing an older Undo board
// still makes that board subject to the full occupancy comparison.
export function lockPlaybackMove(move) {
  const saved=unopened(move);
  if(!saved || saved.locked || Object.isFrozen(move))return;
  move.from=Object.freeze([...move.from]);
  move.to=Object.freeze([...move.to]);
  Object.freeze(move);
  saved.locked=true;
}
export function lockedPlaybackMove(move) {
  return recordedPositions.get(move)?.locked ? move : null;
}
export function privatePlaybackMove(move,index) {
  const saved=recordedPositions.get(move);
  // A move copied or spliced to a different ply is always compared in full.
  return saved?.locked&&saved.index===index&&saved.publicBefore===unreadBefore?move:null;
}
// Forks can share an Undo position. Recheck the slot against the actual move
// on this branch, falling back to a scan if many positions were opened.
export function refreshPrivatePlaybackMoves(fixed,version=0,witnesses) {
  if(exposureVersion-version>openedSlots.length){
    for(let i=0;i<fixed.length;i++)if(fixed[i]&&!privatePlaybackMove(fixed[i],i))fixed[i]=witnesses?.[i]??null;
  }else for(;version<exposureVersion;version++){
    const i=openedSlots[version%openedSlots.length];
    if(fixed[i]&&!privatePlaybackMove(fixed[i],i))fixed[i]=witnesses?.[i]??null;
  }
  return exposureVersion;
}
// With a verified consecutive physical move, the replay board already has
// this occupancy. Only the editable turn, clock and outcome need restoring.
export function readHistoricalPosition(move,previous) {
  if(!move)return undefined;
  const record=unopened(move),before=record??move.before,saved=record??savedPosition(before);
  if(saved&&previous&&followsPrevious(saved,previous))return {turn:before.turn,halfmoves:before.halfmoves,outcome:before.outcome};
  return saved ? {...boardAtStep(saved),turn:before.turn,halfmoves:before.halfmoves,outcome:before.outcome} : before;
}
// A speculative replay owns its coordinates and pre-move occupancy while the
// public history stays editable. Compact snapshots can share the immutable
// checkpoint even when a caller later exposes or edits the original maps.
export function copyHistoricalMovePosition(move) {
  const record=unopened(move);
  return record?copyPosition(record,record):copyHistoricalPosition(move.before);
}
export function copyHistoricalPosition(before) {
  return copyPosition(before,savedPosition(before));
}
function copyPosition(before,saved){
  if(!before)return null;
  const copy=saved?Object.create(privateBoardFields):{};
  copy.turn=before.turn;copy.halfmoves=before.halfmoves;copy.outcome=before.outcome;
  if(saved)copy[privateCheckpoint]=saved;
  else{
    copy.removed=new Set(before.removed);copy.dynamic=new Map(before.dynamic);
  }
  return copy;
}
const privateBoardFields={
  get removed(){return boardAtStep(this[privateCheckpoint]).removed;},
  get dynamic(){return boardAtStep(this[privateCheckpoint]).dynamic;},
};
export function matchesHistoricalMovePosition(copy,move) {
  if(!move)return false;
  const expected=copy[privateCheckpoint];
  if(expected?.move===move&&unopened(move,expected))
    return copy.turn===expected.turn&&copy.halfmoves===expected.halfmoves&&copy.outcome===expected.outcome;
  return matchesHistoricalPosition(copy,move.before);
}
export function matchesHistoricalPosition(copy,actual) {
  if(!actual||copy.turn!==actual.turn||copy.halfmoves!==actual.halfmoves||copy.outcome!==actual.outcome)return false;
  const expected=copy[privateCheckpoint],current=savedPosition(actual);
  if(expected&&expected===current)return true;
  const a=expected?boardAtStep(expected):copy,b=current?boardAtStep(current):actual;
  return sameEntries(a.removed,b.removed)&&sameEntries(a.dynamic,b.dynamic);
}
function followsPrevious(current,previous) {
  const prior=unopened(previous)??savedPosition(previous?.before);
  if (!current || !prior || current.group!==prior.group || current.count!==prior.count+1) return false;
  const [from,to,piece,captured]=current.group.steps[prior.count];
  return isSquare(previous.from) && keyOf(...previous.from)===from && isSquare(previous.to) && keyOf(...previous.to)===to
    && previous.piece===piece && previous.captured===captured;
}
export function historicalOccupancyFollows(previous,move) {
  return followsPrevious(unopened(move)??savedPosition(move.before),previous);
}

// Old Undo positions share an immutable board and a bounded list of changes.
// Once exposed, a snapshot owns ordinary mutable Set/Map instances, including
// across Undo, structuredClone, scenario edits and subsequent game branches.
function historicalMove(game,from,to,piece,captured) {
  const move={from,to,piece,captured};
  // Even a long shuttle on a small board must not leave the invariant
  // checker comparing two public maps on every earlier ply.
  if (!game.compactUndo && game.history.length<16 && game.dynamic.size+game.removed.size<128) {
    game.undoCheckpoint=undefined;
    return {...move,before:game.snapshot()};
  }
  let group=game.undoCheckpoint;
  // On a long line, copying thousands of edits every 128 plies can keep
  // more data alive in the Undo checkpoints than in the moves themselves.
  if (!group || group.steps.length===group.limit)
    group=game.undoCheckpoint={base:game.snapshot(),steps:[],
      limit:game.removed.size+game.dynamic.size>=512?512:128};
  const count=group.steps.length;
  recordedPositions.set(move,{group,count,move,index:game.history.length,publicBefore:unreadBefore,turn:game.turn,halfmoves:game.halfmoves,outcome:game.outcome});
  group.steps.push([keyOf(...from),keyOf(...to),piece,captured]);
  return Object.defineProperty(move,"before",recordedBefore);
}

export class SparseGame {
  // Only a physical move knows exactly which rays can be retained. Edits
  // through either public collection also invalidate pending decisions and
  // the compact Undo log, even if they leave the number of pieces unchanged.
  #moving=false;
  #edited=collection=>{
    if(!this.#moving && (collection===this.#removed || collection===this.#dynamic))this.#changedBoard();
  };
  #removed=new VacatedSquares(null,this.#edited);
  #dynamic=new MovedPieces(null,this.#edited);
  get removed(){return this.#removed;}
  get dynamic(){return this.#dynamic;}
  set removed(source){
    this.#removed=new VacatedSquares(source,this.#edited);
    this.#changedBoard();
  }
  set dynamic(source){
    this.#dynamic=new MovedPieces(source,this.#edited);
    this.#changedBoard();
  }

  constructor(store) {
    this.store = store;
    this.history = [];
    this.turn = "W";
    this.halfmoves = 0;
    this.outcome = null;
    this.rayCache = new Map();
    this.positionVersion=0;
    this.rayPending=new Map();
    this.visualRayController=null;
  }

  async pieceAt(x, y) {
    const key = keyOf(x, y);
    if (this.dynamic.has(key)) return this.dynamic.get(key);
    if (this.removed.has(key)) return null;
    return this.store.staticPieceAt(x, y);
  }

  snapshot() {
    return {
      removed: new Set(this.removed),
      dynamic: new Map(this.dynamic),
      turn: this.turn,
      halfmoves: this.halfmoves,
      outcome: this.outcome,
    };
  }

  #changedBoard() {
    this.undoCheckpoint=undefined;
    this.cancelVisualRays();
    this.positionVersion++;
    // A restored board can differ from the recorded position at this ply.
    // Keep its boundary for incremental safety checks after later moves.
    const last=this.history.at(-1);
    if(last){
      (this.restoredPlies??=new WeakSet()).add(last);
      this.historyRestoreVersion=this.positionVersion;
    }
    this.rayCache.clear();
  }

  restore(snapshot) {
    this.#changedBoard();
    // Snapshots may be reused by Undo and component reviews. A restored game
    // must own its sparse maps rather than mutate the caller's saved position.
    this.#removed = new VacatedSquares(snapshot.removed,this.#edited);
    this.#dynamic = new MovedPieces(snapshot.dynamic,this.#edited);
    this.turn = snapshot.turn;
    this.halfmoves = snapshot.halfmoves;
    this.outcome = snapshot.outcome;
  }

  async validatePattern(piece, from, to, target) {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    const distance = Math.max(ax, ay);
    const kind = kindOf(piece);
    if (kind === "pawn") {
      const direction = colorOf(piece) === "W" ? 1 : -1;
      return (dx === 0 && dy === direction && !target)
        || (ax === 1 && dy === direction && target && colorOf(target) !== colorOf(piece));
    }
    if (kind === "knight") return (ax === 1 && ay === 2) || (ax === 2 && ay === 1);
    if (kind === "king") return Math.max(ax, ay) === 1;
    const diagonal = ax > 0 && sameDiagonal(from,to,dx,dy);
    const cardinal = (dx === 0) !== (dy === 0);
    if (kind === "bishop" && !diagonal) return false;
    if (kind === "rook" && !cardinal) return false;
    if (kind === "queen" && !(diagonal || cardinal)) return false;
    if (!["bishop", "rook", "queen"].includes(kind)) return false;
    if (this.store.firstOccupiedOnSegment) {
      const cacheKey = `${from[0]},${from[1]}:${Math.sign(dx)},${Math.sign(dy)}`;
      const cached = this.rayCache.get(cacheKey);
      if (cached) {
        if (!cached.blocker) return true;
        if (Number.isSafeInteger(distance)) return cached.blocker.distance >= distance;
        // Adjacent squares can have the same rounded distance from the origin.
        if (dx) return dx > 0 ? to[0] <= cached.blocker.x : to[0] >= cached.blocker.x;
        return dy > 0 ? to[1] <= cached.blocker.y : to[1] >= cached.blocker.y;
      }
      return !await this.store.firstOccupiedOnSegment(from, to, this.removed, this.dynamic);
    }
    const stepX = Math.sign(dx);
    const stepY = Math.sign(dy);
    for (let step = 1; step < distance; step += 1) {
      if (await this.pieceAt(from[0] + stepX * step, from[1] + stepY * step)) return false;
    }
    return true;
  }

  cancelVisualRays() {
    this.visualRayController?.abort();
    this.visualRayController=null;
  }

  async slidingRayLimits(from, piece = null, {background=false,signal=null,maxDistance=Infinity,captureType=null} = {}) {
    const version=this.positionVersion;
    const visualSignal=background?(this.visualRayController??=new AbortController()).signal:null;
    let lastYield=background?performance.now():0;
    const check=()=>{
      signal?.throwIfAborted();
      if(background) {
        visualSignal.throwIfAborted();
        if(version!==this.positionVersion)throw new DOMException("Position changed","AbortError");
      }
    };
    const checkpoint=background ? async()=>{
      check();
      // Cached geometry can otherwise monopolize the event loop through a
      // chain of resolved promises. Give moves/input a turn every few ms.
      if(performance.now()-lastYield>=4) {
        await new Promise(resolve=>setTimeout(resolve,0));
        check();lastYield=performance.now();
      }
    } : null;
    check();
    const movingPiece = piece ?? await this.pieceAt(...from);
    check();
    const kind = kindOf(movingPiece);
    const directions = kind === "bishop" ? [[1,1],[1,-1],[-1,1],[-1,-1]]
      : kind === "rook" ? [[1,0],[-1,0],[0,1],[0,-1]]
        : kind === "queen" ? [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]] : [];
    // Register incursions and marching queens can both leave the original
    // drawing. A globally cached empty ray must include those sparse pieces.
    let bounds;
    const rayEnd=(dx,dy,extentBounds=null)=>{
      if(Number.isSafeInteger(maxDistance) && maxDistance<Number.MAX_SAFE_INTEGER){
        const end=[from[0]+dx*(maxDistance+1),from[1]+dy*(maxDistance+1)];
        if(end.every(Number.isSafeInteger))return end;
      }
      if(!extentBounds&&!bounds){
        const aligned=editKeysOnLine(this.dynamic,from,[dx,dy]);
        const outer=this.store.manifest.bounds ? {...this.store.manifest.bounds} : {
          minX:Number.MIN_SAFE_INTEGER,minY:Number.MIN_SAFE_INTEGER,
          maxX:Number.MAX_SAFE_INTEGER,maxY:Number.MAX_SAFE_INTEGER,
        };
        for(const square of aligned??this.dynamic.keys()){
          if(aligned&&!this.dynamic.has(square))continue;
          const [x,y]=this.store.coordinatesOf?.(square)??square.split(",").map(Number);
          outer.minX=Math.min(outer.minX,x);outer.maxX=Math.max(outer.maxX,x);
          outer.minY=Math.min(outer.minY,y);outer.maxY=Math.max(outer.maxY,y);
        }
        // Only a scan of all edits is reusable for another direction.
        if(aligned)extentBounds=outer;
        else bounds=outer;
      }
      const {minX,minY,maxX,maxY}=extentBounds??bounds;
      const axisDistances = [];
      if (dx > 0) axisDistances.push(maxX - from[0]);
      if (dx < 0) axisDistances.push(from[0] - minX);
      if (dy > 0) axisDistances.push(maxY - from[1]);
      if (dy < 0) axisDistances.push(from[1] - minY);
      const extent = Math.min(Math.max(1, Math.min(...axisDistances) + 2),maxDistance+1);
      const end = [from[0] + dx * extent, from[1] + dy * extent];
      if (extent < Number.MAX_SAFE_INTEGER - 2 && end.every(Number.isSafeInteger)) return end;
      // Include the last occupied square. The exclusive endpoint may be
      // one step outside the playable range (±2^53 is exactly representable).
      const limit = BigInt(Number.MAX_SAFE_INTEGER);
      let steps = Number.isFinite(maxDistance) ? BigInt(maxDistance) + 1n : 2n * limit + 1n;
      for (const [origin, delta, min, max] of [[from[0],dx,minX,maxX],[from[1],dy,minY,maxY]]) {
        if (!delta) continue;
        const edge = delta > 0 ? Math.min(Number.MAX_SAFE_INTEGER,max) : Math.max(Number.MIN_SAFE_INTEGER,min);
        const span = (BigInt(edge) - BigInt(origin)) * BigInt(delta) + 1n;
        if (span < steps) steps = span > 0n ? span : 1n;
      }
      return from.map((n,i) => Number(BigInt(n) + BigInt(i ? dy : dx) * steps));
    };
    const search=(dx,dy,options)=>{
      const query=Number.isFinite(maxDistance) ? this.store.firstOccupiedOnSegment
        : this.store.firstOccupiedOnRay ?? this.store.firstOccupiedOnSegment;
      const read=end=>query.call(this.store,from,end,this.removed,this.dynamic,options);
      // The first blocker inside the construction also blocks any farther
      // exterior piece. In a crowded pocket, defer inspecting thousands of
      // remote dynamic squares until a ray actually leaves the drawing.
      if(!bounds&&this.dynamic.size>=128&&!Number.isFinite(maxDistance)&&this.store.manifest.bounds){
        const inner=rayEnd(dx,dy,this.store.manifest.bounds);
        return Promise.resolve(read(inner)).then(hit=>{
          if(hit||this.positionVersion!==version)return hit;
          const end=rayEnd(dx,dy);
          return inner[0]===end[0]&&inner[1]===end[1]?null:read(end);
        });
      }
      return read(rayEnd(dx,dy));
    };
    return Promise.all(directions.map(async ([dx, dy]) => {
      const cacheKey = `${from[0]},${from[1]}:${dx},${dy}`;
      const cached = this.rayCache.get(cacheKey);
      const pendingKey=`${version}:${cacheKey}`;
      let blocker;
      if(cached)blocker=cached.blocker;
      else if(background || Number.isFinite(maxDistance)) {
        blocker=await search(dx,dy,{checkpoint});
        check();
        // A found nearest blocker is globally valid. An empty short segment
        // is NOT proof that the entire ray is empty (including for legality).
        if(version===this.positionVersion && (blocker || !Number.isFinite(maxDistance)))
          this.rayCache.set(cacheKey,{blocker,from:[...from],direction:[dx,dy]});
      }
      else {
        if(!this.rayPending.has(pendingKey)) {
          this.rayPending.set(pendingKey,Promise.resolve(search(dx,dy)));
        }
        try {blocker=await this.rayPending.get(pendingKey);}
        finally {this.rayPending.delete(pendingKey);}
        if(version===this.positionVersion)this.rayCache.set(cacheKey,{blocker,from:[...from],direction:[dx,dy]});
      }
      const friendly = blocker && colorOf(blocker.piece) === colorOf(movingPiece);
      return { dx, dy, distance: Math.min(maxDistance,blocker ? blocker.distance - (friendly ? 1 : 0) : Infinity),
        blockerSquare: blocker && blocker.distance<=maxDistance+1 ? [blocker.x,blocker.y] : null,
        capture: Boolean(blocker && !friendly && blocker.distance<=maxDistance && (!captureType||blocker.piece===captureType)),
        infinite: !blocker && !Number.isFinite(maxDistance) };
    }));
  }

  applySparseMove(from, to, piece, captured) {
    this.undoCheckpoint=undefined;
    this.#movePiece(from,to,piece,captured);
  }

  #movePiece(from, to, piece, captured) {
    this.#moving=true;
    try { updateOccupancy(this.removed,this.dynamic,keyOf(...from),keyOf(...to),piece,captured); }
    finally { this.#moving=false; }
    this.invalidateRays(from, to);
  }

  invalidateRays(from,to) {
    this.positionVersion++;
    // A changed square behind the first blocker cannot change this ray.
    // Origins and changed squares at/before the blocker must be recomputed.
    for(const [key,ray] of this.rayCache) {
      const affected=!ray.from || [from,to].some(point=>{
        const dx=point[0]-ray.from[0],dy=point[1]-ray.from[1];
        const distance=ray.direction[0] ? dx*ray.direction[0] : dy*ray.direction[1];
        return distance>=0 && dx===distance*ray.direction[0] && dy===distance*ray.direction[1]
          && (!ray.blocker || distance<=ray.blocker.distance);
      });
      if(affected)this.rayCache.delete(key);
    }
  }

  async legalMovesInBounds(from, bounds, { analysis = false } = {}) {
    if(bounds.minX<Number.MIN_SAFE_INTEGER || bounds.minY<Number.MIN_SAFE_INTEGER
      || bounds.maxX>Number.MAX_SAFE_INTEGER || bounds.maxY>Number.MAX_SAFE_INTEGER) {
      bounds={minX:Math.max(Number.MIN_SAFE_INTEGER,bounds.minX),minY:Math.max(Number.MIN_SAFE_INTEGER,bounds.minY),
        maxX:Math.min(Number.MAX_SAFE_INTEGER,bounds.maxX),maxY:Math.min(Number.MAX_SAFE_INTEGER,bounds.maxY)};
      if(bounds.minX>bounds.maxX || bounds.minY>bounds.maxY)return [];
    }
    const piece = await this.pieceAt(...from);
    const movingColor = colorOf(piece);
    if (!piece || (!analysis && (this.outcome || movingColor !== this.turn))) return [];
    const occupancy = new Map();
    let hasVisibleIndex = Boolean(this.store.visiblePieces);
    if (hasVisibleIndex) {
      const visible = await piecesInBounds(this.store, bounds, this.removed, this.dynamic);
      for (const [x, y, occupant] of visible.pieces) occupancy.set(keyOf(x, y), occupant);
      hasVisibleIndex=!visible.truncated;
    } else await this.store.ensureBounds?.(bounds);
    const inside = (x, y) => x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY;
    const occupantAt = async (x, y) => hasVisibleIndex
      ? (occupancy.get(keyOf(x, y)) ?? null) : this.pieceAt(x, y);
    const candidates = [];
    const add = async (x, y) => {
      if (!inside(x, y)) return false;
      const target = await occupantAt(x, y);
      if (target && colorOf(target) === movingColor) return false;
      candidates.push({ x, y, capture: Boolean(target) });
      return !target;
    };

    const [x, y] = from;
    const kind = kindOf(piece);
    if (["bishop", "rook", "queen"].includes(kind)) {
      const directions = kind === "bishop" ? [[1,1],[1,-1],[-1,1],[-1,-1]]
        : kind === "rook" ? [[1,0],[-1,0],[0,1],[0,-1]]
          : [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
      for (const direction of directions) {
        const [dx,dy]=direction;
        // Intersect this ray with the viewport, even when its origin is far
        // offscreen. Check the unseen prefix using the normal sparse legality
        // query before scanning the short visible segment.
        const window=clipBoardRay(from,direction,bounds);
        if(!window)continue;
        const [startX,startY,last]=window;
        if((startX!==x+dx || startY!==y+dy) && !await this.validatePattern(piece,from,[startX,startY],null))continue;
        for (let distance = 0; distance<=last; distance += 1) {
          const nx = startX + dx * distance;
          const ny = startY + dy * distance;
          if (!await add(nx, ny)) break;
        }
      }
    } else if (kind === "knight") {
      for (const [dx, dy] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]) await add(x + dx, y + dy);
    } else if (kind === "king") {
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) await add(x + dx, y + dy);
    } else if (kind === "pawn") {
      const direction = colorOf(piece) === "W" ? 1 : -1;
      const one = await occupantAt(x, y + direction);
      if (!one && inside(x, y + direction)) candidates.push({ x, y: y + direction, capture: false });
      for (const dx of [-1, 1]) {
        const target = await occupantAt(x + dx, y + direction);
        if (target && colorOf(target) !== movingColor && inside(x + dx, y + direction)) {
          candidates.push({ x: x + dx, y: y + direction, capture: true });
        }
      }
    }

    return candidates;
  }

  async move(from, to, {isCurrent = () => true} = {}) {
    this.cancelVisualRays();
    const version = this.positionVersion;
    if (!isCurrent()) return {ok:false,cancelled:true,message:"Move request cancelled."};
    if (!isSquare(from) || !isSquare(to)) return { ok: false, message: "Move coordinates must be exact integers." };
    from = [...from]; to = [...to];
    if (this.outcome) {
      const message = this.outcome.reason === "king-capture"
        ? `The game is over: ${this.outcome.winner === "W" ? "White" : "Black"} captured the king.`
        : "The game is already drawn by the 50-move rule.";
      return { ok: false, gameOver: true, message };
    }
    const piece = await this.pieceAt(...from);
    if (!piece) return { ok: false, message: "There is no piece on that square." };
    if (colorOf(piece) !== this.turn) return { ok: false, message: `${this.turn === "W" ? "White" : "Black"} is to move.` };
    if (from[0] === to[0] && from[1] === to[1]) return { ok: false, message: "Choose a different destination." };
    const captured = await this.pieceAt(...to);
    if (captured && colorOf(captured) === this.turn) return { ok: false, message: "That square contains a friendly piece." };
    if (!await this.validatePattern(piece, from, to, captured)) return { ok: false, message: "That piece cannot move there." };
    if (version !== this.positionVersion) return { ok: false, message: "The position changed while this move was being checked. Try again." };
    if (!isCurrent()) return {ok:false,cancelled:true,message:"Move request cancelled."};

    return this.commitMove(from,to,piece,captured);
  }

  // Playback-only fast path: trust authored actor/capture metadata, never query
  // occupancy or scan a move's path. Manual moves always use move() above.
  recordedMove(from,to,piece,captured=null) {
    this.cancelVisualRays();
    if(this.outcome)return {ok:false,gameOver:true,message:"The game has already ended."};
    if(!isSquare(from) || !isSquare(to))
      return {ok:false,message:"Recorded coordinates must be exact integers."};
    if(!["pawn","knight","bishop","rook","queen","king"].includes(kindOf(piece)) || colorOf(piece)!==this.turn)
      return {ok:false,message:"The recorded actor does not match the side to move."};
    if(from[0]===to[0] && from[1]===to[1])return {ok:false,message:"Choose a different destination."};
    if(captured && colorOf(captured)===this.turn)return {ok:false,message:"A recorded move cannot capture a friendly piece."};
    // Single-square pawns are essential to the construction even in fast mode.
    if(kindOf(piece)==="pawn" && (to[1]-from[1] !== (this.turn==="W"?1:-1)
      || Math.abs(to[0]-from[0]) !== (captured?1:0)))return {ok:false,message:"Pawns must advance one square."};
    return this.commitMove([...from],[...to],piece,captured);
  }

  commitMove(from,to,piece,captured) {
    const move = historicalMove(this,from,to,piece,captured);
    this.#movePiece(from,to,piece,captured);
    this.halfmoves = kindOf(piece) === "pawn" || captured ? 0 : this.halfmoves + 1;
    const movingColor = this.turn;
    this.history.push(move);
    this.turn = other(this.turn);
    if (kindOf(captured) === "king") {
      this.outcome = { result: "win", winner: movingColor, reason: "king-capture" };
    } else if (this.store.manifest.fiftyMoveRule === true && this.halfmoves >= 100) {
      this.outcome = { result: "draw", reason: "fifty-move" };
    }
    if (this.outcome?.reason === "king-capture") {
      return { ok: true, win: true, winner: movingColor, gameOver: true,
        message: `${movingColor === "W" ? "White" : "Black"} wins by king capture.` };
    }
    if (this.outcome?.reason === "fifty-move") {
      return { ok: true, draw: true, gameOver: true, message: "Draw by the 50-move rule (100 halfmoves without a pawn move or capture)." };
    }
    return { ok: true, draw: false, gameOver: false, message: captured ? "Piece captured." : "Move recorded." };
  }

  undo() {
    const move = this.history.pop();
    if (!move) { this.cancelVisualRays(); return false; }
    const saved=unopened(move);
    if(saved){
      // Reconstruct directly into new owned collections. Public Undo
      // boards remain editable and must still go through restore().
      const {removed,dynamic}=boardAtStep(saved,this.#edited);
      this.#changedBoard();
      this.#removed=removed;
      this.#dynamic=dynamic;
      this.turn=saved.turn;
      this.halfmoves=saved.halfmoves;
      this.outcome=saved.outcome;
    }else this.restore(readHistoricalPosition(move));
    return true;
  }

  reset() {
    this.undoCheckpoint=undefined;
    this.cancelVisualRays();
    this.positionVersion++;
    this.#removed = new VacatedSquares(null,this.#edited);
    this.#dynamic = new MovedPieces(null,this.#edited);
    this.history = [];
    this.restoredPlies=undefined;
    this.historyRestoreVersion=undefined;
    this.turn = "W";
    this.halfmoves = 0;
    this.outcome = null;
    this.rayCache.clear();
  }
}

export { colorOf, isSquare, kindOf };
