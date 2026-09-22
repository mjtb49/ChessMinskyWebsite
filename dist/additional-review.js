// Review-only inventory. Never register these fixtures as machine-playback lines.
import { instructionLines } from "./instruction-lines.js";
import { componentLineBindings } from "./component-lines.js";
import { throughRouteBindings } from "./through-route-review.js";
import { createPhaseCatalogue } from "./strategy-review.js";
import { geometryFingerprint } from "./capture-review.js";
import {registerGuardRays} from "./external-review-guards.js";
import {HORIZONTAL_CONNECTOR,connectorReviewContexts} from "./connector-review-context.js";

const INC_TOP = "State Caps/INC State Top.txt";
const key = p => p.slice(0,2).join(",");

export function additionalReviewEntries(templates) {
  const covered=new Set([...componentLineBindings,...throughRouteBindings].map(b=>b.source));
  const entries=templates.filter(t=>!t.source.startsWith("Single Pieces/") && (!covered.has(t.source) || t.source===INC_TOP)).map(t=>({
    id:`inventory:${t.source}`,source:t.source,through:false,
    label:`${t.source===INC_TOP ? "INC / WHITE top · including upward exits" : t.source.replace(/\.txt$/,"").replaceAll("/"," · ")}${t.source.startsWith("Single Pieces/") ? " · building block only" : ""}`,
  }));
  return entries;
}

// Translate the existing instruction graphs into local arrangements, not a
// Cartesian product of bishop positions. Artificial, disjoint origins here are
// identifiers for template ownership ONLY; no synthetic machine is played.
export function instructionReviewArrangements(templates) {
  const specs=[
    ["increment","INC",null],
    ["jump if zero & decrement","JZDEC","State Blocks/JZ.txt"],
    ["readblack","Black Input","State Blocks/Black input gate.txt"],
    ["halt","HALT",null],
  ];
  const states=[],components=[],parts=[];
  for(const [state,[kind,stem,core]] of specs.entries()) {
    states.push([state,0,0,0,0,0,[kind,0,[0,0]]]);
    const sources=[`State Caps/${stem} State Top.txt`,`Misc/${stem} State Middle.txt`,`State Caps/${stem} State Bottom.txt`,
      ...(core?[core]:[]),...(kind!=="halt"?["State Blocks/Gate Bottom to Top.txt"]:[])];
    for(const source of sources) {
      const index=templates.findIndex(t=>t.source===source);
      if(index<0) throw new Error(`Missing instruction review template: ${source}`);
      const part={source,index,x:0,y:-1000*parts.length,state};
      parts.push(part); components.push([index,part.x,part.y,[state]]);
    }
  }
  const manifest={states,overview:{components}};
  const arrangements=new Map();
  const remember=(part,changes,label,witness)=>{
    const list=arrangements.get(part.source)??new Map(); arrangements.set(part.source,list);
    const setup=[...changes].sort(([a],[b])=>a.localeCompare(b));
    const id=JSON.stringify(setup);
    if(!list.has(id)) list.set(id,{setup,label,witness});
  };
  for(const instance of instructionLines(manifest,templates)) {
    const localParts=parts.filter(p=>p.state===instance.state[0]);
    const owner=point=>localParts.find(p=>point[0]>=p.x && point[0]<p.x+templates[p.index].width && point[1]>=p.y && point[1]<p.y+templates[p.index].height);
    const actors=Object.fromEntries(Object.entries(instance.line.actors).filter(([,a])=>!a.external).map(([id,a])=>[id,instance.square(a.start)]));
    const queue=[{node:instance.line.start,actors,changes:localParts.map(()=>new Map()),path:[]}],visited=new Set();
    while(queue.length) {
      const current=queue.shift();
      const signature=JSON.stringify([current.node,current.actors,current.changes.map(m=>[...m])]);
      if(visited.has(signature)) continue;
      visited.add(signature);
      if(visited.size>1000) throw new Error("Instruction review graph exceeds its bounded phase budget.");
      localParts.forEach((part,i)=>remember(part,current.changes[i],`${instance.line.title} · ${current.node}`,{line:instance.line.id,path:current.path}));
      for(const edge of instance.line.nodes[current.node].edges) {
        // A completed White win is not a Black defensive review position.
        if(edge.capture==="kingsB") continue;
        const next={node:edge.next,actors:{...current.actors},changes:current.changes.map(m=>new Map(m)),path:[...current.path,edge.id]};
        const from=current.actors[edge.actor];
        const to=typeof edge.to==="string" ? instance.square(edge.to) : edge.to.actor ? current.actors[edge.to.actor] : null;
        const set=(point,piece)=>{
          if(!point) return;
          const part=owner(point); if(!part) throw new Error("Named local actor left the component inventory.");
          const local=[point[0]-part.x,point[1]-part.y], square=key(local);
          const original=templates[part.index].pieces.find(p=>key(p)===square)?.[2]??null;
          const changes=next.changes[localParts.indexOf(part)];
          if(piece===original) changes.delete(square); else changes.set(square,piece);
        };
        const actor=instance.line.actors[edge.actor];
        if(edge.actor!=="stateQueen") { set(from,null); set(to,actor.piece); }
        else if(edge.capture) set(to,null);
        next.actors[edge.actor]=to;
        queue.push(next);
      }
    }
  }
  return new Map([...arrangements].map(([source,items])=>[source,[...items.values()]]));
}

