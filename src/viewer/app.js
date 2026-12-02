import { PositionStore } from "../chess/position-store.js";
import { boardCameraShortcut, zoomBoardCamera } from "../ui/board-camera-shortcuts.js";
import { expandViewerTemplate } from "../chess/template-rows.js";
import { SparseGame, colorOf, kindOf } from "../chess/game.js";
import { pieceSources } from "../ui/cburnett-pieces.js";
import {
  componentDisplayName,
  componentVisibleInOverview,
  coordinateForValue,
  diagonalDisplayName,
  guideCrossesMove,
  guideIsRelevant,
  powerOfTenStride,
  registerNumber,
  repeatsValueAcrossSquares,
  structuralLineIsActive,
  valueAtCoordinate,
} from "../ui/guide-math.js";
import {
  instructionText,
  gameMachineSnapshot,
  programStates,
  stateTopCamera,
  stateLabel,
} from "../playback/abstract-machine.js";
import { CUSTOM_STORAGE_KEY, positionOptionLabel } from "./position-options.js";
import {
  canCopyPosition,
  positionClipboardBlob,
  gameClipboardBlob,
} from "./position-clipboard.js";
import {
  componentFrame,
  latestMoveCamera,
  moveFitsCamera,
  visibleMovePath,
  MoveAnimation,
  motionPoint,
  queenMoveTour,
  runQueenMoveTour,
} from "../ui/move-visuals.js";
import {
  blackInputReservedOffsets,
  blackInputBlockedOffsets,
} from "../playback/instruction-lines.js";
import { MachinePlayback } from "../playback/machine-line.js";
import { gameClockPawnTarget } from "../chess/clock-pawn.js";
import {
  PlaybackClock,
  PlaybackControls,
  playbackTiming,
  keyboardPlaybackAction,
  playbackInputPrompt,
} from "../playback/playback-controls.js";
import { registerGuidesFor } from "../playback/abstract-machine.js";
import { ProgrammedPlay, conciseProgrammedReason, yieldViewerControl } from "../playback/programmed-play.js";

const canvas = document.querySelector("#board");
const followPanels = document.querySelectorAll(".topbar,.machine-panel,.side-panel,.viewport-tools,.status-pill,.main-line-status,#strategy-alert");
const boardHint = document.getElementById("board-hint");
const context = canvas.getContext("2d", { alpha: false });
const boardTile = document.createElement("canvas");
boardTile.width = 2;
boardTile.height = 2;
const boardTileContext = boardTile.getContext("2d");
boardTileContext.fillStyle = "#f0d9b5";
boardTileContext.fillRect(0, 0, 2, 2);
boardTileContext.fillStyle = "#b58863";
boardTileContext.fillRect(1, 0, 1, 1);
boardTileContext.fillRect(0, 1, 1, 1);
const boardPattern = context.createPattern(boardTile, "repeat");
const machineSelect = document.querySelector("#machine-select");
const createPositionButton = document.querySelector("#create-position");
const positionActions = document.querySelector("#position-actions");
const duplicatePositionButton = document.querySelector("#duplicate-position");
const editPositionButton = document.querySelector("#edit-position");
const deletePositionButton = document.querySelector("#delete-position");
const deletePositionDialog = document.querySelector("#delete-position-dialog");
const coordinateOutput = document.querySelector("#coordinates");
const status = document.querySelector("#status");
const mainLineStatus = document.querySelector("#main-line-status");
const nextMoveMessage = document.getElementById("next-move-message");
const turnLabel = document.querySelector("#turn-label");
const turnDot = document.querySelector(".turn-dot");
const fiftyMoveClock = document.querySelector("#fifty-move-clock");
const fiftyMoveCount = document.querySelector("#fifty-move-count");
const jumpClockPawnButton = document.querySelector("#jump-clock-pawn");
const moveList = document.querySelector("#move-list");
const moveCount = document.querySelector("#move-count");
const jumpLastMoveButton = document.getElementById("jump-last-move");
const undoButton = document.querySelector("#undo");
const resetButton = document.querySelector("#reset-game");
const copyControls = document.querySelector("#copy-controls");
const copyButton = document.querySelector("#copy-position");
const copyGameButton = document.querySelector("#copy-game");
const copyStatus = document.querySelector("#copy-status");
let copyInProgress = false;
const landmarkButtons = [...document.querySelectorAll("[data-landmark]")];
const valueJumpForm = document.querySelector("#value-jump");
const valueDiagonal = document.querySelector("#value-diagonal");
const valueInput = document.querySelector("#value-input");
const machinePanel = document.querySelector("#machine-panel");
const machinePanelToggle = document.querySelector("#machine-panel-toggle");
const abstractMachineName = document.querySelector("#abstract-machine-name");
const abstractState = document.querySelector("#abstract-state");
const abstractInstruction = document.querySelector("#abstract-instruction");
const abstractRegisters = [
  ...document.querySelectorAll("#abstract-registers strong"),
];
const programPosition = document.querySelector("#program-position");
const programList = document.querySelector("#program-list");
const animateMoves = document.querySelector("#animate-moves");
const validatePlayback = document.querySelector("#validate-playback");
const previousLineButton = document.querySelector("#line-previous");
const nextLineButton = document.querySelector("#line-next");
const lineFollow = document.querySelector("#line-follow");
const lineChoiceControls = document.querySelector("#line-choice-controls");
const lineChoice = document.querySelector("#line-choice");
const lineInputControls = document.querySelector("#line-input-controls");
const lineInput = document.querySelector("#line-input");
const confirmInputButton = document.querySelector("#line-submit-input");
const inputSquareOffset = document.querySelector("#input-square-offset");
const whiteInputControls = document.querySelector("#white-input-controls");
const whiteIterations = document.querySelector("#white-iterations");
const confirmWhiteButton = document.querySelector("#white-submit-input");
let whiteInputVisit = null;
const speedSelect = document.querySelector("#playback-speed");
const playButton = document.querySelector("#line-play");
const nextStateButton = document.querySelector("#state-next");
const previousStateButton = document.querySelector("#state-previous");
const DETAIL_SCALE = 1.6;
const PIECE_RENDER_SCALE = 9;
const MIN_SCALE = 1e-9;
const pieceImages = new Map();
const overviewPalette = {
  gray: ["rgba(219, 199, 168, .16)", "rgba(245, 230, 205, .62)"],
  white: ["rgba(240, 217, 181, .2)", "rgba(250, 240, 222, .72)"],
  black: ["rgba(38, 36, 33, .44)", "rgba(128, 116, 102, .65)"],
  yellow: ["rgba(214, 174, 55, .24)", "rgba(239, 199, 79, .78)"],
  orange: ["rgba(208, 119, 49, .3)", "rgba(239, 148, 72, .85)"],
};

let templates = [];
let builtinTemplates = [];
let packedBuiltinTemplates;
let customMachines = [];
let positionLoading = false;
let positionLoadController = null;
let catalog = [];
let store = null;
let game = null;
let selected = null;
let selectedPiece = null;
let selectedAnalysis = false;
let selectedGuide = null;
let legalMoves = [];
let legalRays = [];
let landmarkAttackRays = [];
let landmarkAttackRequest = 0;
let landmarkAttackTask=null;
let landmarkAttackController=null;
let landmarkAttackGame=null;
let landmarkAttackVersion=-1;
let programManifest=null;
let programActiveItem=null;
let legalRequest = 0;
let boardClickRequest = 0;
let longRayRequest = 0;
let legalRefreshTimer = null;
let guidesVisible = true;
let camera = { x: 0, y: 0, scale: 16 };
let desiredCamera = { ...camera };
let drag = null;
let viewRequest = 0;
let cameraLoadingMessage = "";
let renderPending = false;
let queuedCamera = null;
let coordinateFrame = null;
let queuedCoordinate = null;
let componentPlayback = null;
let followedBlock = null;
let moveAnimation = null;
let lastMoveHighlight = null;
let renderHold = false;

let lineUiBusy = false;
let lineNotice = "";
let noticeHistoryTail = null;
let lineRequest = 0;
const playbackClock = new PlaybackClock(speedSelect.value);
const playbackControls = new PlaybackControls({
  step: () => stepNextMove(),
  previous: () => stepPreviousMove(),
  canAdvance: () => Boolean(!positionLoading && !game?.outcome && (playbackControls.stateJump || programmedPlay?.sideEnabled) && programmedPlay.current() && programmedPlay.action.ok),
  visit: () => componentPlayback?.visit ?? 0,
  clock: playbackClock,
  delay: () => playbackTiming(1).delay,
  onChange: () => {updatePlaybackUi();queueMicrotask(()=>refreshProgrammedAction());},
});

function loadPieceImages() {
  return Promise.all(
    Object.entries(pieceSources).map(
      ([piece, source]) =>
        new Promise((resolve) => {
          const image = new Image();
          image.onload = () => {
            pieceImages.set(piece, image);
            resolve();
          };
          image.onerror = resolve;
          image.src = source;
        }),
    ),
  );
}

function setStatus(message, ready = false, opponent = false) {
  status.querySelector("em").textContent = message;
  status.classList.toggle("ready", ready);
  status.classList.toggle("opponent", opponent);
}

let viewport = null;
let boardPixelRatio = 1;
function viewportSize() {
  return viewport ??= {
    width: canvas.clientWidth || innerWidth,
    height: canvas.clientHeight || innerHeight,
  };
}

function screenToBoard(px, py, view = camera) {
  const { width, height } = viewportSize();
  return [
    view.x + (px - width / 2) / view.scale,
    view.y - (py - height / 2) / view.scale,
  ];
}

function boardToScreen(x, y, view = camera) {
  const { width, height } = viewportSize();
  return [
    width / 2 + (x - view.x) * view.scale,
    height / 2 - (y - view.y) * view.scale,
  ];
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
    if (queuedCamera) {
      const target = queuedCamera;
      queuedCamera = null;
      requestCamera(target).catch(error => console.error("Could not update the camera", error));
    }
    renderPending = false;
    render();
  });
}

const normalizeCamera = (next) => ({
  x: Math.max(Number.MIN_SAFE_INTEGER, Math.min(Number.MAX_SAFE_INTEGER, next.x)),
  y: Math.max(Number.MIN_SAFE_INTEGER, Math.min(Number.MAX_SAFE_INTEGER, next.y)),
  scale: Math.min(84, Math.max(MIN_SCALE, next.scale)),
});

function queueCamera(next) {
  if (lastMoveHighlight) clearLastMoveHighlight();
  ++viewRequest;
  desiredCamera = normalizeCamera(next);
  queuedCamera = desiredCamera;
  scheduleRender();
}

function queueCoordinateReadout(board) {
  queuedCoordinate = board;
  if (coordinateFrame !== null) return;
  coordinateFrame = requestAnimationFrame(() => {
    coordinateFrame = null;
    const [x, y] = queuedCoordinate;
    coordinateOutput.value = `${Math.floor(x).toLocaleString()}, ${Math.floor(y).toLocaleString()}`;
  });
}

function clearCameraLoadingStatus() {
  if (cameraLoadingMessage && status.querySelector("em").textContent === cameraLoadingMessage)
    setStatus("Local field ready", true);
  cameraLoadingMessage = "";
}

async function requestCamera(next, peek = null, followGame = null) {
  if (lastMoveHighlight && lastMoveHighlight !== peek) clearLastMoveHighlight();
  clearCameraLoadingStatus();
  const target = normalizeCamera(next);
  queuedCamera = null;
  desiredCamera = { ...target };
  if (peek) peek.target = target;
  const request = ++viewRequest;
  if (!store || target.scale < DETAIL_SCALE) {
    store?.pinBounds();
    camera = { ...target };
    scheduleRender();
    return;
  }
  const needed = viewBounds(target, 1.25);
  store.pinBounds(
    camera.scale >= DETAIL_SCALE ? viewBounds(camera, 1.25) : null,
    needed,
  );
  const keys = store.originChunkKeys(needed);
  const missing = keys.some((key) => !store.chunkCache.has(key));
  if (!missing) {
    camera = { ...target };
    store.pinBounds(needed);
    store.evict();
    scheduleRender();
    scheduleLegalRefresh();
    return;
  }
  cameraLoadingMessage = `Resolving ${keys.length} local region${keys.length === 1 ? "" : "s"}…`;
  setStatus(cameraLoadingMessage);
  const version = followGame?.positionVersion;
  const staleMove = () => (peek && !currentLastMoveHighlight(peek)) ||
    (followGame && (followGame !== game || followGame.positionVersion !== version));
  try {
    // Pan from the displayed board while a move's destination loads.
    if (peek || followGame) desiredCamera = { ...camera };
    await store.ensureBounds(needed);
    if (request !== viewRequest) return;
    if (staleMove()) {
      desiredCamera = { ...camera };
      store.pinBounds(camera.scale >= DETAIL_SCALE ? viewBounds(camera, 1.25) : null);
      return;
    }
    camera = { ...target };
    if (peek || followGame) desiredCamera = { ...target };
    store.pinBounds(needed);
    store.evict();
    scheduleRender();
    scheduleLegalRefresh();
  } catch (error) {
    if (request !== viewRequest) return;
    desiredCamera = { ...camera };
    store.pinBounds(camera.scale >= DETAIL_SCALE ? viewBounds(camera, 1.25) : null);
    if (staleMove()) return;
    if (peek) clearLastMoveHighlight();
    console.error(error);
    setStatus("Could not load this region");
  } finally {
    if (request === viewRequest) clearCameraLoadingStatus();
  }
}

function drawBackground(bounds) {
  const { width, height } = viewportSize();
  const chessboardVisible = camera.scale >= 7;
  boardHint.classList.toggle("on-board", chessboardVisible);
  context.fillStyle = "#262421";
  context.fillRect(0, 0, width, height);
  if (chessboardVisible) {
    // Use a nearby even file and odd rank so distant register coordinates
    // retain the same tile alignment as the grid.
    const file = Math.floor(camera.x), rank = Math.floor(camera.y);
    const [originX, originY] = boardToScreen(file - file % 2, rank % 2 ? rank : rank + 1);
    const patternPeriod = camera.scale * 2;
    const offsetX = ((originX % patternPeriod) + patternPeriod) % patternPeriod;
    const offsetY = ((originY % patternPeriod) + patternPeriod) % patternPeriod;
    boardPattern.setTransform(
      new DOMMatrix([camera.scale, 0, 0, camera.scale, offsetX, offsetY]),
    );
    context.save();
    context.imageSmoothingEnabled = false;
    context.fillStyle = boardPattern;
    context.fillRect(0, 0, width, height);
    context.restore();
  } else {
    const gradient = context.createRadialGradient(
      width * 0.48,
      height * 0.44,
      0,
      width * 0.48,
      height * 0.44,
      Math.max(width, height) * 0.8,
    );
    gradient.addColorStop(0, "#4a4037");
    gradient.addColorStop(1, "#262421");
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  }
  if (camera.scale >= 18) {
    context.strokeStyle = "rgba(55,42,31,.12)";
    context.lineWidth = 1;
    context.beginPath();
    // Stop at the exact integer boundary. Beyond it x + 1 may equal x.
    for (let x = Math.max(Number.MIN_SAFE_INTEGER, bounds.minX); x <= Math.min(Number.MAX_SAFE_INTEGER, bounds.maxX + 1); x += 1) {
      const [sx] = boardToScreen(x, 0);
      context.moveTo(Math.round(sx) + 0.5, 0);
      context.lineTo(Math.round(sx) + 0.5, height);
    }
    for (let y = Math.max(Number.MIN_SAFE_INTEGER, bounds.minY); y <= Math.min(Number.MAX_SAFE_INTEGER, bounds.maxY + 1); y += 1) {
      const [, sy] = boardToScreen(0, y);
      context.moveTo(0, Math.round(sy) + 0.5);
      context.lineTo(width, Math.round(sy) + 0.5);
    }
    context.stroke();
  }
}

const lineEndpoints = (line) => [
  [line[1], line[2]],
  [line[1] + line[5] * line[3], line[2] + line[5] * line[4]],
];
const lineContainsPoint = (line, x, y) =>
  rayContainsPoint([line[1], line[2], line[3], line[4], line[5]], x, y);
