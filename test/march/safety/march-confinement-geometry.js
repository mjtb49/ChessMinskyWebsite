import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {deviationRegions,deviationRegionSteps} from "../../../src/analysis/components/black-deviation-regions.js";
import {marchSetupWitnesses} from "../../../src/review/march/departures/march-setup-witnesses.js";
import {marchSetupSignature} from "../../../src/march/victory-march-confinement.js";
import {generateMarchSetupIndex} from "../../../tools/march/evidence/build-march-setup-witnesses.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));

test("all original region masks and deterministic traversal orders agree in synchronous and incremental construction",()=>{
  const hash=createHash("sha256");
  for(const template of templates){
    const regions=deviationRegions(template),steps=deviationRegionSteps(template);
    let step=steps.next();
    while(!step.done)step=steps.next();
    assert.deepEqual(step.value,regions,template.source);
    hash.update(JSON.stringify(regions,(_key,value)=>value instanceof Set?[...value]:value)+"\n");
  }
  assert.equal(hash.digest("hex"),"5a70767ae96433b51dc3ac2643af5c1b0fb5b37baeed97c632c17170ae6c1116");
});

test("the setup index reproduces every template and an edited rectangle or entrance gets a different signature",async()=>{
  assert.deepEqual(await generateMarchSetupIndex(templates),marchSetupWitnesses);
  const original=templates.find(t=>t.source==="state_caps/inc_state_top.txt");
  const [signature]=marchSetupWitnesses[original.source];
  for(const edit of [{pieces:[...original.pieces,[22,34,"queensW"]]},{flags:{}},{width:original.width+1},{gateBishopGroups:[]}]){
    assert.notEqual(await marchSetupSignature({...original,...edit}),signature);
  }
});
