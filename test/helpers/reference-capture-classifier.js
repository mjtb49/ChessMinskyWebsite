// Unoptimized reference retained to check that broad-phase caching changes no decisions.
import {colorOf,kindOf} from "../../src/chess/game.js";
import {finiteMoves} from "../../src/chess/finite-review-board.js";
import {analyzePawnChain} from "../../src/strategy/black/pawn-chain-review.js";
import {addGuardThreats,guardedMoves} from "../../src/review/components/external-review-guards.js";
import {blackThreats} from "../../src/review/components/capture-review.js";
const key=([x,y])=>`${x},${y}`;
export const referenceClassifications=(...args)=>new Map(queenCaptureClassifications(...args));
function* queenCaptureClassifications(pieces, bounds, queen, threats = blackThreats(pieces, bounds), ignoredPawns = new Set(), chainOptions = null, query = {}) {
  const bounded=Boolean(chainOptions?.sequenceBounds);
  if(bounded)bounds=chainOptions.sequenceBounds;
  const ignoredBlack=new Set(chainOptions?.ignoredBlackPawns??[]);
  const transparentSquares=[...ignoredBlack].map(k=>k.split(",").map(Number));
  const initial = new Map(pieces.map(([x,y,p]) => [key([x,y]), p]));
  const guards=chainOptions?.externalGuards??[];
  if(guards.length) {
    threats=addGuardThreats(threats,pieces.filter(p=>key(p)!==key(queen)),bounds,guards);
    for(const g of guards) { if(initial.has(key(g.from))) throw new Error("External guard boundary marker overlaps a piece"); initial.set(key(g.from),"queensB"); }
  }
  const moves = (from,piece,board) => finiteMoves(from,piece,board,bounds,bounded,ignoredBlack);
  for (const [targetKey, attackers] of threats) {
    // Apply the point query AFTER adding external guard threats. Otherwise
    // inspecting one square accidentally classifies the entire guarded ray.
    if(query.target!==undefined && query.target!==targetKey)continue;
    const to = targetKey.split(",").map(Number), occupant = initial.get(targetKey);
    if (colorOf(occupant) === "W" && targetKey !== key(queen)) continue;
    const before = new Map(initial); before.delete(key(queen)); before.set(targetKey, "queensW");
    const captures = [];
    for (const from of attackers) {
      if(bounded && [from,to].some(([x,y])=>x<bounds.minX || x>bounds.maxX || y<bounds.minY || y>bounds.maxY))continue;
      const piece = before.get(key(from)); if (colorOf(piece) !== "B") continue;
      if (piece === "pawnsB" && ignoredBlack.has(key(from))) continue;
      const external=guards.find(g=>key(g.from)===key(from));
      if(external && !guardedMoves(from,piece,before,bounds,guards).has(targetKey)) continue;
      const cb=chainOptions?.contextBoundary;
      if(cb && [from,to].some(([x,y])=>x<=cb.minX+1 || x>=cb.maxX-1 || y<=cb.minY+1 || y>=cb.maxY-1)) {
        captures.push({from,safe:false,chain:{status:"unresolved",moves:[],reason:"Capture touches the cut boundary of adjoining context"}}); continue;
      }
      const after = new Map(before); after.delete(key(from)); after.set(targetKey, piece);
      let released = null;
      for (const [k, white] of before) {
        if (colorOf(white) !== "W" || k === targetKey) continue;
        if (white === "pawnsW" && ignoredPawns.has(k)) continue;
        const position = k.split(",").map(Number);
        // Include shields made transparent by the conservative Black-pawn policy.
        const affected = [from,to,...transparentSquares].some(([x,y]) => {
          const dx = Math.abs(x-position[0]), dy = Math.abs(y-position[1]);
          return dx === 0 || dy === 0 || dx === dy || (kindOf(white) === "knight" && dx*dy === 2);
        });
        if (!affected) continue;
        const old = finiteMoves(position, white, before, bounds,bounded);
        const added = [...moves(position, white, after)].find(m => !old.has(m));
        if (added !== undefined) { released = { from: position, piece: white, to: added.split(",").map(Number) }; break; }
      }
      const chain = released?.piece === "pawnsW" && chainOptions && chainOptions.analyzeChains!==false
        ? analyzePawnChain(before,after,bounds,ignoredPawns,chainOptions) : null;
      captures.push({ from, safe: !released || ["contained","pipe-handoff"].includes(chain?.status),
        ...(ignoredBlack.size ? {ignoredBlackPawns:[...ignoredBlack]} : {}),
        ...(guards.length ? {externalGuards:guards} : {}),...(external ? {externalGuard:external.name} : {}),
        ...(released ? { released } : {}), ...(chain ? { chain } : {}) });
    }
    if (captures.length) yield [targetKey, { safe: captures.some(c => c.safe), captures }];
  }
}
