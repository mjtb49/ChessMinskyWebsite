import {compileBlackComponentBoundary} from "../../analysis/components/black-component-boundary.js";
import {compileBlackInteriorPartition} from "../../analysis/components/black-interior-partition.js";
import {deviationRegions} from "../../analysis/components/black-deviation-regions.js";
import {finiteMoves,squareKey,squarePoint} from "../../chess/finite-review-board.js";
import {releasePrefix,trackReleaseInvariantActors} from "../../analysis/components/release-actor-tracking.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,releaseSetupBoard} from "../../analysis/components/release-invariants.js";
import {authoredGateBishopGroups} from "../white/white-strategy.js";

// Only the next physical Black turn is relevant to a proposed White move.
// Historical crossings and other confinement criteria are independently
// checked by the audits immediately after the actual ply.
export function createReleaseInteriorTargetChecker(initialBoard,{boundary,interiors}){
  if(interiors.areas.length<2)return null;
  const dependencies=new Map(),initialThreats=[];
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  function targets(board,actor,at){
    const fromArea=interiors.actorAreas.get(actor.id),violations=[];
    if(!fromArea||!at||board.get(squareKey(at))!==actor.piece)return violations;
    for(const square of finiteMoves(at,actor.piece,board,interiors.bounds)){
      const to=squarePoint(square),toArea=interiors.areaAt(to);
      if(toArea&&toArea!==fromArea)violations.push({kind:"black-piece-can-reach-other-interior",
        actorId:actor.id,piece:actor.piece,origin:actor.origin,from:at,fromArea,to,toArea,actualMovePlayed:false});
    }
    return violations;
  }
  for(const actor of boundary.actors){
    if(!interiors.actorAreas.get(actor.id))continue;
    const start=boundary.actorLocations.get(actor.id);
    if(!start)continue;
    // Record the setup occupancy actually read by the move generator,
    // including the actor's own square and the first blocker on each ray.
    // Until one of these cells changes its entire move list is identical.
    const reads=new Set(),observed={
      get:square=>{reads.add(square);return initialBoard.get(square);},
      has:square=>{reads.add(square);return initialBoard.has(square);},
    };
    if(targets(observed,actor,start).length)initialThreats.push(actor);
    for(const square of reads){
      if(!dependencies.has(square)){
        const [x,y]=squarePoint(square);
        minX=Math.min(minX,x);maxX=Math.max(maxX,x);
        minY=Math.min(minY,y);maxY=Math.max(maxY,y);
        dependencies.set(square,[]);
      }
      dependencies.get(square).push(actor);
    }
  }
  const affectedPrefixes=new WeakMap();
  return (board,history=[])=>{
    const prefix=releasePrefix(history),saved=prefix&&affectedPrefixes.get(prefix);
    const candidates=new Set(saved??initialThreats);
    function affected(at){
      if(!at||at[0]<minX||at[0]>maxX||at[1]<minY||at[1]>maxY)return;
      const actors=dependencies.get(squareKey(at));
      if(actors)for(const actor of actors)candidates.add(actor);
    }
    for(let i=saved?prefix.length:0;i<history.length;i++){
      affected(history[i].from);affected(history[i].to);
      if(i+1===prefix?.length)affectedPrefixes.set(prefix,[...candidates]);
    }
    const violations=[];
    for(const {actor,at} of trackReleaseInvariantActors([...candidates],boundary.actorLocations,history))
      if(at)violations.push(...targets(board,actor,at));
    return violations;
  };
}

const boardOf=pieces=>new Map(pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
const geometryChecks=new WeakMap();

// Audits share one index per phase. Live workers receive structured-cloneable
// original geometry; direct callers can recover the phase board from history.
export function whiteReleaseInteriorTargets(options,currentBoard){
  if(options.checkInteriorTargets!==undefined)return options.checkInteriorTargets;
  const {interiorSetup:setup,template,history=[]}=options;
  if(setup===null||!template?.pieces)return null;
  const regions=setup?.parts?.length?undefined:options.regions??deviationRegions(template);
  const count=setup?.parts?.length?setup.parts.reduce((n,part)=>n+(part.regions?.interiorAreas?.length??0),0):regions?.interiorAreas?.length;
  if(!(count>1))return null;
  // The viewer reuses the immutable original geometry of this component join.
  // Dynamic occupancy and actual history are applied below on every turn.
  const cacheable=setup?.parts&&options.immutableInteriorSetup&&!options.actorLocations;
  let cached=cacheable&&geometryChecks.get(setup.pieces);
  if(!cached||cached.template!==template||cached.parts!==setup?.parts||cached.owners!==setup?.blackActorOwners||cached.baseline!==options.baseline){
    const initial=setup?boardOf(setup.pieces):currentBoard?releaseSetupBoard(currentBoard,history):boardOf(template.pieces);
    const original=options.baseline??compileReleaseInvariants(template,{gateBishopGroups:authoredGateBishopGroups(template.source)});
    const actorLocations=options.actorLocations??releaseInvariantActorLocations(initial,{baseline:original});
    const boundary=compileBlackComponentBoundary(template,{board:initial,parts:setup?.parts,
      ownerBySquare:setup?.blackActorOwners,originalActors:original.actors,actorLocations});
    const interiors=compileBlackInteriorPartition({boundary,regions,parts:setup?.parts});
    cached={template,parts:setup?.parts,owners:setup?.blackActorOwners,baseline:options.baseline,
      check:createReleaseInteriorTargetChecker(initial,{boundary,interiors})};
    if(cacheable)geometryChecks.set(setup.pieces,cached);
  }
  const {check}=cached;
  if(!check||(!setup?.cropBounds&&!setup?.additionalOccupancy?.length))return check;
  // Assembled release planning crops its move board. Outside pieces retain
  // their current occupancy unless the proposed continuation touches them.
  let outside;
  if(setup.cropBounds){
    // The local move board takes precedence within its crop. The original
    // surrounding pieces are immutable for this join, including across Undo.
    const {minX,maxX,minY,maxY}=setup.cropBounds,signature=[minX,maxX,minY,maxY].join();
    if(cached.crop!==signature){
      cached.outside=boardOf(setup.pieces.filter(([x,y])=>x<minX||x>maxX||y<minY||y>maxY));
      cached.crop=signature;
    }
    const original=cached.outside,changes=boardOf(setup.outsideChanges);
    outside={get:at=>changes.has(at)?changes.get(at)??undefined:original.get(at),
      has:at=>changes.has(at)?changes.get(at)!=null:original.has(at)};
  }else outside=boardOf(setup.additionalOccupancy);
  return (board,postHistory)=>{
    const touched=new Set();
    for(const move of postHistory.slice(history.length))for(const at of [move.from,move.to])if(at)touched.add(squareKey(at));
    return check({get:at=>board.get(at)??(touched.has(at)?undefined:outside.get(at)),
      has:at=>board.has(at)||!touched.has(at)&&outside.has(at)},postHistory);
  };
}
