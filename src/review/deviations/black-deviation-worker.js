import {auditBlackDeviation,localAuditArrangements} from "../../analysis/search/black-deviation-audit.js";

// Re-run a deterministic slice on demand. The main page receives at most 100
// witnesses, never a multi-million-record archive or a whole search frontier.
let inventory;
async function templates() {
  inventory??=fetch(new URL("../../data/templates.json",import.meta.url)).then(async response=>{
    if(!response.ok)throw new Error("Component templates could not be loaded.");
    return (await response.json()).templates;
  }).catch(error=>{inventory=null;throw error;});
  return inventory;
}
export function pageArrangements(saved,contexts,fallback) {
  if(!saved)return fallback;
  return saved.map(arrangement=>{
    const context=arrangement.contextId?contexts?.find(item=>item.id===arrangement.contextId):null;
    if(arrangement.contextId&&!context)throw new Error(`Missing adjoining context ${arrangement.contextId} in the saved probe arrangements.`);
    return {...arrangement,...(context?{context}:{})};
  });
}

if(typeof self!=="undefined")self.onmessage=async({data})=>{
  const {id,source,options={},arrangementFilter,arrangements:saved,contexts}=data;
  try {
    const all=await templates(),template=all.find(item=>item.source===source);
    if(!template)throw new Error("Choose a component from the current inventory.");
    self.postMessage({id,type:"progress",message:"Preparing the component's recorded arrangements…"});
    const {arrangements,queenStops}=localAuditArrangements(all);
    self.postMessage({id,type:"progress",message:"Replaying the deterministic search to this page. You can cancel at any time."});
    const result=auditBlackDeviation(template,pageArrangements(saved,contexts,arrangements.get(source)),{
      ...options,maxCases:0,probeOnly:true,probeLimit:Math.min(100,Math.max(1,options.probeLimit??50)),
      probeOffset:Math.max(0,options.probeOffset??0),...(arrangementFilter?{arrangementFilter}:{})
    },queenStops.get(source));
    self.postMessage({id,type:"result",result});
  } catch(error) {self.postMessage({id,type:"error",message:error.message});}
};
