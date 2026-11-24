import { ReviewSession, ReviewDecisions } from "./component-review.js";
import { pieceSources } from "./cburnett-pieces.js";
import { colorOf } from "./game.js";
import { motionPoint } from "./move-visuals.js";
import { keyboardPlaybackAction } from "./playback-controls.js";
import { boardCameraShortcut, zoomBoardCamera } from "./board-camera-shortcuts.js";
import { CaptureReview, blackThreats, geometryFingerprint, captureObligations, classifyQueenCaptures, classifyQueenCapturesCooperatively, captureSquareStatus, trackWhitePawns, trackBlackPawns, ignoredPawnSquares, parseReviewBundle } from "./capture-review.js";
import { RefutationAuthor, pack } from "./refutation-author.js";
import { componentLineBindings } from "./component-lines.js";
import { createPhaseCatalogue } from "./strategy-review.js";
import { legacyGateFingerprint, gateAnnotationDefaults } from "./legacy-gate-review.js";
import { throughRouteBindings, createThroughRouteCatalogue } from "./through-route-review.js";
import { configurationKey, reviewFingerprint } from "./review-configurations.js";
import { pawnChainOptions, captureReviewOptions, supportsPawnChainReview } from "./pawn-chain-ports.js";
import {reviewOptionLabel} from "./review-labels.js";
import { analyzePawnChain } from "./pawn-chain-review.js";
import { reviewEntries, reviewPolicySignature, nextUnreviewed, reviewInventory } from "./review-navigation.js";
import { REVIEW_CAMPAIGN, REVIEW_CAMPAIGN_LABEL } from "./review-campaign.js";
import { synchronizePawnMarks } from "./review-pawn-marks.js";
import { CapturePreview } from "./capture-preview.js";
import { additionalReviewEntries, instructionReviewArrangements, createAdditionalReviewCatalogue, matchesReviewConfiguration } from "./additional-review.js";
import {registerGuardRays,addGuardThreats,guardAttacks,configurationGuardContext} from "./external-review-guards.js";
import {componentReviewInteriorLayers,renderRegionLegend,forEachVisibleRegionRun,paintCheckerboard} from "./interior-area-view.js";

const $ = id => document.getElementById(id);
const canvas = $("review-board"), ctx = canvas.getContext("2d", { alpha: false });
const images = new Map(), drafts = new Map();
let catalogue, decisions, session, selected = null, busy = false, refreshId = 0;
let camera = { x: 15.5, y: 20, scale: 16 }, cameraBlock = "gate", drag = null, frame = null, animation = null;
let width = 1, height = 1;
let showCoordinates = false;
let captureReview, threats = new Map(), threatVersion = -1, threatSession = null, paint = null;
const obligationCache = new WeakMap();
let captureClasses = new Map();
let analyzing = false;
let preview = null;
let author = null, originalSession = null, authorTarget = null, authorMoves = [], authoredSquares = new Set();
let reviewTemplates, reviewStorage, sharedGateDefaults;
const visitedReviews=new Map();
const sharedReviews=new Map();
const catalogueCache=new Map();
const navigationEntries=reviewEntries(componentLineBindings,throughRouteBindings);
let inventoryArrangements;
let deletedTree=null;
let activeConfiguration=null;
let progressStamp="";
async function inventoryReview(cat) {
  const fingerprint=await reviewFingerprint(cat);
  return visitedReviews.get(fingerprint) ?? new CaptureReview(fingerprint,null,
    reviewStorage?.getItem(`minsky-capture-review.v1.${fingerprint}`) ?? sharedReviews.get(fingerprint));
}
function showReviewProgress(report) {
  $("review-progress").textContent=`${REVIEW_CAMPAIGN_LABEL}: ${report.approved}/${report.total} unique arrangements approved; ${report.pending} awaiting review${report.blocked.length?`; ${report.blocked.length} component entries blocked`:""}.`;
  $("review-blocked").textContent=report.blocked.map(e=>`${e.label}: ${e.reason}`).join("\n");
  $("review-blocked").hidden=!report.blocked.length;
}
async function refreshProgress() {
  try {showReviewProgress(await reviewInventory(navigationEntries,getReviewCatalogue,inventoryReview));}
  catch(error){$("review-progress").textContent=`Could not count review progress: ${error.message}`;}
}
function currentGuardContext() { return configurationGuardContext(catalogue,activeConfiguration ?? configurationKey(session.item),captureReview); }
function currentMarks() { return captureReview.effectiveMarks(activeConfiguration ?? configurationKey(session.item),captureClasses); }
async function shareComponentPawnMarks(change=null) {
  const source=catalogue.componentSource,repeat=JSON.stringify(catalogue.route?.repeat??null),entries=[];
  for(const entry of navigationEntries.filter(e=>(e.source??e.binding?.source)===source)) {
    const cat=await getReviewCatalogue(entry.id);
    if(JSON.stringify(cat.route?.repeat??null)!==repeat)continue;
    const fingerprint=await reviewFingerprint(cat);
    let review=visitedReviews.get(fingerprint);
    if(!review) {
      review=new CaptureReview(fingerprint,reviewStorage,sharedReviews.get(fingerprint));
      review.beginCampaign(REVIEW_CAMPAIGN);visitedReviews.set(fingerprint,review);
    }
    entries.push({catalogue:cat,review});
  }
  synchronizePawnMarks(entries,change);
}
function populateReviewCases() {
  const configurations=catalogue.configurations;
  const grouped=configurations && !$("strategy-probes").checked;
  const entries=grouped ? configurations.map((c,i)=>({id:c.representative,title:c.label ?? reviewOptionLabel(`Bishop configuration ${i+1}`,`${c.probes.length} optional probes`)})) : catalogue.cases;
  $("review-case").replaceChildren(...entries.map(item=>new Option(item.title,item.id)));
  if(entries.some(i=>i.id===session?.item.id)) $("review-case").value=session.item.id;
}
async function phaseSignature(item) {
  return reviewPolicySignature(catalogue,item,captureReview);
}
function populateComponentMenu() {
  const current=$("strategy-component").value;
  const entries=$("strategy-probes").checked ? [...navigationEntries.filter(e=>!e.through),...throughRouteBindings.map(b=>({id:`through:${b.id}`,
    label:b.repeat?reviewOptionLabel(b.label.replace(" · 33 quanta",""),"33 quanta"):b.label}))] : navigationEntries;
  $("strategy-component").replaceChildren(...entries.map(e=>new Option(e.label,e.id)));
  const selected=entries.find(e=>e.id===current) ?? entries.find(e=>e.approaches?.some(b=>`through:${b.id}`===current));
  if (selected) $("strategy-component").value=selected.id;
}
function getReviewCatalogue(id) {
  if (!catalogueCache.has(id)) catalogueCache.set(id,id.startsWith("through:")
    ? createThroughRouteCatalogue(reviewTemplates,throughRouteBindings.find(b=>b.id===id.slice(8)))
    : id.startsWith("inventory:") ? createAdditionalReviewCatalogue(reviewTemplates,navigationEntries.find(e=>e.id===id),inventoryArrangements)
    : createPhaseCatalogue(reviewTemplates,componentLineBindings.find(b=>b.id===id)));
  return catalogueCache.get(id);
}
async function strategyCoverage() {
  const guards=Object.keys(registerGuardRays[catalogue.componentSource]??{});
  $("guard-controls").hidden=!guards.length;
  const context=configurationGuardContext(catalogue,session.item,captureReview);
  const localQueen=session.item.setup?.some(([,p])=>p==="queensB");
  $("strategy-guard").replaceChildren(new Option("No off-screen recapture assumed",""),...guards.map(g=>new Option(`${g} · recapture available when needed`,g)));
  $("strategy-guard").value=context.externalGuards[0]?.name??"";
  $("strategy-guard").disabled=busy || Boolean(author) || Boolean(localQueen) || session.cursor!==session.item.prefix.length;
  $("context-assumptions").textContent=(catalogue.contextNote??"")+context.externalGuards.map(g=>g.assumption).join(" ")+
    (guards.length && localQueen ? "The register queen is on X in this arrangement; her real local moves are checked, without adding a second off-screen queen." : "");
  let reviewed=0;
  const required=catalogue.configurations ? catalogue.configurations.map(c=>catalogue.cases.find(i=>i.id===c.representative)) : catalogue.cases;
  for(const item of required) if(captureReview.phaseReviews[configurationKey(item)]===await phaseSignature(item)) reviewed++;
  $("strategy-coverage").textContent = catalogue.transit
    ? `${reviewed}/${required.length} bishop configurations reviewed · through-route and optional stops share approval. External joins and arbitrary pipe lengths remain separate.`
    : `${reviewed}/${required.length} ${catalogue.inventory ? "local arrangements" : catalogue.configurations ? "bishop configurations" : "phase snapshots"} reviewed for these markings.${catalogue.pendingRedesign ? " Transition entrance: pending redesign." : ""}`;
  $("strategy-phase").textContent = catalogue.inventory ? "Approve this arrangement" : catalogue.configurations ? "Approve this bishop configuration" : "Mark this phase reviewed";
  $("strategy-phase").disabled = busy || analyzing || Boolean(author) || Boolean(catalogue.pendingRedesign) || session.cursor===null || session.cursor!==session.item.prefix.length;
  $("strategy-component").disabled = busy || Boolean(author);
  $("strategy-next").disabled = busy || Boolean(author);
  $("strategy-approve-next").disabled = $("strategy-phase").disabled;
  const stamp=JSON.stringify([captureReview.fingerprint,[...captureReview.marks],[...captureReview.ignoredPawns],[...captureReview.ignoredBlackPawns],
    captureReview.phaseReviews,captureReview.configurationUnsafe,captureReview.configurationGuards]);
  if(stamp!==progressStamp){progressStamp=stamp;await refreshProgress();}
}
function pawnOrigins(history = session.game.history) {
  const pieces = catalogue.geometry.pieces.map(([x,y,p]) => [x,y-32,p]);
  let initial = author?.tree.pawnOrigins;
  if (author && !initial) {
    // Legacy trees did not record source history. Do not guess the identities
    // of dynamically relocated pawns; give those tree-local identities.
    const dynamic = new Map(author.tree.start.dynamic), removed = new Set(author.tree.start.removed);
    const base = new Map(pieces.filter(([x,y,p]) => p === "pawnsW" && !removed.has(`${x},${y}`)).map(([x,y]) => [`${x},${y}`,`${x},${y}`]));
    for (const [k,p] of dynamic) { base.delete(k); if (p === "pawnsW") base.set(k,`tree:${author.tree.id}:${k}`); }
    initial = [...base];
  }
  return trackWhitePawns(pieces,history,initial);
}
function ignoredSquares(history = session.game.history) { return ignoredPawnSquares(pawnOrigins(history),captureReview.ignoredPawns); }
function blackPawnOrigins(history=session.game.history) {
  return trackBlackPawns(catalogue.geometry.pieces.map(([x,y,p])=>[x,y-32,p]),history,author?.tree.blackPawnOrigins??null);
}
function ignoredBlackSquares(history=session.game.history) { return ignoredPawnSquares(blackPawnOrigins(history),captureReview.ignoredBlackPawns); }
function chainSummary(chain) {
  return `${chain.status}, ${chain.branchCount ? `${chain.branchCount} branches, ` : ""}${chain.moveCount ?? chain.moves.length-(chain.waits??0)} moves${chain.waits ? ` + ${chain.waits} Black waits required${chain.branchCount ? " across branches" : ""}` : ""}`;
}

