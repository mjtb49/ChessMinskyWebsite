import {parentPort,workerData} from "node:worker_threads";
import {compileRegisterQueenAudit} from "../../src/analysis/search/register-queen-audit.js";
parentPort.on("message",template=>{
  if(!template){parentPort.close();return;}
  const {templates:rows}=compileRegisterQueenAudit([template],workerData.options);
  parentPort.postMessage(rows[0]??null);
});
