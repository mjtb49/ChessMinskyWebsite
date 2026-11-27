import {analyzeExposedSquares} from "./exposed-squares.js";

export function originalExposureForPlay(template) {
  const {bounds,defenses}=analyzeExposedSquares(template);
  // The responder needs each original classification and designated square
  // in order. It computes every current capturer from the live sparse board.
  const original=new Map();
  for(const [square,{classification,requiredDefenders,defenders}] of defenses)
    original.set(square,{classification,requiredDefenders,defenders:defenders.map(({from})=>({from}))});
  return {bounds,defenses:original};
}

if(typeof WorkerGlobalScope!=="undefined" && self instanceof WorkerGlobalScope)
  self.onmessage=({data})=>{
    try {self.postMessage(originalExposureForPlay(data));}
    catch(error){self.postMessage({error:error.message});}
  };
