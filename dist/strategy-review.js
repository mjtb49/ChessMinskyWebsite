import { createGateDemo } from "./component-demo.js";
import { geometryFingerprint, blackThreats, classifyQueenCaptures } from "./capture-review.js";
import { SparseGame, colorOf } from "./game.js";
import { groupBishopConfigurations } from "./review-configurations.js";

// Enumerate paths, not just node names: different branches may reach a node
// with different actors. Each replay is legality-checked using the real line.
export async function createPhaseCatalogue(templates, binding) {
  const initial = await createGateDemo(templates,binding);
  const b = { ...initial.store.manifest.bounds };
  for (const p of [initial.store.manifest.markers.whiteQueenStart,initial.store.manifest.markers.clockPawnStart].filter(Boolean)) {
    b.minX=Math.min(b.minX,p[0]); b.maxX=Math.max(b.maxX,p[0]+1); b.minY=Math.min(b.minY,p[1]); b.maxY=Math.max(b.maxY,p[1]+1);
  }
  await initial.store.ensureBounds(b);
  const visible = initial.store.visiblePieces(b,initial.game.removed,initial.game.dynamic);
  if (visible.truncated) throw new Error("Component fixture exceeds the finite review limit.");
  const geometry = { source:`Strategy review: ${binding.source} / ${binding.id}`,width:b.maxX+1,height:b.maxY+33,
    pieceCount:visible.pieces.length,pieces:visible.pieces.map(([x,y,p])=>[x,y+32,p]) };
  const manifest = { ...structuredClone(initial.store.manifest),id:`review-${binding.id}`,bounds:b,
    maxComponentWidth:geometry.width,maxComponentHeight:geometry.height,chunks:{"0,-1":{file:"in-memory"}},fiftyMoveRule:false };
  const cases=[], queue=[[]];
  while(queue.length) {
    const path=queue.shift();
    if (path.length>100 || cases.length>500) throw new Error("This line needs a bounded review loop definition.");
    const demo=await createGateDemo(templates,binding);
    const prefix=[];
    for(const edgeId of path) {
      const result=await demo.playback.next(edgeId);
      if(!result.ok) throw new Error(`Invalid main-line phase: ${result.message}`);
      const e=demo.game.history.at(-1);
      prefix.push({from:e.from,to:e.to,piece:e.piece,captured:e.captured??null,phase:"setup",text:result.message});
    }
    const item={id:`${binding.id}:${path.join("/") || "entry"}`,title:`${cases.length}: ${demo.playback.node} · ${demo.game.turn} to move`,prefix,steps:[],effect:null,
      conditions:`${binding.label}: main-line node ${demo.playback.node}. ${path.length} prior moves.`,
      exceptions:binding.source.includes("Transition Entrance") ? "PENDING REDESIGN: transition entrance. Annotations are drafts, not enabled strategy rules."
        : "Isolated parent template only. External pipes, guards and waiting resources are not certified here.",
      phaseNode:demo.playback.node,route:path};
    item.fingerprint=await geometryFingerprint({geometry,item}); cases.push(item);
    for(const choice of demo.playback.choices) queue.push([...path,choice.edge.id]);
  }
  const local = binding.line.bounds, offset=binding.offset;
  return groupBishopConfigurations({geometry,manifest,cases,generic:true,bindingId:binding.id,componentSource:binding.source,
    pendingRedesign:binding.source.includes("Transition Entrance"),
    reviewBounds:{minX:local.minX+offset[0],maxX:local.maxX+offset[0],minY:local.minY+offset[1],maxY:local.maxY+offset[1]},landmarks:{}},binding.source);
}

