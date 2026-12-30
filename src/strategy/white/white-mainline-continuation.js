import {SparseGame} from "../../chess/game.js";
import {queenAligned} from "../../chess/board-geometry.js";
import {possibleRayEdits} from "../../chess/sparse-lines.js";
import {forkAtDeviation} from "../../playback/playback-fork.js";
import {chooseWhiteKingCaptureInGame} from "./white-strategy.js";

const same=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];
const stop=reason=>({ok:false,reason});

// The queen's marked exits from the BLACK-input block are the same for
// every input. If Black played another move at X, read those fixed marks
// directly: no register moved to S and there is no numerical value to bind.
function afterDeclinedInput(session,history){
  const {line}=session.instance,input=session.choices;
  if(input.length!==1||!input[0].edge.to?.input)return null;
  let node=input[0].edge.next,from=session.actors.stateQueen;
  const edgeAt=()=>line.nodes[node]?.edges.length===1?line.nodes[node].edges[0]:null;
  for(const move of history){
    const edge=edgeAt();
    if(!edge)return null;
    if(move.piece.endsWith("B")){
      if(line.actors[edge.actor].piece.endsWith("B"))node=edge.next;
    }else if(same(move.from,from)){
      if(edge.actor!=="stateQueen"||typeof edge.to!=="string"||move.piece!=="queensW"||
          !same(move.to,session.instance.square(edge.to)))return null;
      from=move.to;node=edge.next;
    }
  }
  const edge=edgeAt();
  return edge?.actor==="stateQueen"&&typeof edge.to==="string"?
    {piece:"queensW",from,to:session.instance.square(edge.to)}:null;
}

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
  const route=forkAtDeviation(game,playback,{forwardOnly:true});
  if(!route)return stop("The deviation's starting position is unavailable.");
  const shadow=route.game;
  const history=game.history.slice(deviation.index);
  for(const [index,actual] of history.entries()) {
    if(!isCurrent())return stop("Position changed.");
    if(route.machine)await route.prepare();else route.sync();
    if(route.paused || route.complete)return stop("The recorded continuation has reached its local endpoint.");
    const choices=route.choices;
    if(actual.piece.endsWith("B")) {
      // Captures or pawn clearance by White can consume extra turns without
      // advancing the recorded state-queen route.
      if(shadow.turn!=="B")continue;
      if(route.needsInput){
        const choice=afterDeclinedInput(route.machine?route.active:route,history.slice(index+1));
        return choice?checkedChoice(game,choice,isCurrent):stop("No further input-independent White move is recorded.");
      }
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
  return checkedChoice(game,choice,isCurrent);
}

async function checkedChoice(game,choice,isCurrent){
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

const knightSteps=[[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
export async function whitePieceAttackersAfter(game,move) {
  const probe=new SparseGame(game.store);
  // Every potential capture of the landing square, including a discovered
  // attack through the departure square, uses one of these lines or jumps.
  // Keep the full static board and avoid copying thousands of unrelated edits.
  const board=game instanceof SparseGame?game:game.snapshot();
  probe.restore(board.dynamic.size<256 && board.removed.size<256 ? board : {
    removed:possibleRayEdits(board.removed,move.to,knightSteps),
    dynamic:possibleRayEdits(board.dynamic,move.to,knightSteps),
    turn:board.turn,halfmoves:board.halfmoves,outcome:board.outcome,
  });
  probe.applySparseMove(move.from,move.to,move.piece,await game.pieceAt(...move.to));
  return whitePieceAttackers(probe,move.to,move.piece);
}

export async function whitePieceAttackers(board,target,victim) {
  const targets=[];
  for(const ray of await board.slidingRayLimits(target,"queensW"))if(ray.capture&&Number.isFinite(ray.distance))
    targets.push(ray.blockerSquare);
  for(const [dx,dy] of knightSteps)
    targets.push([target[0]+dx,target[1]+dy]);
  // Include displaced attackers outside the drawing, even when a preview
  // clips its rays. Knights already have their eight individual checks.
  for(const [at,piece] of possibleRayEdits(board.dynamic,target))if(piece?.endsWith("B") && piece!=="knightsB"){
    const from=board.store?.coordinatesOf?.(at)??at.split(",").map(Number);
    if(queenAligned(from,target))targets.push(from);
  }
  const attackers=[];
  for(const from of new Map(targets.map(from=>[from.join(),from])).values()) {
    const piece=await board.pieceAt(...from);
    if(piece?.endsWith("B") && await board.validatePattern(piece,from,target,victim))
      attackers.push({from,to:[...target],piece,captured:victim});
  }
  return attackers;
}

export const whiteQueenAttackersAfter=whitePieceAttackersAfter;
