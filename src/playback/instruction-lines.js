import { instructionComponentsByState, incrementLineForState, instructionRegisterRay, registerDestination, validateRegisterEntry } from "./inc-line.js";
import { machineSnapshot, registerGuidesFor } from "./abstract-machine.js";
import { valueAtCoordinate } from "../ui/guide-math.js";

const cache = new WeakMap();
const DELAY = "state_blocks/gate_bottom_to_top.txt";
// Only linear-size semantic components participate in discovery. No pipe atoms,
// occupancy queries, or hypothetical input destinations are enumerated here.
function linesForState(manifest, templates, state, parts, layouts) {
  const kind = state[6]?.[0];
  const increment = kind === "increment" || kind === "readwhite";
  const source = name => parts.find(part => templates[part[1]].source === name);
  if (!increment && !["jump if zero & decrement", "readblack", "halt"].includes(kind)) return [];
  const stem = increment ? "inc" : kind === "halt" ? "halt" : kind === "readblack" ? "black_input" : "jzdec";
  const top = source(`state_caps/${stem}_state_top.txt`), middle = source(`misc/${stem}_state_middle.txt`);
  const bottom = source(`state_caps/${stem}_state_bottom.txt`);
  const core = increment || kind === "halt" ? null : source(kind === "readblack" ? "state_blocks/black_input_gate.txt" : "state_blocks/jz.txt");
  if (!top || (kind !== "halt" && (!middle || !bottom || (!increment && !core)))) return [];
  const delays = parts.filter(part => templates[part[1]].source === DELAY).sort((a,b) => a[3] - b[3]);
  // The graph uses only these templates, their relative placements, and the
  // operand register. State names and successor addresses belong to playback.
  const origin = top.slice(2);
  const geometry = [top, middle, bottom, core, ...delays].filter(Boolean)
    .map(([,id,x,y]) => [id, x-origin[0], y-origin[1]]);
  const register = kind === "readblack" || kind === "halt" ? null : state[6][1];
  const signature = geometry.every(part => part.every(Number.isSafeInteger))
    ? JSON.stringify([kind,register,geometry]) : null;
  const prior = signature && layouts.get(signature);
  if (prior) return prior.map(reference => {
    const {line} = reference;
    const world = point => point.map((n,i) => n + origin[i]);
    const square = name => {
      const local = line.squares[name];
      if (!local) throw new Error(`Unknown instruction square ${name}.`);
      const result = world(local);
      if (!result.every(Number.isSafeInteger)) throw new Error("Instruction coordinates are outside the exact integer range.");
      return result;
    };
    const key = `${increment ? "INC" : line.id}:${state[0]}:${origin}`;
    const instance = {...reference, key, component:top, origin, state, square};
    if (reference.defenseTargets) {
      instance.defenseTargets = Object.fromEntries(Object.entries(reference.defenseTargets).map(([name,point]) =>
        [name,world(point.map((n,i) => n-reference.origin[i]))]));
    }
    return instance;
  });
  let lines;
  if (increment) lines = incrementLineForState(manifest, templates, state, parts);
  else if (kind === "halt") lines = [buildHalt(manifest, templates, state, top)];
  else lines = (kind === "readblack" ? [null] : ["zero", "nonzero"])
    .map(branch => build(manifest, templates, state, top, middle, bottom, core, delays, branch));
  if (signature) layouts.set(signature,lines);
  return lines;
}

export function instructionIndex(manifest, templates) {
  if (cache.get(manifest)?.templates === templates) return cache.get(manifest);
  const parts = instructionComponentsByState(manifest);
  const states = new Map((manifest.states ?? []).map(state => [state[0], state]));
  const built = new Map(), layouts = new Map();
  const index = {
    templates,
    get(id) {
      if (!states.has(id)) return undefined;
      if (!built.has(id)) built.set(id, linesForState(manifest, templates, states.get(id), parts.get(id) ?? [], layouts));
      return built.get(id);
    },
    *values() {
      // Preserve the published INC/WHITE-first order for reviews and Black defenses.
      for (const increments of [true, false]) for (const [id, state] of states) {
        if (["increment", "readwhite"].includes(state[6]?.[0]) !== increments) continue;
        const lines = this.get(id);
        if (lines.length) yield lines;
      }
    },
  };
  cache.set(manifest, index);
  return index;
}