export function snapshotReviewGeometry(catalogue,item) {
  if(!item.setup) return structuredClone(catalogue.geometry);
  const pieces=new Map(catalogue.geometry.pieces.map(([x,y,p])=>[`${x},${y-32}`,p]));
  for(const [square,piece] of item.setup) {
    if(piece===null) pieces.delete(square); else pieces.set(square,piece);
  }
  const result={...catalogue.geometry,pieces:[...pieces].map(([square,p])=>[...square.split(",").map(Number),p]).map(([x,y,p])=>[x,y+32,p])};
  result.pieceCount=result.pieces.length;
  return result;
}

export function matchesReviewConfiguration(configuration,pieces) {
  const bishops=pieces.filter(p=>p[2]==="bishopsB").map(key).sort();
  if(JSON.stringify(configuration.bishops)!==JSON.stringify(bishops)) return false;
  if(!configuration.context) return true;
  const board=new Map(pieces.map(p=>[key(p),p[2]]));
  return configuration.context.every(([square,piece])=>(board.get(square)??null)===piece);
}

export async function createAdditionalReviewCatalogue(templates,entry,arrangements=instructionReviewArrangements(templates)) {
  const template=templates.find(t=>t.source===entry.source);
  if(!template) throw new Error(`Missing review source: ${entry.source}`);
  const inherited=entry.source===INC_TOP ? await createPhaseCatalogue(templates,componentLineBindings.find(b=>b.source===INC_TOP)) : null;
  const queen=inherited?.manifest.markers.whiteQueenStart ?? [template.width+2,2];
  const bounds=inherited?.manifest.bounds ?? {minX:0,minY:0,maxX:template.width+4,maxY:Math.max(template.height,5)};
  const geometry=inherited?.geometry ?? {source:`Inventory review: ${entry.source}`,width:bounds.maxX+1,height:bounds.maxY+33,
    pieceCount:template.pieces.length+1,pieces:[...template.pieces,[...queen,"queensW"]].map(([x,y,p])=>[x,y+32,p])};
  const manifest=inherited?.manifest ?? {id:entry.id,label:entry.label,tutorial:true,pieceCount:geometry.pieceCount,bounds,chunkSize:16384,
    maxComponentWidth:geometry.width,maxComponentHeight:geometry.height,chunks:{"0,-1":{file:"in-memory"}},
    lines:[],registerRays:{},states:[],stateEntries:[],startState:null,fiftyMoveRule:false,
    markers:{whiteQueenStart:queen,registerQueens:[]},kings:{white:[],black:[]},overview:{components:[],walls:[]}};
  const fixed=geometry.pieces.filter(([x,y,p])=>!(p==="queensW" && x===queen[0] && y-32===queen[1]));
  const annotationFingerprint=inherited?.annotationFingerprint ?? await geometryFingerprint({version:1,componentSource:entry.source,fixed});
  let recipes=arrangements.get(entry.source) ?? [{setup:[],label:"Static arrangement",witness:null}];
  let connector=null;
  if(entry.source===HORIZONTAL_CONNECTOR) {
    connector=connectorReviewContexts(templates); recipes=connector.recipes;
    bounds.minX=Math.min(bounds.minX,connector.crop.minX); bounds.maxX=Math.max(bounds.maxX,connector.crop.maxX);
    bounds.minY=Math.min(bounds.minY,connector.crop.minY); bounds.maxY=Math.max(bounds.maxY,connector.crop.maxY);
  }
  // Non-bishop context matters in BLACK (queen on X) and HALT (king/pawn).
  // Include the union of changed context squares in *every* configuration so
  // the initial arrangement cannot also match a later one.
  const base=new Map(fixed.map(([x,y,p])=>[`${x},${y-32}`,p]));
  const contextKeys=[...new Set(recipes.flatMap(r=>r.setup.filter(([square,piece])=>piece!=="bishopsB" && base.get(square)!=="bishopsB").map(([square])=>square)))].sort();
  const catalogue={geometry,manifest,cases:[],configurations:[],annotationFingerprint,generic:true,inventory:true,
    // HALT's king is local, so an assumed external king wait would be unsound.
    bindingId:entry.id,componentSource:entry.source,pawnChainReview:!inherited && !entry.source.includes("HALT"),
    reviewBounds:{minX:0,minY:0,maxX:template.width,maxY:template.height},landmarks:{}};
  if(registerGuardRays[entry.source]) catalogue.contextNote="Choose the recapture diagonal for this arrangement. The choice is saved with this position, not a separate scenario. It asserts availability when the relevant sacrifice or pawn recapture can occur, not continuous guarding throughout the passage. ";
  if(connector) {
    catalogue.captureBounds={minX:0,maxX:43,minY:62,maxY:70};
    catalogue.reviewBounds={minX:-8,maxX:51,minY:54,maxY:78};
    catalogue.contextNote="Shaded pieces are real adjoining geometry; only the outlined connector is being approved. Choose first/second connector. The outer collar is finite: chains that reach its cut boundary remain unresolved, not contained.";
    catalogue.contextBoundary=connector.crop;
  }
  const seen=new Set();
  for(const recipe of recipes) {
    const item={id:`${entry.id}:${catalogue.cases.length}`,title:recipe.label,setup:recipe.setup,witness:recipe.witness,contextWitness:recipe.contextWitness,prefix:[],steps:[],effect:null,
      conditions:recipe.witness ? "Local arrangement extracted from the recorded instruction graph. The probe queen is illustrative; approval is independent of approach and turn."
        : "Static template arrangement. Approve only the local capture policy; there is no assumed main-line queen stop here.",
      exceptions:"External register guards, component joins, lock selection and king waiting resources are separate obligations. This snapshot does not certify those contexts or enable an opponent."
        +(entry.source.startsWith("Single Pieces/") ? " A single-piece building block does NOT certify the barriers or rays assembled from it." : "")
        +(entry.source.includes("HALT") ? " HALT is winning for White: this is not a claim that Black can refute every deviation. Automatic pawn chains with assumed external king waits are disabled here." : "")};
    const pieces=snapshotReviewGeometry(catalogue,item).pieces.map(([x,y,p])=>[x,y-32,p]);
    const bishops=pieces.filter(p=>p[2]==="bishopsB").map(key).sort();
    const board=new Map(pieces.map(p=>[key(p),p[2]]));
    const context=contextKeys.map(square=>[square,board.get(square)??null]);
    const fingerprint=await geometryFingerprint({version:1,geometry:annotationFingerprint,bishops,...(context.length?{context}: {})});
    if(seen.has(fingerprint)) continue;
    seen.add(fingerprint);
    item.configurationId=`bishops:${fingerprint}`; item.configurationFingerprint=fingerprint;
    if(connector) item.exceptions+=" "+catalogue.contextNote;
    item.fingerprint=await geometryFingerprint({geometry,item});
    catalogue.cases.push(item);
    const moved=recipe.setup.filter(([,p])=>p==="bishopsB").map(([square])=>`B (${square})`);
    const contextLabel=context.filter(([,p])=>p==="queensB").map(([square])=>`register queen (${square})`);
    const haltLabel=entry.source==="State Caps/HALT State Top.txt" ? `King (${context.find(([,p])=>p==="kingsB")[0]}) · entrance pawn ${board.has("24,16") ? "intact" : "captured"}` : null;
    catalogue.configurations.push({id:item.configurationId,representative:item.id,bishops,...(context.length?{context}: {}),probes:[item.id],
      label:connector ? recipe.label : haltLabel ?? (contextKeys.length ? `${[...moved,...contextLabel].join(", ") || "Initial / restored arrangement"}${contextLabel.length ? "" : " · register queen outside"}`
        : moved.length ? moved.join("; ") : "Initial / restored arrangement")});
  }
  return catalogue;
}
