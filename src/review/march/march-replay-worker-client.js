import {PositionStore} from "../../chess/position-store.js";

// Each selection owns its worker. Switching fixtures cancels reconstruction
// before either the assembled board or the resulting history is installed.
export function prepareWorkerReplay(url,payload,record,signal){
  return new Promise((resolve,reject)=>{
    if(signal.aborted){reject(signal.reason);return;}
    const worker=new Worker(url,{type:"module"});
    const cancel=()=>{worker.terminate();reject(signal.reason);};
    signal.addEventListener("abort",cancel,{once:true});
    const finish=(error,result)=>{
      signal.removeEventListener("abort",cancel);worker.terminate();
      if(error)reject(Error(error));else resolve(result);
    };
    worker.onerror=e=>finish(e.message||"The first-departure worker failed.");
    worker.onmessageerror=()=>finish("Could not read the first-departure replay.");
    worker.onmessage=({data:{error,built,replay}})=>{
      if(error)return finish(error);
      try{
        const store=new PositionStore(built.manifest,built.templates,"",built.chunks);
        finish(null,{store,replay,record:{...record,moves:replay.moves,activations:replay.activations}});
      }catch(e){finish(e.message);}
    };
    worker.postMessage(payload);
  });
}
