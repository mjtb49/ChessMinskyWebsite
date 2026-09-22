import { incrementLines, registerDestination, validateRegisterEntry } from "./inc-line.js";
import { machineSnapshot, registerGuidesFor } from "./abstract-machine.js";
import { valueAtCoordinate } from "./guide-math.js";

const cache = new WeakMap();
const DELAY = "State Blocks/Gate Bottom to Top.txt";
// Only linear-size semantic components participate in discovery. No pipe atoms,
// occupancy queries, or hypothetical input destinations are enumerated here.
export function instructionLines(manifest, templates) {
  const old = cache.get(manifest);
  if (old?.templates === templates) return old.lines;
  const byState = new Map();
  for (const [tpl,x,y,states] of manifest.overview?.components ?? []) {
    for (const state of states ?? []) {
      if (!byState.has(state)) byState.set(state,[]);
      byState.get(state).push([0,tpl,x,y]);
    }
  }
  const lines = [...incrementLines(manifest,templates)];
  for (const state of manifest.states ?? []) {
    const kind = state[6]?.[0];
    if (kind==="halt") {
      const top=(byState.get(state[0]) ?? []).find(p=>templates[p[1]].source==="State Caps/HALT State Top.txt");
      if(top)lines.push(buildHalt(manifest,templates,state,top));
      continue;
    }
    if (!["jump if zero & decrement","readblack"].includes(kind)) continue;
    const parts = byState.get(state[0]) ?? [];
    const source = name => parts.find(p=>templates[p[1]].source===name);
    const stem = kind==="readblack" ? "Black Input" : "JZDEC";
    const top=source(`State Caps/${stem} State Top.txt`), middle=source(`Misc/${stem} State Middle.txt`), bottom=source(`State Caps/${stem} State Bottom.txt`);
    const core=source(kind==="readblack" ? "State Blocks/Black input gate.txt" : "State Blocks/JZ.txt");
    if (!top || !middle || !bottom || !core) continue;
    const delays=parts.filter(p=>templates[p[1]].source===DELAY).sort((a,b)=>a[3]-b[3]);
    for (const branch of kind==="readblack" ? [null] : ["zero","nonzero"]) {
      lines.push(build(manifest,templates,state,top,middle,bottom,core,delays,branch));
    }
  }
  cache.set(manifest,{templates,lines});
  return lines;
}

// The king shuffles in its two-square cell while White opens the pawn wall.
// Captures are explicit edges, not permission to accept arbitrary captures.
function buildHalt(manifest,templates,state,top) {
  const squares={"pawn-row":[22,16],"lowest-pawn":[24,16],
    "check-square":[25,15],"king-upper":[25,19],"king-lower":[25,18]};
  const sequence=[
    {actor:"stateQueen",to:"pawn-row",text:"HALT gives White a forced checkmate in the manuscript. In this viewer's king-capture continuation, descend to the lowest pawn's row."},
    {actor:"blackKing",to:"king-lower",text:"Black shuffles the king down inside its two-square cell."},
    {actor:"stateQueen",to:"lowest-pawn",capture:"pawnsB",text:"Capture the lowest black pawn to open the enclosure."},
    {actor:"blackKing",to:"king-upper",text:"Black shuffles the king back up."},
    {actor:"stateQueen",to:"check-square",text:"Enter the enclosure's central file and attack the black king. The viewer continues to king capture rather than stopping at checkmate."},
    {actor:"blackKing",to:"king-lower",text:"Under the viewer's king-capture rules, Black makes one final king shuffle while attacked."},
    {actor:"stateQueen",to:{actor:"blackKing"},capture:"kingsB",text:"Capture the black king. White wins."},
  ];
  const id="halt-traversal",origin=top.slice(2);
  const nodes=Object.fromEntries(sequence.map((edge,i)=>[`step-${i}`,{edges:[{...edge,block:"king-enclosure",phase:"halt",id:`${id}-${i}`,next:i+1===sequence.length?"complete":`step-${i+1}`}]}]));
  nodes.complete={edges:[],text:"HALT complete: White has captured the black king."};
  const line={id,title:"HALT · capture the king",entry:"instruction",firstSquare:"pawn-row",start:"step-0",
    squares,nodes,demoQueenStart:[22,38],sequenceLength:sequence.length,actors:{stateQueen:{piece:"queensW",external:true},blackKing:{piece:"kingsB",start:"king-upper"}},
    blocks:{"king-enclosure":{minX:18,maxX:30,minY:9,maxY:25}},
    labels:{"pawn-row":"1","lowest-pawn":"2","check-square":"3"},
    bounds:{minX:0,maxX:templates[top[1]].width-1,minY:0,maxY:templates[top[1]].height-1}};
  return {key:`${id}:${state[0]}:${origin}`,component:top,origin,manifest,state,line,
    binding:{id,source:templates[top[1]].source,label:line.title,line},square(name){
      const point=squares[name];if(!point)throw new Error(`Unknown HALT square ${name}.`);
      const world=point.map((n,i)=>n+origin[i]);if(!world.every(Number.isSafeInteger))throw new Error("HALT coordinates are outside the exact integer range.");
      return world;
    }};
}

