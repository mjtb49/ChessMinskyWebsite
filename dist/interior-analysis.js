// Offline analysis projections. Other interiors retain their supplied setup;
// passing represents an irrelevant Black move elsewhere, not a chess move.
import {finiteBlackReplies,squareKey} from "./finite-review-board.js";
import {compileBlackComponentConfinement} from "./black-component-confinement.js";
import {trackReleaseInvariantActors} from "./release-actor-tracking.js";

export const ABSTRACT_BLACK_PASS=Object.freeze({side:"B",kind:"pass",pass:true,role:"abstract-black-pass",
  reason:"A move in another component or interior; board unchanged."});
export const INTERIOR_PROJECTION_SCOPE="Each interior is analyzed separately: Black actors assigned to other interiors cannot initiate moves, while White still acts on the full board and may capture or alter those pieces. Register queens and unassigned Black actors remain available in every projection. Separate projections do not certify arbitrary interleavings of White wall changes across interiors.";
const boardOf=pieces=>new Map(pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));

export function expandInteriorArrangements(template,arrangements,regions,{isolateInteriors=true}={}){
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
      assumptions:[...(arrangement.assumptions??[]),INTERIOR_PROJECTION_SCOPE]}));
  });
}

// Serialize the actor starts, not their current squares. Authored setup
// relocation uses originalActors/actorLocations to preserve the original area.
export function compileInteriorScope(template,arrangement,regions,{originalActors=[],actorLocations=null,baseline=null}={}){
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
  return {version:1,areaId:arrangement.interiorAreaId,label:area.label??area.id,description:INTERIOR_PROJECTION_SCOPE,
    actors:baseline.boundary.actors.map(actor=>({id:actor.id,piece:actor.piece,origin:[...actor.origin],
      start:start(actor.id)?[...start(actor.id)]:null,areaId:owner(actor.id)??null}))};
}

export function interiorActorLocations(scope,history=[]){
  if(!scope)return null;
  const starts=new Map(scope.actors.map(actor=>[actor.id,actor.start]));
  return new Map(trackReleaseInvariantActors(scope.actors,starts,history).filter(state=>state.at&&!state.captured)
    .map(state=>[squareKey(state.at),state.actor.areaId]));
}

export function scopedBlackReplies(board,bounds,{scope=null,history=[],allowBlackPass=true}={}){
  const owners=interiorActorLocations(scope,history);
  const moves=finiteBlackReplies(board,bounds).filter(move=>move.piece==="queensB"||!scope
    ||owners.get(squareKey(move.from))==null||owners.get(squareKey(move.from))===scope.areaId);
  if(allowBlackPass)moves.push({...ABSTRACT_BLACK_PASS});
  return moves;
}
