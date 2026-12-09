import {componentDisplayName} from "../ui/component-names.js";
import {overviewPlacements} from "../chess/overview-placements.js";
import {componentVisibleInOverview, diagonalDisplayName, structuralLineIsActive} from "../ui/guide-math.js";

const overviewPalette = {
  gray: ["rgba(219, 199, 168, .16)", "rgba(245, 230, 205, .62)"],
  white: ["rgba(240, 217, 181, .2)", "rgba(250, 240, 222, .72)"],
  black: ["rgba(38, 36, 33, .44)", "rgba(128, 116, 102, .65)"],
  yellow: ["rgba(214, 174, 55, .24)", "rgba(239, 199, 79, .78)"],
  orange: ["rgba(208, 119, 49, .3)", "rgba(239, 148, 72, .85)"],
};

function overviewLabelLines(
  template,
  stateIds,
  connections,
  diagonals,
  stateInfo,
  showKind,
) {
  if (/(^|\/)bishop_lock\.txt$/.test(template.source)) return ["Bishop Lock"];
  if (/(^|\/)(wall_[^/]*|horizontal_white_input_connector)\.txt$/.test(template.source))
    return [];
  const displays = (stateIds ?? []).map((id) => stateInfo.get(id)?.[1] ?? id);
  const lines = [];
  if (displays.length)
    lines.push(
      `${displays.length === 1 ? "State" : "States"} ${displays.join(", ")}`,
    );
  if (showKind || connections?.length || diagonals?.length)
    lines.push(componentDisplayName(template.source));
  if (connections?.length) {
    lines.push(
      connections
        .map(
          ([from, to]) =>
            `${stateInfo.get(from)?.[1] ?? from}→${stateInfo.get(to)?.[1] ?? to}`,
        )
        .join(" · "),
    );
  }
  if (diagonals?.length)
    lines.push(`crosses ${diagonals.map(diagonalDisplayName).join(", ")}`);
  if (!lines.length && showKind)
    lines.push(componentDisplayName(template.source));
  return lines;
}

function appendOverviewComponentPath(context, boardToScreen, template, x, y) {
  if (template.hasHull && template.hull?.length > 2) {
    template.hull.forEach(([pointX, pointY], index) => {
      const screen = boardToScreen(x + pointX, y + pointY);
      if (index === 0) context.moveTo(...screen);
      else context.lineTo(...screen);
    });
    context.closePath();
    return;
  }
  const [left, top] = boardToScreen(x, y + template.height);
  const [right, bottom] = boardToScreen(x + template.width, y);
  context.rect(
    left,
    top,
    Math.max(0.7, right - left),
    Math.max(0.7, bottom - top),
  );
}

