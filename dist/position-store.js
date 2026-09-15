const keyOf = (x, y) => `${x},${y}`;
const floorDiv = (value, divisor) => Math.floor(value / divisor);

function rayRange(line, bounds) {
  const [, startX, startY, dx, dy, end] = line;
  let low = 0;
  let high = end;
  for (const [start, direction, min, max] of [
    [startX, dx, bounds.minX, bounds.maxX],
    [startY, dy, bounds.minY, bounds.maxY],
  ]) {
    if (direction === 0) {
      if (start < min || start > max) return null;
    } else if (direction === 1) {
      low = Math.max(low, Math.ceil(min - start));
      high = Math.min(high, Math.floor(max - start));
    } else {
      low = Math.max(low, Math.ceil(start - max));
      high = Math.min(high, Math.floor(start - min));
    }
  }
  return low <= high ? [low, high] : null;
}

function rayContains(line, x, y) {
  const [, startX, startY, dx, dy, end] = line;
  const offsetX = x - startX;
  const offsetY = y - startY;
  const distance = Math.max(Math.abs(offsetX), Math.abs(offsetY));
  return distance >= 0 && distance <= end && distance * dx === offsetX && distance * dy === offsetY;
}

export class PositionStore {
  constructor(manifest, templates, baseUrl) {
    this.manifest = manifest;
    this.templates = templates;
    this.baseUrl = baseUrl;
    this.chunkCache = new Map();
    this.chunkPromises = new Map();
    this.lineIndex = new Map();
    this.maxCachedChunks = 18;
    this.clock = 0;
    for (const template of this.templates) {
      template.pieceMap = new Map(template.pieces.map(([x, y, piece]) => [keyOf(x, y), piece]));
    }
  }

  chunkKey(x, y) {
    return `${floorDiv(x, this.manifest.chunkSize)},${floorDiv(y, this.manifest.chunkSize)}`;
  }

  async describe() {
    return this.manifest;
  }

  async componentsFor(bounds) {
    await this.ensureBounds(bounds);
    return this.loadedComponents(bounds);
  }

  async pieceAt(x, y) {
    return this.staticPieceAt(x, y);
  }

  originChunkKeys(bounds) {
    const expanded = {
      minX: bounds.minX - this.manifest.maxComponentWidth,
      maxX: bounds.maxX,
      minY: bounds.minY - this.manifest.maxComponentHeight,
      maxY: bounds.maxY,
    };
    const keys = [];
    for (let cx = floorDiv(expanded.minX, this.manifest.chunkSize); cx <= floorDiv(expanded.maxX, this.manifest.chunkSize); cx += 1) {
      for (let cy = floorDiv(expanded.minY, this.manifest.chunkSize); cy <= floorDiv(expanded.maxY, this.manifest.chunkSize); cy += 1) {
        const key = `${cx},${cy}`;
        if (this.manifest.chunks[key]) keys.push(key);
      }
    }
    return keys;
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
    const promise = fetch(`${this.baseUrl}/${metadata.file}`)
      .then((response) => {
        if (!response.ok) throw new Error(`Could not load position chunk ${key}`);
        return response.json();
      })
      .then((components) => {
        this.chunkPromises.delete(key);
        this.chunkCache.set(key, { components, used: ++this.clock });
        return components;
      });
    this.chunkPromises.set(key, promise);
    return promise;
  }

  async ensureBounds(bounds) {
    const keys = this.originChunkKeys(bounds);
    await Promise.all(keys.map((key) => this.loadChunk(key)));
    this.evict(new Set(keys));
  }

  evict(protectedKeys) {
    if (this.chunkCache.size <= this.maxCachedChunks) return;
    const candidates = [...this.chunkCache]
      .filter(([key]) => !protectedKeys.has(key))
      .sort((a, b) => a[1].used - b[1].used);
    while (this.chunkCache.size > this.maxCachedChunks && candidates.length) {
      this.chunkCache.delete(candidates.shift()[0]);
    }
  }

  loadedComponents(bounds) {
    const result = [];
    for (const key of this.originChunkKeys(bounds)) {
      const cached = this.chunkCache.get(key);
      if (cached) result.push(...cached.components);
    }
    return result;
  }

  componentContainsPoint(components, x, y) {
    for (const component of components) {
      const template = this.templates[component[1]];
      if (component[2] <= x && x < component[2] + template.width
        && component[3] <= y && y < component[3] + template.height) return true;
    }
    return false;
  }

