import {activateMarchWall,marchTravellingSquares,marchWallSector,nativeMarchQueen} from "./victory-march-route.js";
import {forbiddenPawnTurn,isMarchLockExchangeWitness,marchConfinementViolation} from "../victory-march-confinement.js";
import {SparseGame} from "../../chess/game.js";
import {marchLockSideClosed} from "./victory-march-lock.js";
import {whitePieceAttackersAfter} from "../../strategy/white/white-mainline-continuation.js";
import {piecesInBounds} from "../../chess/position-store.js";
import {pieceHistoryTrail,preparePieceHistoryForDecision} from "../../chess/piece-origins.js";
import {activeMarchHalt,lockFlankProgress,lockFlankRange,locksByDistance,locksInRange,locksNear,marchDestination,marchLockCapture} from "./victory-march-destination.js";
import {transitionWindow} from "./transition-goals.js";

const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const kingSteps=directions,knightSteps=[[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]];
const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));

// A two-bend approach or a clearance is useful only if both remaining
// legs work on the changed board. Check the actual Black reply afresh.
export async function verifiedApproach(game,first,continuation,acceptOn,isCurrent,lookup) {
  const probe=new SparseGame(game.store);
  probe.restore(game);
  const advance=pieceHistoryTrail(game.history,lookup);
  let step=first.move;
  for(const {to,captured=null,from} of continuation){
    probe.applySparseMove(step.from,step.to,step.piece,step.captured);
    const next=advance(step);
    probe.history=next.history;
    step={from:from??step.to,to,piece:"queensW",captured};
    if(!isCurrent()||await probe.pieceAt(...to)!==captured||
        !await probe.validatePattern(step.piece,step.from,to,captured)||
        (await whitePieceAttackersAfter(probe,step)).length||
        !await acceptOn(probe,step,{travelling:true,inTransition:true,lookup:next.lookup}))return false;
  }
  return isCurrent();
}

// The first roof opening can be interrupted by a register capture in a
// different wall. The new band may then be above the *back* of a gate.
// Look for a free file on the outside of either flank. The intermediate
// ranks can be arbitrarily far apart; never expand the intervening strip.
export async function descendFromRoof(game,actors,lock,width,{ready,inside,acceptOn,isCurrent,checkpoint,lookup}){
  const [x,y]=lock, rank=y+4;
  for(const side of [-1,1]){
    const target=[x+4+side,rank];
    if(await game.pieceAt(...target)!=="pawnsB")continue;
    for(let n=1;n<=width;n++){
      if(checkpoint)await checkpoint();
      if(!isCurrent())return null;
      const file=target[0]+side*n,foot=[file,rank];
      // An occupied square cuts off every more distant horizontal approach.
      if(await game.pieceAt(...foot))break;
      if(!inside(game.store,foot))continue;
      for(const from of actors){
        const run=Math.abs(from[0]-file);
        if(!run||from[1]<=rank)continue;
        for(const row of [from[1],from[1]-run]){
          const top=[file,row];
          if(row<=rank||!inside(game.store,top)||await game.pieceAt(...top)||
              !await game.validatePattern("queensW",from,top,null)||
              !await game.validatePattern("queensW",top,foot,null))continue;
          const first=await ready(from,{to:top,stage:"bishop-lock",
            reason:"Move to a clear file below the roof to approach the bishop lock from the side."});
          if(first && await verifiedApproach(game,first,[{to:foot},{to:target,captured:"pawnsB"}],acceptOn,isCurrent,lookup))return first;
        }
      }
    }
  }
  return null;
}

// The last release may be outside an already breached roof. On a kingless
// machine, an earlier visitor inside can still take an original lock pawn,
// including one that has changed squares since the roof opened.
export async function finishReachableLock(game,march,{accept,inside,isCurrent}) {
  for(const from of marchTravellingSquares(game,march)){
    if(!isCurrent())return null;
    if(!inside(game.store,from))continue;
    for(const ray of await game.slidingRayLimits(from,"queensW",{captureType:"pawnsB"})){
      if(!ray.capture)continue;
      const move={from,to:ray.blockerSquare,piece:"queensW",captured:"pawnsB"};
      if(!marchLockCapture(game,move) || (await whitePieceAttackersAfter(game,move)).length)continue;
      if(await accept(move,{travelling:true,inTransition:true}))return {ok:true,move,stage:"bishop-lock",travelling:true,
        reason:"Capture an original bishop-lock pawn with the queen already inside the transition area."};
    }
  }
  return null;
}

// A later band can still be cut off after a visitor clears an open lock.
// Follow the physical visitor through her previous landings so she can
// finish the checked route. A replacement on her square has its own history.
function* visitedLockFlanks(game,actors,locks,followVisits,start){
  const flank=at=>locksNear(locks,[at],4).find(([,y])=>at[1]===y+4);
  for(const actor of actors){
    const lock=flank(actor);
    if(lock)yield {actor,opened:lock,previous:false};
  }
  if(!followVisits)return;
  for(const actor of actors){
    let at=actor;
    const seen=new Set([flank(actor)]);
    // No original non-state queen moved before the first activation.
    for(let i=game.history.length-1;i>=start;i--){
      const move=game.history[i];
      if(move.to?.[0]!==at[0]||move.to?.[1]!==at[1])continue;
      if(move.piece!=="queensW"||!move.from||move.deploy)break;
      at=move.from;
      const lock=flank(at);
      if(lock&&!seen.has(lock)){seen.add(lock);yield {actor,opened:lock,previous:true};}
    }
  }
}

