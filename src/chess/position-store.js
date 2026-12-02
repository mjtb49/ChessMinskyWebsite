import { readPlacementChunk } from "./placement-codec.js";
import { sameDiagonal } from "./board-geometry.js";

const keyOf = (x, y) => `${x},${y}`;
const floorDiv = (value, divisor) => Math.floor(value / divisor);

function rayRange(line, bounds) {
  const [, startX, startY, dx, dy, end] = line;
  return rayBoxRange([startX,startY], [dx,dy], 0, end,
    Math.ceil(bounds.minX), Math.ceil(bounds.minY), Math.floor(bounds.maxX), Math.floor(bounds.maxY));
}

function rayContains(line, x, y) {
  const [, startX, startY, dx, dy, end] = line;
  const offsetX = x - startX;
  const offsetY = y - startY;
  const distance = Math.max(Math.abs(offsetX), Math.abs(offsetY));
  return distance >= 0 && distance <= end && distance * dx === offsetX && distance * dy === offsetY;
}

function distanceOnRay(from, direction, x, y) {
  const offsetX = x - from[0];
  const offsetY = y - from[1];
  const distance = direction[0] === 0 ? offsetY * direction[1] : offsetX * direction[0];
  return distance >= 0 && from[0] + distance * direction[0] === x
    && from[1] + distance * direction[1] === y ? distance : null;
}

function signedDistanceOnLine(from, direction, x, y) {
  const [dx,dy] = direction;
  if (!dx) return x === from[0] ? (y - from[1]) * dy : null;
  const distance = (x - from[0]) * dx;
  if (!dy) return y === from[1] ? distance : null;
  if (Number.isSafeInteger(distance)) return from[1] + distance * dy === y ? distance : null;
  // The queried segment is at most MAX_SAFE_INTEGER steps long, but a
  // parallel pipe can extend beyond it. Check alignment before clipping.
  return Math.sign(y - from[1]) === Math.sign(distance) * dy && sameDiagonal(from, [x, y]) ? distance : null;
}

function lineIntersection(firstStart, firstDirection, secondStart, secondDirection) {
  const determinant = firstDirection[0] * secondDirection[1] - firstDirection[1] * secondDirection[0];
  if (determinant === 0) return null;
  const offsetX = secondStart[0] - firstStart[0];
  const offsetY = secondStart[1] - firstStart[1];
  if (Math.max(Math.abs(offsetX), Math.abs(offsetY)) > Number.MAX_SAFE_INTEGER / 2) {
    const x = BigInt(secondStart[0]) - BigInt(firstStart[0]);
    const y = BigInt(secondStart[1]) - BigInt(firstStart[1]);
    const cross = dir => x * BigInt(dir[1]) - y * BigInt(dir[0]);
    const a = cross(secondDirection), b = cross(firstDirection), det = BigInt(determinant);
    return a % det === 0n && b % det === 0n ? [Number(a / det), Number(b / det)] : null;
  }
  const firstDistance = (offsetX * secondDirection[1] - offsetY * secondDirection[0]) / determinant;
  const secondDistance = (offsetX * firstDirection[1] - offsetY * firstDirection[0]) / determinant;
  return Number.isInteger(firstDistance) && Number.isInteger(secondDistance)
    ? [firstDistance, secondDistance] : null;
}

function rayBoxRange(from, direction, low, high, minX, minY, maxX, maxY) {
  const [x,y]=from,[dx,dy]=direction;
  if(dx===0){if(x<minX||x>maxX)return null;}
  else if(dx>0){low=Math.max(low,minX-x);high=Math.min(high,maxX-x);}
  else {low=Math.max(low,x-maxX);high=Math.min(high,x-minX);}
  if(dy===0){if(y<minY||y>maxY)return null;}
  else if(dy>0){low=Math.max(low,minY-y);high=Math.min(high,maxY-y);}
  else {low=Math.max(low,y-maxY);high=Math.min(high,y-minY);}
  low = Math.ceil(low);
  high = Math.floor(high);
  return low <= high ? [low, high] : null;
}

