import {localWhiteMainLineMove} from "./white-queen-release.js";
import {chooseWhiteQueenReleaseResponse} from "./white-queen-release-response.js";
// Reuse template identity across structured-cloned requests so the planner's
// bounded geometry and exact-position caches survive ordinary game turns.
const templates=new Map();
self.onmessage=({data})=>{
  try {
    const signature=JSON.stringify(data.options.template);
    if(!templates.has(signature)) {
      templates.set(signature,data.options.template);
      if(templates.size>4)templates.delete(templates.keys().next().value);
    }
    const options={...data.options,template:templates.get(signature)};
    if(options.mainLineMove===undefined)options.mainLineMove=localWhiteMainLineMove(options.template,options.stateQueen,data.board);
    self.postMessage({result:chooseWhiteQueenReleaseResponse(data.board,options).reply});
  }
  catch(error){self.postMessage({error:error.message});}
};