function updatePreview() {
  $("preview-back").disabled=!preview || preview.node===0;
  $("preview-next").disabled=!preview?.choices.length;
  $("preview-close").disabled=!preview;
  $("preview-choice").hidden=$("preview-choice-label").hidden=!(preview?.choices.length>1);
  $("preview-choice").replaceChildren(...(preview?.choices??[]).map(n=>new Option(n.text,n.id)));
  $("preview-history").replaceChildren(...(preview?.path??[]).map(n=>{
    const li=document.createElement("li"); li.textContent=n.text; return li;
  }));
  $("preview-history").scrollTop=$("preview-history").scrollHeight;
  if (preview) $("preview-status").textContent=`Read-only preview · ${preview.current.text}${preview.current.endpoint ? ` · ${preview.current.endpoint}` : preview.choices.length>1 ? " · Choose either White continuation below." : ""}`;
  schedule();
}
function closePreview() {
  preview=null;
  $("preview-status").textContent="Click a square to inspect Black's automatic refutation. Nothing is recorded.";
  updatePreview();
}
function openPreview() {
  preview=null;
  try {
    if (author) throw new Error("Return from manual authoring to inspect an automatic refutation.");
    if (!authorTarget || analyzing) throw new Error(analyzing ? "Pawn analysis is still running." : "Choose a classified sacrifice square.");
    const capture=captureClasses.get(authorTarget.join())?.captures.find(c=>c.from.join()===$("author-capturer").value);
    if (!capture) throw new Error("Choose a Black capturing piece.");
    const pieces=session.game.store.visiblePieces(catalogue.manifest.bounds,session.game.removed,session.game.dynamic);
    if (pieces.truncated) throw new Error("Cannot preview a truncated component.");
    const queen=session.positionOf(catalogue.manifest.markers.whiteQueenStart,"queensW");
    if (!queen) throw new Error("No state queen in this review position.");
    preview=new CapturePreview(pieces.pieces,catalogue.manifest.bounds,queen,authorTarget,capture);
    if (currentMarks().get(authorTarget.join())==="unsafe") preview.nodes[0].text+=" Your saved policy forbids this capture; preview does not change that marking.";
  } catch(error) { $("preview-status").textContent=`No automatic preview: ${error.message}`; }
  updatePreview();
}
function stepPreview(back=false) {
  if (!preview) return;
  try { if (back) preview.back(); else if (preview.choices.length) preview.next(Number($("preview-choice").value)); }
  catch(error) { closePreview(); $("preview-status").textContent=error.message; return; }
  updatePreview();
}
$("preview-back").onclick=()=>stepPreview(true);
$("preview-next").onclick=()=>stepPreview();
$("preview-close").onclick=closePreview;
$("author-capturer").onchange=()=>{ if (!author) openPreview(); };
$("capture-tool").onchange=closePreview;

function authorProjects() {
  const value = $("author-project").value;
  $("author-project").replaceChildren(...captureReview.authors.map(t => new Option(reviewOptionLabel(`(${t.target}) captured from (${t.capturer})`,`${t.nodes.length-1} moves`),t.id)));
  if (captureReview.authors.some(t => t.id === value)) $("author-project").value = value;
  const link = $("author-link").value;
  $("author-link").replaceChildren(...captureReview.authors.flatMap(t => t.nodes.map((n,i) => new Option(`(${t.target}) · node ${i} · ${n.status}`,`${t.id}/${i}`))));
  if (link) $("author-link").value = link;
}
async function authorRefresh() {
  $("author-delete").disabled = busy || !captureReview.authors.length;
  $("author-undo-delete").disabled = busy || deletedTree?.fingerprint!==captureReview.fingerprint;
  $("author-chain").disabled = busy || !author || author.node === 0 || author.game.turn !== "W"
    || !supportsPawnChainReview(catalogue);
  authorProjects();
  for (const id of ["author-play","author-back","author-approve","author-reopen","author-node","author-move","author-response","author-connect","author-follow","author-unlink"]) $(id).disabled = !author || busy;
  if (!author || busy) return;
  const active = author, node = author.node, coverage = await author.coverage();
  if (author !== active || node !== active.node) return;
  authorMoves = coverage.legal;
  const ignored = ignoredSquares();
  const relevantMissing = coverage.missing.filter(m => m.piece !== "pawnsW" || !ignored.has(m.from.join(",")));
  const label = m => `${m.piece}: (${m.from}) → (${m.to})${m.captured ? ` × ${m.captured}` : ""}`;
  $("author-move").replaceChildren(...authorMoves.map((m,i) => new Option(`${m.piece === "pawnsW" && ignored.has(m.from.join(",")) ? "IGNORABLE / White wait · " : coverage.missing.some(n => JSON.stringify(n) === JSON.stringify(m)) ? "NEW · " : "Recorded · "}${label(m)}`,i)));
  const recorded = author.children[0]?.move;
  const recordedIndex = recorded ? authorMoves.findIndex(m=>JSON.stringify(m)===JSON.stringify(recorded)) : -1;
  if (recordedIndex >= 0) $("author-move").value = String(recordedIndex);
  $("author-node").replaceChildren(...author.tree.nodes.map((n,i) => new Option(i === 0 ? "Hypothetical setup (node 0)" : `${label(n.move)} · ${n.status} (node ${i} from ${n.parent})`,i)));
  $("author-node").value = String(author.node);
  $("author-status").textContent = `Node ${node} · ${author.game.turn === "W" ? "White" : "Black"} to move · ${author.children.length} recorded replies · ${relevantMissing.length} unrecorded non-ignorable moves · ${coverage.missing.length-relevantMissing.length} ignorable pawn moves covered by your assertion. ${coverage.approved ? "User-approved containment endpoint." : "Open: record a response or justify containment."} ${captureReview.warning}`;
  $("author-play").disabled = !authorMoves.length;
  $("author-back").disabled = node === 0;
  $("author-approve").disabled = node === 0 || author.children.length > 0;
  $("author-response").disabled = author.game.turn !== "B";
  $("author-follow").disabled = !author.tree.nodes[node].link;
  if (author.tree.nodes[node].link) $("author-status").textContent += " A reusable continuation is connected; Follow connection validates its entry position.";
  if (author.tree.nodes[node].notes) $("author-status").textContent += ` ${author.tree.nodes[node].notes}`;
}
async function authorAction(action) {
  if (busy || !session) return;
  busy = true;
  try {
    await action();
    if (author) { session.game = author.game; author.saveTo(captureReview); }
    selected = null; threatSession = null;
  } catch (error) { $("author-status").textContent = error.message; busy = false; schedule(); return; }
  busy = false; await refresh();
}
function authorSession() {
  if (!originalSession) originalSession = session;
  session = new ReviewSession(catalogue, originalSession.item, author.game);
  $("capture-tool").value = "play";
}

