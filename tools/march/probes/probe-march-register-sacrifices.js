import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {PositionStore} from "../../../src/chess/position-store.js";
import {expandMarchGames,packMarchGames} from "../../../src/review/march/march-game-library.js";
import {stockBlackSacrificeCases,playStockBlackSacrifice} from "../../../src/review/march/captures/march-stock-black-sacrifices.js";
import {openingSacrificeCases,playOpeningSacrifice} from "../fixtures/march-opening-sacrifice-cases.js";
import {publishMarchUpdate} from "../evidence/publish-standard-games.js";
import {readSacrificeTrialSource} from "../fixtures/march-game-source.js";

const root=new URL("../../../",import.meta.url),read=path=>readFile(new URL(path,root)),json=async p=>JSON.parse(await read(p));
const sha=b=>createHash("sha256").update(b).digest("hex"),args=process.argv.slice(2);
const components=args.includes("--components"),stockOnly=args.includes("--stock");
if(args.some(a=>!["--publish","--stock","--components"].includes(a))||components&&stockOnly||
    args.includes("--publish")&&(components||stockOnly))throw Error("Use [--publish | --stock | --components].");
const standard=expandMarchGames(await json("src/data/victory-march-games.json"));
const stock="src/data/positions/small-black-io/",manifest=await json(stock+"manifest.json");
const {templates}=await json("src/data/templates.json");
const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks).map(async([key,c])=>[key,await json(stock+c.file)])));
const store=new PositionStore(manifest,templates,"",chunks);
const games=[],positions={};
const sourceSha256=sha(JSON.stringify(standard)+"\n");
async function fingerprint(){
  const files=new Map(),pending=[new URL(import.meta.url),new URL("src/data/builder-pieces.json",root),new URL("src/data/templates.json",root),
    new URL(stock+"manifest.json",root),...Object.values(manifest.chunks).map(c=>new URL(stock+c.file,root))];
  while(pending.length){
    const url=pending.pop(),name=url.href.slice(root.href.length);if(files.has(name))continue;
    const body=await read(name);files.set(name,sha(body));
    if(name.endsWith(".js"))for(const m of body.toString().matchAll(/(?:from\s*|import\s*\()\s*["'](\.[^"']+)["']/g))pending.push(new URL(m[1],url));
  }
  return sha(JSON.stringify([...files].sort()));
}
const runtime={node:process.versions.node,sha256:await fingerprint()},cache=new URL("audit-results/victory-march/sacrifices/"+runtime.sha256+"/",root);
await mkdir(cache,{recursive:true});
async function measured(id,run){
  const path=new URL(id+".json",cache);
  try{const saved=JSON.parse(await readFile(path));if(saved.sourceSha256===sourceSha256)return saved.result;}
  catch(e){if(e.code!=="ENOENT")throw e;}
  const result=await run();await writeFile(path,JSON.stringify({sourceSha256,result})+"\n");return result;
}
for(const s of components?[]:stockBlackSacrificeCases){
  const {record,mainline}=await measured(s.id,()=>playStockBlackSacrifice(store,s));
  const position=record.position;
  if(positions[position])assert.deepEqual(positions[position].mainline,mainline);
  positions[position]={definition:{name:manifest.label,states:manifest.states.map(s=>({name:String(s[0]),instruction:s[6]})),fiftyMoveRule:manifest.fiftyMoveRule},
    stockMachine:"small-black-io",mainline};
  record.challengePly=record.moves.findIndex(m=>m.role==="Register sacrifice")+record.prefix+1;
  assert.ok(record.challengePly>record.prefix);
  games.push(record);console.log(record.id,record.outcome,record.prefix+record.moves.length);
}
for(const c of stockOnly?[]:openingSacrificeCases){
  const g=await measured(c[1]+"-"+c[2],()=>playOpeningSacrifice(c));
  games.push(g);console.log(g.id,g.outcome,g.startPly+g.moves.length);
}
if(components||stockOnly){console.log("Saved verified physical games in "+cache.pathname);process.exit(0);}
assert.equal(await fingerprint(),runtime.sha256,"The strategy changed while collecting. Rerun to publish its current moves.");
const full={sourceSha256,standardRuntime:standard.runtime.sha256,runtime,positions,games},packed=packMarchGames(full);
assert.deepEqual(expandMarchGames(packed),full);
const body=JSON.stringify(packed)+"\n";
await writeFile(new URL(".tmp/march-opening-sacrifices.json",root),body);
if(args.includes("--publish")){
  const archive=new URL("../",cache),source=new URL("src/data/march-opening-sacrifices.json",root);
  const prior=await readSacrificeTrialSource(source),trials=await json("src/data/sacrifice-capture-tests.json");
  assert.equal(sha(prior),trials.sourceSha256,"The archived trials must retain their exact physical source");
  await writeFile(new URL(sha(prior)+".json",archive),prior);
  const reference=expandMarchGames(JSON.parse(prior));
  const compact=JSON.stringify(packMarchGames(reference,{shareReasonPatterns:true}))+"\n";
  if(!Buffer.from(compact).equals(await readFile(source)))await writeFile(source,compact);
  assert.deepEqual(await readSacrificeTrialSource(source),prior);
  await publishMarchUpdate(new URL("src/data/march-current-sacrifices.json",root),archive,reference,full,{shareSiblingMoves:true});
}
console.log(sha(body),Buffer.byteLength(body));
