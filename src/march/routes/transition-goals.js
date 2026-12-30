import {firstAtLeast} from "../../chess/board-geometry.js";
import {SparseGame} from "../../chess/game.js";
import {PositionStore} from "../../chess/position-store.js";

// Goals are immutable for a particular destination. The live blockers, first
// legs and the order in which the caller wants to try them are position data.
const rowsByGoals = new WeakMap();
const openedByRows = new WeakMap();
const ordinary = n => Number.isSafeInteger(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER / 8;

// The detour search admits a local square or a narrow strip bounded by
// reach² cells. Even a perfectly straight strip includes both margins.
export function transitionWindow(template) {
  const margin = 9, reach = Math.max(template.width + 128, 400);
  const minWidth = 2 * margin + 1;
  const span = Math.max(reach, Math.floor(reach * reach / minWidth) - minWidth);
  return {margin, reach, span};
}

function goalRows(goals, limits) {
  const cached = rowsByGoals.get(goals);
  if (cached && cached.limits === limits) return cached.rows;
  const rows = new Map(), keys=[];
  for (const [order, {to: [x, y]}] of goals.entries()) {
    if (!ordinary(x) || !ordinary(y)) {
      rowsByGoals.set(goals, {limits, rows:null});
      return null;
    }
    if (!rows.has(y)) rows.set(y, {all:[], groups:new Map(), max:0});
    const row = rows.get(y);
    keys.push(x+","+y);
    const reach = limits?.get(keys[order]) ?? Infinity;
    if (Number.isFinite(reach)) row.max = Math.max(row.max, reach);
    row.all.push({x, order, reach});
  }
  for (const {all, groups} of rows.values()) {
    all.sort((a,b) => a.x-b.x);
    for (const entry of all) {
      if (!groups.has(entry.reach)) groups.set(entry.reach, []);
      groups.get(entry.reach).push(entry);
    }
  }
  rowsByGoals.set(goals, {limits, rows, keys});
  return rows;
}

// A moved or captured blocker invalidates the static bound on its file
// and diagonals. Put every affected target back into the physical search,
// even on a different Undo branch or with a replacement on the square.
function includeOpenedRays(game, rows, selected) {
  // Only the geometry is fixed. Walk the live set of edits on each turn,
  // but avoid repeating the same binary searches for every prior capture.
  let index = openedByRows.get(rows);
  if (!index) openedByRows.set(rows,index=new Map());
  function affected(key) {
    if (index.has(key)) return index.get(key);
    const orders = [];
    const [x,y] = game.store?.coordinatesOf?.(key) ?? key.split(",").map(Number);
    for (const [rank, {all, max}] of rows) {
      const gap = Math.abs(rank-y);
      if (!gap || gap > max) continue;
      for (const file of [x, x-gap, x+gap]) {
        for (let i=firstAtLeast(all,"x",file); all[i]?.x === file; i++)
          if (gap <= all[i].reach) orders.push(all[i].order);
      }
    }
    if (index.size >= 8192) index.clear();
    index.set(key,orders);
    return orders;
  }
  function include(key) {
    for (const order of affected(key)) selected.add(order);
  }
  for (const key of game.removed) include(key);
  for (const [key, piece] of game.dynamic) if (!piece) include(key);
}

// For a bend at (u,v), the only non-horizontal second legs to rank y
// end on files u, u+(y-v) and u-(y-v). Each varies linearly over the
// first ray. Keep the whole interval, including direct moves, and leave
// parity, exact blockers, safety and tie-breaking to the original search.
export async function reachableTransitionGoals(game, goals, firstLegs, limits) {
  if (!firstLegs.size) return goals;
  const rows = goalRows(goals, limits);
  if (!rows || rows.size > 32) return goals;
  const selected = new Set(), left = new Set(), right = new Set();
  // Cleared ranks can contain thousands of old waypoints. Only an
  // occupied Black pawn is a bishop-lock goal, but any live occupant
  // still ends a horizontal approach. Never infer an unloaded square.
  const keys=rowsByGoals.get(goals).keys;
  const cached=game.pieceAt===SparseGame.prototype.pieceAt &&
    game.store.staticPieceAt===PositionStore.prototype.staticPieceAt;
  const known=key=>game.dynamic.has(key)?game.dynamic.get(key):game.removed.has(key)?null:game.store.staticSquares.get(key);
  if (limits) includeOpenedRays(game, rows, selected);
  for (const [[x, y], rays] of firstLegs) {
    if (!ordinary(x) || !ordinary(y)) return goals;
    for (const [rank, {all:row, groups}] of rows) {
      const gap = rank - y;
      const pivots = new Set();
      for (const {dx, dy, distance} of rays) {
        if (!distance) continue;
        if (!ordinary(distance)) return goals;
        for (const [reach, entries] of groups) {
          // A non-horizontal last leg changes rank by its exact length.
          // Restrict the bend to the ranks before the first known blocker.
          if (!dy && Math.abs(gap)>reach) continue;
          const low = dy ? Math.max(0, gap*dy-reach) : 0;
          const high = dy ? Math.min(distance, gap*dy+reach) : distance;
          if (low>high) continue;
          for (const slope of [-1, 0, 1]) {
            const start=x+slope*gap, step=dx-slope*dy;
            const a=start+low*step, b=start+high*step;
            const end=Math.max(a,b);
            for (let i=firstAtLeast(entries,"x",Math.min(a,b)); i<entries.length && entries[i].x<=end; i++)
              selected.add(entries[i].order);
          }
        }
        if (dy && gap * dy > 0 && gap * dy <= distance) pivots.add(x + gap * dy * dx);
      }
      // On a horizontal second leg every more distant goal is hidden by
      // the first occupied one. An opened lock or a newly arrived queen
      // changes this limit immediately, including on an Undo branch.
      for (const pivot of pivots) {
        for (const step of [-1, 1]) {
          let i = firstAtLeast(row, "x", pivot + (step > 0 ? 1 : 0)) - (step < 0 ? 1 : 0);
          // Bends on the same rank often share a long opened passage.
          // A scan in this direction already included its first blocker.
          const visited = step < 0 ? left : right;
          while (row[i] && !visited.has(row[i])) {
            visited.add(row[i]);
            const file = row[i].x;
            const piece=cached?known(keys[row[i].order]):undefined;
            do {
              selected.add(row[i].order);
              i += step;
            } while (row[i]?.x === file);
            if (piece===undefined ? await game.pieceAt(file,rank) : piece) break;
          }
        }
      }
    }
  }
  if(cached)for(const i of selected)if(goals[i].stage==="bishop-lock"){
    const piece=known(keys[i]);
    if(piece!==undefined&&piece!=="pawnsB")selected.delete(i);
  }
  return [...selected].sort((a, b) => a - b).map(i => goals[i]);
}
