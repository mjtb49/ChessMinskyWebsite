import {SparseGame} from "../../chess/game.js";
import {appendPieceHistory} from "../../chess/piece-origins.js";
import {originalMarchSquare} from "../victory-march-state.js";
import {originalDeviationRegions,interiorAreaAt} from "../../analysis/components/black-deviation-regions.js";
import {lockFlankProgress,locksByDistance,locksInRange} from "../routes/victory-march-destination.js";
import {chooseMarchHoles,liftMarchFloorRook,marchWallSector} from "../routes/victory-march-route.js";
import {checkedTransitionPath} from "../routes/victory-march-transition-path.js";
import {whitePieceAttackersAfter} from "../../strategy/white/white-mainline-continuation.js";

const exteriorMaps=new WeakMap();
const same=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];
const directions=[[1,0],[-1,0],[0,1],[0,-1]];

// Once outside the release wall, the queen is already on one side of its
// pipe. Only lock files between her and the selected HALT can bar her way.
// Re-evaluate from her actual square after every capture or intervening reply.
function locksAhead(layout,from){
  const source=from[0],destination=layout.clockLock[0]+4;
  const low=Math.min(source,destination),high=Math.max(source,destination);
  return locksByDistance(layout.locks,source,low,high);
}

// The stepped right shoulder and bottom shelf lie inside the rectangular
// template coordinates. Treat its authored chambers and pipe as solid when
// finding which empty cells belong to the outside.
function exterior(t){
  if(exteriorMaps.has(t))return exteriorMaps.get(t);
  const {interior,corridors}=originalDeviationRegions(t),open=new Set(["-1,-1"]),queue=[[-1,-1]];
  for(const [x,y] of queue)for(const [dx,dy] of directions){
    const a=x+dx,b=y+dy,k=a+","+b;
    if(a< -1||b< -1||a>t.width||b>t.height||open.has(k)||t.pieceMap.has(k)||interior.has(k)||corridors.has(k))continue;
    open.add(k);queue.push([a,b]);
  }
  const outside=(x,y)=>x<0||y<0||x>=t.width||y>=t.height||open.has(x+","+y);
  exteriorMaps.set(t,outside);return outside;
}