// A capture elsewhere can activate a new wall while an earlier traveller
// occupies the only open flank of a lock. Once the new band has exhausted
// its exits, let that traveller clear the passage toward HALT. As soon as
// she leaves the opening, the latest band can use the passage again.
export async function resumeOpenedLock(game,march,{accept,acceptOn,inside,isCurrent,invariants,checkpoint,layout,lookup},followVisits=false){
  const halt=activeMarchHalt(game.store,march);
  if(!halt)return null;
  const {locks}=marchDestination(game.store),file=halt[0]+22;
  // Some native queens first departed by taking a gate bishop. Such a
  // physical traveller need never have crossed a recorded floor opening.
  const tracked=marchTravellingSquares(game,march),known=new Set(tracked.map(at=>at.join()));
  const actors=[...tracked];
  if(followVisits)for(const [square,piece] of game.dynamic){
    if(piece==="queensW"&&!known.has(square))actors.push(square.split(",").map(Number));
  }
  const ready=async(from,goal,via)=>{
    const to=via??goal.to,captured=await game.pieceAt(...to),move={from,to,piece:"queensW",captured};
    if(captured?.endsWith("W")||!await game.validatePattern(move.piece,from,to,captured)||(await whitePieceAttackersAfter(game,move)).length||
        !await accept(move,{travelling:true,inTransition:true}))return null;
    return {ok:true,move,stage:goal.stage,reason:goal.reason,travelling:true,inTransition:true};
  };
  const first=march.activations?.[0]?.ply??0,visitors=new Map();
  const origin=lookup?.matches(game.history)?(at,piece)=>lookup.originAt(at,piece):undefined;
  for(const {actor,opened,previous} of visitedLockFlanks(game,actors,locks,followVisits,first)){
    if(!isCurrent())return null;
    const finalPort=layout && !layout.clock && opened[0]+4===file &&
      lockFlankProgress(game,opened,march.activations[0].ply).contact>=0;
    const closed=!finalPort&&await marchLockSideClosed(game,opened,false);
    if(closed&&(previous||Math.abs(actor[0]-opened[0]-4)!==1))continue;
    // A queen can have passed thousands of locks. Eligibility belongs to
    // the same physical visitor for every one of them on this board.
    let visitor=visitors.get(actor);
    if(visitor===null)continue;
    if(!visitor){
      if(!known.has(actor.join())&&!march.activations.some(band=>nativeMarchQueen(game,band,actor,undefined,origin))){
        visitors.set(actor,null);continue;
      }
      // An interruption between the two flank captures leaves the visitor
      // herself blocking the route to the second pawn.
      if(closed){
        const to=[opened[0]+4+(opened[0]+4-actor[0]),actor[1]];
        const take=await ready(actor,{to,stage:"bishop-lock",reason:"Finish clearing the interrupted lock’s other flank."});
        if(take)return take;
        continue;
      }
      // Both flanks lie one file from the center of the lock.
      const {span}=transitionWindow(game.store.templates[march.part[1]]);
      visitor={near:locksNear(locks,[actor],span+1),pawns:new Map(),tried:new Set()};
      visitors.set(actor,visitor);
    }
    const remaining=visitor.near
      .filter(([x])=>Math.abs(x+4-file)<Math.abs(opened[0]+4-file))
      .sort((a,b)=>Math.abs(a[0]-opened[0])-Math.abs(b[0]-opened[0]));
    // At the last lock there is no closer lock to target. A surviving
    // visitor can resume through the open port directly into clockless HALT.
    const goals=finalPort?layout.goals.filter(g=>g.stage==="halt"||g.stage==="halt-lock"):[];
    for(const lock of remaining){
      let targets=visitor.pawns.get(lock);
      if(!targets){
        const [x,y]=lock;
        targets=[];
        for(const dx of [3,5]){
          const to=[x+dx,y+4];
          if(await game.pieceAt(...to)==="pawnsB")targets.push({to,lockFile:x,stage:"bishop-lock",reason:"Clear the opened lock and reach the next lock toward HALT."});
        }
        visitor.pawns.set(lock,targets);
      }
      goals.push(...targets);
    }
    if(!goals.length)continue;
    if(previous&&!finalPort){
      // A long approach can have thousands of earlier openings. The
      // remaining targets are nested by distance to HALT. On one side,
      // an equal count therefore gives the same targets in the same order.
      // Only a new extreme rank between here and the nearest target can
      // change a staggered search box for it or any more distant target.
      const x=opened[0],near=goals[0].lockFile;
      const ranks=lockFlankRange(locks,Math.min(x,near)+5,Math.max(x,near)+3);
      const low=Math.min(actor[1],...ranks),high=Math.max(actor[1],...ranks);
      const signature=[x<near,goals.length,low,high].join();
      if(visitor.tried.has(signature))continue;
      visitor.tried.add(signature);
    }
    const active={actors:[actor],visitor:actor,strip:{},owns:p=>p[0]===actor[0]&&p[1]===actor[1]};
    const search=targets=>checkedTransitionPath(game,march,active,targets,ready,isCurrent,inside,invariants,checkpoint,acceptOn,false,lookup);
    const alreadyTried=followVisits&&!previous&&known.has(actor.join());
    let result=alreadyTried?null:await search(goals);
    if(followVisits&&!result&&isCurrent()){
      // Two locks on the same rank can have a raised lock between them.
      // The short strip along their shared rank omits its open passage.
      const staggered=[];
      for(const goal of goals.filter(g=>g.lockFile!==undefined)){
        const low=Math.min(opened[0],goal.lockFile),high=Math.max(opened[0],goal.lockFile);
        const ranks=lockFlankRange(locks,low+5,high+3);
        if(ranks.length && (ranks[0]<Math.min(actor[1],goal.to[1])||ranks[1]>Math.max(actor[1],goal.to[1])))
          staggered.push({...goal,flankRanks:ranks});
      }
      result=await search(staggered);
    }
    if(result||!isCurrent())return result;
  }
  return null;
}

