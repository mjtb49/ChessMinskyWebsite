// Offline analysis projections restrict which Black actors initiate moves;
// White still acts on the full board. Passing represents a move elsewhere.
import {finiteBlackReplies,squareKey} from "../../chess/finite-review-board.js";
import {compileBlackComponentConfinement} from "./black-component-confinement.js";
import {trackReleaseInvariantActors} from "./release-actor-tracking.js";
import {mobilityDestinations} from "./release-invariants.js";
export {LOCAL_AUDIT_ATTACKER_MODEL} from "./black-component-criteria.js";
// Register queens do not exist in the automated local model. Original trapped
// construction queens remain real pieces and keep their immobility obligations.
// The sandbox deliberately does not call this projection for manual play.
export function localAuditSetup(pieces,setup=[]){
  const original=new Map(pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  const protectedQueenOrigins=[...original].filter(([at,piece])=>piece==="queensB"&&!mobilityDestinations(original,at.split(",").map(Number),piece).length).map(([at])=>at);
  const protectedQueens=new Set(protectedQueenOrigins),changes=new Map(setup),removed=new Set();
  const originalBoard=new Map(original);
  for(const [at,piece]of originalBoard)if(piece==="queensB"&&!protectedQueens.has(at)){originalBoard.delete(at);if(!changes.has(at))changes.set(at,null);removed.add(at);}
  const board=new Map(originalBoard);for(const [at,piece]of setup)if(piece)board.set(at,piece);else board.delete(at);
  for(const [at,piece]of board)if(piece==="queensB"&&!protectedQueens.has(at)){board.delete(at);changes.set(at,null);removed.add(at);}
  return {originalBoard,board,setup:[...changes].sort(([a],[b])=>a.localeCompare(b)),protectedQueenOrigins,removedRegisterQueens:removed.size};
}

export function localAuditContext(context){
  const notes=context.kind==="assembly-primitive"||context.excluded?[...context.notes]:
    [context.kind==="halt-local"?"HALT uses only local Black pieces. Post-arrival phases retain the actual White state queen and its terminal threat.":
      "Only original local Black actors are considered; register queens and deployments do not exist in the automated model."];
  return {...context,registerQueens:0,notes};
}

export const ABSTRACT_BLACK_PASS=Object.freeze({side:"B",kind:"pass",pass:true,role:"abstract-black-pass",
  reason:"A move in another component or interior; board unchanged."});
export const INTERIOR_PROJECTION_SCOPE="Each interior is analyzed separately: Black actors assigned to other interiors cannot initiate moves, while White still acts on the full board and may capture or alter those pieces. Register queens and unassigned Black actors remain available in every projection. Separate projections do not certify arbitrary interleavings of White wall changes across interiors.";
export const LOCAL_AUDIT_PROJECTION_SCOPE="Each interior is analyzed separately: only its original Black actors and unassigned local actors initiate moves. Register queens and their deployments do not exist in this automated model; original trapped construction queens remain protected. White still acts on the full board and may capture or alter other interiors. Separate projections do not certify arbitrary interleavings of White wall changes across interiors.";
const boardOf=pieces=>new Map(pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));

export function expandInteriorArrangements(template,arrangements,regions,{isolateInteriors=true,localActorsOnly=false}={}){
  if(!isolateInteriors)return arrangements;
  return arrangements.flatMap(arrangement=>{
    if(arrangement.interiorAreaId)return [arrangement];
    const boundary=compileBlackComponentConfinement(template,{board:boardOf(arrangement.context?.pieces??template.pieces),
      parts:arrangement.context?.parts,ownerBySquare:arrangement.context?.blackActorOwners,regions});
    const areas=boundary.interiors?.areas??[];
    if(areas.length<2)return [arrangement];
    return areas.map(area=>({...arrangement,id:`${arrangement.id}@${area.id}`,
      originalArrangementId:arrangement.originalArrangementId??arrangement.id,interiorAreaId:area.id,
      label:`${arrangement.label??arrangement.id}; ${area.label??area.id}`,
      assumptions:[...(arrangement.assumptions??[]),localActorsOnly?LOCAL_AUDIT_PROJECTION_SCOPE:INTERIOR_PROJECTION_SCOPE]}));
  });
}

// Serialize the actor starts, not their current squares. Authored setup
// relocation uses originalActors/actorLocations to preserve the original area.
export function compileInteriorScope(template,arrangement,regions,{originalActors=[],actorLocations=null,baseline=null,localActorsOnly=false}={}){
  if(!arrangement.interiorAreaId)return null;
  if(!baseline){
    const board=boardOf(arrangement.context?.pieces??template.pieces);
    for(const [at,piece]of arrangement.setup??[])if(piece)board.set(at,piece);else board.delete(at);
    baseline=compileBlackComponentConfinement(template,{board,parts:arrangement.context?.parts,
      ownerBySquare:arrangement.context?.blackActorOwners,originalActors,actorLocations,regions});
  }
  const partition=baseline.interiors,areas=partition?.areas??[];
  const area=areas.find(area=>area.id===arrangement.interiorAreaId);
  if(!area)throw new Error(`Unknown interior analysis area ${arrangement.interiorAreaId}`);
  const owner=id=>partition.actorAreas instanceof Map?partition.actorAreas.get(id):partition.actorAreas?.[id];
  const start=id=>baseline.boundary.actorLocations instanceof Map?baseline.boundary.actorLocations.get(id):baseline.boundary.actorLocations?.[id];
  return {version:1,areaId:arrangement.interiorAreaId,label:area.label??area.id,description:localActorsOnly?LOCAL_AUDIT_PROJECTION_SCOPE:INTERIOR_PROJECTION_SCOPE,
    actors:baseline.boundary.actors.map(actor=>({id:actor.id,piece:actor.piece,origin:[...actor.origin],
      start:start(actor.id)?[...start(actor.id)]:null,areaId:owner(actor.id)??null}))};
}

export function interiorActorLocations(scope,history=[]){
  if(!scope)return null;
  const starts=new Map(scope.actors.map(actor=>[actor.id,actor.start]));
  return new Map(trackReleaseInvariantActors(scope.actors,starts,history).filter(state=>state.at&&!state.captured)
    .map(state=>[squareKey(state.at),state.actor.areaId]));
}

export function scopedBlackReplies(board,bounds,{scope=null,history=[],allowBlackPass=true,registerQueens=true,protectedQueenOrigins=[]}={}){
  const owners=interiorActorLocations(scope,history);
  if(scope?.strictOriginalActors){
    const origins=[];
    for(const [at,areaId] of owners)if(areaId===scope.areaId)origins.push(at);
    const moves=finiteBlackReplies(board,bounds,origins);
    if(allowBlackPass)moves.push({...ABSTRACT_BLACK_PASS});
    return moves;
  }
  const protectedQueens=new Set(protectedQueenOrigins);
  const moves=finiteBlackReplies(board,bounds).filter(move=>(registerQueens||move.piece!=="queensB"||protectedQueens.has(squareKey(move.from)))&&(move.piece==="queensB"||!scope
    ||owners.get(squareKey(move.from))==null||owners.get(squareKey(move.from))===scope.areaId));
  if(allowBlackPass)moves.push({...ABSTRACT_BLACK_PASS});
  return moves;
}
