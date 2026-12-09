// Component-local region semantics, independent of current attacker placements.
// Ports come from component flags; seeds are the authored component/instruction
// state-queen stops. Metadata is bundled here so browser and CLI agree even when
// exported templates omit flags. Queen reachability is geometric, not a claim
// that a queen survives Black's replies or wins after capturing a guarded piece.
import {interiorAreaSteps} from "./black-interior-partition.js";

export const BLACK_INPUT_VERTICAL_ENTRANCE=Object.freeze({file:35,lower:51,upper:79});
export {interiorAreaAt} from "./black-interior-partition.js";
export const BLACK_DEVIATION_REGION_VERSION=5;
export const authoredDeviationGeometry=Object.fromEntries([
  ["state_caps/inc_state_top.txt",{"size":[220,53],"ports":[[22,0,0,1,"pathEntrance"],[110,0,0,1,"pathEntrance"],[154,52,0,-1,"pathEntrance"],[22,52,0,1,"pathExit"],[66,0,0,-1,"pathExit"],[154,0,0,-1,"pathExit"]],"seeds":[[110,40],[92,40],[66,14],[154,40],[136,40],[136,25],[150,25],[154,21],[22,25],[8,25],[8,40],[22,40]]}],
  ["state_caps/jzdec_state_top.txt",{"size":[352,53],"ports":[[22,0,0,1,"pathEntrance"],[110,0,0,1,"pathEntrance"],[286,0,0,1,"pathEntrance"],[198,52,0,-1,"pathEntrance"],[22,52,0,1,"pathExit"],[286,52,0,1,"pathExit"],[66,0,0,-1,"pathExit"],[198,0,0,-1,"pathExit"]],"seeds":[[198,40],[184,40],[184,25],[198,25],[286,25],[272,25],[272,40],[286,40],[110,40],[92,40],[66,14],[22,25],[8,25],[8,40],[22,40]]}],
  ["state_caps/black_input_state_top.txt",{"size":[176,45],"ports":[[22,0,0,1,"pathEntrance"],[110,44,0,-1,"pathEntrance"],[22,44,0,1,"pathExit"],[110,0,0,-1,"pathExit"]],"seeds":[[110,32],[96,32],[96,17],[110,17],[22,17],[8,17],[8,32],[22,32]]}],
  ["state_caps/halt_state_top.txt",{"size":[88,36],"ports":[[22,35,0,-1,"pathEntrance"]],"seeds":[[22,16],[24,16],[25,15]]}],
  ["misc/inc_state_middle.txt",{"size":[220,30],"ports":[[8,0,0,1,"pathEntrance"],[96,0,0,1,"pathEntrance"],[66,29,0,-1,"pathEntrance"],[154,29,0,-1,"pathEntrance"],[22,29,0,1,"pathExit"],[110,29,0,1,"pathExit"],[52,0,0,-1,"pathExit"],[140,0,0,-1,"pathExit"]],"seeds":[[154,17],[140,17],[66,17],[52,17],[96,17],[110,17],[8,17],[22,17]]}],
  ["misc/jzdec_state_middle.txt",{"size":[352,30],"ports":[[8,0,0,1,"pathEntrance"],[96,0,0,1,"pathEntrance"],[272,0,0,1,"pathEntrance"],[66,29,0,-1,"pathEntrance"],[154,29,0,-1,"pathEntrance"],[198,29,0,-1,"pathEntrance"],[22,29,0,1,"pathExit"],[110,29,0,1,"pathExit"],[286,29,0,1,"pathExit"],[52,0,0,-1,"pathExit"],[140,0,0,-1,"pathExit"],[184,0,0,-1,"pathExit"]],"seeds":[[198,17],[184,17],[272,17],[286,17],[154,17],[140,17],[96,17],[110,17],[66,17],[52,17],[8,17],[22,17]]}],
  ["misc/black_input_state_middle.txt",{"size":[176,30],"ports":[[8,0,0,1,"pathEntrance"],[110,29,0,-1,"pathEntrance"],[22,29,0,1,"pathExit"],[96,0,0,-1,"pathExit"]],"seeds":[[110,17],[96,17],[8,17],[22,17]]}],
  ["misc/halt_state_middle.txt",{"size":[88,27],"ports":[],"seeds":[]}],
  ["state_caps/inc_state_bottom.txt",{"size":[220,55],"ports":[[52,54,0,-1,"pathEntrance"],[140,54,0,-1,"pathEntrance"],[8,54,0,1,"pathExit"],[96,54,0,1,"pathExit"]],"seeds":[[140,16],[122,16],[96,42],[52,16],[34,16],[8,42]]}],
  ["state_caps/jzdec_state_bottom.txt",{"size":[352,77],"ports":[[52,76,0,-1,"pathEntrance"],[140,76,0,-1,"pathEntrance"],[184,76,0,-1,"pathEntrance"],[8,76,0,1,"pathExit"],[96,76,0,1,"pathExit"],[272,76,0,1,"pathExit"]],"seeds":[[184,64],[202,64],[202,48],[220,48],[220,32],[238,32],[238,16],[256,16],[272,32],[140,16],[122,16],[96,42],[52,16],[34,16],[8,42]]}],
  ["state_caps/black_input_state_bottom.txt",{"size":[176,63],"ports":[[96,62,0,-1,"pathEntrance"],[8,62,0,1,"pathExit"]],"seeds":[[96,50],[78,50],[78,34],[60,34],[60,16],[42,16],[8,50]]}],
  ["state_caps/halt_state_bottom.txt",{"size":[88,10],"ports":[],"seeds":[]}],
  ["transitions/transition_entrance_r.txt",{"size":[44,59],"ports":[[22,0,0,1,"pathEntrance"],[43,56,1,1,"pathExit"]],"entryRayCaps":[[22,10,-1]],"seeds":[[22,11],[22,35]],"center":[[22,35]]}],
  ["transitions/transition_entrance_l.txt",{"size":[32,60],"ports":[[22,0,0,1,"pathEntrance"],[0,57,-1,1,"pathExit"]],"entryRayCaps":[[22,10,-1]],"seeds":[[22,11],[22,35]],"center":[[22,35]]}],
  ["transitions/transition_entrance_r_with_white_input.txt",{"size":[44,59],"ports":[[22,0,0,1,"pathEntrance"],[43,42,1,0,"pathExit"],[43,56,1,1,"pathExit"]],"entryRayCaps":[[22,10,-1]],"internalPortStops":[[39,42]],"seeds":[[22,11],[22,35],[22,25],[39,25],[39,42]],"center":[[22,35]]}],
  ["transitions/transition_entrance_l_with_white_input.txt",{"size":[44,60],"ports":[[22,0,0,1,"pathEntrance"],[0,57,-1,1,"pathExit"],[43,42,1,0,"pathExit"]],"entryRayCaps":[[22,10,-1]],"internalPortStops":[[39,42]],"seeds":[[22,11],[22,35],[22,25],[39,25],[39,42]],"center":[[22,35]]}],
  ["transitions/transition_exit.txt",{"size":[44,30],"ports":[[43,26,-1,-1,"pathEntrance"],[0,27,1,-1,"pathEntrance"],[22,0,0,-1,"pathExit"]],"seeds":[[13,14],[22,14],[31,14]],"center":[[22,5]]}],
  ["transitions/transition_exit_r.txt",{"size":[44,29],"ports":[[43,26,-1,-1,"pathEntrance"],[22,0,0,-1,"pathExit"]],"seeds":[[31,14],[22,14]],"center":[[22,5]]}],
  ["transitions/transition_exit_l.txt",{"size":[24,30],"ports":[[0,27,1,-1,"pathEntrance"],[22,0,0,-1,"pathExit"]],"seeds":[[13,14],[22,14]],"center":[[22,5]]}],
  ["transitions/transition_exit_start.txt",{"size":[24,19],"ports":[[22,0,0,-1,"pathExit"]],"seeds":[],"center":[[22,5]]}],
  ["transitions/transition_exit_with_white_input.txt",{"size":[44,30],"ports":[[43,26,-1,-1,"pathEntrance"],[0,27,1,-1,"pathEntrance"],[0,14,1,0,"pathEntrance"],[22,0,0,-1,"pathExit"]],"seeds":[[13,14],[22,14],[31,14]],"center":[[22,5]]}],
  ["transitions/transition_exit_r_with_white_input.txt",{"size":[44,29],"ports":[[43,26,-1,-1,"pathEntrance"],[0,14,1,0,"pathEntrance"],[22,0,0,-1,"pathExit"]],"seeds":[[13,14],[22,14],[31,14]],"center":[[22,5]]}],
  ["transitions/transition_exit_l_with_white_input.txt",{"size":[24,30],"ports":[[0,27,1,-1,"pathEntrance"],[0,14,1,0,"pathEntrance"],[22,0,0,-1,"pathExit"]],"seeds":[[13,14],[22,14]],"center":[[22,5]]}],
  ["transitions/transition_exit_start_with_white_input.txt",{"size":[24,22],"ports":[[0,14,1,0,"pathEntrance"],[22,0,0,-1,"pathExit"]],"seeds":[[13,14],[22,14]],"center":[[22,5]]}],
  ["transitions/horizontal_white_input_connector.txt",{"size":[44,17],"ports":[[0,12,1,0,"pathEntrance"],[43,12,1,0,"pathExit"]],"seeds":[]}],
  ["transitions/diagonal_turn_l.txt",{"size":[44,26],"ports":[[43,1,-1,1,"pathEntrance"],[0,0,-1,-1,"pathExit"]],"seeds":[[29,15],[15,15]],"center":[[22,22]]}],
  ["transitions/diagonal_turn_r.txt",{"size":[44,26],"ports":[[0,0,1,1,"pathEntrance"],[43,1,1,-1,"pathExit"]],"seeds":[[15,15],[29,15]],"center":[[22,22]]}],
  ["transitions/diagonal_merger_l.txt",{"size":[44,46],"ports":[[43,1,-1,1,"pathEntrance"],[43,43,-1,-1,"pathEntrance"],[0,0,-1,-1,"pathExit"]],"seeds":[[29,15],[15,15]],"center":[[22,22]]}],
  ["transitions/diagonal_merger_r.txt",{"size":[44,47],"ports":[[0,44,1,-1,"pathEntrance"],[0,0,1,1,"pathEntrance"],[43,1,1,-1,"pathExit"]],"seeds":[[15,15],[29,15]],"center":[[22,22]]}],
  ["transitions/crossing.txt",{"size":[44,47],"ports":[[0,44,-1,1,"path"],[43,1,-1,1,"path"],[43,43,1,1,"path"],[0,0,1,1,"path"]],"seeds":[],"center":[[22,22]]}],
  ["transitions/diagonal_pipe_quantum.txt",{"size":[1,3],"ports":[[0,0,-1,1,"path"],[0,0,1,1,"path"]],"seeds":[]}],
  ["misc/wall_bottom_right_corner.txt",{"size":[26,11],"ports":[],"seeds":[]}],
  ["misc/wall_bottom_left_corner.txt",{"size":[44,11],"ports":[],"seeds":[]}],
  ["misc/wall_hole_r.txt",{"size":[8,21],"ports":[],"seeds":[],"center":[[4,11]]}],
  ["misc/wall_hole_l.txt",{"size":[8,21],"ports":[],"seeds":[],"center":[[4,11]]}],
  ["misc/wall_right_t.txt",{"size":[26,11],"ports":[],"seeds":[]}],
  ["misc/wall_left_t.txt",{"size":[44,11],"ports":[],"seeds":[]}],
  ["misc/wall_top_right_corner.txt",{"size":[26,10],"ports":[],"seeds":[]}],
  ["misc/wall_top_left_corner.txt",{"size":[44,10],"ports":[],"seeds":[]}],
  ["misc/wall_horizontal.txt",{"size":[44,10],"ports":[],"seeds":[]}],
  ["misc/wall_vertical.txt",{"size":[8,1],"ports":[],"seeds":[],"center":[[4,0]]}],
  ["state_blocks/black_input_gate.txt",{"size":[45,118],"ports":[[23,117,0,-1,"pathEntrance"],[23,0,0,-1,"pathExit"]],"seeds":[[23,105],[9,105],[9,90],[19,90],[19,80],[27,72],[27,63],[13,63],[13,48],[27,48],[31,44],[31,33],[13,33],[13,17],[23,17]]}],
  ["state_blocks/jz.txt",{"size":[84,83],"ports":[[66,82,0,-1,"pathEntrance"],[22,0,0,-1,"pathExit"],[66,0,0,-1,"pathExit"]],"seeds":[[66,70],[48,70],[48,55],[68,55],[74,49],[74,34],[56,34],[56,18],[66,18],[34,55],[28,49],[28,34],[38,34],[38,18],[22,18]]}],
  ["state_blocks/gate_bottom_to_top.txt",{"size":[30,45],"ports":[[22,0,0,1,"pathEntrance"],[22,44,0,1,"pathExit"]],"seeds":[[22,17],[8,17],[8,32],[22,32]]}],
  ["misc/pipe_l_leak.txt",{"size":[31,38],"ports":[[11,37,0,1,"path"],[11,0,0,1,"path"]],"seeds":[],"center":[[11,21]]}],
  ["misc/pipe_l_no_leak.txt",{"size":[23,38],"ports":[[11,37,0,1,"path"],[11,0,0,1,"path"]],"seeds":[],"center":[[11,21]]}],
  ["misc/pipe_r_leak.txt",{"size":[31,38],"ports":[[19,37,0,1,"path"],[19,0,0,1,"path"]],"seeds":[],"center":[[19,21]]}],
  ["misc/pipe_r_no_leak.txt",{"size":[23,38],"ports":[[11,37,0,1,"path"],[11,0,0,1,"path"]],"seeds":[],"center":[[11,21]]}],
  ["misc/pipe_quantum.txt",{"size":[3,1],"ports":[[1,0,0,1,"path"]],"seeds":[]}],
  ["single_pieces/white_pawn.txt",{"size":[1,1],"ports":[],"seeds":[]}],
  ["single_pieces/black_pawn.txt",{"size":[1,1],"ports":[],"seeds":[]}],
  ["single_pieces/white_queen.txt",{"size":[1,1],"ports":[],"seeds":[]}],
  ["single_pieces/black_queen.txt",{"size":[1,1],"ports":[],"seeds":[]}],
  ["transitions/fifty_move_rule_gate.txt",{"size":[33,36],"ports":[[4,35,0,-1,"pathEntrance"],[4,0,0,-1,"pathExit"]],"seeds":[[4,26],[22,26],[22,14],[18,14],[4,14]]}],
  ["transitions/bishop_lock.txt",{"size":[8,18],"ports":[[4,17,0,1,"path"],[4,0,0,1,"path"]],"seeds":[]}],
  ["transitions/fifty_move_rule_gate_start.txt",{"size":[33,36],"ports":[[4,35,0,-1,"pathEntrance"],[4,0,0,-1,"pathExit"]],"seeds":[[22,26],[22,14],[18,14],[4,14]]}]
]);
const directions={north:[0,1],northeast:[1,1],east:[1,0],southeast:[1,-1],south:[0,-1],southwest:[-1,-1],west:[-1,0],northwest:[-1,1]};
const steps=Object.values(directions),key=p=>`${p[0]},${p[1]}`,point=k=>k.split(",").map(Number);
const sourceOf=value=>typeof value==="string"?value:value?.source??"";
const inBounds=(p,b)=>p[0]>=b.minX&&p[0]<=b.maxX&&p[1]>=b.minY&&p[1]<=b.maxY;
const isPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isSafeInteger);

