import { PositionStore } from "./position-store.js";
import { SparseGame, colorOf } from "./game.js";
import { pieceSources } from "./cburnett-pieces.js";

const canvas = document.querySelector("#board");
const context = canvas.getContext("2d", { alpha: false });
const machineSelect = document.querySelector("#machine-select");
const coordinateOutput = document.querySelector("#coordinates");
const status = document.querySelector("#status");
const turnLabel = document.querySelector("#turn-label");
const turnDot = document.querySelector(".turn-dot");
const moveList = document.querySelector("#move-list");
const moveCount = document.querySelector("#move-count");
const undoButton = document.querySelector("#undo");
const resetButton = document.querySelector("#reset-game");
const landmarkButtons = [...document.querySelectorAll("[data-landmark]")];
const DETAIL_SCALE = 1.6;
const pieceImages = new Map();
const overviewPalette = {
  gray: ["rgba(219, 199, 168, .16)", "rgba(245, 230, 205, .62)"],
  white: ["rgba(240, 217, 181, .2)", "rgba(250, 240, 222, .72)"],
  black: ["rgba(38, 36, 33, .44)", "rgba(128, 116, 102, .65)"],
  yellow: ["rgba(214, 174, 55, .24)", "rgba(239, 199, 79, .78)"],
  orange: ["rgba(208, 119, 49, .3)", "rgba(239, 148, 72, .85)"],
};

let templates = [];
let catalog = [];
let store = null;
let game = null;
let selected = null;
let legalMoves = [];
let legalRequest = 0;
let legalRefreshTimer = null;
let specialSquareNames = new Map();
let guidesVisible = true;
let camera = { x: 0, y: 0, scale: 16 };
let desiredCamera = { ...camera };
let drag = null;
let viewRequest = 0;
let renderPending = false;

function loadPieceImages() {
  return Promise.all(Object.entries(pieceSources).map(([piece, source]) => new Promise((resolve) => {
    const image = new Image();
    image.onload = () => { pieceImages.set(piece, image); resolve(); };
    image.onerror = resolve;
    image.src = source;
  })));
}

function setStatus(message, ready = false) {
  status.querySelector("em").textContent = message;
  status.classList.toggle("ready", ready);
}

function viewportSize() {
  return { width: canvas.clientWidth || innerWidth, height: canvas.clientHeight || innerHeight };
}

function screenToBoard(px, py, view = camera) {
  const { width, height } = viewportSize();
  return [view.x + (px - width / 2) / view.scale, view.y - (py - height / 2) / view.scale];
}

function boardToScreen(x, y, view = camera) {
  const { width, height } = viewportSize();
  return [width / 2 + (x - view.x) * view.scale, height / 2 - (y - view.y) * view.scale];
}

function viewBounds(view = camera, overscan = 0) {
  const { width, height } = viewportSize();
  const halfWidth = width / view.scale / 2;
  const halfHeight = height / view.scale / 2;
  return {
    minX: Math.floor(view.x - halfWidth - halfWidth * overscan),
    maxX: Math.ceil(view.x + halfWidth + halfWidth * overscan),
    minY: Math.floor(view.y - halfHeight - halfHeight * overscan),
    maxY: Math.ceil(view.y + halfHeight + halfHeight * overscan),
  };
}

function scheduleRender() {
  if (renderPending) return;
  renderPending = true;
  requestAnimationFrame(() => {
    renderPending = false;
    render();
  });
}

async function requestCamera(next, force = false) {
  desiredCamera = { x: next.x, y: next.y, scale: Math.min(84, Math.max(.0015, next.scale)) };
  const request = ++viewRequest;
  if (!store || desiredCamera.scale < DETAIL_SCALE) {
    camera = { ...desiredCamera };
    scheduleRender();
    return;
  }
  const needed = viewBounds(desiredCamera, 1.25);
  const keys = store.originChunkKeys(needed);
  const missing = keys.some((key) => !store.chunkCache.has(key));
  if (missing) setStatus(`Resolving ${keys.length} local region${keys.length === 1 ? "" : "s"}…`);
  try {
    await store.ensureBounds(needed);
    if (request !== viewRequest && !force) return;
    camera = { ...desiredCamera };
    setStatus("Local field ready", true);
    scheduleRender();
    scheduleLegalRefresh();
  } catch (error) {
    console.error(error);
    setStatus("Could not load this region");
  }
}