export async function firstClockExit(game,march,active,layout,options){
  const {store}=game,[,i,x,y]=march.part,t=store.templates[i];
  const first=march.activations?.[0]??march;
  if(first.part[1]!==i||first.part[2]!==x||first.part[3]!==y)return null;
  const lock=locksInRange(layout.locks,x+4).find(([,v])=>v>=y+t.height-1&&v<=y+t.height+4);
  if(!lock)return null;
  const onward=layout.clockLock&&!same(lock,layout.clockLock);
  if(!onward){
    const progress=lockFlankProgress(game,lock,first.ply);
    if(progress.capture>=0||progress.contact>=0)return null;
  }
  const history=game.history.slice(first.ply);
  const place=([a,b])=>[x+a,y+b],external=exterior(t);
  const outside=([a,b])=>external(a-x,b-y);
  const {accept,ready,isCurrent,inside,invariants,checkpoint,acceptOn,lookup}=options;
  const offer=async(from,to,piece,stage,reason)=>{
    if(!isCurrent()||await game.pieceAt(...from)!==piece)return null;
    const captured=await game.pieceAt(...to),move={from,to,piece,captured};
    if(captured?.endsWith("W")||!await game.validatePattern(piece,from,to,captured)||
        piece==="queensW"&&(await whitePieceAttackersAfter(game,move)).length||!await accept(move,{travelling:piece==="queensW"}))return null;
    return {ok:true,move,stage,reason,travelling:piece==="queensW"};
  };
  const search=async(actors,targets,scope,clearance=null)=>{
    if(!actors.length)return null;
    const owned=new Set(actors.map(p=>p.join()));
    // A queen beside the clock can need to round its whole stepped wall.
    // After passing the next lock, keep the search local to her current leg.
    const nearClock=actors.some(([file])=>file>=x-9&&file<=x+t.width+9);
    let board=game,trail=lookup;
    if(clearance){
      board=new SparseGame(store);
      board.restore(game);
      board.applySparseMove(clearance.from,clearance.to,clearance.piece,clearance.captured);
      const next=appendPieceHistory(game.history,clearance,lookup);
      board.history=next.history;trail=next.lookup;
    }
    const firstStep=(from,goal,via)=>ready(from,goal,via,board,trail);
    return checkedTransitionPath(board,march,{actors,owns:at=>owned.has(at.join())},targets,firstStep,isCurrent,
      (s,at)=>inside(s,at)&&scope(at),invariants,checkpoint,acceptOn,!onward||nearClock,trail);
  };
  async function approach(actors,scope){
    const locks=onward?locksAhead(layout,actors[0]):[lock];
    for(const next of locks){
      if(!isCurrent())return null;
      const pawns=lookup?.matches(game.history)
        ? [3,5].map(dx=>lookup.matchingPositionOf([next[0]+dx,next[1]+4],"pawnsB"))
        : lockFlankProgress(game,next,first.ply).pawns;
      const flanks=pawns.filter(Boolean);
      if(onward)flanks.sort((a,b)=>Math.abs(a[0]-actors[0][0])-Math.abs(b[0]-actors[0][0]));
      const goals=[];
      for(const to of flanks)if(await game.pieceAt(...to)==="pawnsB")
        goals.push({to,stage:"bishop-lock",reason:onward?"Open the next bishop lock on the way to HALT.":
          "Capture the exposed flank pawn of the bishop lock above the clock gate."});
      if(onward&&next===layout.clockLock&&!goals.length)
        goals.push({to:[next[0]+4,next[1]+3],stage:"halt-lock",reason:"Enter the open bishop lock above HALT."});
      const move=await search(actors,goals,scope);
      if(move)return move;
    }
    return null;
  }
  const exited=active.actors.filter(outside);
  if(exited.length){
    // Required captures can free a second queen. Keep the traveller whose
    // actual crossing happened first, reconstructing her identity on Undo.
    function departure(at){
      let first=Infinity;
      for(let n=history.length-1;n>=0;n--){
        const m=history[n];if(m.piece!=="queensW"||!same(m.to,at))continue;
        if(!outside(m.from)&&outside(m.to))first=n;
        at=m.from;
      }
      return first;
    }
    if(exited.length>1)exited.sort((a,b)=>departure(a)-departure(b));
    const move=await approach([exited[0]],outside);
    return move??{ok:false,clockExitBlocked:true,reason:"The clock-gate queen has no safe exterior route to the next bishop lock."};
  }
  if(march.sector===marchWallSector(t,[2,4])||march.sector===marchWallSector(t,[16,17])){
    const {leftClockOpening}=await import("./victory-march-clock-file.js");
    const left=await leftClockOpening(game,march,active,{accept,isCurrent,checkpoint});
    if(left)return left;
  }
  if(march.sector===marchWallSector(t,[6,28])){
    const foot=place([24,27]),rook=place([24,28]),actor=place([23,28]);
    const pending=history.some(m=>m.piece==="pawnsW"&&same(m.from,foot));
    if(pending){
      const native=await offer(actor,foot,"queensW","clock-corner","Step into the side opening beside the upper clock wall.");
      if(native)return native;
      for(const at of [[25,27],[26,27]]){
        const next=await offer(foot,place(at),"queensW","clock-exit","Leave through the side opening on the stepped clock wall.");if(next)return next;
      }
    }else{
      const push=await offer(foot,rook,"pawnsW","open-wall","Advance the side pawn into the rook's vacancy.");if(push)return push;
      const raised=await liftMarchFloorRook(game,march,rook,{isCurrent,checkpoint,accept,inTransition:true});if(raised)return raised;
    }
  }
  if(march.sector===marchWallSector(t,[24,15])){
    // The five-queen column has no outward face of its own. Its corner
    // reaches the upper side passage. The state queen sometimes occupies
    // the very critical pawn square through which the native queen passes.
    const step=(a,b,p,stage,reason)=>offer(place(a),place(b),p,stage,reason);
    const corner=await step([24,14],[24,15],"pawnsW","open-wall","Push the corner pawn into the vacancy below the released queen.");
    if(corner)return corner;
    let state=store.manifest.markers?.whiteQueenStart;
    const indexed=lookup?.matches(game.history);
    if(indexed)state=lookup.matchingPositionOf(state,"queensW");
    else for(const m of game.history){
      if(m.piece==="queensW"&&same(m.from,state))state=m.to;
      else if(m.captured==="queensW"&&same(m.to,state))state=null;
    }
    if(same(state,place([23,13]))){
      const clear=await step([23,13],[25,13],"queensW","clear-clock-passage","Move the state queen off the critical pawn square to clear the released queen's side passage.");
      if(clear)return clear;
    }
    const start=active.actors.some(p=>same(p,place([24,14])))?[24,14]:[25,15];
    // In the other upper release the state queen already took this side
    // pawn and stands on (24,26). Use the neighbouring exposed notch.
    const end=same(state,place([24,26]))?[[25,25],[26,26]]:[[25,27]];
    const route=[start,[23,13],[22,14],[22,26],[23,25],...end];
    for(let n=0;n<route.length-1;n++){
      const from=place(route[n]);if(!active.actors.some(p=>same(p,from)))continue;
      const [a,b]=route[n+1];
      if(a===22&&same(state,place([a,b]))){
        const clear=await step([a,b],[a-1,b],"queensW","clear-clock-passage",
          "Move the state queen aside to clear the next turn in the native queen's passage.");
        if(clear)return clear;
      }
      const next=await step(route[n],route[n+1],"queensW",n===route.length-2?"clock-exit":"clock-side",
        n===route.length-2?"Leave through the open side of the clock gate.":"Take the released queen around the clock gate's corner to its exposed side pawn.");
      if(next)return next;
    }
    // A bishop can breach any pawn on the right face of the column. Its
    // native recapturer is then inside the right-hand pocket, away from the
    // usual corner. Find a checked route back to the same critical pawn.
    const door=[23,13],regions=originalDeviationRegions(t),chamber=interiorAreaAt(regions,door);
    const inChamber=([a,b])=>interiorAreaAt(regions,[a-x,b-y])===chamber;
    const original=([a,b])=>t.pieceMap.get([a-x,b-y].join());
    const face=at=>at[0]===x+25&&original(at)==="pawnsW";
    const native=active.actors.filter(at=>at[0]>x+door[0]&&active.owns(at,game.history,march.sector));
    const pocket=native.filter(at=>inChamber(at)||face(at));
    const target=[{to:place(door),stage:"clock-side",
      reason:"Bring the native queen from the bishop's breach to the clock gate's corner."}];
    if(pocket.length){
      const rejoin=await search(pocket,target,at=>inChamber(at)||pocket.some(p=>same(p,at)));
      if(rejoin)return rejoin;
    }
    // A recapture on the face can release a queen onto the guardian's
    // original square. The guardian still occupies the opening. Check
    // the whole route through the pocket after a proposed clearance,
    // including the next bend which a one-square clearance can block.
    for(const actor of native){
      const piece=original(actor);
      if(piece!=="bishopsW"&&piece!=="rooksW")continue;
      const scope=at=>inChamber(at)||same(at,actor)||face(at);
      const path=await search([actor],target,scope);
      if(path)return path;
      for(const [key,p] of game.dynamic){
        if(p!==piece)continue;
        const from=key.split(",").map(Number);
        if(!face(from))continue;
        const owner=indexed?lookup.originAt(from,piece):originalMarchSquare(game,from,piece);
        if(!same(owner,actor))continue;
        const steps=piece==="bishopsW"?[[1,-1],[1,1],[-1,-1],[-1,1]]:directions;
        for(const [dx,dy] of steps)for(let n=1;n<Math.max(t.width,t.height)&&isCurrent();n++){
          const to=[from[0]+dx*n,from[1]+dy*n];
          if(!inChamber(to)||await game.pieceAt(...to))break;
          const clear=await offer(from,to,piece,"clear-clock-passage",
            "Move the recapturing guardian clear of the native queen's side passage.");
          if(!clear||(await whitePieceAttackersAfter(game,clear.move)).length)continue;
          if(await search([actor],target,scope,clear.move))return clear;
        }
      }
    }
    // A required capture elsewhere in the clock may take the traveller
    // off the marked side passage. Trace her physical identity back to the
    // turn she left, even after additional captures or a checked detour.
    const turns=new Set(route.map(p=>place(p).join()));
    for(const actor of active.actors){
      if(turns.has(actor.join())||!active.owns(actor,game.history,march.sector))continue;
      let at=actor;
      for(let n=history.length-1;n>=0;n--){
        const move=history[n];
        if(!same(move.to,at))continue;
        if(move.piece!=="queensW")break;
        at=move.from;
        if(!turns.has(at.join()))continue;
        if(!move.captured)break;
        const goal={to:at,stage:"clock-side",reason:"Return to the clock gate's side passage after the required capture."};
        const direct=await offer(actor,at,"queensW",goal.stage,goal.reason);
        if(direct)return direct;
        const rejoin=await search([actor],[goal],p=>same(p,actor)||same(p,at)||
          regions.interior.has([p[0]-x,p[1]-y].join()));
        if(rejoin)return rejoin;
        break;
      }
    }
    // A pawn recapture on the opposite face can free a queen whose
    // only safe step goes back into her wall. Finish the interrupted
    // state-queen release in this pocket if no native passage worked.
    // Read each vacancy anew, including pawn pushes made before activation.
    const {WHITE_RELEASE_ROUTES}=await import("../../strategy/release/white-release-routes.js");
    const release=WHITE_RELEASE_ROUTES[t.source]?.find(([r])=>r[5]==="pawnsB"&&same(r.slice(2,4),door));
    if(release&&!await game.pieceAt(...place(door))){
      for(let n=1;n<release.length;n++){
        const [a,b,u,v,piece,capture]=release[n];
        let from=place([a,b]);
        const to=place([u,v]);
        if(piece==="queensW"&&n!==release.length-1){
          // She may already have stepped off the critical square to
          // make way for a native queen. Only she may resume this take.
          // A captured wall pawn's square can lie outside the original
          // interior. Recognize her authored departure there as well.
          if(!state||!same(state,from)&&(!capture||!inChamber(state)))continue;
          from=state;
        }
        if(await game.pieceAt(...from)!==piece||await game.pieceAt(...to)!==capture)continue;
        if(n===release.length-1){
          const owner=indexed?lookup.originAt(from,piece):originalMarchSquare(game,from,piece);
          if(!same(owner,from))continue;
        }
        const move=await offer(from,to,piece,"open-wall",
          "Finish the interrupted release in the clock pocket to open another wall.");
        if(move)return move;
      }
    }
  }
  // A floor push vacates a pawn square for the opposite diagonal. Once one
  // queen has crossed it, no second native queen joins the journey.
  const floors=t.pieces.filter(([a,b,p])=>p==="pawnsW"&&marchWallSector(t,[a,b+1])===march.sector&&
    (external(a-1,b-1)||external(a+1,b-1))&&!t.pieceMap.has([a,b-1].join())).map(([a,b])=>[a,b]);
  for(const [a,b] of floors){
    const hole=place([a,b]);
    if(!history.some(m=>m.piece==="pawnsW"&&same(m.from,hole)&&same(m.to,place([a,b+1]))))continue;
    for(const d of [-1,1]){
      const to=place([a-d,b-1]);if(!outside(to))continue;
      for(let n=1;n<=4;n++){
        const from=place([a+n*d,b+n]);
        if(!await game.pieceAt(...from))continue;
        if(active.owns(from,game.history,march.sector)){
          const leave=await offer(from,to,"queensW","clock-exit","Leave the clock gate through its newly opened floor.");if(leave)return leave;
        }
        break;
      }
    }
  }
  const opening=await chooseMarchHoles(game,march,floors.map(place),{accept,isCurrent,checkpoint,inTransition:true});
  if(opening)return opening;
  // A gate bishop can take an outer pawn before the first activation:
  // the original queen recaptures on its hole and can leave immediately.
  // Keep both original vertical ports closed to this exterior route.
  const occupied=active.actors.filter(at=>t.pieceMap.get([at[0]-x,at[1]-y].join())==="pawnsW"&&
    game.history.some(m=>m.piece==="pawnsW"&&same(m.from,at)||m.captured==="pawnsW"&&same(m.to,at)));
  if(occupied.length){
    const holes=new Set(occupied.map(at=>at.join()));
    const through=await approach(occupied,at=>outside(at)||holes.has(at.join()));
    if(through)return {...through,stage:through.move.captured?through.stage:"clock-exit"};
  }
  return {ok:false,clockExitBlocked:true,reason:"The released clock-gate queen has no checked bottom or side passage to the bishop lock."};
}
