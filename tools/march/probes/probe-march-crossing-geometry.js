import {mkdir, readFile, writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {PositionStore} from "../../../src/chess/position-store.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {marchRoofPawns, marchWallSector, pipeCrossing, usesForbiddenMarchPipe} from "../../../src/march/routes/victory-march-route.js";
import {crossesMarchInterior,roofOverInterior} from "../../../src/march/victory-march-interiors.js";
import {marchSideFaces} from "../../../src/march/routes/victory-march-edge.js";
import {largeMarchDefinition} from "../fixtures/march-probe-machines.js";

// Static geometry for assembled machines. No games, tree
// search, release assumptions or exchanges are simulated.
const data = new URL("../../../src/data/", import.meta.url);
const json = async path => JSON.parse(await readFile(new URL(path, data), "utf8"));
const square = (x, y) => x + "," + y;
const machines = ["small-inc", "small-dec", "small-black-io", "four-state-machine-fifty", "nice-5", "number-9",
  "collatz", "collatz-false", "collatz-20"];

async function position(id) {
  const definition = await largeMarchDefinition(id);
  if (definition) return createCustomPosition(definition, id, await json("builder-pieces.json"));
  const prefix = "positions/" + id + "/", manifest = await json(prefix + "manifest.json");
  const {templates} = await json("templates.json");
  const chunks = Object.fromEntries(await Promise.all(Object.entries(manifest.chunks)
    .map(async ([key, meta]) => [key, await json(prefix + meta.file)])));
  return {manifest, templates, chunks};
}

// Read bounded tiles through the normal renderer, including implicit lines,
// shared pawns and the suppression of a line inside a fixed component. The
// survey needs only the area between the departing crossings and the walls.
async function surveyBoard(manifest, templates, parts, regions) {
  const tile = 128, chunks = {};
  for (const part of parts) {
    const key = square(Math.floor(part[2] / tile), Math.floor(part[3] / tile));
    (chunks[key] ??= []).push(part);
  }
  const metadata = Object.fromEntries(Object.keys(chunks).map(k => [k, {}]));
  const store = new PositionStore({...manifest, chunkSize:tile, chunks:metadata}, templates, "", chunks);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [, i, x, y] of regions) {
    minX = Math.min(minX, x - 4); minY = Math.min(minY, y - 4);
    maxX = Math.max(maxX, x + templates[i].width + 4); maxY = Math.max(maxY, y + templates[i].height + 4);
  }
  const width = maxX - minX + 1, cells = new Uint8Array(width * (maxY - minY + 1));
  const index = (x, y) => (y - minY) * width + x - minX;
  for (let x = minX; x <= maxX; x += tile) for (let y = minY; y <= maxY; y += tile) {
    const bounds = {minX:x, maxX:Math.min(maxX,x+tile-1), minY:y, maxY:Math.min(maxY,y+tile-1)};
    await store.ensureBounds(bounds);
    const {pieces,truncated} = store.visiblePieces(bounds);
    if (truncated) throw new Error("Renderer truncated a survey tile");
    for (const [u,v,piece] of pieces) cells[index(u,v)] = piece === "queensW" ? 2 : piece === "pawnsB" ? 3 : 1;
  }
  const pipes = new Map();
  return {
    store, maxY,
    occupied: (x,y) => cells[index(x,y)] !== 0,
    blackPawn: (x,y) => cells[index(x,y)] === 3,
    departingQueen(x,y,side) {
      for (let distance=1; distance<=4; distance++) {
        const from = [x-side*distance, y+distance];
        const piece = cells[index(...from)];
        if (piece) return piece === 2 ? from : null;
      }
      return null;
    },
    async pipe(from,to) {
      const key = [...from,...to].join();
      if (!pipes.has(key)) {
        if (pipes.size>=8192) pipes.clear();
        pipes.set(key,crossesMarchInterior(store,from,to) || await usesForbiddenMarchPipe({store}, from, to));
      }
      return pipes.get(key);
    }
  };
}

