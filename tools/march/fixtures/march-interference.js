import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {SparseGame} from "../../../src/chess/game.js";
import {marchTravellingSquares} from "../../../src/march/routes/victory-march-route.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";

const states=new WeakMap();
const regions=new WeakMap();
const axes=[[1,0],[0,1],[1,1],[1,-1]];
const same=(a,b)=>a?.[0]===b?.[0] && a?.[1]===b?.[1];
const length=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
const cross=([x,y],[u,v])=>x*v-y*u;
const travelStages=new Set(["leave-wall","escort-wall","breach-wall","exterior"]);

// Restore the probe's private deployment bookkeeping when reusing an
// already played prefix. The original register identities follow their
// physical moves and captures; no piece is placed on the board here.
export function resumeMarchInterference(game,scenario,moves,registers){
  if(scenario.pressure){
    const entered=new Set(),blocks=new Set(),at=registers.map(p=>p&&[...p]);
    for(const m of moves){
      if(m.captured==="queensB"){const n=at.findIndex(p=>same(p,m.to));if(n>=0)at[n]=null;}
      if(m.piece!=="queensB")continue;
      const n=at.findIndex(p=>same(p,m.from));
      if(n<0)continue;
      at[n]=m.to;
      if(m.role==="Register incursion")entered.add(n);
      if(m.interference?.kind==="block")blocks.add(m.to.join());
    }
    states.set(game,{entered,blocks});
  }else if(scenario.interference){
    states.set(game,{stations:moves.filter(m=>m.role==="Register deployment").map(m=>m.to),
      blocked:moves.some(m=>m.interference?.kind==="block")});
  }
}

// Intersect the register's queen rays with the strict interior of the proposed
// White segment. Sampling an entire long machine file is unnecessary.
function blockingSquares(register,from,to) {
  const delta=[register[0]-from[0],register[1]-from[1]];
  const step=[Math.sign(to[0]-from[0]),Math.sign(to[1]-from[1])],n=length(from,to);
  const offsets=new Set();
  for(const axis of axes){
    const denominator=cross(step,axis);
    if(denominator)offsets.add(cross(delta,axis)/denominator);
    else if(!cross(delta,axis)){
      offsets.add(Math.floor(n/2));offsets.add(1);offsets.add(n-1);
    }
  }
  return [...offsets].filter(k=>Number.isInteger(k)&&k>0&&k<n)
    .sort((a,b)=>Math.abs(a-n/2)-Math.abs(b-n/2)||a-b)
    .map(k=>[from[0]+k*step[0],from[1]+k*step[1]]);
}

function routePhase(game,march,stage,at) {
  if(stage==="exterior")return "exterior";
  const t=game.store.templates[march.part[1]].source;
  if(t.endsWith("_state_bottom.txt") || /wall_bottom_/.test(t))return at[1]<=march.part[3]?"exterior":null;
  if(t.endsWith("_state_middle.txt") || /wall_(left|right)_t/.test(t))return "register";
  if(t.endsWith("_state_top.txt") || t.startsWith("state_blocks/") || /^misc\/pipe_[lr]_/.test(t))return "logic";
  return null;
}

function machineBounds(store){
  let box=regions.get(store);
  if(!box){
    const parts=store.manifest.overview.components, entries=parts.map(([id,x,y])=>({t:store.templates[id],x,y}));
    const middle=entries.filter(p=>p.t.source.endsWith("_state_middle.txt"));
    const corner=entries.filter(p=>/wall_bottom_(left|right)_corner/.test(p.t.source));
    const roof=store.manifest.overview.walls.find(([direction])=>direction==="h");
    box={left:Math.min(...corner.map(p=>p.x)),right:Math.max(...corner.map(p=>p.x+p.t.width-1)),
      bottom:Math.min(...corner.map(p=>p.y)),roof:roof[2]+store.templates[roof[1]].height-1,
      middleBottom:Math.min(...middle.map(p=>p.y)),middleTop:Math.max(...middle.map(p=>p.y+p.t.height-1)),
      stateTop:Math.min(...store.manifest.states.map(s=>s[5]))};
    regions.set(store,box);
  }
  return box;
}

function physicalPhase(store,[x,y]){
  const box=machineBounds(store);
  if(x<box.left||x>box.right||y<=box.bottom||y>box.roof)return "exterior";
  if(y<box.middleBottom)return "register";
  if(y>box.middleTop&&y<box.stateTop)return "logic";
  return null;
}

