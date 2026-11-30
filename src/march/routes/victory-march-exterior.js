import {mayMarchSolo,findEscortedMove,loneTravellerOptions} from "../victory-march-escort.js";
import {activateMarchWall} from "./victory-march-route.js";
import {marchDestination,nearestMarchHalt} from "./victory-march-destination.js";

const same = (a,b) => a[0]===b[0] && a[1]===b[1];
const roofByStore = new WeakMap();

function roofGeometry(store) {
  if (roofByStore.has(store)) return roofByStore.get(store);
  const overview = store.manifest.overview;
  const strip = overview?.walls?.find(([orientation])=>orientation==="h");
  if (!strip) return null;
  const [,template,y,x1,x2] = strip;
  const info = store.templates[template];
  const corners = overview.components.filter(([i])=>/wall_top_(left|right)_corner/.test(store.templates[i].source));
  const left = Math.min(x1,...corners.map(([,x])=>x));
  const right = Math.max(x2,...corners.map(([i,x])=>x+store.templates[i].width));
  let interiorLeft=x1, interiorRight=x2;
  for (const [i,x] of corners) {
    const corner=store.templates[i];
    const side=corner.pieces.filter(([,rank])=>rank===0).map(([file])=>x+file);
    if (!side.length) continue;
    if (corner.source.includes("top_left")) interiorLeft=Math.max(...side)+1;
    else interiorRight=Math.min(...side);
  }
  const roof = {left,right,x1,x2,interiorLeft,interiorRight,bottom:y+1,top:y+info.height-1,template};
  roofByStore.set(store,roof);
  return roof;
}

// Only vacating a roof square can create a new through-ray. Test the entire
// wall thickness in all three downward directions, including diagonal seams.
export async function opensTransitionRoof(game, move) {
  const roof = roofGeometry(game.store);
  const [x,y] = move.from;
  if (!roof || x<roof.left || x>=roof.right || y<roof.bottom || y>roof.top) return false;
  for (const dx of [-1,0,1]) {
    const entryX = x+dx*(y-roof.bottom+1);
    if (entryX<roof.interiorLeft || entryX>=roof.interiorRight) continue;
    let blocked = false;
    for (let rank=roof.top; rank>=roof.bottom; rank--) {
      const at=[x+dx*(y-rank),rank];
      if (same(at,move.to) || !same(at,move.from) && await game.pieceAt(...at)) {
        blocked=true;
        break;
      }
    }
    if (!blocked) return true;
  }
  return false;
}

function inExterior(a,b,roof,floor) {
  return Math.max(a[1],b[1])<floor || Math.min(a[1],b[1])>=roof.top
    || Math.max(a[0],b[0])<roof.left || Math.min(a[0],b[0])>roof.right;
}

export function outsideBottomOpening(store,hole,at){
  const roof=roofGeometry(store);
  return roof && (same(at,hole)||inExterior(at,at,roof,hole[1]));
}

// Finite waypoints provide places for two queens to turn a corner while
// retaining an actual guard ray. Edges can span the full height of a machine.
async function escortRoute(game, pair, hole, target, roof, options) {
  const {sideExit}=options;
  const goLeft=sideExit?sideExit<0:hole[0]-roof.left < roof.right-hole[0];
  const side = goLeft ? roof.left-3 : roof.right+3;
  const floor = hole[1], low=floor-4, high=roof.top+4;
  const points = new Map();
  const outside = (a,b) => sideExit
    ? (a[0]-hole[0])*sideExit>=0 && (b[0]-hole[0])*sideExit>=0 || Math.min(a[1],b[1])>=roof.top
    : inExterior(a,b,roof,floor) || (same(a,hole) && b[1]<floor || same(b,hole) && a[1]<floor);
  function add(at) {
    if (same(at,hole) || outside(at,at)) points.set(at.join(),at);
  }
  for (const center of [...pair,[hole[0],low],[side,low],[side,high],[target[0],high],target]) {
    for (const dx of [-1,0,1]) for (const dy of [-1,0,1]) add([center[0]+dx,center[1]+dy]);
  }
  for (const [x,y] of pair) {
    for (const row of [low,high]) for (const step of [-1,0,1]) add([x+step,row]);
    for (const file of [side,target[0]]) for (const step of [-1,0,1]) add([file,y+step]);
  }
  return findEscortedMove(game,pair,points.values(),target,{...options,allowedSegment:outside});
}