// An offset pipe piece can begin beyond the supported coordinates and later
// enter the board. Trim its exact interval before storing Number coordinates.
function clippedPipeLocus(line, offsetX, offsetY, piece) {
  const limit=BigInt(Number.MAX_SAFE_INTEGER), direction=[line[3],line[4]];
  const original=[BigInt(line[1])+BigInt(offsetX),BigInt(line[2])+BigInt(offsetY)];
  let first=0n,last=BigInt(line[5]);
  for(let i=0;i<2;i++){
    const start=original[i],step=direction[i];
    if(!step){if(start < -limit || start > limit)return null; continue;}
    const low=step>0?-limit-start:start-limit,high=step>0?limit-start:start+limit;
    if(low>first)first=low;
    if(high<last)last=high;
  }
  if(first>last)return null;
  const start=original.map((n,i)=>Number(n+first*BigInt(direction[i])));
  const end=Number(last-first), anchors=line.slice();
  for(let i=0;i<2;i++)anchors[1+i]=Number(BigInt(line[1+i])+first*BigInt(direction[i]));
  return {start,direction,end,piece,line:anchors};
}

export class PositionStore {
  constructor(manifest, templates, baseUrl, chunks = null, { reuseTemplateIndexes = false } = {}) {
    this.manifest = manifest;
    this.templates = templates;
    this.baseUrl = baseUrl;
    this.chunks = chunks;
    this.chunkCache = new Map();
    this.chunkPromises = new Map();
    this.componentTrees = new WeakMap();
    this.lineIndex = new Map();
    this.staticSquares = new Map();
    this.sparseCoordinates = new Map();
    this.maxCachedChunks = 18;
    this.clock = 0;
    this.pinnedChunkKeys = new Set();
    this.linePieceLoci = new Map();
    this.chunkPieceLoci = new WeakMap();
    this.availableChunkKeys = Object.keys(this.manifest.chunks);
    // A pipe piece can lie across a chunk edge from its generating anchor.
    // Include every component that could mask that anchor.
    this.lineReach = 0;
    for (const line of manifest.lines ?? []) {
      const {width, height} = templates[line[0]];
      this.lineReach = Math.max(this.lineReach, line[6], line[7], width - 1 - line[6], height - 1 - line[7]);
    }
    for (const template of this.templates) {
      // Only the shared, immutable viewer catalog opts into retaining indexes across stores.
      if (reuseTemplateIndexes && Object.hasOwn(template, "pieceMap")) continue;
      // Most machine loads query a fraction of the catalog. Build the
      // occupancy index on first use, including for compact viewer templates.
      Object.defineProperty(template, "pieceMap", {
        configurable: true,
        enumerable: true,
        get() {
          const map = new Map();
          for (const [x, y, piece] of template.pieces) map.set(keyOf(x, y), piece);
          Object.defineProperty(template, "pieceMap", {value: map, writable: true, enumerable: true, configurable: true});
          return map;
        },
      });
    }
  }

  segmentChunkKeys(from, direction, distance) {
    const estimatedCrossings = Math.ceil(distance / this.manifest.chunkSize);
    if (estimatedCrossings > this.availableChunkKeys.length * 4) {
      const size = this.manifest.chunkSize;
      const pad = this.lineReach;
      return this.availableChunkKeys.filter((key) => {
        const [cx, cy] = key.split(",").map(Number);
        return rayBoxRange(from, direction, 1, distance - 1,
          cx * size - pad, cy * size - pad,
          (cx + 1) * size - 1 + this.manifest.maxComponentWidth + pad,
          (cy + 1) * size - 1 + this.manifest.maxComponentHeight + pad);
      });
    }
    const result = [];
    const seen = new Set();
    let travelled = 0;
    while (travelled <= distance) {
      const x = from[0] + travelled * direction[0];
      const y = from[1] + travelled * direction[1];
      const cx = floorDiv(x, this.manifest.chunkSize);
      const cy = floorDiv(y, this.manifest.chunkSize);
      const toXBoundary = direction[0] > 0 ? (cx + 1) * this.manifest.chunkSize - x
        : direction[0] < 0 ? x - cx * this.manifest.chunkSize + 1 : Infinity;
      const toYBoundary = direction[1] > 0 ? (cy + 1) * this.manifest.chunkSize - y
        : direction[1] < 0 ? y - cy * this.manifest.chunkSize + 1 : Infinity;
      const jump = Math.min(toXBoundary, toYBoundary);
      if (!Number.isFinite(jump) || jump <= 0) break;
      const last = Math.min(jump - 1, distance - travelled);
      const endX = x + last * direction[0], endY = y + last * direction[1];
      for (const key of this.originChunkKeys({
        minX: Math.min(x, endX), maxX: Math.max(x, endX), minY: Math.min(y, endY), maxY: Math.max(y, endY),
      })) {
        if (!seen.has(key)) { seen.add(key); result.push(key); }
      }
      travelled += jump;
    }
    return result;
  }