async function quietReply(game,ordinary,fixture) {
  if(["Gate bishop","HALT king"].includes(ordinary?.role))return ordinary;
  for(const [from,to] of [fixture.waitingSquares,[...fixture.waitingSquares].reverse()]){
    const piece=await game.pieceAt(...from);
    if(["bishopsB","kingsB"].includes(piece)&&!await game.pieceAt(...to) && await game.validatePattern(piece,from,to,null))
      return {squares:[from,to],role:piece==="kingsB"?"HALT king":"Gate bishop",
        reason:"Make a legal waiting move while the register queen waits for the escort."};
  }
  return null;
}

function originalQueen(game,at){
  for(let i=game.history.length-1;i>=0;i--){
    const move=game.history[i];
    if(move.piece==="queensW"&&same(move.to,at))at=move.from;
  }
  return at;
}

async function takeTraveller(game,travellers,registers) {
  for(const target of travellers){
    const phase=physicalPhase(game.store,target);
    if(!phase || await game.pieceAt(...target)!=="queensW")continue;
    for(const from of registers)if(await game.validatePattern("queensB",from,target,"queensW")){
      return {squares:[from,target],role:"Register interception",reason:"The register queen captures a travelling White queen.",
        interference:{kind:"capture",phase,travellerOrigin:originalQueen(game,target)}};
    }
  }
  return null;
}

async function stationOnLogicDiagonal(game,registers,stations){
  const ray=game.store.manifest.registerRays.B?.[0];
  if(!ray?.[3])return null;
  for(const from of registers){
    if(stations.some(p=>same(p,from)))continue;
    const t=(from[1]-ray[1])/ray[3],to=[ray[0]+t*ray[2],from[1]];
    if(Number.isSafeInteger(to[0])&&!same(from,to)&&!await game.pieceAt(...to)&&await game.validatePattern("queensB",from,to,null))
      return {squares:[from,to],role:"Register deployment",reason:"Line up on the B diagonal to challenge the descent through the logic block."};
  }
  return null;
}

async function stationAboveRoof(game,registers){
  const y=machineBounds(game.store).roof+2;
  for(const from of registers){
    const to=[from[0],y];
    if(!await game.pieceAt(...to)&&await game.validatePattern("queensB",from,to,null))
      return {squares:[from,to],role:"Register deployment",reason:"Take a station overlooking the horizontal roof."};
  }
  return null;
}