function drawBackground(bounds) {
  const { width, height } = viewportSize();
  context.fillStyle = "#262421";
  context.fillRect(0, 0, width, height);
  if (camera.scale >= 7) {
    for (let x = bounds.minX; x <= bounds.maxX; x += 1) for (let y = bounds.minY; y <= bounds.maxY; y += 1) {
      const [sx, sy] = boardToScreen(x, y + 1);
      context.fillStyle = ((x + y) & 1) ? "#b58863" : "#f0d9b5";
      context.fillRect(sx, sy, camera.scale + .5, camera.scale + .5);
    }
  } else {
    const gradient = context.createRadialGradient(width * .48, height * .44, 0, width * .48, height * .44, Math.max(width, height) * .8);
    gradient.addColorStop(0, "#4a4037"); gradient.addColorStop(1, "#262421");
    context.fillStyle = gradient; context.fillRect(0, 0, width, height);
  }
  if (camera.scale >= 18) {
    context.strokeStyle = "rgba(55,42,31,.12)"; context.lineWidth = 1; context.beginPath();
    for (let x = bounds.minX; x <= bounds.maxX + 1; x += 1) {
      const [sx] = boardToScreen(x, 0); context.moveTo(Math.round(sx) + .5, 0); context.lineTo(Math.round(sx) + .5, height);
    }
    for (let y = bounds.minY; y <= bounds.maxY + 1; y += 1) {
      const [, sy] = boardToScreen(0, y); context.moveTo(0, Math.round(sy) + .5); context.lineTo(width, Math.round(sy) + .5);
    }
    context.stroke();
  }
}

const lineEndpoints = (line) => [[line[1], line[2]], [line[1] + line[5] * line[3], line[2] + line[5] * line[4]]];
const rayPalette = { S: "#7fa650", A: "#d59120", B: "#3d9be9", JA: "#c77dff", JB: "#e76f91", R: "#e8b04a", C: "#55b6c8" };

function rayEnd(ray) {
  const bounds = store.manifest.bounds;
  if (ray[4] >= 0) return [ray[0] + ray[4] * ray[2], ray[1] + ray[4] * ray[3]];
  const distance = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY) * 1.5;
  return [ray[0] + distance * ray[2], ray[1] + distance * ray[3]];
}

function rayContainsPoint(ray, x, y) {
  const dx = x - ray[0]; const dy = y - ray[1];
  const distance = Math.max(Math.abs(dx), Math.abs(dy));
  return distance >= 0 && (ray[4] < 0 || distance <= ray[4])
    && dx === distance * ray[2] && dy === distance * ray[3];
}

function drawOverview() {
  const size = store.manifest.chunkSize;
  const bounds = viewBounds(camera, .08);
  let maxCount = 1;
  for (const chunk of Object.values(store.manifest.chunks)) maxCount = Math.max(maxCount, chunk.approximatePieces);
  for (const [key, chunk] of Object.entries(store.manifest.chunks)) {
    const [cx, cy] = key.split(",").map(Number);
    const [sx, top] = boardToScreen(cx * size, (cy + 1) * size);
    const [right, bottom] = boardToScreen((cx + 1) * size, cy * size);
    const alpha = .025 + .13 * Math.log1p(chunk.approximatePieces) / Math.log1p(maxCount);
    context.fillStyle = `rgba(181,136,99,${alpha})`;
    context.fillRect(sx, top, Math.max(1, right - sx), Math.max(1, bottom - top));
  }

  context.lineWidth = Math.max(.65, Math.min(1.8, camera.scale * .65));
  for (const wall of store.manifest.overview?.walls ?? []) {
    const [orientation, , fixed, start, end] = wall;
    context.strokeStyle = "rgba(227, 211, 187, .42)";
    context.beginPath();
    if (orientation === "v") {
      context.moveTo(...boardToScreen(fixed, start)); context.lineTo(...boardToScreen(fixed, end));
    } else {
      context.moveTo(...boardToScreen(start, fixed)); context.lineTo(...boardToScreen(end, fixed));
    }
    context.stroke();
  }

  for (const [templateIndex, x, y] of store.manifest.overview?.components ?? []) {
    const template = templates[templateIndex];
    if (x > bounds.maxX || x + template.width < bounds.minX
      || y > bounds.maxY || y + template.height < bounds.minY) continue;
    const [fill, stroke] = overviewPalette[template.fillColor] ?? overviewPalette.gray;
    context.fillStyle = fill; context.strokeStyle = stroke;
    context.lineWidth = template.hasHull ? 1.15 : .7;
    context.beginPath();
    if (template.hasHull && template.hull?.length > 2) {
      template.hull.forEach(([pointX, pointY], index) => {
        const screen = boardToScreen(x + pointX, y + pointY);
        if (index === 0) context.moveTo(...screen); else context.lineTo(...screen);
      });
      context.closePath();
    } else {
      const [left, top] = boardToScreen(x, y + template.height);
      const [right, bottom] = boardToScreen(x + template.width, y);
      context.rect(left, top, Math.max(.7, right - left), Math.max(.7, bottom - top));
    }
    context.fill(); context.stroke();
  }

  context.lineWidth = Math.max(.7, Math.min(2, camera.scale * .7));
  context.beginPath();
  for (const line of store.manifest.lines) {
    context.strokeStyle = line[8] === "transition" ? "rgba(214, 166, 102, .4)" : "rgba(126, 174, 199, .34)";
    const [a, b] = lineEndpoints(line); context.moveTo(...boardToScreen(...a)); context.lineTo(...boardToScreen(...b));
    context.stroke(); context.beginPath();
  }
}

