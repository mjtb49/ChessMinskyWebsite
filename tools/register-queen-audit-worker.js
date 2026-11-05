import {parentPort,workerData} from "node:worker_threads";
import {compileRegisterQueenAudit} from "../dist/register-queen-audit.js";
const {templates,options,sources}=workerData,selected=new Set(sources);
for(const template of templates)if(selected.has(template.source))
  for(const row of compileRegisterQueenAudit([template],options).templates)parentPort.postMessage({type:"row",row});
parentPort.postMessage({type:"complete"});
