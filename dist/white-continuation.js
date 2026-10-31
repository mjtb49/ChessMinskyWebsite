import {whiteMainLineContinuation,whiteQueenAttackedAfter} from "./white-mainline-continuation.js";
import {leakSquares} from "./main-line-defense.js";

const same=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];
const inside=(p,b)=>p&&p[0]>=b.minX&&p[0]<=b.maxX&&p[1]>=b.minY&&p[1]<=b.maxY;
const stop=reason=>({ok:false,reason});
function tracked(origin,history,piece="queensW") {
  let at=origin;
  for(const move of history) {
    if(!at)break;
    if(same(move.from,at))at=move.piece===piece?move.to:null;
    else if(same(move.to,at)&&move.captured)at=null;
  }
  return at;
}

export class WhiteReleasePlanner {
  constructor(){this.worker=null;this.pending=null;}
  cancel() {
    if(!this.pending)return; // Keep an idle worker and its exact-position caches.
    this.pending.finish(stop("Position changed."));
    this.worker?.terminate();this.worker=null;
  }
  dispose(){this.cancel();this.worker?.terminate();this.worker=null;}
  async plan(board,options,isCurrent) {
    this.cancel();
    if(typeof Worker==="undefined") {
      const {chooseWhiteQueenRelease}=await import("./white-queen-release.js");
      return isCurrent()?chooseWhiteQueenRelease(board,options):stop("Position changed.");
    }
    if(!isCurrent())return stop("Position changed.");
    const worker=this.worker??=new Worker(new URL("./white-continuation-worker.js",import.meta.url),{type:"module"});
    return new Promise((resolve,reject)=>{
      let finished=false;
      const finish=(result,error=false)=>{
        if(finished)return;finished=true;clearInterval(timer);this.pending=null;
        worker.onmessage=null;worker.onerror=null;
        if(error){worker.terminate();this.worker=null;reject(new Error(result));}else resolve(result);
      };
      const timer=setInterval(()=>{if(!isCurrent())this.cancel();},40);
      this.pending={finish};
      worker.onmessage=({data})=>!isCurrent()?this.cancel():data.error?finish(data.error,true):finish(data.result);
      worker.onerror=event=>finish(event.message||"White release worker failed.",true);
      try {worker.postMessage({board,options});}catch(error){finish(error.message,true);}
    });
  }
}