  pieceLociForLines(lines) {
    const result = [];
    for (const line of lines) {
      const cached = this.linePieceLoci.get(line);
      if (cached) {
        for (const locus of cached) result.push(locus);
        continue;
      }
      const template = this.templates[line[0]];
      const loci = [];
      for (const [pieceX, pieceY, piece] of template.pieces) {
        const offsetX=pieceX-line[6],offsetY=pieceY-line[7];
        const x=line[1]+offsetX,y=line[2]+offsetY;
        if(!Number.isSafeInteger(x)||!Number.isSafeInteger(y)||
          !Number.isSafeInteger(x+line[5]*line[3])||!Number.isSafeInteger(y+line[5]*line[4])){
          const clipped=clippedPipeLocus(line,offsetX,offsetY,piece);
          if(clipped)loci.push(clipped);
          continue;
        }
        loci.push({
          start: [x,y],
          direction: [line[3], line[4]], end: line[5], piece, line,
        });
      }
      this.linePieceLoci.set(line, loci);
      for (const locus of loci) result.push(locus);
    }
    return result;
  }

  segmentPieceLoci(from, to) {
    const lines = this.manifest.lines;
    if (lines.length < 256) return this.generatedPieceLoci ??= this.pieceLociForLines(lines);
    if (this.chunkKey(...from) !== this.chunkKey(...to)) {
      // Displaced pipe pieces can reach the ray even where the anchor
      // itself lies just outside the segment's rectangle.
      const pad = this.lineReach;
      const bounds = {
        minX: Math.min(from[0], to[0]) - pad, maxX: Math.max(from[0], to[0]) + pad,
        minY: Math.min(from[1], to[1]) - pad, maxY: Math.max(from[1], to[1]) + pad,
      };
      return this.pieceLociForLines(lines.filter(line => rayRange(line, bounds)));
    }
    // The short rays used by move selection usually stay in a single chunk.
    // Its line index includes displaced pipe pieces and retains manifest order.
    const indices = this.linesForBounds({minX:from[0], minY:from[1]});
    let nearby = this.chunkPieceLoci.get(indices);
    if (!nearby) {
      nearby = this.pieceLociForLines(indices.map(i => lines[i]));
      this.chunkPieceLoci.set(indices,nearby);
    }
    return nearby;
  }

  coordinatesOf(key) {
    let point = this.sparseCoordinates.get(key);
    if (!point) {
      point = key.split(",").map(Number);
      if (this.sparseCoordinates.size >= 8192) this.sparseCoordinates.clear();
      this.sparseCoordinates.set(key,point);
    }
    return point;
  }

  // Many small crossings and wall sections share an origin chunk. Prune
  // contiguous batches, preserving placement order when rectangles overlap.
  // Include the generating anchors of pipe pieces displaced from their lines.
  componentCandidates(groups, intersects) {
    const result=[];
    for(const group of groups){
      if(group.length<32){result.push(...group);continue;}
      let tree=this.componentTrees.get(group);
      if(!tree){
        const build=(start,end)=>{
          let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
          let children=null;
          if(end-start>12){
            const mid=(start+end)>>>1;
            children=[build(start,mid),build(mid,end)];
            for(const n of children){
              minX=Math.min(minX,n.minX);minY=Math.min(minY,n.minY);
              maxX=Math.max(maxX,n.maxX);maxY=Math.max(maxY,n.maxY);
            }
          }else for(let i=start;i<end;i++){
            const [,id,x,y]=group[i],t=this.templates[id];
            minX=Math.min(minX,x);minY=Math.min(minY,y);
            maxX=Math.max(maxX,x+(t.width-1));maxY=Math.max(maxY,y+(t.height-1));
          }
          return {start,end,minX,minY,maxX,maxY,children};
        };
        tree=build(0,group.length);this.componentTrees.set(group,tree);
      }
      const visit=n=>{
        if(!intersects(n))return;
        if(n.children){for(const child of n.children)visit(child);}
        else for(let i=n.start;i<n.end;i++)result.push(group[i]);
      };
      visit(tree);
    }
    return result;
  }

