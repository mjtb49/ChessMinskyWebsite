import {localWhiteMainLineMove} from "../release/white-queen-release.js";
import {chooseWhiteQueenReleaseResponse} from "../release/white-queen-release-response.js";
// The position-scoped client resends immutable geometry when the component,
// state-queen origin, join or worker changes. Live occupancy travels every turn.
let template,setup;
self.onmessage=({data})=>{
  try {
    if(!data.reuseTemplate)template=data.options.template;
    if(!data.reuseSetup)setup=data.options.interiorSetup;
    const options={...data.options,template,interiorSetup:data.reuseSetup?
      {...setup,additionalOccupancy:data.options.interiorSetup?.additionalOccupancy}:setup};
    if(options.mainLineMove===undefined)options.mainLineMove=localWhiteMainLineMove(options.template,options.stateQueen,data.board);
    self.postMessage({result:chooseWhiteQueenReleaseResponse(data.board,options).reply});
  }
  catch(error){self.postMessage({error:error.message});}
};
