import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {expandExitSeeds} from "../../../src/review/march/departures/march-exit-seeds.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {compileBlackComponentBoundary} from "../../../src/analysis/components/black-component-boundary.js";
import {compileBlackInteriorPartition} from "../../../src/analysis/components/black-interior-partition.js";
import {finiteMoves} from "../../../src/chess/finite-review-board.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {WhiteStrategy,authoredGateBishopGroups} from "../../../src/strategy/white/white-strategy.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";

const read=async file=>JSON.parse(await readFile(new URL("../../../src/data/"+file,import.meta.url)));
const coords=s=>s.split(",").map(Number),same=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];
const offset=(p,q,sign=1)=>[p[0]+sign*q[0],p[1]+sign*q[1]];

// Use each published activation position once per unique actual occupancy.
// This geometry pass nominates real Black moves. The assembled chessboard
// then checks the selected Black turn and the White response independently.
export async function bishopDefenseSurvey(){
  const data=expandExitSeeds(await read("march-first-exit-seeds.json")),{templates}=await read("templates.json");
  const models=new Map(),witnesses=new Map(),sources=new Set(),positions=new Set();
  let landings=0,threats=0;
  for(const t of templates){
    const original=new Map(t.pieces.map(([x,y,p])=>[[x,y].join(),p])),bounds={minX:0,minY:0,maxX:t.width-1,maxY:t.height-1};
    const gates=authoredGateBishopGroups(t.source).filter(g=>g.some(p=>original.get(p.join())==="bishopsB"));
    if(!gates.length)continue;
    const regions=deviationRegions(t),boundary=compileBlackComponentBoundary(t);
    models.set(t.source,{t,original,gates,bounds,regions,boundary,areas:compileBlackInteriorPartition({boundary,regions})});
  }
  for(const row of data.cases){
    const model=models.get(row.source);if(!model)continue;
    sources.add(row.source);
    const {original,bounds,regions,areas,gates,boundary}=model;
    const [,marker,removed,dynamic]=data.starts[row.start],key=s=>offset(coords(s),row.origin,-1).join();
    const board=new Map(original);
    for(const s of removed)board.delete(key(s));
    for(const [s,piece] of dynamic)board.set(key(s),piece);
    const gateActors=[];
    for(const group of gates){
      const native=group.find(p=>original.get(p.join())==="bishopsB");
      const at=group.find(p=>board.get(p.join())==="bishopsB");if(!at)continue;
      gateActors.push({native,at});
    }
    let queen=offset(marker,row.origin,-1);
    for(const i of row.prefix){
      const [x,y,u,v]=data.plies[i],from=offset([x,y],row.origin,-1),to=offset([u,v],row.origin,-1);
      const piece=board.get(from.join());board.delete(from.join());board.set(to.join(),piece);
      if(same(queen,from))queen=to;else if(same(queen,to))queen=null;
      for(const actor of gateActors)if(same(actor.at,from))actor.at=to;else if(same(actor.at,to))actor.at=null;
    }
    const changes=[...new Set([...original.keys(),...board.keys()])].filter(k=>original.get(k)!==board.get(k)).sort().map(k=>[k,board.get(k)]);
    const geometry=JSON.stringify([row.source,changes,queen,gateActors.map(g=>g.at)]);
    if(positions.has(geometry))continue;
    positions.add(geometry);
    for(const {native,at} of gateActors){
      if(!at)continue;
      const actor=boundary.actors.find(a=>same(a.origin,native));assert.ok(actor);
      const home=areas.actorAreas.get(actor.id);
      const escapes=p=>!actor.blueEntranceExempt&&regions.corridors.has(p.join())&&!actor.blueEntranceAllowedSquares?.some(q=>same(p,q))
        ||home&&areas.areaAt(p)&&areas.areaAt(p)!==home;
      for(const dest of finiteMoves(at,"bishopsB",board,bounds)){
        const to=coords(dest);if(escapes(to))continue;
        landings++;
        const victim=board.get(dest);board.delete(at.join());board.set(dest,"bishopsB");
        const exit=[...finiteMoves(to,"bishopsB",board,bounds)].map(coords).find(escapes);
        if(exit){
          threats++;
          const state=Boolean(queen&&!same(queen,to)&&finiteMoves(queen,"queensW",board,bounds).has(dest));
          const id=[row.source,native,at,to,exit,state].join("|");
          if(!witnesses.has(id))witnesses.set(id,{row,native,from:at,to,exit,state});
        }
        board.set(at.join(),"bishopsB");if(victim)board.set(dest,victim);else board.delete(dest);
      }
    }
  }
  return {data,witnesses:[...witnesses.values()],counts:{templates:templates.length,gateTemplates:models.size,
    releasedGateTemplates:sources.size,distinctReleasePositions:positions.size,legalInsideLandings:landings,threats,
    differentThreats:witnesses.size,affectedTemplates:new Set([...witnesses.values()].map(w=>w.row.source)).size}};
}

export async function replayBishopDefense(data,w,built){
  const [board,marker,removed,dynamic]=data.starts[w.row.start];
  built??=await createCustomPosition(data.positions[board],"release-escape",await read("builder-pieces.json"));
  const store=new PositionStore({...built.manifest,markers:{...built.manifest.markers,whiteQueenStart:marker}},built.templates,"",built.chunks);
  const game=new SparseGame(store);
  game.restore({removed:new Set(removed),dynamic:new Map(dynamic),turn:"W",halfmoves:0,outcome:null});
  for(const i of w.row.prefix){
    const [x,y,u,v,side,clock]=data.plies[i];
    game.turn=side;game.halfmoves=clock;assert.ok((await game.move([x,y],[u,v])).ok);
  }
  const from=offset(w.from,w.row.origin),to=offset(w.to,w.row.origin);
  assert.equal(game.turn,"B");assert.ok((await game.move(from,to)).ok);
  assert.equal(game.history.at(-1).piece,"bishopsB");
  const policy=new WhiteStrategy(store);
  try{
    const reply=await policy.propose(game);
    if(reply.ok)assert.ok((await policy.play(game,reply)).ok);
    return {reply,intercept:reply.captured==="bishopsB"&&same(reply.to,to),win:game.outcome?.reason==="king-capture"};
  }finally{policy.dispose();}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {counts,data,witnesses}=await bishopDefenseSurvey();
  console.log(JSON.stringify(counts));
  const worlds=new Map(),pieces=await read("builder-pieces.json");
  for(const w of witnesses){
    const i=data.starts[w.row.start][0];
    if(!worlds.has(i))worlds.set(i,await createCustomPosition(data.positions[i],"release-escape",pieces));
    const {reply,intercept,win}=await replayBishopDefense(data,w,worlds.get(i));
    console.log(JSON.stringify({id:w.row.id,source:w.row.source,from:w.from,to:w.to,exit:w.exit,state:w.state,
      ok:reply.ok,intercept,win,role:reply.role,reason:reply.reason}));
  }
}
