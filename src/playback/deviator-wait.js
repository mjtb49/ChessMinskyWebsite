import {gameMachineSnapshot} from "./abstract-machine.js";
import {isSquare,SparseGame} from "../chess/game.js";
import {originalKingSquares} from "../chess/king-squares.js";
import {clockPawnPosition} from "./machine-line.js";
import {registerWaitCandidates} from "../strategy/black/register-wait.js";

const directions=[[0,1],[0,-1],[1,0],[-1,0],[1,1],[-1,-1],[1,-1],[-1,1]];
const knights=[[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
const offset=([x,y],[dx,dy],n=1)=>[x+n*dx,y+n*dy];

// One nearest occupant on each queen ray is enough for an attack in either
// direction. Include the sparse pieces beyond the original machine bounds.
async function neighbours(board,at,side) {
  const contacts=[];
  for(const ray of await board.slidingRayLimits(at,"queens"+side)) {
    if(!Number.isFinite(ray.distance))continue;
    const dir=[ray.dx,ray.dy],point=ray.blockerSquare;
    contacts.push({dir,point,piece:await board.pieceAt(...point)});
  }
  return contacts;
}

async function assessWait(game,from,to,piece,{route=false,captured=null,checkPattern=true,rejection}={}) {
  if(!isSquare(from)||!isSquare(to))return null;
  if((await game.pieceAt(...to)??null)!==captured||(checkPattern&&!await game.validatePattern(piece,from,to,captured)))return null;
  const king="kings"+game.turn;
  // A new attack distinguishes two safe king steps. Keep looking after
  // finding one: a later contact may still be able to capture the king.
  let quality="quiet";
  const probe=new SparseGame(game.store);
  probe.restore(game);
  probe.applySparseMove(from,to,piece,captured);
  async function rejectsContact(point,occupant){
    if(!occupant||occupant.endsWith(game.turn))return false;
    if(await probe.validatePattern(occupant,point,to,piece))return true;
    if(!route&&await probe.validatePattern(piece,to,point,occupant)
      && !await game.validatePattern(piece,from,point,occupant)){
      if(piece!==king)return true;
      quality="safe-king";
    }
    return false;
  }
  // Successive waits by one piece may threaten a different pawn in the
  // same wall. Prove that contact on this board before searching every ray.
  // A missing enemy, an intervening blocker or an existing attack still
  // needs the normal complete test.
  if(rejection?.from&&same(from,rejection.from)){
    const point=offset(to,rejection.delta);
    if(isSquare(point)&&await rejectsContact(point,await probe.pieceAt(...point)))return null;
  }
  const contacts=await neighbours(probe,to,game.turn);
  for(const delta of knights){
    const point=offset(to,delta),occupant=await probe.pieceAt(...point);
    if(occupant?.startsWith("knights")||piece.startsWith("knights"))contacts.push({point,piece:occupant});
  }
  for(const target of contacts)if(await rejectsContact(target.point,target.piece)){
    if(rejection){
      rejection.from=from;
      rejection.delta=[target.point[0]-to[0],target.point[1]-to[1]];
    }
    return null;
  }
  // Only a slider looking through the vacated square can now attack a
  // different piece. Check both colours, including newly exposed kings.
  const through=await neighbours(probe,from,game.turn);
  for(const a of through){
    if(!a.piece||same(a.point,to))continue;
    const b=through.find(b=>b.dir[0]===-a.dir[0]&&b.dir[1]===-a.dir[1]);
    if(b?.piece&&!same(b.point,to)&&a.piece.at(-1)!==b.piece.at(-1)
      && await probe.validatePattern(a.piece,a.point,b.point,b.piece)){
      if(b.piece===king||(!route&&piece!==king))return null;
      quality="safe-king";
    }
  }
  return quality;
}

function* quietSteps(from,piece,last,distances=[1]){
  if(last?.piece===piece&&!last.captured&&same(last.to,from))yield last.from;
  for(const n of distances)for(const dir of piece.startsWith("knights")?knights:directions)yield offset(from,dir,n);
}

function* kingCandidates(game,kingStarts) {
  const {manifest}=game.store,side=game.turn,king="kings"+side;
  const last=game.history.findLast(m=>m.piece?.endsWith(side));
  const kingSquares=[...(last?.piece===king?[last.to]:[]),...kingStarts,
    ...[...game.dynamic].filter(([,p])=>p===king).map(([p])=>p.split(",").map(Number))];
  const hasHalt=manifest.states?.some(state=>state[6]?.[0]==="halt");
  const kingReason="Shuffle the king to a safe square.";
  if(last?.piece===king&&!last.captured)yield {from:last.to,to:last.from,piece:king,reason:kingReason};
  for(const from of kingSquares){
    const step=side==="W"?1:-1,home=kingStarts.find(p=>same(p,from)||same(offset(p,[0,step]),from));
    if(hasHalt&&home)yield {from,to:same(home,from)?offset(home,[0,step]):home,piece:king,reason:kingReason};
  }
  // A breach can open another adjacent square. Try this only after every
  // king's familiar shuttle, and before looking for another waiting piece.
  for(const from of kingSquares)for(const dir of directions)
    yield {from,to:offset(from,dir),piece:king,reason:kingReason};
}

async function* otherCandidates(game) {
  const {manifest}=game.store,side=game.turn;
  const last=game.history.findLast(m=>m.piece?.endsWith(side));
  const markers=manifest.markers;
  if(side==="B"&&markers?.registerQueens?.length&&manifest.registerRays){
    const piece="queensB",reason="Wait with a register queen.";
    for(const {from,to} of registerWaitCandidates(manifest,game.history))yield {from,to,piece,reason};
    const registers=gameMachineSnapshot(game,manifest).positions.slice(1).filter(Boolean);
    for(const distance of [1,2,3,4])for(const from of registers)
      for(const to of quietSteps(from,piece,last,[distance]))yield {from,to,piece,reason};
    // At the machine edge every short step can intersect a wall. Try a
    // square past its farthest corner without enumerating the distance.
    const b=manifest.bounds;
    for(const from of registers){
      const n=3+Math.max(...[b.minX,b.maxX].map(x=>Math.abs(x-from[0])),...[b.minY,b.maxY].map(y=>Math.abs(y-from[1])));
      for(const to of quietSteps(from,piece,last,[n]))if(to.every(Number.isSafeInteger))yield {from,to,piece,reason};
    }
  }
  if(side==="W"&&markers) {
    const from=clockPawnPosition(manifest,game.history);
    if(from)yield {from,to:offset(from,[0,1]),piece:"pawnsW",reason:"Advance the independent clock pawn."};
  }
  // Reuse loose actors already on the board. An original White wall queen
  // must not be activated merely to manufacture a waiting turn.
  const loose=[...game.dynamic].filter(([,p])=>["queens","bishops","rooks","knights"].some(kind=>p===kind+side))
    .map(([p,piece])=>({from:p.split(",").map(Number),piece}));
  if(side==="W"&&markers?.whiteQueenStart)loose.push({from:markers.whiteQueenStart,piece:"queensW"});
  for(const {from,piece} of loose)for(const to of quietSteps(from,piece,last))
    yield {from,to,piece,reason:"Make a quiet waiting move with a mobile piece."};
  if(side==="B"){
    const {authoredGateBishopGroups}=await import("../strategy/white/white-strategy.js");
    for(const [id,x,y] of manifest.overview?.components??[]) {
      const source=game.store.templates[id].source;
      for(const group of authoredGateBishopGroups(source))for(const p of group)for(const q of group){
        if(!same(p,q))yield {from:offset(p,[x,y]),to:offset(q,[x,y]),piece:"bishopsB",reason:"Shuffle a gate bishop between its authored squares."};
      }
    }
  }
  // With no king or clock pawn, the state queen can be stranded above a
  // closed lock. The neighbouring steps may all create new attacks. Try
  // farther quiet landing squares for the same mobile sliders, sampling
  // both ends and the middle without enumerating a long or infinite ray.
  for(const {from,piece} of loose){
    if(piece.startsWith("knights")||await game.pieceAt(...from)!==piece)continue;
    for(const {dx,dy,distance,capture} of await game.slidingRayLimits(from,piece)){
      const end=distance-Number(capture);
      if(end<2)continue;
      for(const n of [2,3,4,Math.ceil(end/2),end-2,end-1,end]){
        if(n<2||n>end||!Number.isSafeInteger(n))continue;
        yield {from,to:offset(from,[dx,dy],n),piece,reason:"Make a quiet waiting move with a mobile piece."};
      }
    }
  }
}

// Only the first deviator receives a dummy move. This is a physical waiting
// resource for playback; it never calls or advances the opponent's policy.
export async function proposeDeviatorWait(game,isCurrent=()=>true,playback=null) {
  if(game.turn==="W" && (playback?.active??playback)?.actors?.stateQueen && playback.deviation?.move.piece.endsWith("W")){
    const {stateQueenDummy}=await import("./state-queen-dummy.js");
    const step=await stateQueenDummy(game,playback,assessWait,isCurrent);
    if(!isCurrent())return null;
    if(step)return step;
  }
  const unavailable={ok:false,manual:true,reason:"No safe dummy move was found. Choose a move for the deviating side."};
  if(!game.store?.manifest)return unavailable;
  const origins=await originalKingSquares(game.store,game.turn);
  if(!isCurrent())return null;
  const seen=new Set(),king="kings"+game.turn,rejection={};
  let hasLiveKing=false;
  for(const moves of [kingCandidates(game,origins),otherCandidates(game)]){
    let safeKing=null;
    for await(const move of moves){
      if(!isCurrent())return null;
      const key=move.piece+":"+move.from+"@"+move.to;
      if(seen.has(key))continue;
      seen.add(key);
      if(await game.pieceAt(...move.from)!==move.piece)continue;
      if(move.piece===king)hasLiveKing=true;
      const quality=await assessWait(game,move.from,move.to,move.piece,move.piece===king?undefined:{rejection});
      if(!isCurrent())return null;
      if(quality==="quiet"){
        if(move.piece===king)return {ok:true,...move};
        const side=game.turn==="B"?"Black":"White";
        const reason=hasLiveKing ? `${side} has no safe king step.` : `${side} has no king on this board.`;
        return {ok:true,...move,reason:`${reason} ${move.reason}`};
      }
      if(quality==="safe-king"&&!safeKing)safeKing=move;
    }
    if(safeKing)return {ok:true,...safeKing};
  }
  return unavailable;
}
