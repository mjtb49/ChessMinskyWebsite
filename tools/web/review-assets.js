import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {PACKED_CAPTURE_OVERLAY,unpackCaptureOverlay} from "../../src/viewer/capture-overlay-cache.js";

// Only the optional display cache uses this encoding. Keep approvals
// and full capture certificates independent of it.
export function packCaptureOverlay(overlay){
  const index=new Map(),moves=[],entries={};
  let x=0,y=0;
  const rows=overlay.rows.map(([at,{captures}])=>{
    const [u,v]=at.split(",").map(Number),row=[u-x,v-y];
    x=u;y=v;
    for(const {from,chain,externalGuard} of captures){
      const move=[from[0]-x,from[1]-y];
      if(chain||externalGuard)move.push(chain?.status??null);
      if(externalGuard)move.push(externalGuard);
      const signature=JSON.stringify(move);
      if(!index.has(signature)){
        index.set(signature,moves.length);
        moves.push(move);
      }
      row.push(index.get(signature));
    }
    return row;
  });
  for(const [key,ids] of Object.entries(overlay.entries))
    entries[key]=ids.map((n,i)=>n-(ids[i-1]??0));
  const body=JSON.stringify({format:PACKED_CAPTURE_OVERLAY,rows,moves,entries});
  assert.deepEqual(unpackCaptureOverlay(JSON.parse(body)),overlay,"Capture overlay round trip");
  return body;
}

// Keep a complete, independently validated author review at each URL.
// Changing an approval changes its address, even for the same board geometry.
export function reviewAssets(raw) {
  const {format, reviews} = JSON.parse(raw);
  const index = Object.create(null), files = new Map();
  for (const review of reviews) {
    assert.match(review.fingerprint, /^[a-f0-9]{64}$/);
    assert.ok(!Object.hasOwn(index, review.fingerprint), "Duplicate review geometry");
    const body = Buffer.from(JSON.stringify({format, reviews: [review]}));
    const name = createHash("sha256").update(body).digest("hex") + ".json";
    files.set(name, body);
    index[review.fingerprint] = name;
  }
  files.set("index.json", Buffer.from(JSON.stringify(index)));
  return files;
}