async function updateThreats(request) {
  if (!session || !captureReview) return;
  if (threatSession === session && threatVersion === session.game.positionVersion) return;
  const visible = session.game.store.visiblePieces(catalogue.manifest.bounds, session.game.removed, session.game.dynamic);
  if (visible.truncated) throw new Error("Review fixture is truncated; cannot display complete threats.");
  activeConfiguration=catalogue.configurations ? catalogue.configurations.find(c=>matchesReviewConfiguration(c,visible.pieces))?.id ?? "unreviewed-bishop-configuration" : configurationKey(session.item);
  authoredSquares = new Set(captureReview.authors.filter(t => JSON.stringify(t.source) === JSON.stringify(pack(session.game))).map(t => t.target.join(",")));
  const queen = session.positionOf(author ? author.tree.target : catalogue.manifest.markers.whiteQueenStart, "queensW");
  threats = blackThreats(queen ? visible.pieces.filter(([x,y])=>x!==queen[0] || y!==queen[1]) : visible.pieces, catalogue.manifest.bounds,ignoredBlackSquares());
  const guardContext=currentGuardContext();
  threats=addGuardThreats(threats,visible.pieces.filter(([x,y])=>!queen || x!==queen[0] || y!==queen[1]),catalogue.manifest.bounds,guardContext.externalGuards);
  if(catalogue.captureBounds) {
    const b=catalogue.captureBounds;
    threats=new Map([...threats].filter(([k])=>{const [x,y]=k.split(",").map(Number);return x>=b.minX && x<=b.maxX && y>=b.minY && y<=b.maxY;}));
  }
  const active=session, version=session.game.positionVersion;
  const isCurrent=()=>request===refreshId && session===active && session.game.positionVersion===version;
  analyzing=true; captureClasses=new Map(); authorTarget=null;
  for (const id of ["strategy-phase","strategy-approve-next","review-approve","author-start"]) $(id).disabled=true;
  $("capture-status").textContent="Checking pawn strategies… You can still pan and zoom.";
  schedule();
  let classes;
  try {
    classes = queen ? await classifyQueenCapturesCooperatively([visible.pieces,catalogue.manifest.bounds,queen,threats,ignoredSquares(),
      captureReviewOptions(guardContext,visible.pieces,ignoredBlackSquares())],{isCurrent}) : new Map();
  } finally { if (isCurrent()) analyzing=false; }
  if (!isCurrent() || classes===null) return;
  captureClasses=classes;
  captureReview.observe(threats); captureReview.persist();
  threatSession = session; threatVersion = session.game.positionVersion;
}
function drawCaptureOverlay() {
  if (!captureReview || $("capture-overlay").value === "off") return;
  const keys = new Set($("capture-overlay").value === "seen" ? captureReview.seen : threats.keys());
  const marks=currentMarks();
  for (const k of marks.keys()) keys.add(k);
  for (const k of captureClasses.keys()) keys.add(k);
  for (const k of keys) {
    const [x, y] = point(k.split(",").map(Number)), size = camera.scale;
    if (x < -size || y < -size || x > width + size || y > height + size) continue;
    const status = captureSquareStatus(marks.get(k), captureClasses.get(k));
    ctx.fillStyle = { unsafe: "#f13d4280", refutation: "#f9ba3680", safe: "#15865788", unclassified: "#8899aa55" }[status];
    ctx.fillRect(x - size / 2 + 1, y - size / 2 + 1, Math.max(1, size - 2), Math.max(1, size - 2));
    if (!author && authoredSquares.has(k)) {
      ctx.strokeStyle = "#b362ff"; ctx.lineWidth = 3;
      ctx.strokeRect(x-size/2+2,y-size/2+2,Math.max(1,size-4),Math.max(1,size-4));
    }
  }
  if (paint) {
    const a = point(paint.from), b = point(paint.to), s = camera.scale;
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
    ctx.strokeRect(Math.min(a[0], b[0]) - s / 2, Math.min(a[1], b[1]) - s / 2, Math.abs(a[0] - b[0]) + s, Math.abs(a[1] - b[1]) + s);
  }
}
function captureStatus(message = "") {
  if (!captureReview) return;
  const unsafe = [...currentMarks().values()].filter(v => v === "unsafe").length;
  $("capture-status").textContent = message || captureReview.warning || `${unsafe} unsafe squares · ${captureReview.ignoredPawns.size} ignorable White pawns · ${captureReview.ignoredBlackPawns.size} expendable Black pawns · ${threats.size} currently threatened · ${captureReview.seen.size} encountered (not exhaustive)`;
  $("capture-lines").textContent = `${captureReview.authors.length} editable capture trees · ${captureReview.lines.length} legacy examples. Purple outlines mark squares with saved trees for this exact position, not proof of full coverage.`;
}
async function inspectCapture() {
  const active = session, version = active.game.positionVersion;
  const entry = active.game.history.findLast(m => m.piece.endsWith("B") && m.captured === "queensW");
  if (!entry) { $("capture-obligations").textContent = "No queen capture in this experiment."; return []; }
  // Reconstruct immediately after the capture, not after subsequent experiments.
  if (!obligationCache.has(entry)) {
    const { SparseGame } = await import("./game.js");
    const probe = new SparseGame(active.game.store);
    probe.restore(structuredClone(entry.before));
    const result = await probe.move(entry.from, entry.to);
    if (!result.ok) throw new Error("Cannot reconstruct the capture for review.");
    obligationCache.set(entry, await captureObligations(probe, entry));
  }
  const ignored = ignoredSquares(active.game.history.slice(0,active.game.history.indexOf(entry)));
  const released = obligationCache.get(entry).filter(r => r.piece !== "pawnsW" || !ignored.has(r.from.join(",")));
  if (active !== session || version !== active.game.positionVersion) return released;
  // Retain the result for the capture just played, but not in later positions.
  if (active.game.history.at(-1) === entry) captureClasses.set(entry.to.join(","), {
    safe: released.length === 0, captures: [{ from: entry.from, safe: released.length === 0 }],
  });
  $("capture-obligations").textContent = released.length
    ? `Refutation required: newly opened moves for ${released.map(r => `${r.piece} at (${r.from})`).join("; ")}. Play and record the responses; this does not exhaust future branches.`
    : "No immediately new moves for non-ignorable White pieces inside this fixture. Ignorable-pawn assertions and external connections remain your review responsibility.";
  return released;
}
const point = ([x, y]) => [(x + .5 - camera.x) * camera.scale + width / 2,
  height / 2 - (y + .5 - camera.y) * camera.scale];
const square = (x, y) => [Math.floor(camera.x + (x - width / 2) / camera.scale),
  Math.floor(camera.y - (y - height / 2) / camera.scale)];

function schedule() {
  if (frame !== null) return;
  frame = requestAnimationFrame(() => { frame = null; render(); });
}

function focus(where) {
  cameraBlock = where;
  const regions = {
    gate: [0, 30, 1, 39], lock: [2, 14, -33, -12], king: [86, 105, 7, 27], all: [0, 158, -32, 60],
  };
  if(catalogue?.generic) {
    const b=where==="all" ? catalogue.manifest.bounds : catalogue.reviewBounds;
    for(const k of Object.keys(regions)) regions[k]=[b.minX,b.maxX,b.minY,b.maxY];
  }
  const [minX, maxX, minY, maxY] = regions[where];
  camera = { x: (minX + maxX + 1) / 2, y: (minY + maxY + 1) / 2,
    scale: Math.max(2, Math.min(24, (width - 70) / (maxX - minX + 1), (height - 150) / (maxY - minY + 1))) };
  schedule();
}