// Before bringing three queens into a pipe, check the square where the
// lead queen would challenge its pawn. The original lock pawn can be an
// intended attacker here. Once the three queens have actually assembled,
// choosePipeAssault checks the exact Black capture and surviving recapturer.
async function availableLockEntrance(game,at,isCurrent){
  const existing=await game.pieceAt(...at);
  if(existing)return existing==="queensW";
  const probe=new SparseGame(game.store);
  probe.restore(game);
  probe.dynamic.set(at.join(),"queensW");
  const bad=await marchConfinementViolation(probe,[at],game.history,isCurrent);
  return !bad || isMarchLockExchangeWitness(bad);
}

// A guardian recapture can activate the upper wall just as a visiting
// queen reaches the pipe. She may have entered directly on a diagonal,
// without using a wall vacancy. Move her aside only for a native queen
// of the new band with a checked route down the now open file.
async function clearLockFile(game,march,active,lock,ready,acceptOn,isCurrent,lookup){
  const file=lock[0]+4,target=[file,lock[1]+14];
  for(let y=target[1]+1;y<march.part[3]+15;y++){
    const at=[file,y];
    if(game.dynamic.get(at.join())!=="queensW")continue;
    if(!march.activations.slice(0,-1).some(b=>nativeMarchQueen(game,b,at)))continue;
    if(await game.pieceAt(...target)||!await marchLockSideClosed(game,lock,true)||
        !await availableLockEntrance(game,[file,lock[1]+12],isCurrent))return null;
    for(const from of active.actors){
      if(!active.owns(from,game.history,march.sector,lookup)||
          !await game.validatePattern("queensW",from,at,null))continue;
      for(const [dx,dy] of directions){
        if(!isCurrent())return null;
        if(!dx)continue;
        const to=[file+dx,y+dy];
        if(await game.pieceAt(...to))continue;
        const first=await ready(at,{to,stage:"clear-travel-path",
          reason:"Move the earlier visitor aside so a queen of the active wall can enter the lock file."});
        if(first&&await verifiedApproach(game,first,[{from,to:at},{to:target}],acceptOn,isCurrent,lookup))return first;
      }
    }
  }
  return null;
}

// A single geometrical bend does not suffice to get around the stepped clock
// gate, or across adjacent transition pipes with locks at different heights.
// Search open queen rays backwards from the *physical* flank pawn. Occupied
// original wall queens reached by this search are valid starting actors too:
// an older queen in the pipe need not be the only queen that can use the hole.
async function nextLock(game,locks,from,halt,isCurrent,radius){
  const direction=halt?Math.sign(halt[0]+22-from[0]):0;
  const ahead=locksByDistance(locks,from[0],from[0]-(direction>0?4:radius),from[0]+(direction<0?4:radius));
  for(const lock of ahead){
    if(!isCurrent())return null;
    if(await game.pieceAt(lock[0]+3,lock[1]+4)==="pawnsB"||await game.pieceAt(lock[0]+5,lock[1]+4)==="pawnsB")return lock;
  }
}

// Two staggered locks can require a horizontal step on each side of the
// change of rank. A one-bend route in the opposite direction may lead all
// the way to the end of the machine. Try the nearer forward passage first.
export async function forwardLockPath(game,march,from,{locks,halt},ready,isCurrent,inside,invariants,checkpoint,acceptOn,lookup){
  if(!locksInRange(locks,from[0]-1,from[0]+1).some(([,y])=>from[1]===y+4))return null;
  const {span}=transitionWindow(game.store.templates[march.part[1]]);
  const lock=await nextLock(game,locks,from,halt,isCurrent,span+1);
  if(!lock||Math.abs(lock[0]+4-halt[0]-22)>=Math.abs(from[0]-halt[0]-22))return null;
  const targets=[];
  for(const x of [3,5]){
    const to=[lock[0]+x,lock[1]+4];
    if(await game.pieceAt(...to)==="pawnsB")targets.push({to,stage:"bishop-lock",reason:"Change ranks and continue toward the HALT lock."});
  }
  const narrow=await staggeredApproach(game,march,from,lock,targets,ready,isCurrent,inside,acceptOn,lookup);
  if(narrow||!isCurrent())return narrow;
  const active={actors:[from],owns:p=>p[0]===from[0]&&p[1]===from[1]};
  return checkedTransitionPath(game,march,active,targets,ready,isCurrent,inside,invariants,checkpoint,acceptOn,false,lookup);
}

async function staggeredApproach(game,march,from,lock,targets,ready,isCurrent,inside,acceptOn,lookup){
  // When the next lock is lower, step diagonally over the shoulder of
  // this one and descend to the next flank rank. Test this narrow family
  // of paths before allocating the whole rectangle between the locks.
  const {margin,reach}=transitionWindow(game.store.templates[march.part[1]]);
  const dx=Math.sign(lock[0]+4-from[0]),drop=from[1]-lock[1]-4;
  if(drop>0 && dx)for(const goal of targets){
    if(distance(from,goal.to)>reach)continue;
    for(let rise=1;rise<=margin && isCurrent();rise++){
      const top=[from[0]+dx*rise,from[1]+rise];
      const bend=[top[0]+dx*(drop+rise),goal.to[1]];
      if(dx*(goal.to[0]-bend[0])<=0)break;
      if(!inside(game.store,top)||!inside(game.store,bend)||!inside(game.store,goal.to)||
          await game.pieceAt(...bend)||!await game.validatePattern("queensW",bend,goal.to,"pawnsB"))continue;
      const first=await ready(from,goal,top);
      if(first && await verifiedApproach(game,first,[{to:bend},{to:goal.to,captured:"pawnsB"}],acceptOn,isCurrent,lookup))return first;
    }
  }
  return null;
}

