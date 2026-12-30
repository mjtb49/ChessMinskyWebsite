import {whiteMainLineContinuation,whiteQueenAttackersAfter} from "./white-mainline-continuation.js";
import {localReleaseHistory} from "./local-release-history.js";
import {indexReleasePrefix} from "../../analysis/components/release-actor-tracking.js";
import {SparseGame,forkMoveHistory} from "../../chess/game.js";
import {piecesInBounds} from "../../chess/position-store.js";
import {unrestrictedWhiteCaptureSquares} from "./white-guardian-exceptions.js";
import {alignedLeakSquares} from "../../chess/overview-placements.js";
import {chooseWhiteKingCaptureInGame,committedJzPlacement,compileWhiteCapturePolicy,rejectedWhiteCapture} from "./white-strategy.js";
import {WhiteWorldInvariants} from "./white-world-invariants.js";
import {isDeviationComponent} from "../../analysis/components/black-deviation-regions.js";
import {releaseRegionsForTemplate} from "./release-region-geometry.js";
import {mandatoryJzGuardian} from "../release/jz-guardian-priority.js";
import {isWhiteRepeatGateEntrance,repeatGateProgress} from "../release/repeat-gate-clearance.js";

const same=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];
const inside=(p,b)=>p&&p[0]>=b.minX&&p[0]<=b.maxX&&p[1]>=b.minY&&p[1]<=b.maxY;
const stop=reason=>({ok:false,reason});
function tracked(origin,history,piece="queensW",onCapture) {
  let at=origin;
  for(const move of history) {
    if(!at)break;
    if(same(move.from,at))at=move.piece===piece?move.to:null;
    else if(same(move.to,at)&&move.captured){onCapture?.(move);at=null;}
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
  if(await worldRules.captureViolation(game,move,game.history,{isCurrent}))return false;
  const attackers=await whiteQueenAttackersAfter(game,move);
  if(!isCurrent())return false;
  const originalActor=(actorOrigin,piece,history,from)=>{
    const start=world(actorOrigin);
    return start&&!same(start,origin)&&template.pieces.some(([x,y,p])=>x===actorOrigin[0]&&y===actorOrigin[1]&&p===piece)
      &&same(tracked(start,history,piece),from);
  };
  for(const attack of attackers){
    const branch=certificate.branches.find(b=>equalMove(b.capture,attack));if(!branch?.recapture||!branch.endpoint)return false;
    const probe=new SparseGame(game.store);probe.restore(game);
    const history=forkMoveHistory(game.history);
    const apply=async actual=>{
      if(!isCurrent()||await probe.pieceAt(...actual.from)!==actual.piece
        ||(await probe.pieceAt(...actual.to))!==(actual.captured??null)
        ||!await probe.validatePattern(actual.piece,actual.from,actual.to,actual.captured??null)
        ||await worldRules.captureViolation(probe,actual,history,{isCurrent}))return false;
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

// A first release can send tens of thousands of triples and moves to
// the worker. Use a typed array for regular rows. Unusual coordinates or
// annotations keep the full structured clone, including on custom boards.
function packRows(rows,moves=false){
  if(!Array.isArray(rows)||rows.length<1024)return null;
  const values=new Int32Array(rows.length*(moves?5:3)),types=[],ids=new Map();
  let i=0;
  for(const row of rows){
    const piece=moves?row.piece:row[2];
    let id=ids.get(piece);
    if(id===undefined){
      id=types.length;ids.set(piece,id);
      types.push(moves?{piece,captured:row.captured,side:row.side,pass:row.pass}:piece);
    }
    const a=moves?row.from:row;
    if(!a||!Object.is(a[0],a[0]|0)||!Object.is(a[1],a[1]|0))return null;
    values[i++]=a[0];values[i++]=a[1];
    if(moves){
      const b=row.to,kind=types[id];
      if(!b||a.length!==2||b.length!==2||!Object.is(b[0],b[0]|0)||!Object.is(b[1],b[1]|0)
          ||row.captured!==kind.captured||row.side!==kind.side||row.pass!==kind.pass)return null;
      values[i++]=b[0];values[i++]=b[1];
    }else if(a.length!==3)return null;
    values[i++]=id;
  }
  return {values,types};
}

function packGeometry(geometry){
  const packed=packRows(geometry?.pieces);
  return packed?{...geometry,pieces:packed}:geometry;
}

export class WhiteReleasePlanner {
  constructor(timeoutMs=12000){this.worker=null;this.pending=null;this.timeoutMs=timeoutMs;}
  prepare() {
    if(this.worker||typeof Worker==="undefined")return;
    const worker=this.worker=new Worker(new URL("./white-continuation-worker.js",import.meta.url),{type:"module"});
    // Loading can fail before the live board is ready to send. Allow the
    // actual request to retry and report its own error in that case.
    worker.onerror=()=>{if(this.worker===worker&&!this.pending){worker.terminate();this.worker=null;this.sent=null;}};
  }
  cancel() {
    if(!this.pending)return; // Keep an idle worker and its exact-position caches.
    this.pending.finish(stop("Position changed."));
    this.worker?.terminate();this.worker=null;this.sent=null;
  }
  dispose(){this.cancel();this.worker?.terminate();this.worker=null;this.sent=null;}
  async plan(board,options,isCurrent,shared=null) {
    // A previous position can finish loading its geometry after a newer
    // request has started. Only a current request may supersede that work.
    if(!isCurrent())return stop("Position changed.");
    this.cancel();
    if(typeof Worker==="undefined") {
      const {localWhiteMainLineMove}=await import("../release/white-queen-release.js");
      const {chooseWhiteQueenReleaseResponse}=await import("../release/white-queen-release-response.js");
      const mainLineMove=options.mainLineMove===undefined?localWhiteMainLineMove(options.template,options.stateQueen,board):options.mainLineMove;
      return isCurrent()?chooseWhiteQueenReleaseResponse(board,{...options,mainLineMove}).reply:stop("Position changed.");
    }
    this.prepare();
    const worker=this.worker;
    return new Promise((resolve,reject)=>{
      let finished=false;
      const finish=(result,error=false)=>{
        if(finished)return;finished=true;clearInterval(timer);clearTimeout(deadline);this.pending=null;
        worker.onmessage=null;worker.onerror=null;worker.onmessageerror=null;
        if(error){worker.terminate();this.worker=null;this.sent=null;reject(new Error(result));}else resolve(result);
      };
      const timer=setInterval(()=>{if(!isCurrent())this.cancel();},40);
      const deadline=setTimeout(()=>finish("The White response worker timed out.",true),this.timeoutMs);
      this.pending={finish};
      worker.onmessage=({data})=>!isCurrent()?this.cancel():data.error?finish(data.error,true):finish(data.result);
      worker.onerror=event=>finish(event.message||"White release worker failed.",true);
      worker.onmessageerror=()=>finish("The White response worker returned an unreadable message.",true);
      try {
        const previous=this.sent?.worker===worker?this.sent:null,setup=options.interiorSetup;
        const reuseTemplate=Boolean(options.immutableInteriorSetup&&previous&&previous.template===options.template&&previous.regions===options.regions);
        const reuseSetup=reuseTemplate&&setup?.parts&&setup.pieces===previous.setup?.pieces&&
          setup.parts===previous.setup.parts&&setup.blackActorOwners===previous.setup.blackActorOwners;
        const liveOutside=reuseSetup&&(setup.cropBounds
          ?{cropBounds:setup.cropBounds,outsideChanges:setup.outsideChanges}
          :{additionalOccupancy:setup.additionalOccupancy});
        const prefix=shared&&shared.length<=options.history?.length&&shared.every((m,i)=>options.history[i]===m)?shared:null;
        const reuseHistory=Boolean(prefix&&previous?.prefix===prefix);
        const pack=options.immutableInteriorSetup;
        const packedPrefix=pack&&prefix&&!reuseHistory?packRows(prefix,true):null;
        const history=reuseHistory||packedPrefix?options.history.slice(prefix.length):options.history;
        const template=reuseTemplate?undefined:pack?packGeometry(options.template):options.template;
        const interiorSetup=reuseSetup?liveOutside:pack?packGeometry(setup):setup;
        worker.postMessage({board,options:{...options,history,template,regions:reuseTemplate?undefined:options.regions,interiorSetup},
          packedPrefix,reuseTemplate,reuseSetup:Boolean(reuseSetup),reuseHistory,prefixLength:prefix?.length??0});
        this.sent={worker,template:options.template,regions:options.regions,setup,prefix};
      }catch(error){finish(error.message,true);}
    });
  }
}

// Loaded only after the existing capture policy has no reply. The main viewer
// fetches one local position at a time and never downloads an audit artifact.
export class WhiteContinuation {
  constructor(store,worldRules=new WhiteWorldInvariants(store,{policyFor:compileWhiteCapturePolicy})){
    this.store=store;this.worldRules=worldRules;this.planner=new WhiteReleasePlanner();
    this.geometry=new Map();this.crops=new Map();this.localTemplates=new Map();
    this.releaseHistory={share:true};
  }
  cancel(){this.planner.cancel();}
  dispose(){this.planner.dispose();}
  // The one-turn return to ah43 needs both connectors and their exit.
  // Identify actual placements before expanding the ordinary entrance crop.
  async repeatGateGeometry(game,anchor,queen){
    const template=this.store.templates[anchor[1]],x=anchor[2],y=anchor[3];
    if(!isWhiteRepeatGateEntrance(template.source))return null;
    const onRoute=[[39,42],[38,41],[36,41],[27,32]].some(([dx,dy])=>same(queen,[x+dx,y+dy]));
    if(!onRoute&&!repeatGateProgress(game.history,queen,x,y))return null;
    const connector="transitions/horizontal_white_input_connector.txt",exit="transitions/transition_exit_r_with_white_input.txt";
    const candidates=await this.store.componentsFor({minX:x,maxX:x+132,minY:y,maxY:y+30}),placements=[anchor];
    for(const [source,dx,dy] of [[connector,44,30],[connector,88,30],[exit,132,28]]){
      const match=candidates.find(p=>p[2]===x+dx&&p[3]===y+dy&&this.store.templates[p[1]]?.source===source);
      if(!match)return null;
      placements.push(match);
    }
    const bounds={minX:x,minY:y,maxX:x,maxY:y};
    for(const p of placements){
      const t=this.store.templates[p[1]];
      bounds.maxX=Math.max(bounds.maxX,p[2]+t.width-1);bounds.maxY=Math.max(bounds.maxY,p[3]+t.height-1);
    }
    return {placements,bounds};
  }
  // Static components and generated pipes are immutable for this store.
  // Cache a few exact crops. A larger join can enumerate crossing lines
  // in another order, so only share rows when the bounds themselves match.
  async originalCrop(bounds){
    const id=[bounds.minX,bounds.maxX,bounds.minY,bounds.maxY].join();
    if(this.crops.has(id))return this.crops.get(id);
    const original={...await piecesInBounds(this.store,bounds,undefined,undefined,30000)};
    this.crops.set(id,original);
    if(this.crops.size>3)this.crops.delete(this.crops.keys().next().value);
    return original;
  }
  async localBoard(game,part,bounds){
    const crop=await this.originalCrop(bounds),ox=part[2],oy=part[3];
    const local=(x,y)=>(x-ox)+","+(y-oy);
    // A dense original crop can fall below the limit after captures.
    if(crop.truncated){
      const live=await piecesInBounds(this.store,bounds,game.removed,game.dynamic,30000);
      return live.truncated?null:new Map(live.pieces.map(([x,y,piece])=>[local(x,y),piece]));
    }
    if(!crop.rows||crop.ox!==ox||crop.oy!==oy){
      crop.rows=crop.pieces.map(([x,y,piece])=>[x+","+y,local(x,y),piece]);
      crop.ox=ox;crop.oy=oy;
    }
    // Preserve visiblePieces order and the physical row budget even when
    // multiple placements have a piece on the same boundary square.
    const board=new Map();
    let count=0;
    for(const [key,piece] of game.dynamic){
      const p=this.store.coordinatesOf?.(key)??key.split(",").map(Number);
      if(!inside(p,bounds))continue;
      if(++count>=30000)return null;
      board.set(local(...p),piece);
    }
    for(const [key,square,piece] of crop.rows){
      if(game.removed.has(key)||game.dynamic.has(key))continue;
      if(++count>=30000)return null;
      board.set(square,piece);
    }
    return board;
  }
  // The release planner moves pieces within its original crop. A piece on
  // the adjacent side of a join can still attack an interior or block a ray.
  // Supply the complete physical placements at this join in local coordinates,
  // and keep out-of-crop occupancy separate from the planner's moving pieces.
  async interiorSetup(game,anchor,bounds,selectedPlacements=null,{sparseOutside=false}={}){
    const signature=JSON.stringify([anchor.slice(1,4),bounds,selectedPlacements?.map(part=>part.slice(1,4))]);
    if(!this.geometry.has(signature)){
      const geometry=await this.originalInteriorSetup(anchor,bounds,selectedPlacements);
      this.geometry.set(signature,geometry);
      if(this.geometry.size>8)this.geometry.delete(this.geometry.keys().next().value);
    }
    const {setup,area,originalCounts,cropBounds}=this.geometry.get(signature);
    if(!setup?.parts||setup.parts.length===1)return setup;
    // The full original join is already available. Apply sparse removals and
    // replacements to it, including all records at a shared boundary square.
    // Keep the live-piece limit over the entire join, including the move crop.
    let count=setup.pieces.length;
    const changes=[];
    for(const key of game.removed){
      const removed=originalCounts.get(key);
      if(!removed)continue;
      count-=removed;
      if(sparseOutside&&!game.dynamic.has(key)){
        const at=key.split(",").map(Number);
        if(!inside(at,bounds))changes.push([at[0]-anchor[2],at[1]-anchor[3],null]);
      }
    }
    for(const [key,piece] of game.dynamic){
      const at=key.split(",").map(Number);
      if(!inside(at,area))continue;
      count+=1-(game.removed.has(key)?0:originalCounts.get(key)??0);
      if(!inside(at,bounds))changes.push([at[0]-anchor[2],at[1]-anchor[3],piece]);
    }
    if(count>=30000)return {incomplete:true};
    if(sparseOutside)return {...setup,cropBounds,outsideChanges:changes};
    for(const row of setup.pieces){
      if(inside(row,cropBounds))continue;
      const at=(row[0]+anchor[2])+","+(row[1]+anchor[3]);
      if(!game.removed.has(at)&&!game.dynamic.has(at))changes.push(row);
    }
    return {...setup,additionalOccupancy:changes};
  }
  async originalInteriorSetup(anchor,bounds,selectedPlacements){
    const anchors=new Map();
    for(const part of selectedPlacements??await this.store.componentsFor(bounds)){
      const t=this.store.templates[part[1]];
      if(!t||!isDeviationComponent(t)||t.width===1&&t.height===1||part[2]>bounds.maxX||part[2]+t.width<=bounds.minX
        ||part[3]>bounds.maxY||part[3]+t.height<=bounds.minY)continue;
      anchors.set(part.slice(1,4).join(),part);
    }
    const anchorId=anchor.slice(1,4).join();
    if(!anchors.has(anchorId))anchors.set(anchorId,anchor);
    const placements=[...anchors.values()];
    const area={...bounds};
    const parts=await Promise.all(placements.map(async part=>{
      const t=this.store.templates[part[1]],offset=[part[2]-anchor[2],part[3]-anchor[3]];
      area.minX=Math.min(area.minX,part[2]);area.maxX=Math.max(area.maxX,part[2]+t.width-1);
      area.minY=Math.min(area.minY,part[3]);area.maxY=Math.max(area.maxY,part[3]+t.height-1);
      const regions=await releaseRegionsForTemplate(t);
      return {source:t.source,offset,width:t.width,height:t.height,regions:{bounds:regions.bounds,interiorAreas:regions.interiorAreas}};
    }));
    if(parts.reduce((n,part)=>n+part.regions.interiorAreas.length,0)<2)return {setup:null};
    const original=await this.originalCrop(area);
    if(original.truncated)return {setup:{incomplete:true}};
    const local=([x,y,piece])=>[x-anchor[2],y-anchor[3],piece];
    if(parts.length===1)return {area,setup:{parts,pieces:original.pieces.map(local)}};
    // Only shared rectangles need an explicit owner. A template can have a
    // hole where its neighbor supplies the actual piece on an overlapping square.
    const blackActorOwners={},originalCounts=new Map(),pieces=[];
    for(const entry of original.pieces){
      const [x,y,piece]=entry,key=x+","+y,row=local(entry);
      pieces.push(row);
      originalCounts.set(key,(originalCounts.get(key)??0)+1);
      if(!piece.endsWith("B"))continue;
      const candidates=placements.filter(part=>{
        const t=this.store.templates[part[1]];
        return x>=part[2]&&x<part[2]+t.width&&y>=part[3]&&y<part[3]+t.height;
      });
      if(candidates.length<2)continue;
      const owner=candidates.find(part=>this.store.templates[part[1]].pieceMap.get([x-part[2],y-part[3]].join())===piece);
      if(!owner)continue;
      const t=this.store.templates[owner[1]],minX=owner[2]-anchor[2],minY=owner[3]-anchor[3];
      blackActorOwners[[x-anchor[2],y-anchor[3]].join()]={source:t.source,minX,minY,maxX:minX+t.width-1,maxY:minY+t.height-1};
    }
    const cropBounds={minX:bounds.minX-anchor[2],maxX:bounds.maxX-anchor[2],
      minY:bounds.minY-anchor[3],maxY:bounds.maxY-anchor[3]};
    return {area,originalCounts,cropBounds,setup:{parts,blackActorOwners,pieces}};
  }
  async propose(game,{playback=null,isCurrent=()=>true,guardianCapture=null,committed,accept,checkpoint,lookup}={}) {
    const terminal=await chooseWhiteKingCaptureInGame(game,{isCurrent});if(terminal)return terminal;
    if(!lookup?.matches(game.history))lookup=null;
    if(guardianCapture?.ok){
      const violation=await this.worldRules.captureViolation(game,guardianCapture,game.history,{isCurrent,lookup});
      if(violation){
        const alternative=await this.propose(game,{playback,isCurrent,committed,accept,checkpoint,lookup});
        if(alternative.ok)return alternative;
        return {...alternative,guardianCaptureRejected:true,analysis:{...alternative.analysis,
          guardianRejection:rejectedWhiteCapture(violation,guardianCapture).analysis}};
      }
    }
    if(guardianCapture?.exposedQueenPriority)return guardianCapture;
    const origin=this.store.manifest.markers?.whiteQueenStart;
    if(!origin)return stop("No tracked state queen is available for a release continuation.");
    let loss;
    const queen=lookup?.positionOf(origin,"queensW")??tracked(origin,game.history,"queensW",move=>{loss=move;});
    if(committed===undefined)committed=await committedJzPlacement(game,lookup);
    if(!isCurrent())return stop("Position changed.");
    const inCommittedPart=part=>part&&part[1]===committed[1]&&part[2]===committed[2]&&part[3]===committed[3];
    const start=lookup?.quietPrefix?.(origin)?.length??0;
    let previous;
    for(let i=game.history.length-1;i>=start;i--){
      const response=game.history[i].whiteResponse;
      if(response?.release&&(!committed||inCommittedPart(response.component))){previous=response;break;}
    }
    if(committed&&guardianCapture){
      const template=this.store.templates[committed[1]],local=p=>p&&[p[0]-committed[2],p[1]-committed[3]];
      const target=local(guardianCapture.to),last=game.history.at(-1);
      const regions=guardianCapture.captured==="pawnsB"?await releaseRegionsForTemplate(template):null;
      const required=mandatoryJzGuardian({...guardianCapture,to:target},{...last,to:local(last?.to)},regions);
      const localBishop=!required&&guardianCapture.captured==="bishopsB"&&target[0]>=0&&target[0]<template.width&&target[1]>=0&&target[1]<template.height
        &&await this.worldRules.mobileGateBishop(guardianCapture.to,game.history,lookup);
      if(!required&&!localBishop)guardianCapture=null;
    }
    if(guardianCapture&&!previous?.component&&!committed)return guardianCapture;
    const parts=[],reachable=new Set();
    // componentsFor returns spatial-index candidates from intersecting chunks,
    // not exact rectangle matches. Never promote the whole chunk to a threat.
    const contains=(part,point)=>{
      const t=this.store.templates[part[1]];
      return t&&point&&point[0]>=part[2]&&point[0]<part[2]+t.width&&point[1]>=part[3]&&point[1]<part[3]+t.height;
    };
    if(committed)parts.push(committed);else if(previous?.component)parts.push(previous.component);
    const anchor=queen??loss?.to;
    const discover=anchor&&!guardianCapture&&!committed;
    if(discover)parts.push(...(await this.store.componentsFor({minX:anchor[0],maxX:anchor[0],minY:anchor[1],maxY:anchor[1]})).filter(part=>contains(part,anchor)));
    // A threat may reach into the next component while the state queen is
    // still in a pipe. Inspect only the first occupied square on each ray.
    if(discover&&queen)for(const ray of await game.slidingRayLimits(queen,"queensW")) {
      if(!isCurrent())return stop("Position changed.");
      if(!ray.capture||!Number.isFinite(ray.distance))continue;
      const to=ray.blockerSquare;
      if(!["pawnsB","bishopsB","queensB"].includes(await game.pieceAt(...to)))continue;
      for(const part of await this.store.componentsFor({minX:to[0],maxX:to[0],minY:to[1],maxY:to[1]})) {
        if(!contains(part,to))continue;
        reachable.add(part.slice(1,4).join());parts.push(part);
      }
    }
    // Only aligned, actually reachable leak centres are considered. Their
    // remote pipe prefix is checked on the sparse live board, not a local crop.
    if(discover&&queen)for(const leak of alignedLeakSquares(this.store,queen,{fileOnly:true})) {
      if(!isCurrent())return stop("Position changed.");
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
      const crop={minX:part[2]-2,maxX:part[2]+source.width+1,minY:part[3]-2,maxY:part[3]+source.height+1};
      const continuing=previous?.component?.slice(1,4).join()===signature;
      // A local endpoint can preempt a nonqueen recapture only inside this
      // active release fixture. A response elsewhere keeps its world priority.
      if(guardianCapture&&(!committed&&!continuing||!inside(guardianCapture.from,crop)||!inside(guardianCapture.to,crop)))return guardianCapture;
      if(!committed&&!continuing&&!inside(anchor,crop)&&!reachable.has(signature))continue;
      this.planner.prepare?.();
      const repeat=await this.repeatGateGeometry(game,part,queen),bounds=repeat?.bounds??crop;
      const board=await this.localBoard(game,part,bounds);
      if(!board){diagnostic="The local release fixture exceeds its piece budget.";continue;}
      const local=p=>p?p.map((n,i)=>n-part[i+2]):null;
      const world=p=>p.map((n,i)=>n+part[i+2]);
      if(queen&&await game.pieceAt(...queen)==="queensW")board.set(local(queen).join(),"queensW");
      const templateKey=[part[1],...local(origin)].join();
      if(!this.localTemplates.has(templateKey)){
        this.localTemplates.set(templateKey,{source:source.source,width:source.width,height:source.height,pieces:source.pieces,
          ...(source.flags?{flags:source.flags}:{}),stateQueenOrigins:[local(origin)]});
        if(this.localTemplates.size>8)this.localTemplates.delete(this.localTemplates.keys().next().value);
      }
      const template=this.localTemplates.get(templateKey);
      const localGuardian=guardianCapture?{...guardianCapture,from:local(guardianCapture.from),to:local(guardianCapture.to),
        ...(guardianCapture.actorOrigin?{actorOrigin:local(guardianCapture.actorOrigin)}:{})}:null;
      // The immutable region asset and the live surroundings are independent.
      // Custom gate groups need the local planner's own partition.
      const [interiorSetup,regions]=await Promise.all([
        this.interiorSetup(game,part,bounds,repeat?.placements,{sparseOutside:true}),
        source.gateBishopGroups?undefined:releaseRegionsForTemplate(source),
      ]);
      if(!isCurrent())return stop("Position changed.");
      if(interiorSetup?.incomplete)return {ok:false,status:"context-required",guardianCaptureRejected:Boolean(localGuardian),...(committed?{jzDualGateCommitted:true}:{}),
        reason:"The adjoining interior geometry exceeds the local release inspection limit.",component:[...part]};
      const prior=this.releaseHistory.prefix;
      const history=await localReleaseHistory(game.history,part.slice(2,4),bounds,interiorSetup,origin,{checkpoint,isCurrent,cache:this.releaseHistory,lookup});
      if(!history||!isCurrent())return stop("Position changed.");
      if(typeof Worker==="undefined")indexReleasePrefix(this.releaseHistory.prefix?.shared,prior===this.releaseHistory.prefix);
      const options={template,regions,stateQueen:local(queen),stateQueenOrigin:local(origin),history,interiorSetup,immutableInteriorSetup:true,
        continuation:continuing?previous.release:null,...(localGuardian?{guardianCapture:localGuardian}:{})};
      for(;;){
        const result=await this.planner.plan(board,options,isCurrent,this.releaseHistory.prefix?.shared);
        if(!isCurrent())return stop("Position changed.");
        if(!result.ok&&(committed||result.invariantFailure||result.guardianCaptureRejected||result.status==="unsafe-guardian-capture"))
          return {...result,...(committed?{jzDualGateCommitted:true}:{}),component:[...part]};
        if(!result.ok){if(!options.rejectedQueenLandings)diagnostic=result.reason??diagnostic;break;}
        if(localGuardian&&result.piece===localGuardian.piece&&same(result.from,localGuardian.from)&&same(result.to,localGuardian.to))return guardianCapture;
        const from=world(result.from),to=world(result.to),captured=await game.pieceAt(...to);
        if(await game.pieceAt(...from)!==result.piece || captured?.endsWith("W")
          || !await game.validatePattern(result.piece,from,to,captured)) {
          diagnostic="The proposed local release is obstructed by the assembled position.";break;
        }
        const violation=await this.worldRules.captureViolation(game,{...result,from,to,captured},game.history,{isCurrent,lookup});
        if(violation){diagnostic=violation.reason??"The assembled capture violates the White capture policy.";break;}
        const unrestricted=captured&&unrestrictedWhiteCaptureSquares(source.source,interiorSetup?.parts).some(at=>same(at,result.to));
        if(!unrestricted&&result.piece==="queensW"&&same(from,queen)&&(await whiteQueenAttackersAfter(game,{...result,from,to})).length) {
          if(!await validateGuardedStateQueenMove(game,{...result,from,to,captured},result.guardedStateQueenMove??result.release?.guardedStateQueenMove,
            {template:source,offset:[part[2],part[3]],isCurrent,worldRules:this.worldRules})){
            diagnostic="The proposed release square is guarded on the assembled board without a validated capture-response continuation.";
            // A remote attacker is invisible to the crop. Retry the ordinary
            // selector on this position only, never forbidding a later visit.
            if(!isCurrent())return stop("Position changed.");
            const rejected=options.rejectedQueenLandings??=new Set(),target=result.to.join();
            if(rejected.has(target)||result.authoredCaptureException||result.exposedQueenPriority)break;
            rejected.add(target);
            continue;
          }
        }
        // Local plans are candidates, not certificates for remote interference.
        if(accept&&!await accept({...result,from,to,captured})){
          diagnostic="The proposed release move would expose a White king.";break;
        }
        // A safe marked move can also be the local selector's fallback,
        // including after rejecting a release guarded outside this crop.
        if(result.role==="main-line-continuation")return {...result,from,to,captured,component:[...part]};
        return {...result,from,to,captured,component:[...part],role:"queen-release",
          reason:`${result.reason} Local candidate; full Black-response coverage is shown in the release reviewer.`};
      }
    }
    if(committed)return {...stop(diagnostic),jzDualGateCommitted:true,component:[...committed]};
    if(previous)return stop(`${diagnostic} The active release cannot safely continue with a recorded move.`);
    const fallback=await whiteMainLineContinuation(game,playback,{isCurrent});
    if(fallback.ok){const violation=await this.worldRules.captureViolation(game,fallback,game.history,{isCurrent,lookup});
      if(violation)return rejectedWhiteCapture(violation,fallback);
      if(accept&&!await accept(fallback))return stop("The recorded continuation would expose a White king.");}
    return fallback.ok?fallback:stop(`${diagnostic} ${fallback.reason}`);
  }
}