  linesForBounds(bounds) {
    const cacheKey = `${floorDiv(bounds.minX, this.manifest.chunkSize)},${floorDiv(bounds.minY, this.manifest.chunkSize)}`;
    if (this.lineIndex.has(cacheKey)) return this.lineIndex.get(cacheKey);
    const chunkBounds = {
      minX: floorDiv(bounds.minX, this.manifest.chunkSize) * this.manifest.chunkSize - 8,
      maxX: (floorDiv(bounds.minX, this.manifest.chunkSize) + 1) * this.manifest.chunkSize + 8,
      minY: floorDiv(bounds.minY, this.manifest.chunkSize) * this.manifest.chunkSize - 8,
      maxY: (floorDiv(bounds.minY, this.manifest.chunkSize) + 1) * this.manifest.chunkSize + 8,
    };
    const indices = [];
    for (let index = 0; index < this.manifest.lines.length; index += 1) {
      if (rayRange(this.manifest.lines[index], chunkBounds)) indices.push(index);
    }
    this.lineIndex.set(cacheKey, indices);
    return indices;
  }

  async staticPieceAt(x, y) {
    const bounds = { minX: x - 4, maxX: x + 4, minY: y - 4, maxY: y + 4 };
    await this.ensureBounds(bounds);
    const components = this.loadedComponents(bounds);
    for (const component of components) {
      const template = this.templates[component[1]];
      const piece = template.pieceMap.get(keyOf(x - component[2], y - component[3]));
      if (piece) return piece;
    }
    const lineIndices = new Set();
    const chunkSize = this.manifest.chunkSize;
    for (let cx = floorDiv(bounds.minX, chunkSize); cx <= floorDiv(bounds.maxX, chunkSize); cx += 1) {
      for (let cy = floorDiv(bounds.minY, chunkSize); cy <= floorDiv(bounds.maxY, chunkSize); cy += 1) {
        for (const index of this.linesForBounds({ minX: cx * chunkSize, minY: cy * chunkSize })) lineIndices.add(index);
      }
    }
    for (const lineIndex of lineIndices) {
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

  visiblePieces(bounds, removed = new Set(), dynamic = new Map(), limit = 220000) {
    const result = [];
    const components = this.loadedComponents(bounds);
    for (const component of components) {
      const template = this.templates[component[1]];
      if (component[2] > bounds.maxX || component[2] + template.width < bounds.minX
        || component[3] > bounds.maxY || component[3] + template.height < bounds.minY) continue;
      for (const [pieceX, pieceY, piece] of template.pieces) {
        const x = component[2] + pieceX;
        const y = component[3] + pieceY;
        const key = keyOf(x, y);
        if (x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY
          && !removed.has(key) && !dynamic.has(key)) result.push([x, y, piece]);
        if (result.length >= limit) return { pieces: result, truncated: true };
      }
    }

    const lineIndices = new Set();
    const chunkSize = this.manifest.chunkSize;
    for (let cx = floorDiv(bounds.minX, chunkSize); cx <= floorDiv(bounds.maxX, chunkSize); cx += 1) {
      for (let cy = floorDiv(bounds.minY, chunkSize); cy <= floorDiv(bounds.maxY, chunkSize); cy += 1) {
        for (const index of this.linesForBounds({ minX: cx * chunkSize, minY: cy * chunkSize })) lineIndices.add(index);
      }
    }
    for (const index of lineIndices) {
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
      for (let distance = range[0]; distance <= range[1]; distance += 1) {
        const anchorX = line[1] + distance * line[3];
        const anchorY = line[2] + distance * line[4];
        if (this.componentContainsPoint(components, anchorX, anchorY)) continue;
        for (const [pieceX, pieceY, piece] of template.pieces) {
          const x = anchorX + pieceX - line[6];
          const y = anchorY + pieceY - line[7];
          const key = keyOf(x, y);
          if (x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY
            && !removed.has(key) && !dynamic.has(key)) result.push([x, y, piece]);
          if (result.length >= limit) return { pieces: result, truncated: true };
        }
      }
    }
    for (const [key, piece] of dynamic) {
      const [x, y] = key.split(",").map(Number);
      if (x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY) result.push([x, y, piece]);
    }
    return { pieces: result, truncated: false };
  }
}

export { keyOf, rayRange };
