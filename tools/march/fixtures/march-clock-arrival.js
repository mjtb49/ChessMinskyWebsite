import {marchDestination} from "../../../src/march/routes/victory-march-destination.js";

const same=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];
const layouts=new WeakMap();
export function haltClocks(store){
  if(layouts.has(store))return layouts.get(store);
  const {halts,locks}=marchDestination(store),result=[];
  for(const [hx,hy] of halts){
    const file=hx+22;
    const clock=store.manifest.overview.components.find(([id,x,y])=>x+4===file&&y>=hy&&
      store.templates[id].source.startsWith("transitions/fifty_move_rule_gate"));
    if(!clock)continue;
    const lock=locks.find(([x,y])=>x+4===file&&y===clock[2]+store.templates[clock[0]].height);
    if(lock)result.push({file,lock,clock:[clock[1],clock[2]]});
  }
  layouts.set(store,result);return result;
}
// Inspect actual native queens and original flank pawns through their
// captures and moves. A queen can enter an already opened lock in one long
// ray. Crossing its center counts even when she lands several ranks below it.
export function clockArrival(store,moves,activationPly){
  const layouts=haltClocks(store);if(!layouts.length||!activationPly)return null;
  const pawns=new Map(layouts.flatMap(l=>[3,5].map(n=>[[l.lock[0]+n,l.lock[1]+4].join(),l])));
  const arrivals=new Map(),touch=(layout,kind,n)=>{
    const row=arrivals.get(layout)??{clock:layout.clock};row[kind]??=n;arrivals.set(layout,row);
  };
  let state=store.manifest.markers.whiteQueenStart;
  for(const [i,m] of moves.entries()){
    const ply=i+1,from=m.from.join(),to=m.to.join(),wasState=m.piece==="queensW"&&same(m.from,state);
    const travelling=ply>=activationPly&&m.piece==="queensW"&&!wasState;
    const target=pawns.get(to);
    if(m.captured==="pawnsB"&&target){if(travelling)touch(target,"flank",ply);pawns.delete(to);}
    if(m.piece==="pawnsB"&&pawns.has(from)){const owner=pawns.get(from);pawns.delete(from);pawns.set(to,owner);}
    if(wasState)state=m.to;else if(m.captured==="queensW"&&same(m.to,state))state=null;
    if(!travelling)continue;
    for(const l of layouts){
      const y=l.lock[1]+3;
      if(same(m.to,[l.file,y])||m.from[0]===l.file&&m.to[0]===l.file&&m.from[1]>=y&&m.to[1]<y)touch(l,"belowLock",ply);
      if(m.from[0]===l.file&&m.to[0]===l.file&&m.from[1]>=l.lock[1]&&m.to[1]<l.lock[1])touch(l,"topPort",ply);
    }
  }
  if(!arrivals.size)return null;
  return [...arrivals.values()].sort((a,b)=>Math.min(a.flank??Infinity,a.belowLock??Infinity,a.topPort??Infinity)-
    Math.min(b.flank??Infinity,b.belowLock??Infinity,b.topPort??Infinity))[0];
}

export function clockRouteStart(store,position,game){
  if(game.activations?.[0]?.source.startsWith("transitions/fifty_move_rule_gate"))return game.prefix;
  const moves=[...position.mainline.slice(0,game.prefix),...game.moves],event=clockArrival(store,moves,game.activationPly);
  if(!event)return null;
  return Math.min(event.flank??Infinity,event.belowLock??Infinity,event.topPort??Infinity);
}

// Recheck the choice of lock from the first native activation. A release
// directly below the destination lock already starts on the destination file.
export function awayClockReleaseStart(store,game){
  const first=game.activations?.[0];
  if(!first?.source?.startsWith("transitions/fifty_move_rule_gate"))return null;
  const clocks=haltClocks(store);
  return clocks.length&&!clocks.some(({file})=>file===first.componentOrigin[0]+4)?first.ply:null;
}
