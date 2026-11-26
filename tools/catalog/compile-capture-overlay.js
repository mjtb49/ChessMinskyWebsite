import {readFile,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import path from "node:path";
import {MachineStrategy} from "../../src/strategy/black/machine-strategy.js";
import {snapshotReviewGeometry} from "../../src/review/components/additional-review.js";
import {reviewFingerprint,configurationKey} from "../../src/review/components/review-configurations.js";
import {reviewPolicySignature} from "../../src/review/components/review-navigation.js";
import {configurationGuardContext} from "../../src/review/components/external-review-guards.js";
import {captureReviewOptions} from "../../src/strategy/black/pawn-chain-ports.js";
import {blackThreats,classifyQueenCaptures} from "../../src/review/components/capture-review.js";
import {CAPTURE_OVERLAY_FORMAT,captureOverlayKey,captureOverlayRows,compactCaptureClasses} from "../../src/viewer/capture-overlay-cache.js";

export async function compileCaptureOverlay(templates,raw,onProgress=()=>{},previous=null) {
  const strategy=new MachineStrategy({templates},raw),entries={},seen=new Set();
  for(const entry of strategy.entries) {
    const cat=await strategy.catalogue(entry);
    const review=strategy.reviews.get(await reviewFingerprint(cat));if(!review)continue;
    const t=templates.find(t=>t.source===cat.componentSource),offset=cat.route?.sourceOffset??[0,0],repeat=cat.route?.repeat;
    const core=cat.sequenceBounds??cat.contextBoundary??{minX:Math.min(0,32*(repeat?.[0]??0))-offset[0],minY:-offset[1],
      maxX:t.width-1+Math.max(0,32*(repeat?.[0]??0))-offset[0],maxY:t.height-1+(repeat?32:0)-offset[1]};
    for(const config of cat.configurations??[]) {
      const item=cat.cases.find(c=>c.id===config.representative),id=configurationKey(item),unique=`${review.fingerprint}/${id}`;
      if(seen.has(unique))continue;seen.add(unique);
      if(review.phaseReviews[id]!==await reviewPolicySignature(cat,item,review))continue;
      const board=new Map(snapshotReviewGeometry(cat,item).pieces.map(([x,y,p])=>[`${x},${y-32}`,p]));
      for(const m of item.prefix){board.delete(m.from.join());board.set(m.to.join(),m.piece);}
      const probe=cat.manifest.markers.whiteQueenStart;
      for(const [k,p] of board) {
        const [x,y]=k.split(",").map(Number);
        if(x<core.minX || x>core.maxX || y<core.minY || y>core.maxY
          || (p==="queensW" && (k===probe.join() || item.prefix.some(m=>m.piece==="queensW" && m.to.join()===k))))board.delete(k);
      }
      board.set(probe.join(),"queensW");
      const pieces=[...board].map(([k,p])=>[...k.split(",").map(Number),p]);
      const guarded=configurationGuardContext(cat,item,review).externalGuards;
      for(const externalGuards of guarded.length ? [[],guarded] : [[]]) {
        const options=captureReviewOptions({...cat,externalGuards},pieces,review.ignoredBlackPawns);
        const context={pieces,probe,ignored:review.ignoredPawns,options,cat,item,review};
        const key=await captureOverlayKey(context);if(Object.hasOwn(entries,key))continue;
        // Explicit opt-in for approval-only updates with the same classifier.
        // The key includes board geometry, options, pawn annotations and the
        // signed policy. Obsolete keys are omitted from the new output.
        const reused=captureOverlayRows(previous,key);
        if(reused) {
          entries[key]=reused;onProgress(cat.componentSource,id,Object.keys(entries).length,true);continue;
        }
        const threats=blackThreats(pieces.filter(p=>p[0]!==probe[0] || p[1]!==probe[1]),cat.manifest.bounds,review.ignoredBlackPawns);
        const classes=classifyQueenCaptures(pieces,cat.manifest.bounds,probe,threats,review.ignoredPawns,options);
        entries[key]=compactCaptureClasses(classes,review.effectiveMarks(id,classes));
        onProgress(cat.componentSource,id,Object.keys(entries).length);
      }
    }
  }
  // Sign-offs often name identical square/capturer lists in several
  // arrangements. Preserve each signed key and its exact row order.
  const rows=[],rowIndex=new Map();
  for(const key of Object.keys(entries)){
    entries[key]=entries[key].map(row=>{
      const serialized=JSON.stringify(row);
      if(!rowIndex.has(serialized)){
        rowIndex.set(serialized,rows.length);
        rows.push(row);
      }
      return rowIndex.get(serialized);
    });
  }
  return {format:CAPTURE_OVERLAY_FORMAT,rows,entries};
}

if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const templates=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url),"utf8")).templates;
  const raw=await readFile(new URL("../../src/data/reviews/component-redesign-reviews.json",import.meta.url),"utf8");
  // Do not reuse after classifier changes; the default remains a full rebuild.
  const previous=process.argv.includes("--reuse")
    ? JSON.parse(await readFile(new URL("../../src/data/reviews/capture-redesign-overlay.json",import.meta.url),"utf8")) : null;
  const data=await compileCaptureOverlay(templates,raw,(source,id,n,reused)=>console.log(`${n}: ${source} · ${id.slice(0,20)}${reused?" (unchanged)":""}`),previous);
  const json=JSON.stringify(data);
  await writeFile(new URL("../../src/data/reviews/capture-redesign-overlay.json",import.meta.url),json+"\n");
  console.log(`Compiled ${Object.keys(data.entries).length} arrangements/guard variants (${json.length} bytes).`);
}