  nearbyComponents(groups, from, direction, distance) {
    const pad=this.lineReach;
    return this.componentCandidates(groups, n => rayBoxRange(from,direction,0,distance,
      n.minX-pad,n.minY-pad,n.maxX+pad,n.maxY+pad));
  }

  componentsInBounds(groups, bounds) {
    // A generated piece can fall in the viewport while its masked anchor
    // lies just outside. Preserve those placements and their precedence.
    const left=bounds.minX-this.lineReach, right=bounds.maxX+this.lineReach;
    const bottom=bounds.minY-this.lineReach, top=bounds.maxY+this.lineReach;
    const candidates=this.componentCandidates(groups, node => node.minX<=right && node.maxX>=left
      && node.minY<=top && node.maxY>=bottom);
    return candidates.filter(([,id,x,y]) => x<=right && y<=top
      && x+(this.templates[id].width-1)>=left && y+(this.templates[id].height-1)>=bottom);
  }

  async firstOccupiedOnSegment(from, to, removed = new Set(), dynamic = new Map(), {checkpoint=null} = {}) {
    if(checkpoint)await checkpoint();
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const distance = Math.max(Math.abs(dx), Math.abs(dy));
    const direction = [Math.sign(dx), Math.sign(dy)];
    if (distance <= 1) return null;
    // Both endpoints can be exact even when their displacement cannot be
    // represented by a Number. Search short, exact segments in travel order.
    // Their overlap includes the junction in the first open segment.
    if (distance > Number.MAX_SAFE_INTEGER) {
      const junction = from.map((n,i) => n + direction[i] * 2 ** 52);
      const pastJunction = junction.map((n,i) => n + direction[i]);
      const first = await this.firstOccupiedOnSegment(from, pastJunction, removed, dynamic, {checkpoint});
      if (first) return first;
      const next = await this.firstOccupiedOnSegment(junction, to, removed, dynamic, {checkpoint});
      return next && {...next, distance: Math.max(Math.abs(next.x - from[0]), Math.abs(next.y - from[1]))};
    }

    const quickDistance = Math.min(distance - 1, 8);
    for (let step = 1; step <= quickDistance; step += 1) {
      if(checkpoint)await checkpoint();
      const x = from[0] + step * direction[0];
      const y = from[1] + step * direction[1];
      const key = keyOf(x, y);
      if (dynamic.has(key)) return { x, y, piece: dynamic.get(key), distance: step };
      if (!removed.has(key)) {
        const piece = await this.staticPieceAt(x, y);
        if (piece) return { x, y, piece, distance: step };
      }
    }
    if (quickDistance === distance - 1) return null;

    let nearest = null;
    const consider = (x, y, piece) => {
      const candidateDistance = distanceOnRay(from, direction, x, y);
      if (candidateDistance === null || candidateDistance <= 0 || candidateDistance >= distance) return;
      const key = keyOf(x, y);
      if (removed.has(key) || dynamic.has(key)) return;
      if (!nearest || candidateDistance < nearest.distance) nearest = { x, y, piece, distance: candidateDistance };
    };

    for (const [key, piece] of dynamic) {
      const [x, y] = this.coordinatesOf(key);
      const candidateDistance = distanceOnRay(from, direction, x, y);
      if (candidateDistance !== null && candidateDistance > 0 && candidateDistance < distance
        && (!nearest || candidateDistance < nearest.distance)) nearest = { x, y, piece, distance: candidateDistance };
    }

    const keys = this.segmentChunkKeys(from, direction, distance);
    const componentGroups = await Promise.all(keys.map((key) => this.loadChunk(key)));
    const components = this.nearbyComponents(componentGroups,from,direction,distance);
    let scanned=0;
    for (const component of components) {
      if(checkpoint && scanned++%64===0)await checkpoint();
      const template = this.templates[component[1]];
      // Once a blocker is known, pieces behind it cannot change the answer.
      // Keep the original traversal/tie order, but do not expand distant walls.
      const range = rayBoxRange(from, direction, quickDistance + 1, Math.min(distance, nearest?.distance ?? distance) - 1,
        component[2], component[3], component[2] + (template.width - 1), component[3] + (template.height - 1));
      if (!range) continue;
      // A dense wall only needs one file, rank or diagonal. For a sparse
      // template spanning a long distance its occupied squares are cheaper.
      if (range[1] - range[0] + 1 > template.pieces.length) {
        for (const [x, y, piece] of template.pieces) {
          if(checkpoint && scanned++%128===0)await checkpoint();
          consider(component[2] + x, component[3] + y, piece);
        }
      } else {
        for (let step = range[0]; step <= range[1]; step++) {
          if(checkpoint && scanned++%128===0)await checkpoint();
          const x = from[0] + step * direction[0], y = from[1] + step * direction[1];
          const piece = template.pieceMap.get(keyOf(x - component[2], y - component[3]));
          if (piece) {
            consider(x, y, piece);
            if (nearest?.distance === step) break;
          }
        }
      }
    }

    for (const locus of this.segmentPieceLoci(from,to)) {
      if(checkpoint && scanned++%128===0)await checkpoint();
      const crossing = lineIntersection(from, direction, locus.start, locus.direction);
      if (crossing) {
        const [candidateDistance, lineDistance] = crossing;
        if (candidateDistance <= 0 || candidateDistance >= Math.min(distance,nearest?.distance??distance) || lineDistance < 0 || lineDistance > locus.end) continue;
        const anchorX = locus.line[1] + lineDistance * locus.direction[0];
        const anchorY = locus.line[2] + lineDistance * locus.direction[1];
        if (!this.componentContainsPoint(components, anchorX, anchorY)) {
          consider(from[0] + candidateDistance * direction[0], from[1] + candidateDistance * direction[1], locus.piece);
        }
        continue;
      }

      if (direction[0] * locus.direction[1] !== direction[1] * locus.direction[0]) continue;
      const locusStartDistance = signedDistanceOnLine(from, direction, ...locus.start);
      const locusEnd = [locus.start[0] + locus.end * locus.direction[0], locus.start[1] + locus.end * locus.direction[1]];
      const locusEndDistance = signedDistanceOnLine(from, direction, ...locusEnd);
      if (locusStartDistance === null || locusEndDistance === null) continue;
      let start = Math.max(1, Math.min(locusStartDistance, locusEndDistance));
      const end = Math.min(distance - 1, Math.max(locusStartDistance, locusEndDistance));
      while (start <= end && (!nearest || start < nearest.distance)) {
        if(checkpoint && scanned++%128===0)await checkpoint();
        const x = from[0] + start * direction[0];
        const y = from[1] + start * direction[1];
        const lineDistance = distanceOnRay(locus.start, locus.direction, x, y);
        if (lineDistance !== null) {
          const anchorX = locus.line[1] + lineDistance * locus.direction[0];
          const anchorY = locus.line[2] + lineDistance * locus.direction[1];
          const mask = this.componentAtPoint(components, anchorX, anchorY);
          if (mask) {
            // Every anchor up to this rectangle's exit is masked. Stepping
            // square by square here can stall a move across a long wall.
            const [,id,ox,oy] = mask, template = this.templates[id];
            const range = rayBoxRange([anchorX,anchorY],direction,0,end-start,
              ox,oy,ox+(template.width-1),oy+(template.height-1));
            start += range[1] + 1;
            continue;
          }
          if (!removed.has(keyOf(x,y))) {
            consider(x, y, locus.piece); break;
          }
        }
        start += 1;
      }
    }
    if(checkpoint)await checkpoint();
    this.evict(new Set(this.originChunkKeys({ minX: to[0] - 4, maxX: to[0] + 4, minY: to[1] - 4, maxY: to[1] + 4 })));
    return nearest;
  }

