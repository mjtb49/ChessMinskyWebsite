import {parentPort,workerData} from "node:worker_threads";
import {compileWhiteQueenReleaseAudit} from "../dist/white-queen-release-audit.js";
import {releaseAuditPhaseCache} from "./compile-white-queen-release-audit.js";

const {templates,options,sources,phaseCheckpoints,runtimeFingerprint}=workerData;
const selected=new Set(sources);
const cache=phaseCheckpoints?releaseAuditPhaseCache(phaseCheckpoints,runtimeFingerprint):{};
compileWhiteQueenReleaseAudit(templates,options,row=>parentPort.postMessage({type:"row",row}),{
  ...cache,includeSource:source=>selected.has(source),
  onProgress:phase=>parentPort.postMessage({type:"progress",phase}),
});
parentPort.postMessage({type:"complete"});
