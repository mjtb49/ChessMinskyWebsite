import {indexReleasePrefix} from "../../analysis/components/release-actor-tracking.js";
import {localWhiteMainLineMove} from "../release/white-queen-release.js";
import {chooseWhiteQueenReleaseResponse} from "../release/white-queen-release-response.js";

function expandGeometry(geometry){
  const packed=geometry?.pieces;
  if(!packed?.types)return geometry;
  const {values,types}=packed,pieces=[];
  for(let i=0;i<values.length;i+=3)pieces.push([values[i],values[i+1],types[values[i+2]]]);
  return {...geometry,pieces};
}

function expandPrefix({values,types}){
  const moves=[];
  for(let i=0;i<values.length;i+=5){
    const {piece,captured,side,pass}=types[values[i+4]];
    moves.push({from:[values[i],values[i+1]],to:[values[i+2],values[i+3]],piece,captured,side,pass});
  }
  return moves;
}

// The position-scoped client resends immutable geometry when the component,
// state-queen origin, join or worker changes. Live occupancy travels every turn.
let template,regions,setup,historyPrefix;
self.onmessage=({data})=>{
  try {
    if(!data.reuseTemplate){template=expandGeometry(data.options.template);regions=data.options.regions;}
    const received=expandGeometry(data.options.interiorSetup);
    if(!data.reuseSetup){
      if(received?.parts){
        const {additionalOccupancy,cropBounds,outsideChanges,...original}=received;
        setup=original;
      }else setup=received;
    }
    // The client has checked the exact frozen prefix against the live
    // history. A changed branch, new projection or worker sends it afresh.
    const {prefixLength=0,reuseHistory,packedPrefix}=data;
    if(!reuseHistory)historyPrefix=packedPrefix?expandPrefix(packedPrefix):
      prefixLength?data.options.history.slice(0,prefixLength):null;
    if((reuseHistory||packedPrefix)&&historyPrefix?.length!==prefixLength)throw Error("Missing White release history");
    indexReleasePrefix(historyPrefix,reuseHistory);
    const history=reuseHistory||packedPrefix?historyPrefix.concat(data.options.history):data.options.history;
    const options={...data.options,history,template,regions,interiorSetup:data.reuseSetup?
      {...setup,...received}:received};
    if(options.mainLineMove===undefined)options.mainLineMove=localWhiteMainLineMove(options.template,options.stateQueen,data.board);
    self.postMessage({result:chooseWhiteQueenReleaseResponse(data.board,options).reply});
  }
  catch(error){self.postMessage({error:error.message});}
};