export function isDeviationComponent(value) {
  const source=sourceOf(value);return Boolean(source)&&!source.startsWith("single_pieces/");
}

export function registerQueenBudget(value) {
  const source=sourceOf(value);
  return !isDeviationComponent(value)||source.startsWith("transitions/")?0:3;
}

export function deviationContext(value) {
  const source=sourceOf(value),excluded=!isDeviationComponent(value),registerQueens=registerQueenBudget(value);
  if(excluded)return {required:false,excluded:true,kind:"excluded-single-piece",registerQueens,
    notes:["Single-piece building blocks are excluded from component deviation tests."]};
  // HALT is a state cap, not a transition-area exemption. The author's local
  // audit requirement includes all three register queens in every HALT phase.
  if(source==="state_caps/halt_state_top.txt")return {required:false,excluded:false,kind:"halt-local",registerQueens,
    notes:["HALT is tested against all three Black register queens approaching from outside, as well as its local Black pieces. Post-arrival phases retain the actual White state queen and its terminal threat."]};
  if(source.startsWith("transitions/"))return {required:false,excluded:false,kind:"transition-local",registerQueens,
    notes:["The manuscript's enclosing walls exclude register queens from the transition area. Only its local Black pieces are considered here."]};
  if(/quantum|\/wall_|halt_state_(middle|bottom)/.test(source))return {required:true,excluded:false,kind:"assembly-primitive",registerQueens,
    notes:["A finite wall/pipe primitive needs its repeated neighbors and assembly context; the standalone geometry is not an assembly certificate."]};
  return {required:false,excluded:false,kind:"isolated-component",registerQueens,
    notes:["Exterior attacker positions are local adversarial assumptions; their reachability from assembled register diagonals is not established."]};
}