export async function transitionDetour(game,march,active,layout,ready,isCurrent,inside,accept,invariants,checkpoint,acceptOn,fallbackGoals=null,lookup) {
  const store=game.store,t=store.templates[march.part[1]];
  const haltSource=t.source==="state_caps/halt_state_top.txt";

  const targets=[];
  if(haltSource && layout.halt)for(const origin of store.manifest.kings?.black??[]){
    if(origin[0]<march.part[2] || origin[0]>=march.part[2]+t.width)continue;
    let at=origin;
    for(const m of game.history)if(m.piece==="kingsB"&&m.from?.join()===at.join())at=m.to;
    targets.push({to:at,stage:"halt",reason:"Enter the actual Black king’s chamber and approach his current square."});
  }
  const {locks=[],halt}=layout;
  const adjacent=new Set();
  // A goal selected by one actor can also be reached by another. Keep
  // every lock within a search strip of any actor, including its nearer
  // flank, and all closer locks so the distance ordering is unchanged.
  let left=Infinity,right=-Infinity;
  for(const [x] of active.actors){left=Math.min(left,x);right=Math.max(right,x);}
  const radius=transitionWindow(t).span+1+(right-left);
  if(!fallbackGoals)for(const from of active.actors) {
    const lock=await nextLock(game,locks,from,halt,isCurrent,radius);
    if(lock)adjacent.add(lock);
  }
  for(const lock of adjacent)for(const x of [3,5]){
    const to=[lock[0]+x,lock[1]+4];
    if(await game.pieceAt(...to)==="pawnsB")targets.push({to,stage:"bishop-lock",reason:"Round the transition wall to the exposed pawn on the side of the bishop lock."});
  }
  if(!fallbackGoals && halt && !haltSource && active.actors.length===1 && adjacent.size && targets.length){
    const [from]=active.actors,[lock]=adjacent;
    if(Math.abs(lock[0]+4-halt[0]-22)<Math.abs(from[0]-halt[0]-22) &&
        locksInRange(locks,from[0]-1,from[0]+1).some(([,y])=>from[1]===y+4)){
      const narrow=await staggeredApproach(game,march,from,lock,targets,ready,isCurrent,inside,acceptOn,lookup);
      if(narrow||!isCurrent())return narrow;
    }
  }
  const sourceLock=locksInRange(locks,march.part[2]+4).find(([,y])=>y>=march.part[3]+t.height-1 && y<=march.part[3]+t.height+4);
  if(sourceLock && t.source.startsWith("transitions/fifty_move_rule_gate") && await marchLockSideClosed(game,sourceLock,false) &&
      await availableLockEntrance(game,[sourceLock[0]+4,sourceLock[1]+4],isCurrent)){
    const [x,y]=sourceLock, file=x+4;
    const queued=active.actors.filter(at=>at[0]===file&&at[1]<y+4&&at[1]>=march.part[3]+t.height-8);
    if(queued.length<3)for(const off of [2,0,-1,-2,-3]){
      const to=[file,y+off];
      if(!await game.pieceAt(...to))targets.push({to,stage:"assemble-lock",queued,reason:"Bring another native queen up the transition pipe to support the bishop-lock assault."});
    }
  }
  // Entrance and exit pipes meet the top of their lock. A queen arriving
  // through an interior floor can be on this file with both flanks sealed.
  if(/^transitions\/transition_(?:entrance|exit)/.test(t.source)) {
    const lock=locksInRange(locks,march.part[2]+22).find(([,y])=>y+18===march.part[3]);
    const onFile=lock&&active.actors.some(p=>p[0]===lock[0]+4 && p[1]>lock[1]+12 && p[1]<march.part[3]+15);
    if(lock&&!onFile&&!fallbackGoals&&march.activations?.length>1){
      const clearance=await clearLockFile(game,march,active,lock,ready,acceptOn,isCurrent,lookup);
      if(clearance)return clearance;
    }
    if(onFile && await marchLockSideClosed(game,lock,true) &&
        await availableLockEntrance(game,[lock[0]+4,lock[1]+12],isCurrent)){
      const [ox,oy]=lock,file=ox+4;
      const queued=active.actors.filter(p=>p[0]===file && p[1]>=oy+14 && p[1]<=oy+20);
      if(queued.length<3)for(const off of [20,18,16,14]){
        const to=[file,oy+off];
        if(!await game.pieceAt(...to))targets.unshift({to,stage:"assemble-lock",queued,
          reason:"Bring another queen down the transition pipe to open the top of the bishop lock."});
      }
    }
  }
  if(t.source.startsWith("transitions/fifty_move_rule_gate") || t.source.includes("transition_entrance") || t.source==="transitions/crossing.txt"){
    const ox=march.part[2],oy=march.part[3],known=t.pieceMap;
    const live=game.history.slice(march.ply+1),cover=new Map();
    for(const [x,y,p] of t.pieces){
      if(p!=="pawnsB"||known.get([x,y-1].join())!=="pawnsW" || known.get([x,y-2].join())!=="rooksW" ||
        known.get([x,y-3].join())!=="queensW" || marchWallSector(t,[x,y-3])===march.sector)continue;
      const to=[ox+x,oy+y];
      if(live.some(m=>m.piece==="queensW"&&m.captured==="pawnsB"&&m.to.join()===to.join())){
        const continuation=await activateMarchWall(game,march.part,to,active.actors,{isCurrent,accept,inTransition:true});
        if(continuation)return continuation;
      }
      if(await game.pieceAt(...to)!=="pawnsB")continue;
      targets.push({to,stage:"breach-gate",reason:"Free a neighbouring queen band that faces the outside of this transition component."});
      // A sloping pawn stack can protect a gate's foot. Attack the
      // undefended end first and re-evaluate the surviving foot next turn.
      const stack=[to];
      for(let i=0;i<stack.length;i++)for(const dx of [-1,1]){
        const p=[stack[i][0]+dx,stack[i][1]+1],id=p.join();
        if(cover.has(id)||await game.pieceAt(...p)!=="pawnsB")continue;
        cover.set(id,p);stack.push(p);
      }
    }
    for(const to of cover.values())targets.push({to,stage:"breach-gate",reason:"Remove a pawn guarding the next transition wall's foot."});
  }
  if(fallbackGoals)return checkedTransitionPath(game,march,active,fallbackGoals,ready,isCurrent,inside,invariants,checkpoint,acceptOn,true,lookup);
  // An intervening diagonal can enclose the band on its HALT-facing side.
  // A lock in the opposite direction may give the first physical way out.
  const other=locksNear(locks,active.actors,400).filter(lock=>!adjacent.has(lock))
    .map(lock=>({lock,distance:Math.min(...active.actors.map(p=>distance(p,[lock[0]+4,lock[1]+4])))}))
    .filter(item=>item.distance<=400).sort((a,b)=>a.distance-b.distance);
  for(const {lock} of other)for(const x of [3,5]){
    const to=[lock[0]+x,lock[1]+4];
    if(await game.pieceAt(...to)==="pawnsB")targets.push({to,stage:"bishop-lock",reason:"Take an accessible flank pawn to leave this transition passage."});
  }
  return checkedTransitionPath(game,march,active,targets,ready,isCurrent,inside,invariants,checkpoint,acceptOn,true,lookup);
}

