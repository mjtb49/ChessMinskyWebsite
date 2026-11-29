export const CUSTOM_STORAGE_KEY = "minsky.custom-machines.v1";

export function positionOptionLabel(label, fiftyMoveRule) {
  return `${fiftyMoveRule ? "✓ 50 on" : "— 50 off"} · ${label}`;
}
