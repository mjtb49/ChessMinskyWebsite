const paths={
  upperReturn:[[16,22],[9,23],[15,23],[10,24],[14,24],[11,25],[13,25]].map(v=>[[12,26],v,[12,26]]),
  upperLane:[[[12,26],[13,25],[14,26]]],lowerLane:[[[10,14],[9,13],[8,14]]],
  upperShield:[[[12,26],[8,22],[7,23]]],lowerShield:[[[10,14],[14,10],[15,11]]]
};
// Black turns since this reference's first HALT-lock contact. Each row
// reproduces the actual board, including any wall queen already released.
const positions=[
  ["recapture",{upperReturn:[13],upperLane:[13],upperShield:[14,15],lowerShield:[34,35]}],
  ["wait",{upperReturn:[13],upperLane:[13],upperShield:[14,15],lowerShield:[33,34]}],
  ["497",{upperLane:[3],lowerShield:[21,22]}],
  ["497-register",{upperLane:[3],lowerShield:[21,22]}],
  ["505-register",{upperReturn:[14],upperLane:[14],upperShield:[15,16],lowerLane:[22]}],
  ["opposite-gates",{upperReturn:[15],upperLane:[15],upperShield:[16,17]}]
];
export {paths as clockBishopPaths,positions as clockBishopReferences};

const names={upperReturn:"Upper bishop recloses its gate",upperLane:"Upper bishop crosses the gate",
  lowerLane:"Lower bishop crosses the gate",upperShield:"Upper bishop takes the shielding pawn",
  lowerShield:"Lower bishop takes the shielding pawn"};

export function clockBishopCases(record){
  const reference=positions.find(([id])=>record.id==="halt-clock-"+id);
  if(!reference)return [];
  const choices=[],world=([x,y])=>[x+record.clock[0],y+record.clock[1]];
  for(const [kind,turns] of Object.entries(reference[1]))for(const turn of turns){
    for(const [index,path] of paths[kind].entries()){
      const [from,to,end]=path.map(world);
      choices.push({pair:kind+"-"+turn+"-"+(index+1),title:names[kind],ply:record.start+2*turn,
        move:{from,to,piece:"bishopsB"},second:{from:to,to:end,piece:"bishopsB"}});
    }
  }
  return choices;
}
