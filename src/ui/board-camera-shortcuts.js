const panDirections = {
  w: [0, 1],
  a: [-1, 0],
  s: [0, -1],
  d: [1, 0],
};

// At the far end of an input ray the spacing between successive Numbers
// can reach a whole square. Retain the fraction lost to rounding so a
// one-pixel drag or a zoom about the cursor still moves the view exactly.
export function shiftBoardCamera(camera, dx, dy, scale = camera.scale) {
  dx += camera.fx ?? 0;
  dy += camera.fy ?? 0;
  const next = { x: camera.x + dx, y: camera.y + dy, scale };
  if (Math.abs(next.x) >= 2 ** 32 || Math.abs(next.y) >= 2 ** 32) {
    for (const [axis, delta] of [["x", dx], ["y", dy]]) {
      const center = Math.max(Number.MIN_SAFE_INTEGER, Math.min(Number.MAX_SAFE_INTEGER, next[axis]));
      const fraction = delta - (center - camera[axis]);
      next[axis] = center;
      if (fraction) next["f" + axis] = Math.max(-0.5, Math.min(0.5, fraction));
    }
  }
  return next;
}

export function squareCamera([x, y], scale) {
  return shiftBoardCamera({ x, y, scale }, 0.5, 0.5);
}

// Round the small displacement before adding it to the integer file or rank.
export function roundedBoardAxis(origin, delta, round) {
  const whole = Math.floor(origin);
  return whole + round((origin - whole) + delta);
}

// Offsets are CSS pixels from the canvas center. Ranks increase upwards.
export function zoomBoardCamera(camera, scale, offsetX = 0, offsetY = 0) {
  const difference = 1 / camera.scale - 1 / scale;
  return shiftBoardCamera(camera, offsetX * difference, -offsetY * difference, scale);
}

// Pan directions use board coordinates, with higher ranks above lower ranks.
export function boardCameraShortcut(event, {pan, zoom, fit}) {
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return false;
  if (event.target?.isContentEditable || event.target?.closest?.('input, textarea, select, [role="textbox"]')) return false;

  const key = event.key.toLowerCase();
  if (Object.hasOwn(panDirections, key)) pan(...panDirections[key]);
  else if (key === "q") zoom(1.25);
  else if (key === "e") zoom(0.8);
  else if (key === "f") fit();
  else return false;
  event.preventDefault();
  return true;
}