// Loaded only after the existing capture policy has no reply. The main viewer
// fetches one local position at a time and never downloads an audit artifact.
export class WhiteContinuation {
  constructor(store){this.store=store;this.leaks=null;this.planner=new WhiteReleasePlanner();}
  cancel(){this.planner.cancel();}
  dispose(){this.planner.dispose();}
  async propose(game,{playback=null,isCurrent=()=>true}={}) {
    const origin=this.store.manifest.markers?.whiteQueenStart;
    if(!origin)return stop("No tracked state queen is available for a release continuation.");
    const queen=tracked(origin,game.history);
    const previous=[...game.history].reverse().find(m=>m.whiteResponse?.release)?.whiteResponse;
    const parts=[],reachable=new Set();
    // componentsFor returns spatial-index candidates from intersecting chunks,
    // not exact rectangle matches. Never promote the whole chunk to a threat.
    const contains=(part,point)=>{
      const t=this.store.templates[part[1]];
      return t&&point&&point[0]>=part[2]&&point[0]<part[2]+t.width&&point[1]>=part[3]&&point[1]<part[3]+t.height;
    };
    if(previous?.component)parts.push(previous.component);
    if(queen)parts.push(...(await this.store.componentsFor({minX:queen[0],maxX:queen[0],minY:queen[1],maxY:queen[1]})).filter(part=>contains(part,queen)));
    // A threat may reach into the next component while the state queen is
    // still in a pipe. Inspect only the first occupied square on each ray.
    if(queen)for(const ray of await game.slidingRayLimits(queen,"queensW")) {
      if(!isCurrent())return stop("Position changed.");
      if(!ray.capture||!Number.isFinite(ray.distance))continue;
      const to=[queen[0]+ray.dx*ray.distance,queen[1]+ray.dy*ray.distance];
      if(!["pawnsB","bishopsB","queensB"].includes(await game.pieceAt(...to)))continue;
      for(const part of await this.store.componentsFor({minX:to[0],maxX:to[0],minY:to[1],maxY:to[1]})) {
        if(!contains(part,to))continue;
        reachable.add(part.slice(1,4).join());parts.push(part);
      }
    }
    // Only aligned, actually reachable leak centres are considered. Their
    // remote pipe prefix is checked on the sparse live board, not a local crop.
    if(queen)for(const leak of this.leaks??=leakSquares(this.store)) {
      if(!isCurrent())return stop("Position changed.");
      if(queen[0]!==leak.point[0] || same(queen,leak.point))continue;
      if(await game.pieceAt(...leak.point)===null&&await game.validatePattern("queensW",queen,leak.point,null)) {
        const part=[-1,...leak.part.slice(0,3)];
        reachable.add(part.slice(1,4).join());parts.push(part);
      }
    }
    let diagnostic="No supported critical-pawn, critical-piece or crossing release was found.";
    const seen=new Set();
    for(const part of parts) {
      if(!isCurrent())return stop("Position changed.");
      const signature=part.slice(1,4).join();if(seen.has(signature))continue;seen.add(signature);
      const source=this.store.templates[part[1]];
      if(!source||source.source.startsWith("single_pieces/"))continue;
      const bounds={minX:part[2]-2,maxX:part[2]+source.width+1,minY:part[3]-2,maxY:part[3]+source.height+1};
      const continuing=previous?.component?.slice(1,4).join()===signature;
      if(!continuing&&!inside(queen,bounds)&&!reachable.has(signature))continue;
      await this.store.ensureBounds(bounds);
      const visible=this.store.visiblePieces(bounds,game.removed,game.dynamic,30000);
      if(visible.truncated){diagnostic="The local release fixture exceeds its piece budget.";continue;}
      const local=p=>p?p.map((n,i)=>n-part[i+2]):null;
      const world=p=>p.map((n,i)=>n+part[i+2]);
      const board=new Map(visible.pieces.map(([x,y,piece])=>[local([x,y]).join(),piece]));
      if(queen&&await game.pieceAt(...queen)==="queensW")board.set(local(queen).join(),"queensW");
      const template={source:source.source,width:source.width,height:source.height,pieces:source.pieces,
        ...(source.flags?{flags:source.flags}:{}),stateQueenOrigins:[local(origin)]};
      const history=game.history.map(m=>({from:local(m.from),to:local(m.to),piece:m.piece,captured:m.captured}));
      const result=await this.planner.plan(board,{template,stateQueen:local(queen),stateQueenOrigin:local(origin),history,
        continuation:continuing?previous.release:null},isCurrent);
      if(!isCurrent())return stop("Position changed.");
      if(!result.ok){diagnostic=result.reason??diagnostic;continue;}
      const from=world(result.from),to=world(result.to),captured=await game.pieceAt(...to);
      if(await game.pieceAt(...from)!==result.piece || captured?.endsWith("W")
        || !await game.validatePattern(result.piece,from,to,captured)) {
        diagnostic="The proposed local release is obstructed by the assembled position.";continue;
      }
      if(result.piece==="queensW"&&same(from,queen)&&await whiteQueenAttackedAfter(game,{...result,from,to})) {
        diagnostic="The proposed release square is guarded on the assembled board.";continue;
      }
      // Local plans are candidates, not certificates for remote interference.
      return {...result,from,to,captured,component:[...part],role:"queen-release",
        reason:`${result.reason} Local candidate; full Black-response coverage is shown in the release reviewer.`};
    }
    if(previous)return stop(`${diagnostic} The active release cannot safely continue with a recorded move.`);
    const fallback=await whiteMainLineContinuation(game,playback,{isCurrent});
    return fallback.ok?fallback:stop(`${diagnostic} ${fallback.reason}`);
  }
}