const segmentIntersectsBounds = ([first, second], bounds) =>
  Math.max(first[0], second[0]) >= bounds.minX &&
  Math.min(first[0], second[0]) <= bounds.maxX &&
  Math.max(first[1], second[1]) >= bounds.minY &&
  Math.min(first[1], second[1]) <= bounds.maxY;
const rayPalette = {
  S: "#7fa650",
  A: "#d59120",
  B: "#3d9be9",
  JA: "#c77dff",
  JB: "#e76f91",
  R: "#e8b04a",
  C: "#55b6c8",
};

function rayContainsPoint(ray, x, y) {
  const dx = x - ray[0];
  const dy = y - ray[1];
  const distance = Math.max(Math.abs(dx), Math.abs(dy));
  return (
    distance >= 0 &&
    (ray[4] < 0 || distance <= ray[4]) &&
    dx === distance * ray[2] &&
    dy === distance * ray[3]
  );
}

function visibleRayRange(ray, bounds = viewBounds(camera, 0.02)) {
  let low = 0;
  let high = ray[4] < 0 ? Number.MAX_SAFE_INTEGER : ray[4];
  for (const [start, direction, min, max] of [
    [ray[0], ray[2], bounds.minX, bounds.maxX],
    [ray[1], ray[3], bounds.minY, bounds.maxY],
  ]) {
    if (direction === 0) {
      if (start < min || start > max) return null;
    } else if (direction > 0) {
      low = Math.max(low, min - start);
      high = Math.min(high, max - start);
    } else {
      low = Math.max(low, start - max);
      high = Math.min(high, start - min);
    }
  }
  return low <= high ? [Math.max(0, low), high] : null;
}

let decodedGame, decodedVersion, decodedPosition;
function currentMachineSnapshot() {
  if (game !== decodedGame || game.positionVersion !== decodedVersion) {
    decodedPosition = gameMachineSnapshot(game);
    decodedGame = game;
    decodedVersion = game.positionVersion;
  }
  return decodedPosition;
}

function currentStateIndex() {
  return store && game ? currentMachineSnapshot().stateIndex : null;
}

function overviewLabelLines(
  template,
  stateIds,
  connections,
  diagonals,
  stateInfo,
  showKind,
) {
  if (/(^|\/)bishop_lock\.txt$/.test(template.source)) return ["Bishop Lock"];
  if (/(^|\/)(wall_[^/]*|horizontal_white_input_connector)\.txt$/.test(template.source))
    return [];
  const displays = (stateIds ?? []).map((id) => stateInfo.get(id)?.[1] ?? id);
  const lines = [];
  if (displays.length)
    lines.push(
      `${displays.length === 1 ? "State" : "States"} ${displays.join(", ")}`,
    );
  if (showKind || connections?.length || diagonals?.length)
    lines.push(componentDisplayName(template.source));
  if (connections?.length) {
    lines.push(
      connections
        .map(
          ([from, to]) =>
            `${stateInfo.get(from)?.[1] ?? from}→${stateInfo.get(to)?.[1] ?? to}`,
        )
        .join(" · "),
    );
  }
  if (diagonals?.length)
    lines.push(`crosses ${diagonals.map(diagonalDisplayName).join(", ")}`);
  if (!lines.length && showKind)
    lines.push(componentDisplayName(template.source));
  return lines;
}

function drawOverviewLabel(lines, x, y, active) {
  if (!lines.length) return;
  const fontSize = lines.length === 1 ? 10 : 9;
  const lineHeight = fontSize + 3;
  context.font = `${active ? 750 : 650} ${fontSize}px "Segoe UI", Arial, sans-serif`;
  const width =
    Math.max(...lines.map((line) => context.measureText(line).width)) + 10;
  const height = lines.length * lineHeight + 5;
  context.fillStyle = active ? "rgba(66,44,13,.9)" : "rgba(27,25,23,.86)";
  context.strokeStyle = active
    ? "rgba(229,167,55,.92)"
    : "rgba(245,230,205,.42)";
  context.lineWidth = 1;
  context.beginPath();
  context.roundRect(x - width / 2, y - height / 2, width, height, 4);
  context.fill();
  context.stroke();
  context.fillStyle = active ? "#ffd98b" : "#f7efe1";
  context.textAlign = "center";
  context.textBaseline = "middle";
  lines.forEach((line, index) =>
    context.fillText(
      line,
      x,
      y + (index - (lines.length - 1) / 2) * lineHeight,
    ),
  );
}

function appendOverviewComponentPath(template, x, y) {
  if (template.hasHull && template.hull?.length > 2) {
    template.hull.forEach(([pointX, pointY], index) => {
      const screen = boardToScreen(x + pointX, y + pointY);
      if (index === 0) context.moveTo(...screen);
      else context.lineTo(...screen);
    });
    context.closePath();
    return;
  }
  const [left, top] = boardToScreen(x, y + template.height);
  const [right, bottom] = boardToScreen(x + template.width, y);
  context.rect(
    left,
    top,
    Math.max(0.7, right - left),
    Math.max(0.7, bottom - top),
  );
}

function drawOverview(labels) {
  const bounds = viewBounds(camera, 0.08);
  const activeState = currentStateIndex();
  const stateInfo = new Map(
    (store.manifest.states ?? []).map((state) => [state[0], state]),
  );

  context.strokeStyle = "rgba(227, 211, 187, .42)";
  context.lineWidth = Math.max(0.65, Math.min(1.8, camera.scale * 0.65));
  context.beginPath();
  for (const wall of store.manifest.overview?.walls ?? []) {
    const [orientation, , fixed, start, end] = wall;
    if (orientation === "v") {
      context.moveTo(...boardToScreen(fixed, start));
      context.lineTo(...boardToScreen(fixed, end));
    } else {
      context.moveTo(...boardToScreen(start, fixed));
      context.lineTo(...boardToScreen(end, fixed));
    }
  }
  context.stroke();

  const componentGroups = new Map();
  const componentLabels = [];
  for (const [templateIndex, x, y, stateIds, connections, diagonals] of store
    .manifest.overview?.components ?? []) {
    const template = templates[templateIndex];
    if (!componentVisibleInOverview(template.source)) continue;
    if (
      x > bounds.maxX ||
      x + template.width < bounds.minX ||
      y > bounds.maxY ||
      y + template.height < bounds.minY
    )
      continue;
    const [fill, stroke] =
      overviewPalette[template.fillColor] ?? overviewPalette.gray;
    const groupKey = `${template.fillColor}:${template.hasHull ? "hull" : "box"}`;
    if (!componentGroups.has(groupKey))
      componentGroups.set(groupKey, {
        fill,
        stroke,
        lineWidth: template.hasHull ? 1.15 : 0.7,
        components: [],
      });
    componentGroups.get(groupKey).components.push({ template, x, y });

    const projectedWidth = template.width * camera.scale;
    const projectedHeight = template.height * camera.scale;
    const semantic =
      stateIds?.length || connections?.length || diagonals?.length;
    const projectedExtent = Math.max(projectedWidth, projectedHeight);
    if ((semantic && projectedExtent >= 10) || projectedExtent >= 30) {
      componentLabels.push({
        template,
        x,
        y,
        stateIds,
        connections,
        diagonals,
        projectedExtent,
      });
    }
  }

  for (const group of componentGroups.values()) {
    context.fillStyle = group.fill;
    context.strokeStyle = group.stroke;
    context.lineWidth = group.lineWidth;
    context.beginPath();
    for (const component of group.components) {
      appendOverviewComponentPath(component.template, component.x, component.y);
    }
    context.fill();
    context.stroke();
  }

  for (const {
    template,
    x,
    y,
    stateIds,
    connections,
    diagonals,
    projectedExtent,
  } of componentLabels) {
    const [labelX, labelY] = boardToScreen(
      x + template.width / 2,
      y + template.height / 2,
    );
    const lines = overviewLabelLines(
      template,
      stateIds,
      connections,
      diagonals,
      stateInfo,
      projectedExtent >= 30,
    );
    labels.push(()=>drawOverviewLabel(lines,labelX,labelY,stateIds?.includes(activeState)));
  }

  const routeGroups = new Map();
  for (const line of store.manifest.lines) {
    const [a, b] = lineEndpoints(line);
    if (!segmentIntersectsBounds([a, b], bounds)) continue;
    const relevant = structuralLineIsActive(line, activeState);
    const key = `${line[8]}:${relevant}`;
    if (!routeGroups.has(key))
      routeGroups.set(key, { category: line[8], relevant, segments: [] });
    routeGroups.get(key).segments.push([a, b]);
  }
  for (const group of routeGroups.values()) {
    context.strokeStyle =
      group.category === "transition"
        ? group.relevant
          ? "rgba(231,165,55,.82)"
          : "rgba(214,166,102,.13)"
        : group.relevant
          ? "rgba(85,182,200,.82)"
          : "rgba(126,174,199,.13)";
    context.lineWidth = group.relevant
      ? Math.max(1.7, Math.min(3.2, camera.scale * 1.15))
      : Math.max(0.45, Math.min(0.9, camera.scale * 0.35));
    context.beginPath();
    for (const [a, b] of group.segments) {
      context.moveTo(...boardToScreen(a[0] + 0.5, a[1] + 0.5));
      context.lineTo(...boardToScreen(b[0] + 0.5, b[1] + 0.5));
    }
    context.stroke();
  }

  context.save();
  context.textAlign = "center";
  context.textBaseline = "bottom";
  for (const state of store.manifest.states ?? []) {
    const [, displayIndex, minX, maxX, , maxY] = state;
    if (maxX < bounds.minX || minX > bounds.maxX) continue;
    const [x, y] = boardToScreen((minX + maxX) / 2, maxY + 0.5);
    const active = state[0] === activeState;
    labels.push(()=>{
      context.save();
      context.textAlign="center";context.textBaseline="bottom";
      context.fillStyle=active?"#d59120":"rgba(244,234,217,.78)";
      context.font=`${active?800:650} 11px system-ui, sans-serif`;
      context.fillText(`${displayIndex}`,x,y-3);
      context.restore();
    });
  }
  context.restore();
}

function drawStructuralGuides() {
  if (!guidesVisible || camera.scale < DETAIL_SCALE) return;
  const bounds = viewBounds(camera, 0.03);
  const activeState = currentStateIndex();
  context.save();
  context.lineCap = "round";
  const groups = new Map();
  for (const line of store.manifest.lines) {
    if (line[8] !== "pipe" && line[8] !== "transition") continue;
    const segment = lineEndpoints(line);
    if (!segmentIntersectsBounds(segment, bounds)) continue;
    const active = structuralLineIsActive(line, activeState);
    const pipe = line[8] === "pipe";
    const key = `${pipe ? "pipe" : "transition"}:${active}`;
    if (!groups.has(key)) groups.set(key, { pipe, active, segments: [] });
    groups.get(key).segments.push(segment);
  }
  for (const group of groups.values()) {
    context.strokeStyle = group.pipe
      ? group.active
        ? "rgba(85,182,200,.82)"
        : "rgba(85,182,200,.13)"
      : group.active
        ? "rgba(231,165,55,.78)"
        : "rgba(231,165,55,.12)";
    context.lineWidth = group.active
      ? Math.max(3, Math.min(7, camera.scale * 0.22))
      : Math.max(0.8, Math.min(1.5, camera.scale * 0.05));
    context.setLineDash(group.active ? [] : [4, 7]);
    context.beginPath();
    for (const segment of group.segments) {
      context.moveTo(
        ...boardToScreen(segment[0][0] + 0.5, segment[0][1] + 0.5),
      );
      context.lineTo(
        ...boardToScreen(segment[1][0] + 0.5, segment[1][1] + 0.5),
      );
    }
    context.stroke();
    if (group.active) {
      context.strokeStyle = group.pipe
        ? "rgba(218,247,252,.72)"
        : "rgba(255,231,188,.7)";
      context.lineWidth = 1;
      context.beginPath();
      for (const segment of group.segments) {
        context.moveTo(
          ...boardToScreen(segment[0][0] + 0.5, segment[0][1] + 0.5),
        );
        context.lineTo(
          ...boardToScreen(segment[1][0] + 0.5, segment[1][1] + 0.5),
        );
      }
      context.stroke();
    }
  }
  context.restore();
}