function crossingFloors(template) {
  const piece = (x, y) => template.pieceMap.get(square(x, y));
  const roof = new Set(marchRoofPawns(template).map(point => point.join()));
  const exitsBelow = (x, y, dx) => {
    for (let row = y - 1; row >= 0; row--) {
      if (!piece(x + dx, row)) continue;
      return y - row > 5 && (roof.has(square(x + dx, row))
        || [-1, 1].some(side => roof.has(square(x + dx + side, row + 2))));
    }
    return true;
  };
  return template.pieces.filter(([x, y, actor]) =>
    actor === "pawnsW" && piece(x, y + 1) === "queensW"
    && !piece(x, y - 1) && !piece(x, y - 2)
    && [-1, 1].some(d => piece(x + d, y) === "pawnsW" && piece(x + d, y + 1) === "queensW"
      && piece(x + 2 * d, y + 2) === "queensW")
    && [-1, 0, 1].some(dx => exitsBelow(x, y, dx)));
}

function roofTargets(world, templates, sections) {
  const files = [];
  for (const [, i, ox, oy] of sections) {
    const tile=templates[i];
    const roofs=marchRoofPawns(tile).filter(([u,v])=>!roofOverInterior(tile,u,v));
    for(const {x,y} of marchSideFaces(tile).values())roofs.push([x,y]);
    for (const [u,v] of roofs) {
    const x=ox+u, y=oy+v;
    if (!world.blackPawn(x,y)) continue;
    // All approaches along this file stop at the same first blocker above
    // the receiving pawn, whichever crossing supplied the travellers.
    let ceiling=y+1;
    while (ceiling<=world.maxY && !world.occupied(x,ceiling)) ceiling++;
    files.push({x,y,ceiling,order:files.length});
    }
  }
  files.sort((a,b)=>a.x-b.x);
  return files;
}

async function firstApproach(world, [hx, hy], targets, center = null) {
  const paths=[];
  for (const depth of [1,2]) for (const side of [-1,1]) {
    const launch=[hx+side*depth,hy-depth], from=world.departingQueen(hx,hy,side);
    if (!from || world.occupied(...launch)
      || depth===2 && world.occupied(hx+side,hy-1) || await world.pipe(from,launch)) continue;
    for (const slope of [0,-1]) {
      const edge = dx => {
        let x=launch[0], y=launch[1];
        const limit=dx>0?targets.at(-1).x:targets[0].x;
        while ((limit-x)*dx>0 && !world.occupied(x+dx,y+slope)) { x+=dx; y+=slope; }
        return x;
      };
      paths.push({launch,slope,left:edge(-1),right:edge(1)});
    }
  }
  if (!paths.length) return null;
  const left=Math.min(...paths.map(p=>p.left)), right=Math.max(...paths.map(p=>p.right));
  let lo=0, hi=targets.length;
  while (lo<hi) {
    const mid=Math.floor((lo+hi)/2);
    if (targets[mid].x<left) lo=mid+1; else hi=mid;
  }
  const candidates=[];
  for (let i=lo;i<targets.length && targets[i].x<=right;i++) {
    const t=targets[i];
    if (t.y<hy-1 && (center===null || Math.sign(t.x-center)===Math.sign(hx-center))) candidates.push(t);
  }
  candidates.sort((a,b)=>Math.abs(a.x-hx)-Math.abs(b.x-hx)||b.y-a.y||a.order-b.order);
  for (const {x,y,ceiling} of candidates) for (const {launch,slope,left,right} of paths) {
    if (x<left || x>right) continue;
    const bend=[x,launch[1]+slope*Math.abs(x-launch[0])], target=[x,y];
    if (bend[1]<=y || bend[1]>=ceiling || await world.pipe(launch,bend) || await world.pipe(bend,target)) continue;
    return {hole:[hx,hy],launch,bend,target};
  }
  return null;
}

