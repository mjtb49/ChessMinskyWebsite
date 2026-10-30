import {localAuditArrangements,compileAuditWhitePolicy} from "./black-intrusion-audit.js";
import {isIntrusionComponent,intrusionRegions,intrusionContext,registerQueenBudget,serializeIntrusionRegions} from "./black-intrusion-regions.js";
import {arrangementBoard} from "./black-deviation-session.js";

let inventory;
async function load() {
  inventory??=(async()=>{
    const response=await fetch("./data/templates.json");if(!response.ok)throw new Error("Component templates could not be loaded.");
    const {templates}=await response.json(),local=localAuditArrangements(templates);
    return {templates:templates.filter(isIntrusionComponent),...local};
  })().catch(error=>{inventory=null;throw error;});
  return inventory;
}

self.onmessage=async({data})=>{
  const {id,kind,source,arrangementId}=data;
  try {
    const loaded=await load();
    if(kind==="inventory") {
      self.postMessage({id,ok:true,inventory:loaded.templates.map(template=>({source:template.source,
        arrangements:(loaded.arrangements.get(template.source)??[]).map(({id,label})=>({id,label})),queenBudget:registerQueenBudget(template)}))});
      return;
    }
    if(kind!=="component")throw new Error("Unknown sandbox worker request.");
    const template=loaded.templates.find(item=>item.source===source);
    if(!template)throw new Error("Unknown component.");
    const arrangement=loaded.arrangements.get(source)?.find(item=>item.id===arrangementId);
    if(!arrangement)throw new Error("Unknown local arrangement.");
    const initial=arrangementBoard(template,arrangement);
    self.postMessage({id,ok:true,template,arrangement,policy:compileAuditWhitePolicy(template,initial,arrangement.context,arrangement),
      regions:serializeIntrusionRegions(intrusionRegions(template,loaded.queenStops.get(source)??[])),context:intrusionContext(source),queenBudget:registerQueenBudget(template)});
  } catch(error){self.postMessage({id,ok:false,message:error.message});}
};
