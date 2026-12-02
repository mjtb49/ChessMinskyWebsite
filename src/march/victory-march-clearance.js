import {SparseGame} from "../chess/game.js";
import {marchExteriorFloors,marchTravellingSquares} from "./routes/victory-march-route.js";
import {bottomWall} from "./routes/victory-march-descent.js";
import {outsideBottomOpening} from "./routes/victory-march-exterior.js";
import {whitePieceAttackersAfter} from "../strategy/white/white-mainline-continuation.js";
import {queenBends} from "../strategy/black/queen-bends.js";

const same=(a,b)=>a[0]===b[0] && a[1]===b[1];
const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];

// Follow the actual piece after its capture. A replacement on the same
// square does not inherit the right to leave its blockade. Queens have
// their own travel, survivor and escort checks.
function displacedCapturers(game,march){
  const actors=new Map();
  for(let i=march.ply+1;i<game.history.length;i++){
    const m=game.history[i];
    if(!m.from||!m.to)continue;
    const moved=actors.delete(m.from.join());
    actors.delete(m.to.join());
    if(moved || ["pawnsW","rooksW","bishopsW","knightsW"].includes(m.piece) &&
        ["queensB","bishopsB","pawnsB"].includes(m.captured))actors.set(m.to.join(),m.piece);
  }
  return [...actors].reverse().map(([square,piece])=>({from:square.split(",").map(Number),piece}));
}

function onRay(at,[from,to]){
  if(at[0]<Math.min(from[0],to[0]) || at[0]>Math.max(from[0],to[0]) ||
     at[1]<Math.min(from[1],to[1]) || at[1]>Math.max(from[1],to[1]))return false;
  return (to[0]-from[0])*(at[1]-from[1])===(to[1]-from[1])*(at[0]-from[0]);
}

const steps={
  pawnsW:[[0,1]],rooksW:directions.slice(0,4),bishopsW:directions.slice(4),
  knightsW:[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]],
};

function afterClearance(board,{from,to,piece}){
  const after=new SparseGame(board.store);
  after.restore(board.snapshot());after.history=[...board.history];
  after.commitMove(from,to,piece,null);after.turn="W";
  return after;
}

// A local capture can activate another wall while two earlier travellers
// are separated. Reunite them on a clear guard ray with a checked next
// move from the active wall. Black's next turn can change that continuation.
export async function rejoinMarchEscort(game,pairs,recovery) {
  const {acceptOn,nextOn,isCurrent,checkpoint}=recovery;
  for(const pair of pairs){
    const [first,second]=pair;
    const capture=game.history.findLast(m=>m.piece==="queensW"&&m.captured==="queensB"&&pair.some(at=>same(at,m.to)));
    const destinations=queenBends(first,second);
    if(capture)destinations.unshift(capture.from);
    for(const to of destinations){
      if(checkpoint)await checkpoint();
      if(!isCurrent())return null;
      if(await game.pieceAt(...to))continue;
      for(const from of pair){
        if(!await game.validatePattern("queensW",from,to,null))continue;
        const move={from,to,piece:"queensW",captured:null},other=same(from,first)?second:first;
        const after=afterClearance(game,move);
        if(!await after.validatePattern("queensW",to,other,"queensW") ||
            !await acceptOn(game,move,{travelling:true}))continue;
        // A second unguarded pair can prevent every ordinary exterior
        // move. Try its reunion before searching the wall's routes. A
        // permitted solo recapturer or a guarded visitor can already wait.
        const remaining=pairs.filter(item=>item!==pair);
        const otherFirst=remaining.length && await recovery.needsEscort(after,remaining);
        let next=otherFirst?await rejoinMarchEscort(after,remaining,recovery):null;
        if(!next?.ok && isCurrent())next=await nextOn(after);
        if(!next?.ok && remaining.length && !otherFirst && isCurrent())
          next=await rejoinMarchEscort(after,remaining,recovery);
        if(!next?.ok)continue;
        if(isCurrent())return {ok:true,move,travelling:true,stage:"rejoin-escort",
          reason:"Restore the travelling queens’ guard so the active wall can continue."};
      }
    }
  }
  // Two successive register captures can carry a visitor beyond every
  // clear ray to her partner. A queen from an earlier sortie can shelter
  // her while her original partner collects a replacement at the opening.
  const march=recovery.march;
  if(!pairs.length||!march?.part||!bottomWall(game.store.templates[march.part[1]].source))return null;
  const visitors=marchTravellingSquares(game,march);
  for(const pair of pairs)for(const [index,from] of pair.entries()){
    const partner=pair[1-index];
    if(partner[1]!==march.part[3]+1 || outsideBottomOpening(game.store,partner,from))continue;
    for(const guard of visitors){
      if(pair.some(at=>same(at,guard)))continue;
      for(const to of queenBends(from,guard)){
        if(checkpoint)await checkpoint();
        if(!isCurrent())return null;
        if(await game.pieceAt(...to)||!await game.validatePattern("queensW",from,to,null))continue;
        const move={from,to,piece:"queensW",captured:null},after=afterClearance(game,move);
        if(!await after.validatePattern("queensW",to,guard,"queensW")||!await acceptOn(game,move,{travelling:true}))continue;
        const onward=await nextOn(after);
        if(onward?.stage==="leave-wall" && same(partner,onward.move.from) && isCurrent())return {ok:true,move,travelling:true,
          stage:"rejoin-escort",reason:"Return to a guarded square while the exterior escort continues through its opening."};
      }
    }
  }
  return null;
}