function drawGuides() {
  if (!guidesVisible) return;
  context.save(); context.setLineDash(camera.scale < DETAIL_SCALE ? [] : [5, 7]);
  context.lineWidth = camera.scale < DETAIL_SCALE ? 1.7 : 1.1;
  for (const [type, rays] of Object.entries(store.manifest.registerRays)) {
    context.strokeStyle = rayPalette[type] ?? "#9dbe60";
    context.beginPath();
    for (const ray of rays) {
      context.moveTo(...boardToScreen(ray[0], ray[1]));
      context.lineTo(...boardToScreen(...rayEnd(ray)));
    }
    context.stroke();

    if (camera.scale < DETAIL_SCALE && rays.length) {
      const [labelX, labelY] = boardToScreen(rays[0][0], rays[0][1]);
      context.fillStyle = rayPalette[type] ?? "#9dbe60";
      context.font = "700 11px system-ui, sans-serif";
      context.textAlign = "center"; context.textBaseline = "middle";
      context.fillText(type, labelX, labelY);
    }
  }
  context.restore();
}

function drawPiece(x, y, piece) {
  const [sx, top] = boardToScreen(x, y + 1);
  const white = colorOf(piece) === "W";
  if (camera.scale < 9) {
    context.fillStyle = white ? "#f4f4f4" : "#2c2927";
    const inset = Math.max(.2, camera.scale * .12);
    context.fillRect(sx + inset, top + inset, Math.max(.8, camera.scale - inset * 2), Math.max(.8, camera.scale - inset * 2));
    return;
  }
  const image = pieceImages.get(piece);
  if (image) context.drawImage(image, sx, top, camera.scale, camera.scale);
  else {
    context.fillStyle = white ? "#f4f4f4" : "#2c2927";
    context.beginPath(); context.arc(sx + camera.scale / 2, top + camera.scale / 2, camera.scale * .34, 0, Math.PI * 2); context.fill();
  }
}

function landmarkPositions() {
  if (!store) return [];
  const starts = [store.manifest.markers.whiteQueenStart, ...(store.manifest.markers.registerQueens ?? [])];
  return starts.filter(Boolean).map((start, index) => {
    let position = start;
    for (const move of game.history) {
      if (move.from[0] === position[0] && move.from[1] === position[1]) position = move.to;
    }
    return { position, label: index === 0 ? "S" : `R${index}`, white: index === 0 };
  });
}

function drawLandmarks() {
  context.save(); context.textAlign = "center"; context.textBaseline = "middle";
  for (const { position, label, white } of landmarkPositions()) {
    const [x, y] = boardToScreen(position[0] + .5, position[1] + .5);
    const radius = camera.scale < DETAIL_SCALE ? 9 : Math.min(10, Math.max(4, camera.scale * .24));
    context.fillStyle = white ? "rgba(127,166,80,.94)" : "rgba(213,145,32,.94)";
    context.strokeStyle = white ? "#e8f0dc" : "#fff0c9"; context.lineWidth = 1.5;
    context.beginPath(); context.arc(x, y, radius, 0, Math.PI * 2); context.fill(); context.stroke();
    if (camera.scale < 12) {
      context.fillStyle = "#171513"; context.font = "800 9px system-ui, sans-serif"; context.fillText(label, x, y + .5);
    }
  }
  context.restore();
}