function drawMark(position, text, color) {
  const [x, y] = point(position), size = camera.scale;
  if (x < -size || y < -size || x > width + size || y > height + size) return;
  ctx.strokeStyle = color; ctx.lineWidth = 2;
  ctx.strokeRect(x - size / 2 + 1, y - size / 2 + 1, Math.max(1, size - 2), Math.max(1, size - 2));
  if (size < 9) return;
  ctx.font = "bold 12px system-ui"; ctx.textAlign = "left";
  const labelWidth = ctx.measureText(text).width + 8;
  ctx.fillStyle = "#262421e8"; ctx.fillRect(x + size / 2, y - 9, labelWidth, 18);
  ctx.fillStyle = color; ctx.fillText(text, x + size / 2 + 4, y + 4);
}

function drawPiece(position, piece) {
  const [x, y] = point(position), size = camera.scale;
  if (size >= 9 && images.has(piece)) ctx.drawImage(images.get(piece), x - size * .48, y - size * .48, size * .96, size * .96);
  else { ctx.fillStyle = colorOf(piece) === "W" ? "#fff5e0" : "#262421"; ctx.fillRect(x - size * .32, y - size * .32, size * .64, size * .64); }
}

function drawCoordinates() {
  if (!showCoordinates) return;
  const min = square(0, height), max = square(width, 0);
  const step = camera.scale >= 18 ? 1 : camera.scale >= 5 ? 5 : 10;
  ctx.save();
  ctx.font = "bold 11px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const label = (text, x, y) => {
    const w = Math.max(18, ctx.measureText(text).width + 6);
    ctx.fillStyle = "#262421ee"; ctx.fillRect(x-w/2,y-8,w,16);
    ctx.fillStyle = "#fff5e0"; ctx.fillText(text,x,y);
  };
  for (let x = Math.ceil(min[0]/step)*step; x <= max[0]; x += step) {
    const [px] = point([x,0]);
    if (px < 30 || px > width-30) continue;
    label(String(x),px,66); label(String(x),px,height-54);
  }
  for (let y = Math.ceil(min[1]/step)*step; y <= max[1]; y += step) {
    const [,py] = point([0,y]);
    if (py < 82 || py > height-70) continue;
    label(String(y),17,py); label(String(y),width-17,py);
  }
  ctx.restore();
}

function render() {
  ctx.fillStyle = "#b58863"; ctx.fillRect(0, 0, width, height);
  const min = square(0, height), max = square(width, 0);
  const zero=point([0,0]).map(value=>value-camera.scale/2);
  if(camera.scale>=4&&!paintCheckerboard(document,ctx,{width,height,scale:camera.scale,origin:zero,light:"#f0d9b5",dark:"#b58863"}))for (let y = min[1]; y <= max[1]; y++) for (let x = min[0]; x <= max[0]; x++) {
    if ((x + y) % 2 === 0) {
      const [sx, sy] = point([x, y]); ctx.fillStyle = "#f0d9b5";
      ctx.fillRect(sx - camera.scale / 2, sy - camera.scale / 2, camera.scale + .5, camera.scale + .5);
    }
  }
  if (!session) return;
  const labels=[];
  const mark=(...args)=>labels.push(args);
  const bounds = { minX: min[0], minY: min[1], maxX: max[0], maxY: max[1] };
  const visible = preview ? {pieces:[...preview.board].map(([k,p])=>[...k.split(",").map(Number),p])}
    : session.game.store.visiblePieces(bounds, session.game.removed, session.game.dynamic);
  $("review-interior-legend").hidden=!$("review-interiors").checked;
  if($("review-interiors").checked) {
    const layers=componentReviewInteriorLayers(catalogue,reviewTemplates);
    renderRegionLegend(document,$("review-interior-legend"),layers);
    for(const layer of layers)forEachVisibleRegionRun(layer,bounds,(y,left,right)=>{
      const [x,sy]=point([left,y]);ctx.fillStyle=layer.color;
      ctx.fillRect(x-camera.scale/2,sy-camera.scale/2,(right-left+1)*camera.scale,camera.scale);
    });
  }
  if (!preview) drawCaptureOverlay();
  if(catalogue.transit && !preview) {
    ctx.strokeStyle="#68d7ff"; ctx.lineWidth=3; ctx.setLineDash([6,4]);
    ctx.beginPath();ctx.moveTo(...point(catalogue.route.entry));ctx.lineTo(...point(catalogue.route.exit));ctx.stroke();ctx.setLineDash([]);
    mark(catalogue.route.entry,"through entry","#68d7ff");mark(catalogue.route.exit,"through exit","#68d7ff");
  }
  // Guarding diagonals belong to the board layer, below piece sprites.
  const externalGuards=currentGuardContext().externalGuards;
  // A viewport clips the drawing, never the occupancy used to stop a ray.
  // Review fixtures are loaded in full when opened, including offscreen walls.
  const guardPieces=externalGuards.length?(preview?visible.pieces:
    session.game.store.visiblePieces(catalogue.manifest.bounds,session.game.removed,session.game.dynamic).pieces):[];
  const guardBoard=new Map(guardPieces.filter(p=>p[2]!=="queensW" || p[0]!==catalogue.manifest.markers.whiteQueenStart[0] || p[1]!==catalogue.manifest.markers.whiteQueenStart[1]).map(([x,y,p])=>[`${x},${y}`,p]));
  for(const guard of externalGuards) {
    const board=guardBoard;
    if(preview && !board.has(guard.from.join())) continue;
    const ray=[...guardAttacks(guard,board,catalogue.manifest.bounds)];
    if(ray.length) {
      ctx.strokeStyle="#d385ff";ctx.lineWidth=3;ctx.setLineDash([7,5]);ctx.beginPath();ctx.moveTo(...point(guard.from));ctx.lineTo(...point(ray.at(-1).split(",").map(Number)));ctx.stroke();ctx.setLineDash([]);
      mark(guard.from,`${guard.name} · off-screen queen`,"#d385ff");
    }
  }
  for (const [x, y, piece] of visible.pieces) {
    if(preview?.externalGuards.some(g=>g.from[0]===x && g.from[1]===y)) continue;
    if (animation && animation.move.to[0] === x && animation.move.to[1] === y && animation.move.piece === piece) continue;
    drawPiece([x, y], piece);
  }
  if(catalogue.captureBounds) {
    const b=catalogue.captureBounds;
    for(const [x,y] of visible.pieces) if(x<b.minX || x>b.maxX || y<b.minY || y>b.maxY) {
      const [px,py]=point([x,y]);ctx.fillStyle="#32343d66";ctx.fillRect(px-camera.scale/2,py-camera.scale/2,camera.scale,camera.scale);
    }
    const a=point([b.minX,b.maxY]),z=point([b.maxX,b.minY]);ctx.strokeStyle="#d385ff";ctx.lineWidth=2;
    ctx.strokeRect(a[0]-camera.scale/2,a[1]-camera.scale/2,z[0]-a[0]+camera.scale,z[1]-a[1]+camera.scale);
  }
  for (const k of ignoredSquares()) {
    const [x,y] = point(k.split(",").map(Number));
    ctx.strokeStyle = "#00e5ff"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x,y,camera.scale*.42,0,Math.PI*2); ctx.stroke();
  }
  for(const k of ignoredBlackSquares()) {
    const [x,y]=point(k.split(",").map(Number));
    ctx.strokeStyle="#ff8bd1";ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(x,y,camera.scale*.42,0,Math.PI*2);ctx.stroke();
  }
  if(!catalogue.generic) {
  mark(catalogue.landmarks.rightPawn, "critical right", "#ffe073");
  mark(catalogue.landmarks.leftPawn, "critical left", "#ffe073");
  mark(catalogue.landmarks.one, "1", "#95dcf4"); mark(catalogue.landmarks.two, "2", "#95dcf4");
  mark(catalogue.landmarks.lockClosed, "lock", "#d8aeff");
  }
  const next = preview ? null : author ? null : session.nextMove;
  if (next) {
    const from = point(next.from), to = point(next.to);
    ctx.strokeStyle = "#249cd9"; ctx.lineWidth = 3; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(...from); ctx.lineTo(...to); ctx.stroke(); ctx.setLineDash([]);
    mark(next.to, next.phase === "response" ? "Black response" : next.phase, "#8bdbff");
  }
  if (selected) mark(selected, "selected", "#91d771");
  if (preview) {
    const move=preview.current.move;
    if (move && move.kind!=="wait") {
      ctx.strokeStyle="#249cd9"; ctx.lineWidth=3;
      ctx.beginPath(); ctx.moveTo(...point(move.from)); ctx.lineTo(...point(move.to)); ctx.stroke();
      mark(move.to,"last move","#8bdbff");
    } else if (preview.node===0) mark(authorTarget,"sacrifice preview","#8bdbff");
  }
  if (animation) {
    const progress = Math.min(1, (performance.now() - animation.start) / 220);
    drawPiece(motionPoint(animation.move, progress), animation.move.piece);
    if (progress < 1) schedule();
    else { const done = animation.done; animation = null; done(); schedule(); }
  }
  for(const args of labels)drawMark(...args);
  drawCoordinates();
}

