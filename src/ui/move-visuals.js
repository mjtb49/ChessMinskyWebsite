import {shiftBoardCamera, squareCamera} from "./board-camera-shortcuts.js";

// Presentation only: interpolation never enters the chess history or loads squares.
export function componentFrame(instance, edge, viewport) {
  const id = edge?.block ?? "component";
  const bounds = instance.line.blocks?.[id] ?? instance.line.bounds;
  const width = bounds.maxX-bounds.minX+1, height = bounds.maxY-bounds.minY+1;
  const scale = Math.max(instance.line.minCameraScale ?? 2, Math.min(20, (viewport.height-180)/height, Math.max(160,viewport.width-660)/width));
  return { key: `${instance.key}:${id}`, camera: shiftBoardCamera(
    {x:instance.origin[0], y:instance.origin[1], scale},
    (bounds.minX+bounds.maxX+1)/2, (bounds.minY+bounds.maxY+1)/2) };
}

// Maximal rectangles of unobscured board. A square is visible exactly when
// one of these rectangles contains it, even with overlapping floating panels.
function uncoveredRectangles(board, panels) {
  let spaces = [board];
  for (const panel of panels) {
    if (panel.left >= panel.right || panel.top >= panel.bottom) continue;
    const next = [];
    for (const area of spaces) {
      if (panel.left >= area.right || panel.right <= area.left ||
          panel.top >= area.bottom || panel.bottom <= area.top) {
        next.push(area);
        continue;
      }
      if (panel.left > area.left) next.push({ ...area, right: panel.left });
      if (panel.right < area.right) next.push({ ...area, left: panel.right });
      if (panel.top > area.top) next.push({ ...area, bottom: panel.top });
      if (panel.bottom < area.bottom) next.push({ ...area, top: panel.bottom });
    }
    spaces = next.filter((area, index) => !next.some((other, j) => j !== index &&
      area.left >= other.left && area.right <= other.right &&
      area.top >= other.top && area.bottom <= other.bottom &&
      (j < index || area.left > other.left || area.right < other.right ||
        area.top > other.top || area.bottom < other.bottom)));
  }
  return spaces;
}

// For both complete squares to fit, their near/far edges on this axis must
// fit at the same scale. A panel separating them can set a lower bound too.
function constrainScale(range, lo, hi, nextLo, nextHi, delta) {
  range.max = Math.min(range.max, hi - lo, nextHi - nextLo);
  for (const [span, room] of [[1 + delta, nextHi - lo], [1 - delta, hi - nextLo]]) {
    if (span > 0) range.max = Math.min(range.max, room / span);
    else if (span < 0) range.min = Math.max(range.min, room / span);
    else if (room < 0) return false;
  }
  return range.min <= range.max;
}

function squareIsVisible([x, y], camera, viewport, board, panels) {
  const left = viewport.width / 2 + (x - camera.x - (camera.fx ?? 0)) * camera.scale;
  const top = viewport.height / 2 - (y - camera.y + 1 - (camera.fy ?? 0)) * camera.scale;
  const right = left + camera.scale, bottom = top + camera.scale;
  if (left < board.left || right > board.right || top < board.top || bottom > board.bottom) return false;
  return !panels.some(panel =>
    Math.max(left, panel.left) < Math.min(right, panel.right) &&
    Math.max(top, panel.top) < Math.min(bottom, panel.bottom));
}

export function moveFitsCamera(move, viewport, board, panels, spriteScale, camera) {
  return camera?.scale >= spriteScale &&
    squareIsVisible(move.from, camera, viewport, board, panels) &&
    squareIsVisible(move.to, camera, viewport, board, panels);
}