function flagPorts(flags) {
  const ports=[];
  for(const type of ["path","pathEntrance","pathExit"])for(const [name,points] of Object.entries(flags?.[type]??{})) {
    const d=directions[name];if(!d)continue;
    for(const raw of points) {
      const p=Array.isArray(raw)?raw:point(raw);if(isPoint(p))ports.push([...p,...d,type]);
    }
  }
  return ports;
}

export function regionRuns(squares) {
  const rows=new Map();
  for(const square of squares) {
    const [x,y]=point(square),row=rows.get(y)??[];row.push(x);rows.set(y,row);
  }
  const runs=[];
  for(const [y,row]of [...rows].sort((a,b)=>a[0]-b[0])) {
    row.sort((a,b)=>a-b);let first=row[0],last=first;
    for(let i=1;i<row.length;i++)if(row[i]>last+1){runs.push([y,first,last]);first=last=row[i];}else last=row[i];
    if(row.length)runs.push([y,first,last]);
  }
  return runs;
}

// The clock's right bishop lives in a chamber disconnected from the state
// queen route. Its exact quiet domain is already computed by the partition.
// Include adjacent empty cells only inside finite orthogonally connected
// chambers, treating every fixed piece and every blue corridor as a barrier.
// A component touching the rectangle edge contributes only the actual bishop
// domain, never an unbounded exterior flood or unrelated nearby wall squares.
function clockBishopChamberSquares(template,board,bounds,corridors,areas){
  const right=areas.find(area=>area.gateBishopGroups.some(group=>group.some(at=>key(at)==="30,18")));
  if(!right)return new Set();
  const vacant=new Map(board);
  for(const at of right.gateBishopGroups.flat())if(vacant.get(key(at))==="bishopsB")vacant.delete(key(at));
  const quiet=new Set((right.gateQuietRuns??[]).flatMap(([y,x1,x2])=>
    Array.from({length:x2-x1+1},(_,i)=>`${x1+i},${y}`)).filter(at=>!corridors.has(at)));
  const chamber=new Set(quiet),seen=new Set();
  for(const start of quiet){
    if(seen.has(start))continue;const queue=[start];seen.add(start);let open=false;
    for(let cursor=0;cursor<queue.length;cursor++){
      const [x,y]=point(queue[cursor]);
      if(x===bounds.minX||x===bounds.maxX||y===bounds.minY||y===bounds.maxY)open=true;
      for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){
        const to=[x+dx,y+dy],at=key(to);
        if(!inBounds(to,bounds)||corridors.has(at)||vacant.has(at)||seen.has(at))continue;
        seen.add(at);queue.push(at);
      }
    }
    if(!open)for(const at of queue)chamber.add(at);
  }
  return chamber;
}