async function refresh(message = null) {
  if (!session) return;
  if (preview) closePreview();
  const request = ++refreshId, active = session;
  const checks = await active.checks();
  if (request !== refreshId || active !== session) return;
  await updateThreats(request);
  if (request !== refreshId || active !== session) return;
  captureStatus();
  let captureNeedsRefutation = false;
  try { captureNeedsRefutation = (await inspectCapture()).length > 0; }
  catch (error) { captureNeedsRefutation = true; $("capture-obligations").textContent = error.message; }
  if (request !== refreshId || active !== session) return;
  const decision = decisions.decision(session.item);
  $("review-title").textContent = session.item.title;
  $("review-decision").textContent = { pending: "Pending", approved: "Approved example", rejected: "Needs correction", stale: "Needs re-review" }[decision.status];
  $("review-decision").dataset.status = decision.status;
  $("review-conditions").textContent = session.item.conditions;
  $("review-exceptions").textContent = session.item.exceptions;
  const approved = catalogue.cases.filter(item => decisions.decision(item).status === "approved").length;
  $("review-progress").textContent = `${approved} of ${catalogue.cases.length} examples approved · not full component coverage`;
  $("review-checks").replaceChildren(...checks.rows.map(row => {
    const li = document.createElement("li"); li.textContent = `${row.pass ? "✓" : "○"} ${row.name}`; li.dataset.pass = row.pass; return li;
  }));
  $("review-case").disabled = busy;
  for (const id of ["review-reload", "review-setup", "review-reject", "review-pending", "review-export"]) $(id).disabled = busy;
  $("review-import").disabled = busy; $("review-notes").disabled = busy;
  $("review-previous").disabled = busy || !session.game.history.length;
  $("review-next").disabled = busy || !session.nextMove;
  $("review-approve").disabled = busy || !checks.canApprove || captureNeedsRefutation;
  if (author) for (const id of ["review-case","review-reload","review-setup","review-approve","review-reject","review-pending","review-next"]) $(id).disabled = true;
  $("review-next").textContent = session.nextMove?.phase === "response" ? "Test Black response →" : "Move →";
  $("review-setup").textContent = catalogue.inventory ? "Reload snapshot" : "Show setup from start";
  $("review-storage").textContent = decisions.warning || "Decisions stay in this browser. Export to share or back them up.";
  if (message) $("review-narration").textContent = message;
  else $("review-narration").textContent = session.cursor === null
    ? "Unclassified experiment. The proposal will not continue; undo or reload. You can still play manually."
    : catalogue.inventory ? "Explicit local snapshot, not a move sequence. Inspect captures and use Approve this arrangement above."
    : session.complete ? session.item.effect
      ? "End of proposed response. Inspect its effect, experiment, and decide whether to approve this exact example."
      : "No response has been classified. Explore manually and save your notes; approval is unavailable."
    : `${session.game.turn === "W" ? "White" : "Black"} to move · ${session.nextMove.phase}: ${session.nextMove.text}`;
  if (author) $("review-narration").textContent = "Refutation authoring: use the legal-move list or click pieces. Back preserves branches. Changes save automatically.";
  await authorRefresh();
  await strategyCoverage();
  schedule();
}

function saveDraft() {
  if (!session) return;
  const text = $("review-notes").value;
  if (text === decisions.decision(session.item).notes) drafts.delete(session.item.id);
  else drafts.set(session.item.id, text);
}
function hasUnsavedNotes() {
  saveDraft();
  return Boolean($("capture-explanation").value.trim() || $("capture-connection").value.trim())
    || [...drafts].some(([id, text]) => text !== decisions.decision(catalogue.cases.find(item => item.id === id)).notes);
}
async function openCase(id, atStart = false) {
  if (busy) return;
  saveDraft(); busy = true; await refresh();
  let message;
  try {
    const next = await ReviewSession.create(catalogue, id, { atStart });
    await next.game.store.ensureBounds(next.game.store.manifest.bounds);
    session = next; selected = null; authorTarget=null;
    $("author-start").disabled=true; $("author-capturer").replaceChildren();
    $("review-case").value = id;
    $("review-notes").value = drafts.get(id) ?? decisions.decision(next.item).notes;
    focus("gate");
  } catch (error) { message = error.message; $("review-narration").textContent = message; }
  finally { busy = false; await refresh(message); }
}

async function animate(move) {
  if (!move) return;
  const block = move.piece === "kingsB" ? "king" : move.to[1] < -12 ? "lock" : "gate";
  if (block !== cameraBlock) focus(block);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  return new Promise(done => { animation = { move, start: performance.now(), done }; schedule(); });
}

async function act(action) {
  if (!session || busy) return;
  if (author) { if (action === "previous") await authorAction(() => author.back()); else $("author-status").textContent = "Choose a recorded node to replay, or choose a legal move to extend a branch."; return; }
  busy = true; selected = null; await refresh();
  let message;
  try {
    if (action === "previous") { session.previous(); focus(session.nextMove?.piece === "kingsB" ? "king" : session.nextMove?.to[1] < -12 ? "lock" : "gate"); }
    else { const result = await session.next(); message = result.message; if (result.ok) await animate(result.move); }
  } catch (error) { message = error.message; }
  finally { busy = false; await refresh(message); }
}

async function decide(status) {
  if (!session || busy) return;
  busy = true; await refresh();
  let message;
  try {
    if (status === "approved" && (await inspectCapture()).length) throw new Error("This capture opens White moves. Record and review their refutations before approving a capture policy; the scripted capture alone is not sufficient.");
    await decisions.set(session, status, $("review-notes").value);
    drafts.delete(session.item.id);
    message = status === "approved" ? "Approved this exact example. This does not enable an automatic opponent."
      : status === "rejected" ? "Marked as needing correction; notes saved." : "Notes saved; example remains pending.";
  } catch (error) { message = error.message; }
  finally { busy = false; await refresh(message); }
}

