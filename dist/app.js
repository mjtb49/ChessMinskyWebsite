import { PositionStore } from "./position-store.js";
import { SparseGame, colorOf } from "./game.js";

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
const DETAIL_SCALE = 1.6;
const glyphs = {
  pawnsW: "♙", bishopsW: "♗", knightsW: "♘", rooksW: "♖", queensW: "♕", kingsW: "♔",
  pawnsB: "♟", bishopsB: "♝", knightsB: "♞", rooksB: "♜", queensB: "♛", kingsB: "♚",
};

let templates = [];
let catalog = [];
let store = null;
let game = null;
let selected = null;
let guidesVisible = true;
let camera = { x: 0, y: 0, scale: 16 };
let desiredCamera = { ...camera };
let drag = null;
let viewRequest = 0;
let renderPending = false;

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
  } catch (error) {
    console.error(error);
    setStatus("Could not load this region");
  }
}

function drawBackground(bounds) {
  const { width, height } = viewportSize();
  context.fillStyle = "#090d12";
  context.fillRect(0, 0, width, height);
  if (camera.scale >= 7) {
    for (let x = bounds.minX; x <= bounds.maxX; x += 1) for (let y = bounds.minY; y <= bounds.maxY; y += 1) {
      const [sx, sy] = boardToScreen(x, y + 1);
      context.fillStyle = ((x + y) & 1) ? "#101820" : "#151f28";
      context.fillRect(sx, sy, camera.scale + .5, camera.scale + .5);
    }
  } else {
    const gradient = context.createRadialGradient(width * .48, height * .44, 0, width * .48, height * .44, Math.max(width, height) * .8);
    gradient.addColorStop(0, "#101923"); gradient.addColorStop(1, "#080c11");
    context.fillStyle = gradient; context.fillRect(0, 0, width, height);
  }
  if (camera.scale >= 18) {
    context.strokeStyle = "rgba(183,205,216,.09)"; context.lineWidth = 1; context.beginPath();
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

function drawOverview() {
  const size = store.manifest.chunkSize;
  let maxCount = 1;
  for (const chunk of Object.values(store.manifest.chunks)) maxCount = Math.max(maxCount, chunk.approximatePieces);
  for (const [key, chunk] of Object.entries(store.manifest.chunks)) {
    const [cx, cy] = key.split(",").map(Number);
    const [sx, top] = boardToScreen(cx * size, (cy + 1) * size);
    const [right, bottom] = boardToScreen((cx + 1) * size, cy * size);
    const alpha = .08 + .42 * Math.log1p(chunk.approximatePieces) / Math.log1p(maxCount);
    context.fillStyle = `rgba(231,184,94,${alpha})`;
    context.fillRect(sx, top, Math.max(1, right - sx), Math.max(1, bottom - top));
  }
  context.strokeStyle = "rgba(101,213,208,.2)";
  context.lineWidth = Math.max(.7, Math.min(2, camera.scale * .7)); context.beginPath();
  for (const line of store.manifest.lines) {
    const [a, b] = lineEndpoints(line); context.moveTo(...boardToScreen(...a)); context.lineTo(...boardToScreen(...b));
  }
  context.stroke();
}

function drawGuides() {
  if (!guidesVisible) return;
  context.save(); context.setLineDash([5, 7]); context.strokeStyle = "rgba(101,213,208,.34)"; context.lineWidth = 1;
  const far = Math.max(store.manifest.bounds.maxX - store.manifest.bounds.minX,
    store.manifest.bounds.maxY - store.manifest.bounds.minY) * 1.5;
  context.beginPath();
  for (const rays of Object.values(store.manifest.registerRays)) for (const ray of rays) {
    const end = ray[4] < 0 ? far : ray[4];
    context.moveTo(...boardToScreen(ray[0], ray[1]));
    context.lineTo(...boardToScreen(ray[0] + end * ray[2], ray[1] + end * ray[3]));
  }
  context.stroke(); context.restore();
}

function drawPiece(x, y, piece) {
  const [sx, top] = boardToScreen(x, y + 1);
  const centerX = sx + camera.scale / 2; const centerY = top + camera.scale / 2;
  const white = colorOf(piece) === "W";
  if (camera.scale < 9) {
    context.fillStyle = white ? "#e9dfca" : "#202a34";
    const inset = Math.max(.2, camera.scale * .12);
    context.fillRect(sx + inset, top + inset, Math.max(.8, camera.scale - inset * 2), Math.max(.8, camera.scale - inset * 2));
    return;
  }
  context.font = `${Math.max(11, camera.scale * .86)}px Georgia, serif`;
  context.textAlign = "center"; context.textBaseline = "middle";
  context.lineWidth = Math.max(1, camera.scale * .055);
  context.strokeStyle = white ? "#26313b" : "#cad7dc"; context.fillStyle = white ? "#f3ead7" : "#10171e";
  context.strokeText(glyphs[piece] ?? "•", centerX, centerY + camera.scale * .025);
  context.fillText(glyphs[piece] ?? "•", centerX, centerY + camera.scale * .025);
}

function drawSelection() {
  if (!selected) return;
  const [sx, top] = boardToScreen(selected[0], selected[1] + 1);
  context.fillStyle = "rgba(101,213,208,.2)"; context.fillRect(sx, top, camera.scale, camera.scale);
  context.strokeStyle = "#65d5d0"; context.lineWidth = Math.max(1.5, camera.scale * .07);
  context.strokeRect(sx + 1, top + 1, camera.scale - 2, camera.scale - 2);
}

function render() {
  const bounds = viewBounds(camera, .05); drawBackground(bounds);
  if (!store) return;
  if (camera.scale < DETAIL_SCALE) drawOverview();
  else {
    const visible = store.visiblePieces(bounds, game.removed, game.dynamic);
    for (const [x, y, piece] of visible.pieces) drawPiece(x, y, piece);
    if (visible.truncated) setStatus("Dense region · zoom in for every piece");
  }
  drawGuides(); drawSelection();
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
    if (piece && colorOf(piece) === game.turn) { selected = [x, y]; setStatus("Piece selected", true); }
    else setStatus(piece ? "That piece is not on move" : "Empty square");
    scheduleRender(); return;
  }
  if (piece && colorOf(piece) === game.turn) {
    selected = [x, y]; setStatus("Selection changed", true); scheduleRender(); return;
  }
  setStatus("Checking move…");
  const result = await game.move(selected, [x, y]);
  if (result.ok) selected = null;
  updateGameUi(result.message); scheduleRender();
}

async function loadPosition(id) {
  selected = null; setStatus("Opening position…");
  const response = await fetch(`./data/positions/${id}/manifest.json`);
  if (!response.ok) throw new Error(`Could not load position ${id}`);
  const manifest = await response.json();
  store = new PositionStore(manifest, templates, `./data/positions/${id}`); game = new SparseGame(store);
  document.querySelector("#piece-count").textContent = manifest.pieceCount.toLocaleString();
  document.querySelector("#dimensions").textContent = `${(manifest.bounds.maxX - manifest.bounds.minX).toLocaleString()} × ${(manifest.bounds.maxY - manifest.bounds.minY).toLocaleString()}`;
  const focus = manifest.markers.whiteQueenStart ?? [(manifest.bounds.minX + manifest.bounds.maxX) / 2,
    (manifest.bounds.minY + manifest.bounds.maxY) / 2];
  camera = { x: focus[0], y: focus[1], scale: 20 }; desiredCamera = { ...camera };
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
undoButton.onclick = () => { if (game.undo()) { selected = null; updateGameUi("Move undone"); scheduleRender(); } };
resetButton.onclick = () => { game.reset(); selected = null; updateGameUi("Position reset"); scheduleRender(); };
machineSelect.onchange = () => loadPosition(machineSelect.value).catch((error) => { console.error(error); setStatus("Could not open that position"); });
addEventListener("resize", resize);

async function start() {
  const [templateResponse, catalogResponse] = await Promise.all([fetch("./data/templates.json"), fetch("./data/positions.json")]);
  if (!templateResponse.ok || !catalogResponse.ok) throw new Error("Position data is unavailable");
  templates = (await templateResponse.json()).templates; catalog = (await catalogResponse.json()).positions;
  machineSelect.innerHTML = catalog.map((position) => `<option value="${position.id}">${position.label}</option>`).join("");
  machineSelect.disabled = false; resize(); await loadPosition(catalog[0].id);
}

start().catch((error) => { console.error(error); setStatus("Viewer could not start"); });
