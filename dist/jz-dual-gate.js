const same = (a,b) => a && b && a[0] === b[0] && a[1] === b[1];
export const dualGateRoute = [[54,49],[55,49],[58,46],[55,43],[56,44]];
const [critical, turn, bend, target, besideWall] = dualGateRoute;
const bridges = [
  [[50,45],[53,48],[53,49],turn],
  [[50,45],[51,45],[53,47],[53,49],turn],
];

// Derive the obligation from played moves. A preview, another White queen
// on the same square, or a stale release record cannot start or cancel it.
export function jzDualGateProgress(template,history,origin) {
  if (template?.source !== "state_blocks/jz.txt" || !origin) return null;
  let queen = origin, pawn = target, progress = null;
  for (const [i,move] of history.entries()) {
    const tookTarget=pawn && move.captured==="pawnsB" && same(move.to,pawn);
    if(same(move.from,pawn))pawn=move.piece==="pawnsB"?move.to:null;
    else if(tookTarget)pawn=null;
    if(progress && tookTarget && same(move.to,[55,42]) && move.from?.[1]===41 &&
        (move.piece==="bishopsW" || move.piece==="rooksW"))progress.stage="wall";
    if (!same(move.from,queen)) {
      if (progress && move.piece === "queensW" && move.from && move.to) progress.completed = true;
      if (move.captured && same(move.to,queen)) queen = null;
      continue;
    }
    if (move.piece !== "queensW") break;
    if (!progress && move.captured === "pawnsB" && same(move.to,critical)) {
      progress = {captureIndex:i,stage:"turn",anchor:critical};
    } else if (progress) {
      let stage=progress.stage;
      if (stage === "turn" && same(move.to,turn)) stage = "pawn";
      else if (stage === "pawn" && same(move.to,bend)) stage = "bend";
      else if ((stage === "pawn" || stage === "bend") && tookTarget && same(move.to,target)) stage = "aside";
      else if (stage === "aside" && same(move.to,besideWall)) stage = "wall";
      // Capturing a bishop on a previously visited square does not rewind
      // the route. Only reaching the next named waypoint advances the anchor.
      if(stage!==progress.stage){progress.stage=stage;progress.anchor=move.to;}
    }
    queen = move.to;
  }
  return progress && {...progress,targetPawn:pawn};
}

export function jzDualGateCommitted(template,history,origin) {
  return Boolean(jzDualGateProgress(template,history,origin));
}

// A guardian's compulsory capture may itself finish the release. Recover
// the adjacent squares immediately before that actual capture, including
// any intervening Black move, without copying the component board.
export function jzGuardianLiberations(board,history,captureIndex) {
  const eligible=move => move.captured && move.piece?.endsWith("W") && move.piece!=="queensW" && move.from;
  if(!history.some((move,i)=>i>captureIndex && eligible(move)))return [];
  const restored=new Map(), results=new Map();
  const get=(x,y)=>{const k=x+","+y;return restored.has(k)?restored.get(k):board.get(k);};
  const directions=[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  for(let i=history.length-1;i>captureIndex;i--){
    const move=history[i];
    if(!move.to)continue;
    restored.set(move.to.join(),move.captured??null);
    if(move.from)restored.set(move.from.join(),move.piece);
    if(!eligible(move))continue;
    for(const [dx,dy] of directions){
      const x=move.from[0]+dx,y=move.from[1]+dy,at=x+","+y;
      if(get(x,y)!=="queensW"||
        !directions.every(([a,b])=>get(x+a,y+b)?.endsWith("W")))continue;
      results.set(at+">"+move.from.join(),queenMove([x,y],move.from));
    }
  }
  return [...results.values()].sort((a,b)=>a.from[1]-b.from[1]||a.from[0]-b.from[0]||a.to[1]-b.to[1]||a.to[0]-b.to[0]);
}

const queenMove = (from,to,captured = null) => ({from,to,piece:"queensW",captured});
const push = {from:[55,42],to:target,piece:"pawnsW",captured:null};
// Each of these original guardians clears the same file-55 vacancy.
const walls = [
  [[54,41],"bishopsW",[53,40]], [[55,41],"rooksW",[54,40]], [[56,41],"bishopsW",[55,40]],
];

function wallLines(board) {
  const advanced = board.get("55,42") !== "pawnsW";
  return walls.map(([from,piece,queen]) => {
    const fill = {from,to:[55,42],piece,captured:null}, finish = queenMove(queen,from);
    if (advanced && !board.has(from.join()) && board.get("55,42") === piece) return [finish];
    return advanced ? [fill,finish] : [push,fill,finish];
  });
}

// Every elective destination belongs to the same physical release. Candidate
// order prefers the direct file, then the named diagonal, then a return from
// a bishop capture. No other pawn or other gate is an alternative.
export function* committedJzRoutes(board,queen,progress,guardian=null) {
  const tails = wallLines(board);
  if (same(progress.targetPawn,push.from)) {
    // The rank-42 pawn caught a bishop off-file. The original Black target
    // followed it into the vacancy. A wall guardian can finish immediately.
    if (board.get("55,42") !== "pawnsB") return;
    const preferred = guardian?.captured === "pawnsB" && same(guardian.to,push.from) ? guardian.from : [55,41];
    const order = [...walls].sort(([a],[b]) => Number(same(b,preferred))-Number(same(a,preferred)));
    for (const [from,piece,wallQueen] of order) {
      yield [{from,to:push.from,piece,captured:"pawnsB"},queenMove(wallQueen,from)];
    }
    return;
  }
  if (["turn","pawn","bend"].includes(progress.stage) &&
      (!same(progress.targetPawn,target) || board.get("55,43") !== "pawnsB")) return;
  if (progress.stage === "wall") {
    yield* tails;
    return;
  }
  if (!queen) return;
  const queenRoute = squares => squares.map((to,i) => queenMove(i ? squares[i-1] : queen,to,
    same(to,target) ? "pawnsB" : null));
  const prefixes = [];
  if (progress.stage === "turn") {
    prefixes.push([turn,target,besideWall],[turn,bend,target,besideWall]);
  } else if (progress.stage === "pawn" || progress.stage === "bend") {
    if (queen[0] === turn[0] || same(queen,bend)) prefixes.push([target,besideWall]);
    if (progress.stage === "pawn" && same(queen,turn)) prefixes.push([bend,target,besideWall]);
  } else prefixes.push([besideWall]);
  for (const prefix of prefixes) for (const tail of tails) yield [...queenRoute(prefix),...tail];
  const back = !same(queen,progress.anchor) && [queenMove(queen,progress.anchor)];
  if (back && same(queen,[50,45])) yield back;
  if (progress.stage === "turn") for (const bridge of bridges) {
    const at = bridge.findIndex(square => same(queen,square));
    if (at < 0) continue;
    for (let i = bridge.length-2; i > at; --i) yield [queenMove(queen,bridge[i])];
  }
  if (back && !same(queen,[50,45])) yield back;
  // A second bishop can draw the queen back to the first critical square.
  // Retrace the same file or its prescribed diagonal to the cleared pawn.
  if (progress.stage==="aside" && same(queen,turn)) yield [queenMove(queen,bend)];
  if ((progress.stage==="aside" || progress.stage==="bend") && same(queen,critical))
    yield [queenMove(queen,turn)];
}
