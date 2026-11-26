import {localAuditArrangements,compileAuditWhitePolicy} from "../../analysis/search/black-deviation-audit.js";
import {arrangementBoard} from "../deviations/black-deviation-session.js";

export function guardianArrangementPayload(template,arrangement) {
  const board=arrangementBoard(template,arrangement);
  const pieces=[...board].map(([at,piece])=>[...at.split(",").map(Number),piece]);
  return {template,arrangement,pieces,policy:compileAuditWhitePolicy(template,board,arrangement.context,arrangement)};
}

let inventory;
async function load() {
  inventory??=(async()=>{
    const response=await fetch("../../data/templates.json");
    if(!response.ok)throw new Error("Component templates could not be loaded.");
    const {templates}=await response.json();
    return {templates,...localAuditArrangements(templates)};
  })().catch(error=>{inventory=null;throw error;});
  return inventory;
}
if(typeof self!=="undefined")self.onmessage=async({data})=>{
  const {id,kind,source,arrangementId}=data;
  try {
    const loaded=await load();
    if(kind==="inventory") {
      self.postMessage({id,ok:true,inventory:loaded.templates.map(template=>({source:template.source,
        whitePieces:template.pieces.filter(p=>p[2].endsWith("W")).length,
        arrangements:(loaded.arrangements.get(template.source)??[]).map(({id,label})=>({id,label}))}))});return;
    }
    if(kind!=="component")throw new Error("Unknown guardian inspector request.");
    const template=loaded.templates.find(item=>item.source===source);
    const arrangement=loaded.arrangements.get(source)?.find(item=>item.id===arrangementId);
    if(!template || !arrangement)throw new Error("That component arrangement is unavailable.");
    self.postMessage({id,ok:true,...guardianArrangementPayload(template,arrangement)});
  }catch(error){self.postMessage({id,ok:false,message:error.message});}
};
