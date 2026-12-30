import { readPlacementChunk } from "./placement-codec.js";
import { firstAtLeast, sameDiagonal } from "./board-geometry.js";
import { editKeysOnLine } from "./sparse-lines.js";

const keyOf = (x, y) => `${x},${y}`;
const floorDiv = (value, divisor) => Math.floor(value / divisor);

// In a dense view it is cheaper to mark edits once than to build a
// string key for every piece. Delay the scan until we see enough pieces
// to justify it. Only the leading entries of the result are moved pieces.
function visibleEdits(store, bounds, removed, dynamic, pieces, limit) {
  const moved = pieces.length;
  if (!removed.size && !moved) return null;
  const direct = (x, y) => {
    const key = keyOf(x, y);
    return removed.has(key) || dynamic.has(key);
  };
  const x = Math.ceil(bounds.minX), y = Math.ceil(bounds.minY);
  const width = Math.floor(bounds.maxX) - x + 1, height = Math.floor(bounds.maxY) - y + 1;
  let mask, remaining = Math.max(256, removed.size + moved);
  if (remaining >= limit || width * height > 524288) return direct;
  return (u, v) => {
    if (--remaining > 0) return direct(u, v);
    if (!mask) {
      mask = new Uint8Array(width * height);
      for (const key of removed) {
        const [a, b] = store.coordinatesOf(key);
        if (a >= x && a <= bounds.maxX && b >= y && b <= bounds.maxY && keyOf(a, b) === key)
          mask[(b - y) * width + (a - x)] = 1;
      }
      for (let i = 0; i < moved; i++) {
        const [a, b] = pieces[i];
        if (dynamic.has(keyOf(a, b))) mask[(b - y) * width + (a - x)] = 1;
      }
    }
    return mask[(v - y) * width + (u - x)];
  };
}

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