// Flood in the authored queen-step order. A padded index marks each candidate
// once, including blocked cells. String keys are needed only on first visits.
function* fillRegion(width,height,seeds,allowed,region){
  const stride=width+2,size=stride*(height+2);
  if(size>1_000_000){
    // A wide custom fixture need not allocate its entire bounding rectangle.
    const seen=new Set(),queue=[];
    const visit=(x,y)=>{
      if(x<0||x>=width||y<0||y>=height)return;
      const at=`${x},${y}`;
      if(seen.has(at))return;seen.add(at);
      if(allowed(at)){region.add(at);queue.push([x,y]);}
    };
    for(const [x,y] of seeds)visit(x,y);
    for(let i=0;i<queue.length;i++){
      if(i && i%1024===0)yield;
      for(const [dx,dy] of steps)visit(queue[i][0]+dx,queue[i][1]+dy);
    }
    return;
  }
  const visited=new Uint8Array(size),queue=new Uint32Array(size),offsets=steps.map(([dx,dy])=>dx+stride*dy);
  visited.fill(1,0,stride);visited.fill(1,size-stride);
  for(let row=1;row<=height;row++){visited[row*stride]=1;visited[(row+1)*stride-1]=1;}
  let tail=0;
  const visit=index=>{
    if(visited[index])return;visited[index]=1;
    const at=`${index%stride-1},${Math.floor(index/stride)-1}`;
    if(allowed(at)){region.add(at);queue[tail++]=index;}
  };
  for(const [x,y] of seeds)if(x>=0&&x<width&&y>=0&&y<height)visit((y+1)*stride+x+1);
  for(let i=0;i<tail;i++){
    if(i && i%1024===0)yield;
    for(const delta of offsets)visit(queue[i]+delta);
  }
}

