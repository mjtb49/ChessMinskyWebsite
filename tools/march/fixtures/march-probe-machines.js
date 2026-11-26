import {readFile} from "node:fs/promises";

const inputFiles={
  "nice-5":"nice_machine",
  "number-9":"number_game",
  "collatz-13":"collatz_true",
  "collatz-20":"collatz_false",
};
export const marchMachineSources=Object.values(inputFiles).map(file=>new URL(`../../../data/machines/${file}.json`,import.meta.url));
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
  const source=new URL(`../../../data/machines/${file}.json`,import.meta.url);
  const definition=JSON.parse(await readFile(source,"utf8"));
  definition.fiftyMoveRule=true;
  if(id!=="collatz-20")return definition;

  // Each increment is undone by the following nonzero decrement. The
  // four states are on the normal path into the supplied Collatz program.
  definition.states.push(
    {name:"I0",instruction:["increment","0",["D0"]]},
    {name:"D0",instruction:["jump if zero & decrement","0",["I1"],["I1"]]},
    {name:"I1",instruction:["increment","1",["D1"]]},
    {name:"D1",instruction:["jump if zero & decrement","1",[definition.start],[definition.start]]},
  );
  definition.name="Collatz false with a four-state prelude";
  definition.start="I0";
  return definition;
}
