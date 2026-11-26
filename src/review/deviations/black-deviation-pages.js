// The worker is terminated on cancellation, including a long synchronous search.
// Stale responses cannot replace a newer component or page selection.
export function createDeviationPageClient({createWorker=()=>new Worker(new URL("./black-deviation-worker.js",import.meta.url),{type:"module"})}={}) {
  let active=null,sequence=0;
  const cancel=()=>{
    if(!active)return;
    const job=active;active=null;job.worker.terminate();job.resolve({cancelled:true});
  };
  return {
    cancel,
    request(parameters,onProgress=()=>{}) {
      cancel();
      return new Promise((resolve,reject)=>{
        let worker;
        try {worker=createWorker();}catch(error){reject(error);return;}
        const job={worker,resolve,id:++sequence};active=job;
        const finish=(value,error)=>{if(active!==job)return;active=null;worker.terminate();error?reject(error):resolve(value);};
        worker.onmessage=({data})=>{
          if(active!==job || data.id!==job.id)return;
          if(data.type==="progress")onProgress(data.message);
          else if(data.type==="result")finish(data.result);
          else if(data.type==="error")finish(null,new Error(data.message));
        };
        worker.onerror=event=>finish(null,new Error(event.message??"Scenario worker failed."));
        worker.onmessageerror=()=>finish(null,new Error("Could not read the scenario worker response."));
        try {worker.postMessage({...parameters,id:job.id});}
        catch(error){finish(null,error);}
      });
    },
  };
}
