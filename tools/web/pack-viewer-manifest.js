import {gzipSync} from "node:zlib";

function runs(values) {
  const result = [];
  for (let i=0; i<values.length;) {
    const value = values[i];
    let next = i+1;
    while (next<values.length && value === values[next]) next++;
    if (next-i >= 4) result.push([next-i,value]);
    else for (let j=i; j<next; j++) result.push(value);
    i = next;
  }
  return result;
}

// Repeated placement groups often alternate several templates or strides.
// Find the longest repetition at each start, including a partial last cycle.
// Use these only within the viewer manifest. Standalone placement columns
// and the independently cached ray index retain their existing formats.
export function periodicRuns(values) {
  const n=values.length;
  if(n<64)return runs(values);
  const period=new Uint8Array(n),repeated=new Uint32Array(n);
  for(let step=1;step<=24;step++){
    let length=0;
    for(let i=n-step-1;i>=0;i--){
      length=values[i]===values[i+step]?length+1:0;
      if(length>repeated[i] && length>=(step===1?3:Math.max(4,step))){
        period[i]=step;
        repeated[i]=length;
      }
    }
  }
  const result=[];
  for(let i=0;i<n;){
    const step=period[i],length=repeated[i];
    if(!step||repeated[i+1]>length+4){result.push(values[i++]);continue;}
    result.push([length+step,step===1?values[i]:values.slice(i,i+step)]);
    i+=length+step;
  }
  return result;
}

function deltas(values, encode, groups) {
  let previous = 0;
  const result = [], groupValues = groups && new Map();
  for (let i=0; i<values.length; i++) {
    const value = values[i];
    if (value === null) { result.push(null); continue; }
    const difference = value - (groups ? groupValues.get(groups[i]) ?? 0 : previous);
    if (!Number.isSafeInteger(difference)) return null;
    result.push(difference);
    if (groups) groupValues.set(groups[i],value);
    else previous = value;
  }
  return encode(result);
}

function packColumn(values, groups, encode) {
  const choices = [["raw",values]];
  if (values.every(v=>v === null || typeof v !== "object")) {
    choices.push(["values",encode(values)]);
    if (values.every(v=>v === null || Number.isSafeInteger(v))) {
      const sequence = deltas(values,encode);
      if (sequence) choices.push(["delta",sequence]);
      if (groups) {
        const grouped = deltas(values,encode,groups);
        if (grouped) choices.push(["group",grouped]);
      }
    }
  } else if (values.every(v=>v === null || Array.isArray(v))) {
    if(encode===periodicRuns && values.every(v=>v===null||v.length===1&&typeof v[0]==="string"))
      choices.push(["labels",encode(values.map(v=>v?.[0]??null))]);
    const lengths = encode(values.map(v=>v === null ? -1 : v.length));
    const items = values.flatMap(v=>v ?? []);
    if (items.every(Number.isSafeInteger)) {
      const sequence = deltas(items,encode);
      if (sequence) choices.push(["lists",lengths,sequence]);
    } else if (items.every(v=>Array.isArray(v) && v.length === 2 && v.every(Number.isSafeInteger))) {
      const first = deltas(items.map(v=>v[0]),encode), second = deltas(items.map(v=>v[1]),encode);
      if (first && second) choices.push(["pairs",lengths,first,second]);
    }
  }
  let best, bestSize = Infinity;
  for (const choice of choices) {
    // Break near ties in favor of less JSON to parse on the main thread.
    const text=JSON.stringify(choice);
    const size = gzipSync(text).length+(encode===periodicRuns?text.length/100:0);
    if (size < bestSize) {best=choice; bestSize=size;}
  }
  return best;
}

export function packManifestTable(rows, width, encode=runs) {
  if (!Array.isArray(rows) || !rows.every(row=>Array.isArray(row) && row.length === width)) return null;
  const groups = rows.map(row=>row[0]);
  // With unique IDs every group's first delta is the literal value. A
  // grouped column would allocate an entry per placement to recover it.
  const repeatedGroups = new Set(groups).size < groups.length ? groups : null;
  const table = [rows.length];
  for (let col=0; col<width; col++) table.push(packColumn(rows.map(row=>row[col]),col ? repeatedGroups : null,encode));
  return table;
}

// On the published grid both filenames follow from the coordinates and the
// placement encoding. Preserve custom URLs and any additional metadata verbatim.
function packChunks(chunks) {
  const entries = Object.entries(chunks ?? {});
  if (entries.length < 8) return;
  const rows = [];
  for (const [key,chunk] of entries) {
    const at = key.split(",").map(Number);
    if (!chunk || at.length !== 2 || !at.every(Number.isSafeInteger) || at.join() !== key) return;
    const stem = "chunks/"+at.join("_");
    const format = chunk.packedFile === stem+".runs.json" ? "runs"
      : chunk.packedFile === stem+".columns.json" ? "columns" : null;
    if (chunk.file !== stem+".json" || (Object.hasOwn(chunk,"packedFile") && !format)
      || (Object.hasOwn(chunk,"placementHash") && (typeof chunk.placementHash!=="string" || !/^[a-f0-9]{64}$/.test(chunk.placementHash)))
      || ![chunk.components,chunk.approximatePieces].every(n=>Number.isSafeInteger(n) && n>=0)
      || Object.keys(chunk).some(k=>!["file","packedFile","placementHash","components","approximatePieces"].includes(k))) return;
    rows.push([...at,chunk.components,chunk.approximatePieces,format,chunk.placementHash ?? null]);
  }
  const table = packManifestTable(rows,6);
  if (gzipSync(JSON.stringify(table)).length < gzipSync(JSON.stringify(chunks)).length) return table;
}

export function packViewerManifest(manifest) {
  const chunks = packChunks(manifest.chunks);
  const encode = chunks && manifest.overview?.components?.length>=1024 ? periodicRuns : runs;
  const components = packManifestTable(manifest.overview?.components,6,encode), lines = packManifestTable(manifest.lines,11,encode);
  const states = packManifestTable(manifest.states,7,encode), stateEntries = packManifestTable(manifest.stateEntries,5,encode);
  if (!components || !lines || !states || !stateEntries) return null;
  // Long lists of marked register squares and JZ rays also repeat at a
  // regular stride. Keep short or irregular custom lists as plain rows.
  function tableOrRows(rows, width) {
    if (!Array.isArray(rows) || rows.length < 8) return rows;
    const table = packManifestTable(rows, width, encode);
    if (!table) return rows;
    const packed = ["columns", ...table];
    return gzipSync(JSON.stringify(packed)).length < gzipSync(JSON.stringify(rows)).length ? packed : rows;
  }
  const result = {...manifest, overview:{...manifest.overview,components}, lines, states, stateEntries};
  if (manifest.registerRays) result.registerRays = Object.fromEntries(
    Object.entries(manifest.registerRays).map(([name, rows]) => [name, tableOrRows(rows, 6)]));
  if (manifest.markers) {
    result.markers = {...manifest.markers};
    for (const name of ["registerSquares", "inputSquares"])
      if (manifest.markers[name]) result.markers[name] = tableOrRows(manifest.markers[name], 2);
    if (manifest.markers.registerSquaresByRegister)
      result.markers.registerSquaresByRegister = manifest.markers.registerSquaresByRegister.map(rows => tableOrRows(rows, 2));
  }
  if (chunks) return [encode===periodicRuns?"minsky-viewer-manifest/4":"minsky-viewer-manifest/3",{...result,chunks}];
  return ["minsky-viewer-manifest/2",result];
}