function* transitionSearchBoxes(template,part,actors,targets,includeSource){
  const {margin,reach}=transitionWindow(template);
  const cells=box=>(box.maxX-box.minX+1)*(box.maxY-box.minY+1);
  const boxFor=(root,target)=>({
    minX:Math.min(root[0],target[0])-margin,maxX:Math.max(root[0],target[0])+margin,
    minY:Math.min(root[1],target[1])-margin,maxY:Math.max(root[1],target[1])+margin
  });
  const merge=(a,b)=>({minX:Math.min(a.minX,b.minX),maxX:Math.max(a.maxX,b.maxX),
    minY:Math.min(a.minY,b.minY),maxY:Math.max(a.maxY,b.maxY)});
  const component={minX:part[2]-1,maxX:part[2]+template.width,minY:part[3]-1,maxY:part[3]+template.height};
  const sourceBox=(box,limit)=>{
    if(!includeSource||!template.source.startsWith("transitions/"))return box;
    const expanded=merge(box,component);
    return cells(expanded)<=limit?expanded:box;
  };
  // Try the ordinary local search first. Queens far above a bishop lock
  // on a tall machine can still reach it through a narrow passage. Search
  // each such strip separately so perpendicular strips never allocate a
  // board spanning the distant origins in both dimensions.
  for(const goal of targets){
    let nearby=null;
    const strips=[];
    for(const root of actors){
      const box=boxFor(root,goal.to);
      if(goal.flankRanks){
        for(const y of goal.flankRanks){
          box.minY=Math.min(box.minY,y-margin);
          box.maxY=Math.max(box.maxY,y+margin);
        }
        if(cells(box)>reach*reach)continue;
      }
      if(distance(root,goal.to)<=reach)nearby=nearby?merge(nearby,box):box;
      else if(cells(box)<=reach*reach)strips.push(box);
    }
    if(nearby)yield {goal,bounds:sourceBox(nearby,(2*(reach+margin)+1)**2)};
    const tested=[];
    for(const strip of strips.sort((a,b)=>cells(b)-cells(a))){
      const bounds=sourceBox(strip,reach*reach);
      if(tested.some(p=>p.minX<=bounds.minX && p.maxX>=bounds.maxX && p.minY<=bounds.minY && p.maxY>=bounds.maxY))continue;
      tested.push(bounds);
      yield {goal,bounds};
    }
  }
}

