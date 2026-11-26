import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {basename} from "node:path";
import {prepareReleaseEscape,releaseEscapeCases} from "../fixtures/march-release-escape.js";
import {packExitSeeds,expandExitSeeds} from "../../../src/review/march/departures/march-exit-seeds.js";

const root=new URL("../../../",import.meta.url),source=process.argv[2];
if(!source)throw Error("Supply the full first-departure result from tools/march/probes/probe-march-release-exits.js.");
const bytes=await readFile(source),report=JSON.parse(bytes),hash=b=>createHash("sha256").update(b).digest("hex");
if(report.releaseEvidence!=="full" || basename(source)!==hash(bytes)+".json")throw Error("Expected a content-addressed full first-departure result.");
const results=new Map(report.cases.map(r=>[r.id,r])),positions=[],starts=[],plies=[],cases=[];
function dictionary(rows){
  const ids=new Map();
  return row=>{
    const key=JSON.stringify(row);
    if(!ids.has(key)){ids.set(key,rows.length);rows.push(row);}
    return ids.get(key);
  };
}
const boardId=dictionary(positions),startId=dictionary(starts),plyId=dictionary(plies);
for(const entry of await releaseEscapeCases(true)){
  const row=results.get(entry.item.id);
  if(row?.source!==entry.source)throw Error("Missing first-departure result for "+entry.item.id);
  const {definition,game,march}=await prepareReleaseEscape(entry),first=game.history[0].before;
  const start=startId([boardId(definition),game.store.manifest.markers.whiteQueenStart,[...first.removed],[...first.dynamic]]);
  const prefix=game.history.map(m=>plyId([...m.from,...m.to,m.before.turn,m.before.halfmoves]));
  const result=row.exit??row.terminal;
  cases.push({id:row.id,source:row.source,scope:row.releaseScope??null,start,prefix,origin:march.part.slice(2,4),
    outcome:row.exit?"Native queen left the wall":row.terminal?"White captured the king":"First departure unavailable",
    ...(result?{white:result.white,from:result.from,to:result.to,opening:result.opening}:{reason:row.failure})});
}
if(cases.length!==report.cases.length)throw Error("Release case count differs from the full probe.");
const data={version:1,sourceSha256:hash(bytes),openingLimit:report.openingLimit,whiteTurnLimit:report.whiteTurnLimit,positions,starts,plies,cases};
const file=new URL("src/data/march-first-exit-seeds.json",root),archive=new URL("audit-results/march-first-exits/",root);
const physical=JSON.stringify(data)+"\n",packed=packExitSeeds(data);
if(JSON.stringify(expandExitSeeds(packed))+"\n"!==physical)throw Error("The compact seeds changed a physical record.");
await mkdir(archive,{recursive:true});
await writeFile(new URL("seeds-"+hash(physical)+".json",archive),physical);
const old=await readFile(file).catch(e=>{if(e.code!=="ENOENT")throw e;});
if(old)await writeFile(new URL("seeds-"+hash(old)+".json",archive),old);
await writeFile(file,JSON.stringify(packed)+"\n");
console.log(cases.length+" activation positions, "+positions.length+" machines, "+starts.length+" unique setups. Canonical seeds "+hash(physical));