function drawGuides(labels) {
  if (!guidesVisible) return;
  drawStructuralGuides();
  context.save();
  const activeState = currentStateIndex();
  const states = new Map(
    (store.manifest.states ?? []).map((state) => [state[0], state]),
  );
  const activeInstruction = states.get(activeState)?.[6] ?? [];
  const guideLineGroups = new Map();
  const guideLabels = [];
  for (const [type, rays] of Object.entries(store.manifest.registerRays)) {
    rays.forEach((ray, index) => {
      const range = visibleRayRange(ray);
      if (!range) return;
      const relevant = guideIsRelevant(
        type,
        index,
        ray,
        rays.length,
        activeState,
        activeInstruction,
      );
      if (camera.scale >= PIECE_RENDER_SCALE) {
        context.save();
        context.globalAlpha = relevant ? 0.28 : 0.08;
        context.fillStyle = rayPalette[type] ?? "#9dbe60";
        for (
          let distance = Math.ceil(range[0]);
          distance <= Math.floor(range[1]);
          distance += 1
        ) {
          const x = ray[0] + distance * ray[2];
          const y = ray[1] + distance * ray[3];
          const [left, top] = boardToScreen(x, y + 1);
          context.fillRect(left, top, camera.scale, camera.scale);
        }
        context.restore();
      } else {
        const close = camera.scale >= DETAIL_SCALE;
        const key = `${type}:${relevant}:${close}`;
        if (!guideLineGroups.has(key))
          guideLineGroups.set(key, { type, relevant, close, segments: [] });
        guideLineGroups.get(key).segments.push([
          [ray[0] + range[0] * ray[2] + 0.5, ray[1] + range[0] * ray[3] + 0.5],
          [ray[0] + range[1] * ray[2] + 0.5, ray[1] + range[1] * ray[3] + 0.5],
        ]);
      }
    });

    rays.forEach((ray, index) => {
      const range = visibleRayRange(ray);
      if (!range) return;
      const labelDistance =
        range[0] +
        Math.min(
          range[1] - range[0],
          (22 + index * 11) / Math.max(camera.scale, MIN_SCALE),
        );
      const labelX = ray[0] + labelDistance * ray[2] + 0.5;
      const labelY = ray[1] + labelDistance * ray[3] + 0.5;
      const label = semanticRayLabel(type, index, ray, rays, states);
      const [screenX, screenY] = boardToScreen(labelX, labelY);
      const relevant = guideIsRelevant(
        type,
        index,
        ray,
        rays.length,
        activeState,
        activeInstruction,
      );
      guideLabels.push({ type, label, screenX, screenY, relevant });
    });
  }
  for (const group of guideLineGroups.values()) {
    context.save();
    context.globalAlpha = group.relevant ? 0.96 : group.close ? 0.18 : 0.14;
    context.strokeStyle = rayPalette[group.type] ?? "#9dbe60";
    context.lineWidth = group.relevant
      ? group.close
        ? 2.7
        : 2.1
      : group.close
        ? 1
        : 0.7;
    context.setLineDash(group.close ? (group.relevant ? [7, 5] : [3, 9]) : []);
    context.beginPath();
    for (const [start, end] of group.segments) {
      context.moveTo(...boardToScreen(...start));
      context.lineTo(...boardToScreen(...end));
    }
    context.stroke();
    context.restore();
  }
  for (const { type, label, screenX, screenY, relevant } of guideLabels) {
    labels.push(()=>{
      context.save();
      context.globalAlpha = relevant ? 1 : 0.28;
      context.fillStyle = "rgba(38,36,33,.82)";
      context.beginPath();
      context.arc(screenX, screenY, 9, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = rayPalette[type] ?? "#9dbe60";
      context.font = "800 9px system-ui, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(label, screenX, screenY + 0.5);
      context.restore();
    });
  }
  context.restore();
  drawSelectedGuide(labels);
}

function semanticRayLabel(type, index, ray, rays, states = null) {
  const stateDisplay = ray[5] === null ? null : states?.get(ray[5])?.[1];
  if ((type === "JA" || type === "JB") && stateDisplay !== null)
    return `${type}${stateDisplay}`;
  if (type === "R" || type === "C")
    return diagonalDisplayName(`${type}${registerNumber(index, rays.length)}`);
  return rays.length > 1 ? `${type}${index + 1}` : type;
}

function selectedGuideSegment() {
  if (!selectedGuide) return null;
  if (selectedGuide.kind === "ray") {
    const range = visibleRayRange(selectedGuide.ray);
    if (!range) return null;
    return [
      [
        selectedGuide.ray[0] + range[0] * selectedGuide.ray[2],
        selectedGuide.ray[1] + range[0] * selectedGuide.ray[3],
      ],
      [
        selectedGuide.ray[0] + range[1] * selectedGuide.ray[2],
        selectedGuide.ray[1] + range[1] * selectedGuide.ray[3],
      ],
    ];
  }
  return lineEndpoints(selectedGuide.line);
}

function drawSelectedGuide(labels) {
  const segment = selectedGuideSegment();
  if (!segment) return;
  context.save();
  context.strokeStyle = "rgba(255,220,112,.96)";
  context.lineWidth = 4;
  context.setLineDash([]);
  context.beginPath();
  context.moveTo(...boardToScreen(segment[0][0] + 0.5, segment[0][1] + 0.5));
  context.lineTo(...boardToScreen(segment[1][0] + 0.5, segment[1][1] + 0.5));
  context.stroke();
  const [labelX, labelY] = boardToScreen(
    (segment[0][0] + segment[1][0]) / 2 + 0.5,
    (segment[0][1] + segment[1][1]) / 2 + 0.5,
  );
  const label=selectedGuide.label;
  labels.push(()=>drawOverviewLabel([label],labelX,labelY,true));
  context.restore();
}

// Rasterize each piece only once at the current on-screen resolution. A
// dense wall can repeat a single SVG thousands of times in one frame.
let spriteSize = 0;
const sprites = new Map();
function pieceSprite(piece, image) {
  const size = Math.ceil(camera.scale * boardPixelRatio);
  if (size !== spriteSize) {
    spriteSize = size;
    sprites.clear();
  }
  let sprite = sprites.get(piece);
  if (!sprite) {
    sprite = document.createElement("canvas");
    sprite.width = sprite.height = size;
    sprite.getContext("2d").drawImage(image, 0, 0, size, size);
    sprites.set(piece, sprite);
  }
  return sprite;
}

function drawPiece(x, y, piece) {
  const [sx, top] = boardToScreen(x, y + 1);
  const image = camera.scale >= PIECE_RENDER_SCALE && pieceImages.get(piece);
  if (image) {
    context.drawImage(pieceSprite(piece, image), sx, top, camera.scale, camera.scale);
    return;
  }
  const white = colorOf(piece) === "W";
  if (camera.scale < PIECE_RENDER_SCALE) {
    context.fillStyle = white ? "#f4f4f4" : "#2c2927";
    const inset = Math.max(0.2, camera.scale * 0.12);
    context.fillRect(
      sx + inset,
      top + inset,
      Math.max(0.8, camera.scale - inset * 2),
      Math.max(0.8, camera.scale - inset * 2),
    );
    return;
  }
  context.fillStyle = white ? "#f4f4f4" : "#2c2927";
  context.beginPath();
  context.arc(sx + camera.scale / 2, top + camera.scale / 2, camera.scale * 0.34, 0, Math.PI * 2);
  context.fill();
}

function landmarkTargets() {
  if (!store || !game) return [];
  const { positions, capturedPositions } = currentMachineSnapshot();
  return positions.map((position, index) => {
    const target = position ?? capturedPositions[index];
    return target && {
      position: target,
      captured: !position,
      index,
      label: index === 0 ? "S" : `R${index}`,
      white: index === 0,
    };
  });
}

function landmarkPositions() {
  return landmarkTargets().filter((landmark) => landmark && !landmark.captured);
}

function drawLandmarks() {
  context.save();
  context.textAlign = "center";
  context.textBaseline = "middle";
  for (const { position, label, white } of landmarkPositions()) {
    if (
      moveAnimation?.game === game &&
      position[0] === moveAnimation.move.to[0] &&
      position[1] === moveAnimation.move.to[1]
    )
      continue;
    const [x, y] = boardToScreen(position[0] + 0.5, position[1] + 0.5);
    const radius =
      camera.scale < DETAIL_SCALE
        ? 9
        : Math.min(10, Math.max(4, camera.scale * 0.24));
    context.fillStyle = white ? "rgba(127,166,80,.94)" : "rgba(213,145,32,.94)";
    context.strokeStyle = white ? "#e8f0dc" : "#fff0c9";
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    if (camera.scale < 12) {
      context.fillStyle = "#171513";
      context.font = "800 9px system-ui, sans-serif";
      context.fillText(label, x, y + 0.5);
    }
  }
  context.restore();
}

async function refreshLandmarkAttackRays() {
  const request=++landmarkAttackRequest;
  landmarkAttackController?.abort();
  const controller=new AbortController(),signal=controller.signal;
  landmarkAttackController=controller;
  // Decoration is expendable: wait for a quiet board and cancel, rather than
  // queueing obsolete ray work behind moves or drawing an old queen's origin.
  const task=(async()=>{
    do {
      await new Promise(resolve=>{
        const finish=()=>{signal.removeEventListener("abort",cancel);resolve();};
        const timer=setTimeout(finish,120);
        const cancel=()=>{clearTimeout(timer);finish();};
        signal.addEventListener("abort",cancel,{once:true});
      });
      signal.throwIfAborted();
    } while(moveAnimation || renderHold || lineUiBusy);
    if(store && game) {
      const currentGame=game,version=game.positionVersion,tail=game.history.at(-1);
      const current=()=>!signal.aborted && request===landmarkAttackRequest && currentGame===game
        && version===game.positionVersion && tail===game.history.at(-1);
      const attacks=(await Promise.all(landmarkPositions().map(async landmark=>{
        const piece=await currentGame.pieceAt(...landmark.position);
        signal.throwIfAborted();
        if(kindOf(piece)!=="queen")return null;
        const rays=await currentGame.slidingRayLimits(landmark.position,piece,{background:true,signal,maxDistance:32});
        return {...landmark,piece,rays:rays.filter(ray=>ray.distance>0)};
      }))).filter(Boolean);
      signal.throwIfAborted();
      if(!current())return;
      landmarkAttackGame=currentGame;landmarkAttackVersion=version;
      landmarkAttackRays=attacks;scheduleRender();
      // Keep the verified local preview while longer searches run. Promote
      // each queen independently, so one distant/open ray delays no others.
      await Promise.all(attacks.map(async attack=>{
        const rays=await currentGame.slidingRayLimits(attack.position,attack.piece,{background:true,signal});
        if(!current())return;
        landmarkAttackRays=landmarkAttackRays.map(previous=>previous.index===attack.index
          ? {...attack,rays:rays.filter(ray=>ray.distance>0)} : previous);
        scheduleRender();
      }));
    }
  })();
  landmarkAttackTask=task;
  try {await task;}
  catch(error) {if(error.name!=="AbortError")throw error;}
  finally {
    if(landmarkAttackController===controller) {
      landmarkAttackController=null;landmarkAttackTask=null;
    }
  }
}

function drawLandmarkAttacks() {
  if (!landmarkAttackRays.length || moveAnimation || renderHold || lineUiBusy
    || landmarkAttackGame!==game || landmarkAttackVersion!==game.positionVersion) return;
  const colors = [
    "rgba(127,166,80,.52)",
    "rgba(231,165,55,.42)",
    "rgba(85,182,200,.4)",
    "rgba(199,125,255,.38)",
  ];
  context.save();
  context.lineCap = "round";
  context.setLineDash([]);
  context.lineWidth =
    camera.scale < DETAIL_SCALE
      ? 1.8
      : Math.max(1.5, Math.min(4, camera.scale * 0.11));
  landmarkAttackRays.forEach((attack) => {
    context.strokeStyle = colors[attack.index] ?? colors[1];
    context.beginPath();
    for (const ray of attack.rays) {
      const range = visibleRayRange([
        attack.position[0],
        attack.position[1],
        ray.dx,
        ray.dy,
        ray.infinite ? -1 : ray.distance,
        null,
      ]);
      if (!range) continue;
      context.moveTo(
        ...boardToScreen(
          attack.position[0] + ray.dx * range[0] + 0.5,
          attack.position[1] + ray.dy * range[0] + 0.5,
        ),
      );
      context.lineTo(
        ...boardToScreen(
          attack.position[0] + ray.dx * range[1] + 0.5,
          attack.position[1] + ray.dy * range[1] + 0.5,
        ),
      );
    }
    context.stroke();
  });
  context.restore();
}

function valueSpacing() {
  const group = store.manifest.markers.registerSquaresByRegister?.find(
    (squares) => squares.length > 1,
  );
  return group
    ? Math.max(
        Math.abs(group[1][0] - group[0][0]),
        Math.abs(group[1][1] - group[0][1]),
      )
    : 40;
}

function activeInputRay() {
  const rays = store.manifest.registerRays.S ?? [];
  const activeState = currentStateIndex();
  return rays.find((ray) => ray[5] === activeState) ?? rays[0] ?? null;
}

function inputBaseForRay(ray) {
  let result = null;
  for (const square of store.manifest.markers.inputSquares ?? []) {
    if (!rayContainsPoint(ray, ...square)) continue;
    const distance = Math.max(
      Math.abs(square[0] - ray[0]),
      Math.abs(square[1] - ray[1]),
    );
    if (!result || distance < result.distance)
      result = { coordinate: square, distance };
  }
  return result?.coordinate ?? null;
}

function valueGuides() {
  if (!store) return [];
  const result = [];
  const rays = store.manifest.registerRays.R ?? [];
  const groups = store.manifest.markers.registerSquaresByRegister ?? [];
  const spacing = valueSpacing();
  const activeState = currentStateIndex();
  const activeInstruction =
    store.manifest.states.find((state) => state[0] === activeState)?.[6] ?? [];
  groups.forEach((squares, machineIndex) => {
    const rayIndex = rays.length - 1 - machineIndex;
    const ray = rays[rayIndex];
    if (ray && squares[0])
      result.push({
        name: `R${machineIndex + 1}`,
        ray,
        base: squares[0],
        spacing,
        continuous: repeatsValueAcrossSquares(`R${machineIndex + 1}`),
        relevant: guideIsRelevant(
          "R",
          rayIndex,
          ray,
          rays.length,
          activeState,
          activeInstruction,
        ),
      });
  });
  const inputRay = activeInputRay();
  const inputBase = inputRay && inputBaseForRay(inputRay);
  if (inputRay && inputBase)
    result.push({
      name: "S",
      ray: inputRay,
      base: inputBase,
      spacing,
      continuous: repeatsValueAcrossSquares("S"),
      relevant: guideIsRelevant(
        "S",
        0,
        inputRay,
        store.manifest.registerRays.S?.length ?? 1,
        activeState,
        activeInstruction,
      ),
    });
  return result;
}

function visibleValueRange(guide, bounds = viewBounds(camera, 0.02)) {
  const ray = [
    guide.base[0],
    guide.base[1],
    guide.ray[2],
    guide.ray[3],
    -1,
    guide.ray[5],
  ];
  const range = visibleRayRange(ray, bounds);
  if (!range) return null;
  return [
    Math.max(0, Math.ceil(range[0] / guide.spacing)),
    Math.floor(range[1] / guide.spacing),
    range,
  ];
}

function drawConstructionSquares() {
  const labels=[];
  if (!guidesVisible) return labels;
  const bounds = viewBounds(camera, 0.02);
  const palette = ["#e7a537", "#55b6c8", "#c77dff", "#7fa650"];
  context.save();
  context.lineWidth = 1;
  valueGuides().forEach((guide, guideIndex) => {
    const valueRange = visibleValueRange(guide, bounds);
    if (!valueRange) return;
    const [minimum, maximum, rayRange] = valueRange;
    const color = palette[guideIndex] ?? "#e7a537";
    if (camera.scale >= PIECE_RENDER_SCALE && guide.continuous) {
      for (
        let distance = Math.ceil(rayRange[0]);
        distance <= Math.floor(rayRange[1]);
        distance += 1
      ) {
        const x = guide.base[0] + guide.ray[2] * distance;
        const y = guide.base[1] + guide.ray[3] * distance;
        const value = Math.floor(distance / guide.spacing);
        const [left, top] = boardToScreen(x, y + 1);
        context.fillStyle = `${color}${guide.relevant ? "38" : "18"}`;
        context.fillRect(left, top, camera.scale, camera.scale);
        context.strokeStyle = `${color}${guide.relevant ? "a8" : "4a"}`;
        context.strokeRect(
          left + 0.5,
          top + 0.5,
          camera.scale - 1,
          camera.scale - 1,
        );
        if (camera.scale >= 16) {
          labels.push({text:String(value),x:left+camera.scale/2,y:top+camera.scale/2,relevant:guide.relevant,continuous:true});
        }
      }
      return;
    }
    const stride = powerOfTenStride(camera.scale, guide.spacing);
    const first = Math.ceil(minimum / stride) * stride;
    for (let value = first; value <= maximum; value += stride) {
      const [x, y] = coordinateForValue(
        guide.base,
        [guide.ray[2], guide.ray[3]],
        guide.spacing,
        value,
      );
      const [screenX, screenY] = boardToScreen(x + 0.5, y + 0.5);
      if (camera.scale >= PIECE_RENDER_SCALE) {
        const [left, top] = boardToScreen(x, y + 1);
        context.fillStyle = `${color}${guide.relevant ? "48" : "18"}`;
        context.fillRect(left, top, camera.scale, camera.scale);
        context.strokeStyle = `${color}${guide.relevant ? "ff" : "4a"}`;
        context.strokeRect(
          left + 0.5,
          top + 0.5,
          camera.scale - 1,
          camera.scale - 1,
        );
      } else {
        context.save();
        context.globalAlpha = guide.relevant ? 1 : 0.22;
        context.fillStyle = color;
        context.beginPath();
        context.arc(screenX, screenY, 3.2, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }
      labels.push({text:`${guide.name} ${value.toLocaleString()}`,x:screenX,y:screenY-12,relevant:guide.relevant});
    }
  });
  context.restore();
  return labels;
}

function drawConstructionNumbers(labels=[]) {
  for(const label of labels) {
    context.save();
    if(label.continuous) {
      context.font=`700 ${Math.min(12,camera.scale*0.42)}px "Segoe UI", sans-serif`;
      context.textAlign="center";context.textBaseline="middle";
      context.fillStyle=label.relevant?"rgba(24,22,20,.88)":"rgba(24,22,20,.4)";
      context.fillText(label.text,label.x,label.y);
    } else {
      context.globalAlpha=label.relevant?1:0.32;
      drawOverviewLabel([label.text],label.x,label.y,false);
    }
    context.restore();
  }
}

function isOpponentSelection() {
  return Boolean(selectedPiece && game && (game.outcome || colorOf(selectedPiece) !== game.turn));
}

function drawLegalMoves() {
  if (!selected || (!legalRays.length && !legalMoves.length)) return;
  const opponent = isOpponentSelection();
  context.save();
  context.lineCap = "round";
  context.strokeStyle = opponent
    ? "rgba(190,55,45,.64)"
    : selectedAnalysis
      ? "rgba(61,155,233,.64)"
      : "rgba(105,155,45,.62)";
  context.lineWidth =
    camera.scale < DETAIL_SCALE
      ? 2.2
      : Math.max(3, Math.min(11, camera.scale * 0.24));
  context.beginPath();
  for (const ray of legalRays) {
    const visibleRange = visibleRayRange([
      selected[0],
      selected[1],
      ray.dx,
      ray.dy,
      ray.infinite ? -1 : ray.distance,
      null,
    ]);
    if (!visibleRange) continue;
    const distance = ray.infinite ? visibleRange[1] : ray.distance;
    context.moveTo(...boardToScreen(selected[0] + 0.5, selected[1] + 0.5));
    context.lineTo(
      ...boardToScreen(
        selected[0] + ray.dx * distance + 0.5,
        selected[1] + ray.dy * distance + 0.5,
      ),
    );
  }
  context.stroke();
  context.setLineDash([7, 7]);
  context.strokeStyle = opponent
    ? "rgba(190,55,45,.42)"
    : selectedAnalysis
      ? "rgba(61,155,233,.42)"
      : "rgba(105,155,45,.42)";
  context.lineWidth =
    camera.scale < DETAIL_SCALE
      ? 1.8
      : Math.max(2, Math.min(7, camera.scale * 0.16));
  context.beginPath();
  for (const ray of legalRays.filter((candidate) => candidate.open)) {
    const visibleRange = visibleRayRange([
      selected[0],
      selected[1],
      ray.dx,
      ray.dy,
      -1,
      null,
    ]);
    if (!visibleRange) continue;
    context.moveTo(
      ...boardToScreen(
        selected[0] + ray.dx * ray.distance + 0.5,
        selected[1] + ray.dy * ray.distance + 0.5,
      ),
    );
    context.lineTo(
      ...boardToScreen(
        selected[0] + ray.dx * visibleRange[1] + 0.5,
        selected[1] + ray.dy * visibleRange[1] + 0.5,
      ),
    );
  }
  context.stroke();
  context.setLineDash([]);
  for (const move of legalMoves) {
    const [x, y] = boardToScreen(move.x + 0.5, move.y + 0.5);
    const special = move.specialNames?.length;
    if (camera.scale < DETAIL_SCALE && !special) continue;
    context.fillStyle = opponent
      ? "rgba(190,55,45,.82)"
      : special
        ? "rgba(255,190,65,.94)"
        : move.capture
          ? "rgba(190,55,45,.82)"
          : "rgba(69,112,30,.78)";
    context.beginPath();
    context.arc(
      x,
      y,
      special
        ? Math.max(4, camera.scale * 0.2)
        : Math.max(2.2, camera.scale * 0.1),
      0,
      Math.PI * 2,
    );
    context.fill();
    if (special) {
      context.strokeStyle = opponent ? "#ffc3bd" : "#fff0b0";
      context.lineWidth = 1.5;
      context.stroke();
    }
  }
  context.restore();
}

function updateLegalRays(moves, bounds) {
  const kind = kindOf(selectedPiece);
  if (!["bishop", "rook", "queen"].includes(kind)) {
    legalRays = [];
    return;
  }
  const groups = new Map();
  for (const move of moves) {
    const dx = Math.sign(move.x - selected[0]);
    const dy = Math.sign(move.y - selected[1]);
    const distance = Math.max(
      Math.abs(move.x - selected[0]),
      Math.abs(move.y - selected[1]),
    );
    const key = `${dx},${dy}`;
    if (!groups.has(key) || groups.get(key).distance < distance)
      groups.set(key, { dx, dy, distance, capture: move.capture });
  }
  legalRays = [...groups.values()].map((ray) => {
    const nextX = selected[0] + ray.dx * (ray.distance + 1);
    const nextY = selected[1] + ray.dy * (ray.distance + 1);
    const nextOutside =
      nextX < bounds.minX ||
      nextX > bounds.maxX ||
      nextY < bounds.minY ||
      nextY > bounds.maxY;
    return { ...ray, open: !ray.capture && nextOutside };
  });
}

async function resolveLongRays() {
  const request = ++longRayRequest;
  const source = selected ? [...selected] : null;
  if (
    !source ||
    !selectedPiece ||
    !["bishop", "rook", "queen"].includes(kindOf(selectedPiece))
  )
    return;
  let rays;
  try {rays=await game.slidingRayLimits(source,selectedPiece,{background:true});}
  catch(error) {if(error.name==="AbortError")return;throw error;}
  if (
    request !== longRayRequest ||
    !selected ||
    selected[0] !== source[0] ||
    selected[1] !== source[1]
  )
    return;
  legalRays = rays
    .filter((ray) => ray.distance > 0)
    .map((ray) => ({ ...ray, open: false }));
  scheduleRender();
}

function drawSelection() {
  if (!selected) return;
  const opponent = isOpponentSelection();
  const [sx, top] = boardToScreen(selected[0], selected[1] + 1);
  context.fillStyle = opponent ? "rgba(190,55,45,.34)" : "rgba(155,199,0,.34)";
  context.fillRect(sx, top, camera.scale, camera.scale);
  context.strokeStyle = opponent ? "#d9534f" : "#baca44";
  context.lineWidth = Math.max(1.5, camera.scale * 0.07);
  context.strokeRect(sx + 1, top + 1, camera.scale - 2, camera.scale - 2);
}

function isSelectedLandmark() {
  return (
    selected &&
    landmarkPositions().some(
      ({ position }) =>
        position[0] === selected[0] && position[1] === selected[1],
    )
  );
}

function annotateSpecialMoves(moves) {
  if (!isSelectedLandmark()) return moves;
  const states = new Map(
    (store.manifest.states ?? []).map((state) => [state[0], state]),
  );
  const activeState = currentStateIndex();
  const activeInstruction = states.get(activeState)?.[6] ?? [];
  const numberedGuides = valueGuides();
  const relevantPipes = store.manifest.lines.filter(
    (line) => line[8] === "pipe" && structuralLineIsActive(line, activeState),
  );
  return moves.map((move) => {
    const names = new Set();
    for (const guide of numberedGuides) {
      const value = valueAtCoordinate(
        guide.base,
        [guide.ray[2], guide.ray[3]],
        guide.spacing,
        move.x,
        move.y,
        guide.continuous,
      );
      const eligible = guide.name.startsWith("R") || guide.relevant;
      if (
        eligible &&
        value !== null &&
        guideCrossesMove(
          selected,
          [move.x, move.y],
          [guide.ray[2], guide.ray[3]],
        )
      ) {
        names.add(`${guide.name} value ${value.toLocaleString()}`);
      }
    }
    for (const [type, rays] of Object.entries(store.manifest.registerRays)) {
      rays.forEach((ray, index) => {
        const alwaysSpecial = ["R", "C", "A", "B"].includes(type);
        const relevant = guideIsRelevant(
          type,
          index,
          ray,
          rays.length,
          activeState,
          activeInstruction,
        );
        if (!alwaysSpecial && !relevant) return;
        const destinationOnRay = rayContainsPoint(ray, move.x, move.y);
        if (
          destinationOnRay &&
          guideCrossesMove(selected, [move.x, move.y], [ray[2], ray[3]])
        ) {
          names.add(
            `${semanticRayLabel(type, index, ray, rays, states)} diagonal`,
          );
        }
      });
    }
    for (const line of relevantPipes) {
      if (
        lineContainsPoint(line, move.x, move.y) &&
        guideCrossesMove(selected, [move.x, move.y], [line[3], line[4]])
      )
        names.add("current-state pipe");
    }
    return { ...move, specialNames: [...names] };
  });
}

async function refreshLegalMoves({ announce = false } = {}) {
  const request = ++legalRequest;
  if (!selected || !game || camera.scale < DETAIL_SCALE) {
    scheduleRender();
    return;
  }
  const bounds = viewBounds(camera, 0.03);
  if (announce) {
    const opponent = isOpponentSelection();
    setStatus(game.outcome ? "Game ended." : opponent ? "Opponent's move" : "Finding legal moves…", false, opponent);
  }
  const moves = await game.legalMovesInBounds(selected, bounds, {
    analysis: selectedAnalysis,
  });
  if (request !== legalRequest) return;
  legalMoves = annotateSpecialMoves(moves);
  updateLegalRays(legalMoves, bounds);
  resolveLongRays().catch((error) =>
    console.error("Could not resolve long move rays", error),
  );
  if (announce) {
    const opponent = isOpponentSelection();
    const specialCount = legalMoves.filter(
      (move) => move.specialNames?.length,
    ).length;
    setStatus(
      game.outcome
        ? "Game ended."
        : opponent
          ? "Opponent's move"
          : `${legalMoves.length.toLocaleString()} legal destination${legalMoves.length === 1 ? "" : "s"}${specialCount ? ` · ${specialCount} special` : ""}`,
      !opponent,
      opponent,
    );
  }
  scheduleRender();
}

function scheduleLegalRefresh() {
  if (!selected || camera.scale < DETAIL_SCALE) return;
  clearTimeout(legalRefreshTimer);
  legalRefreshTimer = setTimeout(
    () => refreshLegalMoves().catch(console.error),
    120,
  );
}

async function selectPiece(coordinate, piece, message) {
  selectedGuide = null;
  selected = coordinate;
  selectedPiece = piece;
  selectedAnalysis = Boolean(game.outcome) || colorOf(piece) !== game.turn;
  legalMoves = [];
  legalRays = [];
  longRayRequest += 1;
  const opponent = isOpponentSelection();
  setStatus(game.outcome ? "Game ended." : opponent ? "Opponent's move" : message, false, opponent);
  scheduleRender();
  await refreshLegalMoves({ announce: true });
}

let pieceFrame = null;
function piecesForFrame(bounds) {
  const cached = pieceFrame;
  if (cached?.game === game && cached.version === game.positionVersion &&
    cached.bounds.minX === bounds.minX && cached.bounds.maxX === bounds.maxX &&
    cached.bounds.minY === bounds.minY && cached.bounds.maxY === bounds.maxY) return cached.visible;
  const visible = store.visiblePieces(bounds, game.removed, game.dynamic);
  // Resize can paint a newly exposed area before its placement chunks load.
  // Only a complete field is reusable across animation and overlay frames.
  if (store.originChunkKeys(bounds).every(key => store.chunkCache.has(key))) {
    pieceFrame = {game, version:game.positionVersion, bounds, visible};
  } else pieceFrame = null;
  return visible;
}

function render() {
  if (renderHold) return;
  const bounds = viewBounds(camera, 0.05);
  drawBackground(bounds);
  if (!store) return;
  const labels=[];
  if (camera.scale < DETAIL_SCALE) drawOverview(labels);
  // Board guides and move rays sit beneath the pieces; selection and actor
  // labels remain on top so they stay readable.
  drawGuides(labels);
  strategyUi?.frame(bounds,camera.scale,context,boardToScreen);
  const squareNumbers=drawConstructionSquares();
  drawConstructionNumbers(squareNumbers);
  drawLandmarkAttacks();
  drawLegalMoves();
  drawComponentPlayback(labels);
  if (camera.scale >= DETAIL_SCALE) {
    const visible = piecesForFrame(bounds);
    for (const [x, y, piece] of visible.pieces) {
      if (
        moveAnimation?.game === game &&
        x === moveAnimation.move.to[0] &&
        y === moveAnimation.move.to[1] &&
        piece === moveAnimation.move.piece
      )
        continue;
      drawPiece(x, y, piece);
    }
    if (visible.truncated) setStatus("Dense region · zoom in for every piece");
  }
  drawSelection();
  drawMoveAnimation();
  drawLandmarks();
  drawBoardLabels(labels);
}

function drawBoardLabels(labels) {
  // Collect while drawing geometry, then paint all text/badges above both
  // static and animated pieces. No second geometry or piece-loading pass.
  context.save();
  context.globalAlpha=1;context.setLineDash([]);
  for(const draw of labels)draw();
  context.restore();
}

function finishMoveAnimation() {
  const animation = moveAnimation;
  moveAnimation = null;
  animation?.finish();
  scheduleRender();
}

async function showMoveAnimation(move, cameraEdge = move.edge) {
  finishMoveAnimation();
  const enabled =
    animateMoves.checked &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches &&
    !document.hidden;
  const timing = playbackTiming(1);
  const animation = enabled ? new MoveAnimation(game, move, timing.duration) : null;
  moveAnimation = animation;
  renderHold = false;
  scheduleRender();
  updatePlaybackUi();
  try {
    const framing = focusPlayback(false, cameraEdge, move);
    const frame = await (animation ? Promise.race([framing, animation.finished]) : framing);
    if (!animation || moveAnimation !== animation || animation.game !== game)
      return;
    let tour = null;
    if (frame && lineFollow.checked)
      tour = queenMoveTour(move, viewBounds(camera, 0.02), frame.camera, viewportSize());
    if (tour) {
      animation.phase = "tour-framing";
      const returnToComponent = () => animation.game === game && animation.version === game.positionVersion &&
        !positionLoading && !animation.cameraTakenOver && (!moveAnimation || moveAnimation === animation);
      const touring = runQueenMoveTour(tour, {
        setCamera: target => requestCamera(target, null, animation.game),
        isActive: () => moveAnimation === animation && animation.game === game,
        isCurrent: returnToComponent,
        animate: async (path, phase) => {
          setStatus(
            phase === "pawn"
              ? "50-move prevention pawn"
              : `Black queen · ${phase}`,
          );
          animation.lead =
            phase === "departure" || phase === "pawn" ? timing.lead : 0;
          animation.tail =
            phase === "arrival" || phase === "pawn" ? timing.tail : 0;
          const done = animation.startSegment(phase, path, playbackClock.now());
          scheduleRender();
          await done;
        },
      });
      await Promise.race([touring, animation.finished]);
      if (moveAnimation === animation) finishMoveAnimation();
      if (returnToComponent()) setStatus("Back at White's state queen");
      return;
    }
  } catch (error) {
    if (moveAnimation === animation) finishMoveAnimation();
    throw error;
  }
  if (!animation || moveAnimation !== animation || animation.game !== game)
    return;
  const path = visibleMovePath(
    move.from,
    move.to,
    viewBounds(camera, 0.02),
  );
  const finished = animation.startSegment("moving", path, playbackClock.now());
  scheduleRender();
  await finished;
}

function drawMoveAnimation() {
  const animation = moveAnimation;
  if (!animation || animation.game !== game) return;
  const elapsed =
    animation.started === null ? 0 : playbackClock.now() - animation.started;
  const progress =
    animation.started === null
      ? 0
      : Math.max(0, (elapsed - (animation.lead ?? 0)) / animation.duration);
  if (!animation.touring && progress >= 1) {
    drawPiece(...animation.move.to, animation.move.piece);
    finishMoveAnimation();
    return;
  }
  const path = animation.path;
  const point = path
    ? motionPoint(path, progress)
    : animation.started === null
      ? animation.move.from
      : null;
  context.save();
  if (path) {
    context.strokeStyle = "rgba(255,211,92,.9)";
    context.lineWidth = 2.5;
    context.setLineDash([]);
    context.beginPath();
    context.moveTo(...boardToScreen(path.from[0] + 0.5, path.from[1] + 0.5));
    context.lineTo(...boardToScreen(point[0] + 0.5, point[1] + 0.5));
    context.stroke();
  }
  if (point) drawPiece(...point, animation.move.piece);
  else {
    const { from, to } = animation.move;
    const label = `Offscreen move: ${from.join(", ")} → ${to.join(", ")}`;
    context.textAlign = "center";
    context.font = "700 13px system-ui";
    context.lineWidth = 4;
    context.strokeStyle = "#262421";
    context.strokeText(label, viewportSize().width / 2, 135);
    context.fillStyle = "#ffe5a0";
    context.fillText(label, viewportSize().width / 2, 135);
  }
  context.restore();
  if (
    animation.touring &&
    animation.started !== null &&
    elapsed >=
      (animation.lead ?? 0) + animation.duration + (animation.tail ?? 0)
  ) {
    animation.finishSegment();
  } else scheduleRender();
}

function updatePlaybackUi() {
  const historyTail = game?.history.at(-1) ?? null;
  if (displayedStop && !programmedPlay.current(displayedStop)) {
    displayedStop = null;
    document.getElementById("strategy-alert").hidden = true;
  }
  if (lastMoveHighlight && !currentLastMoveHighlight(lastMoveHighlight)) clearLastMoveHighlight();
  if (historyTail !== noticeHistoryTail) {
    lineNotice = "";
    noticeHistoryTail = historyTail;
  }
  const busy =
    positionLoading ||
    renderHold ||
    lineUiBusy ||
    Boolean(moveAnimation) ||
    playbackControls.busy;
  validatePlayback.disabled = busy || playbackControls.running;
  if (componentPlayback)
    componentPlayback.validateMoves = validatePlayback.checked;
  componentPlayback?.sync();
  if (
    componentPlayback?.needsWhiteInput &&
    whiteInputVisit !== componentPlayback.whiteInputKey
  ) {
    whiteInputVisit = componentPlayback.whiteInputKey;
    whiteIterations.value = "1";
  }
  if (componentPlayback?.whiteInputCount != null)
    whiteIterations.value = String(componentPlayback.whiteInputCount);
  if (componentPlayback?.machine)
    componentPlayback.whiteIterations =
      /^[1-9]\d*$/.test(whiteIterations.value.trim()) &&
      Number.isSafeInteger(Number(whiteIterations.value))
        ? Number(whiteIterations.value)
        : null;
  const action = programmedPlay?.current() ? programmedPlay.action : null;
  const needsBlackInput = (componentPlayback?.needsInput || action?.blackInput) && !action?.endsGame;
  const needsWhiteInput = componentPlayback?.needsWhiteInput && !action?.endsGame;
  const choices = componentPlayback?.choices ?? [];
  const branching =
    choices.length > 1 && !choices.every((move) => move.edge.equivalent);
  const choiceKey = branching
    ? `${componentPlayback.active?.instance.key ?? componentPlayback.instance.key}:${componentPlayback.active?.node ?? componentPlayback.node}`
    : "";
  if (lineChoice.dataset.node !== choiceKey) {
    lineChoice.dataset.node = choiceKey;
    lineChoice.replaceChildren(
      new Option("Choose a continuation…", ""),
      ...choices.map(
        (move) =>
          new Option(
            move.edge.branch === "repeat"
              ? "Repeat WHITE state (+1)"
              : move.edge.branch === "continue"
                ? "Continue to next state"
                : move.edge.text,
            move.edge.id,
          ),
      ),
    );
  }
  lineChoiceControls.hidden =
    !branching || Boolean(action?.endsGame || componentPlayback?.automaticWhiteChoice?.());
  lineChoice.disabled = busy;
  lineInputControls.hidden = !needsBlackInput;
  lineInput.disabled = busy;
  inputSquareOffset.disabled = busy;
  const spacing = store
    ? (registerGuidesFor(store.manifest)[0]?.spacing ?? 40)
    : 40;
  const reserved = store ? blackInputReservedOffsets(store.manifest) : [];
  const blocked = store ? blackInputBlockedOffsets(store.manifest) : [];
  const offsetKey = `${spacing}:${reserved}:${blocked}`;
  if (inputSquareOffset.dataset.offsets !== offsetKey) {
    const selected = inputSquareOffset.value;
    const options = Array.from({ length: spacing }, (_, offset) => {
      const option = new Option(
        `${offset}${blocked.includes(offset) ? " (blocked)" : reserved.includes(offset) ? " (reserved)" : ""}`,
        String(offset),
      );
      option.disabled = reserved.includes(offset) || blocked.includes(offset);
      return option;
    });
    inputSquareOffset.replaceChildren(...options);
    inputSquareOffset.value = options.some(
      (option) => option.value === selected && !option.disabled,
    )
      ? selected
      : (options.find((option) => !option.disabled)?.value ?? "");
    inputSquareOffset.dataset.offsets = offsetKey;
  }
  document.querySelector("#input-offset-note").textContent = reserved.length
    ? `Offsets ${reserved.join(" and ")} are reserved for R2/R3 and cannot be chosen.`
    : "Choose a square within this value interval.";
  const blockedOffsetNote = document.querySelector("#input-blocked-offset-note");
  blockedOffsetNote.hidden = !blocked.length;
  blockedOffsetNote.textContent = blocked.length
    ? `Offsets ${blocked.join(" and ")} are blocked by the JB barrier pawns because this machine contains a JZDEC state.`
    : "";
  document.querySelector('label[for="input-square-offset"]').textContent =
    `Square within the S value interval (0–${spacing - 1})`;
  whiteInputControls.hidden =
    Boolean(action?.endsGame) || !componentPlayback?.machine ||
    Boolean(componentPlayback.paused) ||
    componentPlayback.complete ||
    (!componentPlayback.needsWhiteInput &&
      (componentPlayback.requireWhiteInput ||
        store.manifest.states.find(
          (state) => state[0] === currentStateIndex(),
        )?.[6]?.[0] !== "readwhite"));
  whiteIterations.disabled = busy;
  whiteIterations.readOnly = Boolean(
    componentPlayback?.requireWhiteInput && !componentPlayback.needsWhiteInput,
  );
  confirmWhiteButton.hidden = !needsWhiteInput;
  confirmWhiteButton.textContent = componentPlayback?.whiteInputMovePending
    ? "Confirm input & next move"
    : "Confirm input";
  confirmWhiteButton.disabled =
    busy ||
    !needsWhiteInput ||
    componentPlayback.whiteIterations === null;
  const prompt = action?.blackInput ? {field:"line-input",message:action.reason}
    : !action?.endsGame && playbackInputPrompt(componentPlayback, {
    choice: lineChoice.value,
    whiteIterationsVisible: !whiteInputControls.hidden,
  });
  for (const controls of [
    lineInputControls,
    lineChoiceControls,
    whiteInputControls,
  ])
    controls.classList.toggle(
      "needs-input",
      Boolean(prompt && controls.querySelector(`#${prompt.field}`)),
    );
  confirmInputButton.disabled = busy || !needsBlackInput;
  nextLineButton.textContent =
    needsBlackInput || needsWhiteInput
      ? "Submit input →"
      : "Move →";
  const canPause = playbackControls.stateJump || programmedPlay?.bothAutomatic;
  playButton.textContent = canPause ? "❚❚ Pause" : "▶ Play";
  playButton.setAttribute("aria-pressed", String(Boolean(canPause)));
  playButton.disabled =
    !playbackControls.stateJump && !programmedPlay?.automaticEnabled && (busy || !game || Boolean(game.outcome));
  const navigationBusy = busy || playbackControls.running;
  previousLineButton.disabled =
    navigationBusy ||
    !componentPlayback ||
    game.history.length <= componentPlayback.baseLength ||
    Boolean(componentPlayback.paused && !componentPlayback.deviation);
  nextLineButton.disabled = navigationBusy || !game || Boolean(game.outcome) ||
    (needsWhiteInput && confirmWhiteButton.disabled) ||
    (!needsBlackInput && !needsWhiteInput &&
      (!programmedPlay?.current() || !programmedPlay.action.ok));
  nextStateButton.disabled =
    navigationBusy ||
    !componentPlayback?.machine ||
    Boolean(componentPlayback.paused) ||
    componentPlayback.complete ||
    !action?.ok ||
    needsBlackInput ||
    needsWhiteInput;
  previousStateButton.disabled =
    navigationBusy || !componentPlayback?.machine || !componentPlayback.steps;
  machineSelect.disabled = !catalog.length || (busy && !positionLoadController);
  createPositionButton.disabled =
    busy || !catalog.length;
  jumpLastMoveButton.disabled = !historyTail || positionLoading || renderHold || (lineUiBusy && !moveAnimation);
  const customPosition = customMachines.some(
    ({ id }) => id === store?.manifest.id,
  );
  duplicatePositionButton.disabled =
    busy ||
    !store ||
    Boolean(store.manifest.tutorial);
  editPositionButton.hidden = !customPosition;
  deletePositionButton.hidden = !customPosition;
  editPositionButton.disabled = busy || !customPosition;
  deletePositionButton.disabled = busy || !customPosition;
  if (game) {
    undoButton.disabled = busy || !game.history.length;
    resetButton.disabled = busy || !game.history.length;
  }
  const evaluation = programmedPlay?.evaluate() ?? {kind:"loading",title:"Preparing position",reason:"Loading the machine."};
  mainLineStatus.querySelector("strong").textContent = evaluation.title;
  if (evaluation.kind === "mainline") {
    // Authored explanations include why the move is forced. Keep the full
    // description of the same position-scoped action used by Move and preview.
    const description = action?.ok
      ? `Next — ${game.turn === "W" ? "White" : "Black"}: ${action.reason ?? action.edge?.text ?? ""}`
      : componentPlayback?.explanation ?? action?.reason ?? evaluation.reason;
    const input = !action?.ok ? prompt?.message ?? prompt?.title ?? (action?.input ? action.reason : "") : "";
    mainLineStatus.querySelector("em").textContent = [...new Set([description, input, lineNotice].filter(Boolean))].join(" ");
  } else {
    mainLineStatus.querySelector("em").textContent = conciseProgrammedReason(lineNotice || prompt?.message || prompt?.title || evaluation.reason);
  }
  nextMoveMessage.textContent = action?.ok
    ? `Next: ${game.turn==="W"?"White":"Black"}${action.kind==="dummy"?" dummy move":""} (${action.from.join(", ")}) → (${action.to.join(", ")})${action.captured ? " — capture" : ""}.`
    : action?.input ? "Next: confirm the required input." : action?.deviatorTurn ? action.reason : action?.terminal ? "No next move." : action ? "No programmed next move." : "Checking the next programmed move…";
  nextMoveMessage.disabled = positionLoading || Boolean(game?.outcome) || !action?.ok || !Array.isArray(action.from);
  nextMoveMessage.title = nextMoveMessage.disabled ? "" : "Center the camera on the piece that will move next";
  mainLineStatus.dataset.kind = evaluation.kind;
  for(const side of ["B","W"])automaticControls[side].checked=Boolean(programmedPlay?.automatic[side]);
  lineFollow.disabled = !game || positionLoading;
  if (!prompt) delete mainLineStatus.dataset.presented;
  else if (!busy && mainLineStatus.dataset.presented !== prompt.field) {
    mainLineStatus.dataset.presented = prompt.field;
    document.getElementById(prompt.field)?.scrollIntoView({ block: "nearest" });
  }
  if(!busy && game && !programmedPlay.current() && !programmedPlay.pending)
    queueMicrotask(()=>refreshProgrammedAction());
}

function clearLastMoveHighlight() {
  clearTimeout(lastMoveHighlight?.timer);
  lastMoveHighlight = null;
  scheduleRender();
}

function currentLastMoveHighlight(peek) {
  return peek && peek === lastMoveHighlight && !positionLoading && peek.game === game &&
    peek.version === game.positionVersion && peek.move === game.history.at(-1);
}

function moveCameraRegion() {
  const viewport = viewportSize();
  const board = { left: 0, top: 0, right: Math.min(innerWidth, viewport.width), bottom: Math.min(innerHeight, viewport.height) };
  const panels = Array.from(followPanels, panel => panel.getBoundingClientRect());
  return { viewport, board, panels };
}

async function focusLastMove(highlight = false, region = null) {
  const move = game?.history.at(-1);
  if (!move || positionLoading) return;
  const { viewport, board, panels } = region ?? moveCameraRegion();
  const target = latestMoveCamera(move, viewport, board, panels, Math.max(20, desiredCamera.scale),
    PIECE_RENDER_SCALE, highlight ? camera : null);
  if (!target) return;
  if (!highlight) {
    followedBlock = null;
    return requestCamera(target, null, game);
  }
  const peek = { game, move, version: game.positionVersion };
  clearTimeout(lastMoveHighlight?.timer);
  lastMoveHighlight = peek;
  if (target === camera) {
    // An earlier navigation may still be queued or loading. Keep the displayed view.
    ++viewRequest;
    queuedCamera = null;
    desiredCamera = { ...camera };
    if (cameraLoadingMessage) {
      store?.pinBounds(viewBounds(camera, 1.25));
      store?.evict();
      clearCameraLoadingStatus();
    }
  } else {
    followedBlock = null;
    await requestCamera(target, peek);
    if (lastMoveHighlight !== peek) return;
    if (!currentLastMoveHighlight(peek)) return clearLastMoveHighlight();
  }
  peek.timer = setTimeout(() => {
    if (lastMoveHighlight === peek) clearLastMoveHighlight();
  }, 1500);
  scheduleRender();
}

async function focusPlayback(force = false, edge = null, shownMove = game?.history.at(-1)) {
  if ((!force && !lineFollow.checked) || programmedPlay.isDummyMove(game?.history.at(-1))) return;
  let region;
  if (shownMove && camera.scale >= PIECE_RENDER_SCALE) {
    region = moveCameraRegion();
    if (moveFitsCamera(shownMove, region.viewport, region.board, region.panels, PIECE_RENDER_SCALE, camera)) return;
  }
  if (!componentPlayback || componentPlayback.paused || game?.outcome) {
    await focusLastMove(false, region);
    return;
  }
  const instance = edge?.instance ?? componentPlayback.instance;
  if (!instance) return;
  const frame = componentFrame(
    instance,
    edge ?? componentPlayback.lastEdge ?? componentPlayback.choices[0]?.edge,
    region?.viewport ?? viewportSize(),
  );
  const atFrame = camera.x === frame.camera.x && camera.y === frame.camera.y && camera.scale === frame.camera.scale;
  if (force || frame.key !== followedBlock || !atFrame) {
    followedBlock = frame.key;
    await requestCamera(frame.camera, null, game);
  }
  return frame;
}

function drawMoveHighlight(move, played) {
  const path = visibleMovePath(move.from, move.to, viewBounds(camera, 0.02));
  if (!path) return;
  context.strokeStyle = played ? "#49d8ec" : "#f3c95c";
  context.lineWidth = played ? 5 : 3;
  context.setLineDash(played ? [] : [7, 5]);
  context.beginPath();
  context.moveTo(...boardToScreen(path.from[0] + 0.5, path.from[1] + 0.5));
  context.lineTo(...boardToScreen(path.to[0] + 0.5, path.to[1] + 0.5));
  context.stroke();
  context.setLineDash([]);
  if (played) {
    const [x, y] = boardToScreen(move.to[0], move.to[1] + 1);
    const inset = Math.min(1.5, camera.scale / 4);
    context.fillStyle = "rgba(73,216,236,.30)";
    context.fillRect(x, y, camera.scale, camera.scale);
    context.lineWidth = 2 * inset;
    context.strokeRect(x + inset, y + inset, camera.scale - 2 * inset, camera.scale - 2 * inset);
  } else {
    context.beginPath();
    context.arc(...boardToScreen(move.to[0] + 0.5, move.to[1] + 0.5),
      Math.max(5, Math.min(12, camera.scale * 0.38)), 0, Math.PI * 2);
    context.stroke();
  }
}

function drawComponentPlayback(boardLabels) {
  const played = lastMoveHighlight?.timer && currentLastMoveHighlight(lastMoveHighlight) ? lastMoveHighlight.move : null;
  if (game?.outcome && !played) return;
  const instance = !game?.outcome && componentPlayback?.instance;
  context.save();
  if (instance && !componentPlayback.paused && instance.line.passThrough) {
    const route = instance.line.passThrough;
    const world = (point) =>
      point.map((value, axis) => value + instance.origin[axis]);
    const path = visibleMovePath(
      world(route.from),
      world(route.to),
      viewBounds(camera, 0.02),
    );
    if (path) {
      context.strokeStyle = "rgba(115,215,232,.7)";
      context.lineWidth = 2;
      context.setLineDash([3, 6]);
      context.beginPath();
      context.moveTo(...boardToScreen(path.from[0] + 0.5, path.from[1] + 0.5));
      context.lineTo(...boardToScreen(path.to[0] + 0.5, path.to[1] + 0.5));
      context.stroke();
      context.setLineDash([]);
    }
  }
  if (played) drawMoveHighlight(played, true);
  if (!game?.outcome && !moveAnimation && programmedPlay?.current() && programmedPlay.action.ok)
    drawMoveHighlight(programmedPlay.action, false);
  if (instance && !componentPlayback.paused && camera.scale >= PIECE_RENDER_SCALE) {
    context.textAlign = "left";
    context.textBaseline = "bottom";
    context.font = "700 13px system-ui, sans-serif";
    const labels = ["increment", "instruction"].includes(instance.line.entry)
      ? Object.keys(instance.line.squares)
          .map((name) => [
            name,
            instance.line.labels?.[name] ??
              (name.endsWith("-alpha")
                ? "α"
                : name.endsWith("-beta")
                  ? "β"
                  : name.endsWith("-1")
                    ? "1"
                    : name.endsWith("-2")
                      ? "2"
                      : name.replace("-tempo", "")),
          ])
      : Object.keys(instance.line.squares)
          .map((name) => [
            name,
            instance.line.labels?.[name] ??
              {
                alpha: "α",
                beta: "β",
                gamma: "γ",
                delta: "δ",
                epsilon: "ε",
                zeta: "ζ",
              }[name] ??
              name,
          ]);
    for (const [name, label] of labels) {
      const square = instance.square(name);
      const [x, y] = boardToScreen(square[0], square[1] + 1);
      context.strokeStyle = "rgba(243,201,92,.8)";
      context.lineWidth = 1.5;
      context.strokeRect(x + 1, y + 1, camera.scale - 2, camera.scale - 2);
      boardLabels.push(()=>{
        context.save();
        context.textAlign="left";context.textBaseline="bottom";
        context.font="700 13px system-ui, sans-serif";
        context.strokeStyle="#262421";context.lineWidth=4;
        context.strokeText(label,x+2,y-2);
        context.fillStyle="#ffe5a0";
        context.fillText(label,x+2,y-2);
        context.restore();
      });
    }
  }
  context.restore();
}

function fitPosition() {
  if (!store) return;
  const bounds = store.manifest.bounds;
  const { width, height } = viewportSize();
  queueCamera({
    x: (bounds.minX + bounds.maxX) / 2,
    y: (bounds.minY + bounds.maxY) / 2,
    scale: Math.max(
      MIN_SCALE,
      Math.min(
        (width - 70) / (bounds.maxX - bounds.minX),
        (height - 110) / (bounds.maxY - bounds.minY),
      ) * 0.9,
    ),
  });
}

function updateMachineUi() {
  if (!store || !game) return;
  const manifest = store.manifest;
  const snapshot = currentMachineSnapshot();
  componentPlayback?.sync();
  const offLine = Boolean(componentPlayback?.paused) || !componentPlayback;
  const shownChapter = componentPlayback?.machine
    ? componentPlayback.chapters.at(
        componentPlayback.active?.steps === 0 &&
          componentPlayback.chapters.length > 1
          ? -2
          : -1,
      )
    : null;
  const chapter = shownChapter?.context;
  const inTransition =
    chapter && ["departure", "transition", "arrival"].includes(chapter.phase);
  const whiteDeparture =
    chapter?.phase === "departure" &&
    manifest.states.find((state) => state[0] === chapter.state)?.[6]?.[0] ===
      "readwhite";
  let transitionFrom = chapter?.state;
  let transitionTo = chapter?.target;
  if (chapter?.phase === "arrival") {
    const chapterIndex = componentPlayback.chapters.indexOf(shownChapter);
    // The snapshot may already name the destination at the arrival's last move.
    transitionFrom = componentPlayback.chapters[chapterIndex - 1]?.context.state;
    transitionTo = chapter.state;
  } else if (whiteDeparture) {
    const count = componentPlayback.whiteInputCount ?? componentPlayback.whiteIterations;
    const branch = shownChapter.playback.selectedBranch ??
      (count == null ? null : (chapter.whiteIteration ?? 1) < count ? "repeat" : "continue");
    transitionTo = branch === "repeat"
      ? chapter.state
      : branch === "continue" ? chapter.target : null;
  }
  const active =
    manifest.states.find((state) => state[0] === snapshot.stateIndex) ?? null;
  abstractMachineName.textContent =
    manifest.label ?? manifest.machine ?? "Minsky program";
  abstractState.textContent = offLine
    ? "Not following main line"
    : inTransition
      ? `In transition\n${transitionFrom == null ? "?" : stateLabel(manifest, transitionFrom)} → ${transitionTo == null ? "?" : stateLabel(manifest, transitionTo)}`
      : active
        ? stateLabel(manifest, active[0])
        : "in transit";
  abstractInstruction.textContent = offLine
    ? "The board is in manual play; its decoded values are not a verified machine execution."
    : chapter?.phase === "arrival"
      ? `Approaching ${stateLabel(manifest, chapter.state)}. The program state changes on entry.`
      : whiteDeparture
        ? shownChapter.playback.selectedBranch === "repeat"
          ? `Returning to ${stateLabel(manifest, chapter.state)} for another increment.`
          : shownChapter.playback.selectedBranch === "continue"
            ? `Leaving for ${stateLabel(manifest, chapter.target)}.`
            : "White can choose to repeat this state or continue to the next state."
        : inTransition
          ? `Travelling from ${stateLabel(manifest, chapter.state)} to ${stateLabel(manifest, chapter.target)}.`
          : active
            ? instructionText(manifest, active[6])
            : "The state queen has not entered a state block yet.";
  abstractRegisters.forEach((element, index) => {
    element.textContent = offLine
      ? "—"
      : (snapshot.registers[index]?.toLocaleString() ?? "—");
    element.title = offLine
      ? "Machine execution is not being followed"
      : `Last value on R${index + 1}: ${snapshot.registers[index]?.toLocaleString() ?? "unknown"}`;
  });

  if (programManifest !== manifest) {
    const visibleStates = programStates(manifest);
    programPosition.textContent = `${manifest.states.length.toLocaleString()} state${manifest.states.length === 1 ? "" : "s"}`;
    const fragment = document.createDocumentFragment();
    for (const state of visibleStates) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.state = state[0];
      const label = stateLabel(manifest, state[0]);
      const boardLabel = `Z${state[1]}`;
      button.title = label === boardLabel ? `Locate state ${label}` : `Locate state ${label} (${boardLabel} on board)`;
      const name = document.createElement("b");
      name.textContent = `${label}:`;
      const instruction = document.createElement("span");
      instruction.textContent = instructionText(manifest, state[6]);
      button.append(name, instruction);
      item.append(button);
      fragment.append(item);
    }
    programList.replaceChildren(fragment);
    programManifest = manifest;
    programActiveItem = null;
  }
  const activeItem = offLine || snapshot.stateIndex == null ? null
    : programList.querySelector(`button[data-state="${snapshot.stateIndex}"]`)?.parentElement;
  if (activeItem !== programActiveItem) {
    programActiveItem?.classList.remove("active");
    activeItem?.classList.add("active");
    activeItem?.scrollIntoView({block: "nearest"});
    programActiveItem = activeItem;
  }
}

const displayedMoves = [];
function updateMoveList(history) {
  let shared = Math.min(history.length, displayedMoves.length);
  // Undo retains the original move objects up to the branch point.
  while (shared && displayedMoves[shared - 1] !== history[shared - 1]) shared--;
  if (shared === displayedMoves.length && shared === history.length) return;
  if (!shared) moveList.replaceChildren();
  else for (let i = displayedMoves.length; i > shared; i--) moveList.lastElementChild.remove();
  displayedMoves.length = shared;
  for (let i = shared; i < history.length; i++) {
    const move = history[i], item = document.createElement("li");
    item.textContent = `${move.from.join(",")} → ${move.to.join(",")}${move.captured ? " ×" : ""}`;
    moveList.append(item);
    displayedMoves.push(move);
  }
  if (!history.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "No moves played yet.";
    moveList.append(empty);
  }
  moveList.scrollTop = moveList.scrollHeight;
}

function updateGameUi(message = null) {
  const white = game.turn === "W";
  const drawn = game.outcome?.reason === "fifty-move";
  const winner =
    game.outcome?.reason === "king-capture" ? game.outcome.winner : null;
  turnLabel.textContent = winner
    ? `${winner === "W" ? "White" : "Black"} wins · king captured`
    : drawn
      ? "Draw · 50-move rule"
      : `${white ? "White" : "Black"} to move`;
  turnDot.classList.toggle("white", !winner && !drawn && white);
  turnDot.classList.toggle("black", !winner && !drawn && !white);
  turnDot.classList.toggle("draw", drawn);
  turnDot.classList.toggle("win", Boolean(winner));
  fiftyMoveClock.hidden = store.manifest.fiftyMoveRule !== true;
  fiftyMoveCount.textContent = `${game.halfmoves} / 100`;
  jumpClockPawnButton.disabled = !gameClockPawnTarget(game);
  moveCount.textContent = game.history.length;
  undoButton.disabled = game.history.length === 0;
  resetButton.disabled = game.history.length === 0;
  updateMoveList(game.history);
  updateMachineUi();
  updatePlaybackUi();
  queueMicrotask(()=>refreshProgrammedAction());
  if (message) setStatus(message, true);
}

function screenDistanceToSegment(px, py, start, end) {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const lengthSquared = dx * dx + dy * dy;
  const amount =
    lengthSquared === 0
      ? 0
      : Math.max(
          0,
          Math.min(
            1,
            ((px - start[0]) * dx + (py - start[1]) * dy) / lengthSquared,
          ),
        );
  return Math.hypot(
    px - (start[0] + amount * dx),
    py - (start[1] + amount * dy),
  );
}

function nearestVisibleGuide(px, py) {
  if (!guidesVisible) return null;
  const activeState = currentStateIndex();
  const states = new Map(
    (store.manifest.states ?? []).map((state) => [state[0], state]),
  );
  let nearest = null;
  const consider = (candidate, segment) => {
    const start = boardToScreen(segment[0][0] + 0.5, segment[0][1] + 0.5);
    const end = boardToScreen(segment[1][0] + 0.5, segment[1][1] + 0.5);
    const distance = screenDistanceToSegment(px, py, start, end);
    if (distance <= 11 && (!nearest || distance < nearest.distance))
      nearest = { ...candidate, distance };
  };
  for (const [type, rays] of Object.entries(store.manifest.registerRays))
    rays.forEach((ray, index) => {
      const range = visibleRayRange(ray);
      if (!range) return;
      consider(
        {
          kind: "ray",
          ray,
          label: semanticRayLabel(type, index, ray, rays, states),
        },
        [
          [ray[0] + range[0] * ray[2], ray[1] + range[0] * ray[3]],
          [ray[0] + range[1] * ray[2], ray[1] + range[1] * ray[3]],
        ],
      );
    });
  const bounds = viewBounds(camera, 0.02);
  for (const line of store.manifest.lines) {
    if (line[8] !== "pipe") continue;
    const display = states.get(line[9])?.[1];
    const segment = lineEndpoints(line);
    if (!segmentIntersectsBounds(segment, bounds)) continue;
    consider(
      {
        kind: "line",
        line,
        label: display === undefined ? "pipe" : `State ${display} pipe`,
      },
      segment,
    );
  }
  if (nearest) delete nearest.distance;
  return nearest;
}

function clearPieceSelection() {
  selected = null;
  selectedPiece = null;
  selectedAnalysis = false;
  legalMoves = [];
  legalRays = [];
  legalRequest += 1;
  longRayRequest += 1;
  boardClickRequest += 1;
  clearTimeout(legalRefreshTimer);
}

function deselectPiece() {
  clearPieceSelection();
  setStatus("Local field ready", true);
  scheduleRender();
}

async function handleCanvasClick(px, py) {
  if (positionLoading || !game) return;
  programmedPlay.setAutomatic(game.turn,false);
  playbackControls.pause();
  if (lineUiBusy || moveAnimation || renderHold) return;
  const request = ++boardClickRequest;
  const activeGame = game;
  const [x, y] = screenToBoard(px, py, camera).map(Math.floor);
  if (strategyUi ? strategyUi.inspect([x,y]) : strategyInspect.checked) return;
  if (camera.scale >= PIECE_RENDER_SCALE) {
    const piece = await activeGame.pieceAt(x, y);
    if (game !== activeGame || positionLoading || request !== boardClickRequest) return;
    if (selected || piece) {
      await handleSquare(x, y, piece);
      return;
    }
  }
  const guide = nearestVisibleGuide(px, py);
  if (guide) {
    clearPieceSelection();
    selectedGuide = guide;
    setStatus(`${guide.label} selected`, true);
    scheduleRender();
    return;
  }
  deselectPiece();
}

async function handleSquare(x, y, piece) {
  if (positionLoading || lineUiBusy || moveAnimation || renderHold) return;
  if (!store || camera.scale < PIECE_RENDER_SCALE) {
    deselectPiece();
    return;
  }
  const activeGame = game;
  if (!selected) {
    if (piece)
      await selectPiece(
        [x, y],
        piece,
        "Piece selected",
      );
    else deselectPiece();
    scheduleRender();
    return;
  }
  if (selected[0] === x && selected[1] === y) {
    deselectPiece();
    return;
  }
  if (
    piece &&
    (colorOf(piece) === colorOf(selectedPiece) ||
      selectedAnalysis)
  ) {
    await selectPiece(
      [x, y],
      piece,
      "Selection changed",
    );
    return;
  }
  if (selectedAnalysis) {
    deselectPiece();
    return;
  }
  const from = [...selected];
  const request = lineRequest;
  const current = () => game === activeGame && request === lineRequest && !positionLoading;
  strategyUi?.cancel();
  deselectPiece();
  renderHold = true;
  updatePlaybackUi();
  try {
    const result = await programmedPlay.move(from, [x, y]);
    if (!current()) return;
    if (result.ok) {
      refreshLandmarkAttackRays().catch((error) =>
        console.error("Could not refresh landmark attacks", error),
      );
    }
    updateGameUi();
    scheduleRender();
    if (result.ok) {
      if (componentPlayback?.machine) await componentPlayback.prepare();
      if (!current()) return;
      updateMachineUi();
      const move = game.history.at(-1);
      await showMoveAnimation({ ...move, edge: componentPlayback?.paused ? null : componentPlayback?.lastEdge });
      if (current()) updatePlaybackUi();
    }
  } finally {
    if (game === activeGame && request === lineRequest) {
      renderHold = false;
      scheduleRender();
      updatePlaybackUi();
    }
  }
  if(current()) await refreshProgrammedAction();
}

function updateCopyButtons() {
  const available = canCopyPosition(store?.manifest);
  for (const button of [copyButton, copyGameButton]) {
    button.disabled = !available || copyInProgress;
    button.setAttribute("aria-disabled", String(button.disabled));
  }
}

function updatePositionControls() {
  const manifest = store.manifest;
  machineSelect.value = manifest.id;
  machinePanel.hidden =
    Boolean(manifest.tutorial) && manifest.tutorialKind !== "increment";
  copyControls.hidden = Boolean(manifest.tutorial);
  updateCopyButtons();
  copyStatus.textContent = "";
  document.querySelector("#piece-count").textContent =
    manifest.pieceCount.toLocaleString();
  document.querySelector("#dimensions").textContent =
    `${(manifest.bounds.maxX - manifest.bounds.minX).toLocaleString()} × ${(manifest.bounds.maxY - manifest.bounds.minY).toLocaleString()}`;
  landmarkButtons.forEach((button) => {
    button.disabled = !landmarkTargets()[Number(button.dataset.landmark)];
  });
}

async function readData(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`Could not load ${url}`);
  return response.json();
}

