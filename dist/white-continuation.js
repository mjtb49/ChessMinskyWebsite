import {whiteMainLineContinuation,whiteQueenAttackersAfter} from "./white-mainline-continuation.js";
import {SparseGame} from "./game.js";
import {leakSquares} from "./main-line-defense.js";
import {chooseWhiteKingCaptureInGame,compileWhiteCapturePolicy,rejectedWhiteCapture} from "./white-strategy.js";
import {WhiteWorldInvariants} from "./white-world-invariants.js";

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

// Recheck a local defended-queen candidate against the actual sparse board.
// The branches are capture-response plans, not alternating-play certificates:
// future Black moves still go through the ordinary live responder and audit.
export async function validateGuardedStateQueenMove(game,move,certificate,{template,offset=[0,0],isCurrent=()=>true,
  worldRules=new WhiteWorldInvariants(game.store,{policyFor:compileWhiteCapturePolicy})}={}) {
  if(!certificate||certificate.version!==1||certificate.source!==template?.source||!Array.isArray(certificate.branches))return false;
  const world=p=>Array.isArray(p)&&p.length===2?p.map((n,i)=>n+offset[i]):null;
  const equalMove=(local,actual)=>local&&same(world(local.from),actual.from)&&same(world(local.to),actual.to)
    &&local.piece===actual.piece&&(local.captured??null)===(actual.captured??null);
  const origin=game.store.manifest.markers?.whiteQueenStart;
  if(!origin||move.piece!=="queensW"||!same(tracked(origin,game.history),move.from)||!equalMove(certificate.move,move))return false;
  if(await worldRules.captureViolation(game,move,game.history))return false;
  const attackers=await whiteQueenAttackersAfter(game,move);
  if(!isCurrent())return false;
  const originalActor=(actorOrigin,piece,history,from)=>{
    const start=world(actorOrigin);
    return start&&!same(start,origin)&&template.pieces.some(([x,y,p])=>x===actorOrigin[0]&&y===actorOrigin[1]&&p===piece)
      &&same(tracked(start,history,piece),from);
  };
  for(const attack of attackers){
    const branch=certificate.branches.find(b=>equalMove(b.capture,attack));if(!branch?.recapture||!branch.endpoint)return false;
    const probe=new SparseGame(game.store);probe.restore(game.snapshot());
    const history=[...game.history];
    const apply=async actual=>{
      if(!isCurrent()||await probe.pieceAt(...actual.from)!==actual.piece
        ||(await probe.pieceAt(...actual.to))!==(actual.captured??null)
        ||!await probe.validatePattern(actual.piece,actual.from,actual.to,actual.captured??null)
        ||await worldRules.captureViolation(probe,actual,history))return false;
      probe.applySparseMove(actual.from,actual.to,actual.piece,actual.captured??null);history.push(actual);return true;
    };
    if(!await apply(move)||!await apply(attack))return false;
    const recapture={...branch.recapture,from:world(branch.recapture.from),to:world(branch.recapture.to)};
    if(!recapture.from||!same(recapture.to,move.to)||!recapture.piece?.endsWith("W")||recapture.captured!==attack.piece
      ||!originalActor(branch.recapture.actorOrigin,recapture.piece,history,recapture.from))return false;
    const continuation=branch.continuation??[];
    if(!Array.isArray(continuation)||continuation.length>64)return false;
    const sequence=[branch.recapture,...continuation];
    for(let index=0;index<sequence.length;index++){
      const local=sequence[index],actual={...local,from:world(local.from),to:world(local.to)};
      if(!actual.from||!actual.to||!actual.piece?.endsWith("W"))return false;
      if(actual.piece==="queensW"){
        if(index!==sequence.length-1||!equalMove(branch.endpoint,actual)
          ||!originalActor(branch.endpoint.actorOrigin??local.actorOrigin,"queensW",history,actual.from))return false;
      }else if(index===sequence.length-1)return false;
      if(!await apply(actual))return false;
    }
  }
  return isCurrent();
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
      const {localWhiteMainLineMove}=await import("./white-queen-release.js");
      const {chooseWhiteQueenReleaseResponse}=await import("./white-queen-release-response.js");
      const mainLineMove=options.mainLineMove===undefined?localWhiteMainLineMove(options.template,options.stateQueen,board):options.mainLineMove;
      return isCurrent()?chooseWhiteQueenReleaseResponse(board,{...options,mainLineMove}).reply:stop("Position changed.");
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
  constructor(store,worldRules=new WhiteWorldInvariants(store,{policyFor:compileWhiteCapturePolicy})){
    this.store=store;this.worldRules=worldRules;this.leaks=null;this.planner=new WhiteReleasePlanner();
  }
  cancel(){this.planner.cancel();}
  dispose(){this.planner.dispose();}
  async propose(game,{playback=null,isCurrent=()=>true,guardianCapture=null}={}) {
    const terminal=await chooseWhiteKingCaptureInGame(game,{isCurrent});if(terminal)return terminal;
    if(guardianCapture?.ok){
      const violation=await this.worldRules.captureViolation(game,guardianCapture,game.history);
      if(violation){
        const alternative=await this.propose(game,{playback,isCurrent});
        if(alternative.ok)return alternative;
        return {...alternative,guardianCaptureRejected:true,analysis:{...alternative.analysis,
          guardianRejection:rejectedWhiteCapture(violation,guardianCapture).analysis}};
      }
    }
    if(guardianCapture?.exposedQueenPriority)return guardianCapture;
    const origin=this.store.manifest.markers?.whiteQueenStart;
    if(!origin)return stop("No tracked state queen is available for a release continuation.");
    const queen=tracked(origin,game.history);
    const previous=[...game.history].reverse().find(m=>m.whiteResponse?.release)?.whiteResponse;
    if(guardianCapture&&!previous?.component)return guardianCapture;
    const parts=[],reachable=new Set();
    // componentsFor returns spatial-index candidates from intersecting chunks,
    // not exact rectangle matches. Never promote the whole chunk to a threat.
    const contains=(part,point)=>{
      const t=this.store.templates[part[1]];
      return t&&point&&point[0]>=part[2]&&point[0]<part[2]+t.width&&point[1]>=part[3]&&point[1]<part[3]+t.height;
    };
    if(previous?.component)parts.push(previous.component);
    if(queen&&!guardianCapture)parts.push(...(await this.store.componentsFor({minX:queen[0],maxX:queen[0],minY:queen[1],maxY:queen[1]})).filter(part=>contains(part,queen)));
    // A threat may reach into the next component while the state queen is
    // still in a pipe. Inspect only the first occupied square on each ray.
    if(queen&&!guardianCapture)for(const ray of await game.slidingRayLimits(queen,"queensW")) {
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
    if(queen&&!guardianCapture)for(const leak of this.leaks??=leakSquares(this.store)) {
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
      // A local endpoint can preempt a nonqueen recapture only inside this
      // active release fixture. A response elsewhere keeps its world priority.
      if(guardianCapture&&(!continuing||!inside(guardianCapture.from,bounds)||!inside(guardianCapture.to,bounds)))return guardianCapture;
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
      const localGuardian=guardianCapture?{...guardianCapture,from:local(guardianCapture.from),to:local(guardianCapture.to),
        ...(guardianCapture.actorOrigin?{actorOrigin:local(guardianCapture.actorOrigin)}:{})}:null;
      const result=await this.planner.plan(board,{template,stateQueen:local(queen),stateQueenOrigin:local(origin),history,
        continuation:continuing?previous.release:null,...(localGuardian?{guardianCapture:localGuardian}:{})},isCurrent);
      if(!isCurrent())return stop("Position changed.");
      if(!result.ok&&(result.invariantFailure||result.guardianCaptureRejected||result.status==="unsafe-guardian-capture"))return {...result,component:[...part]};
      if(!result.ok){diagnostic=result.reason??diagnostic;continue;}
      if(localGuardian&&result.piece===localGuardian.piece&&same(result.from,localGuardian.from)&&same(result.to,localGuardian.to))return guardianCapture;
      const from=world(result.from),to=world(result.to),captured=await game.pieceAt(...to);
      if(await game.pieceAt(...from)!==result.piece || captured?.endsWith("W")
        || !await game.validatePattern(result.piece,from,to,captured)) {
        diagnostic="The proposed local release is obstructed by the assembled position.";continue;
      }
      const violation=await this.worldRules.captureViolation(game,{...result,from,to,captured},game.history);
      if(violation){diagnostic=violation.reason??"The assembled capture violates the White capture policy.";continue;}
      if(result.piece==="queensW"&&same(from,queen)&&(await whiteQueenAttackersAfter(game,{...result,from,to})).length) {
        if(!await validateGuardedStateQueenMove(game,{...result,from,to,captured},result.guardedStateQueenMove??result.release?.guardedStateQueenMove,
          {template:source,offset:[part[2],part[3]],isCurrent,worldRules:this.worldRules})){
          diagnostic="The proposed release square is guarded on the assembled board without a validated capture-response continuation.";continue;
        }
      }
      // Local plans are candidates, not certificates for remote interference.
      return {...result,from,to,captured,component:[...part],role:"queen-release",
        reason:`${result.reason} Local candidate; full Black-response coverage is shown in the release reviewer.`};
    }
    if(previous)return stop(`${diagnostic} The active release cannot safely continue with a recorded move.`);
    const fallback=await whiteMainLineContinuation(game,playback,{isCurrent});
    if(fallback.ok){const violation=await this.worldRules.captureViolation(game,fallback,game.history);
      if(violation)return rejectedWhiteCapture(violation,fallback);}
    return fallback.ok?fallback:stop(`${diagnostic} ${fallback.reason}`);
  }
}
