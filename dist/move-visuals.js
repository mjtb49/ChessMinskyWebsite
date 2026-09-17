// Presentation only: interpolation never enters the chess history or loads squares.
export function componentFrame(instance, edge, viewport) {
  const id = edge?.block ?? "component";
  const bounds = instance.line.blocks?.[id] ?? instance.line.bounds;
  const width = bounds.maxX-bounds.minX+1, height = bounds.maxY-bounds.minY+1;
  return { key: `${instance.key}:${id}`, camera: {
    x: instance.origin[0]+(bounds.minX+bounds.maxX+1)/2,
    y: instance.origin[1]+(bounds.minY+bounds.maxY+1)/2,
    scale: Math.max(instance.line.minCameraScale ?? 2, Math.min(20, (viewport.height-180)/height, Math.max(160,viewport.width-660)/width)),
  } };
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

// Two small endpoint views, not a camera flight or a query along the whole move.
export function queenMoveTour(move, bounds, home, viewport) {
  const inside = ([x,y]) => x>=bounds.minX && x<=bounds.maxX && y>=bounds.minY && y<=bounds.maxY;
  const clockPawn=move.piece==="pawnsW" && move.edge?.actor==="clockPawn";
  if ((!clockPawn && move.piece !== "queensB") || (inside(move.from) && inside(move.to))) return null;
  const scale = 20;
  const endpoint = (point) => {
    const camera = { x: point[0]+.5, y: point[1]+.5, scale };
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
