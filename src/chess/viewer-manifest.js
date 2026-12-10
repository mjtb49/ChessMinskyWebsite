// Long scalar runs use [count, value]. Literal arrays in a manifest column
// therefore use a separate column type from scalar data.
function vector(items, length) {
  if (!Array.isArray(items)) throw Error("Invalid manifest column");
  const result = new Array(length);
  let index = 0;
  for (const item of items) {
    if (Array.isArray(item)) {
      const [count, value] = item;
      if (!Number.isSafeInteger(count) || count < 1 || index + count > length) throw Error("Invalid manifest run");
      result.fill(value,index,index+count);
      index += count;
    } else {
      if (index >= length) throw Error("Invalid manifest column");
      result[index++] = item;
    }
  }
  if (index !== length) throw Error("Incomplete manifest column");
  return result;
}

function restoreDeltas(values, groups) {
  let previous = 0;
  const groupValues = groups && new Map();
  for (let i=0; i<values.length; i++) {
    if (values[i] === null) continue;
    const value = values[i] + (groups ? groupValues.get(groups[i]) ?? 0 : previous);
    if (!Number.isSafeInteger(value)) throw Error("Invalid manifest coordinate");
    values[i] = value;
    if (groups) groupValues.set(groups[i],value);
    else previous = value;
  }
  return values;
}

function expandColumn([type, data, first, second], count, groups) {
  if (type === "raw") {
    if (!Array.isArray(data) || data.length !== count) throw Error("Incomplete manifest column");
    return data;
  }
  const values = vector(data,count);
  if (type === "values") return values;
  if (type === "delta") return restoreDeltas(values);
  if (type === "group" && groups) return restoreDeltas(values,groups);
  if (type !== "lists" && type !== "pairs") throw Error("Unknown manifest column");
  let total = 0;
  for (const size of values) {
    if (!Number.isSafeInteger(size) || size < -1) throw Error("Invalid manifest list");
    total += Math.max(0,size);
  }
  const left = restoreDeltas(vector(first,total));
  const right = type === "pairs" && restoreDeltas(vector(second,total));
  let offset = 0;
  return values.map(size => {
    if (size === -1) return null;
    const items = new Array(size);
    for (let j=0; j<size; j++,offset++) items[j] = right ? [left[offset],right[offset]] : left[offset];
    return items;
  });
}

export function expandManifestTable([count,...encoded], width) {
  if (!Number.isSafeInteger(count) || count < 0 || encoded.length !== width) throw Error("Invalid manifest table");
  const columns = [];
  for (const column of encoded) columns.push(expandColumn(column,count,columns[0]));
  const rows = new Array(count);
  for (let i=0; i<count; i++) {
    const row = new Array(width);
    for (let j=0; j<width; j++) row[j] = columns[j][i];
    rows[i] = row;
  }
  return rows;
}

export function expandViewerManifest([format, manifest], expectedId) {
  if (!["minsky-viewer-manifest/1","minsky-viewer-manifest/2","minsky-viewer-manifest/3"].includes(format) || manifest?.id !== expectedId)
    throw Error("Unexpected viewer manifest");
  const result = {...manifest, overview:{...manifest.overview, components:expandManifestTable(manifest.overview.components,6)},
    lines:expandManifestTable(manifest.lines,11), states:expandManifestTable(manifest.states,7),
    stateEntries:expandManifestTable(manifest.stateEntries,5)};
  if (format === "minsky-viewer-manifest/3") {
    const chunks = {};
    for (const [x,y,components,approximatePieces,packing,hash] of expandManifestTable(manifest.chunks,6)) {
      const key = x+","+y, stem = "chunks/"+x+"_"+y;
      if (![x,y,components,approximatePieces].every(Number.isSafeInteger) || components<0 || approximatePieces<0
        || ![null,"runs","columns"].includes(packing) || (hash!==null && (typeof hash!=="string" || !/^[a-f0-9]{64}$/.test(hash))) || Object.hasOwn(chunks,key))
        throw Error("Invalid manifest chunk");
      const chunk = {file:stem+".json",components,approximatePieces};
      if (hash!==null) chunk.placementHash = hash;
      if (packing) chunk.packedFile = stem+"."+packing+".json";
      chunks[key] = chunk;
    }
    result.chunks = chunks;
  }
  if (format !== "minsky-viewer-manifest/1") {
    const rows = (items,width) => items?.[0] === "columns" ? expandManifestTable(items.slice(1),width) : items;
    if (manifest.registerRays) result.registerRays = Object.fromEntries(
      Object.entries(manifest.registerRays).map(([name,items]) => [name,rows(items,6)]));
    if (manifest.markers) {
      result.markers = {...manifest.markers};
      for (const name of ["registerSquares","inputSquares"])
        if (manifest.markers[name]) result.markers[name] = rows(manifest.markers[name],2);
      if (manifest.markers.registerSquaresByRegister)
        result.markers.registerSquaresByRegister = manifest.markers.registerSquaresByRegister.map(group => rows(group,2));
    }
  }
  return result;
}

export async function readViewerManifest(entry,{signal}={}) {
  signal?.throwIfAborted();
  const directory = "./data/positions/"+entry.id+"/";
  if (entry.viewerManifest) {
    try {
      const response = await fetch(directory+entry.viewerManifest,{signal});
      if (response.ok) {
        const packed = await response.json();
        signal?.throwIfAborted();
        return expandViewerManifest(packed,entry.id);
      }
    } catch (error) {
      if (signal?.aborted || error?.name === "AbortError") throw error;
    }
  }
  signal?.throwIfAborted();
  const response = await fetch(directory+"manifest.json",{signal});
  if (!response.ok) throw Error("Could not load position "+entry.id);
  const manifest = await response.json();
  signal?.throwIfAborted();
  return manifest;
}
