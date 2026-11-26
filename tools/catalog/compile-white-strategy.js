import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {compileWhiteCapturePolicy,WHITE_CAPTURE_POLICY_VERSION} from "../../src/strategy/white/white-strategy.js";
import {validateWhiteGuardianExceptions} from "../../src/strategy/white/white-guardian-exceptions.js";

// A validation command, not an exporter: roles derive from component geometry
// already loaded by the viewer. No policy files or target matrices are shipped.
export function createWhiteGuardianSummary(templates) {
  const components=templates.map(template=>{
    const policy=compileWhiteCapturePolicy(template),roles={};
    for(const actor of policy.actors)roles[actor.role]=(roles[actor.role]??0)+1;
    return {source:policy.source,geometryFingerprint:policy.geometryFingerprint,roles,actors:policy.actors.length,
      restrictedSquares:Object.keys(policy.staticCaptureSquares).length};
  });
  return {schemaVersion:WHITE_CAPTURE_POLICY_VERSION,actorCount:components.reduce((n,c)=>n+c.actors,0),components};
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const {templates}=JSON.parse(await readFile(new URL("../../src/data/templates.json",import.meta.url),"utf8"));
  validateWhiteGuardianExceptions(templates);
  const summary=createWhiteGuardianSummary(templates);
  const squares=summary.components.reduce((total,component)=>total+component.restrictedSquares,0);
  console.log(`Validated ${summary.actorCount} White actor roles and ${squares} static capture squares across ${summary.components.length} browser templates.`);
}
