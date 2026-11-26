import {localAuditArrangements,compileAuditWhitePolicy} from "../../analysis/search/black-deviation-audit.js";
import {isDeviationComponent,deviationRegions,deviationContext,registerQueenBudget,serializeDeviationRegions} from "../../analysis/components/black-deviation-regions.js";
import {arrangementBoard} from "./black-deviation-session.js";
import {chooseWhiteQueenReleaseResponse} from "../../strategy/release/white-queen-release-response.js";
import {whiteQueenInteriorConfigurations,auditWhiteQueenRelease} from "../../analysis/search/white-queen-release-audit.js";

let inventory;
const releaseTemplates=new Map();
async function load() {
  inventory??=(async()=>{
    const response=await fetch("../../data/templates.json");if(!response.ok)throw new Error("Component templates could not be loaded.");
    const {templates}=await response.json(),local=localAuditArrangements(templates);
    return {templates:templates.filter(isDeviationComponent),...local};
  })().catch(error=>{inventory=null;throw error;});
  return inventory;
}

self.onmessage=async({data})=>{
  const {id,kind,source,arrangementId}=data;
  try {
    if(kind==="release") {
      // Keep exact template identities stable across structured-cloned turns so
      // bounded planner caches are reusable, without retaining every component.
      const signature=JSON.stringify(data.context.options.template);
      if(!releaseTemplates.has(signature)){
        releaseTemplates.set(signature,data.context.options.template);
        if(releaseTemplates.size>4)releaseTemplates.delete(releaseTemplates.keys().next().value);
      }
      const options={...data.context.options,template:releaseTemplates.get(signature)};
      self.postMessage({id,ok:true,reply:chooseWhiteQueenReleaseResponse(new Map(data.context.board),options).reply});
      return;
    }
    const loaded=await load();
    if(kind==="inventory") {
      self.postMessage({id,ok:true,inventory:loaded.templates.map(template=>({source:template.source,
        arrangements:(loaded.arrangements.get(template.source)??[]).map(({id,label})=>({id,label})),queenBudget:registerQueenBudget(template)}))});
      return;
    }
    const template=loaded.templates.find(item=>item.source===source);
    if(!template)throw new Error("Unknown component.");
    if(kind==="configuration-page") {
      const arrangements=(loaded.arrangements.get(source)??[]).filter(item=>!arrangementId||item.id===arrangementId);
      const page=whiteQueenInteriorConfigurations(template,arrangements,{offset:data.offset??0,limit:8,includeDeferredGuards:data.includeDeferredGuards!==false});
      const limits={isolateInteriors:true,allowBlackPass:true,...(data.budget==="standard"?{maxNodes:32,maxEdges:256,maxPlies:24,maxPlanNodes:64}:{maxNodes:4,maxEdges:32,maxPlies:20,maxPlanNodes:32})};
      const regions=data.audit?deviationRegions(template,loaded.queenStops.get(source)??[]):null;
      const results=data.audit?page.configurations.map(configuration=>auditWhiteQueenRelease(template,[configuration],limits,{regions})):null;
      self.postMessage({id,ok:true,page,results,limits});return;
    }
    if(kind!=="component"&&kind!=="configuration")throw new Error("Unknown sandbox worker request.");
    const arrangement=kind==="configuration"?data.configuration:loaded.arrangements.get(source)?.find(item=>item.id===arrangementId);
    if(!arrangement)throw new Error("Unknown local arrangement.");
    const initial=arrangementBoard(template,arrangement);
    self.postMessage({id,ok:true,template,arrangement,policy:compileAuditWhitePolicy(template,initial,arrangement.context,arrangement),
      queenStops:[...new Map([...(loaded.queenStops.get(source)??[]),...(arrangement.stateQueenOrigin?[arrangement.stateQueenOrigin]:[])].map(at=>[at.join(","),at])).values()],
      ...(kind==="configuration"?{stateQueen:arrangement.stateQueenOrigin}:{}),
      regions:serializeDeviationRegions(deviationRegions(template,loaded.queenStops.get(source)??[])),context:deviationContext(source),queenBudget:registerQueenBudget(template)});
  } catch(error){self.postMessage({id,ok:false,message:error.message});}
};