async function readExampleManifest(entry, options) {
  if (!entry.viewerManifest) return readData(`./data/positions/${entry.id}/manifest.json`, options);
  const {readViewerManifest} = await import("../chess/viewer-manifest.js");
  return readViewerManifest(entry, options);
}

async function loadPosition(id, builtPosition = null) {
  positionLoadController?.abort();
  lineRequest += 1;
  lineUiBusy = false;
  renderHold = false;
  finishMoveAnimation();
  const controller = new AbortController();
  positionLoadController = controller;
  positionLoading = true;
  pauseAutomatic();
  disposeWhiteResponder(store);
  updatePlaybackUi();
  try {
    let nextStore;
    const custom = customMachines.find((record) => record.id === id);
    if (builtPosition) {
      nextStore = new PositionStore(
        builtPosition.manifest,
        builtPosition.templates,
        custom ? "./" : `./data/positions/${id}`,
        builtPosition.chunks ?? null,
        { reuseTemplateIndexes: builtPosition.templates === builtinTemplates },
      );
    } else if (custom) {
      setStatus("Building saved position…");
      const {buildCustomMachine} = await import("./custom-machines.js");
      const position = await buildCustomMachine(
        custom.definition,
        id,
        controller.signal,
      );
      nextStore = new PositionStore(
        position.manifest,
        position.templates,
        "./",
        position.chunks,
      );
    } else {
      const entry = catalog.find(position => position.id === id) ?? {id};
      const manifest = await readExampleManifest(entry, {signal: controller.signal});
      nextStore = new PositionStore(
        manifest,
        builtinTemplates,
        `./data/positions/${id}`,
        null,
        { reuseTemplateIndexes: true },
      );
    }
    if (controller.signal.aborted) return;
    // Keep the previous game and its playback together until the replacement
    // is ready. A later selection can still fail while this one is attaching.
    if (nextStore.templates === builtinTemplates) nextStore.packedTemplates = packedBuiltinTemplates;
    const nextGame = new SparseGame(nextStore);
    let playback = null, playbackNotice = "";
    setStatus("Opening position…");
    try {
      playback = await MachinePlayback.attach(nextGame, {
        validateMoves: validatePlayback.checked,
        requireWhiteInput: true,
      });
    } catch (error) {
      playbackNotice = error.message;
    }
    if (controller.signal.aborted) return;
    pauseAutomatic();
    renderHold = false;
    finishMoveAnimation();
    followedBlock = null;
    const request = ++lineRequest;
    viewRequest += 1;
    componentPlayback = playback;
    noticeHistoryTail = null;
    lineNotice = playbackNotice;
    copyControls.hidden = true;
    copyStatus.textContent = "";
    selectedGuide = null;
    clearPieceSelection();
    landmarkAttackRays = [];
    landmarkAttackRequest += 1;
    const manifest = nextStore.manifest;
    store = nextStore;
    templates = store.templates;
    game = nextGame;
    updatePositionControls();
    const focus = manifest.markers.whiteQueenStart ?? [
      (manifest.bounds.minX + manifest.bounds.maxX) / 2,
      (manifest.bounds.minY + manifest.bounds.maxY) / 2,
    ];
    camera = { x: focus[0], y: focus[1], scale: 20 };
    desiredCamera = { ...camera };
    landmarkButtons.forEach((button) => {
      button.disabled = !landmarkTargets()[Number(button.dataset.landmark)];
    });
    updateGameUi();
    await requestCamera(camera);
    if (request !== lineRequest) return;
    refreshLandmarkAttackRays().catch((error) =>
      console.error("Could not resolve landmark attacks", error),
    );
  } catch (error) {
    if (!controller.signal.aborted) throw error;
  } finally {
    if (positionLoadController === controller) {
      positionLoading = false;
      positionLoadController = null;
      programmedPlay.invalidate();
      refreshProgrammedAction();
      updatePlaybackUi();
      if (store) machineSelect.value = store.manifest.id;
    }
  }
}

