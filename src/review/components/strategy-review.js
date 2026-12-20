import { createGateDemo } from "../../playback/component-demo.js";
import { geometryFingerprint } from "./capture-review.js";
import { groupBishopConfigurations } from "./review-configurations.js";

// Enumerate paths, not just node names: different branches may reach a node
// with different actors. Each replay is legality-checked using the real line.
export async function createPhaseCatalogue(templates, binding, {fingerprintProbes=true}={}) {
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
  // Walk shared prefixes once. Keep each depth in route order so titles,
  // signatures and saved review records retain their breadth-first numbering.
  const depths=[];
  let count=0;
  async function visit(path,prefix) {
    if (path.length>100 || ++count>501) throw new Error("This line needs a bounded review loop definition.");
    (depths[path.length]??=[]).push({path,prefix,node:initial.playback.node,turn:initial.game.turn});
    for(const {edge} of initial.playback.choices) {
      const result=await initial.playback.next(edge.id);
      if(!result.ok) throw new Error(`Invalid main-line phase: ${result.message}`);
      const e=initial.game.history.at(-1);
      const move={from:e.from,to:e.to,piece:e.piece,captured:e.captured??null,phase:"setup",text:result.message};
      await visit([...path,edge.id],[...prefix,move]);
      if(!initial.playback.previous()) throw new Error("Cannot restore the preceding review phase.");
    }
  }
  await visit([],[]);
  const cases=[];
  for(const {path,prefix,node,turn} of depths.flat()) {
    const item={id:`${binding.id}:${path.join("/") || "entry"}`,title:`${cases.length}: ${node} · ${turn} to move`,prefix,steps:[],effect:null,
      conditions:`${binding.label}: main-line node ${node}. ${path.length} prior moves.`,
      exceptions:"Isolated parent template only. External pipes, guards and waiting resources are not certified here.",
      phaseNode:node,route:path};
    if(fingerprintProbes)item.fingerprint=await geometryFingerprint({geometry,item});
    cases.push(item);
  }
  const local = binding.line.bounds, offset=binding.offset;
  return groupBishopConfigurations({geometry,manifest,cases,generic:true,bindingId:binding.id,componentSource:binding.source,
    reviewBounds:{minX:local.minX+offset[0],maxX:local.maxX+offset[0],minY:local.minY+offset[1],maxY:local.maxY+offset[1]},landmarks:{}},binding.source);
}
