import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import path from "node:path";
import {expandViewerTemplate} from "../../src/chess/template-rows.js";
import {isDeviationComponent,originalDeviationRegions} from "../../src/analysis/components/black-deviation-regions.js";
import {portableReleaseRegions,releaseGeometryKey} from "../../src/strategy/white/release-region-geometry.js";

const hash=body=>createHash("sha256").update(body).digest("hex");

export async function publishReleaseRegions(output) {
  const packed=JSON.parse(await readFile(path.join(output,"data/viewer-templates.json"),"utf8"));
  const folder=path.join(output,"data/release-regions");
  await mkdir(folder,{recursive:true});
  const index={};
  for(const entry of packed){
    const template=expandViewerTemplate(entry);
    if(!isDeviationComponent(template))continue;
    const regions=portableReleaseRegions(originalDeviationRegions(template));
    const body=JSON.stringify(regions),digest=hash(body);
    assert.deepEqual(JSON.parse(body),regions,template.source);
    await writeFile(path.join(folder,digest+".json"),body);
    index[hash(releaseGeometryKey(template))]=digest;
  }
  return index;
}