export async function clearMarchCaptureObstruction(game,march,{acceptOn,nextOn,isCurrent,checkpoint},rays=null) {
  // Try a single clearance first. If necessary test a second pawn push.
  // Black can act between them; only the first move is ever prescribed.
  const second=[];
  const actors=displacedCapturers(game,march);
  for(const {from,piece} of actors){
    if(rays && !rays.some(ray=>onRay(from,ray)) || await game.pieceAt(...from)!==piece)continue;
    for(const [dx,dy] of steps[piece]){
      if(checkpoint)await checkpoint();
      if(!isCurrent())return null;
      const to=[from[0]+dx,from[1]+dy],move={from,to,piece,captured:null};
      if(await game.pieceAt(...to) || !await acceptOn(game,move))continue;
      if(piece!=="pawnsW" && (await whitePieceAttackersAfter(game,move)).length)continue;
      const after=afterClearance(game,move);
      const next=await nextOn(after);
      const pawn=piece==="pawnsW";
      const result={ok:true,move,stage:pawn?"clear-capture-pawn":"clear-capture-piece",reason:pawn?
        "Advance the pawn that made the capture to reopen the marching queens’ route.":
        "Move the recapturing piece to a safe square to reopen the marching queens’ route."};
      if(next?.ok && isCurrent() && !(same(next.move.from,to)&&same(next.move.to,from)))return result;
      if(pawn)second.push({after,result});
    }
  }
  for(const {after,result} of second){
    for(const {from,piece} of displacedCapturers(after,march)){
      if(checkpoint)await checkpoint();
      if(!isCurrent())return null;
      if(piece!=="pawnsW" || rays && !same(from,result.move.to) && !rays.some(ray=>onRay(from,ray)))continue;
      const to=[from[0],from[1]+1],move={from,to,piece,captured:null};
      if(await after.pieceAt(...to) || !await acceptOn(after,move))continue;
      const nextBoard=afterClearance(after,move);
      if((await nextOn(nextBoard))?.ok && isCurrent())return result;
    }
  }
  return null;
}

