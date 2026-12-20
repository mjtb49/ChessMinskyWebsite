import {expandManifestTable} from "./viewer-manifest.js";
import {expandPlacementRuns} from "./placement-codec.js";

// Each base row starts one literal or a run of consecutive placements.
// Only the runs need a row index, length and two coordinate strides.
export function placementColumnRecords([, table, strides], expectedCount) {
  const rows = table?.[0];
  if (!Number.isSafeInteger(rows) || rows < 0 || rows > expectedCount ||
      (!strides && rows !== expectedCount) || (strides && strides[0] > rows)) {
    throw Error("Incomplete position chunk");
  }
  const records = expandManifestTable(table, 4);
  if (!strides) return records;
  let previous = -1;
  for (const [index, count, dx, dy] of expandManifestTable(strides, 4)) {
    if (!Number.isSafeInteger(index) || index <= previous || index >= rows ||
        !Number.isSafeInteger(dx) || !Number.isSafeInteger(dy)) throw Error("Invalid placement stride");
    records[index].push(count, dx, dy);
    previous = index;
  }
  return records;
}

export function expandPlacementColumns(packed, expectedCount) {
  return expandPlacementRuns(placementColumnRecords(packed, expectedCount), expectedCount);
}
