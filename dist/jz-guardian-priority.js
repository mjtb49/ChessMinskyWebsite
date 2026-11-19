// The caller supplies a legal guardian capture selected by the usual identity,
// capture-square and defense rules. During the central JZ clearance a capture
// elsewhere can interrupt the route only if an existing rule requires it.
export function mandatoryJzGuardian(reply, last, regions) {
  if (!reply?.ok) return false;
  if (reply.captured === "kingsB" || reply.exposedQueenPriority || reply.authoredCaptureException) return true;
  const target = reply.to;
  if (!target || last?.side === "W" || !last?.to || last.to[0] !== target[0] || last.to[1] !== target[1]) return false;
  if (reply.captured === "bishopsB") return last.piece === "bishopsB" && last.captured === "pawnsW";
  if (reply.captured !== "pawnsB" || last.piece !== "pawnsB" || !regions) return false;
  // JZ local pawns have no entrance exemption. Retain the immediate capture
  // deadline on both the finite blue squares and the semi-infinite rays.
  const [x,y] = target;
  return Boolean(regions.corridors?.has?.(target.join(",")) ||
    regions.entranceCorridors?.some(at => at[0] === x && at[1] === y) ||
    regions.runs?.corridors?.some(([rank,lo,hi]) => rank === y && lo <= x && x <= hi) ||
    regions.entryRays?.some(ray => ray.x === x && (y-ray.y)*ray.direction >= 0));
}