export function rayBoxRange(from, direction, low, high, minX, minY, maxX, maxY) {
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

// On each rank, file or diagonal, keep the finite anchor intervals in order
// of their start. Prefix maxima let a query skip intervals ending before it,
// even when several longer pipes overlap the short ones.
function pipeAxis(axis, x, y) {
  return axis === 0 ? x : axis === 1 ? y : axis === 2 ? x-y : x+y;
}

function indexPipeLines(lines, ids=lines.keys()) {
  const maps=[new Map(),new Map(),new Map(),new Map()];
  for (const id of ids) {
    const line=lines[id];
    const [,x,y,dx,dy,length]=line;
    const axis=dx===0 ? 0 : dy===0 ? 1 : dx===dy ? 2 : 3;
    const key=pipeAxis(axis,x,y);
    let segments=maps[axis].get(key);
    if (!segments) maps[axis].set(key,segments=[]);
    const start=axis===0 ? y : x;
    const end=start+length*(axis===0 ? dy : dx);
    segments.push({start:Math.min(start,end),end:Math.max(start,end),id});
  }
  return maps.map(map=>Array.from(map,([key,segments])=>{
    segments.sort((a,b)=>a.start-b.start);
    let maxEnd=-Infinity;
    for (const segment of segments) segment.maxEnd=maxEnd=Math.max(maxEnd,segment.end);
    return {key,segments};
  }).sort((a,b)=>a.key-b.key));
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
    this.occupiedComponentTrees = new WeakMap();
    this.templatePieceBounds = [];
    this.pipeMasks = new Map();
    this.maskRuns = new WeakMap();
    this.longSegments = new Map();
    this.segmentVacancies = 0;
    this.lineIndex = new Map();
    this.staticSquares = new Map();
    this.pointAreas = new Map();
    this.sparseCoordinates = new Map();
    this.maxCachedChunks = 18;
    this.clock = 0;
    this.pinnedChunkKeys = new Set();
    this.linePieceLoci = new Map();
    this.chunkPipeAxes = new WeakMap();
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
    const indices=this.pipeLinesNear(from,to);
    return this.pieceLociForLines(indices.map(id=>lines[id]));
  }

  pipeLinesNear(from,to,area=false) {
    // Most moves stay within one placement chunk. Index its relevant pipes
    // on demand so the first local lookup does not prepare a whole machine.
    let axes=this.pipeAxes;
    if (!axes && this.chunkKey(...from)===this.chunkKey(...to)) {
      const ids=this.linesForBounds({minX:from[0],minY:from[1]});
      if (ids.length<=1) return ids;
      axes=this.chunkPipeAxes.get(ids);
      if (!axes) {
        axes=indexPipeLines(this.manifest.lines,ids);
        this.chunkPipeAxes.set(ids,axes);
      }
    }
    axes ??= this.pipeAxes ??= indexPipeLines(this.manifest.lines);
    const hits=[],pad=this.lineReach;
    for (const [axis,rows] of axes.entries()) {
      const a=area&&axis===2 ? from[0]-to[1] : pipeAxis(axis,...from);
      const b=area&&axis===2 ? to[0]-from[1] : pipeAxis(axis,...to);
      // Displacing a piece in both coordinates can change its diagonal by
      // twice the template reach. Above the exact integer range, widen the
      // broad-phase bounds for rounding before the exact ray intersection.
      const margin=(axis<2 ? pad : 2*pad)+
        (!Number.isSafeInteger(a)||!Number.isSafeInteger(b) ? 4 : 0);
      const low=Math.min(a,b)-margin,high=Math.max(a,b)+margin;
      const dim=axis===0 ? 1 : 0;
      const start=Math.min(from[dim],to[dim])-pad,end=Math.max(from[dim],to[dim])+pad;
      for (let i=firstAtLeast(rows,"key",low);i<rows.length && rows[i].key<=high;i++) {
        const segments=rows[i].segments;
        for (let j=firstAtLeast(segments,"maxEnd",start);j<segments.length && segments[j].start<=end;j++) {
          if (segments[j].end>=start) hits.push(segments[j].id);
        }
      }
    }
    return hits.sort((a,b)=>a-b);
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

  templateOccupiedBounds(id) {
    let bounds=this.templatePieceBounds[id];
    if (!bounds) {
      bounds={left:Infinity,right:-Infinity,bottom:Infinity,top:-Infinity};
      for (const [u,v] of this.templates[id].pieces) {
        bounds.left=Math.min(bounds.left,u);bounds.right=Math.max(bounds.right,u);
        bounds.bottom=Math.min(bounds.bottom,v);bounds.top=Math.max(bounds.top,v);
      }
      this.templatePieceBounds[id]=bounds;
    }
    return bounds;
  }

  // Many small crossings and wall sections share an origin chunk. Prune
  // contiguous batches, preserving placement order when rectangles overlap.
  // Include the generating anchors of pipe pieces displaced from their lines.
  componentCandidates(groups, intersects, occupiedOnly=false, ray=null) {
    const trees=occupiedOnly ? this.occupiedComponentTrees : this.componentTrees;
    const result=[];
    for(const group of groups){
      if(group.length<32){result.push(...group);continue;}
      const records=group.records??group;
      let tree=trees.get(group);
      if(!tree){
        const build=(start,end)=>{
          let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
          let minSum=Infinity,maxSum=-Infinity,minDifference=Infinity,maxDifference=-Infinity;
          let children=null;
          if(end-start>12){
            const mid=(start+end)>>>1;
            children=[build(start,mid),build(mid,end)];
            for(const n of children){
              minX=Math.min(minX,n.minX);minY=Math.min(minY,n.minY);
              maxX=Math.max(maxX,n.maxX);maxY=Math.max(maxY,n.maxY);
              minSum=Math.min(minSum,n.minSum);maxSum=Math.max(maxSum,n.maxSum);
              minDifference=Math.min(minDifference,n.minDifference);maxDifference=Math.max(maxDifference,n.maxDifference);
            }
          }else for(let i=start;i<end;i++){
            const [,id,x,y,count,dx,dy]=records[i],t=this.templates[id];
            let left=x,bottom=y,right=x+(t.width-1),top=y+(t.height-1);
            if (occupiedOnly) {
              const bounds=this.templateOccupiedBounds(id);
              left=x+bounds.left;right=x+bounds.right;bottom=y+bounds.bottom;top=y+bounds.top;
            }
            if(group.records && count){
              const u=(count-1)*dx,v=(count-1)*dy;
              if(u<0)left+=u;else right+=u;
              if(v<0)bottom+=v;else top+=v;
            }
            minX=Math.min(minX,left);minY=Math.min(minY,bottom);
            maxX=Math.max(maxX,right);maxY=Math.max(maxY,top);
            minSum=Math.min(minSum,left+bottom);maxSum=Math.max(maxSum,right+top);
            minDifference=Math.min(minDifference,left-top);maxDifference=Math.max(maxDifference,right-bottom);
          }
          return {start,end,minX,minY,maxX,maxY,minSum,maxSum,minDifference,maxDifference,children};
        };
        tree=build(0,records.length);trees.set(group,tree);
      }
      const visit=n=>{
        if(!intersects(n))return;
        if(n.children){for(const child of n.children)visit(child);}
        else for(let i=n.start;i<n.end;i++){
          const record=records[i];
          if(!group.records || record.length===4){result.push(record);continue;}
          const id=record[1],t=this.templates[id];
          const box=occupiedOnly?this.templateOccupiedBounds(id):{left:0,right:t.width-1,bottom:0,top:t.height-1};
          group.collect(record,box,intersects,result,ray);
        }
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

    const segmentKey=distance>=32 ? keyOf(...from)+">"+keyOf(...direction) : null;
    const saved=segmentKey&&this.longSegments.get(segmentKey);
    const cached=saved&&saved.absent.every(key=>removed.has(key))?saved:null;
    // A cached segment has already checked these first eight squares.
    // Remember any vacancy used here, even if a yield restores it before
    // the distant search. Live arrivals are still checked from step one.
    const quickDistance = Math.min(distance - 1, 8);
    let quickVacancies;
    if(!cached)for (let step = 1; step <= quickDistance; step += 1) {
      if(checkpoint)await checkpoint();
      const x = from[0] + step * direction[0];
      const y = from[1] + step * direction[1];
      const key = keyOf(x, y);
      if (dynamic.has(key)) return { x, y, piece: dynamic.get(key), distance: step };
      if (removed.has(key)) {
        if(segmentKey)(quickVacancies??=[]).push(key);
      } else {
        const known=this.staticSquares.get(key);
        const piece=known===undefined?await this.staticPieceAt(x,y):known;
        if (piece) return { x, y, piece, distance: step };
      }
    }
    if (quickDistance === distance - 1) return null;

    // A verified, still occupied wall also limits the search for new
    // arrivals. A longer query on the same ray often ends at that wall
    // too. Keep the open endpoint and the first unknown square distinct.
    const fixed=cached?.fixed;
    const blocker=fixed&&!removed.has(keyOf(fixed.x,fixed.y))?fixed:null;
    const liveLimit=blocker&&blocker.distance<distance?blocker.distance+1:distance;

    // Find the first live edit in travel order. This bounds all fixed
    // queries, including downloads. Spare a short ray the cost of scanning
    // every piece that has moved elsewhere on a long replay.
    let nearest=null;
    const arrivals=liveLimit>64?editKeysOnLine(dynamic,from,direction):null;
    if(liveLimit<=4096 && liveLimit<=(arrivals?.length??dynamic.size)){
      for(let n=cached?1:quickDistance+1;n<liveLimit;n++){
        const x=from[0]+n*direction[0],y=from[1]+n*direction[1],key=keyOf(x,y);
        if(dynamic.has(key)){nearest={x,y,piece:dynamic.get(key),distance:n};break;}
      }
    }else for(const key of arrivals??dynamic.keys()){
      if(arrivals&&!dynamic.has(key))continue;
      const [x,y]=this.coordinatesOf(key);
      const n=distanceOnRay(from,direction,x,y);
      if(n>0 && n<liveLimit && (!nearest||n<nearest.distance))nearest={x,y,piece:dynamic.get(key),distance:n};
    }
    const fixedDistance=nearest?.distance??distance;
    if(cached){
      // Additional removals cannot add a fixed blocker. The checked
      // prefix is still empty if its old vacancies are still vacant in
      // the original construction. A new dynamic arrival takes precedence
      // even on the first occupied square. Never infer anything beyond a
      // previous blocker that has since moved away.
      if(fixedDistance<=cached.through)return nearest;
      if(blocker)return {...blocker};
    }

    // A cooperative checkpoint or chunk load may yield to a move or
    // Undo. Keep the removals used by the search and its cache together.
    const absent=segmentKey?new Set(quickVacancies):removed;
    const vacancies=segmentKey&&fixedDistance>64?editKeysOnLine(removed,from,direction):null;
    if(segmentKey && fixedDistance<=4096 && fixedDistance<=(vacancies?.length??removed.size)){
      for(let n=1;n<fixedDistance;n++){
        const key=keyOf(from[0]+n*direction[0],from[1]+n*direction[1]);
        if(removed.has(key))absent.add(key);
      }
    }else if(segmentKey)for(const key of vacancies??removed){
      if(vacancies&&!removed.has(key))continue;
      const n=distanceOnRay(from,direction,...this.coordinatesOf(key));
      if(n>0 && n<fixedDistance)absent.add(key);
    }
    const consider = (x, y, piece) => {
      const n = distanceOnRay(from, direction, x, y);
      if(n>0 && n<distance && (!nearest||n<nearest.distance) && !absent.has(keyOf(x,y)))
        nearest={x,y,piece,distance:n};
    };
    if(segmentKey && this.indexedBlocker && !this.chunks){
      const fixed=this.indexedBlocker(from,direction,fixedDistance,absent);
      if(fixed!==undefined)return fixed??nearest;
    }
    let keys = this.segmentChunkKeys(from, direction, fixedDistance);
    // The index prunes downloads. A ray confined to the opening or already
    // resident chunks can go straight to their exact geometry.
    if (!this.chunks && this.manifest.rayChunkIndex && keys.length>1 &&
        keys.some(key=>!this.chunkCache.has(key)&&!this.manifest.openingPlacements?.[key])) {
      const {publishedRayChunkKeys}=await import("./published-ray-chunks.js");
      const end=nearest ? [nearest.x,nearest.y] : to;
      const withPipes=this.manifest.lines.length<256 ? this.manifest.lines.length>0 : this.pipeLinesNear(from,end).length>0;
      keys=await publishedRayChunkKeys(this,keys,from,direction,fixedDistance,withPipes,rayBoxRange);
    }
    // At a construction join, several origin chunks can supply a piece on
    // the same square. Use the same x/y precedence as point lookup, even
    // when the moving piece approaches the join from the opposite side.
    keys.sort((a,b)=>{
      const [x,y]=this.coordinatesOf(a),[u,v]=this.coordinatesOf(b);
      return x-u || y-v;
    });
    // A point lookup or loading the ray index can outlive a visual request.
    // Stop before launching a batch of distant chunk downloads.
    if(checkpoint)await checkpoint();
    const componentGroups = await Promise.all(keys.map((key) => this.loadChunk(key,true)));
    const fewPlacements=componentGroups.reduce((count,group)=>count+group.length,0)<32;
    const difference=dx && dy && direction[0]===direction[1] ? from[0]-from[1] : null;
    const sum=dx && dy && direction[0]!==direction[1] ? from[0]+from[1] : null;
    const components=fewPlacements ? componentGroups.flat() : this.componentCandidates(componentGroups,n=>{
      // Repeated crossings often form a sloping band. Its file/rank box
      // includes diagonal rays which miss every rectangle in that band.
      if (difference!==null && (difference<n.minDifference || difference>n.maxDifference)) return false;
      if (sum!==null && (sum<n.minSum || sum>n.maxSum)) return false;
      return rayBoxRange(from,direction,quickDistance+1,fixedDistance-1,n.minX,n.minY,n.maxX,n.maxY);
    },true,{direction,limit:absent.size+2});
    // A long ray crosses many placement tiles. For a pipe intersection only
    // the rectangles at its anchor can mask it. Reuse the originating chunk
    // trees instead of walking the full ray's placements at every crossing.
    let groupsByKey;
    const maskAt=(x,y)=>{
      if (fewPlacements) return this.componentAtPoint(components,x,y);
      const key=keyOf(x,y);
      if (this.pipeMasks.has(key)) return this.pipeMasks.get(key);
      groupsByKey ??= new Map(keys.map((key,i)=>[key,componentGroups[i]]));
      const groups=[];
      for (const key of this.originChunkKeys({minX:x,maxX:x,minY:y,maxY:y})) {
        const group=groupsByKey.get(key);
        if (group) groups.push(group);
      }
      const nearby=this.componentCandidates(groups,n=>n.minX<=x && x<=n.maxX && n.minY<=y && y<=n.maxY,
        false,{masks:this.maskRuns});
      const mask=this.componentAtPoint(nearby,x,y);
      if (this.pipeMasks.size>=8192) this.pipeMasks.clear();
      this.pipeMasks.set(key,mask);
      return mask;
    };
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

    const last=nearest ? [nearest.x,nearest.y] : to;
    for (const locus of this.segmentPieceLoci(from,last)) {
      if(checkpoint && scanned++%128===0)await checkpoint();
      const crossing = lineIntersection(from, direction, locus.start, locus.direction);
      if (crossing) {
        const [candidateDistance, lineDistance] = crossing;
        if (candidateDistance <= 0 || candidateDistance >= Math.min(distance,nearest?.distance??distance) || lineDistance < 0 || lineDistance > locus.end) continue;
        const anchorX = locus.line[1] + lineDistance * locus.direction[0];
        const anchorY = locus.line[2] + lineDistance * locus.direction[1];
        if (!maskAt(anchorX,anchorY)) {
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
          const mask = maskAt(anchorX,anchorY);
          if (mask) {
            // Every anchor up to this rectangle's exit is masked. Stepping
            // square by square here can stall a move across a long wall.
            const [,id,ox,oy] = mask, template = this.templates[id];
            const range = rayBoxRange([anchorX,anchorY],direction,-Math.max(template.width,template.height),end-start,
              ox,oy,ox+(template.width-1),oy+(template.height-1));
            let skip=range[1]+1;
            // Contiguous repetitions mask a collinear pipe in one interval.
            // The interval along this exact ray can be shorter than the
            // template width, especially near a diagonal corner.
            const run=this.maskRuns.get(mask);
            if(run){
              const [id,,,,count,dx,dy]=run,[u,v]=direction,stride=Math.max(Math.abs(dx),Math.abs(dy));
              if(u*dy===v*dx && stride<=skip-range[0]){
                const index=mask[0]-id;
                const ahead=u*dx<0||v*dy<0?index:count-1-index;
                skip+=ahead*stride;
              }
            }
            start+=skip;
            continue;
          }
          if (!absent.has(keyOf(x,y))) {
            consider(x, y, locus.piece); break;
          }
        }
        start += 1;
      }
    }
    if(checkpoint)await checkpoint();
    this.evict(new Set(this.originChunkKeys({ minX: to[0] - 4, maxX: to[0] + 4, minY: to[1] - 4, maxY: to[1] + 4 })));
    if (segmentKey && absent.size<=4096) {
      // A late march can clear hundreds of pawns from the same rank.
      // Bound the total retained keys, so a few long passages can share
      // the space otherwise reserved for many short segments.
      this.segmentVacancies-=this.longSegments.get(segmentKey)?.absent.length??0;
      if (this.longSegments.size>=4096 || this.segmentVacancies+absent.size>4096*128) {
        this.longSegments.clear();
        this.segmentVacancies=0;
      }
      this.segmentVacancies+=absent.size;
      const through=nearest?.distance??distance;
      this.longSegments.set(segmentKey,{through,absent:[...absent],fixed:through<fixedDistance?{...nearest}:null});
    }
    return nearest;
  }

  async firstOccupiedOnRay(from, to, removed = new Set(), dynamic = new Map(), options = {}) {
    const distance=Math.max(Math.abs(to[0]-from[0]),Math.abs(to[1]-from[1]));
    const direction=[Math.sign(to[0]-from[0]),Math.sign(to[1]-from[1])];
    // Most gadget rays hit a nearby wall/pawn. Don't fetch every distant
    // crossed chunk merely to discover that the first blocker was local.
    // A distant register might be quadrillions of squares outside. Size
    // the first probe to reach the drawing. Keep the actual start square
    // so exterior arrivals and overhanging pipe pieces still block it.
    const box=this.manifest.bounds;
    const gap=distance>256&&box?Math.max(0,box.minX-from[0],from[0]-box.maxX,box.minY-from[1],from[1]-box.maxY):0;
    const offset=Number.isSafeInteger(gap)?gap:0;
    let extent=Math.min(distance,offset+32);
    while(extent>1) {
      const end=extent===distance ? to : from.map((n,i)=>n+extent*direction[i]);
      const blocker=await this.firstOccupiedOnSegment(from,end,removed,dynamic,options);
      if(blocker || extent===distance)return blocker;
      extent=Math.min(distance,offset+(extent-offset)*8);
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
    const groups = await this.ensureBounds(bounds,true);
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

  // Sharing the request does not force display, point and ray queries to
  // materialize every placement needed by an explicit full-chunk reader.
  async loadChunk(key,compact=false) {
    const components=await this.chunkRecords(key);
    return !compact && components.expand ? components.expand() : components;
  }

  async chunkRecords(key) {
    const cached = this.chunkCache.get(key);
    if (cached) {
      cached.used = ++this.clock;
      return cached.components;
    }
    if (this.chunkPromises.has(key)) return this.chunkPromises.get(key);
    const metadata = this.manifest.chunks[key];
    if (!metadata) return [];
    const promise = readPlacementChunk(this, key,true)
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

  async ensureBounds(bounds,compact=false,keys=this.originChunkKeys(bounds)) {
    const groups = await Promise.all(keys.map((key) => this.loadChunk(key,compact)));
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

  // Guardian identity needs the placement that supplied the piece, including
  // a single generated pipe tile. Use the same precedence and anchor masks.
  async readStaticPiece(x, y, options) {
    const bounds = { minX: x, maxX: x, minY: y, maxY: y };
    // A move and its safety checks often ask about adjacent squares. Share
    // their candidate placements, never the answer or live occupancy. Keep
    // the precise origin chunks in the key so a join cannot trigger missing
    // or speculative downloads. Include both diagonals of the rectangle.
    let components,area;
    if(this.manifest.lines.length>=256){
      const keys=this.originChunkKeys(bounds),u=floorDiv(x,16)*16,v=floorDiv(y,16)*16;
      const key=u+","+v+":"+keys.join(";");
      area=this.pointAreas.get(key);
      if(!area){
        const groups=await this.ensureBounds(bounds,true,keys);
        area={u,v,parts:this.componentsInBounds(groups,{minX:u,maxX:u+15,minY:v,maxY:v+15})};
        if(this.pointAreas.size>=512)this.pointAreas.clear();
        this.pointAreas.set(key,area);
      }
      components=area.parts;
    }else components=this.nearbyComponents(await this.ensureBounds(bounds,true),[x,y],[0,0],0);
    for (const component of components) {
      const template = this.templates[component[1]];
      const localX = x - component[2], localY = y - component[3];
      if (localX < 0 || localY < 0 || localX >= template.width || localY >= template.height) continue;
      const piece = template.pieceMap.get(keyOf(localX, localY));
      if (piece) return options?.placement ? component : piece;
    }
    const nearby=area ? area.lines??=this.pipeLinesNear([area.u,area.v],[area.u+15,area.v+15],true)
      : this.linesForBounds(bounds);
    for (const lineIndex of nearby) {
      const line = this.manifest.lines[lineIndex];
      const template = this.templates[line[0]];
      for (const [pieceX, pieceY, piece] of template.pieces) {
        const anchorX = x - (pieceX - line[6]);
        const anchorY = y - (pieceY - line[7]);
        if (rayContains(line, anchorX, anchorY)
          && !this.componentContainsPoint(components, anchorX, anchorY)) {
          if (!options?.placement) return piece;
          const index = Math.max(Math.abs(anchorX-line[1]), Math.abs(anchorY-line[2]));
          return [`pipe:${lineIndex}:${index}`, line[0], x-pieceX, y-pieceY];
        }
      }
    }
    return null;
  }

  visiblePieces(bounds, removed = new Set(), dynamic = new Map(), limit = 220000, components = this.loadedComponents(bounds)) {
    const result = [];
    // Joined transition components share boundary pawns. Remember only those
    // visible boundary squares, leaving lazy pipe expansion and draw limits intact.
    const boundaryPawns = new Set();
    // Moved/restored pieces must not disappear behind a dense static draw limit.
    for (const [key,piece] of dynamic) {
      const [x,y]=this.coordinatesOf(key);
      if(x>=bounds.minX && x<=bounds.maxX && y>=bounds.minY && y<=bounds.maxY)result.push([x,y,piece]);
      if(result.length>=limit)return {pieces:result,truncated:true};
    }
    const overridden = visibleEdits(this, bounds, removed, dynamic, result, limit);
    for (const component of components) {
      const template = this.templates[component[1]];
      if (component[2] > bounds.maxX || component[2] + template.width < bounds.minX
        || component[3] > bounds.maxY || component[3] + template.height < bounds.minY) continue;
      for (const [pieceX, pieceY, piece] of template.pieces) {
        const x = component[2] + pieceX;
        const y = component[3] + pieceY;
        if (x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY
          && !overridden?.(x, y)) {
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
            && !overridden?.(x, y)) result.push([x, y, piece]);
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

export { keyOf, rayContains, rayRange };
