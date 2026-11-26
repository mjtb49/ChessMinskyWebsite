import { geometryFingerprint } from "./capture-review.js";

// Review assumptions concern a component configuration, not the queen's
// hypothetical placement or the turn. Keep concrete probe histories separate.
export async function groupBishopConfigurations(catalogue, componentSource) {
  const queen=catalogue.manifest.markers.whiteQueenStart;
  const fixed=catalogue.geometry.pieces.filter(([x,y,p])=>!(p==="queensW" && x===queen[0] && y-32===queen[1]));
  catalogue.annotationFingerprint=await geometryFingerprint({version:1,componentSource,fixed});
  const initial=new Set(fixed.filter(p=>p[2]==="bishopsB").map(([x,y])=>`${x},${y-32}`));
  const groups=new Map();
  for(const item of catalogue.cases) {
    const bishops=new Set(initial);
    for(const m of item.prefix) {
      if(m.captured==="bishopsB") bishops.delete(m.to.join(","));
      if(m.piece==="bishopsB") { bishops.delete(m.from.join(",")); bishops.add(m.to.join(",")); }
    }
    const fingerprint=await geometryFingerprint({version:1,geometry:catalogue.annotationFingerprint,bishops:[...bishops].sort()});
    item.configurationId=`bishops:${fingerprint}`;
    item.configurationFingerprint=fingerprint;
    if(!groups.has(fingerprint)) groups.set(fingerprint,{id:item.configurationId,representative:item.id,bishops:[...bishops].sort(),probes:[]});
    groups.get(fingerprint).probes.push(item.id);
  }
  catalogue.configurations=[...groups.values()];
  return catalogue;
}

export const reviewFingerprint = catalogue => catalogue.annotationFingerprint ?? geometryFingerprint(catalogue.geometry);
export const configurationKey = item => item.configurationId ?? item.id;
