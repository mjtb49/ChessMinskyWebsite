import {SparseGame} from "./game.js";
import {chooseWhiteKingCaptureInGame} from "./white-strategy.js";

const same=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];
const stop=reason=>({ok:false,reason});

// The route copy supplies authored destinations only. Its counterfactual Black
// moves never touch the live game, and every proposed White move is rechecked
// against the actual position. Rebuild from the deviation anchor so Undo and
// alternative Black moves cannot reuse a stale route cursor.
export async function whiteMainLineContinuation(game,playback,{isCurrent=()=>true}={}) {
  const terminal=await chooseWhiteKingCaptureInGame(game,{isCurrent});if(terminal)return terminal;
  playback?.sync();
  const deviation=playback?.deviation;
  if(!deviation || !deviation.move.piece.endsWith("B"))
    return stop("An attached line with a Black deviation is needed for the recorded continuation.");
  const before=game.history[deviation.index]?.before;
  if(!before)return stop("The deviation's starting position is unavailable.");
  const shadow=new SparseGame(game.store);
  shadow.restore(before);shadow.history=game.history.slice(0,deviation.index);
  const clone=source=>Object.assign(Object.create(Object.getPrototypeOf(source)),source,
    {game:shadow,validateMoves:false,busy:false});
  const route=clone(playback);
  if(playback.machine) {
    route.chapters=playback.chapters.map(chapter=>({...chapter,playback:clone(chapter.playback)}));
    route.whiteInputs=new WeakMap();
    for(const chapter of playback.chapters) {
      const input=playback.whiteInputs.get(chapter.context.whiteInputKey);
      if(input)route.whiteInputs.set(chapter.context.whiteInputKey,{...input,
        entry:route.chapters[playback.chapters.findIndex(c=>c.playback===input.entry)]?.playback});
    }
  }
  route.sync();
  for(const actual of game.history.slice(deviation.index)) {
    if(!isCurrent())return stop("Position changed.");
    if(route.machine)await route.prepare();else route.sync();
    if(route.paused || route.complete)return stop("The recorded continuation has reached its local endpoint.");
    const choices=route.choices;
    if(actual.piece.endsWith("B")) {
      // Captures or pawn clearance by White can consume extra turns without
      // advancing the recorded state-queen route.
      if(shadow.turn!=="B")continue;
      if(route.needsInput)return stop("The recorded continuation needs an explicit Black input.");
      if(choices.length!==1 && !choices.every(c=>c.edge.equivalent))
        return stop("The recorded Black response is ambiguous.");
      shadow.halfmoves=0;
      const result=await route.next(choices[0]?.edge.id);
      if(!result.ok)return stop(result.message);
    } else {
      const match=choices.find(c=>c.piece===actual.piece&&same(c.from,actual.from)&&same(c.to,actual.to));
      if(!match) {
        const stateQueen=(route.machine?route.active:route).actors.stateQueen;
        if(same(actual.from,stateQueen))return stop("The state queen has left the recorded route for a release sequence.");
        continue;
      }
      shadow.halfmoves=0;
      const result=await route.next(match.edge.id);
      if(!result.ok)return stop(result.message);
    }
  }
  if(route.machine)await route.prepare();else route.sync();
  const selected=route.machine?route.automaticWhiteChoice():null;
  const choices=route.choices.filter(c=>c.piece.endsWith("W"));
  const choice=selected?choices.find(c=>c.edge.id===selected):choices.length===1?choices[0]:null;
  if(!choice || route.needsWhiteInput)return stop("The recorded White continuation needs a branch or input choice.");
  const captured=await game.pieceAt(...choice.to);
  if(!isCurrent())return stop("Position changed.");
  if(await game.pieceAt(...choice.from)!==choice.piece || captured?.endsWith("W")
    || !await game.validatePattern(choice.piece,choice.from,choice.to,captured))
    return stop("Black's deviation obstructs the next recorded White move.");
  if(choice.piece==="queensW" && await whiteQueenAttackedAfter(game,choice))
    return stop("Black can capture the state queen on the next recorded square; no safe fallback is recorded.");
  return {ok:true,from:[...choice.from],to:[...choice.to],piece:choice.piece,captured,
    role:"main-line-continuation",reason:"No supported local release is available. Continue with the legal recorded White move.",
    evidence:"Live legality and immediate queen safety checked; this is not a proof that no other counterplay exists."};
}

// Query the sparse board, including distant register queens. A clipped local
// fixture must never turn a globally guarded release square into a safe square.
export async function whiteQueenAttackedAfter(game,move) {
  return (await whiteQueenAttackersAfter(game,move)).length>0;
}

export async function whitePieceAttackersAfter(game,move) {
  const probe=new SparseGame(game.store);probe.restore(game.snapshot());
  probe.applySparseMove(move.from,move.to,move.piece,await game.pieceAt(...move.to));
  const targets=[];
  for(const ray of await probe.slidingRayLimits(move.to,"queensW"))if(ray.capture&&Number.isFinite(ray.distance))
    targets.push([move.to[0]+ray.dx*ray.distance,move.to[1]+ray.dy*ray.distance]);
  for(const [dx,dy] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]])
    targets.push([move.to[0]+dx,move.to[1]+dy]);
  // Register queens can move beyond the finite manifest's drawing bounds.
  // Ray previews use those bounds; validate every displaced Black actor against
  // the actual sparse segment as well, including blockers outside the crop.
  for(const [at,piece]of probe.dynamic)if(piece?.endsWith("B"))targets.push(at.split(",").map(Number));
  const attackers=[];
  for(const from of new Map(targets.map(from=>[from.join(),from])).values()) {
    const piece=await probe.pieceAt(...from);
    if(piece?.endsWith("B") && await probe.validatePattern(piece,from,move.to,move.piece))
      attackers.push({from,to:[...move.to],piece,captured:move.piece});
  }
  return attackers;
}

export const whiteQueenAttackersAfter=whitePieceAttackersAfter;
