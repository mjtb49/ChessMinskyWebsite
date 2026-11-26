// An unplayed capture point needs only its ply. A negative ply selects the
// successive-register test. Measured points add the outcome, length and
// register count, with a shared annotation for provenance or a diagnostic.
const encoding="signed-capture-plies/v1";

export function packMarchCaptureReport(report) {
  if(report.pointEncoding===encoding)return report;
  const outcomes=Object.keys(report.outcomes),annotations=[],ids=new Map();
  function annotationIndex(annotation){
    const key=JSON.stringify(annotation);
    if(!ids.has(key)){
      ids.set(key,annotations.length);
      annotations.push(annotation);
    }
    return ids.get(key);
  }
  const inventory=report.inventory.map(game=>({...game,points:game.points.map(point=>{
    const {ply,chain,outcome,plies,registers,...annotation}=point,anchor=chain?-ply:ply;
    if(!Number.isSafeInteger(ply)||ply<=0)throw Error("A capture test needs a positive physical ply.");
    const annotated=Object.keys(annotation).length>0;
    if(outcome===undefined)return annotated?[anchor,null,annotationIndex(annotation)]:anchor;
    const index=outcomes.indexOf(outcome);
    if(index<0)throw Error("A measured outcome is missing from the capture totals.");
    const row=[anchor,index,plies,registers];
    if(annotated)row.push(annotationIndex(annotation));
    return row;
  })}));
  return {...report,pointEncoding:encoding,pointOutcomes:outcomes,annotations,inventory};
}

export function unpackMarchCaptureReport(wire) {
  if(wire.pointEncoding===undefined)return wire;
  if(wire.pointEncoding!==encoding)throw Error("Unknown capture report encoding.");
  const {pointEncoding,pointOutcomes,annotations,...report}=wire;
  const outcomes=pointOutcomes??Object.keys(report.outcomes);
  const inventory=report.inventory.map(game=>({...game,points:game.points.map(row=>{
    const played=Array.isArray(row),anchor=played?row[0]:row;
    const point={ply:Math.abs(anchor),...(anchor<0?{chain:true}:{})};
    if(played&&row[1]===null)Object.assign(point,annotations[row[2]]);
    else if(played)Object.assign(point,{outcome:outcomes[row[1]],plies:row[2],registers:row[3]},annotations[row[4]]);
    return point;
  })}));
  return {...report,inventory};
}
