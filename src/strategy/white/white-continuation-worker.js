import {localWhiteMainLineMove} from "../release/white-queen-release.js";
import {chooseWhiteQueenReleaseResponse} from "../release/white-queen-release-response.js";
// The position-scoped client resends immutable geometry when the component,
// state-queen origin, join or worker changes. Live occupancy travels every turn.
let template,regions,setup;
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
    const options={...data.options,template,regions,interiorSetup:data.reuseSetup?
      {...setup,...data.options.interiorSetup}:data.options.interiorSetup};
    if(options.mainLineMove===undefined)options.mainLineMove=localWhiteMainLineMove(options.template,options.stateQueen,data.board);
    self.postMessage({result:chooseWhiteQueenReleaseResponse(data.board,options).reply});
  }
  catch(error){self.postMessage({error:error.message});}
};
