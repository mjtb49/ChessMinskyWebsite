import {geometryFingerprint} from "../review/components/capture-review.js";

export const CAPTURE_OVERLAY_FORMAT="minsky-capture-overlay/v2";
export const PACKED_CAPTURE_OVERLAY="minsky-capture-overlay/deltas-1";
const expanded=new WeakMap();

// The display table repeats the same relative capture many times. Restore
// the original absolute squares, capture order and approval keys once.
export function unpackCaptureOverlay({rows,moves,entries}){
  let x=0,y=0;
  const restored=rows.map(([dx,dy,...ids])=>{
    x+=dx;y+=dy;
    const captures=ids.map(id=>{
      const [u,v,status,guard]=moves[id];
      return {from:[x+u,y+v],safe:true,...(status?{chain:{status}}:{}),...(guard?{externalGuard:guard}:{})};
    });
    return [x+","+y,{safe:true,captures}];
  });
  const table={};
  for(const [key,deltas] of Object.entries(entries)){
    let id=0;
    table[key]=deltas.map(delta=>id+=delta);
  }
  return {format:CAPTURE_OVERLAY_FORMAT,rows:restored,entries:table};
}

export function captureOverlayRows(overlay,key) {
  if(overlay?.format===PACKED_CAPTURE_OVERLAY){
    if(!expanded.has(overlay)){
      try{expanded.set(overlay,unpackCaptureOverlay(overlay));}
      catch{expanded.set(overlay,null);}
    }
    overlay=expanded.get(overlay);
  }
  const entry=overlay?.entries?.[key];
  if(!Array.isArray(entry))return undefined;
  if(overlay.format==="minsky-capture-overlay/v1")return entry;
  if(overlay.format!==CAPTURE_OVERLAY_FORMAT||!Array.isArray(overlay.rows))return undefined;
  const rows=[];
  for(const id of entry){
    if(!Number.isInteger(id)||!Array.isArray(overlay.rows[id]))return undefined;
    rows.push(overlay.rows[id]);
  }
  return rows;
}

// Queen position and remote queen distance are not local-policy inputs. The
// adapter separately verifies the actual guard's unobstructed approach. Pawn
// locations (including moved ignorable pawns), bishops and policy ARE inputs.
export async function captureOverlayKey({pieces,probe,ignored,options,cat,item,review}) {
  const guards=options?.externalGuards?.map(({actualFrom,...guard})=>guard)??[];
  return geometryFingerprint({
    pieces:pieces.filter(p=>p[0]!==probe[0] || p[1]!==probe[1]).map(p=>[...p]).sort((a,b)=>a[0]-b[0] || a[1]-b[1]),
    ignored:[...ignored].sort(),bounds:cat.manifest.bounds,
    options:options ? {...options,externalGuards:guards} : null,
    policy:review.phaseReviews[item.configurationId??item.id],
  });
}

// No pawn trees in the download: inspection/opponent requests the full local
// certificate on demand. Keep chain status for the review's amber exclusions.
export function compactCaptureClasses(classes,marks) {
  return [...classes].flatMap(([square,c])=>{
    if(marks.get(square)==="unsafe")return [];
    const captures=c.captures.filter(c=>c.safe).map(c=>({from:c.from,safe:true,
      ...(c.externalGuard?{externalGuard:c.externalGuard}:{}),...(c.chain?{chain:{status:c.chain.status}}:{})}));
    return captures.length ? [[square,{safe:true,captures}]] : [];
  });
}
