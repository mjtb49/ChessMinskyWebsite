import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,readFile,rename,writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {expandMarchGames,packMarchGames} from "../../../src/review/march/march-game-library.js";

const root=new URL("../../../",import.meta.url);
const text=data=>JSON.stringify(data)+"\n";
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");

export async function publishMarchGames(path,archive,current){
  const full=text(current), packed=packMarchGames(current,{shareReasonPatterns:true});
  assert.deepEqual(expandMarchGames(packed),current);
  await mkdir(archive,{recursive:true});
  await writeFile(new URL(hash(full)+".json",archive),full);
  const previous=await readFile(path).catch(e=>{if(e.code!=="ENOENT")throw e;});
  if(previous){
    await writeFile(new URL(hash(previous)+".json",archive),previous);
    const previousFull=text(expandMarchGames(JSON.parse(previous)));
    await writeFile(new URL(hash(previousFull)+".json",archive),previousFull);
  }
  const temp=new URL(path.href+"."+process.pid+".tmp");
  await writeFile(temp,text(packed));
  await rename(temp,path);
  console.log("Published",current.games.length,"games. Full record SHA-256",hash(full));
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const games=JSON.parse(await readFile(new URL(".tmp/victory-march-games.json",root)));
  await publishMarchGames(new URL("src/data/victory-march-games.json",root),new URL("audit-results/victory-march/",root),games);
}