// A closed band can face dozens of pawns across the same sealed passage.
// Flood the union of the bounded search rectangles once. Every intermediate
// square on a queen route must be empty and connected to its source by
// eight-neighbour steps. A queen can cross an attacked square but cannot
// turn there. Attacks from the whole union count, including sliders
// outside the smaller rectangles. Before the final capture nothing
// can remove a defender or interpose a new blocker. Leaving the queen
// in place can only underestimate those attacks. The ordered search still
// verifies every leg, including captures, on its own original rectangle.
async function connectedGoals(game,march,active,boxes,isCurrent,checkpoint,lookup,inside,whole=false){
  if(boxes.length<2)return null;
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,work=0;
  for(const {bounds:b} of boxes){
    minX=Math.min(minX,b.minX);minY=Math.min(minY,b.minY);
    maxX=Math.max(maxX,b.maxX);maxY=Math.max(maxY,b.maxY);
    work+=(b.maxX-b.minX+1)*(b.maxY-b.minY+1);
  }
  // A pawn one file outside a rectangle can close its only turning
  // square. Include both ranks of knight attacks too, then confine
  // the flood to the original search area.
  minX-=2;minY-=2;maxX+=2;maxY+=2;
  if(![minX,minY,maxX,maxY].every(Number.isSafeInteger))return null;
  // The staggered retry adds intermediate ranks to some of the first
  // visitor's rectangles. When they still lie inside the original flood,
  // that same queen cannot reach any of its disconnected targets.
  const prior=active.strip?.flood;
  if(prior && prior.game===game && prior.version===game.positionVersion &&
      minX>=prior.minX && maxX<=prior.maxX && minY>=prior.minY && maxY<=prior.maxY)
    return prior.apply(boxes);
  // Only a named visitor is the sole possible starting queen. Check
  // whether she is sealed in locally before loading a long open strip.
  const left=minX,right=maxX;
  if(active.visitor&&!whole&&work>400000){
    const radius=transitionWindow(game.store.templates[march.part[1]]).reach+2;
    // Reserve the extra edge check for large searches over long strips.
    if(maxX-minX>4*radius){
      minX=Math.max(minX,active.visitor[0]-radius);
      maxX=Math.min(maxX,active.visitor[0]+radius);
    }
  }
  const width=maxX-minX+3,size=width*(maxY-minY+3);
  // Separate distant corridors without losing the shared check within
  // either one. Group by centre along the longer axis. The ordered search
  // below still visits the original rectangles in their original order.
  if(size>400000){
    const center=width>maxY-minY?b=>b.minX+b.maxX:b=>b.minY+b.maxY;
    const sorted=boxes.toSorted((a,b)=>center(a.bounds)-center(b.bounds)),mid=Math.floor(boxes.length/2);
    await connectedGoals(game,march,active,sorted.slice(0,mid),isCurrent,checkpoint,lookup,inside,whole);
    if(isCurrent())await connectedGoals(game,march,active,sorted.slice(mid),isCurrent,checkpoint,lookup,inside,whole);
    return;
  }
  if(work<size*2||work<8000)return null;
  const {pieces,truncated}=await piecesInBounds(game.store,{minX,minY,maxX,maxY},game.removed,game.dynamic,size);
  if(truncated||!isCurrent())return null;
  const index=(x,y)=>(y-minY+1)*width+(x-minX+1);
  const walls=new Uint8Array(size),seen=new Uint8Array(size),queue=new Int32Array(size);
  walls.fill(1,0,width);walls.fill(1,size-width);
  for(let i=width;i<size-width;i+=width)walls[i]=walls[i+width-1]=1;
  // Actors can include queens from an older band. The backward search
  // only admits those on a direct assembly file. Elsewhere start the
  // flood from the same original owners the route can actually move.
  const assembly=boxes.some(({goal})=>goal.stage==="assemble-lock");
  let end=0;
  for(const [x,y,p] of pieces){
    const k=index(x,y);
    walls[k]=1;
    if(p==="queensW"&&!seen[k]&&x>=minX+2&&y>=minY+2&&x<=maxX-2&&y<=maxY-2&&
       (assembly&&active.actors.some(at=>at[0]===x&&at[1]===y)||
        active.owns([x,y],game.history,march.sector,lookup))){
      queue[end++]=k;seen[k]=1;
    }
  }
  for(const [x,y,p] of pieces){
    if(!p.endsWith("B"))continue;
    const k=index(x,y);
    if(p==="pawnsB"){
      walls[k-width-1] ||= 2;
      walls[k-width+1] ||= 2;
      continue;
    }
    if(p==="knightsB"){
      for(const [dx,dy] of knightSteps)if(x+dx>=minX&&x+dx<=maxX&&y+dy>=minY&&y+dy<=maxY)
        walls[k+dx+width*dy] ||= 2;
      continue;
    }
    const first=p==="bishopsB"?4:0,last=p==="rooksB"?4:8;
    for(let i=first;i<last;i++){
      const step=directions[i][0]+directions[i][1]*width;
      for(let j=k+step;walls[j]!==1;j+=step){
        walls[j]=2;
        if(p==="kingsB")break;
      }
    }
  }
  walls.fill(1,0,3*width);walls.fill(1,size-3*width);
  for(let i=3*width;i<size-3*width;i+=width)walls[i+2]=walls[i+width-3]=1;
  const steps=[1,-1,width,-width,width+1,width-1,1-width,-width-1];
  // A queen leaving a lock can have only one open ray, with its first
  // safe landings already visited. Separate one such ray from the other
  // starts. Assembly can reuse a square and a visitor can reuse the flood.
  const coord=k=>[minX+(k%width-1),minY+(Math.floor(k/width)-1)];
  let root=-1,ray,pivot;
  if(!assembly&&!active.strip&&active.revisits){
    find:for(let i=0;i<end;i++)for(const d of steps){
      let last=0;
      for(let k=queue[i]+d;walls[k]!==1;k+=d){
        if(walls[k])continue;
        if(!active.revisits(coord(queue[i]),coord(k)))break;
        last=k;
      }
      if(last&&inside(game.store,coord(last))){root=i;ray=d;pivot=last;break find;}
    }
  }
  async function walk(begin){
    for(let i=begin;i<end;i++){
      if(!(i%8192)&&checkpoint){await checkpoint();if(!isCurrent())return;}
      for(let j=0;j<steps.length;j++){
        const d=steps[j];
        if(i===root&&d===ray)continue;
        let k=queue[i]+d;
        while(walls[k]===2){seen[k]=1;k+=d;}
        if(seen[k])continue;
        seen[k]=1;
        if(!walls[k])queue[end++]=k;
      }
    }
  }
  await walk(0);
  if(!isCurrent())return null;
  if(root>=0&&!seen[pivot]){
    // Keep every direct goal. A longer first move must pass the last
    // visited landing. In queenStarts, reaching that pivot in the same or
    // an earlier layer stops the ray back to the queen. So no later bend
    // can see the pivot. Still allow travel *through* those squares.
    function extend(start,d,past=0){
      for(let k=start+d;;k+=d){
        if(!past&&!walls[k]&&!seen[k])queue[end++]=k;
        if(k===past)past=0;
        seen[k]=1;
        if(walls[k]===1)break;
      }
    }
    const begin=end;
    extend(queue[root],ray,pivot);
    const turns=[];
    for(const d of steps)for(let k=pivot+d;walls[k]!==1&&inside(game.store,coord(k));k+=d){
      if(!walls[k]&&(Math.abs(d)===1||Math.abs(d)===width))turns.push([k,d]);
      walls[k]=2;
    }
    walls[pivot]=2;
    const first=end;
    for(let i=begin;i<first;i++)for(const d of steps)if(Math.abs(d)!==Math.abs(ray))extend(queue[i],d);
    // Beyond one more move, the same argument applies to two-step paths
    // from the pivot. Only use outward turns, so their intermediate square
    // is in every search rectangle containing the two endpoints.
    for(const [turn,d] of turns){
      const cross=Math.abs(d)===1?width:1;
      for(const bend of [cross,-cross,d+cross,d-cross])
        for(let k=turn+bend;walls[k]!==1&&inside(game.store,coord(k));k+=bend)walls[k]=2;
    }
    await walk(first);
    if(!isCurrent())return null;
  }
  // The flood marks the border even on a ray through attacked squares.
  // If it touches either artificial edge, repeat with the original bounds.
  if(left<minX||maxX<right)for(let y=minY;y<=maxY;y++){
    if(left<minX&&seen[index(minX+1,y)] || maxX<right&&seen[index(maxX-1,y)])
      return connectedGoals(game,march,active,boxes,isCurrent,checkpoint,lookup,inside,true);
  }
  // Reuse occupancy only for rectangles completely inside this strip.
  function apply(rectangles){
    for(const box of rectangles){
      const {bounds:b,goal:{to:[x,y]}}=box;
      if(x<minX||x>maxX||!seen[index(x,y)])box.blocked=true;
      else if(b.minX>=minX&&b.maxX<=maxX)
        box.pieces=()=>pieces.filter(([x,y])=>x>=b.minX&&x<=b.maxX&&y>=b.minY&&y<=b.maxY);
    }
  }
  if(active.strip)active.strip.flood={game,version:game.positionVersion,minX,minY,maxX,maxY,apply};
  apply(boxes);
}

