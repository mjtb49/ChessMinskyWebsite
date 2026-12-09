import {firstAtLeast} from "./board-geometry.js";

// Query original component rectangles by inclusive square coordinates.
// A stable source predicate shares its indexes across searches on a store.
const indexes = new WeakMap();

export function overviewPlacements(store, accepts, minX, maxX, minY, maxY) {
  let byType = indexes.get(store);
  if (!byType) { byType = new Map(); indexes.set(store, byType); }
  let index = byType.get(accepts);
  if (!index) {
    const rows = [];
    let width = 1, height = 1;
    const components = store.manifest.overview?.components ?? [];
    for (const [order, part] of components.entries()) {
      const [id, x, y] = part;
      const t = store.templates[id];
      if (!accepts(t.source)) continue;
      rows.push({id, x, y, t, part, order});
      width = Math.max(width, t.width);
      height = Math.max(height, t.height);
    }
    index = {x: rows.slice().sort((a,b) => a.x-b.x), y: rows.sort((a,b) => a.y-b.y), width, height};
    byType.set(accepts, index);
  }
  const left = firstAtLeast(index.x, "x", minX - (index.width - 1));
  const right = firstAtLeast(index.x, "x", maxX + 1);
  const bottom = firstAtLeast(index.y, "y", minY - (index.height - 1));
  const top = firstAtLeast(index.y, "y", maxY + 1);
  // Search the narrower set of origins, then check the actual dimensions.
  const alongX = right - left <= top - bottom;
  const axis = alongX ? index.x : index.y;
  const end = alongX ? right : top, result = [];
  for (let i = alongX ? left : bottom; i < end; i++) {
    const row = axis[i];
    if (row.x <= maxX && minX - row.x < row.t.width && row.y <= maxY && minY - row.y < row.t.height) result.push(row);
  }
  return result;
}