// This policy is intentionally limited to the reviewed downward-gate fixture.
// Each candidate is evaluated on a private sparse board and then legally played.
// Whole-machine opponents must supply external guards/locks and boundary checks.
export async function proposeGateResponse(game, review, catalogue, ignored) {
  const stop = reason => ({ok:false,reason});
  if(catalogue.generic) return stop(catalogue.pendingRedesign ? "Transition entrance pending redesign." : "Only capture rules are reviewed here; component defenses and external resources are not yet authored.");
  if(game.turn!=="B" || game.outcome) return stop("Black must be to move in an unfinished position.");
  if(review.fingerprint!==await geometryFingerprint(catalogue.geometry)) return stop("Strategy annotations do not match this geometry.");
  const bounds=game.store.manifest.bounds;
  const visible=game.store.visiblePieces(bounds,game.removed,game.dynamic);
  if(visible.truncated) return stop("The local strategy needs an untruncated fixture.");
  const l=catalogue.landmarks, critical=[l.rightPawn,l.leftPawn];
  for(const pawn of critical) if(await game.pieceAt(...pawn)!=="pawnsB") return stop("A critical pawn is missing; the gate-defense invariant no longer applies.");
  async function guardsHold(probe) {
    const board=probe.store.visiblePieces(bounds,probe.removed,probe.dynamic).pieces;
    const guarded=blackThreats(board,bounds);
    for(const pawn of critical) for(const [x,y,p] of board) {
      if(colorOf(p)==="W" && !(p==="pawnsW" && ignored.has(`${x},${y}`))
        && await probe.validatePattern(p,[x,y],pawn,"pawnsB") && !guarded.has(pawn.join(","))) return false;
    }
    return true;
  }
  const last=game.history.at(-1);
  const whiteTurnIgnored=last?.piece==="pawnsW" && ignored.has(last.to.join(","));
  const targets=whiteTurnIgnored ? [] : visible.pieces.filter(([x,y,p])=>p==="queensW" &&
    // Only mobile state queen, not the enclosing walls of White queens.
    (last?.piece==="queensW" && last.to[0]===x && last.to[1]===y));
  if(last?.piece?.endsWith("W") && last.piece!=="queensW" && !whiteTurnIgnored) targets.push([...last.to,last.piece]);
  const threats=blackThreats(visible.pieces,bounds);
  for(const [x,y,p] of targets) {
    const k=`${x},${y}`;
    if(p==="queensW" && review.marks.get(k)==="unsafe") continue;
    const classification=classifyQueenCaptures(visible.pieces,bounds,[x,y],threats,ignored).get(k);
    for(const c of classification?.captures.filter(c=>c.safe) ?? []) {
      const probe=new SparseGame(game.store); probe.restore(structuredClone(game.snapshot()));
      if((await probe.move(c.from,[x,y])).ok && await guardsHold(probe))
        return {ok:true,from:c.from,to:[x,y],reason:"Capture: no non-ignorable White piece gains a move, and critical-pawn guards remain sufficient."};
    }
  }
  if(last?.piece!=="queensW" && !whiteTurnIgnored) return stop("This non-ignorable White deviation needs an authored refutation.");
  // A previously released non-ignorable pawn is an outstanding obligation,
  // even when the most recent move was by the queen or an ignorable pawn.
  for(let i=0;i<game.history.length;i++) {
    const m=game.history[i];
    if(!m.piece.endsWith("W") || m.piece==="queensW") continue;
    let position=m.to;
    for(const next of game.history.slice(i+1)) {
      if(position && next.to.join()===position.join() && next.captured===m.piece) position=null;
      if(position && next.from.join()===position.join() && next.piece===m.piece) position=next.to;
    }
    if(position && !(m.piece==="pawnsW" && ignored.has(position.join(","))))
      return stop("A previously moved non-ignorable White piece still needs a refutation.");
  }
  const snapshot=game.snapshot();
  async function candidate(from,to,reason) {
    const probe=new SparseGame(game.store); probe.restore(structuredClone(snapshot));
    const piece=await probe.pieceAt(...from);
    if(!piece?.endsWith("B") || await probe.pieceAt(...to)) return null;
    if(!(await probe.move(from,to)).ok) return null;
    // Preserve both important pawns against every current non-ignorable White
    // attacker, not only the queen. A guard is geometric under king-capture rules.
    if(!await guardsHold(probe)) return null;
    return {ok:true,from,to,reason};
  }
  // Do not shuffle the gate bishop when no pawn is threatened: spend the tempo
  // on the lock first. Defense candidates must resolve an actual guard deficit.
  const guardMap=blackThreats(visible.pieces,bounds);
  let needsDefense=false;
  for(const pawn of critical) if(!guardMap.has(pawn.join(","))) {
    for(const [x,y,p] of visible.pieces) if(colorOf(p)==="W" && !(p==="pawnsW" && ignored.has(`${x},${y}`)) && await game.validatePattern(p,[x,y],pawn,"pawnsB")) needsDefense=true;
  }
  if(needsDefense) {
    for(const [from,to] of [[l.beta,l.alpha],[l.alpha,l.beta]]) {
      const response=await candidate(from,to,"Defend every currently threatened critical pawn."); if(response) return response;
    }
    return stop("No authored bishop response resolves all critical-pawn threats.");
  }
  if(await game.pieceAt(...l.lockOpen)==="bishopsB") {
    const response=await candidate(l.lockOpen,l.lockClosed,whiteTurnIgnored ? "Ignorable pawn move: close the gate as on a White waiting move." : "Use the free tempo to close the bishop lock.");
    if(response) return response;
  }
  if(await game.pieceAt(...l.lockClosed)!=="bishopsB") return stop("No verified closed lock or available lock-closing response.");
  for(const [x,y,p] of visible.pieces) if(p==="kingsB") {
    for(const to of [[95,18],[95,19]]) {
      const response=await candidate([x,y],to,"Lock closed and critical pawns guarded: wait with the black king."); if(response) return response;
    }
  }
  return stop("No reviewed waiting move is available.");
}
