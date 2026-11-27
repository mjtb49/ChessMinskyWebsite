import { bundledMachineUrl } from "../../construction/node-machine-data.js";
import {readFile} from "node:fs/promises";

const inputFiles={
  "nice-5":"example_machine_1",
  "number-9":"number_game",
  "collatz-13":"collatz_true",
  "collatz-20":"collatz_false",
};
export const marchMachineSources=Object.values(inputFiles).map(bundledMachineUrl);
export const isLargeMarchMachine=id=>Object.hasOwn(inputFiles,id);

export function twoHaltDefinition(branch,clock=true) {
  return {name:"Two HALT chambers",start:"Branch",registers:[["0",branch],["1",0],["2",0]],
    defaultInputRegister:"0",fiftyMoveRule:clock,states:[
      {name:"First",instruction:["halt"]},{name:"Second",instruction:["halt"]},
      {name:"Branch",instruction:["jump if zero & decrement","0",["First"],["Second"]]}]};
}

export async function largeMarchDefinition(id) {
  const file=inputFiles[id];
  if(!file)return null;
  const source=bundledMachineUrl(file);
  const definition=JSON.parse(await readFile(source,"utf8"));
  definition.fiftyMoveRule=true;
  if(id!=="collatz-20")return definition;

  // The twenty-state probe enters the stock program with all counters empty.
  // Place its INC/JZDEC before the input-transfer gates to exercise the two
  // starting components on the right-hand side of the logic block.
  const transferStates=definition.states.splice(definition.states.findIndex(s=>s.name==="16"));
  definition.states.push(
    {name:"I0",instruction:["increment","0",["D0"]]},
    {name:"D0",instruction:["jump if zero & decrement","0",[definition.start],[definition.start]]},
    ...transferStates.reverse(),
  );
  definition.name="Collatz false with a two-state prelude";
  definition.start="I0";
  return definition;
}
