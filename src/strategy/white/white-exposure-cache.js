import {cachedExposedSquares} from "./exposed-squares.js";

// One cold calculation per immutable template, including concurrent callers.
// Terminating its worker releases the access flood and hypothetical chains.
export class WhiteExposureCache {
  constructor(WorkerClass=globalThis.Worker,timeoutMs=30000) {
    this.WorkerClass=WorkerClass;this.timeoutMs=timeoutMs;
    this.ready=new WeakMap();
    this.pending=new Map();
    this.closed=false;
  }
  start(template) {
    const worker=new this.WorkerClass(new URL("./white-exposure-worker.js",import.meta.url),{type:"module"});
    let finish,deadline;
    const result=new Promise((resolve,reject)=>{
      finish=(value,error)=>{
        if(this.pending.get(template)?.result!==result)return;
        clearTimeout(deadline);
        worker.onmessage=worker.onerror=worker.onmessageerror=null;
        worker.terminate();this.pending.delete(template);
        if(error){reject(error);return;}
        if(value)this.ready.set(template,value);
        resolve(value);
      };
    });
    this.pending.set(template,{result,cancel:()=>finish(null)});
    worker.onmessage=({data})=>data?.defenses instanceof Map?finish(data):finish(null,new Error(data?.error??"Invalid exposure result."));
    worker.onerror=event=>finish(null,new Error(event.message??"Exposure worker failed."));
    worker.onmessageerror=()=>finish(null,new Error("Unreadable exposure result."));
    deadline=setTimeout(()=>finish(null,new Error("Exposure worker timed out.")),this.timeoutMs);
    // Send only classifier inputs. Viewer templates also have lazy occupancy
    // indexes and rendering metadata which do not belong in the transfer.
    try {
      const {source,width,height,pieces}=template;
      worker.postMessage({source,width,height,pieces});
    } catch(error){finish(null,error);}
    return result;
  }
  async get(template,isCurrent) {
    if(this.closed||!isCurrent())return null;
    if(this.ready.has(template))return this.ready.get(template);
    try{
      const original=await (this.pending.get(template)?.result??this.start(template));
      return this.closed||!isCurrent()?null:original;
    }
    catch{
      if(this.closed||!isCurrent())return null;
      const original=cachedExposedSquares(template);
      this.ready.set(template,original);
      return original;
    }
  }
  cancel(){for(const request of this.pending.values())request.cancel();}
  dispose(){this.closed=true;this.cancel();this.ready=new WeakMap();}
}
