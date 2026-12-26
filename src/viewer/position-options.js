export const CUSTOM_STORAGE_KEY = "minsky.custom-machines.v1";

export function defaultViewerPosition(positions) {
  return positions.find(({ id }) => id === "four-state-machine-fifty") ?? positions[0];
}

export function positionOptionLabel(label, fiftyMoveRule) {
  return `${fiftyMoveRule ? "✓ 50 on" : "— 50 off"} · ${label}`;
}
