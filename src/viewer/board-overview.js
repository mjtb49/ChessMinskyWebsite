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

const overviewPaths = new WeakMap();

function buildOverviewPaths({store, camera, activeState, stateInfo, lineEndpoints, segmentIntersectsBounds}, bounds) {
  const {x:originX, y:originY, scale} = camera;
  const project = (x,y) => [(x-originX)*scale, (originY-y)*scale];
  const walls = new Path2D();
  for (const wall of store.manifest.overview?.walls ?? []) {
    const [orientation, , fixed, start, end] = wall;
    if (orientation === "v") {
      walls.moveTo(...project(fixed, start));
      walls.lineTo(...project(fixed, end));
    } else {
      walls.moveTo(...project(start, fixed));
      walls.lineTo(...project(end, fixed));
    }
  }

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
        path: new Path2D(),
      });
    appendOverviewComponentPath(componentGroups.get(groupKey).path, project, template, x, y);

    const projectedWidth = template.width * camera.scale;
    const projectedHeight = template.height * camera.scale;
    const semantic =
      stateIds?.length || connections?.length || diagonals?.length;
    const projectedExtent = Math.max(projectedWidth, projectedHeight);
    if ((semantic && projectedExtent >= 10) || projectedExtent >= 30) {
      componentLabels.push({
        x,y,width:template.width,height:template.height,
        lines:overviewLabelLines(template,stateIds,connections,diagonals,stateInfo,projectedExtent>=30),
        active:stateIds?.includes(activeState),
      });
    }
  }

  const routeGroups = new Map();
  for (const line of store.manifest.lines) {
    const [a, b] = lineEndpoints(line);
    if (!segmentIntersectsBounds([a, b], bounds)) continue;
    const relevant = structuralLineIsActive(line, activeState);
    const key = `${line[8]}:${relevant}`;
    if (!routeGroups.has(key))
      routeGroups.set(key, { category: line[8], relevant, path:new Path2D() });
    const path=routeGroups.get(key).path;
    path.moveTo(...project(a[0]+0.5,a[1]+0.5));
    path.lineTo(...project(b[0]+0.5,b[1]+0.5));
  }
  return {bounds,scale,originX,originY,activeState,walls,componentGroups,routeGroups,componentLabels,componentCount:visible.length};
}

function paintGeometry(context,frame) {
  context.strokeStyle="rgba(227, 211, 187, .42)";
  context.lineWidth=Math.max(0.65,Math.min(1.8,frame.scale*0.65));
  context.stroke(frame.walls);
  for (const group of frame.componentGroups.values()) {
    context.fillStyle=group.fill;
    context.strokeStyle=group.stroke;
    context.lineWidth=group.lineWidth;
    context.fill(group.path);
    context.stroke(group.path);
  }
  for (const group of frame.routeGroups.values()) {
    context.strokeStyle =
      group.category === "transition"
        ? group.relevant
          ? "rgba(231,165,55,.82)"
          : "rgba(214,166,102,.13)"
        : group.relevant
          ? "rgba(85,182,200,.82)"
          : "rgba(126,174,199,.13)";
    context.lineWidth = group.relevant
      ? Math.max(1.7, Math.min(3.2, frame.scale * 1.15))
      : Math.max(0.45, Math.min(0.9, frame.scale * 0.35));
    context.stroke(group.path);
  }
}

function denseOverviewImage(frame, ratio, screenX, screenY) {
  if (frame.componentCount<512 || typeof OffscreenCanvas==="undefined") return null;
  if (frame.image?.ratio===ratio) return frame.image;
  const {scale,bounds,originX,originY}=frame;
  const width=Math.ceil((bounds.maxX-bounds.minX)*scale*ratio)+1;
  const height=Math.ceil((bounds.maxY-bounds.minY)*scale*ratio)+1;
  // Keep the high-DPI cache bounded even on large displays. The same paths
  // are available for direct rendering when the viewport exceeds this budget.
  if (width*height>4*1024*1024 || !width || !height) return null;
  const canvas=new OffscreenCanvas(width,height),context=canvas.getContext("2d");
  if (!context) return null;
  const x=Math.floor((screenX+(bounds.minX-originX)*scale)*ratio)/ratio-screenX;
  const y=Math.floor((screenY+(originY-bounds.maxY)*scale)*ratio)/ratio-screenY;
  context.setTransform(ratio,0,0,ratio,-x*ratio,-y*ratio);
  paintGeometry(context,frame);
  return frame.image={canvas,ratio,x,y};
}

export function drawOverview(options, labels) {
  const {store,camera,context,bounds,activeState,boardToScreen,drawOverviewLabel}=options;
  let frame=overviewPaths.get(store);
  if (!frame || frame.scale!==camera.scale || frame.activeState!==activeState
    || bounds.minX<frame.bounds.minX || bounds.maxX>frame.bounds.maxX
    || bounds.minY<frame.bounds.minY || bounds.maxY>frame.bounds.maxY) {
    // Keep only the current scale and a margin for dragging. Path coordinates
    // stay relative to this camera, including on distant register squares.
    const dx=Math.ceil((bounds.maxX-bounds.minX)/4),dy=Math.ceil((bounds.maxY-bounds.minY)/4);
    frame=buildOverviewPaths(options,{minX:bounds.minX-dx,maxX:bounds.maxX+dx,minY:bounds.minY-dy,maxY:bounds.maxY+dy});
    overviewPaths.set(store,frame);
  }
  context.save();
  const [screenX,screenY]=boardToScreen(frame.originX,frame.originY);
  const image=denseOverviewImage(frame,context.getTransform().a,screenX,screenY);
  context.translate(screenX,screenY);
  if (image) context.drawImage(image.canvas,image.x,image.y,image.canvas.width/image.ratio,image.canvas.height/image.ratio);
  else paintGeometry(context,frame);
  context.restore();
  labels.push(()=>{
    for (const {x,y,width,height,lines,active} of frame.componentLabels) {
      if (x>bounds.maxX || x+width<bounds.minX || y>bounds.maxY || y+height<bounds.minY) continue;
      drawOverviewLabel(lines,...boardToScreen(x+width/2,y+height/2),active);
    }
    context.save();
    context.textAlign="center";context.textBaseline="bottom";
    let previous;
    for (const [id, displayIndex, minX, maxX, , maxY] of store.manifest.states ?? []) {
      if (maxX<bounds.minX || minX>bounds.maxX) continue;
      const active=id===activeState;
      if (active!==previous) {
        context.fillStyle=active?"#d59120":"rgba(244,234,217,.78)";
        context.font=`${active?800:650} 11px system-ui, sans-serif`;
        previous=active;
      }
      const [x,y]=boardToScreen((minX+maxX)/2,maxY+0.5);
      context.fillText(String(displayIndex),x,y-3);
    }
    context.restore();
  });
}