function drawConstructionSquares() {
  if (!guidesVisible) return;
  const bounds = viewBounds(camera, .02);
  const groups = store.manifest.markers.registerSquaresByRegister ?? [];
  context.save(); context.lineWidth = 1;
  groups.forEach((squares, index) => {
    context.fillStyle = ["rgba(231,165,55,.72)", "rgba(85,182,200,.72)", "rgba(199,125,255,.72)"][index];
    for (const [x, y] of squares) {
      if (x < bounds.minX || x > bounds.maxX || y < bounds.minY || y > bounds.maxY) continue;
      const screen = boardToScreen(x + .5, y + .5);
      context.beginPath(); context.arc(...screen, camera.scale < DETAIL_SCALE ? 2.2 : Math.max(2, camera.scale * .09), 0, Math.PI * 2); context.fill();
    }
  });
  context.strokeStyle = "rgba(127,166,80,.78)";
  for (const [x, y] of store.manifest.markers.inputSquares ?? []) {
    if (x < bounds.minX || x > bounds.maxX || y < bounds.minY || y > bounds.maxY) continue;
    const screen = boardToScreen(x + .5, y + .5);
    context.beginPath(); context.arc(...screen, camera.scale < DETAIL_SCALE ? 2.5 : Math.max(2.5, camera.scale * .1), 0, Math.PI * 2); context.stroke();
  }
  context.restore();
}

function drawLegalMoves() {
  if (!selected || !legalMoves.length || camera.scale < DETAIL_SCALE) return;
  const groups = new Map();
  for (const move of legalMoves) {
    const dx = Math.sign(move.x - selected[0]); const dy = Math.sign(move.y - selected[1]);
    const key = `${dx},${dy}`;
    const distance = Math.max(Math.abs(move.x - selected[0]), Math.abs(move.y - selected[1]));
    if (!groups.has(key) || groups.get(key).distance < distance) groups.set(key, { ...move, distance });
  }
  context.save(); context.lineCap = "round";
  context.strokeStyle = "rgba(105,155,45,.48)"; context.lineWidth = Math.max(3, Math.min(11, camera.scale * .24));
  context.beginPath();
  for (const move of groups.values()) {
    context.moveTo(...boardToScreen(selected[0] + .5, selected[1] + .5));
    context.lineTo(...boardToScreen(move.x + .5, move.y + .5));
  }
  context.stroke();
  for (const move of legalMoves) {
    const [x, y] = boardToScreen(move.x + .5, move.y + .5);
    const special = move.specialNames?.length;
    context.fillStyle = special ? "rgba(255,190,65,.94)" : move.capture ? "rgba(190,55,45,.82)" : "rgba(69,112,30,.78)";
    context.beginPath(); context.arc(x, y, special ? Math.max(4, camera.scale * .2) : Math.max(2.2, camera.scale * .1), 0, Math.PI * 2); context.fill();
    if (special) {
      context.strokeStyle = "#fff0b0"; context.lineWidth = 1.5; context.stroke();
    }
  }
  context.restore();
}

function drawSelection() {
  if (!selected) return;
  const [sx, top] = boardToScreen(selected[0], selected[1] + 1);
  context.fillStyle = "rgba(155,199,0,.34)"; context.fillRect(sx, top, camera.scale, camera.scale);
  context.strokeStyle = "#baca44"; context.lineWidth = Math.max(1.5, camera.scale * .07);
  context.strokeRect(sx + 1, top + 1, camera.scale - 2, camera.scale - 2);
}

function isSelectedLandmark() {
  return selected && landmarkPositions().some(({ position }) => position[0] === selected[0] && position[1] === selected[1]);
}

function annotateSpecialMoves(moves) {
  if (!isSelectedLandmark()) return moves;
  return moves.map((move) => {
    const names = new Set(specialSquareNames.get(`${move.x},${move.y}`) ?? []);
    for (const [type, rays] of Object.entries(store.manifest.registerRays)) {
      const destinationOnRay = rays.some((ray) => rayContainsPoint(ray, move.x, move.y));
      const sourceOnRay = rays.some((ray) => rayContainsPoint(ray, selected[0], selected[1]));
      if (destinationOnRay && !sourceOnRay) names.add(`${type} diagonal`);
    }
    return { ...move, specialNames: [...names] };
  });
}

