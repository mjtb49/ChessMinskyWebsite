import {localWhiteMainLineMove} from "../release/white-queen-release.js";
import {chooseWhiteQueenReleaseResponse} from "../release/white-queen-release-response.js";
// The position-scoped client resends immutable geometry when the component,
// state-queen origin, join or worker changes. Live occupancy travels every turn.
let template,regions,setup,historyPrefix;
self.onmessage=({data})=>{
  try {
    if(!data.reuseTemplate){template=data.options.template;regions=data.options.regions;}
    if(!data.reuseSetup){
      const received=data.options.interiorSetup;
      if(received?.parts){
        const {additionalOccupancy,cropBounds,outsideChanges,...original}=received;
        setup=original;
      }else setup=received;
    }
    // The client has checked the exact frozen prefix against the live
    // history. A changed branch, new projection or worker sends it afresh.
    const {prefixLength=0,reuseHistory}=data;
    if(reuseHistory&&historyPrefix?.length!==prefixLength)throw Error("Missing White release history");
    const history=reuseHistory?historyPrefix.concat(data.options.history):data.options.history;
    if(!reuseHistory)historyPrefix=prefixLength?history.slice(0,prefixLength):null;
    const options={...data.options,history,template,regions,interiorSetup:data.reuseSetup?
      {...setup,...data.options.interiorSetup}:data.options.interiorSetup};
    if(options.mainLineMove===undefined)options.mainLineMove=localWhiteMainLineMove(options.template,options.stateQueen,data.board);
    self.postMessage({result:chooseWhiteQueenReleaseResponse(data.board,options).reply});
  }
  catch(error){self.postMessage({error:error.message});}
};