function resize() {
  viewport = null;
  boardPixelRatio = Math.min(devicePixelRatio || 1, 2);
  const { width, height } = viewportSize();
  canvas.width = Math.round(width * boardPixelRatio);
  canvas.height = Math.round(height * boardPixelRatio);
  context.setTransform(boardPixelRatio, 0, 0, boardPixelRatio, 0, 0);
  if (store) render();
  requestCamera(lastMoveHighlight?.target ?? desiredCamera, lastMoveHighlight);
}

canvas.addEventListener("pointerdown", (event) => {
  if (drag) return;
  drag = {
    id: event.pointerId, startX: event.clientX, startY: event.clientY,
    x: event.clientX, y: event.clientY,
    moved: false,
  };
  canvas.setPointerCapture(event.pointerId);
  canvas.classList.add("dragging");
});
canvas.addEventListener("pointermove", (event) => {
  if (drag && drag.id === event.pointerId) {
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.moved ||= Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 5;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (dx || dy) queueCamera({
      x: desiredCamera.x - dx / desiredCamera.scale,
      y: desiredCamera.y + dy / desiredCamera.scale,
      scale: desiredCamera.scale,
    });
  }
  queueCoordinateReadout(screenToBoard(event.clientX, event.clientY, desiredCamera));
});
canvas.addEventListener("pointerup", (event) => {
  if (!drag || drag.id !== event.pointerId) return;
  const wasClick = !drag.moved && !drag.zoomed;
  drag = null;
  canvas.classList.remove("dragging");
  if (wasClick) {
    const rect = canvas.getBoundingClientRect();
    handleCanvasClick(
      event.clientX - rect.left,
      event.clientY - rect.top,
    ).catch(console.error);
  }
});
const cancelBoardDrag = event => {
  if (!drag || drag.id !== event.pointerId) return;
  drag = null;
  canvas.classList.remove("dragging");
};
canvas.addEventListener("pointercancel", cancelBoardDrag);
canvas.addEventListener("lostpointercapture", cancelBoardDrag);
function zoomMainBoard(factor, pointer = drag) {
  const scale = normalizeCamera({...desiredCamera,scale:desiredCamera.scale*factor}).scale;
  if(scale===desiredCamera.scale)return;
  const {width,height}=viewportSize();
  const rect=pointer?canvas.getBoundingClientRect():null;
  const dx=pointer?pointer.x-(rect.left??0)-width/2:0;
  const dy=pointer?pointer.y-(rect.top??0)-height/2:0;
  if(drag)drag.zoomed=true;
  queueCamera(zoomBoardCamera(desiredCamera,scale,dx,dy));
}
canvas.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    zoomMainBoard(Math.exp(-event.deltaY * .00135),{x:event.clientX,y:event.clientY});
  },
  { passive: false },
);

