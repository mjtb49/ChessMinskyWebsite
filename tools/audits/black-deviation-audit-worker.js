import {parentPort,workerData} from "node:worker_threads";
import {compileBlackDeviationAudit} from "../../src/analysis/search/black-deviation-audit.js";

const {templates,options,sources}=workerData,selected=new Set(sources);
compileBlackDeviationAudit(templates,options,row=>parentPort.postMessage({type:"row",row}),{includeSource:source=>selected.has(source)});
parentPort.postMessage({type:"complete"});
