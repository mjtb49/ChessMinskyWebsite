import { CaptureReview } from "./capture-review.js";
import { reviewFingerprint } from "./review-configurations.js";

export const legacyGateFingerprint="6ba6b025110b1c1f56eaeceed5446a959452280a38e196cc021ca14ab5ce6250";

// Preserve the old combined fixture as an archive. Only the actual gate's
// annotations translate to the normal INC-middle template; the lock, synthetic
// pipes and king prison are not part of that template. Never transplant proofs.
export async function gateAnnotationDefaults(raw,catalogue) {
  if(!raw || catalogue.bindingId!=="inc-middle-down-right") return null;
  const source=new CaptureReview(legacyGateFingerprint); source.import(raw);
  const target=new CaptureReview(await reviewFingerprint(catalogue));
  const inGate=k=>{ const [x,y]=k.split(",").map(Number); return x>=0 && x<=30 && y>=0 && y<=35; };
  const translate=k=>{ const [x,y]=k.split(",").map(Number); return `${x+132},${y}`; };
  for(const [k,v] of source.marks) if(inGate(k)) target.marks.set(translate(k),v);
  const pieces=new Map(catalogue.geometry.pieces.map(([x,y,p])=>[`${x},${y-32}`,p]));
  for(const k of source.ignoredPawns) if(inGate(k) && pieces.get(translate(k))==="pawnsW") target.ignoredPawns.add(translate(k));
  return target.export();
}
