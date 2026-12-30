import {placementColumnRecords} from "./viewer-manifest.js";
import {expandPlacementRuns} from "./placement-codec.js";

export {placementColumnRecords};

export function expandPlacementColumns(packed, expectedCount) {
  return expandPlacementRuns(placementColumnRecords(packed, expectedCount), expectedCount);
}