// Return candidate queens in breadth-first order. Only a queen or a
// checkpoint needs to leave the search for an asynchronous check.
const occupied=1,whiteQueen=2,blackPawn=3,blackKing=4;
function* queenStarts(board,danger,width,goalId,queue,parents,inside,checkpoint){
  const region=new Uint8Array(board.length);
  const rays=directions.map(([dx,dy])=>dx+dy*width);
  region.fill(2,0,width);region.fill(2,board.length-width);
  for(let i=width;i<board.length-width;i+=width)region[i]=region[i+width-1]=2;
  // Store one-based parent indices into the queue. An earlier layer can
  // already reach everything farther down a ray. A parent in the current
  // layer can tie this route, so keep looking past its child.
  let end=1,layer=0,nextLayer=1;queue[0]=goalId;
  parents[goalId]=-1;
  for(let i=0;i<end;i++){
    if(!(i%128) && checkpoint)yield null;
    if(i===nextLayer){layer=i;nextLayer=end;}
    const step=queue[i];
    for(let j=0;j<rays.length;j++){
      const ray=rays[j];
      for(let k=step+ray;;k+=ray){
        if(!region[k])region[k]=inside(k)?1:2;
        if(region[k]===2)break;
        if(board[k]){
          if(board[k]===whiteQueen)yield [k,step];
          break;
        }
        if(parents[k] && parents[k]<=layer)break;
        if(!parents[k]&&!danger[k]){parents[k]=i+1;queue[end++]=k;}
      }
    }
  }
}