export function latestMoveCamera(move, viewport, board, panels, preferredScale, spriteScale, currentCamera = null) {
  if (moveFitsCamera(move, viewport, board, panels, spriteScale, currentCamera)) return currentCamera;
  const spaces = uncoveredRectangles(board, panels);
  const dx = move.to[0] - move.from[0], dy = move.from[1] - move.to[1];
  let best = null;
  function frame(origin, destination, dx, dy) {
    const range = { min: spriteScale, max: 84 };
    if (!constrainScale(range, origin.left, origin.right, destination.left, destination.right, dx) ||
        !constrainScale(range, origin.top, origin.bottom, destination.top, destination.bottom, dy)) return;
    const scale = Math.max(range.min, Math.min(range.max, preferredScale));
    const left = Math.max(origin.left + dx * scale, destination.left);
    const right = Math.min(origin.right + dx * scale, destination.right);
    const top = Math.max(origin.top + dy * scale, destination.top);
    const bottom = Math.min(origin.bottom + dy * scale, destination.bottom);
    const room = (right - left) * (bottom - top);
    const zoomDifference = Math.abs(preferredScale - scale);
    if (!best || zoomDifference < best.zoomDifference || (zoomDifference === best.zoomDifference && room > best.room)) {
      best = { zoomDifference, room, camera: shiftBoardCamera(squareCamera(move.to, scale),
        (viewport.width - (left + right)) / (2 * scale),
        -(viewport.height - (top + bottom)) / (2 * scale)) };
    }
  }
  // Prefer an uninterrupted view of the move. If necessary, its two ends
  // may occupy separate visible regions on opposite sides of a panel.
  for (const space of spaces) frame(space, space, dx, dy);
  if (!best) for (const start of spaces) for (const end of spaces) frame(start, end, dx, dy);
  if (!best) for (const space of spaces) frame(space, space, 0, 0);
  return best?.camera ?? null;
}

export function visibleMovePath(from, to, bounds) {
  let low = 0, high = 1;
  for (const [axis, min, max] of [[0,bounds.minX-1,bounds.maxX+1],[1,bounds.minY-1,bounds.maxY+1]]) {
    const delta = to[axis]-from[axis];
    if (!delta) { if (from[axis]<min || from[axis]>max) return null; continue; }
    let a = (min-from[axis])/delta, b = (max-from[axis])/delta;
    if (a>b) [a,b]=[b,a];
    low = Math.max(low,a); high = Math.min(high,b);
    if (low>high) return null;
  }
  const point = (t) => t === 0 ? [...from] : t === 1 ? [...to] : from.map((value,axis) => value+(to[axis]-value)*t);
  return { from: point(low), to: point(high) };
}

export function motionPoint(path, progress) {
  const t = Math.max(0,Math.min(1,progress));
  if (t === 0) return [...path.from];
  if (t === 1) return [...path.to];
  const eased = t*t*(3-2*t);
  return path.from.map((value,axis) => value+(path.to[axis]-value)*eased);
}

// The renderer advances one segment at a time. Finishing a move releases
// both the current tour segment and any caller waiting for camera preparation.
export class MoveAnimation {
  constructor(game, move, duration) {
    this.game = game;
    this.version = game.positionVersion;
    this.move = move;
    this.duration = duration;
    this.phase = "framing";
    this.started = null;
    this.path = null;
    this.finished = new Promise(resolve => { this.resolveMove = resolve; });
  }

  get touring() {
    return ["tour-framing", "departure", "arrival", "pawn"].includes(this.phase);
  }

  startSegment(phase, path, started) {
    this.phase = phase;
    this.path = path;
    this.started = started;
    if (phase === "moving") return this.finished;
    return new Promise(resolve => { this.resolveSegment = resolve; });
  }

  finishSegment() {
    this.resolveSegment?.();
    this.resolveSegment = null;
  }

  finish() {
    this.finishSegment();
    this.phase = "finished";
    this.resolveMove();
  }
}

// Two small endpoint views, not a camera flight or a query along the whole move.
export function queenMoveTour(move, bounds, home, viewport) {
  const inside = ([x,y]) => x>=bounds.minX && x<=bounds.maxX && y>=bounds.minY && y<=bounds.maxY;
  const clockPawn=move.piece==="pawnsW" && move.edge?.actor==="clockPawn";
  if ((!clockPawn && move.piece !== "queensB") || (inside(move.from) && inside(move.to))) return null;
  const scale = 20;
  const endpoint = (point) => {
    const camera = squareCamera(point, scale);
    const local = { minX: camera.x-viewport.width/(2*scale), maxX: camera.x+viewport.width/(2*scale),
      minY: camera.y-viewport.height/(2*scale), maxY: camera.y+viewport.height/(2*scale) };
    return { camera, path: visibleMovePath(move.from,move.to,local) };
  };
  return clockPawn ? {local:endpoint(move.from),home:{...home}} : { departure: endpoint(move.from), arrival: endpoint(move.to), home: { ...home } };
}

export async function runQueenMoveTour(tour, { setCamera, animate, isActive, isCurrent }) {
  try {
    for (const [name, phase] of tour.local ? [["pawn",tour.local]] : [["departure",tour.departure],["arrival",tour.arrival]]) {
      if (!isActive()) return;
      await setCamera(phase.camera);
      if (!isActive()) return;
      await animate(phase.path,name);
    }
  } finally {
    // Cancellation still returns home, unless another game has replaced this one.
    if (isCurrent()) await setCamera(tour.home);
  }
}
