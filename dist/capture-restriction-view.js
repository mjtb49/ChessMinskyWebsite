import {isHaltCaptureRestrictionSource, staticCaptureRestrictions, staticCaptureRestrictionReason} from "./static-capture-restrictions.js";
import {forEachVisibleRegionRun} from "./interior-area-view.js";

const coordinate = square => `(${square.join(",")})`;
export const CAPTURE_RESTRICTION_COLOR = "#ffb14c";

// The map follows the original component or joined fixture. Play, Undo and
// camera gestures need only the existing rows, never a capture simulation.
export function createCaptureRestrictionInspector({document, prefix, onChange, onLocate}) {
  const toggle = document.getElementById(`${prefix}-restrictions`);
  const element = name => document.getElementById(`${prefix}-restriction-${name}`);
  const select = element("select");
  let template = null, context = null, records = null, layer = null;
  element("rules").textContent = "White always takes Black’s king when a legal capture is available. When two original mobile Black gate bishops guard each other, an eligible White guardian can capture either on an unrestricted square. The state queen cannot. Other Black defenders still prevent a gate-bishop capture, except at the transition entrance (13,24). White’s state queen must leave a Black pawn that a local mobile Black gate bishop would defend after the capture.";

  function inspect(square) {
    if (!toggle.checked || !records) return;
    const id = square.join(",");
    const restriction = records?.[id];
    select.value = restriction ? id : "";
    element("details").textContent = restriction
      ? staticCaptureRestrictionReason(restriction)
      : `${coordinate(square)} has no static restriction on White captures. White’s general capture rules still apply.`;
  }

  function refresh() {
    element("panel").hidden = !toggle.checked;
    if (!toggle.checked || layer) return;
    if (template && Array.isArray((context ?? template).pieces))
      records ??= staticCaptureRestrictions(template, context);
    const squares = Object.values(records ?? {}).map(entry => entry.square)
      .sort((a,b) => a[1] - b[1] || a[0] - b[0]);
    layer = {squares};
    select.replaceChildren(...squares.map(square => {
      const option = document.createElement("option");
      option.value = square.join(",");
      option.textContent = coordinate(square);
      return option;
    }));
    select.disabled = !squares.length;
    if (records) element("note").textContent = `${squares.length} restricted squares. Orange dashed outlines mark squares where White may capture only Black’s king. They remain visible on empty squares.`;
    else element("note").textContent = template ? "Original geometry is unavailable for this position." : "Select a position to see White’s capture restrictions.";
    if (isHaltCaptureRestrictionSource(template?.source) || context?.parts?.some(part => isHaltCaptureRestrictionSource(part.source)))
      element("note").textContent += " HALT exempts later Black pawn pushes while retaining restrictions for direct blockers and immediate pawn recaptures.";
    if (squares.length) inspect(squares[0]);
    else {select.value = ""; element("details").textContent = "";}
  }

  toggle.onchange = () => { refresh(); onChange(); };
  select.onchange = () => {
    if (!select.value) return;
    const square = select.value.split(",").map(Number);
    inspect(square);
    onLocate(square);
  };
  return {
    setGeometry(nextTemplate, nextContext = null, compiled = null) {
      if (template === nextTemplate && context === nextContext) return;
      template = nextTemplate; context = nextContext; records = compiled; layer = null;
      refresh();
    },
    inspect,
    labelAt(square) {
      return toggle.checked && square && records?.[square.join(",")]
        ? "White capture restriction · White may capture only Black’s king here" : "";
    },
    paint(ctx, bounds, screen, scale) {
      if (!toggle.checked || !layer) return;
      ctx.save();
      ctx.strokeStyle = CAPTURE_RESTRICTION_COLOR;
      ctx.lineWidth = Math.min(2.5, Math.max(1, scale * .08));
      ctx.setLineDash([Math.max(2, scale * .13), Math.max(1.5, scale * .08)]);
      const inset = Math.min(scale * .18, 6), size = Math.max(.5, scale - 2 * inset);
      forEachVisibleRegionRun(layer, bounds, (y, left, right) => {
        for (let x = left; x <= right; x++) {
          const [sx, sy] = screen([x,y]);
          ctx.strokeRect(sx + inset, sy + inset, size, size);
        }
      });
      ctx.restore();
    },
    destroy() { toggle.onchange = null; select.onchange = null; }
  };
}