export async function crossingGeometryInventory(id) {
  const {manifest,templates,chunks}=await position(id), parts=Object.values(chunks).flat();
  const middle=parts.filter(([,i])=>templates[i].source.endsWith("_state_middle.txt"));
  const middleY=middle[0][3];
  const topOfMiddle=Math.max(...middle.map(([,i,,y])=>y+templates[i].height-1));
  const joins=parts.filter(([,i,,y])=>/\/wall_(left|right)_t\.txt$/.test(templates[i].source)
    && y<=topOfMiddle && y+templates[i].height>middleY);
  const middleSections=new Set([...middle,...joins]);
  const intermediate=parts.filter(p=>middleSections.has(p));
  const outer=parts.filter(([,i])=>/_state_bottom\.txt$|\/wall_bottom_(left|right)_corner\.txt$/.test(templates[i].source));
  const crossingParts=parts.filter(([,i])=>pipeCrossing(templates[i].source));
  const tops=parts.filter(([,i])=>templates[i].source.endsWith("_state_top.txt"));
  const world=await surveyBoard(manifest,templates,parts,[...crossingParts,...middle,...joins,...outer,...tops]);
  const wallTargets=roofTargets(world,templates,intermediate), bottomTargets=roofTargets(world,templates,outer);
  const crossings = [];
  for (const [, i, ox, oy] of crossingParts) {
    const template = templates[i];
    const targets = oy > (joins[0]?.[3] ?? topOfMiddle) ? wallTargets : bottomTargets;
    const center = ox + (template.source.endsWith("/pipe_r_leak.txt") ? 19 : 11);
    // The retained critical crossing game first liberates local Q(21,26).
    // The right-facing template reflects this origin to Q(9,26).
    const release = template.source.includes("no_leak") ? null
      : marchWallSector(template, [template.source.endsWith("/pipe_r_leak.txt") ? 9 : 21, 26]);
    const groups = new Map();
    for (const [x, y] of crossingFloors(template)) {
      const sector = marchWallSector(template, [x, y + 1]);
      if (!groups.has(sector)) groups.set(sector, {sector, criticalRelease: sector === release, holes: 0, clear: 0});
      const group = groups.get(sector);
      group.holes++;
      const witness = await firstApproach(world, [ox + x, oy + y], targets, center);
      if (witness) {
        group.clear++;
        group.example ??= witness;
      }
    }
    crossings.push({source: template.source, origin: [ox, oy], sectors: [...groups.values()]});
  }
  // State-top departures over the JZ and BLACK-input blocks illuminate a
  // different obstruction from a closed crossing. Record the first original
  // physical blocker directly below the hole, including its component.
  const examples = id === "small-dec" ? [[149, 41], [104, 24]] : id === "small-black-io" ? [[118, 33]] : [];
  const stateTopApproaches = [];
  for (const hole of examples) {
    const obstacle = await world.store.firstOccupiedOnSegment(hole, [hole[0], middleY]);
    const owner = obstacle && parts.find(([, i, x, y]) =>
      templates[i].pieceMap.has(square(obstacle.x - x, obstacle.y - y)));
    stateTopApproaches.push({hole, obstacle, source: owner ? templates[owner[1]].source : null,
      approach: await firstApproach(world, hole, wallTargets)});
  }
  const sectors = crossings.flatMap(c => c.sectors), critical = sectors.filter(s => s.criticalRelease);
  return {id, states:manifest.states.length, placements: crossings.length, placementsWithApproach: crossings.filter(c => c.sectors.some(s => s.clear)).length,
    sectors: sectors.length, sectorsWithApproach: sectors.filter(s => s.clear).length,
    criticalReleaseSectors: critical.length, criticalReleaseSectorsWithApproach: critical.filter(s => s.clear).length,
    candidateOpenings:sectors.reduce((n,s)=>n+s.holes,0),openingsWithApproach:sectors.reduce((n,s)=>n+s.clear,0),
    stateTopApproaches, crossings};
}

async function main(selected) {
  if (selected.some(id=>!machines.includes(id)) || new Set(selected).size!==selected.length)
    throw new Error("Choose distinct machine IDs from "+machines.join(", "));
  const results = [];
  for (const id of selected.length ? selected : machines) {
    const row=await crossingGeometryInventory(id);
    results.push(row);
    console.log(`${row.id}: ${row.placementsWithApproach}/${row.placements} placements, ${row.sectorsWithApproach}/${row.sectors} wall sectors, ${row.criticalReleaseSectorsWithApproach}/${row.criticalReleaseSectors} critical-release sectors, ${row.openingsWithApproach}/${row.candidateOpenings} openings have a clear approach.`);
  }
  const output = new URL("../../../.tmp/", import.meta.url);
  await mkdir(output, {recursive:true});
  const filename=selected.length?`march-approach-${selected.join("_")}.json`:"march-approach-inventory.json";
  await writeFile(new URL(filename, output), JSON.stringify(results, null, 2) + "\n");
  console.log(".tmp/"+filename);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
