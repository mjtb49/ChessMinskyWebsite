import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {promisify} from "node:util";
import {expandMarchGames,packMarchGames} from "../../../src/review/march/march-game-library.js";
import {marchTraceStore} from "./check-march-capture-traces.js";
import {clockRouteStart} from "../fixtures/march-clock-arrival.js";
import {checkClockMarks} from "./check-halt-clock-path.js";

const root=new URL("../../../",import.meta.url),file=new URL("src/data/victory-march-games.json",root);
const output=new URL(".tmp/clock-publication/victory-march-games.json",root);
const body=value=>JSON.stringify(value)+"\n",sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const oldBytes=await readFile(file),old=expandMarchGames(JSON.parse(oldBytes)),source=sha(body(old));
const updated=structuredClone(old),selected=[];
for(const [i,g] of old.games.entries()){
  const p=old.positions[g.position],store=await marchTraceStore(p),ply=clockRouteStart(store,p,g);
  if(ply!==null)selected.push({i,g,ply});
}
const run=promisify(execFile);
let next=0,changed=false;
async function work(){
  while(next<selected.length){
    const {i,g,ply}=selected[next++],p=old.positions[g.position];
    await run(process.execPath,["tools/march/probes/probe-victory-march.js","--only="+g.id,"--clock-route","--resume"],{cwd:fileURLToPath(root)});
    const ran=JSON.parse(await readFile(new URL(".tmp/victory-march-"+g.id+".json",root))),game=ran.games[0];
    assert.equal(game.id,g.id);assert.equal(game.position,g.position);assert.equal(game.prefix,g.prefix);
    assert.equal(game.resumedAfter,ply);
    assert.deepEqual(game.moves.slice(0,ply-g.prefix),g.moves.slice(0,ply-g.prefix));
    assert.deepEqual(game.activations[0],g.activations[0]);
    assert.deepEqual(ran.positions[g.position].definition,p.definition);
    assert.deepEqual(ran.positions[g.position].mainline,p.mainline.slice(0,g.prefix));
    const moves=[...p.mainline.slice(0,g.prefix),...game.moves];
    const marks=checkClockMarks(await marchTraceStore(p),moves,game.activationPly);
    assert.ok(marks?.ok||!marks&&ply===g.prefix,"Incomplete marked HALT clock route in "+g.id);
    assert.equal(game.moves.at(-1).captured,"kingsB");
    updated.games[i]={...game,testedRuntime:ran.runtime};
    changed ||= JSON.stringify(updated.games[i])!==JSON.stringify(g);
    console.log(g.id,"resumed after",ply,"ended at",g.prefix+game.moves.length,game.outcome);
  }
}
await Promise.all(Array.from({length:3},work));
assert.equal(new Set(selected.map(({i})=>updated.games[i].testedRuntime.sha256)).size,1,
  "The responder changed while collecting the clock continuations. Run again to use its cached current games.");
if(!changed){console.log("All clock routes already match the recorded responder.");process.exit(0);}
updated.prefixSourceSha256=source;
const packed=packMarchGames(updated,{shareReasonPatterns:true});
assert.deepEqual(expandMarchGames(packed),updated);
const archive=new URL("audit-results/victory-march/",root);
await mkdir(archive,{recursive:true});await mkdir(new URL(".",output),{recursive:true});
for(const bytes of [oldBytes,body(old),body(updated)])await writeFile(new URL(sha(bytes)+".json",archive),bytes);
assert.equal(sha(await readFile(file)),sha(oldBytes),"The physical publication changed during collection.");
const bytes=body(packed);await writeFile(output,bytes);console.log(output.pathname,sha(bytes),Buffer.byteLength(bytes));
// Clock-only runs reuse historical prefixes. The complete standard probe
// owns the current publication, and dependent audits own this reference.
if(process.argv.includes("--publish"))await writeFile(new URL(sha(bytes)+".json",archive),bytes);
