import {activateMarchWall,marchWallSector} from "./victory-march-route.js";
import {isMarchLockExchangeWitness,marchConfinementViolation} from "../victory-march-confinement.js";
import {SparseGame} from "../../chess/game.js";
import {marchLockSideClosed} from "./victory-march-lock.js";
import {whitePieceAttackersAfter} from "../../strategy/white/white-mainline-continuation.js";
import {piecesInBounds} from "../../chess/position-store.js";

const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const kingSteps=directions,knightSteps=[[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]];
const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));

// Before bringing three queens into a pipe, check the square where the
// lead queen would challenge its pawn. The original lock pawn can be an
// intended attacker here. Once the three queens have actually assembled,
// choosePipeAssault checks the exact Black capture and surviving recapturer.
async function availableLockEntrance(game,at,isCurrent){
  const existing=await game.pieceAt(...at);
  if(existing)return existing==="queensW";
  const probe=new SparseGame(game.store);
  probe.restore(game.snapshot());
  probe.dynamic.set(at.join(),"queensW");
  const bad=await marchConfinementViolation(probe,[at],game.history,isCurrent);
  return !bad || isMarchLockExchangeWitness(bad);
}

// A single geometrical bend does not suffice to get around the stepped clock
// gate, or across adjacent transition pipes with locks at different heights.
// Search open queen rays backwards from the *physical* flank pawn. Occupied
// original wall queens reached by this search are valid starting actors too:
// an older queen in the pipe need not be the only queen that can use the hole.
export async function transitionDetour(game,march,active,layout,ready,isCurrent,inside,accept,invariants,checkpoint,acceptOn,fallbackGoals=null) {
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
  for(const from of active.actors) {
    const direction=halt?Math.sign(halt[0]+22-from[0]):0;
    const ahead=locks.filter(lock=>!direction || (lock[0]+4-from[0])*direction>=-4)
      .sort((a,b)=>Math.abs(a[0]+4-from[0])-Math.abs(b[0]+4-from[0]));
    for(const lock of ahead){
      if(await game.pieceAt(lock[0]+3,lock[1]+4)==="pawnsB"||await game.pieceAt(lock[0]+5,lock[1]+4)==="pawnsB"){
        adjacent.add(lock);break;
      }
    }
  }
  for(const lock of adjacent)for(const x of [3,5]){
    const to=[lock[0]+x,lock[1]+4];
    if(await game.pieceAt(...to)==="pawnsB")targets.push({to,stage:"bishop-lock",reason:"Round the transition wall to the exposed pawn on the side of the bishop lock."});
  }
  const sourceLock=locks.find(([x,y])=>x+4===march.part[2]+4 && y>=march.part[3]+t.height-1 && y<=march.part[3]+t.height+4);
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
    const lock=locks.find(([x,y])=>x+4===march.part[2]+22 && y+18===march.part[3]);
    if(lock && active.actors.some(p=>p[0]===lock[0]+4 && p[1]>lock[1]+12 && p[1]<march.part[3]+15) && await marchLockSideClosed(game,lock,true) &&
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
  // An intervening diagonal can enclose the band on its HALT-facing side.
  // A lock in the opposite direction may give the first physical way out.
  const other=locks.filter(lock=>!adjacent.has(lock))
    .map(lock=>({lock,distance:Math.min(...active.actors.map(p=>distance(p,[lock[0]+4,lock[1]+4])))}))
    .filter(item=>item.distance<=400).sort((a,b)=>a.distance-b.distance);
  for(const {lock} of other)for(const x of [3,5]){
    const to=[lock[0]+x,lock[1]+4];
    if(await game.pieceAt(...to)==="pawnsB")targets.push({to,stage:"bishop-lock",reason:"Take an accessible flank pawn to leave this transition passage."});
  }
  return checkedTransitionPath(game,march,active,fallbackGoals??targets,ready,isCurrent,inside,invariants,checkpoint,acceptOn);
}

function* transitionSearchBoxes(template,part,actors,targets,includeSource){
  const margin=9,reach=Math.max(template.width+128,400);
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

// All landed squares and the full continuation are checked on the sparse
// board. A caller may restrict the permitted region and the actual queen.
export async function checkedTransitionPath(game,march,active,targets,ready,isCurrent,inside,invariants,checkpoint,acceptOn,includeSource=true) {
  const store=game.store,t=store.templates[march.part[1]];
  for(const {goal,bounds} of transitionSearchBoxes(t,march.part,active.actors,targets,includeSource)){
    if(!isCurrent())return null;
    if(goal.stage!=="halt" && await invariants.staticCaptureRestriction(goal.to))continue;
    const [gx,gy]=goal.to;
    const width=bounds.maxX-bounds.minX+1,height=bounds.maxY-bounds.minY+1;
    const index=(x,y)=>(y-bounds.minY)*width+x-bounds.minX;
    const inBounds=(x,y)=>x>=bounds.minX && x<=bounds.maxX && y>=bounds.minY && y<=bounds.maxY;
    const pos=i=>[bounds.minX+i%width,bounds.minY+Math.floor(i/width)];
    const board=new Array(width*height),danger=new Uint8Array(board.length);
    const {pieces,truncated}=await piecesInBounds(store,bounds,game.removed,game.dynamic,board.length);
    if(truncated)continue;
    for(const [x,y,p] of pieces)board[index(x,y)]=p;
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
    const queue=[goalId],parents=new Int32Array(board.length),depth=new Uint16Array(board.length),region=new Uint8Array(board.length);
    parents.fill(-1);parents[goalId]=goalId;
    async function verifiedTrail(move,next) {
      const probe=new SparseGame(game.store);probe.restore(game.snapshot());
      probe.history=[...game.history];
      let from=move.move.from;
      for(let node=next;;node=parents[node]) {
        const to=pos(node),captured=await probe.pieceAt(...to);
        const step={from,to,piece:"queensW",captured};
        if(node!==next && (captured!=="kingsB" && (await whitePieceAttackersAfter(probe,step)).length || !await acceptOn(probe,step,{travelling:true,inTransition:true})))return false;
        if(node===goalId)return true;
        probe.applySparseMove(from,to,"queensW",captured);
        probe.history.push(step);from=to;
      }
    }
    for(let i=0;i<queue.length;i++){
      if(!(i%128) && checkpoint){await checkpoint();if(!isCurrent())return null;}
      const step=pos(queue[i]);
      for(const [dx,dy] of directions)for(let x=step[0]+dx,y=step[1]+dy;inBounds(x,y);x+=dx,y+=dy){
        const k=index(x,y),from=[x,y],p=board[k];
        if(!region[k])region[k]=inside(store,from)?1:2;
        if(region[k]===2)break;
        if(p){
          if(p==="queensW" && !goal.queued?.some(q=>q[0]===x&&q[1]===y)){
            const direct=queue[i]===goalId;
            // A later band can activate while an earlier native queen is
            // already on the shared lock file. Let that queen join the
            // formation directly so it clears the route for the new band.
            const onLockFile=direct && goal.stage==="assemble-lock" && x===gx &&
              active.actors.some(q=>q[0]===x&&q[1]===y);
            if(onLockFile || active.owns(from,game.history,march.sector)){
              const move=await ready(from,goal,direct?null:step);
              if(move && (direct || await verifiedTrail(move,queue[i])))return {...move,reason:direct?goal.reason:"Move along a clear, safe passage around the transition wall."};
            }
          }
          break;
        }
        if(parents[k]!==-1 && depth[k]<=depth[queue[i]])break;
        if(parents[k]===-1&&!danger[k]){parents[k]=queue[i];depth[k]=depth[queue[i]]+1;queue.push(k);}
      }
    }
  }
  return null;
}