document.querySelector("#zoom-in").onclick = () =>
  zoomMainBoard(1.6);
document.querySelector("#zoom-out").onclick = () =>
  zoomMainBoard(1/1.6);
document.querySelector("#fit").onclick = fitPosition;
document.querySelector("#guides").onclick = (event) => {
  guidesVisible = !guidesVisible;
  event.currentTarget.classList.toggle("active", guidesVisible);
  scheduleRender();
};
machinePanelToggle.onclick = () => {
  const collapsed = machinePanel.classList.toggle("collapsed");
  machinePanelToggle.textContent = collapsed ? "+" : "−";
  machinePanelToggle.setAttribute("aria-expanded", String(!collapsed));
  machinePanelToggle.setAttribute(
    "aria-label",
    collapsed ? "Expand abstract machine" : "Collapse abstract machine",
  );
};
programList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-state]");
  if (!button || !store) return;
  const state = store.manifest.states.find(
    (candidate) => candidate[0] === Number(button.dataset.state),
  );
  if (!state) return;
  queueCamera(stateTopCamera(state, viewportSize().width));
  setStatus(`Located ${stateLabel(store.manifest, state[0])}`, true);
});
landmarkButtons.forEach((button) => {
  button.onclick = () => {
    const landmark = landmarkTargets()[Number(button.dataset.landmark)];
    if (!landmark) return;
    selectedGuide = null;
    clearPieceSelection();
    queueCamera({
      x: landmark.position[0] + 0.5,
      y: landmark.position[1] + 0.5,
      scale: Math.max(20, desiredCamera.scale),
    });
    setStatus(
      `${landmark.white ? "State" : landmark.label} queen${landmark.captured ? " capture square" : ""} located`,
      true,
    );
  };
});
jumpClockPawnButton.onclick = jumpToClockPawn;
function jumpToClockPawn() {
  if (!store || !game || store.manifest.fiftyMoveRule !== true) return;
  const target = gameClockPawnTarget(game);
  if (!target) return;
  selectedGuide = null;
  clearPieceSelection();
  queueCamera({
    x: target.position[0] + 0.5,
    y: target.position[1] + 0.5,
    scale: Math.max(20, desiredCamera.scale),
  });
  setStatus(`50-move prevention pawn${target.captured ? " capture square" : ""} located`, true);
}
jumpLastMoveButton.onclick = () => {
  if (jumpLastMoveButton.disabled) return;
  if (moveAnimation) {
    if (moveAnimation.touring) followedBlock = null;
    moveAnimation.cameraTakenOver = true;
    finishMoveAnimation();
  }
  return focusLastMove(true).catch(console.error);
};
undoButton.onclick = () => {pauseAutomatic();return playbackControls.run(undoMove);};
async function undoMove() {
  if (positionLoading || lineUiBusy || moveAnimation || !game) return;
  if (!game.undo()) return;
  strategyUi?.cancel();
  programmedPlay.invalidate();
  lineUiBusy = true;
  try {
    clearPieceSelection();
    updateGameUi("Move undone");
    scheduleRender();
    refreshLandmarkAttackRays().catch((error) =>
      console.error("Could not refresh landmark attacks", error),
    );
    followedBlock = null;
    await focusPlayback();
  } catch (error) {
    lineNotice = error.message;
  } finally {
    lineUiBusy = false;
    updatePlaybackUi();
    scheduleRender();
  }
}
resetButton.onclick = async () => {
  pauseAutomatic();
  if (lineUiBusy || moveAnimation) return;
  finishMoveAnimation();
  followedBlock = null;
  componentPlayback = null;
  lineNotice = "";
  game.reset();
  selectedGuide = null;
  clearPieceSelection();
  updateGameUi("Position reset");
  scheduleRender();
  await followMachineLine();
  refreshLandmarkAttackRays().catch((error) =>
    console.error("Could not refresh landmark attacks", error),
  );
};
async function followMachineLine() {
  playbackControls.pause();
  if (lineUiBusy) return;
  const sourceGame = game;
  const request = ++lineRequest;
  lineUiBusy = true;
  lineNotice = "Checking the machine's main-line entry…";
  updatePlaybackUi();
  try {
    const playback = await MachinePlayback.attach(sourceGame, {
      validateMoves: validatePlayback.checked,
      requireWhiteInput: true,
    });
    if (request !== lineRequest || game !== sourceGame) return;
    componentPlayback = playback;
    lineNotice = "";
    followedBlock = null;
    clearPieceSelection();
    updateMachineUi();
    await focusPlayback(true);
    scheduleRender();
  } catch (error) {
    if (request === lineRequest && game === sourceGame)
      lineNotice = error.message;
  } finally {
    if (request === lineRequest && game === sourceGame) {
      lineUiBusy = false;
      updatePlaybackUi();
    }
  }
}
async function stepNextMove() {
  if(positionLoading || !game || lineUiBusy)return {ok:false};
  const activeGame=game,request=lineRequest,current=()=>game===activeGame&&lineRequest===request&&!positionLoading;
  const playback=componentPlayback;
  lineUiBusy=true;lineNotice="";
  try {
    // A legal king capture or immediate Black draw can supersede the input
    // edge. Submit only when the decision for this position requests input.
    const decision=await programmedPlay.refresh();
    if(!current()||!programmedPlay.current(decision))return {ok:false,cancelled:true};
    if(decision.input&&playback?.needsWhiteInput){
      const confirmation=playback.confirmWhiteInput(whiteIterations.value);
      programmedPlay.invalidate();
      if(!confirmation.ok)lineNotice=confirmation.message;
      if(!confirmation.ok||!confirmation.advance)return confirmation;
    }
    let result;
    if(decision.blackInput){
      result=await programmedPlay.move(null,null,{submitBlackInput:true});
    } else if(decision.input&&playback?.needsInput&&!playback.paused){
      try {
        result=await playback.next(null,{value:lineInput.value.trim(),squareOffset:inputSquareOffset.value},
          {isCurrent:()=>current()&&programmedPlay.current(decision)});
      } catch(error) {
        result={ok:false,input:true,message:error.message};
      }
      if(current()&&programmedPlay.generation===decision.generation)programmedPlay.invalidate();
    } else result=await programmedPlay.move();
    if(!current())return {ok:false,cancelled:true,message:"The position changed."};
    if(!result?.ok){lineNotice=result?.message??"No move is available.";showProgrammedStop(result);updateGameUi();return result;}
    if(componentPlayback?.machine)await componentPlayback.prepare();
    if(!current())return {ok:false,cancelled:true,message:"The position changed."};
    if(!playbackControls.stateJump){
      clearPieceSelection();
      updateGameUi("Move played");scheduleRender();
      await showMoveAnimation(result.move??game.history.at(-1));
      refreshLandmarkAttackRays().catch(console.error);
    }
    return result;
  } finally {
    if(current()) {
      lineUiBusy=false;
      if(playbackControls.stateJump)await programmedPlay.refresh();
      else {
        renderHold=false;
        await refreshProgrammedAction();updatePlaybackUi();scheduleRender();
      }
    }
  }
}
nextLineButton.onclick = () => playbackControls.next();
confirmInputButton.onclick = () => playbackControls.next();
lineInput.oninput = () => {
  programmedPlay.invalidate();
  refreshProgrammedAction();
  lineNotice = "";
  updatePlaybackUi();
};
inputSquareOffset.onchange = () => {
  programmedPlay.invalidate();
  refreshProgrammedAction();
  lineNotice = "";
  updatePlaybackUi();
};
lineChoice.onchange = () => {
  programmedPlay.invalidate();
  refreshProgrammedAction();
  lineNotice = "";
  updatePlaybackUi();
  scheduleRender();
};
whiteIterations.oninput = () => {
  programmedPlay.invalidate();
  refreshProgrammedAction();
  lineNotice = "";
  updatePlaybackUi();
};
confirmWhiteButton.onclick = () => {
  if (
    !componentPlayback?.needsWhiteInput ||
    lineUiBusy ||
    playbackControls.busy
  )
    return;
  return playbackControls.next();
};
playButton.onclick = () => {
  if(playbackControls.stateJump || programmedPlay.bothAutomatic){
    programmedPlay.setBoth(false);
    playbackControls.pause();
  }
  else {programmedPlay.setBoth(true);refreshProgrammedAction();}
};
speedSelect.onchange = () => {
  playbackClock.setSpeed(speedSelect.value);
  scheduleRender();
};
validatePlayback.onchange = () => {
  pauseAutomatic();
  lineNotice = "";
  updatePlaybackUi();
};
nextStateButton.onclick = async () => {
  const activeGame = game, request = lineRequest;
  const current = () => game === activeGame && request === lineRequest;
  renderHold = true;
  try {
    const historyLength = game.history.length;
    await playbackControls.nextState();
    if (!current()) return;
    clearPieceSelection();
    updateGameUi(game.history.length > historyLength ? "Playback move done" : null);
    followedBlock = null;
    await focusPlayback();
    if (current()) refreshLandmarkAttackRays().catch(console.error);
  } catch (error) {
    if (current()) lineNotice = error.message;
  } finally {
    if (current()) {
      renderHold = false;
      updatePlaybackUi();
      scheduleRender();
      await refreshProgrammedAction();
    }
  }
};
previousStateButton.onclick = () => {
  pauseAutomatic();return playbackControls.run(async () => {
    if (!componentPlayback?.machine || lineUiBusy) return;
    const target =
      componentPlayback.stateBoundaries
        .filter((boundary) => boundary < game.history.length)
        .at(-1) ?? componentPlayback.baseLength;
    renderHold = true;
    try {
      while (game.history.length > target)
        if (!componentPlayback.previous()) break;
      strategyUi?.cancel();
      programmedPlay.invalidate();
      clearPieceSelection();
      updateGameUi("Returned to state entry");
    } finally {
      renderHold = false;
    }
    followedBlock = null;
    await focusPlayback();
    scheduleRender();
    refreshLandmarkAttackRays().catch(console.error);
  });
};
async function stepPreviousMove() {
  if (positionLoading || lineUiBusy || moveAnimation || !componentPlayback)
    return;
  const move = game.history.at(-1);
  const undoneEdge = componentPlayback.paused ? null : componentPlayback.lastEdge;
  renderHold = true;
  if (!componentPlayback.previous()) {
    renderHold = false;
    return;
  }
  strategyUi?.cancel();
  programmedPlay.invalidate();
  const edge = componentPlayback.lastEdge ?? componentPlayback.choices[0]?.edge;
  followedBlock = null;
  lineUiBusy = true;
  try {
    lineNotice = "";
    clearPieceSelection();
    updateGameUi("Playback move undone");
    scheduleRender();
    await showMoveAnimation(
      { from: move.to, to: move.from, piece: move.piece, edge: undoneEdge },
      edge,
    );
    refreshLandmarkAttackRays().catch(console.error);
  } catch (error) {
    lineNotice = error.message;
  } finally {
    renderHold = false;
    lineUiBusy = false;
    updatePlaybackUi();
    scheduleRender();
  }
}
previousLineButton.onclick = () => {pauseAutomatic();return playbackControls.back();};
async function copyToClipboard(includeGame = false) {
  if (
    !store ||
    !game ||
    copyInProgress ||
    !canCopyPosition(store.manifest)
  )
    return;
  const source = store;
  const label = includeGame ? "Game" : "Position";
  const controller = new AbortController();
  copyInProgress = true;
  updateCopyButtons();
  copyStatus.textContent = "Copying…";
  try {
    if (!navigator.clipboard) {
      copyStatus.textContent =
        "Open the viewer on localhost or HTTPS to copy positions or games.";
      return;
    }
    const blob = includeGame
      ? gameClipboardBlob(source, game, controller.signal)
      : positionClipboardBlob(source, game.snapshot(), controller.signal);
    // Clipboard denial can precede worker completion; consume cancellation even
    // if the browser has already stopped waiting for the promised Blob.
    blob.catch(() => {});
    if (navigator.clipboard.write && typeof ClipboardItem !== "undefined") {
      // Start the clipboard write during the click, retaining user activation
      // even in browsers that require it while the chunks are still loading.
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/plain": blob,
        }),
      ]);
    } else {
      await navigator.clipboard.writeText(await (await blob).text());
    }
    if (store === source) copyStatus.textContent = `${label} copied.`;
  } catch (error) {
    console.error(`Could not copy ${label.toLowerCase()}`, error);
    if (store === source)
      copyStatus.textContent =
        error.name === "NotAllowedError"
          ? "Allow clipboard access, then try again."
          : `Could not copy the ${label.toLowerCase()}. Try again.`;
  } finally {
    controller.abort();
    copyInProgress = false;
    updateCopyButtons();
  }
}
copyButton.onclick = () => copyToClipboard();
copyGameButton.onclick = () => copyToClipboard(true);
valueJumpForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const digits = valueInput.value.replace(/[,_\s]/g, "");
  const value = Number(digits);
  if (!/^\d+$/.test(digits) || !Number.isSafeInteger(value)) {
    setStatus("Enter a nonnegative whole-number register value");
    return;
  }
  const guide = valueGuides().find(
    (candidate) => candidate.name === valueDiagonal.value,
  );
  if (!guide) {
    setStatus(`${valueDiagonal.value} is not available in this machine state`);
    return;
  }
  const target = coordinateForValue(
    guide.base,
    [guide.ray[2], guide.ray[3]],
    guide.spacing,
    value,
  );
  if (!target.every(Number.isSafeInteger)) {
    setStatus("That value is beyond exact browser coordinates");
    return;
  }
  queueCamera({
    x: target[0] + 0.5,
    y: target[1] + 0.5,
    scale: Math.max(18, desiredCamera.scale),
  });
  setStatus(`${guide.name} value ${value.toLocaleString()} located`, true);
});
machineSelect.onchange = () =>
  loadPosition(machineSelect.value).catch((error) => {
    console.error(error);
    setStatus("Could not open that position");
  });