/**
 * Interior is geometric state-queen reachability without exiting/re-entering
 * through a pipe. Fixed White pieces remain obstacles. Empty and Black squares
 * are traversable: with enough queen moves Black pieces may be captured, and a
 * gate bishop's current phase must not seal an otherwise authored chamber.
 * Eight-neighbor reachability is exactly repeated one-square queen moves with
 * those obstacles. This deliberately does not assert safety against recapture.
 * External vertical ports define semi-infinite entry rays, ending at the first
 * White piece encountered inside the component, including that endpoint. Pipes
 * joining gates within a component are interior, not additional entry rays.
 * Transition entrances have an authored cutoff below their internal Q1 square;
 * their vertical gate passage is not an extension of the external pipe.
 * The JZ/register and Black-input interfaces have authored finite thresholds;
 * geometric reach beyond their outward side is explicitly exterior.
 */
export function deviationRegions(template,queenStops=[]) {
  const stages=deviationRegionSteps(template,queenStops);
  let step=stages.next();
  while(!step.done)step=stages.next();
  return step.value;
}

// March consumers share the original region geometry of an immutable store
// template. Reviews with editable geometry or extra queen stops use the
// uncached entry point. Publish a result only after the generator finishes.
const originalRegions = new WeakMap();
export function* originalDeviationRegionSteps(template) {
  if (!originalRegions.has(template)) {
    const regions = yield* deviationRegionSteps(template);
    if (!originalRegions.has(template)) originalRegions.set(template, regions);
  }
  return originalRegions.get(template);
}