  async firstOccupiedOnRay(from, to, removed = new Set(), dynamic = new Map(), options = {}) {
    const distance=Math.max(Math.abs(to[0]-from[0]),Math.abs(to[1]-from[1]));
    const direction=[Math.sign(to[0]-from[0]),Math.sign(to[1]-from[1])];
    // Most gadget rays hit a nearby wall/pawn. Don't fetch every distant
    // crossed chunk merely to discover that the first blocker was local.
    let extent=Math.min(distance,32);
    while(extent>1) {
      const end=extent===distance ? to : from.map((n,i)=>n+extent*direction[i]);
      const blocker=await this.firstOccupiedOnSegment(from,end,removed,dynamic,options);
      if(blocker || extent===distance)return blocker;
      extent=Math.min(distance,extent*8);
    }
    return null;
  }

  chunkKey(x, y) {
    return `${floorDiv(x, this.manifest.chunkSize)},${floorDiv(y, this.manifest.chunkSize)}`;
  }

  async describe() {
    return this.manifest;
  }

  async componentsFor(bounds) {
    // Other simultaneous ray queries may evict these chunks before we
    // resume. Use the arrays returned for this request.
    const groups = await this.ensureBounds(bounds);
    return this.componentsInBounds(groups,bounds);
  }

  async pieceAt(x, y) {
    return this.staticPieceAt(x, y);
  }

