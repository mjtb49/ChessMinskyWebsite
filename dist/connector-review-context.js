export const HORIZONTAL_CONNECTOR="Transitions/Horizontal White Input Connector.txt";

// One standalone strip, independent of its position or adjoining components.
export function connectorReviewBounds(templates) {
  const strip=templates.find(t=>t.source===HORIZONTAL_CONNECTOR);
  if(!strip?.pieces.length)throw new Error("Missing horizontal connector review geometry.");
  return {minX:Math.min(...strip.pieces.map(p=>p[0])),maxX:Math.max(...strip.pieces.map(p=>p[0])),
    minY:Math.min(...strip.pieces.map(p=>p[1])),maxY:Math.max(...strip.pieces.map(p=>p[1]))};
}