export function originalDeviationRegions(template) {
  if (!originalRegions.has(template)) originalRegions.set(template, deviationRegions(template));
  return originalRegions.get(template);
}

export function* deviationRegionSteps(template,queenStops=[]) {
  if(!Number.isSafeInteger(template?.width)||!Number.isSafeInteger(template?.height)||template.width<1||template.height<1)
    throw new Error("Deviation regions require finite positive component dimensions.");
  const source=template.source??"",bounds={minX:0,minY:0,maxX:template.width-1,maxY:template.height-1};
  const raw=authoredDeviationGeometry[source],authored=raw&&raw.size[0]===template.width&&raw.size[1]===template.height?raw:null;
  const ports=template.flags?flagPorts(template.flags):authored?.ports??[];
  const seeds=[...new Map([...(authored?.seeds??[]),...queenStops].filter(isPoint).map(p=>[key(p),[...p]])).values()];
  const board=new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  // The START template contains the moving state queen rather than a wall.
  if(source==="transitions/fifty_move_rule_gate_start.txt"&&board.get("4,26")==="queensW")board.delete("4,26");
  const whiteBlocked=p=>board.get(key(p))?.endsWith("W")??false;
  const entryRays=[];
  for(const [x,y,dx,dy]of ports) {
    if(dx!==0||dy===0||(y!==0&&y!==bounds.maxY))continue;
    const inward=y===0?1:-1;let end=y;
    while(inBounds([x,end],bounds)&&!whiteBlocked([x,end]))end+=inward;
    // A pipe without a White cap continues through the full local rectangle.
    if(!inBounds([x,end],bounds))end-=inward;
    // Manuscript Fig. 22 (PDF p. 48), transition-entrance analysis: Q1
    // (22,11) is inside the gate and is intentionally attacked by B-alpha
    // (20,13); B-beta (22,15) is the bishop's trapped original/return square.
    // Only these four authored templates stop the incoming pipe at (22,10),
    // before Q1, instead of extending it through the gate to the White cap.
    const cap=authored?.entryRayCaps?.find(([file,,direction])=>file===x&&direction===-inward);
    if(cap&&(cap[1]-end)*inward<0)end=cap[1];
    const ray={x,y:end,direction:-inward};
    if(!entryRays.some(r=>r.x===x&&r.y===end&&r.direction===ray.direction))entryRays.push(ray);
  }
  entryRays.sort((a,b)=>a.x-b.x||a.y-b.y||a.direction-b.direction);
  const corridors=new Set(),interior=new Set(),transit=new Set(),uncertain=new Set(),uncertainties=[];
  const corridorSeeds=new Map(),seedKeys=new Set(seeds.map(key));
  const addCorridor=p=>{if(inBounds(p,bounds)&&!whiteBlocked(p)){corridors.add(key(p));corridorSeeds.set(key(p),p);}};
  for(const {x,y,direction}of entryRays)for(let at=y;inBounds([x,at],bounds);at+=direction) {
    corridors.add(`${x},${at}`);if(!whiteBlocked([x,at]))corridorSeeds.set(`${x},${at}`,[x,at]);
  }
  for(const port of ports) {
    const [x,y,dx,dy,type]=port;let d=type==="pathExit"?[-dx,-dy]:[dx,dy];
    if(dx===0&&dy!==0)continue; // Vertical entry rays were authored above.
    if(type==="path"&&!inBounds([x+d[0],y+d[1]],bounds))d=d.map(n=>-n);
    if(!d[0]&&!d[1])continue;
    for(let p=[x,y];inBounds(p,bounds)&&!whiteBlocked(p);p=p.map((n,i)=>n+d[i])) {
      // In both WHITE-input entrances square 4 belongs to the repeat chamber.
      // Its adjacent horizontal outgoing pipe starts one file farther right.
      if(authored?.internalPortStops?.some(at=>at[0]===p[0]&&at[1]===p[1]))break;
      addCorridor(p);
      if(d[0]!==0&&seedKeys.has(key(p)))break;
    }
  }
  const specialEntrances=[],forcedExterior=[];
  if(source==="state_blocks/jz.txt") {
    specialEntrances.push([28,49],[74,49]);
    // The JA/JB critical pawns and outward approach squares belong to the
    // register-facing exterior even when the state queen can capture them.
    forcedExterior.push([26,51],[27,50],[76,51],[75,50]);
  }
  if(source==="state_blocks/black_input_gate.txt") {
    specialEntrances.push([31,44]);
    const {file,lower,upper}=BLACK_INPUT_VERTICAL_ENTRANCE;
    for(let y=lower;y<=upper;y++)specialEntrances.push([file,y]);
    // The S-diagonal interface and its trapped Black-piece pocket lie outward
    // of the authored thresholds. The state-queen route is to their left.
    for(let y=0;y<template.height;y++)for(let x=0;x<template.width;x++)
      if(y<49?x>31:y<=79?x>35:x>=35)forcedExterior.push([x,y]);
  }
  for(const p of specialEntrances)addCorridor(p);
  // Open exterior is reached from the rectangle's boundary without crossing a
  // piece or a declared entry route. This topological cut prevents the queen
  // flood from going around outside corners and re-entering another chamber.
  // Black squares may be reached/captured from inside, but do not make exterior
  // space itself part of the component's interior.
  const exterior=new Set(),outsideSeeds=[];
  for(const p of forcedExterior)if(inBounds(p,bounds)&&!corridors.has(key(p))) {
    exterior.add(key(p));if(!board.has(key(p)))outsideSeeds.push(p);
  }
  for(let x=0;x<template.width;x++)outsideSeeds.push([x,0],[x,template.height-1]);
  for(let y=0;y<template.height;y++)outsideSeeds.push([0,y],[template.width-1,y]);
  yield;
  yield* fillRegion(template.width,template.height,outsideSeeds,at=>!corridors.has(at)&&!board.has(at),exterior);
  const insideSeeds=[];
  for(const seed of seeds) {
    if(!inBounds(seed,bounds)||whiteBlocked(seed)){uncertainties.push(`Authored queen stop (${seed}) is unavailable in this geometry.`);continue;}
    if(exterior.has(key(seed))){uncertainties.push(`Authored queen stop (${seed}) overlaps open exterior; this chamber needs explicit review.`);uncertain.add(key(seed));continue;}
    insideSeeds.push(seed);
  }
  for(const p of corridorSeeds.values())for(const [dx,dy]of steps)insideSeeds.push([p[0]+dx,p[1]+dy]);
  yield* fillRegion(template.width,template.height,insideSeeds,
    at=>!corridors.has(at)&&!exterior.has(at)&&!board.get(at)?.endsWith("W"),interior);
  // Safe/critical crossings intentionally let register queens use their open
  // diagonals. This is an explicit manuscript exception, not envelope geometry.
  if(/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(source)) {
    const rawCenter=template.flags?.center?.north?.[0],center=rawCenter?(Array.isArray(rawCenter)?rawCenter:point(rawCenter)):authored?.center?.[0];
    if(center)for(let y=0;y<template.height;y++)for(let x=0;x<template.width;x++) {
      if((source.includes("pipe_l_")?x+y-center[0]-center[1]:x-y-center[0]+center[1])===0&&!board.has(`${x},${y}`))transit.add(`${x},${y}`);
    }
  }
  if(!ports.length&&!seeds.length&&!authored) {
    uncertainties.push("No authored state-queen route or pipe ports are available; unoccupied in-bounds squares are unclassified.");
    for(let y=0;y<template.height;y++)for(let x=0;x<template.width;x++)if(!whiteBlocked([x,y]))uncertain.add(`${x},${y}`);
  }
  yield;
  let interiorAreas=yield* interiorAreaSteps(template,interior),blackChamberRuns;
  if(/^transitions\/fifty_move_rule_gate(?:_start)?\.txt$/.test(source)){
    const chamber=clockBishopChamberSquares(template,board,bounds,corridors,interiorAreas);
    for(const at of chamber){interior.add(at);exterior.delete(at);uncertain.delete(at);}
    blackChamberRuns=regionRuns(chamber);
    interiorAreas=yield* interiorAreaSteps(template,interior);
  }
  const context=deviationContext(template);
  if(context.required)uncertainties.push("This assembly primitive has no standalone containment certificate.");
  return {version:BLACK_DEVIATION_REGION_VERSION,source,bounds,entryRays,specialEntrances,ports:ports.map(p=>[...p]),seeds,
    interior,interiorAreas,...(blackChamberRuns?{blackChamberRuns}:{}),corridors,transit,exterior,uncertain,uncertainties,complete:uncertainties.length===0,
    method:blackChamberRuns?"authored-state-queen-reachability-and-clock-bishop-chamber":"authored-state-queen-reachability",
    definition:"Queen-only geometric reachability with fixed White walls and capturable Black pieces, cut off from open exterior and authored interface thresholds. External vertical entry rays end at the first White piece inclusive, except the four transition entrances whose incoming pipe ends immediately before the internal Q1 gate square. Internal gate connectors are interior. Capture safety and an eventual winning strategy are separate obligations."+(blackChamberRuns?" The clock also includes the right gate bishop\'s quiet domain and its enclosed adjacent empty chamber cells. That disconnected Black chamber is not asserted reachable by the state queen.":""),
    runs:{interior:regionRuns(interior),corridors:regionRuns(corridors),transit:regionRuns(transit),uncertain:regionRuns(uncertain)}};
}

export function classifyDeviationSquare(regions,square) {
  if(!isPoint(square))return "uncertain";
  if(regions.entryRays?.some(ray=>square[0]===ray.x&&(square[1]-ray.y)*ray.direction>=0))return "entry";
  if(!inBounds(square,regions.bounds))return "exterior";
  const k=key(square);
  const has=name=>typeof regions[name]?.has==="function"?regions[name].has(k)
    :(regions.runs?.[name]??[]).some(([y,x1,x2])=>square[1]===y&&square[0]>=x1&&square[0]<=x2);
  if(has("corridors"))return "entry";
  if(has("interior"))return "interior";
  if(has("uncertain"))return "uncertain";
  return "exterior";
}

export function serializeDeviationRegions(regions) {
  const {version,source,bounds,entryRays,specialEntrances,method,definition,uncertainties,complete,runs,interiorAreas,blackChamberRuns}=regions;
  return {version,source,bounds,entryRays,specialEntrances,method,definition,uncertainties,complete,runs,interiorAreas,...(blackChamberRuns?{blackChamberRuns}:{})};
}
