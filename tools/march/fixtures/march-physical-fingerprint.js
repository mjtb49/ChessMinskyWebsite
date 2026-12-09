import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";

// Fingerprint the actual physical responder, including its lazily imported
// phase modules and the construction material used to assemble these boards.
export async function physicalProbeFingerprint(entry){
  const root=new URL("../../../",import.meta.url),files=new Map();
  const pending=[new URL(entry),new URL("src/data/builder-pieces.json",root)];
  while(pending.length){
    const url=pending.pop(),name=url.href.slice(root.href.length);
    if(files.has(name))continue;
    const bytes=await readFile(url);
    files.set(name,createHash("sha256").update(bytes).digest("hex"));
    if(/\.[cm]?js$/.test(name)){
      const source=bytes.toString();
      for(const m of source.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["'](\.[^"']+)["']/g))
        pending.push(new URL(m[1],url));
      for(const m of source.matchAll(/\brequire\s*\(\s*["'](\.[^"']+)["']\s*\)/g))
        pending.push(pathToFileURL(createRequire(url).resolve(m[1])));
    }
  }
  return createHash("sha256").update(JSON.stringify([...files].sort())).digest("hex");
}