$("review-case").onchange = () => openCase($("review-case").value);
$("review-reload").onclick = () => openCase(session.item.id);
$("review-setup").onclick = () => openCase(session.item.id, true);
$("review-next").onclick = () => act("next"); $("review-previous").onclick = () => act("previous");
$("review-approve").onclick = () => decide("approved"); $("review-reject").onclick = () => decide("rejected");
$("review-pending").onclick = () => decide("pending");
$("review-notes").oninput = () => saveDraft();
$("review-export").onclick = () => {
  const blob = new Blob([decisions.export()], { type: "application/json" });
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = "minsky-component-review-decisions.json"; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  refresh("Exported saved decisions. Save pending notes before exporting if you want to include them.");
};
$("review-import").onchange = async event => {
  const file = event.target.files[0]; if (!file || busy) return;
  busy = true; await refresh(); let message;
  try {
    if (file.size > 500_000) throw new Error("Review file is too large.");
    saveDraft();
    decisions.import(await file.text());
    if (!drafts.has(session.item.id)) $("review-notes").value = decisions.decision(session.item).notes;
    message = "Imported saved review decisions. Changed geometry or case definitions require re-review.";
  } catch (error) { message = `Import failed: ${error.message}`; }
  finally { busy = false; event.target.value = ""; await refresh(message); }
};
for (const button of document.querySelectorAll("[data-focus]")) button.onclick = () => focus(button.dataset.focus);
function zoom(factor,pointer=drag??paint) {
  const scale=Math.max(2,Math.min(90,camera.scale*factor));
  if(scale===camera.scale)return;
  const rect=pointer?canvas.getBoundingClientRect():null;
  Object.assign(camera,zoomBoardCamera(camera,scale,pointer?pointer.x-rect.left-width/2:0,pointer?pointer.y-rect.top-height/2:0));
  if(drag)drag.zoomed=true;
  schedule();
}
$("review-zoom-in").onclick = () => zoom(1.35); $("review-zoom-out").onclick = () => zoom(1 / 1.35);
$("review-coordinates").onclick = () => {
  showCoordinates = !showCoordinates;
  $("review-coordinates").setAttribute("aria-pressed",String(showCoordinates));
  schedule();
};
canvas.onwheel = event => { event.preventDefault(); zoom(Math.exp(-event.deltaY * .0015), {x:event.clientX,y:event.clientY}); };
canvas.onpointerdown = event => {
  if (event.button !== 0 || busy || drag || paint) return;
  canvas.setPointerCapture(event.pointerId);
  if (session && captureReview && ["unsafe","safe","default"].includes($("capture-tool").value) && !event.shiftKey) {
    const rect = canvas.getBoundingClientRect(), from = square(event.clientX - rect.left, event.clientY - rect.top);
    paint = { id:event.pointerId,x:event.clientX,y:event.clientY,from, to: from, status: $("capture-tool").value }; selected = null; schedule(); return;
  }
  drag = {id:event.pointerId,x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,moved:false};
};
canvas.onpointermove = event => {
  const rect = canvas.getBoundingClientRect(), local = [event.clientX - rect.left, event.clientY - rect.top];
  if (drag && drag.id===event.pointerId) {
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)>4) drag.moved=true;
    if (drag.moved) {camera.x-=dx/camera.scale;camera.y+=dy/camera.scale;schedule();}
    drag.x=event.clientX;drag.y=event.clientY;
  }
  $("review-coordinate").textContent = `${square(...local).join(", ")} · Drag or WASD to pan · Scroll or Q/E to zoom in/out · F to fit · Amber: important pawns · Cyan: next move`;
  const at = square(...local).join(","), classification = captureClasses.get(at);
  if (classification) {
    const status = captureSquareStatus(currentMarks().get(at), classification);
    const blockers = classification.captures.filter(c => c.released).map(c => `capture from (${c.from}) frees ${c.released.piece} at (${c.released.from}) → (${c.released.to})`);
    $("review-coordinate").textContent = `${at} · ${status} · Supported capturers: ${classification.captures.filter(c => c.safe).map(c => `(${c.from})${c.chain ? `: ${chainSummary(c.chain)}` : ""}`).join("; ") || "none"}${status === "refutation" ? ` · ${blockers.join("; ")}` : ""}`;
  }
  if (paint && paint.id===event.pointerId) {paint.x=event.clientX;paint.y=event.clientY;paint.to=square(...local);schedule();}
};
canvas.onlostpointercapture=canvas.onpointercancel = event => {
  if((drag??paint)?.id!==event.pointerId)return;
  drag=null;paint=null;schedule();
};
canvas.onpointerup = async event => {
  if((drag??paint)?.id!==event.pointerId)return;
  if (paint) {
    try { captureReview.markRectangle(paint.from, paint.to, paint.status,activeConfiguration ?? configurationKey(session.item)); captureStatus(); }
    catch (error) { captureStatus(error.message); }
    paint = null; schedule(); await strategyCoverage(); return;
  }
  const click = drag && !drag.moved && !drag.zoomed; drag = null;
  if (!click || busy || !session || camera.scale < 9) return;
  const active = session, rect = canvas.getBoundingClientRect(), destination = square(event.clientX - rect.left, event.clientY - rect.top);
  if ($("capture-tool").value === "ignore-pawn") {
    if(author){captureStatus("Return to the component position before changing permanent pawn markings.");return;}
    const squareKey=destination.join(","),whiteIdentity=pawnOrigins().get(squareKey);
    const black=whiteIdentity===undefined;
    const identity = black ? blackPawnOrigins().get(squareKey) : whiteIdentity;
    if (!identity) { captureStatus("Click a White or Black pawn to toggle its ignorable / expendable status."); return; }
    const ignored=!(black?captureReview.ignoredBlackPawns:captureReview.ignoredPawns).has(identity),color=black?"B":"W";
    let message;
    busy=true;
    try {
      captureReview.setPawnIgnored(identity,ignored,color);
      await shareComponentPawnMarks({review:captureReview,identity,ignored,color});
    } catch(error) {message=error.message;}
    finally {busy=false;}
    threatSession = null; selected = null; await refresh(message); return;
  }
  if ($("capture-tool").value === "inspect") {
    if (author) { $("author-status").textContent = "Return to the original position before starting a different capture."; return; }
    const classification = captureClasses.get(destination.join(","));
    authorTarget = classification ? destination : null;
    $("author-capturer").replaceChildren(...(classification?.captures ?? []).map(c => new Option(`${c.externalGuard ? `Off-screen ${c.externalGuard} queen` : `(${c.from})`} · ${c.chain ? `${c.chain.status}: ${c.chain.reason}` : c.safe ? "no new White moves" : "refutation needed"}`,c.from.join(","))));
    const supported=classification?.captures.find(c=>c.safe);
    if (supported) $("author-capturer").value=supported.from.join();
    $("author-start").disabled = !classification;
    const saved = captureReview.authors.find(t => t.target.join(",") === destination.join(",") && JSON.stringify(t.source) === JSON.stringify(pack(session.game)));
    if (saved) $("author-project").value = saved.id;
    $("author-status").textContent = saved ? `Target (${destination}) has a saved tree selected below. Click Open saved tree, or choose a capturer to start another.` : classification ? `Target (${destination}). Select Black's capturer and click Start this capture.` : "Choose a classified threat square, not a square occupied by another White piece.";
    openPreview();
    return;
  }
  busy = true; await refresh(); let message;
  try {
    const piece = await active.game.pieceAt(...destination);
    if (!selected) selected = piece ? destination : null;
    else if (selected[0] === destination[0] && selected[1] === destination[1]) selected = null;
    else if (piece && colorOf(piece) === colorOf(await active.game.pieceAt(...selected))) selected = destination;
    else {
      const result = author ? await author.move(selected, destination) : await active.manual(selected, destination); selected = null;
      if (author && result.ok) author.saveTo(captureReview);
      message = result.ok ? active.cursor === null ? "Manual experiment: no classified continuation. Undo or reload to return to the proposal." : result.message : result.message;
      if (result.ok) await animate(active.game.history.at(-1));
    }
  } catch (error) { message = error.message; selected = null; }
  finally { busy = false; await refresh(message); }
};
document.addEventListener("keydown", event => {
  if (boardCameraShortcut(event, {pan:(dx,dy)=>{
    camera.x+=dx*80/camera.scale; camera.y+=dy*80/camera.scale; schedule();
  },zoom,fit:()=>focus("all")})) return;
  const action = keyboardPlaybackAction(event);
  if (preview && ["next","back"].includes(action)) { event.preventDefault(); stepPreview(action==="back"); return; }
  if (["next", "back"].includes(action)) { event.preventDefault(); act(action === "next" ? "next" : "previous"); }
});
window.addEventListener("beforeunload", event => { if (session && hasUnsavedNotes()) { event.preventDefault(); event.returnValue = ""; } });
new ResizeObserver(() => {
  const rect = canvas.getBoundingClientRect(), dpr = devicePixelRatio || 1;
  width = rect.width; height = rect.height; canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); schedule();
}).observe(canvas);

try {
  const [response] = await Promise.all([
    fetch("./data/templates.json"),
    ...Object.entries(pieceSources).map(([piece, source]) => new Promise(resolve => {
      const image = new Image(); image.onload = () => { images.set(piece, image); resolve(); }; image.onerror = resolve; image.src = source;
    })),
  ]);
  if (!response.ok) throw new Error("Could not load component templates.");
  reviewTemplates = (await response.json()).templates;
  inventoryArrangements=instructionReviewArrangements(reviewTemplates);
  navigationEntries.push(...additionalReviewEntries(reviewTemplates));
  catalogue = await createPhaseCatalogue(reviewTemplates,componentLineBindings[0]);
  catalogueCache.set(componentLineBindings[0].id,Promise.resolve(catalogue));
  let storage = null; try { storage = localStorage; } catch { /* Export remains available. */ }
  reviewStorage = storage;
  decisions = new ReviewDecisions(catalogue);
  let sharedDefaults = null;
  try {
    const shared = await fetch("./data/reviews/downward-gate-capture-review.json", { cache: "no-cache" });
    if (shared.ok) sharedDefaults = await shared.text();
  } catch { /* Existing browser-local work remains usable offline. */ }
  sharedGateDefaults = sharedDefaults;
  try {
    const shared = await fetch("./data/reviews/component-redesign-reviews.json",{cache:"no-cache"});
    if (shared.ok) for (const review of parseReviewBundle(await shared.text())) sharedReviews.set(review.fingerprint,review.export());
  } catch { /* Browser-local work remains authoritative if defaults are unavailable. */ }
  const legacyRaw=storage?.getItem(`minsky-capture-review.v1.${legacyGateFingerprint}`) ?? sharedDefaults;
  const fingerprint = await reviewFingerprint(catalogue);
  captureReview = new CaptureReview(fingerprint, storage, sharedReviews.get(fingerprint) ?? await gateAnnotationDefaults(legacyRaw,catalogue));
  captureReview.beginCampaign(REVIEW_CAMPAIGN);
  visitedReviews.set(captureReview.fingerprint,captureReview);
  await shareComponentPawnMarks();
  populateComponentMenu();
  populateReviewCases();
  await openCase(catalogue.cases[0].id);
  await refreshProgress();
} catch (error) { $("review-narration").textContent = error.message; }