  originChunkKeys(bounds) {
    const size = this.manifest.chunkSize;
    const minX = floorDiv(Math.max(Number.MIN_SAFE_INTEGER, bounds.minX - this.manifest.maxComponentWidth - this.lineReach), size);
    const maxX = floorDiv(Math.min(Number.MAX_SAFE_INTEGER, bounds.maxX + this.lineReach), size);
    const minY = floorDiv(Math.max(Number.MIN_SAFE_INTEGER, bounds.minY - this.manifest.maxComponentHeight - this.lineReach), size);
    const maxY = floorDiv(Math.min(Number.MAX_SAFE_INTEGER, bounds.maxY + this.lineReach), size);
    // Very wide or tall selections may contain far more empty chunks than
    // the full manifest has entries. Keep the same x/y draw order.
    if ((maxX - minX + 1) * (maxY - minY + 1) > Math.max(64, this.availableChunkKeys.length * 4)) {
      this.sortedChunkOrigins ??= this.availableChunkKeys.map(key => [...key.split(",").map(Number), key])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      return this.sortedChunkOrigins.filter(([x,y]) => x >= minX && x <= maxX && y >= minY && y <= maxY)
        .map(([, , key]) => key);
    }
    const keys = [];
    for (let cx = minX; cx <= maxX; cx += 1) {
      for (let cy = minY; cy <= maxY; cy += 1) {
        const key = `${cx},${cy}`;
        if (this.manifest.chunks[key]) keys.push(key);
      }
    }
    return keys;
  }

  pinBounds(...boundsList) {
    this.pinnedChunkKeys = new Set(boundsList.flatMap((bounds) => bounds ? this.originChunkKeys(bounds) : []));
  }

  async loadChunk(key) {
    const cached = this.chunkCache.get(key);
    if (cached) {
      cached.used = ++this.clock;
      return cached.components;
    }
    if (this.chunkPromises.has(key)) return this.chunkPromises.get(key);
    const metadata = this.manifest.chunks[key];
    if (!metadata) return [];
    const promise = readPlacementChunk(this, key)
      .then((components) => {
        this.chunkPromises.delete(key);
        this.chunkCache.set(key, { components, used: ++this.clock });
        return components;
      }).catch((error) => {
        this.chunkPromises.delete(key);
        throw error;
      });
    this.chunkPromises.set(key, promise);
    return promise;
  }

  async ensureBounds(bounds) {
    const keys = this.originChunkKeys(bounds);
    const groups = await Promise.all(keys.map((key) => this.loadChunk(key)));
    this.evict(new Set(keys));
    return groups;
  }

  evict(protectedKeys = new Set()) {
    if (this.chunkCache.size <= this.maxCachedChunks) return;
    const retained = new Set([...this.pinnedChunkKeys, ...protectedKeys]);
    const candidates = [...this.chunkCache]
      .filter(([key]) => !retained.has(key))
      .sort((a, b) => a[1].used - b[1].used);
    while (this.chunkCache.size > this.maxCachedChunks && candidates.length) {
      this.chunkCache.delete(candidates.shift()[0]);
    }
  }

  loadedComponents(bounds) {
    const groups = [];
    for (const key of this.originChunkKeys(bounds)) {
      const cached = this.chunkCache.get(key);
      if (cached) groups.push(cached.components);
    }
    return this.componentsInBounds(groups,bounds);
  }

  componentContainsPoint(components, x, y) {
    return Boolean(this.componentAtPoint(components, x, y));
  }

  componentAtPoint(components, x, y) {
    for (const component of components) {
      const template = this.templates[component[1]];
      if (component[2] <= x && x <= component[2] + (template.width - 1)
        && component[3] <= y && y <= component[3] + (template.height - 1)) return component;
    }
    return null;
  }

