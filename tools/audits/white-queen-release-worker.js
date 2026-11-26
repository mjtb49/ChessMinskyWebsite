import {parentPort,workerData} from "node:worker_threads";
import {auditWhiteQueenRelease,inventoryWhiteQueenInteriorSetups} from "../../src/analysis/search/white-queen-release-audit.js";

parentPort.on("message",job=>{
  if(!job){parentPort.close();return;}
  const {template,regions,arrangement,setupArrangements,empty}=job;
  const {options}=workerData;
  if(setupArrangements){
    const inventory=inventoryWhiteQueenInteriorSetups(template,setupArrangements);
    parentPort.postMessage({inventory,empty:empty?auditWhiteQueenRelease(template,[],options,{regions}):null});
  }else{
    const row=auditWhiteQueenRelease(template,[arrangement],options,{regions});
    const progress={source:template.source,arrangementId:arrangement.id,...row.coverage.arrangementCoverage[0]};
    parentPort.postMessage({row,progress});
  }
});