function build(manifest,templates,state,top,middle,bottom,core,delays,branch) {
  const origin=top.slice(2), squares={}, blocks={}, sequence=[], defenseTargets={};
  const registerIndex=branch===null ? 0 : state[6][1], name=`R${registerIndex+1}`;
  const actors={stateQueen:{piece:"queensW",external:true},registerQueen:{piece:"queensB",external:true}};
  const put=(id,p,[x,y])=>(squares[id]=[p[2]+x-origin[0],p[3]+y-origin[1]],id);
  const block=(id,p,[a,b,c,d])=>blocks[id]={minX:p[2]+a-origin[0],maxX:p[2]+b-origin[0],minY:p[3]+c-origin[1],maxY:p[3]+d-origin[1]};
  const move=(actor,to,text,id)=>sequence.push({actor,to,text,block:id,phase:id});
  const gate=(id,p,q1,q2,b,a,camera=id)=>{
    block(camera,p,[Math.min(q1[0],q2[0])-4,Math.max(q1[0],q2[0])+4,Math.min(q1[1],q2[1])-8,Math.max(q1[1],q2[1])+8]);
    actors[id]={piece:"bishopsB",start:put(`${id}-beta`,p,b)};
    move("stateQueen",put(`${id}-1`,p,q1),"Enter the gate and threaten its first critical pawn.",camera);
    move(id,put(`${id}-alpha`,p,a),id==="dual"
      ? `Move the ${branch==="zero"?"right":"left"} bishop: ${name} is ${branch==="zero"?"zero":"positive"}, so its queen can guard ${branch==="zero"?"JB but not JA":"JA but not JB"}.`
      : "Black defends the critical pawn and opens the crossing.",camera);
    move("stateQueen",put(`${id}-2`,p,q2),"Cross the gate and threaten its second critical pawn.",camera);
    move(id,`${id}-beta`,"Black restores the local bishop.",camera);
  };
  const tempo=(id,p,q,ray,text,camera=sequence.at(-1).block)=>{
    if(!blocks[camera])block(camera,p,[q[0]-4,q[0]+4,q[1]-8,q[1]+8]);
    const point=put(id,p,q), bounds=blocks[camera], local=squares[point];
    bounds.minX=Math.min(bounds.minX,local[0]-2);bounds.maxX=Math.max(bounds.maxX,local[0]+2);
    bounds.minY=Math.min(bounds.minY,local[1]-2);bounds.maxY=Math.max(bounds.maxY,local[1]+2);
    move("stateQueen",point,text,camera);
    move("registerQueen",{ray,horizontal:["S","JB","B","R"].includes(ray)},ray==="S"
      ? "Move the R1 queen onto S, preparing to enter X and defend the input block's critical pawn."
      : `Move the ${name} queen onto ${ray==="C" ? `R'${registerIndex+1}` : ray==="R" ? name : ray} to guard ${["JA","JB"].includes(ray)?"the branch's critical pawn":"the critical crossing"}.`,camera);
  };
  const delay=(p,i)=>{
    gate(`delay-${i}-lower`,p,[22,21],[8,21],[14,21],[18,17],`delay-${i}`);
    gate(`delay-${i}-upper`,p,[8,37],[22,37],[16,37],[12,33],`delay-${i}`);
    block(`delay-${i}`,p,[0,29,0,51]);
  };
  if (branch===null) {
    // Draft Figure 17, ag50; coordinates in the complete generated template.
    defenseTargets.registerPawn=[core[2]+32,core[3]+76];
    gate("entry-upper",top,[110,37],[96,37],[102,37],[106,33],"entry");
    gate("entry-lower",top,[96,21],[110,21],[104,21],[100,17],"entry");
    block("entry",top,[88,114,10,51]);
    gate("input-entry",core,[22,110],[8,110],[14,110],[18,106]);
    gate("input-upper",core,[8,92],[22,92],[16,92],[12,88]);
    tempo("S-entry",core,[22,82],"S","Begin the approach to the input block's critical pawn. Black brings the R1 queen toward X via S.");
    move("stateQueen",put("4",core,[26,82]),"Approach the critical pawn; Black must now occupy X to defend it.","input-upper");
    move("registerQueen",put("X",core,[32,50]),"Black moves the input queen from S to X.","input-upper");
    block("input-upper",core,[4,30,74,100]);
    gate("input-middle",core,[26,68],[8,68],[18,68],[22,64]);
    gate("input-lower",core,[8,52],[26,52],[16,52],[12,48]);
    move("stateQueen",put("9",core,[30,48]),"Threaten the input queen on X. Black must choose its new value by retreating along S.","input-lower");
    move("registerQueen",{input:"black"},"Choose the new nonnegative R1 value by moving the queen from X onto S. The assignment finishes when it returns to R1.","input-lower");
    block("input-lower",core,[4,36,40,60]);
    gate("input-final",core,[30,36],[12,36],[22,36],[26,32]);
    gate("input-exit",core,[12,20],[22,20],[16,20],[14,18]);
    gate("down",middle,[110,21],[96,21],[102,21],[106,17]);
    gate("bottom-first",bottom,[96,50],[78,50],[88,50],[92,46]);
    gate("bottom-second",bottom,[78,34],[60,34],[70,34],[74,30]);
    gate("bottom-third",bottom,[60,16],[42,16],[52,16],[56,12]);
    tempo("R-return",bottom,[8,50],"R","Turn onto the return pipe. Black transfers the chosen input from S to R1.","R-return");
    delays.forEach(delay);
    gate("up",middle,[8,21],[22,21],[16,21],[12,17]);
    gate("exit-lower",top,[22,21],[8,21],[14,21],[18,17],"exit");
    gate("exit-upper",top,[8,37],[22,37],[16,37],[12,33],"exit");
    block("exit",top,[4,26,10,51]);
  } else {
    const zero=branch==="zero";
    // Draft Figures 13/15: the JA/JB pawn threatened together with the
    // lower gate pawn from square 4 (not the later queen-release pawn).
    defenseTargets.registerPawn=[core[2]+(zero?81:27),core[3]+42];
    gate("entry-upper",top,[198,44],[184,44],[190,44],[194,40],"entry");
    gate("entry-lower",top,[184,28],[198,28],[192,28],[188,24],"entry");
    block("entry",top,[176,202,14,58]);
    gate("jz-entry",core,[66,80],[48,80],[58,80],[62,76]);
    gate("dual",core,[48,64],zero?[70,64]:[34,64],zero?[64,64]:[40,64],zero?[56,56]:[51,53]);
    block("dual",core,zero?[44,74,52,72]:[30,55,49,72]);
    tempo("branch-tempo",core,zero?[74,60]:[30,60],zero?"JB":"JA",`The register was ${zero?"zero":"positive"} on entry: follow the ${zero?"JB (zero)":"JA (decrement)"} route. Black may guard the branch pawn and the lower gate pawn in either order.`);
    gate("jz-lower",core,zero?[74,42]:[30,42],zero?[56,42]:[48,42],zero?[66,42]:[38,42],zero?[70,38]:[34,38]);
    // Black may guard this gate before White leaves the branch-tempo square.
    block("jz-lower",core,zero?[52,78,34,68]:[26,52,34,68]);
    gate("jz-exit",core,zero?[56,24]:[48,24],zero?[66,24]:[22,24],zero?[60,24]:[36,24],zero?[58,22]:[42,18]);
    if (zero) {
      gate("down-zero",middle,[198,21],[184,21],[190,21],[194,17]);
      for (const [i,x,y] of [[0,184,64],[1,202,48],[2,220,32],[3,238,16]])
        gate(`bottom-zero-${i}`,bottom,[x,y],[x+18,y],[x+8,y],[x+4,y-4]);
      tempo("R-return",bottom,[272,32],"R",`Finish the long U-turn. Black next returns JB → ${name} without changing the zero register.`);
      delays.filter(p=>p[2]>middle[2]+200).forEach(delay);
      gate("up-zero",middle,[272,21],[286,21],[280,21],[276,17]);
      gate("exit-lower",top,[286,28],[272,28],[278,28],[282,24],"exit");
      gate("exit-upper",top,[272,44],[286,44],[280,44],[276,40],"exit");
      block("exit",top,[268,290,14,58]);
    } else {
      gate("down-right",middle,[154,21],[140,21],[146,21],[150,17]);
      gate("bottom-right",bottom,[140,16],[122,16],[132,16],[136,12]);
      tempo("C-tempo",bottom,[96,42],"C",`Turn upwards. Black next moves JA → R'${registerIndex+1}.`);
      gate("up-right",middle,[96,21],[110,21],[104,21],[100,17]);
      gate("top-turn",top,[110,44],[92,44],[102,44],[106,40]);
      tempo("B-tempo",top,[66,18],"B",`Turn downwards. Black next moves R'${registerIndex+1} → B.`);
      gate("down-left",middle,[66,21],[52,21],[58,21],[62,17]);
      gate("bottom-left",bottom,[52,16],[34,16],[44,16],[48,12]);
      tempo("R-return",bottom,[8,42],"R",`Turn upwards. Black next moves B → ${name}, completing the decrement by one.`);
      delays.filter(p=>p[2]<middle[2]+100).forEach(delay);
      gate("up-left",middle,[8,21],[22,21],[16,21],[12,17]);
      gate("exit-lower",top,[22,28],[8,28],[14,28],[18,24],"exit");
      gate("exit-upper",top,[8,44],[22,44],[16,44],[12,40],"exit");
      block("exit",top,[4,26,14,58]);
    }
  }
  const id=branch===null ? "black-input-traversal" : `jzdec-${branch}-traversal`;
  const nodes=Object.fromEntries(sequence.map((edge,i)=>[`step-${i}`,{edges:[{...edge,id:`${id}-${i}`,next:i+1===sequence.length?"complete":`step-${i+1}`}]}]));
  if (branch!==null) {
    // The manuscript permits Black's responses to Q3 and Q4 in either order.
    // Both defenses must be in place before Q5; the alternate path rejoins there.
    const index=sequence.findIndex(edge=>edge.to==="branch-tempo")+1;
    const register=nodes[`step-${index}`].edges[0];
    const queen=nodes[`step-${index+1}`].edges[0];
    const bishop=nodes[`step-${index+2}`].edges[0];
    nodes[`step-${index}`].edges.push({...bishop,id:`${id}-bishop-first`,next:"bishop-first-queen",equivalent:true,
      text:"Guard the lower gate pawn first. After White enters that gate, move the register queen to defend the branch pawn."});
    register.equivalent=true;
    nodes["bishop-first-queen"]={edges:[{...queen,id:`${id}-bishop-first-enter`,next:"bishop-first-register",text:"Enter the lower gate. Its pawn is already guarded; Black must now defend the branch pawn with the register queen."}]};
    nodes["bishop-first-register"]={edges:[{...register,id:`${id}-register-second`,block:queen.block,next:bishop.next}]};
  }
  nodes.complete={edges:[],text:branch===null ? "Black input is on R1. All local bishops are restored; continue to the next state." : `${name} ${branch==="zero"?"remains zero":"has decreased by one"}. All local bishops are restored; continue along the matching transition.`};
  // These local gate views must keep piece symbols readable, including on smaller screens.
  const line={id,title:branch===null ? "BLACK input" : `JZDEC ${name} · ${branch}`,entry:"instruction",minCameraScale:12,registerIndex,branch,firstSquare:"entry-upper-1",squares,blocks,actors,nodes,start:"step-0",sequenceLength:sequence.length,
    demoQueenStart:branch===null ? [110,51] : [198,58],
    labels:branch===null ? {"input-upper-1":"1","input-upper-2":"2","S-entry":"3","input-middle-1":"5","input-middle-2":"6","input-lower-1":"7","input-lower-2":"8","input-final-1":"10","input-final-2":"11"}
      : {"dual-1":"1","dual-2":branch==="zero"?"2′":"2","branch-tempo":branch==="zero"?"3′":"3","jz-lower-1":branch==="zero"?"4′":"4","jz-lower-2":branch==="zero"?"5′":"5"},
    bounds:{minX:0,maxX:templates[top[1]].width-1,minY:bottom[3]-origin[1],maxY:templates[top[1]].height-1}};
  return {key:`${id}:${state[0]}:${origin}`,component:top,origin,manifest,state,line,defenseTargets,binding:{id,source:templates[top[1]].source,label:`Complete ${line.title} traversal`,line},square(name){
    const point=squares[name]; if (!point) throw new Error(`Unknown instruction square ${name}.`);
    const world=point.map((n,i)=>n+origin[i]); if (!world.every(Number.isSafeInteger)) throw new Error("Instruction coordinates are outside the exact integer range."); return world;
  }};
}

export function validateInstructionEntry(instance,actors,history) {
  if(instance.line.id==="halt-traversal") {
    const queen=machineSnapshot(instance.manifest,history).positions[0];
    if(queen?.some((n,i)=>n!==actors.stateQueen[i]))throw new Error("Follow the designated state queen, not another queen.");
    return;
  }
  validateRegisterEntry(instance,actors,history);
  if (!instance.line.branch) return;
  const value=machineSnapshot(instance.manifest,history).registers[instance.line.registerIndex];
  if ((value===0)!==(instance.line.branch==="zero")) throw new Error("Choose the JZDEC continuation matching the active register's value.");
  const guide=registerGuidesFor(instance.manifest)[instance.line.registerIndex];
  let to=actors.registerQueen;
  for (const ray of instance.line.branch==="zero" ? ["JB","R"] : ["JA","C","B","R"]) to=registerDestination(instance,to,ray,["JB","B","R"].includes(ray));
  const expected=actors.registerQueen.map((n,i)=>n-(value===0?0:guide.spacing*guide.ray[i+2]));
  if (to.some((n,i)=>n!==expected[i])) throw new Error("This position's diagonals do not implement the recorded decrement.");
}

// Reserved S residues are a construction constraint, not a chess occupancy query.
export function blackInputReservedOffsets(manifest) {
  const guides=registerGuidesFor(manifest),primary=guides[0];
  if(!primary?.base || !primary.ray?.[3] || !primary.spacing)return [];
  // These row families are reserved even while the corresponding queens are
  // temporarily off Ri. Use value-zero bases, not current queen locations.
  const offsets=guides.slice(1).filter(guide=>guide.base).map(guide=>
    (guide.base[1]-primary.base[1])/primary.ray[3]).filter(Number.isSafeInteger)
    .map(offset=>((offset%primary.spacing)+primary.spacing)%primary.spacing);
  return [...new Set(offsets)].sort((a,b)=>a-b);
}

// JB barrier pawns are present only when the machine includes a JZDEC state.
// Keep blocked offsets distinct from the rows reserved for the other registers.
export function blackInputBlockedOffsets(manifest) {
  return (manifest.states ?? []).some(state=>state[6]?.[0]==="jump if zero & decrement") ? [38,39] : [];
}

// A lazily computed S square preserves the original within-value R1 residue
// for legacy scalar calls, unless the caller explicitly selects another one.
export function blackInputDestination(instance,value) {
  let squareOffset=null;
  if(value && typeof value==="object")({value,squareOffset}=value);
  if (typeof value === "string" && !/^\d+$/.test(value.trim())) throw new Error("Black input must be a nonnegative exact integer.");
  value=Number(value);
  if (!Number.isSafeInteger(value) || value<0) throw new Error("Black input must be a nonnegative exact integer.");
  const guide=registerGuidesFor(instance.manifest)[0];
  const start=instance.manifest.markers.registerQueens[0];
  const t=(start[1]-guide.base[1])/guide.ray[3];
  const residue=squareOffset===null || squareOffset===undefined ? ((t%guide.spacing)+guide.spacing)%guide.spacing : Number(squareOffset);
  if(!Number.isSafeInteger(residue) || residue<0 || residue>=guide.spacing)throw new Error(`Choose an S-square offset from 0 to ${guide.spacing-1}.`);
  if(blackInputReservedOffsets(instance.manifest).includes(residue))
    throw new Error("This S-square offset is reserved for R2/R3. Choose another offset.");
  if(blackInputBlockedOffsets(instance.manifest).includes(residue))
    throw new Error("This S-square offset is blocked by the JB barrier pawns because the machine contains a JZDEC state. Choose another offset.");
  const r=guide.base.map((n,i)=>n+(value*guide.spacing+residue)*guide.ray[i+2]);
  if (!r.every(Number.isSafeInteger)) throw new Error("Black input coordinates are outside the exact integer range.");
  return registerDestination(instance,r,"S");
}

export function isBlackInputSquare(instance,point) {
  const ray=instance.manifest.registerRays.S?.[0];
  const t=ray && (point[0]-ray[0])/ray[2];
  if (!Number.isSafeInteger(t) || t<=0 || point[1]!==ray[1]+t*ray[3]) return false;
  try {
    const r=registerDestination(instance,point,"R",true),guide=registerGuidesFor(instance.manifest)[0];
    const t=(r[1]-guide.base[1])/guide.ray[3];
    const offset=((t%guide.spacing)+guide.spacing)%guide.spacing;
    if(blackInputReservedOffsets(instance.manifest).includes(offset))return false;
    if(blackInputBlockedOffsets(instance.manifest).includes(offset))return false;
    return valueAtCoordinate(guide.base,guide.ray.slice(2,4),guide.spacing,...r,guide.continuous)!==null;
  } catch { return false; }
}