export async function chooseMarchInterference(game,scenario,ordinary,strategy,fixture){
  const march=await victoryMarchState(game);
  if(!march?.part)return null;
  let state=states.get(game);
  if(!state){state={stations:[],blocked:false};states.set(game,state);}
  const registers=machineSnapshot(game.store.manifest,game.history).positions.slice(1).filter(Boolean);
  if(!registers.length)return null;
  if(scenario.interference==="logic" && !state.blocked && state.stations.length<(scenario.counterattack?2:1)){
    const setup=await stationOnLogicDiagonal(game,registers,state.stations);
    if(setup){state.stations.push(setup.squares[1]);return setup;}
  }
  if(scenario.roof && !state.stations.length){
    const setup=await stationAboveRoof(game,registers);
    if(setup){state.stations.push(setup.squares[1]);return setup;}
  }
  const stage=game.history.at(-1)?.whiteResponse?.marchStage;
  const travellers=marchTravellingSquares(game,march);
  if(state.blocked)return takeTraveller(game,travellers,registers);
  const wait=await quietReply(game,ordinary,fixture);
  if(!wait)return takeTraveller(game,travellers,registers);
  // Keep registers in reserve for the specified part of this sample game.
  if(!travelStages.has(stage) || !travellers.length)return wait;
  const phase=routePhase(game,march,stage,game.history.at(-1).to);
  if(phase!==scenario.interference)return wait;

  // Use the real responder after a legal alternative Black move on an
  // independent board. This establishes precisely which physical queen ray
  // the register is about to obstruct. The actual game contains only the
  // chosen Black move and White's freshly computed response.
  const comparison=new SparseGame(game.store);
  comparison.restore(game.snapshot());comparison.history=[...game.history];
  if(!(await comparison.move(...wait.squares)).ok)return null;
  const plan=await strategy.propose(comparison);
  if(!plan.ok || plan.piece!=="queensW" || !["escort-wall","breach-wall","exterior"].includes(plan.marchStage)
    || !travellers.some(at=>same(at,plan.from)) || routePhase(game,march,plan.marchStage,plan.from)!==scenario.interference)return wait;
  const {from,to}=plan;
  if(!await game.validatePattern("queensW",from,to,await game.pieceAt(...to)))return wait;
  for(const register of registers)for(const at of blockingSquares(register,from,to)){
    if(scenario.roof && at[1]<=machineBounds(game.store).roof)continue;
    if(physicalPhase(game.store,at)!==phase||await game.pieceAt(...at)||!await game.validatePattern("queensB",register,at,null))continue;
    state.blocked=true;
    const [waitFrom,waitTo]=wait.squares;
    return {squares:[register,at],role:"Register block",
      reason:`Interpose on White's proposed queen move from (${from.join(", ")}) to (${to.join(", ")}).`,
      interference:{kind:"block",phase,intended:{from,to},referenceReply:{from:waitFrom,to:waitTo}}};
  }
  return wait;
}
// Send each original register queen through a surveyed machine diagonal. The
// destination and every intermediate chess move are checked on the live board.
export async function pressWithThreeRegisters(game,scenario,ordinary,strategy,fixture){
  let state=states.get(game);
  if(!state){state={entered:new Set(),blocks:new Set()};states.set(game,state);}
  const positions=machineSnapshot(game.store.manifest,game.history).positions.slice(1);
  const box=machineBounds(game.store),phase=scenario.pressure;
  const rays=game.store.manifest.registerRays;
  for(let i=0;i<positions.length;i++){
    const from=positions[i];
    if(!from || state.entered.has(i))continue;
    const ray=phase==="logic"?rays.B[0]:rays.R[rays.R.length-1-i];
    if(!ray)continue;
    const [ox,oy,dx,dy]=ray;
    const x=ox+(from[1]-oy)*dx/dy;
    if(from[0]!==x){
      const align=[x,from[1]];
      if(Number.isSafeInteger(x) && !await game.pieceAt(...align) && await game.validatePattern("queensB",from,align,null))
        return {squares:[from,align],role:"Register deployment",reason:`Register ${i+1} aligns with the ${phase} diagonal.`};
      continue;
    }
    const aim=Math.round(box.left+(box.right-box.left)*(i+1)/4);
    for(let offset=0;offset<=box.right-box.left;offset++){
      for(const file of offset?[aim-offset,aim+offset]:[aim]){
        if(file<=box.left||file>=box.right)continue;
        const to=[file,oy+(file-ox)*dy/dx];
        if(physicalPhase(game.store,to)!==phase || await game.pieceAt(...to) || !await game.validatePattern("queensB",from,to,null))continue;
        state.entered.add(i);
        return {squares:[from,to],role:"Register incursion",reason:`Register ${i+1} enters the ${phase} block along its diagonal.`};
      }
    }
  }
  const march=await victoryMarchState(game);
  if(!march?.part)return ordinary;
  const travellers=marchTravellingSquares(game,march),registers=positions.filter(Boolean);
  const capture=await takeTraveller(game,travellers,registers);
  if(capture)return capture;
  const wait=await quietReply(game,ordinary,fixture);
  if(!wait||!travellers.length)return ordinary;
  const comparison=new SparseGame(game.store);
  comparison.restore(game.snapshot());comparison.history=[...game.history];
  if(!(await comparison.move(...wait.squares)).ok)return ordinary;
  const intended=await strategy.propose(comparison);
  if(intended.ok && intended.piece==="queensW" && travellers.some(p=>same(p,intended.from))){
    for(const register of registers)for(const to of blockingSquares(register,intended.from,intended.to)){
      const location=physicalPhase(game.store,to),id=to.join();
      if(!location||state.blocks.has(id)||await game.pieceAt(...to)||!await game.validatePattern("queensB",register,to,null))continue;
      state.blocks.add(id);
      return {squares:[register,to],role:"Register block",reason:"Interpose on the travelling queen's intended line.",
        interference:{kind:"block",phase:location,intended:{from:intended.from,to:intended.to},
          referenceReply:{from:wait.squares[0],to:wait.squares[1]}}};
    }
  }
  return ordinary;
}