addEventListener("resize", resize);
document.addEventListener("close", scheduleRender, true);
addEventListener("focus", () => requestAnimationFrame(render));
animateMoves.onchange = () => {
  if (!animateMoves.checked) {
    finishMoveAnimation();
    updatePlaybackUi();
  }
};
lineFollow.onchange = () => {
  if (lineFollow.checked && moveAnimation && (!componentPlayback || componentPlayback.paused || game?.outcome))
    finishMoveAnimation();
  if (!lineFollow.checked && moveAnimation?.touring) {
    finishMoveAnimation();
    updatePlaybackUi();
  }
  if (lineFollow.checked && !moveAnimation)
    focusPlayback(true).catch(console.error);
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) finishMoveAnimation();
  else requestAnimationFrame(render);
});
document.addEventListener("keydown", (event) => {
  if (document.querySelector("dialog[open]")) return;
  if (positionActions.open) {
    if (event.key === "Escape") positionActions.open = false;
    return;
  }
  if (game && boardCameraShortcut(event, {
    pan(dx, dy) {
      const { width, height } = viewportSize();
      queueCamera({
        x: desiredCamera.x + dx * width / (5 * desiredCamera.scale),
        y: desiredCamera.y + dy * height / (5 * desiredCamera.scale),
        scale: desiredCamera.scale,
      });
    },
    zoom: zoomMainBoard,
    fit: fitPosition,
  })) return;
  const action = keyboardPlaybackAction(event);
  if (!action || !game) return;
  event.preventDefault();
  if (action === "toggle") playButton.click();
  else if (action === "next") nextLineButton.click();
  else if (action === "back") previousLineButton.click();
  else if (action === "nextState") nextStateButton.click();
  else if (action === "previousState") previousStateButton.click();
});

