const panDirections = {
  w: [0, 1],
  a: [-1, 0],
  s: [0, -1],
  d: [1, 0],
};

// Offsets are CSS pixels from the canvas center. Ranks increase upwards.
export function zoomBoardCamera(camera, scale, offsetX = 0, offsetY = 0) {
  const difference = 1 / camera.scale - 1 / scale;
  return { x: camera.x + offsetX * difference, y: camera.y - offsetY * difference, scale };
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