export function drawOverview({store, camera, context, bounds, activeState, stateInfo, boardToScreen, drawOverviewLabel, lineEndpoints, segmentIntersectsBounds}, labels) {
  context.strokeStyle = "rgba(227, 211, 187, .42)";
  context.lineWidth = Math.max(0.65, Math.min(1.8, camera.scale * 0.65));
  context.beginPath();
  for (const wall of store.manifest.overview?.walls ?? []) {
    const [orientation, , fixed, start, end] = wall;
    if (orientation === "v") {
      context.moveTo(...boardToScreen(fixed, start));
      context.lineTo(...boardToScreen(fixed, end));
    } else {
      context.moveTo(...boardToScreen(start, fixed));
      context.lineTo(...boardToScreen(end, fixed));
    }
  }
  context.stroke();

  const componentGroups = new Map();
  const componentLabels = [];
  // The drawing path includes the outer boundary of the last square.
  const visible = overviewPlacements(store, componentVisibleInOverview,
    bounds.minX - 1, bounds.maxX, bounds.minY - 1, bounds.maxY);
  visible.sort((a,b) => a.order - b.order);
  for (const {part, t:template, x, y} of visible) {
    const [, , , stateIds, connections, diagonals] = part;
    const [fill, stroke] =
      overviewPalette[template.fillColor] ?? overviewPalette.gray;
    const groupKey = `${template.fillColor}:${template.hasHull ? "hull" : "box"}`;
    if (!componentGroups.has(groupKey))
      componentGroups.set(groupKey, {
        fill,
        stroke,
        lineWidth: template.hasHull ? 1.15 : 0.7,
        components: [],
      });
    componentGroups.get(groupKey).components.push({ template, x, y });

    const projectedWidth = template.width * camera.scale;
    const projectedHeight = template.height * camera.scale;
    const semantic =
      stateIds?.length || connections?.length || diagonals?.length;
    const projectedExtent = Math.max(projectedWidth, projectedHeight);
    if ((semantic && projectedExtent >= 10) || projectedExtent >= 30) {
      componentLabels.push({
        template,
        x,
        y,
        stateIds,
        connections,
        diagonals,
        projectedExtent,
      });
    }
  }

  for (const group of componentGroups.values()) {
    context.fillStyle = group.fill;
    context.strokeStyle = group.stroke;
    context.lineWidth = group.lineWidth;
    context.beginPath();
    for (const component of group.components) {
      appendOverviewComponentPath(context, boardToScreen, component.template, component.x, component.y);
    }
    context.fill();
    context.stroke();
  }

  for (const {
    template,
    x,
    y,
    stateIds,
    connections,
    diagonals,
    projectedExtent,
  } of componentLabels) {
    const [labelX, labelY] = boardToScreen(
      x + template.width / 2,
      y + template.height / 2,
    );
    const lines = overviewLabelLines(
      template,
      stateIds,
      connections,
      diagonals,
      stateInfo,
      projectedExtent >= 30,
    );
    labels.push(()=>drawOverviewLabel(lines,labelX,labelY,stateIds?.includes(activeState)));
  }

  const routeGroups = new Map();
  for (const line of store.manifest.lines) {
    const [a, b] = lineEndpoints(line);
    if (!segmentIntersectsBounds([a, b], bounds)) continue;
    const relevant = structuralLineIsActive(line, activeState);
    const key = `${line[8]}:${relevant}`;
    if (!routeGroups.has(key))
      routeGroups.set(key, { category: line[8], relevant, segments: [] });
    routeGroups.get(key).segments.push([a, b]);
  }
  for (const group of routeGroups.values()) {
    context.strokeStyle =
      group.category === "transition"
        ? group.relevant
          ? "rgba(231,165,55,.82)"
          : "rgba(214,166,102,.13)"
        : group.relevant
          ? "rgba(85,182,200,.82)"
          : "rgba(126,174,199,.13)";
    context.lineWidth = group.relevant
      ? Math.max(1.7, Math.min(3.2, camera.scale * 1.15))
      : Math.max(0.45, Math.min(0.9, camera.scale * 0.35));
    context.beginPath();
    for (const [a, b] of group.segments) {
      context.moveTo(...boardToScreen(a[0] + 0.5, a[1] + 0.5));
      context.lineTo(...boardToScreen(b[0] + 0.5, b[1] + 0.5));
    }
    context.stroke();
  }

  context.save();
  context.textAlign = "center";
  context.textBaseline = "bottom";
  for (const state of store.manifest.states ?? []) {
    const [, displayIndex, minX, maxX, , maxY] = state;
    if (maxX < bounds.minX || minX > bounds.maxX) continue;
    const [x, y] = boardToScreen((minX + maxX) / 2, maxY + 0.5);
    const active = state[0] === activeState;
    labels.push(()=>{
      context.save();
      context.textAlign="center";context.textBaseline="bottom";
      context.fillStyle=active?"#d59120":"rgba(244,234,217,.78)";
      context.font=`${active?800:650} 11px system-ui, sans-serif`;
      context.fillText(`${displayIndex}`,x,y-3);
      context.restore();
    });
  }
  context.restore();
}