export function instructionLines(manifest, templates) {
  const index = instructionIndex(manifest, templates);
  return index.lines ??= Array.from(index.values()).flat();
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
    squares,nodes,demoQueenStart:[22,templates[top[1]].height-1],sequenceLength:sequence.length,actors:{stateQueen:{piece:"queensW",external:true},blackKing:{piece:"kingsB",start:"king-upper"}},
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
    move("stateQueen",put(`${id}-1`,p,q1),id==="jz-lower"
      ? "With the branch pawn guarded by the register queen, enter the lower gate and threaten its first critical pawn."
      : "Enter the gate and threaten its first critical pawn.",camera);
    move(id,put(`${id}-alpha`,p,a),id==="dual"
      ? `Move the ${branch==="zero"?"right":"left"} bishop: ${name} is ${branch==="zero"?"zero":"positive"}, so its queen can guard ${branch==="zero"?"JB but not JA":"JA but not JB"}.`
      : id==="jz-lower" ? "Black must now guard the lower gate pawn with the bishop, opening the crossing."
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
    gate(`delay-${i}-lower`,p,[22,17],[8,17],[14,17],[18,13],`delay-${i}`);
    gate(`delay-${i}-upper`,p,[8,32],[22,32],[16,32],[12,28],`delay-${i}`);
    block(`delay-${i}`,p,[0,29,0,44]);
  };
  if (branch===null) {
    // The redesigned critical pawn is on the X file, above square 4.
    defenseTargets.registerPawn=[core[2]+35,core[3]+80];
    gate("entry-upper",top,[110,32],[96,32],[102,32],[106,28],"entry");
    gate("entry-lower",top,[96,17],[110,17],[104,17],[100,13],"entry");
    block("entry",top,[88,114,6,44]);
    gate("input-entry",core,[23,105],[9,105],[15,105],[19,101]);
    gate("input-upper",core,[9,90],[19,90],[13,90],[11,88]);
    tempo("S-entry",core,[19,80],"S","Begin the approach to the input block's critical pawn. Black brings the R1 queen toward X via S.");
    move("stateQueen",put("4",core,[27,72]),"Approach the critical pawn; Black must now occupy X to defend it.","input-upper");
    move("registerQueen",put("X",core,[35,48]),"Black moves the input queen from S to X.","input-upper");
    block("input-upper",core,[5,39,68,98]);
    gate("input-middle",core,[27,63],[13,63],[19,63],[23,59]);
    gate("input-lower",core,[13,48],[27,48],[17,48],[15,46]);
    move("stateQueen",put("9",core,[31,44]),"Threaten the input queen on X. Black must choose its new value by retreating along S.","input-lower");
    move("registerQueen",{input:"black"},"Choose the new nonnegative R1 value by moving the queen from X onto S. The assignment finishes when it returns to R1.","input-lower");
    block("input-lower",core,[9,39,36,56]);
    gate("input-final",core,[31,33],[13,33],[23,33],[27,29]);
    gate("input-exit",core,[13,17],[23,17],[17,17],[15,15]);
    gate("down",middle,[110,17],[96,17],[102,17],[106,13]);
    gate("bottom-first",bottom,[96,50],[78,50],[88,50],[92,46]);
    gate("bottom-second",bottom,[78,34],[60,34],[70,34],[74,30]);
    gate("bottom-third",bottom,[60,16],[42,16],[52,16],[56,12]);
    tempo("R-return",bottom,[8,50],"R","Turn onto the return pipe. Black transfers the chosen input from S to R1.","R-return");
    delays.forEach(delay);
    gate("up",middle,[8,17],[22,17],[16,17],[12,13]);
    gate("exit-lower",top,[22,17],[8,17],[14,17],[18,13],"exit");
    gate("exit-upper",top,[8,32],[22,32],[16,32],[12,28],"exit");
    block("exit",top,[4,26,6,44]);
  } else {
    const zero=branch==="zero";
    // The JA/JB branch pawn is threatened on the approach to the lower gate.
    defenseTargets.registerPawn=[core[2]+(zero?76:26),core[3]+51];
    gate("entry-upper",top,[198,40],[184,40],[190,40],[194,36],"entry");
    gate("entry-lower",top,[184,25],[198,25],[192,25],[188,21],"entry");
    block("entry",top,[176,202,11,52]);
    gate("jz-entry",core,[66,70],[48,70],[58,70],[62,66]);
    gate("dual",core,[48,55],zero?[68,55]:[34,55],zero?[62,55]:[40,55],zero?[55,48]:[50,45]);
    block("dual",core,zero?[44,72,44,63]:[30,55,41,63]);
    tempo("branch-tempo",core,zero?[74,49]:[28,49],zero?"JB":"JA",`The register was ${zero?"zero":"positive"} on entry: follow the ${zero?"JB (zero)":"JA (decrement)"} route. Black must guard the critical branch pawn with the register queen.`);
    gate("jz-lower",core,zero?[74,34]:[28,34],zero?[56,34]:[38,34],zero?[66,34]:[32,34],zero?[70,30]:[30,32]);
    // Keep the queen's approach and the subsequent bishop reply in one local view.
    block("jz-lower",core,zero?[52,78,26,57]:[24,42,26,57]);
    gate("jz-exit",core,zero?[56,18]:[38,18],zero?[66,18]:[22,18],zero?[60,18]:[28,18],zero?[58,16]:[33,13]);
    if (zero) {
      gate("down-zero",middle,[198,17],[184,17],[190,17],[194,13]);
      for (const [i,x,y] of [[0,184,64],[1,202,48],[2,220,32],[3,238,16]])
        gate(`bottom-zero-${i}`,bottom,[x,y],[x+18,y],[x+8,y],[x+4,y-4]);
      tempo("R-return",bottom,[272,32],"R",`Finish the long U-turn. Black next returns JB → ${name} without changing the zero register.`);
      delays.filter(p=>p[2]>middle[2]+200).forEach(delay);
      gate("up-zero",middle,[272,17],[286,17],[280,17],[276,13]);
      gate("exit-lower",top,[286,25],[272,25],[278,25],[282,21],"exit");
      gate("exit-upper",top,[272,40],[286,40],[280,40],[276,36],"exit");
      block("exit",top,[268,290,11,52]);
    } else {
      gate("down-right",middle,[154,17],[140,17],[146,17],[150,13]);
      gate("bottom-right",bottom,[140,16],[122,16],[132,16],[136,12]);
      tempo("C-tempo",bottom,[96,42],"C",`Turn upwards. Black next moves JA → R'${registerIndex+1}.`);
      gate("up-right",middle,[96,17],[110,17],[104,17],[100,13]);
      gate("top-turn",top,[110,40],[92,40],[102,40],[106,36]);
      tempo("B-tempo",top,[66,14],"B",`Turn downwards. Black next moves R'${registerIndex+1} → B.`);
      gate("down-left",middle,[66,17],[52,17],[58,17],[62,13]);
      gate("bottom-left",bottom,[52,16],[34,16],[44,16],[48,12]);
      tempo("R-return",bottom,[8,42],"R",`Turn upwards. Black next moves B → ${name}, completing the decrement by one.`);
      delays.filter(p=>p[2]<middle[2]+100).forEach(delay);
      gate("up-left",middle,[8,17],[22,17],[16,17],[12,13]);
      gate("exit-lower",top,[22,25],[8,25],[14,25],[18,21],"exit");
      gate("exit-upper",top,[8,40],[22,40],[16,40],[12,36],"exit");
      block("exit",top,[4,26,11,52]);
    }
  }
  const id=branch===null ? "black-input-traversal" : `jzdec-${branch}-traversal`;
  const nodes=Object.fromEntries(sequence.map((edge,i)=>[`step-${i}`,{edges:[{...edge,id:`${id}-${i}`,next:i+1===sequence.length?"complete":`step-${i+1}`}]}]));
  nodes.complete={edges:[],text:branch===null ? "Black input is on R1. All local bishops are restored; continue to the next state." : `${name} ${branch==="zero"?"remains zero":"has decreased by one"}. All local bishops are restored; continue along the matching transition.`};
  // These local gate views must keep piece symbols readable, including on smaller screens.
  const line={id,title:branch===null ? "BLACK input" : `JZDEC ${name} · ${branch}`,entry:"instruction",minCameraScale:12,registerIndex,branch,firstSquare:"entry-upper-1",squares,blocks,actors,nodes,start:"step-0",sequenceLength:sequence.length,
    demoQueenStart:[branch===null ? 110 : 198,templates[top[1]].height-1],
    labels:branch===null ? {"input-upper-1":"1","input-upper-2":"2","S-entry":"3","input-middle-1":"5","input-middle-2":"6","input-lower-1":"7","input-lower-2":"8","input-final-1":"10","input-final-2":"11"}
      : {"dual-1":"1","dual-2":branch==="zero"?"2′":"2","branch-tempo":branch==="zero"?"3′":"3","jz-lower-1":branch==="zero"?"4′":"4","jz-lower-2":branch==="zero"?"5′":"5"},
    bounds:{minX:0,maxX:templates[top[1]].width-1,minY:bottom[3]-origin[1],maxY:templates[top[1]].height-1}};
  return {key:`${id}:${state[0]}:${origin}`,component:top,origin,manifest,state,line,defenseTargets,binding:{id,source:templates[top[1]].source,label:`Complete ${line.title} traversal`,line},square(name){
    const point=squares[name]; if (!point) throw new Error(`Unknown instruction square ${name}.`);
    const world=point.map((n,i)=>n+origin[i]); if (!world.every(Number.isSafeInteger)) throw new Error("Instruction coordinates are outside the exact integer range."); return world;
  }};
}

