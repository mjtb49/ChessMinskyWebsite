import {classifyQueenCaptures} from "../../review/components/capture-review.js";

self.onmessage=({data})=>{
  try {self.postMessage({classes:classifyQueenCaptures(...data)});}
  catch(error){self.postMessage({error:error.message});}
};