  linesForBounds(bounds) {
    const cacheKey = `${floorDiv(bounds.minX, this.manifest.chunkSize)},${floorDiv(bounds.minY, this.manifest.chunkSize)}`;
    if (this.lineIndex.has(cacheKey)) return this.lineIndex.get(cacheKey);
    const chunkBounds = {
      minX: floorDiv(bounds.minX, this.manifest.chunkSize) * this.manifest.chunkSize - this.lineReach,
      maxX: (floorDiv(bounds.minX, this.manifest.chunkSize) + 1) * this.manifest.chunkSize - 1 + this.lineReach,
      minY: floorDiv(bounds.minY, this.manifest.chunkSize) * this.manifest.chunkSize - this.lineReach,
      maxY: (floorDiv(bounds.minY, this.manifest.chunkSize) + 1) * this.manifest.chunkSize - 1 + this.lineReach,
    };
    const indices = [];
    for (let index = 0; index < this.manifest.lines.length; index += 1) {
      if (rayRange(this.manifest.lines[index], chunkBounds)) indices.push(index);
    }
    if (this.lineIndex.size >= 8192) this.lineIndex.clear();
    this.lineIndex.set(cacheKey, indices);
    return indices;
  }

  visibleLineIndices(bounds) {
    const {lines,chunkSize:size} = this.manifest;
    if (!lines.length) return [];
    const left = floorDiv(bounds.minX,size), right = floorDiv(bounds.maxX,size);
    const bottom = floorDiv(bounds.minY,size), top = floorDiv(bounds.maxY,size);
    if ((right-left+1)*(top-bottom+1) <= Math.max(32,lines.length)) {
      const indices = new Set();
      for (let cx=left;cx<=right;cx++) for (let cy=bottom;cy<=top;cy++) {
        for (const id of this.linesForBounds({minX:cx*size,minY:cy*size})) indices.add(id);
      }
      return indices;
    }
    // On a large view, find the first visited chunk of each finite line
    // directly. Preserve x/y chunk traversal order and manifest tie order
    // even when the draw limit cuts through a group of overlapping lines.
    const pad = this.lineReach;
    const view = {minX:left*size-pad,maxX:(right+1)*size-1+pad,
      minY:bottom*size-pad,maxY:(top+1)*size-1+pad};
    const hits = [];
    for (const [id,line] of lines.entries()) {
      const range = rayRange(line,view);
      if (!range) continue;
      const [,x,y,dx,dy] = line;
      const firstX = x + dx * range[dx<0 ? 1 : 0];
      const cx = Math.max(left,floorDiv(firstX-pad,size));
      const column = rayRange(line,{...view,minX:cx*size-pad,maxX:(cx+1)*size-1+pad});
      if (!column) continue;
      const firstY = y + dy * column[dy<0 ? 1 : 0];
      hits.push({id,cx,cy:Math.max(bottom,floorDiv(firstY-pad,size))});
    }
    return hits.sort((a,b)=>a.cx-b.cx || a.cy-b.cy || a.id-b.id).map(hit=>hit.id);
  }

  async staticPieceAt(x, y) {
    // Sparse moves and Undo are applied by the game before consulting the
    // immutable construction. Empty original squares are just as reusable.
    const key = keyOf(x, y);
    const cached = this.staticSquares.get(key);
    if (cached !== undefined) return cached;
    const piece = await this.readStaticPiece(x, y);
    if (this.staticSquares.size >= 8192) this.staticSquares.clear();
    this.staticSquares.set(key, piece);
    return piece;
  }

  async readStaticPiece(x, y) {
    const bounds = { minX: x, maxX: x, minY: y, maxY: y };
    const components = this.nearbyComponents(await this.ensureBounds(bounds),[x,y],[0,0],0);
    for (const component of components) {
      const template = this.templates[component[1]];
      const localX = x - component[2], localY = y - component[3];
      if (localX < 0 || localY < 0 || localX >= template.width || localY >= template.height) continue;
      const piece = template.pieceMap.get(keyOf(localX, localY));
      if (piece) return piece;
    }
    for (const lineIndex of this.linesForBounds(bounds)) {
      const line = this.manifest.lines[lineIndex];
      const template = this.templates[line[0]];
      for (const [pieceX, pieceY, piece] of template.pieces) {
        const anchorX = x - (pieceX - line[6]);
        const anchorY = y - (pieceY - line[7]);
        if (rayContains(line, anchorX, anchorY)
          && !this.componentContainsPoint(components, anchorX, anchorY)) return piece;
      }
    }
    return null;
  }

