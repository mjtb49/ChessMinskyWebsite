import { geometryFingerprint } from "./capture-review.js";
import { configurationKey, reviewFingerprint } from "./review-configurations.js";
import { BISHOP_LOCK_SOURCE, supportsPawnChainReview } from "./pawn-chain-ports.js";
import {configurationGuardContext} from "./external-review-guards.js";
import {REVIEW_CAMPAIGN} from "./review-campaign.js";
import {componentName} from "./component-names.js";
import {reviewOptionLabel} from "./review-labels.js";

// Direction changes do not change the strategy. NE and NW repeated pipes do
// have different piece arrangements, so their repetition vectors stay distinct.
export function reviewEntries(componentBindings, throughBindings) {
  const entries=componentBindings.map(b=>({id:b.id,binding:b,through:false,
    label:`${b.label} · ${b.id}`}));
  const groups=new Map();
  for (const b of throughBindings) {
    const key=JSON.stringify([b.source,b.repeat??null]);
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(b);
  }
  for (const bindings of groups.values()) {
    const binding=bindings[0];
    const label=componentName(binding.source);
    const orientation=binding.repeat ? ` · ${binding.repeat[0]===0 ? "vertical" : binding.repeat[0]>0 ? "NE" : "NW"}` : "";
    entries.push({id:`through:${binding.id}`,binding,through:true,approaches:bindings,
      label:reviewOptionLabel(`${label}${orientation} · all approaches`,binding.repeat?"33 quanta":null)});
  }
  return entries;
}

export async function reviewPolicySignature(catalogue,item,review) {
  const {externalGuards}=configurationGuardContext(catalogue,item,review);
  // Local policy versions describe the checker; the campaign additionally
  // requires a deliberate fresh sign-off for both new and unchanged components.
  const policyReviewVersion=catalogue.componentSource===BISHOP_LOCK_SOURCE ? 8
    : catalogue.componentSource?.startsWith("transitions/") ? 6 : supportsPawnChainReview(catalogue) ? 4 : 2;
  // Revoke only the four transition-entrance templates after the author's
  // audit found a construction error. Keep every other current sign-off valid.
  const entranceCorrection=/^transitions\/transition_entrance_[rl](?:_with_white_input)?\.txt$/.test(catalogue.componentSource??"");
  return geometryFingerprint({reviewCampaign:REVIEW_CAMPAIGN,policyReviewVersion,
    ...(entranceCorrection ? {entranceCorrection:"2026-09-24-v1"} : {}),
    ...(review.ignoredBlackPawns?.size ? {ignoredBlackPawns:[...review.ignoredBlackPawns].sort(),blackPawnPolicy:"inert-white-transparent-v1"} : {}),
    ...(externalGuards.length ? {externalGuards} : {}),
    ...(catalogue.contextBoundary ? {contextBoundary:catalogue.contextBoundary,captureBounds:catalogue.captureBounds} : {}),
    ...(catalogue.sequenceBounds ? {sequenceBounds:catalogue.sequenceBounds,boundedPolicy:"standalone-v1"} : {}),
    configuration:item.configurationFingerprint??item.fingerprint,marks:[...review.marks].sort(),
    forbidden:review.configurationUnsafe[configurationKey(item)]??[],ignored:[...review.ignoredPawns].sort()});
}

// Find the next unique, approvable arrangement, wrapping once. No approvals
// or markings are written by navigation; duplicated routes share one queue slot.
export async function reviewInventory(entries,getCatalogue,getReview) {
  const queue=[],seen=new Set(),blocked=[],reviews=new Map();
  for (const entry of entries) {
    try {
    const catalogue=await getCatalogue(entry.id);
    if (catalogue.pendingRedesign) {blocked.push({entryId:entry.id,label:entry.label??entry.id,reason:"Component still marked pending redesign."});continue;}
    const fingerprint=await reviewFingerprint(catalogue);
    if(!reviews.has(fingerprint))reviews.set(fingerprint,await getReview(catalogue));
    const review=reviews.get(fingerprint);
    const cases=catalogue.configurations ? catalogue.configurations.map(c=>catalogue.cases.find(i=>i.id===c.representative)) : catalogue.cases;
    if(!cases.length || cases.some(item=>!item))throw new Error("No complete review configuration inventory.");
    for (const item of cases) {
      const key=`${fingerprint}/${configurationKey(item)}`;
      if (seen.has(key)) continue;
      const approved=review.phaseReviews[configurationKey(item)]===await reviewPolicySignature(catalogue,item,review);
      seen.add(key); queue.push({entryId:entry.id,catalogue,item,fingerprint,key,approved});
    }
    } catch(error) {blocked.push({entryId:entry.id,label:entry.label??entry.id,reason:error.message});}
  }
  const approved=queue.filter(item=>item.approved).length;
  return {queue,blocked,total:queue.length,approved,pending:queue.length-approved};
}

export async function nextUnreviewed(entries,getCatalogue,getReview,current,{onProgress=()=>{}}={}) {
  const report=await reviewInventory(entries,getCatalogue,getReview),{queue}=report;
  onProgress(report);
  const currentKey=`${current.fingerprint}/${current.configuration}`;
  const start=queue.findIndex(c=>c.key===currentKey);
  for (let step=1;step<=queue.length;step++) {
    const candidate=queue[(start+step)%queue.length];
    if (!candidate.approved)
      return {...candidate,same:candidate.key===currentKey};
  }
  return null;
}