async function refreshLegalMoves({ announce = false } = {}) {
  const request = ++legalRequest;
  if (!selected || !game || camera.scale < DETAIL_SCALE) {
    legalMoves = []; scheduleRender(); return;
  }
  if (announce) setStatus("Finding legal moves…");
  const moves = await game.legalMovesInBounds(selected, viewBounds(camera, .03));
  if (request !== legalRequest) return;
  legalMoves = annotateSpecialMoves(moves);
  if (announce) {
    const specialCount = legalMoves.filter((move) => move.specialNames?.length).length;
    setStatus(`${legalMoves.length.toLocaleString()} legal destination${legalMoves.length === 1 ? "" : "s"}${specialCount ? ` · ${specialCount} special` : ""}`, true);
  }
  scheduleRender();
}

function scheduleLegalRefresh() {
  if (!selected || camera.scale < DETAIL_SCALE) return;
  clearTimeout(legalRefreshTimer);
  legalRefreshTimer = setTimeout(() => refreshLegalMoves().catch(console.error), 120);
}

async function selectPiece(coordinate, message) {
  selected = coordinate;
  legalMoves = [];
  setStatus(message);
  scheduleRender();
  await refreshLegalMoves({ announce: true });
}

function render() {
  const bounds = viewBounds(camera, .05); drawBackground(bounds);
  if (!store) return;
  if (camera.scale < DETAIL_SCALE) drawOverview();
  else {
    drawLegalMoves();
    const visible = store.visiblePieces(bounds, game.removed, game.dynamic);
    for (const [x, y, piece] of visible.pieces) drawPiece(x, y, piece);
    if (visible.truncated) setStatus("Dense region · zoom in for every piece");
  }
  drawGuides(); drawConstructionSquares(); drawSelection(); drawLandmarks();
}

function fitPosition() {
  if (!store) return;
  const bounds = store.manifest.bounds; const { width, height } = viewportSize();
  requestCamera({
    x: (bounds.minX + bounds.maxX) / 2,
    y: (bounds.minY + bounds.maxY) / 2,
    scale: Math.max(.0015, Math.min((width - 70) / (bounds.maxX - bounds.minX),
      (height - 110) / (bounds.maxY - bounds.minY)) * .9),
  });
}

function updateGameUi(message = null) {
  const white = game.turn === "W";
  turnLabel.textContent = `${white ? "White" : "Black"} to move`;
  turnDot.classList.toggle("white", white); turnDot.classList.toggle("black", !white);
  moveCount.textContent = game.history.length;
  undoButton.disabled = game.history.length === 0; resetButton.disabled = game.history.length === 0;
  moveList.innerHTML = !game.history.length ? '<li class="empty">Select a piece to begin.</li>'
    : game.history.map((move) => `<li>${move.from[0]},${move.from[1]} → ${move.to[0]},${move.to[1]}${move.captured ? " ×" : ""}</li>`).join("");
  moveList.scrollTop = moveList.scrollHeight;
  if (message) setStatus(message, true);
}

async function handleSquare(x, y) {
  if (!store || camera.scale < DETAIL_SCALE) { setStatus("Zoom in to select individual pieces"); return; }
  const piece = await game.pieceAt(x, y);
  if (!selected) {
    if (piece && colorOf(piece) === game.turn) { await selectPiece([x, y], "Piece selected"); }
    else setStatus(piece ? "That piece is not on move" : "Empty square");
    scheduleRender(); return;
  }
  if (piece && colorOf(piece) === game.turn) {
    await selectPiece([x, y], "Selection changed"); return;
  }
  setStatus("Checking move…");
  const result = await game.move(selected, [x, y]);
  if (result.ok) { selected = null; legalMoves = []; legalRequest += 1; }
  updateGameUi(result.message); scheduleRender();
}

async function loadPosition(id) {
  selected = null; legalMoves = []; legalRequest += 1; setStatus("Opening position…");
  const response = await fetch(`./data/positions/${id}/manifest.json`);
  if (!response.ok) throw new Error(`Could not load position ${id}`);
  const manifest = await response.json();
  store = new PositionStore(manifest, templates, `./data/positions/${id}`); game = new SparseGame(store);
  specialSquareNames = new Map();
  for (const [index, squares] of (manifest.markers.registerSquaresByRegister ?? []).entries()) {
    for (const square of squares) specialSquareNames.set(square.join(","), [`R${index + 1} value pipe`]);
  }
  for (const square of manifest.markers.inputSquares ?? []) {
    const key = square.join(","); const names = specialSquareNames.get(key) ?? [];
    specialSquareNames.set(key, [...names, "input pipe"]);
  }
  document.querySelector("#piece-count").textContent = manifest.pieceCount.toLocaleString();
  document.querySelector("#dimensions").textContent = `${(manifest.bounds.maxX - manifest.bounds.minX).toLocaleString()} × ${(manifest.bounds.maxY - manifest.bounds.minY).toLocaleString()}`;
  const focus = manifest.markers.whiteQueenStart ?? [(manifest.bounds.minX + manifest.bounds.maxX) / 2,
    (manifest.bounds.minY + manifest.bounds.maxY) / 2];
  camera = { x: focus[0], y: focus[1], scale: 20 }; desiredCamera = { ...camera };
  landmarkButtons.forEach((button, index) => { button.disabled = !landmarkPositions()[index]; });
  updateGameUi(); await requestCamera(camera, true);
}

