import {clockArrival} from "../fixtures/march-clock-arrival.js";

const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
function clockTemplate(store,[x,y]){
  const part=store.manifest.overview.components.find(([i,a,b])=>a===x&&b===y&&
    store.templates[i].source.startsWith("transitions/fifty_move_rule_gate"));
  return store.templates[part[0]];
}

// Include both a departure from the local clock and an arrival in it.
// A bishop shuttling at a remote gate is a different Black defense.
export function postContactBishopMoves(store,moves,arrival){
  const [x,y]=arrival.clock,t=clockTemplate(store,arrival.clock);
  const first=Math.min(arrival.flank??Infinity,arrival.belowLock??Infinity,arrival.topPort??Infinity);
  const inside=([u,v])=>u>=x&&u<x+t.width&&v>=y&&v<y+t.height;
  let count=0;
  for(let i=first;i<moves.length;i++)if(moves[i].piece==="bishopsB"&&(inside(moves[i].from)||inside(moves[i].to)))count++;
  return count;
}

// Verify the public physical move sequence independently of the planner's
// stage labels, including the native identity of any relieving helper.
export function checkClockMarks(store,moves,activationPly,arrival=clockArrival(store,moves,activationPly)){
  if(!arrival)return null;
  const [x,y]=arrival.clock,first=Math.min(arrival.flank??Infinity,arrival.belowLock??Infinity,arrival.topPort??Infinity);
  const t=clockTemplate(store,arrival.clock),file=x+4,marks=[[4,26],[22,26],[22,14],[18,14],[4,14]].map(([u,v])=>[x+u,y+v]);
  const chamber=store.manifest.overview.components.find(([i,u,v])=>u+22===file&&v<y&&
    store.templates[i].source==="state_caps/halt_state_top.txt");
  const inChamber=([u,v])=>chamber&&u>=chamber[1]&&v>=chamber[2]&&
    u<chamber[1]+store.templates[chamber[0]].width&&v<chamber[2]+store.templates[chamber[0]].height;
  const positions=new Map(),admitted=new Set(),onExitFile=new Set();
  const gates=[[[4,26],[7,23],[5,25],[7,22]],[[18,14],[15,11],[17,13],[15,10]]].map(group=>
    group.map(([u,v])=>[x+u,y+v]));
  const bishopGate=new Map();
  for(const [index,squares] of [[[8,22],[12,26]],[[14,10],[10,14]]].entries())for(const [u,v] of squares){
    if(t.pieceMap.get([u,v].join())==="bishopsB")bishopGate.set([x+u,y+v].join(),gates[index]);
  }
  let stateQueen=store.manifest.markers.whiteQueenStart,exit=null,prematureExit=null;
  const visited=[],clearanceErrors=[];let clearance=null;
  for(const [i,m] of moves.entries()){
    const ply=i+1,from=m.from.join(),to=m.to.join(),origin=positions.get(from)??m.from;
    const capturedGate=m.captured==="bishopsB"?bishopGate.get(to):null;
    if(capturedGate)bishopGate.delete(to);
    if(m.piece==="bishopsB"&&bishopGate.has(from)){
      const owner=bishopGate.get(from);bishopGate.delete(from);bishopGate.set(to,owner);
    }
    if(m.captured==="queensW")positions.delete(to);
    const state=m.piece==="queensW"&&same(m.from,stateQueen);
    if(state)stateQueen=m.to;
    else if(m.captured==="queensW"&&same(m.to,stateQueen))stateQueen=null;
    if(clearance){
      const {gate}=clearance;
      if(capturedGate===gate||m.captured==="kingsB"||m.captured==="queensW"&&same(m.to,clearance.at))clearance=null;
      else if(m.piece==="queensW"&&same(m.from,clearance.at)){
        clearance.firstStep??=m.to;clearance.at=m.to;
      }else if(m.piece==="pawnsW"&&same(m.from,gate[3])&&same(m.to,gate[1])){
        if(!same(clearance.firstStep,gate[2])||!same(clearance.at,gate[2]))clearanceErrors.push(ply);
        clearance=null;
      }
    }
    if(m.piece!=="queensW")continue;
    positions.delete(from);positions.set(to,origin);
    if(ply<first||state)continue;
    const at=origin.join();
    // A physical king capture can interrupt any stage of the clock. Check
    // earlier bottom-pipe departures independently, even when another actor
    // eventually takes the king from a different part of the board.
    const crossesBottom=m.from[0]===file&&m.to[0]===file&&m.from[1]>=y&&m.to[1]<y;
    const entersChamber=!inChamber(m.from)&&inChamber(m.to);
    if(m.captured!=="kingsB"&&(crossesBottom&&!onExitFile.has(at)||!m.captured&&entersChamber&&!crossesBottom))prematureExit??=ply;
    if(!visited.length){
      if(m.from[0]===file&&m.from[1]>marks[0][1]&&same(m.to,marks[0])){
        visited.push(ply);admitted.add(at);
      }
      continue;
    }
    if(t.pieceMap.get([origin[0]-x,origin[1]-y].join())==="queensW")admitted.add(at);
    if(!admitted.has(at))continue;
    const gate=gates.find(([mark,critical])=>same(mark,m.from)&&same(critical,m.to)&&m.captured==="pawnsB");
    if(gate)clearance={gate,at:m.to};
    if(visited.length<marks.length&&same(m.to,marks[visited.length]))visited.push(ply);
    if(visited.length===marks.length){
      if(same(m.to,marks[4]))onExitFile.add(at);
      else if(onExitFile.has(at)){
        if(m.from[0]!==file||m.to[0]!==file||m.to[1]>=m.from[1])onExitFile.delete(at);
        else if(m.from[1]>=y&&m.to[1]<y){exit=ply;break;}
      }
    }
  }
  const king=moves.at(-1)?.captured==="kingsB";
  return {first,visited,exit,...(king&&!exit?{earlyKingCapture:true}:{}),...(prematureExit?{prematureExit}:{}),
    ...(clearanceErrors.length?{clearanceErrors}:{}),ok:(!!exit||king)&&!prematureExit&&!clearanceErrors.length};
}