function populateMachinePicker() {
  const examples = document.createElement("optgroup");
  examples.label = "Example positions";
  examples.append(
    ...catalog.map(
      ({ id, label, fiftyMoveRule }) =>
        new Option(positionOptionLabel(label, fiftyMoveRule), id),
    ),
  );
  const custom = document.createElement("optgroup");
  custom.label = "Your positions · this browser";
  custom.append(
    ...customMachines.map(
      ({ id, definition }) =>
        new Option(
          positionOptionLabel(definition.name, definition.fiftyMoveRule),
          id,
        ),
    ),
  );
  machineSelect.replaceChildren(
    examples,
    ...(customMachines.length ? [custom] : []),
  );
}

async function saveEditedPosition(record, position, { editing }) {
  try {
    const {readCustomMachines, saveCustomMachine, updateCustomMachine} = await import("./custom-machines.js");
    if (editing) updateCustomMachine(localStorage, record);
    else saveCustomMachine(localStorage, record);
    customMachines = readCustomMachines(localStorage);
  } catch (error) {
    throw new Error(
      `Could not save in this browser: ${error.message}. Your design is still in the editor.`,
    );
  }
  populateMachinePicker();
  await loadPosition(record.id, position);
}

let positionEditor, editorRequest = 0;
async function openPositionEditor(options, copiedManifest) {
  const ticket = ++editorRequest, source = lineRequest;
  const current = () => ticket === editorRequest && source === lineRequest;
  positionActions.open = false;
  pauseAutomatic();
  finishMoveAnimation();
  try {
    if (!positionEditor) {
      const {setupPositionEditor} = await import("./position-editor.js");
      if (!current()) return;
      positionEditor = await setupPositionEditor({onSave: saveEditedPosition});
      if (!current()) return;
    }
    if (copiedManifest) {
      const {machineDefinitionFromManifest} = await import("./custom-machines.js");
      if (!current()) return;
      options = {...options, definition:machineDefinitionFromManifest(copiedManifest)};
    }
    positionEditor.show(options);
  } catch (error) {
    if (current()) setStatus(`Could not open the position editor: ${error.message}`);
  }
}
createPositionButton.onclick = () => openPositionEditor();

duplicatePositionButton.onclick = () => {
  if (duplicatePositionButton.disabled) return;
  const custom = customMachines.find(({ id }) => id === store.manifest.id);
  openPositionEditor({definition:custom?.definition, copy:true}, custom ? null : store.manifest);
};
editPositionButton.onclick = () => {
  const custom = customMachines.find(({ id }) => id === store?.manifest.id);
  if (!custom || editPositionButton.disabled) return;
  openPositionEditor({ definition: custom.definition, id: custom.id });
};
document.addEventListener("click", (event) => {
  if (!positionActions.contains(event.target)) positionActions.open = false;
});

let pendingDeleteId = null;
let deletingPosition = false;
const confirmDeleteButton = document.querySelector("#confirm-delete-position");
const cancelDeleteButton = document.querySelector("#cancel-delete-position");
const deleteError = document.querySelector("#delete-position-error");
deletePositionButton.onclick = () => {
  const custom = customMachines.find(({ id }) => id === store?.manifest.id);
  if (!custom || deletePositionButton.disabled) return;
  positionActions.open = false;
  pauseAutomatic();
  pendingDeleteId = custom.id;
  deleteError.hidden = true;
  document.querySelector("#delete-position-description").textContent =
    `Delete “${custom.definition.name}” from this browser? This cannot be undone.`;
  deletePositionDialog.showModal();
};
cancelDeleteButton.onclick = () => deletePositionDialog.close();
deletePositionDialog.addEventListener("cancel", (event) => {
  if (deletingPosition) event.preventDefault();
});
confirmDeleteButton.onclick = async () => {
  if (deletingPosition || !pendingDeleteId) return;
  deletingPosition = true;
  positionLoading = true;
  confirmDeleteButton.disabled = true;
  cancelDeleteButton.disabled = true;
  deleteError.hidden = true;
  updatePlaybackUi();
  try {
    // Prepare the replacement before deleting, so a fetch failure leaves the saved position intact.
    const fallback = catalog[0];
    const manifest = await readExampleManifest(fallback);
    const {deleteCustomMachine, readCustomMachines} = await import("./custom-machines.js");
    deleteCustomMachine(localStorage, pendingDeleteId);
    customMachines = readCustomMachines(localStorage);
    populateMachinePicker();
    await loadPosition(fallback.id, { manifest, templates: builtinTemplates });
    deletePositionDialog.close();
    pendingDeleteId = null;
  } catch (error) {
    deleteError.textContent = error.message;
    deleteError.hidden = false;
  } finally {
    deletingPosition = false;
    positionLoading = false;
    confirmDeleteButton.disabled = false;
    cancelDeleteButton.disabled = false;
    updatePlaybackUi();
  }
};

async function start() {
  if (matchMedia("(max-width: 760px)").matches) {
    machinePanel.classList.add("collapsed");
    machinePanelToggle.textContent = "+";
    machinePanelToggle.setAttribute("aria-expanded", "false");
    machinePanelToggle.setAttribute("aria-label", "Expand abstract machine");
  }
  const catalogRequest = readData("./data/positions.json").then(data => data.positions);
  const [packed, positions, firstManifest] = await Promise.all([
    readData("./data/viewer-templates.json"),
    catalogRequest,
    catalogRequest.then(([first]) => readExampleManifest(first)),
    loadPieceImages(),
  ]);
  templates = packed.map(expandViewerTemplate);
  packedBuiltinTemplates = packed;
  catalog = positions;
  builtinTemplates = templates;
  let storageError = null;
  try {
    if (localStorage.getItem(CUSTOM_STORAGE_KEY)) {
      const {readCustomMachines} = await import("./custom-machines.js");
      customMachines = readCustomMachines(localStorage);
    }
  } catch (error) {
    storageError = error;
  }
  populateMachinePicker();
  machineSelect.disabled = false;
  resize();
  await loadPosition(catalog[0].id, {manifest: firstManifest, templates});
  if (storageError)
    setStatus(`Saved positions unavailable: ${storageError.message}`);
}

const automaticControls={B:document.getElementById("black-plays-automatically"),W:document.getElementById("white-plays-automatically")};
const blackOpponents=new WeakMap(),whiteOpponents=new WeakMap();
let displayedStop=null;
const programmedPlay=new ProgrammedPlay({
  getGame:()=>game,getPlayback:()=>componentPlayback,getChoice:()=>lineChoice.value,
  getInput:()=>({value:lineInput.value.trim(),squareOffset:inputSquareOffset.value}),
  getPrompt:()=>playbackInputPrompt(componentPlayback,{choice:lineChoice.value,whiteIterationsVisible:!whiteInputControls.hidden}),
  blackFor:async activeGame=>{
    if(blackOpponents.has(activeGame.store))return blackOpponents.get(activeGame.store);
    const {loadReviewedStrategy} = await import("../strategy/black/reviewed-strategy-loader.js");
    const {ReviewedBlackOpponent, MachineStrategy, approvals} = await loadReviewedStrategy();
    if(!blackOpponents.has(activeGame.store))
      blackOpponents.set(activeGame.store,new ReviewedBlackOpponent(new MachineStrategy(activeGame.store,approvals),{yieldControl:yieldViewerControl}));
    return blackOpponents.get(activeGame.store);
  },
  whiteFor:async (activeGame,{kingCaptureOnly=false,isCurrent=()=>true}={})=>{
    if(whiteOpponents.has(activeGame.store))return whiteOpponents.get(activeGame.store);
    if(kingCaptureOnly){
      const {findWhiteKingCapture}=await import("../chess/king-squares.js");
      if(!isCurrent() || !await findWhiteKingCapture(activeGame,isCurrent))return null;
    }
    const {WhiteStrategy} = await import("../strategy/white/white-strategy.js");
    if(!whiteOpponents.has(activeGame.store))whiteOpponents.set(activeGame.store,new WhiteStrategy(activeGame.store,null,{
      yieldControl:yieldViewerControl,useExposureWorker:true
    }));
    return whiteOpponents.get(activeGame.store);
  },
  onChange:()=>{if(!playbackControls.stateJump){updatePlaybackUi();scheduleRender();}},
});
function pauseAutomatic(){programmedPlay.setBoth(false);programmedPlay.invalidate();playbackControls.pause();}
function disposeWhiteResponder(previousStore) {
  // Invalidate the position-scoped promise before disposing its release worker.
  // A failed load may return to this store; a later check creates a fresh worker.
  programmedPlay.invalidate();
  const strategy=previousStore&&whiteOpponents.get(previousStore);
  strategy?.cancel?.();strategy?.dispose?.();
  if(previousStore)whiteOpponents.delete(previousStore);
}
function showProgrammedStop(action) {
  if(!action||action.ok||action.cancelled||action.input||action.terminal||action.deviatorTurn||action.manual)return;
  if(displayedStop?.action===action && programmedPlay.current(displayedStop))return;
  displayedStop={game,version:game.positionVersion,generation:programmedPlay.generation,action};
  const side=game.turn==="W"?"White":"Black";
  document.getElementById("strategy-alert-title").textContent=`No programmed ${side} response`;
  document.getElementById("strategy-alert-text").textContent=action.reason??action.message??"No supported response is available.";
  document.getElementById("strategy-alert-context").textContent=`History step ${game.history.length}. Continue manually or Undo.`;
  document.getElementById("strategy-alert").hidden=false;
}
document.getElementById("strategy-alert-dismiss").onclick=()=>{document.getElementById("strategy-alert").hidden=true;};
nextMoveMessage.onclick=()=>{
  const action=programmedPlay.current()?programmedPlay.action:null;
  if(positionLoading||game?.outcome||!action?.ok||!Array.isArray(action.from))return;
  queueCamera({x:action.from[0]+0.5,y:action.from[1]+0.5,scale:Math.max(32,desiredCamera.scale)});
};
async function refreshProgrammedAction() {
  if(!game||positionLoading||lineUiBusy||renderHold)return;
  const action=await programmedPlay.refresh();
  if(!programmedPlay.current(action))return;
  updatePlaybackUi();scheduleRender();
  if(!programmedPlay.sideEnabled||playbackControls.busy||playbackControls.running||moveAnimation)return;
  if(action.ok)playbackControls.play();
  else showProgrammedStop(action);
}
for(const side of ["B","W"])automaticControls[side].onchange=()=>{
  const checked=automaticControls[side].checked;
  playbackControls.pause();programmedPlay.setAutomatic(side,checked);refreshProgrammedAction();
};
const strategyToggle = document.getElementById("strategy-overlay");
const strategyInspect = document.getElementById("strategy-inspect");
let strategyUi, loadingStrategyUi = false;

function pauseForInspection() {
  playbackControls.pause();
  programmedPlay.setBoth(false);
}

async function enableStrategyUi(event) {
  if (event.currentTarget === strategyInspect) {
    if (strategyInspect.checked) strategyToggle.checked = true;
    pauseForInspection();
  }
  if (loadingStrategyUi || !strategyToggle.checked) return;
  loadingStrategyUi = true;
  try {
    const {setupMachineStrategyUI} = await import("./machine-strategy-ui.js");
    strategyUi = setupMachineStrategyUI({
      getGame: () => game,
      isBusy: () => positionLoading || lineUiBusy || Boolean(moveAnimation) || renderHold ||
        Boolean(programmedPlay.pending) || Boolean(document.querySelector("dialog[open]")),
      render: scheduleRender, pause: pauseForInspection, pieceImages: () => pieceImages,
    });
    strategyToggle.onchange();
  } catch (error) {
    strategyInspect.checked = strategyToggle.checked = false;
    document.getElementById("strategy-status").textContent = `Could not open capture analysis: ${error.message}`;
  } finally {
    loadingStrategyUi = false;
  }
}
strategyToggle.onchange = strategyInspect.onchange = enableStrategyUi;

start().catch((error) => {
  console.error(error);
  setStatus("Viewer could not start");
});