export async function continueOutside(game, march, {hole,travellers,accept,isCurrent,sideExit=0,loneChecked=false,exchange,checkpoint,blocksSoloRoute}) {
  const roof=roofGeometry(game.store);
  const {locks}=marchDestination(game.store),halt=nearestMarchHalt(game.store,hole[0]);
  const fail = reason=>({ok:false,reason});
  if (!roof || !halt && !locks.length) return fail("The assembled march needs a transition roof and a bishop-lock destination.");
  // Choose the roof above the outer side of the HALT lock. Every ordinary
  // horizontal section has isolated Black pawns on the odd local files.
  const lock=halt?null:locks.reduce((near,at)=>Math.abs(at[0]+4-hole[0])<Math.abs(near[0]+4-hole[0])?at:near);
  const fileBesideLock=halt?halt[0]+3:lock[0]+4-19;
  const x=Math.max(roof.x1,Math.min(roof.x2-1,fileBesideLock)),y=roof.top;
  // A second pair can arrive after a previous incursion emptied a roof file.
  // Try its unfinished handoff first. An already activated section cannot
  // become the latest activation again by moving another of its queens.
  const oldSections=new Set((march.activations??[]).filter(a=>a.part[1]===roof.template).map(a=>a.part[2]));
  const section=async file=>(await game.store.componentsFor({minX:file,maxX:file,minY:y,maxY:y}))
    .find(([,i,dx,dy])=>i===roof.template && file>=dx && file<dx+game.store.templates[i].width && dy<y && y<dy+game.store.templates[i].height);
  const initial=await section(x);
  if(!initial)return fail("The roof section beside the chosen lock cannot be located on this board.");
  const preferred=initial[2]+2*Math.floor((x-initial[2])/2)+1;
  if (!travellers.length || travellers.length===1 && !mayMarchSolo(game,travellers[0],exchange)) return fail("The exterior rendezvous needs two surviving escorts while a register queen remains.");
  let options={accept,isCurrent,sideExit,inTransition:false,loneChecked,exchange,checkpoint,blocksSoloRoute};
  if(travellers.length===1)options=loneTravellerOptions(game,options);
  const aboveRoof=travellers.some(at=>at[1]>=roof.top);
  for(let distance=0;distance<=roof.x2-roof.x1;distance+=2){
    for(const file of distance?[preferred-distance,preferred+distance]:[preferred]){
      if(!isCurrent())return fail("Position changed.");
      if(file<roof.x1||file>=roof.x2)continue;
      const part=file>=initial[2]&&file<initial[2]+game.store.templates[initial[1]].width?initial:await section(file);
      if(!part||oldSections.has(part[2]))continue;
      const target=[file,y];
      if(game.store.templates[part[1]].pieceMap.get([file-part[2],y-part[3]].join())!=="pawnsB")continue;
      if(aboveRoof){
        const opening=await activateMarchWall(game,part,target,travellers,{...options,march});
        if(opening?.ok)return opening;
      }
      if(travellers.length===1&&await blocksSoloRoute?.(game,travellers[0],target))continue;
      if(await game.pieceAt(...target)!=="pawnsB")continue;
      const move=await escortRoute(game,travellers.slice(0,2),hole,target,roof,options);
      if(move)return {ok:true,move,stage:"exterior",travelling:true,reason:travellers.length===1
        ?"Continue with the surviving queen around the machine to the isolated roof pawn."
        :"Escort the queens around the machine to the isolated roof pawn beside the chosen lock."};
    }
  }
  return fail("No unused roof section offers a safe handoff from the current exterior position.");
}