// Only consider visitors left over from an earlier handoff or lost pair.
// A wall queen which is still holding a local vacancy is not a spare escort.
// Derive the cutoff and the physical identities from the actual board history.
export async function clearMarchObstruction(game,march,exchange,{accept,nextOn,isCurrent,checkpoint,repeating=false,blockedFileSquare=null}) {
  const cutoff=Math.max(march.ply,...exchange.lost);
  if(!cutoff)return null;
  const travellers=marchTravellingSquares(game,march);
  let old;
  if(repeating){
    // In a resumed game a stranded visitor may already have moved aside.
    // Follow the visitors who had passed a wall before this pair was sent.
    const activations=march.activations.filter(a=>a.ply<cutoff),prior=activations.at(-1);
    if(!prior)return null;
    const before={store:game.store,history:game.history.slice(0,cutoff)};
    old=new Set(marchTravellingSquares(before,{...prior,activations}).map(at=>at.join()));
    for(const move of game.history.slice(cutoff)){
      if(move.captured==="queensW")old.delete(move.to.join());
      if(move.piece==="queensW" && old.delete(move.from.join()))old.add(move.to.join());
    }
  }else{
    old=new Set(travellers.map(at=>at.join()));
    for(const move of game.history.slice(cutoff))if(move.piece==="queensW")old.delete(move.to.join());
  }
  const [,templateId,x,y]=march.part,t=game.store.templates[templateId];
  // At the middle divider every exit travels strictly downwards. Visitors
  // still above its highest departure diagonal cannot obstruct the new pair.
  // A visitor standing in the native queen band can still obstruct a shuffle.
  const highestDeparture=t.source.endsWith("_state_middle.txt")
    ? Math.max(...marchExteriorFloors(t).filter(([,v])=>!march.origin || y+v<march.origin[1]).map(([,v])=>y+v+4)) : Infinity;
  const departing=travellers.filter(at=>!old.has(at.join()));
  let temporary=null;
  for(const key of old) {
    const from=key.split(",").map(Number);
    if(blockedFileSquare&&!same(from,blockedFileSquare))continue;
    if(from[1]>highestDeparture && t.pieceMap.get([from[0]-x,from[1]-y].join())!=="queensW")continue;
    if(await game.pieceAt(...from)!=="queensW")continue;
    for(const n of [1,2,3])for(const [dx,dy] of directions) {
      if(blockedFileSquare&&dx===0)continue;
      if(checkpoint)await checkpoint();
      if(!isCurrent())return null;
      const to=[from[0]+n*dx,from[1]+n*dy];
      if(await game.pieceAt(...to) || !await game.validatePattern("queensW",from,to,null))continue;
      const move={from,to,piece:"queensW",captured:null};
      if(!await accept(move,{travelling:true}))continue;
      const after=new SparseGame(game.store);
      after.restore(game.snapshot());after.history=[...game.history];
      after.commitMove(from,to,"queensW",null);
      // At an adjoining middle wall an earlier visitor may block both new
      // escorts. If her only defender is one of those escorts, parking her
      // here ties the pair to this rank even after its path has been cleared.
      let independentlyGuarded=true;
      if(departing.length>=2){
        const escortKeys=new Set(departing.map(at=>at.join()));
        independentlyGuarded=false;
        for(const {capture,blockerSquare:guard} of await after.slidingRayLimits(to,"queensB")){
          if(!capture)continue;
          if(!escortKeys.has(guard.join()) && await after.pieceAt(...guard)==="queensW"){
            independentlyGuarded=true;break;
          }
        }
      }
      if(!independentlyGuarded && (temporary || repeating))continue;
      // Project the follow-up with no new obstruction. The live game
      // rechecks its move after Black's actual reply.
      after.turn="W";
      const next=await nextOn(after);
      if(next?.ok && !(same(next.move.from,to) && same(next.move.to,from))){
        const result={ok:true,stage:"clear-travel-path",move,travelling:true,
          reason:"Move the earlier visitor aside to restore a checked continuation for the active wall."};
        if(independentlyGuarded)return result;
        temporary=result;
      }
    }
  }
  return temporary;
}
