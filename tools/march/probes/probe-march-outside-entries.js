import {readFile,writeFile,mkdir} from "node:fs/promises";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {usesForbiddenMarchPipe} from "../../../src/march/routes/victory-march-route.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {replayOutsideEntry} from "../../../src/review/march/departures/march-outside-replay.js";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";

const root=new URL("../../../",import.meta.url);
const load=async file=>JSON.parse(await readFile(new URL(file,root),"utf8"));
export const outsideCounts={clocked:47,jzdec:42,black:16};
export async function outsideInputs(){
  const [collection,pieces]=await Promise.all([load("src/data/victory-march-games.json").then(expandMarchGames),load("src/data/builder-pieces.json")]);
  const positions=Object.fromEntries(Object.keys(outsideCounts).map(id=>[id,{definition:collection.positions[id].definition}]));
  return {positions,pieces};
}
export async function outsideStore(definition,pieces){
  const {manifest,templates,chunks}=await createCustomPosition(definition,"pair-activation",pieces);
  return new PositionStore(manifest,templates,"",chunks);
}
// Independent inventory of original exposed roof pawns. Take both ends and
// the midpoint of each uninterrupted run on each distinct terrace. Include
// only files where the arriving pair has an unobstructed approach from above.
async function entryFiles(store,part) {
  const [,id,ox,oy] = part, template = store.templates[id], rows = new Map(),interior=deviationRegions(template).interior;
  for (const [x,y,piece] of template.pieces) {
    const at = (dx,dy) => template.pieceMap.get([x+dx,y+dy].join());
    if (piece !== "pawnsB" || at(0,-1) !== "pawnsW" || at(0,-2) !== "rooksW" || at(0,-3) !== "queensW") continue;
    // The solid strip beneath the receiving rook must end at an exterior
    // face. An empty interval before a separate terrace counts as exterior.
    let row=y-1;
    while(row>=0 && template.pieceMap.has([x,row].join()) && !interior.has([x,row].join()))row--;
    if(interior.has([x,row].join()))continue;
    const target = [ox+x,oy+y], above = [ox+x,oy+template.height+3];
    if (await store.staticPieceAt(...above) || await store.firstOccupiedOnSegment(above,target)) continue;
    if (await usesForbiddenMarchPipe({store},above,target)) continue;
    let isolated=true;
    for (let dx=-1; dx<=1; dx++) for (let dy=-1; dy<=1; dy++) {
      if ((dx||dy) && await store.staticPieceAt(target[0]+dx,target[1]+dy)==="pawnsB") isolated=false;
    }
    if (!isolated) continue;
    if (!rows.has(y)) rows.set(y,[]);
    rows.get(y).push(x);
  }
  const entries=[];
  for (const [y,xs] of rows) {
    let run=[];
    function finish() {
      for (const x of new Set([run[0],run[Math.floor(run.length/2)],run.at(-1)])) entries.push([ox+x,oy+y]);
    }
    for (const x of xs.sort((a,b)=>a-b)) {
      if (run.length && x-run.at(-1)>2) {finish();run=[];}
      run.push(x);
    }
    finish();
  }
  return entries;
}

function receivingParts(store,id){
  return store.manifest.overview.components.filter(([i,,oy])=>{
    const s=store.templates[i].source;
    if (id!=="clocked") return s.includes(id==="jzdec"?"jzdec_":"black_input_") && /_state_(middle|bottom)\.txt$/.test(s);
    return /_state_(middle|bottom)\.txt$|wall_bottom_(left|right)_corner\.txt$/.test(s) ||
      /wall_(left|right)_t\.txt$/.test(s) && oy<0;
  });
}

export async function outsideEntries(store,id){
  const parts=receivingParts(store,id),entries=[];
  for(const [i,x,y] of parts){
    const part=[null,i,x,y],targets=await entryFiles(store,part);
    if(!targets.length)throw Error("No entry files for "+store.templates[i].source);
    for(const target of targets)entries.push({part,target});
  }
  if(entries.length!==outsideCounts[id])throw Error("The receiving-wall inventory changed for "+id);
  return entries;
}

async function collect(publish){
  const {positions,pieces}=await outsideInputs(),cases=[],full=[];
  for(const [id,{definition}] of Object.entries(positions)){
    const store=await outsideStore(definition,pieces),strategy=new WhiteStrategy(store);
    try{
      for(const {part,target} of await outsideEntries(store,id)){
        const [,i,x,y]=part,source=store.templates[i].source;
        const replay=await replayOutsideEntry(store,strategy,part,target);
        const last=replay.moves.at(-1),key=[id,x,y,...target].join("/");
        const row={id:key,position:id,source,origin:[x,y],local:[target[0]-x,target[1]-y],activationPly:replay.activations[0].ply,
          white:replay.white,opening:replay.opening,openingPly:replay.openingPly,plies:replay.moves.length,from:last.from,to:last.to};
        cases.push(row);full.push({...row,moves:replay.moves});
      }
      console.log(id,outsideCounts[id]);
    }finally{strategy.dispose();}
  }
  const archive=new URL("audit-results/march-outside-entries/",root);
  await mkdir(archive,{recursive:true});
  const hash=s=>createHash("sha256").update(s).digest("hex");
  const body=JSON.stringify({node:process.versions.node,positions,cases:full})+"\n",sha256=hash(body);
  await writeFile(new URL(sha256+".json",archive),body);
  const report=JSON.stringify({format:"march-outside-entries/v1",node:process.versions.node,fullSha256:sha256,positions,cases})+"\n";
  const output=new URL(publish?"src/data/march-outside-activations.json":".tmp/march-outside-activations.json",root);
  if(publish){
    let old;try{old=await readFile(output);}catch(error){if(error.code!=="ENOENT")throw error;}
    if(old)await writeFile(new URL(hash(old)+".json",archive),old);
  }else await mkdir(new URL(".tmp/",root),{recursive:true});
  await writeFile(output,report);
  console.log(cases.length+" physical departures, "+Buffer.byteLength(report)+" compact bytes, full evidence "+sha256);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  if(process.argv.slice(2).some(a=>a!=="--publish"))throw Error("Use node tools/march/probes/probe-march-outside-entries.js [--publish].");
  await collect(process.argv.includes("--publish"));
}