function resize() {
  const ratio = Math.min(devicePixelRatio || 1, 2); const { width, height } = viewportSize();
  canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0); requestCamera(desiredCamera, true);
}

canvas.addEventListener("pointerdown", (event) => {
  drag = { px: event.clientX, py: event.clientY, x: desiredCamera.x, y: desiredCamera.y, moved: false };
  canvas.setPointerCapture(event.pointerId); canvas.classList.add("dragging");
});
canvas.addEventListener("pointermove", (event) => {
  const board = screenToBoard(event.clientX, event.clientY, desiredCamera);
  coordinateOutput.value = `${Math.floor(board[0]).toLocaleString()}, ${Math.floor(board[1]).toLocaleString()}`;
  if (!drag) return;
  const dx = event.clientX - drag.px; const dy = event.clientY - drag.py;
  drag.moved ||= Math.hypot(dx, dy) > 5;
  requestCamera({ x: drag.x - dx / desiredCamera.scale, y: drag.y + dy / desiredCamera.scale, scale: desiredCamera.scale });
});
canvas.addEventListener("pointerup", (event) => {
  const wasClick = drag && !drag.moved; drag = null; canvas.classList.remove("dragging");
  if (wasClick) handleSquare(...screenToBoard(event.clientX, event.clientY, camera).map(Math.floor));
});
canvas.addEventListener("pointercancel", () => { drag = null; canvas.classList.remove("dragging"); });
canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  const before = screenToBoard(event.clientX, event.clientY, desiredCamera);
  const next = { ...desiredCamera, scale: desiredCamera.scale * Math.exp(-event.deltaY * .00135) };
  const after = screenToBoard(event.clientX, event.clientY, next);
  next.x += before[0] - after[0]; next.y += before[1] - after[1]; requestCamera(next);
}, { passive: false });

document.querySelector("#zoom-in").onclick = () => requestCamera({ ...desiredCamera, scale: desiredCamera.scale * 1.6 });
document.querySelector("#zoom-out").onclick = () => requestCamera({ ...desiredCamera, scale: desiredCamera.scale / 1.6 });
document.querySelector("#fit").onclick = fitPosition;
document.querySelector("#guides").onclick = (event) => {
  guidesVisible = !guidesVisible; event.currentTarget.classList.toggle("active", guidesVisible); scheduleRender();
};
landmarkButtons.forEach((button) => {
  button.onclick = () => {
    const landmark = landmarkPositions()[Number(button.dataset.landmark)];
    if (!landmark) return;
    selected = null; legalMoves = []; legalRequest += 1;
    requestCamera({ x: landmark.position[0] + .5, y: landmark.position[1] + .5, scale: Math.max(20, desiredCamera.scale) });
    setStatus(`${landmark.label} queen located`, true);
  };
});
undoButton.onclick = () => { if (game.undo()) { selected = null; legalMoves = []; legalRequest += 1; updateGameUi("Move undone"); scheduleRender(); } };
resetButton.onclick = () => { game.reset(); selected = null; legalMoves = []; legalRequest += 1; updateGameUi("Position reset"); scheduleRender(); };
machineSelect.onchange = () => loadPosition(machineSelect.value).catch((error) => { console.error(error); setStatus("Could not open that position"); });
addEventListener("resize", resize);

async function start() {
  const [templateResponse, catalogResponse] = await Promise.all([
    fetch("./data/templates.json"), fetch("./data/positions.json"), loadPieceImages(),
  ]);
  if (!templateResponse.ok || !catalogResponse.ok) throw new Error("Position data is unavailable");
  templates = (await templateResponse.json()).templates; catalog = (await catalogResponse.json()).positions;
  machineSelect.innerHTML = catalog.map((position) => `<option value="${position.id}">${position.label}</option>`).join("");
  machineSelect.disabled = false; resize(); await loadPosition(catalog[0].id);
}

start().catch((error) => { console.error(error); setStatus("Viewer could not start"); });