  visiblePieces(bounds, removed = new Set(), dynamic = new Map(), limit = 220000, components = this.loadedComponents(bounds)) {
    const result = [];
    const hasOverrides = removed.size > 0 || dynamic.size > 0;
    const overridden = (x, y) => {
      const key = keyOf(x, y);
      return removed.has(key) || dynamic.has(key);
    };
    // Joined transition components share boundary pawns. Remember only those
    // visible boundary squares, leaving lazy pipe expansion and draw limits intact.
    const boundaryPawns = new Set();
    // Moved/restored pieces must not disappear behind a dense static draw limit.
    for (const [key,piece] of dynamic) {
      const [x,y]=this.coordinatesOf(key);
      if(x>=bounds.minX && x<=bounds.maxX && y>=bounds.minY && y<=bounds.maxY)result.push([x,y,piece]);
      if(result.length>=limit)return {pieces:result,truncated:true};
    }
    for (const component of components) {
      const template = this.templates[component[1]];
      if (component[2] > bounds.maxX || component[2] + template.width < bounds.minX
        || component[3] > bounds.maxY || component[3] + template.height < bounds.minY) continue;
      for (const [pieceX, pieceY, piece] of template.pieces) {
        const x = component[2] + pieceX;
        const y = component[3] + pieceY;
        if (x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY
          && !(hasOverrides && overridden(x, y))) {
          if ((piece === "pawnsW" || piece === "pawnsB")
            && (pieceX === 0 || pieceX === template.width - 1 || pieceY === 0 || pieceY === template.height - 1)) {
            const key = keyOf(x, y);
            if (boundaryPawns.has(key)) continue;
            boundaryPawns.add(key);
          }
          result.push([x, y, piece]);
        }
        if (result.length >= limit) return { pieces: result, truncated: true };
      }
    }

    for (const index of this.visibleLineIndices(bounds)) {
      const line = this.manifest.lines[index];
      const template = this.templates[line[0]];
      const expanded = {
        minX: bounds.minX - template.width,
        maxX: bounds.maxX + template.width,
        minY: bounds.minY - template.height,
        maxY: bounds.maxY + template.height,
      };
      const range = rayRange(line, expanded);
      if (!range) continue;
      // A fixed component masks every pipe anchor inside its footprint. Find
      // those runs once per visible line instead of testing every anchor.
      const maskedRuns = [];
      for (const [, id, x, y] of components) {
        const fixed = this.templates[id];
        const run = rayRange(line, {
          minX: x, maxX: x + (fixed.width - 1), minY: y, maxY: y + (fixed.height - 1),
        });
        if (run && run[0] <= range[1] && run[1] >= range[0]) maskedRuns.push(run);
      }
      maskedRuns.sort((a, b) => a[0] - b[0]);
      let nextRun = 0;
      for (let distance = range[0]; distance <= range[1]; distance += 1) {
        while (nextRun < maskedRuns.length && maskedRuns[nextRun][1] < distance) nextRun += 1;
        if (nextRun < maskedRuns.length && maskedRuns[nextRun][0] <= distance) {
          distance = maskedRuns[nextRun][1];
          nextRun += 1;
          continue;
        }
        const anchorX = line[1] + distance * line[3];
        const anchorY = line[2] + distance * line[4];
        for (const [pieceX, pieceY, piece] of template.pieces) {
          const x = anchorX + (pieceX - line[6]);
          const y = anchorY + (pieceY - line[7]);
          if (x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY
            && !(hasOverrides && overridden(x, y))) result.push([x, y, piece]);
          if (result.length >= limit) return { pieces: result, truncated: true };
        }
      }
    }
    return { pieces: result, truncated: false };
  }
}

// Analysis must use the chunks it requested even if another asynchronous
// viewport or strategy query evicts them. Rendering can use the pinned view.
export async function piecesInBounds(store, bounds, removed, dynamic, limit) {
  const components = store.componentsFor ? await store.componentsFor(bounds)
    : (await store.ensureBounds?.(bounds))?.flat();
  return store.visiblePieces(bounds, removed, dynamic, limit, components);
}

export { keyOf, rayRange };