// All landed squares and the full continuation are checked on the sparse
// board. A caller may restrict the permitted region and the actual queen.
export async function checkedTransitionPath(game,march,active,targets,ready,isCurrent,inside,invariants,checkpoint,acceptOn,includeSource=true,lookup) {
  const store=game.store,t=store.templates[march.part[1]];
  if(lookup&&!lookup.matches(game.history))lookup=undefined;
  const boxes=[...transitionSearchBoxes(t,march.part,active.actors,targets,includeSource)];
  await connectedGoals(game,march,active,boxes,isCurrent,checkpoint,lookup,inside);
  const threatened=new Map();
  for(const {goal,bounds,blocked,pieces:crop} of boxes){
    if(!isCurrent())return null;
    if(blocked)continue;
    if(goal.stage!=="halt" && await invariants.staticCaptureRestriction(goal.to))continue;
    const [gx,gy]=goal.to;
    // A one-cell rim stops every queen ray, including at a corner. Walk
    // by integer offsets and materialize coordinates only for new squares
    // and actual actors. Keep the direction and breadth-first tie order.
    const width=bounds.maxX-bounds.minX+3,height=bounds.maxY-bounds.minY+3;
    const index=(x,y)=>(y-bounds.minY+1)*width+(x-bounds.minX+1);
    const inBounds=(x,y)=>x>=bounds.minX && x<=bounds.maxX && y>=bounds.minY && y<=bounds.maxY;
    const pos=i=>[bounds.minX+(i%width-1),bounds.minY+(Math.floor(i/width)-1)];
    // All other pieces simply block a ray. Retain the three identities
    // needed for starts, new pawn attacks and terminal captures.
    const board=new Uint8Array(width*height),danger=new Uint8Array(board.length);
    const {pieces,truncated}=crop?{pieces:crop()}
      :await piecesInBounds(store,bounds,game.removed,game.dynamic,(width-2)*(height-2));
    if(truncated)continue;
    for(const [x,y,p] of pieces)board[index(x,y)]=p==="queensW"?whiteQueen:p==="pawnsB"?blackPawn:p==="kingsB"?blackKing:occupied;
    for(const [x,y,p] of pieces){
      if(!p.endsWith("B") || x===gx && y===gy)continue;
      let steps,slider=false;
      if(p==="pawnsB")steps=[[-1,-1],[1,-1]];
      else if(p==="knightsB")steps=knightSteps;
      else if(p==="kingsB")steps=kingSteps;
      else {steps=p==="bishopsB"?directions.slice(4):p==="rooksB"?directions.slice(0,4):directions;slider=true;}
      for(const [dx,dy] of steps)for(let u=x+dx,v=y+dy;inBounds(u,v);u+=dx,v+=dy){
        const k=index(u,v);danger[k]=1;
        if(!slider||board[k])break;
      }
    }
    const goalId=index(gx,gy);
    if(danger[goalId] && goal.stage!=="halt")continue;
    const queue=new Int32Array(board.length),parents=new Int32Array(board.length);
    const parent=k=>queue[parents[k]-1];
    async function safeBends(start,next) {
      // Only the last step can capture. On every intermediate landing the
      // board differs from the original solely at the queen's source and
      // destination. Several search rectangles often propose the same
      // unsafe bend, including attacks from outside the cropped rectangle.
      // Check those landings once before simulating the complete sequence.
      if(next!==goalId)for(let via=next,node=parent(next);;via=node,node=parent(node)){
        if(!isCurrent())return false;
        const to=pos(node),id=start+">"+to;
        // A pawn above this empty bend could push as the queen leaves,
        // then capture her one step diagonally below it. A physical king
        // capture ends the game before any such reply.
        if(board[via+width]===blackPawn && board[node]!==blackKing &&
            await forbiddenPawnTurn(game,pos(via),to,lookup,checkpoint))return false;
        if(!threatened.has(id)){
          if(checkpoint)await checkpoint();
          const king=node===goalId && await game.pieceAt(...to)==="kingsB";
          threatened.set(id,!king && (await whitePieceAttackersAfter(game,{from:start,to,piece:"queensW"})).length>0);
        }
        if(threatened.get(id))return false;
        if(node===goalId)break;
      }
      return true;
    }
    async function verifiedTrail(move,next) {
      // The first step was already checked on the actual board. Each later
      // check can extend its exact predecessor instead of replaying the game.
      if(lookup===undefined)lookup=await preparePieceHistoryForDecision(game.history,isCurrent,checkpoint);
      if(!isCurrent())return false;
      const probe=new SparseGame(game.store);probe.restore(game);
      let trailLookup=lookup?.matches(game.history)?lookup:null;
      const advance=pieceHistoryTrail(game.history,trailLookup);
      let from=move.move.from;
      for(let node=next;;node=parent(node)) {
        const to=pos(node),captured=await probe.pieceAt(...to);
        const step={from,to,piece:"queensW",captured};
        // No earlier leg may capture. The first was checked by ready and
        // every later one by acceptOn, on this private board in path order.
        if(node!==goalId && captured)return false;
        if(node!==next && !await acceptOn(probe,step,{travelling:true,inTransition:true,lookup:trailLookup,followPath:true}))return false;
        if(node===goalId&&!goal.onArrival)return true;
        probe.applySparseMove(from,to,"queensW",captured);
        const projected=advance(step);
        probe.history=projected.history;
        trailLookup=projected.lookup;
        if(node===goalId)return goal.onArrival(probe,to,trailLookup);
        from=to;
      }
    }
    for(const candidate of queenStarts(board,danger,width,goalId,queue,parents,k=>inside(store,pos(k)),checkpoint)){
      if(!candidate){await checkpoint();if(!isCurrent())return null;continue;}
      const [k,step]=candidate,from=pos(k),[x,y]=from;
      if(goal.queued?.some(q=>q[0]===x&&q[1]===y))continue;
      const direct=step===goalId;
      // A later band can activate while an earlier native queen is
      // already on the shared lock file. Let that queen join the
      // formation directly so it clears the route for the new band.
      const onLockFile=direct && goal.stage==="assemble-lock" && x===gx &&
        active.actors.some(q=>q[0]===x&&q[1]===y);
      if(!onLockFile && !active.owns(from,game.history,march.sector,lookup))continue;
      if(!direct && !await safeBends(from,step))continue;
      const move=await ready(from,goal,direct?null:pos(step));
      if(move && (direct&&!goal.onArrival || await verifiedTrail(move,step)))return {...move,reason:direct?goal.reason:"Move along a clear, safe passage around the transition wall."};
    }
  }
  return null;
}

