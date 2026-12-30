import { finiteMoves, boardMove, squareKey as key, squarePoint as point, inBounds, withPawnWallContinuations } from "../../chess/finite-review-board.js";
import {guardedMoves} from "../../review/components/external-review-guards.js";

// A local strategy certificate, not a whole-machine win. White may delay with
// certified ignorable pawns; remote Black waiting/guard resources are external.
export function analyzePawnChain(before, after, bounds, ignored = new Set(), options = {}) {
  if(options.sequenceBounds)bounds=options.sequenceBounds;
  const ignoredBlack=new Set(options.ignoredBlackPawns??[]);
  const {maxNodes = 256, maxDepth = 128, maxActivePawns = 2, maxConsecutiveWaits = 4,
    handoffs = [], virtualPieces = [], pawnWallContinuations = [], waitingLock = null, allowWaiting = true,externalGuards=[]} = options;
  const baseline = new Map(before), initial = new Map(after);
  for (const [x,y,p] of virtualPieces) {
    const k = key([x,y]);
    if (baseline.has(k) || initial.has(k)) return {status:"unresolved",reason:"Pipe collar overlaps this position",moves:[]};
    baseline.set(k,p); initial.set(k,p);
  }
  const b = {...bounds};
  for (const [x,y] of virtualPieces) { b.minX=Math.min(b.minX,x-1); b.maxX=Math.max(b.maxX,x+1); b.minY=Math.min(b.minY,y-1); b.maxY=Math.max(b.maxY,y+1); }
  const oldMoves = new Map();
  const fail = reason => ({status:"failure",reason,moves:[]});
  const unknown = reason => ({status:"unresolved",reason,moves:[]});
  const occupancy=board=>withPawnWallContinuations(board,pawnWallContinuations);
  // The omitted wall pawns have no pushes (the next pawn blocks each one).
  // If they could capture, or a modeled piece overlaps the continuation, the
  // omitted context is no longer inert: do not silently discard those actors.
  const wallProblem=board=>pawnWallContinuations.some(w=>
    !w.required.every(([x,y,p])=>board.get(key([x,y]))===p) || [...board].some(([k,p])=>{
      const [x,y]=point(k);
      return (x===w.x && y>=w.startY) || (p.endsWith("B") && Math.abs(x-w.x)===1 && y>w.startY);
    }));
  if(wallProblem(baseline)) return unknown("The continuing vertical pipe wall is not intact or inert");
  const original=occupancy(baseline);
  // Only a piece with a move on the new board can have gained one. In
  // particular, avoid expanding the original moves of the captured queen.
  const beforeMoves=(k,at)=>{
    if(!oldMoves.has(k)){
      const p=baseline.get(k);
      oldMoves.set(k,p?.endsWith("W")&&p!=="pawnsW"?finiteMoves(at,p,original,b,true):null);
    }
    return oldMoves.get(k);
  };
  let nodes = 0;
  let depthLimit = Math.min(4,maxDepth);
  let hitDepthLimit = false;
  const memo = new Map();
  const success = result => ["contained","pipe-handoff"].includes(result.status);
  const aligned=([x,y],[u,v])=>{
    const dx=Math.abs(x-u),dy=Math.abs(y-v);
    return !dx || !dy || dx===dy || dx*dy===2;
  };
  const inspect = (board,previous,move) => {
    if(previous&&!move)return previous; // An external wait leaves the board intact.
    if(wallProblem(board)) return {error:unknown("Pawn chain disturbs the continuing vertical pipe wall; adjoining context needs review")};
    // The parent passed inspection. Retest its mobile pawns, the mover,
    // and every actor whose moves can depend on either changed square.
    // Iterate in the board's order to keep the certificate deterministic.
    const candidates=move&&new Set(previous.pawns.map(pawn=>key(pawn.from)));
    if (move) {
      candidates.add(key(move.to));
      for(const [x,y] of [move.from,move.to])for(const dx of [-1,0,1])candidates.add((x+dx)+","+(y-1));
    }
    const pawns = [],view=occupancy(board);
    for (const [k,p] of board) {
      if (!p.endsWith("W") || (p === "pawnsW" && (ignored.has(k) || candidates&&!candidates.has(k)))) continue;
      const at=point(k);
      if (move && p!=="pawnsW" && !aligned(at,move.from) && !aligned(at,move.to)) continue;
      const moves=finiteMoves(at,p,view,b,true,ignoredBlack);
      if (!moves.size) continue;
      if (p !== "pawnsW") {
        const old=beforeMoves(k,at);
        for (const m of moves) if (!old?.has(m)) return {error:fail(`Non-pawn ${p} at (${k}) gains a move`)};
      } else pawns.push({from:at,moves:[...moves].map(point)});
    }
    return {pawns};
  };
  const search = (board,depth,lockClosed,consecutiveWaits,previous,move) => {
    // Pawn move orders often converge. Include remaining depth and the external
    // lock obligation; never reuse an exhausted/partial search as a proof.
    const changes = [];
    for (const [k,p] of baseline) if (board.get(k)!==p) changes.push([k,board.get(k)??null]);
    for (const [k,p] of board) if (!baseline.has(k)) changes.push([k,p]);
    const signature=JSON.stringify([depthLimit-depth,lockClosed,consecutiveWaits,changes.sort((a,b)=>a[0].localeCompare(b[0]))]);
    if (memo.has(signature)) return memo.get(signature);
    const result=visit(board,depth,lockClosed,consecutiveWaits,previous,move);
    if (result.status!=="unresolved") memo.set(signature,result);
    return result;
  };
  const visit = (board,depth,lockClosed,consecutiveWaits,previous,move) => {
    if (nodes >= maxNodes) return unknown("Pawn-chain search limit reached");
    if (depth > depthLimit) { hitDepthLimit=true; return unknown("Pawn-chain search limit reached"); }
    nodes++;
    const state = inspect(board,previous,move);
    if (state.error) return state.error;
    if (!state.pawns.length) return {status:"contained",reason:"No non-ignorable free White pawns remain",moves:[]};
    if (state.pawns.length > maxActivePawns) return unknown(`More than ${maxActivePawns} non-ignorable White pawns are free; outside this search's scope`);
    const branches=[];
    for (const pawn of state.pawns) for (const to of pawn.moves) {
      const response=reply(board,depth,lockClosed,pawn,to,state,consecutiveWaits);
      // White chooses: EVERY legal move of EVERY relevant pawn must work.
      if (!success(response)) return response;
      branches.push(response);
    }
    if (branches.length===1) return branches[0];
    return {status:branches.some(r=>r.status==="pipe-handoff") ? "pipe-handoff" : "contained",
      reason:`All ${branches.length} White pawn choices have certified Black replies`,moves:[],branches};
  };
  const reply = (board,depth,lockClosed,pawn,to,state,consecutiveWaits) => {
    if(options.sequenceBounds && (!inBounds(pawn.from,bounds) || !inBounds(to,bounds)))
      return unknown("Pawn chain leaves the approved component bounds");
    const cb=options.contextBoundary;
    if(cb && [pawn.from,to].some(([x,y])=>x<=cb.minX+1 || x>=cb.maxX-1 || y<=cb.minY+1 || y>=cb.maxY-1))
      return unknown("Pawn chain reaches the cut boundary of adjoining context");
    const handoff = handoffs.find(h => key(h.from) === key(pawn.from) && key(h.to) === key(to)
      && h.required.every(([x,y,p]) => board.get(key([x,y])) === p));
    if (handoff) return state.pawns.length===1 && pawn.moves.length===1
      ? {status:"pipe-handoff",reason:`Forced chain enters ${handoff.id}`,handoff,moves:[]}
      : unknown("Pipe handoff with other pawn choices requires a combined receiving strategy");
    if (!inBounds(to,bounds)) return unknown("Pawn chain leaves the known component without a certified pipe handoff");
    const white = boardMove(board,pawn.from,to);
    if (white.move.captured === "kingsB") return fail("White captures Black's king");
    // Do not allow a recapture to hide a non-pawn released by White's move.
    const released = inspect(white.board,state,white.move);
    if (released.error) return released.error;
    const waitResponse = () => {
      // A completed containment needs no Black tempo. Otherwise bound runs of
      // unanswered pawn moves, independently on each White branch. Exhaustion
      // is an unknown result, never evidence that the position is safe.
      if (!released.pawns.length) return {status:"contained",reason:"No non-ignorable free White pawns remain",moves:[white.move]};
      if (consecutiveWaits>=maxConsecutiveWaits) return unknown("Consecutive Black-wait limit reached");
      // Waiting means close the next lock once, then use the black king.
      // A supplied local closure MUST be played on the analyzed board.
      let nextBoard = white.board, response = null;
      if (lockClosed && waitingLock?.to && nextBoard.get(key(waitingLock.to)) !== "bishopsB")
        return unknown("The local bishop no longer holds the reviewed closed lock");
      if (!lockClosed && waitingLock?.from && waitingLock?.to) {
        if (nextBoard.get(key(waitingLock.from)) !== "bishopsB" || nextBoard.has(key(waitingLock.to))
          || !inBounds(waitingLock.from,bounds) || !inBounds(waitingLock.to,bounds)
          || !finiteMoves(waitingLock.from,"bishopsB",occupancy(nextBoard),bounds).has(key(waitingLock.to))) return unknown("The specified next bishop-lock closure is unavailable");
        const closure = boardMove(nextBoard,waitingLock.from,waitingLock.to);
        nextBoard = closure.board; response = closure.move;
      }
      const continuation = search(nextBoard,depth+1,true,consecutiveWaits+1,released,response);
      if (success(continuation)) {
        // No tempo is needed to establish containment if the White move has
        // already left no relevant mobility; future waiting remains external.
        const wait = response ? [response] : continuation.moves.length || continuation.branches?.length || continuation.status === "pipe-handoff"
          ? [{kind:"wait",color:"B",action:lockClosed ? "king-wait" : "close-next-lock",
            reason:lockClosed ? "Wait with the black king, preserving required guards" : "Close the next bishop lock; its identity and effects on this local line still require review"}] : [];
        return {...continuation,moves:[white.move,...wait,...continuation.moves]};
      }
      return continuation;
    };
    const replies=[];
    // Always explore Black recaptures before waiting, even with two active
    // pawns. A recapture resets the consecutive-unanswered-move budget.
    const target=key(to),view=occupancy(white.board);
    const left=(to[0]-1)+","+(to[1]+1),right=(to[0]+1)+","+(to[1]+1);
    for (const [k,p] of white.board) {
      if (!p.endsWith("B") || (p==="pawnsB" && k!==left && k!==right)) continue;
      const from=point(k);
      // Preserve board order and the actual guard check. Skip generating
      // whole move sets for pieces that cannot reach the recapture square.
      if (p!=="queensB" && !aligned(from,to)) continue;
      if (!guardedMoves(from,p,view,b,externalGuards,ignoredBlack).has(target)) continue;
      replies.push(() => {
        if(options.sequenceBounds && !inBounds(from,bounds))return unknown("Recapture needs a piece outside the approved component bounds");
        if(cb && [from,to].some(([x,y])=>x<=cb.minX+1 || x>=cb.maxX-1 || y<=cb.minY+1 || y>=cb.maxY-1))
          return unknown("Recapture disturbs the cut boundary of adjoining context");
        const guard=externalGuards.find(g=>key(g.from)===k);
        if (!inBounds(from,bounds) && !guard) return unknown("Recapture needs an unmodeled external pipe piece");
        const black = boardMove(white.board,from,to);
        if(guard) black.move.externalGuard=guard.name;
        const continuation = search(black.board,depth+1,lockClosed,0,released,black.move);
        return success(continuation) ? {...continuation,moves:[white.move,black.move,...continuation.moves]} : continuation;
      });
    }
    if (allowWaiting) replies.push(waitResponse);
    let unresolved = null, failure = fail("No successful Black response to the pawn move");
    for (const response of replies) {
      const result=response();
      if (success(result)) return result;
      if (result.status === "unresolved") unresolved=result;
      else failure=result;
    }
    return unresolved ?? failure;
  };
  // Look for short local containment before following a losing branch all the
  // way along a pipe. The node budget is shared across deepening iterations.
  let result;
  for (;;) {
    hitDepthLimit=false;
    result = search(initial,0,waitingLock?.closed === true,0);
    if (result.status!=="unresolved" || !hitDepthLimit || nodes>=maxNodes || depthLimit>=maxDepth) break;
    depthLimit=Math.min(maxDepth,Math.max(1,depthLimit*2));
  }
  // Memoized proofs form a DAG. Count the expanded recorder size without
  // expanding exponentially many equivalent pawn interleavings into arrays.
  const counts=new WeakMap(), cap=n=>Math.min(4097,n);
  const stats=certificate=>{
    if (counts.has(certificate)) return counts.get(certificate);
    const s={waits:0,moveCount:0,branchCount:certificate.branches?.length??0,closes:false};
    for (const m of certificate.moves) {
      if (m.kind==="wait") s.waits++; else s.moveCount++;
      s.closes ||= m.action==="close-next-lock";
    }
    for (const branch of certificate.branches??[]) {
      const child=stats(branch);
      for (const k of ["waits","moveCount","branchCount"]) s[k]=cap(s[k]+child[k]);
      s.closes ||= child.closes;
    }
    counts.set(certificate,s); return s;
  };
  const {waits,moveCount,branchCount,closes}=stats(result);
  if (waits+moveCount+branchCount>4096) return {...unknown("Pawn-strategy certificate size limit reached"),nodes,waits:0,moveCount:0,branchCount:0};
  const obligations=[];
  if(waits) obligations.push(`${closes ? "closing the next bishop lock without invalidating this local line, then " : ""}black-king waiting moves preserving required guards`);
  if(pawnWallContinuations.length) obligations.push("intact continuing vertical pipe walls at the named upper port");
  for(const guard of externalGuards) obligations.push(guard.assumption);
  return {...result,nodes,waits,moveCount,branchCount,
    ...(externalGuards.length ? {externalGuards} : {}),
    ...(pawnWallContinuations.length ? {pawnWallContinuations} : {}),
    ...(obligations.length ? {reason:`${result.reason}; conditional on ${obligations.join("; ")}`} : {})};
}
