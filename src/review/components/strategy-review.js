import { createGateDemo } from "../../playback/component-demo.js";
import { geometryFingerprint } from "./capture-review.js";
import { groupBishopConfigurations } from "./review-configurations.js";

// Enumerate paths, not just node names: different branches may reach a node
// with different actors. Each replay is legality-checked using the real line.
export async function createPhaseCatalogue(templates, binding) {
  const initial = await createGateDemo(templates,binding);
  const b = { ...initial.store.manifest.bounds };
  for (const p of [initial.store.manifest.markers.whiteQueenStart,initial.store.manifest.markers.clockPawnStart].filter(Boolean)) {
    b.minX=Math.min(b.minX,p[0]); b.maxX=Math.max(b.maxX,p[0]+1); b.minY=Math.min(b.minY,p[1]); b.maxY=Math.max(b.maxY,p[1]+1);
  }
  await initial.store.ensureBounds(b);
  const visible = initial.store.visiblePieces(b,initial.game.removed,initial.game.dynamic);
  if (visible.truncated) throw new Error("Component fixture exceeds the finite review limit.");
  const geometry = { source:`Strategy review: ${binding.source} / ${binding.id}`,width:b.maxX+1,height:b.maxY+33,
    pieceCount:visible.pieces.length,pieces:visible.pieces.map(([x,y,p])=>[x,y+32,p]) };
  const manifest = { ...structuredClone(initial.store.manifest),id:`review-${binding.id}`,bounds:b,
    maxComponentWidth:geometry.width,maxComponentHeight:geometry.height,chunks:{"0,-1":{file:"in-memory"}},fiftyMoveRule:false };
  const cases=[], queue=[[]];
  while(queue.length) {
    const path=queue.shift();
    if (path.length>100 || cases.length>500) throw new Error("This line needs a bounded review loop definition.");
    const demo=await createGateDemo(templates,binding);
    const prefix=[];
    for(const edgeId of path) {
      const result=await demo.playback.next(edgeId);
      if(!result.ok) throw new Error(`Invalid main-line phase: ${result.message}`);
      const e=demo.game.history.at(-1);
      prefix.push({from:e.from,to:e.to,piece:e.piece,captured:e.captured??null,phase:"setup",text:result.message});
    }
    const item={id:`${binding.id}:${path.join("/") || "entry"}`,title:`${cases.length}: ${demo.playback.node} · ${demo.game.turn} to move`,prefix,steps:[],effect:null,
      conditions:`${binding.label}: main-line node ${demo.playback.node}. ${path.length} prior moves.`,
      exceptions:"Isolated parent template only. External pipes, guards and waiting resources are not certified here.",
      phaseNode:demo.playback.node,route:path};
    item.fingerprint=await geometryFingerprint({geometry,item}); cases.push(item);
    for(const choice of demo.playback.choices) queue.push([...path,choice.edge.id]);
  }
  const local = binding.line.bounds, offset=binding.offset;
  return groupBishopConfigurations({geometry,manifest,cases,generic:true,bindingId:binding.id,componentSource:binding.source,
    reviewBounds:{minX:local.minX+offset[0],maxX:local.maxX+offset[0],minY:local.minY+offset[1],maxY:local.maxY+offset[1]},landmarks:{}},binding.source);
}