$("capture-overlay").onchange = schedule;
$("review-interiors").onchange = schedule;
$("capture-tool").onchange = () => { selected = null; schedule(); };
$("capture-undo").onclick = async () => { if (!captureReview?.undo()) return; captureStatus(); schedule(); await strategyCoverage(); };
$("capture-export").onclick = () => {
  if (!captureReview) return;
  const url = URL.createObjectURL(new Blob([captureReview.export()], { type: "application/json" }));
  const a = document.createElement("a"); a.href = url; a.download = catalogue.generic ? `minsky-capture-review-${catalogue.bindingId.replace(/[^a-z0-9-]/gi,"-")}.json` : "minsky-capture-review.json"; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$("capture-import").onchange = async event => {
  const file = event.target.files[0]; if (!file || !captureReview || busy) return;
  try {
    if (file.size > 25000000) throw new Error("Capture file is too large.");
    const raw=await file.text();
    if(JSON.parse(raw).format==="minsky-component-review-bundle/v1") {
      const imported=parseReviewBundle(raw); // Validate everything before changing any review.
      for(const review of imported) review.beginCampaign(REVIEW_CAMPAIGN);
      for(const review of imported) {
        review.storage=reviewStorage; review.persist(); visitedReviews.set(review.fingerprint,review);
        if(review.fingerprint===captureReview.fingerprint) captureReview=review;
      }
    } else {
      const imported=new CaptureReview(captureReview.fingerprint);
      imported.import(raw);imported.beginCampaign(REVIEW_CAMPAIGN);
      imported.storage=reviewStorage;imported.persist();captureReview=imported;visitedReviews.set(imported.fingerprint,imported);
    }
    await shareComponentPawnMarks();
    threatSession=null; await refresh();await refreshProgress();
  }
  catch (error) { captureStatus(error.message); }
  finally { event.target.value = ""; }
};
$("capture-save-line").onclick = async () => {
  if (author) { $("author-status").textContent = "Branches already save automatically. Use Approve leaf to attach your containment explanation."; return; }
  if (!session || busy) return;
  const entry = session.game.history.findLast(m => m.piece.endsWith("B") && m.captured === "queensW");
  if (!entry) { captureStatus("First play a Black capture of the white queen, then its refutation."); return; }
  busy = true;
  try {
    const obligations = await inspectCapture();
    if (obligations.length && session.game.history.at(-1) === entry) throw new Error("New White moves require a continuation after the capture before saving.");
    captureReview.saveLine({ caseId: session.item.id, endpoint: $("capture-endpoint").value,
      connection: $("capture-connection").value.trim(), explanation: $("capture-explanation").value.trim(),
      moves: session.game.history.map(({ from, to, piece, captured }) => ({ from: [...from], to: [...to], piece, captured: captured ?? null })) });
    $("capture-explanation").value = ""; $("capture-connection").value = "";
    captureStatus("Saved a legality-checked example. This does not approve unrecorded White branches or a pipe handoff.");
  } catch (error) { captureStatus(error.message); }
  finally { busy = false; }
};

$("author-start").onclick = () => authorAction(async () => {
  if (!authorTarget || author) throw new Error("Choose a capture square first.");
  if(captureClasses.get(authorTarget.join())?.captures.find(c=>c.from.join()===$("author-capturer").value)?.externalGuard)
    throw new Error("Use the automatic preview for this conditional off-screen capture. A playable authored tree requires the actual register queen in the adjoining machine context.");
  author = await RefutationAuthor.create(session.game.store, session.game,
    session.positionOf(catalogue.manifest.markers.whiteQueenStart,"queensW"), authorTarget,
    $("author-capturer").value.split(",").map(Number), session.item.id, pawnOrigins(),{origins:blackPawnOrigins(),ignored:ignoredBlackSquares()});
  author.tree.fixtureFingerprint=await geometryFingerprint(catalogue.geometry);
  authorSession();
});
$("author-chain").onclick = () => authorAction(async () => {
  if (!author || author.node === 0 || author.game.turn !== "W") throw new Error("Record a Black waiting move first, then recheck the chain from White's turn.");
  const initial = new RefutationAuthor(author.store,author.tree).game;
  const visible = game => game.store.visiblePieces(catalogue.manifest.bounds,game.removed,game.dynamic);
  const before = visible(initial), after = visible(author.game);
  if (before.truncated || after.truncated) throw new Error("Cannot check a truncated fixture.");
  const board = pieces => new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  const options = {...pawnChainOptions(currentGuardContext(),after.pieces),ignoredBlackPawns:[...ignoredBlackSquares()]};
  options.waitingLock.closed ||= author.waitingLockClosed;
  const chain = analyzePawnChain(board(before.pieces),board(after.pieces),catalogue.manifest.bounds,ignoredSquares(),options);
  if (!["contained","pipe-handoff"].includes(chain.status)) throw new Error(`No detected continuation: ${chain.reason}`);
  // A generated certificate is inspectable evidence, not the user's approval.
  author = await author.recordPawnStrategy(chain,
    `${chain.reason}. ${chain.handoff?.obligation ?? "Local forced-pawn containment; waiting/guard resources remain external."}`);
});
$("author-load").onclick = () => authorAction(async () => {
  const tree = captureReview.authors.find(t => t.id === $("author-project").value);
  if (!tree) throw new Error("No saved tree selected.");
  if(tree.fixtureFingerprint && tree.fixtureFingerprint!==await geometryFingerprint(catalogue.geometry)) throw new Error("Open this tree in its original route fixture; markings are shared, but exact move trees retain their setup.");
  if(catalogue.annotationFingerprint && !tree.fixtureFingerprint) throw new Error("This legacy tree has no fixture identity; use its original review fixture.");
  const candidate = authorWithCurrentPawnPolicy(tree);
  await candidate.goTo(tree.nodes.length > 1 ? 1 : 0);
  author = candidate; authorSession();
});
$("author-exit").onclick = () => authorAction(async () => {
  if (!originalSession) return;
  session = originalSession; originalSession = null; author = null;
  $("capture-tool").value = "inspect";
  $("author-status").textContent = "Returned to the original position. Your branches are saved.";
});
$("author-delete").onclick = async () => {
  if (busy) return;
  const tree=captureReview.authors.find(t=>t.id===$("author-project").value);
  if (!tree || !confirm(`Delete saved capture tree (${tree.target}) from (${tree.capturer}), including its ${tree.nodes.length-1} recorded moves? You can undo this deletion.`)) return;
  await authorAction(async () => {
    const removed=captureReview.deleteAuthor(tree.id);
    deletedTree={fingerprint:captureReview.fingerprint,tree:removed};
    if (author?.tree.id===tree.id) {
      session=originalSession; originalSession=null; author=null; $("capture-tool").value="inspect";
    }
  });
};
$("author-undo-delete").onclick = () => authorAction(async () => {
  if (deletedTree?.fingerprint!==captureReview.fingerprint) throw new Error("No deletion to undo for this component.");
  captureReview.restoreAuthor(deletedTree.tree); deletedTree=null;
});
$("author-node").onchange = () => authorAction(() => author.goTo(Number($("author-node").value)));
$("author-back").onclick = () => authorAction(() => author.back());
$("author-play").onclick = () => authorAction(async () => {
  const move = authorMoves[Number($("author-move").value)]; if (!move) throw new Error("Choose a legal move.");
  const result = await author.move(move.from,move.to); if (!result.ok) throw new Error(result.message);
});
$("author-approve").onclick = () => authorAction(async () => {
  if ($("capture-endpoint").value !== "contained") throw new Error("Pipe handoffs are not containment. Continue recording through the connection, or leave this leaf open.");
  author.approve($("capture-explanation").value); $("capture-explanation").value = "";
});
$("author-reopen").onclick = () => authorAction(async () => author.reopen());
$("author-response").onclick = () => authorAction(async () => {
  if (author.game.turn !== "B") throw new Error("It is White's turn.");
  let move = author.children[0]?.move;
  if (!move) {
    const last = author.game.history.at(-1);
    if (!last?.piece.endsWith("W")) throw new Error("No last-moved White piece to recapture.");
    if (last.piece === "pawnsW" && ignoredSquares().has(last.to.join(","))) throw new Error("White moved an ignorable pawn: treat this as a waiting move. Choose the appropriate gate-lock or king-wait move from the legal-move list; it will be saved as the reply.");
    if (last.piece === "queensW" && currentMarks().get(last.to.join(",")) === "unsafe") throw new Error("This square is explicitly unsafe for queen capture.");
    const visible = author.game.store.visiblePieces(catalogue.manifest.bounds,author.game.removed,author.game.dynamic);
    if (visible.truncated) throw new Error("Cannot check a truncated fixture.");
    const candidate = classifyQueenCaptures(visible.pieces,catalogue.manifest.bounds,last.to,undefined,ignoredSquares(),captureReviewOptions(currentGuardContext(),visible.pieces,ignoredBlackSquares())).get(last.to.join(","))?.captures.find(c => c.safe);
    if (!candidate) throw new Error("No recorded reply or harmless recapture. Choose a Black move to author the response; no waiting move is guessed.");
    move = { from:candidate.from,to:last.to };
  }
  const result = await author.move(move.from,move.to); if (!result.ok) throw new Error(result.message);
});
function authorWithCurrentPawnPolicy(tree) {
  // A saved tree retains its setup, but cannot retain permission to use a pawn
  // the reviewer has since made expendable. Never mutate the saved original.
  const updated=structuredClone(tree);
  updated.ignoredBlackPawns=tree.blackPawnOrigins
    ? [...ignoredPawnSquares(new Map(tree.blackPawnOrigins),captureReview.ignoredBlackPawns)]
    : [...captureReview.ignoredBlackPawns];
  return new RefutationAuthor(session.game.store,updated);
}
async function linkedAuthor(link) {
  const tree = captureReview.authors.find(t => t.id === link.treeId);
  if (!tree) throw new Error("The connected tree is missing; import it or record this continuation.");
  if(tree.fixtureFingerprint && tree.fixtureFingerprint!==await geometryFingerprint(catalogue.geometry)) throw new Error("This exact-position continuation belongs to a different route fixture.");
  const target = authorWithCurrentPawnPolicy(tree); await target.goTo(link.node); return target;
}
$("author-connect").onclick = () => authorAction(async () => {
  const [treeId,node] = $("author-link").value.split("/");
  await author.linkTo(await linkedAuthor({ treeId,node:Number(node) }));
});
$("author-follow").onclick = () => authorAction(async () => {
  const link = author.tree.nodes[author.node].link; if (!link) throw new Error("No continuation connected.");
  const target = await linkedAuthor(link); await author.linkTo(target);
  author.saveTo(captureReview); author = target;
});
$("author-unlink").onclick = () => authorAction(async () => { delete author.tree.nodes[author.node].link; });

async function switchReview(id,caseId=null) {
  if(busy || author) return;
  if(hasUnsavedNotes()) {
    $("strategy-component").value=catalogue.transit ? `through:${catalogue.bindingId}` : catalogue.bindingId;
    populateComponentMenu();
    $("strategy-coverage").textContent="Save or clear your unsaved notes before changing components."; return;
  }
  saveDraft(); busy=true;
  try {
    const next=await getReviewCatalogue(id);
    const first=await ReviewSession.create(next,caseId??next.cases[0].id);
    await first.game.store.ensureBounds(next.manifest.bounds);
    catalogue=next; session=first;
    $("strategy-component").value=id;
    decisions=new ReviewDecisions(catalogue);
    const fingerprint=await reviewFingerprint(catalogue), oldFingerprint=await geometryFingerprint(catalogue.geometry);
    let defaults=sharedReviews.get(fingerprint) ?? await gateAnnotationDefaults(reviewStorage?.getItem(`minsky-capture-review.v1.${legacyGateFingerprint}`) ?? sharedGateDefaults,catalogue);
    if(fingerprint!==oldFingerprint && !reviewStorage?.getItem(`minsky-capture-review.v1.${fingerprint}`)) {
      const raw=reviewStorage?.getItem(`minsky-capture-review.v1.${oldFingerprint}`);
      if(raw) {
        const previous=new CaptureReview(oldFingerprint); previous.import(raw);
        previous.fingerprint=fingerprint; previous.phaseReviews={};
        for(const tree of previous.authors) tree.fixtureFingerprint??=oldFingerprint;
        defaults=previous.export();
      }
    }
    // Navigation changes the position, never the live component-wide markings.
    captureReview=visitedReviews.get(fingerprint) ?? new CaptureReview(fingerprint,reviewStorage,defaults);
    captureReview.beginCampaign(REVIEW_CAMPAIGN);
    visitedReviews.set(captureReview.fingerprint,captureReview);
    await shareComponentPawnMarks();
    selected=null; authorTarget=null; threatSession=null; drafts.clear();
    populateReviewCases();
    $("review-notes").value=decisions.decision(session.item).notes;
    await strategyCoverage();
    $("author-start").disabled=true; $("author-capturer").replaceChildren(); focus("gate");
  } catch(error) { $("strategy-coverage").textContent=error.message; busy=false; return; }
  busy=false; await refresh();await refreshProgress();
}
$("strategy-component").onchange = () => switchReview($("strategy-component").value);
$("strategy-guard").onchange=async()=>{
  if(busy || author || session.cursor!==session.item.prefix.length) return;
  const name=$("strategy-guard").value;
  if(name && session.item.setup?.some(([,piece])=>piece==="queensB")) {
    $("strategy-guard").value="";
    $("strategy-coverage").textContent="This register queen is already on X; her actual local moves are checked.";
    return;
  }
  if(name && !registerGuardRays[catalogue.componentSource]?.[name]) return;
  captureReview.setConfigurationGuard(configurationKey(session.item),name);
  preview=null; selected=null; threatSession=null;
  await refresh("Recapture assumption saved for this arrangement. Reapprove after inspecting the updated squares.");
};
async function approveCurrent() {
  if(busy || analyzing || author || catalogue.pendingRedesign || session.cursor!==session.item.prefix.length) return;
  busy=true;
  try {
  const active=session, review=captureReview;
  await phaseSignature(active.item);
  if(active!==session || review!==captureReview) return;
  captureReview.forbidAmber(configurationKey(active.item),captureClasses);
  captureReview.phaseReviews[configurationKey(active.item)]=await phaseSignature(active.item); captureReview.persist();
  return true;
  } finally { busy=false; await refresh();await refreshProgress(); }
}
$("strategy-phase").onclick = approveCurrent;
async function goToNextUnreviewed() {
  if (busy || author) return;
  if (hasUnsavedNotes()) { $("strategy-coverage").textContent="Save or clear your unsaved notes before moving to another scenario."; return; }
  busy=true; await strategyCoverage();
  let candidate,message,progress;
  try {
    candidate=await nextUnreviewed(navigationEntries,getReviewCatalogue,inventoryReview,
      {fingerprint:captureReview.fingerprint,configuration:configurationKey(session.item)},
      {onProgress:report=>{progress=report;showReviewProgress(report);}});
    if (!candidate) message=progress?.blocked.length ? "Review is not complete: blocked component entries are listed above." : "All local arrangements are approved for this pass. Export all reviews to save/share the result; full-machine integration is separate.";
    else if (candidate.same) message="This is the only remaining unapproved arrangement.";
  } catch(error) { message=error.message; }
  finally { busy=false; }
  if (candidate && !candidate.same) await switchReview(candidate.entryId,candidate.item.id);
  else await refresh();
  if (message) $("strategy-coverage").textContent=message;
}
$("strategy-next").onclick = goToNextUnreviewed;
$("strategy-approve-next").onclick = async () => { if (await approveCurrent()) await goToNextUnreviewed(); };
$("strategy-probes").onchange = async () => {
  if(busy || author) return;
  const old=session.item;
  populateComponentMenu();
  populateReviewCases();
  if($("review-case").value!==old.id) {
    const group=catalogue.configurations?.find(c=>c.id===old.configurationId);
    await openCase(group?.representative ?? $("review-case").value);
  }
};
$("capture-export-all").onclick = () => {
  try {
    const all=new Map([...sharedReviews].map(([fingerprint,raw])=>[fingerprint,JSON.parse(raw)]));
    if(reviewStorage) for(let i=0;i<reviewStorage.length;i++) {
      const k=reviewStorage.key(i);
      if(k?.startsWith("minsky-capture-review.v1.")) {
        const raw=reviewStorage.getItem(k), data=JSON.parse(raw);
        all.set(data.fingerprint,data);
      }
    }
    for(const [fingerprint,review] of visitedReviews) all.set(fingerprint,JSON.parse(review.export()));
    const raw=JSON.stringify({format:"minsky-component-review-bundle/v1",reviews:[...all.values()]},null,2);
    parseReviewBundle(raw);
    const url=URL.createObjectURL(new Blob([raw],{type:"application/json"})), a=document.createElement("a");
    a.href=url; a.download="minsky-component-redesign-reviews.json"; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
    captureStatus(`Exported ${all.size} component review geometries.`);
  } catch(error) { captureStatus(`Export failed: ${error.message}`); }
};