export function validateInstructionEntry(instance,actors,history,snapshot = machineSnapshot(instance.manifest,history)) {
  if(instance.line.id==="halt-traversal") {
    const queen=snapshot.positions[0];
    if(queen?.some((n,i)=>n!==actors.stateQueen[i]))throw new Error("Follow the designated state queen, not another queen.");
    return;
  }
  validateRegisterEntry(instance,actors,history,snapshot);
  if (!instance.line.branch) return;
  const value=snapshot.registers[instance.line.registerIndex];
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
function inputInteger(value) {
  if(typeof value==="number")return value;
  return typeof value==="string" && /^\d+$/.test(value.trim()) ? Number(value) : NaN;
}
export function blackInputDestination(instance,value) {
  let squareOffset;
  if(value && typeof value==="object")({value,squareOffset}=value);
  value=inputInteger(value);
  if (!Number.isSafeInteger(value) || value<0) throw new Error("Black input must be a nonnegative exact integer.");
  const guide=registerGuidesFor(instance.manifest)[0];
  const start=instance.manifest.markers.registerQueens[0];
  const t=(start[1]-guide.base[1])/guide.ray[3];
  const residue=squareOffset==null ? ((t%guide.spacing)+guide.spacing)%guide.spacing : inputInteger(squareOffset);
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
  // A file outside the exact range can still give an exact distance from
  // the S ray's origin and a valid return square on R.
  if(!Array.isArray(point)||point.length!==2||!point.every(Number.isSafeInteger))return false;
  const ray=instructionRegisterRay(instance,"S");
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
