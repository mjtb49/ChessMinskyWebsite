import { geometryFingerprint } from "./capture-review.js";
import { configurationKey, reviewFingerprint } from "./review-configurations.js";
import { BISHOP_LOCK_SOURCE, supportsPawnChainReview } from "./pawn-chain-ports.js";
import {configurationGuardContext} from "./external-review-guards.js";

// Direction changes do not change the strategy. NE and NW repeated pipes do
// have different piece arrangements, so their repetition vectors stay distinct.
export function reviewEntries(componentBindings, throughBindings) {
  const entries=componentBindings.map(b=>({id:b.id,binding:b,through:false,
    label:`${b.source.includes("Transition Entrance") ? "Pending redesign · " : ""}${b.label} · ${b.id}`}));
  const groups=new Map();
  for (const b of throughBindings) {
    const key=JSON.stringify([b.source,b.repeat??null]);
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(b);
  }
  for (const bindings of groups.values()) {
    const binding=bindings[0];
    const label=binding.source.split("/").at(-1).replace(/\.txt$/,"");
    const orientation=binding.repeat ? ` · ${binding.repeat[0]===0 ? "vertical" : binding.repeat[0]>0 ? "NE" : "NW"} · 33 quanta` : "";
    entries.push({id:`through:${binding.id}`,binding,through:true,approaches:bindings,
      label:`${label}${orientation} · all approaches`});
  }
  return entries;
}

export async function reviewPolicySignature(catalogue,item,review) {
  const {externalGuards}=configurationGuardContext(catalogue,item,review);
  // Only newly extended lock/pipe policies need new sign-offs. Keep all other
  // component approvals (including the 50-move components) unchanged.
  const policyReviewVersion=catalogue.componentSource===BISHOP_LOCK_SOURCE ? 8
    : catalogue.componentSource?.startsWith("Transitions/") ? 6 : supportsPawnChainReview(catalogue) ? 4 : 2;
  return geometryFingerprint({policyReviewVersion,
    ...(externalGuards.length ? {externalGuards} : {}),
    ...(catalogue.contextBoundary ? {contextBoundary:catalogue.contextBoundary,captureBounds:catalogue.captureBounds} : {}),
    configuration:item.configurationFingerprint??item.fingerprint,marks:[...review.marks].sort(),
    forbidden:review.configurationUnsafe[configurationKey(item)]??[],ignored:[...review.ignoredPawns].sort()});
}

// Find the next unique, approvable arrangement, wrapping once. No approvals
// or markings are written by navigation; duplicated routes share one queue slot.
export async function nextUnreviewed(entries,getCatalogue,getReview,current) {
  const queue=[],seen=new Set();
  for (const entry of entries) {
    const catalogue=await getCatalogue(entry.id);
    if (catalogue.pendingRedesign) continue;
    const fingerprint=await reviewFingerprint(catalogue);
    const cases=catalogue.configurations ? catalogue.configurations.map(c=>catalogue.cases.find(i=>i.id===c.representative)) : catalogue.cases;
    for (const item of cases) {
      const key=`${fingerprint}/${configurationKey(item)}`;
      if (seen.has(key)) continue;
      seen.add(key); queue.push({entryId:entry.id,catalogue,item,fingerprint,key});
    }
  }
  const currentKey=`${current.fingerprint}/${current.configuration}`;
  const start=queue.findIndex(c=>c.key===currentKey),reviews=new Map();
  for (let step=1;step<=queue.length;step++) {
    const candidate=queue[(start+step)%queue.length];
    if (!reviews.has(candidate.fingerprint)) reviews.set(candidate.fingerprint,await getReview(candidate.catalogue));
    const review=reviews.get(candidate.fingerprint);
    if (review.phaseReviews[configurationKey(candidate.item)]!==await reviewPolicySignature(candidate.catalogue,candidate.item,review))
      return {...candidate,same:candidate.key===currentKey};
  }
  return null;
}
