import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {classifyDeviationSquare,deviationRegions,interiorAreaAt} from "../../../src/analysis/components/black-deviation-regions.js";
import {SparseGame} from "../../../src/chess/game.js";
import {gameMachineSnapshot} from "../../../src/playback/abstract-machine.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {presetStore} from "../../../test/helpers/march-replay.js";
import {localCandidates} from "../fixtures/march-counterplay.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {openingRegisterGame} from "./probe-opening-register-relays.js";

async function owners(store,[x,y]){
  const parts=await store.componentsFor({minX:x,maxX:x,minY:y,maxY:y});
  return parts.filter(([,id,ox,oy])=>x>=ox&&x<ox+store.templates[id].width&&y>=oy&&y<oy+store.templates[id].height);
}

function coordinates(store,parts,at){
  return parts.map(([,id,ox,oy])=>{
    const t=store.templates[id],local=[at[0]-ox,at[1]-oy],regions=deviationRegions(t);
    return {source:t.source,origin:[ox,oy],local,region:classifyDeviationSquare(regions,local),interior:interiorAreaAt(regions,local)};
  });
}

export async function inspectComponentDeparture(playback,from,to){
  const game=playback.game,store=game.store;
  assert.equal(game.turn,"B");
  assert.equal(playback.paused,null);
  const [queen,...registers]=gameMachineSnapshot(game).positions;
  const qparts=await owners(store,queen),parts=await owners(store,from);
  const candidates=await localCandidates(game,parts);
  const actor=candidates.find(m=>String(m.from)===String(from)&&String(m.to)===String(to));
  const register=registers.findIndex(r=>String(r)===String(from));
  const isSame=p=>qparts.some(q=>q[1]===p[1]&&q[2]===p[2]&&q[3]===p[3]);
  return {queen,queenOwners:coordinates(store,qparts,queen),from,to,fromOwners:coordinates(store,parts,from),
    toOwners:coordinates(store,await owners(store,to),to),samePlacement:parts.some(isSame),
    piece:await game.pieceAt(...from),captured:await game.pieceAt(...to),actor,register,candidates};
}

async function main(){
  const [preset,prefixText,fromText,toText,profile="raid",whiteText="2",blackText="17",offsetText="3",limitText="800"]=process.argv.slice(2);
  const prefix=Number(prefixText),whiteInput=Number(whiteText),blackValue=Number(blackText),offset=Number(offsetText),limit=Number(limitText);
  assert.ok([prefix,whiteInput,blackValue,offset,limit].every(Number.isSafeInteger)&&prefix>0&&prefix%2===1&&limit>=1);
  const square=s=>{assert.match(s,/^-?\d+,-?\d+$/);const p=s.split(",").map(Number);assert.ok(p.every(Number.isSafeInteger));return p;};
  const from=square(fromText),to=square(toText);
  assert.ok(["raid","local","wait","ambush","far","near"].includes(profile));
  const store=await presetStore(preset),game=new SparseGame(store);
  const playback=await MachinePlayback.attach(game,{requireWhiteInput:true});
  while(game.history.length<prefix){
    if(playback.needsWhiteInput)assert.ok(playback.confirmWhiteInput(whiteInput).ok);
    const result=await playback.next(null,playback.needsInput?{value:blackValue,squareOffset:offset}:null);
    assert.ok(result.ok,result.message);
  }
  const root=await inspectComponentDeparture(playback,from,to);
  const line=game.history.map(m=>[m.from,m.to,m.piece,m.captured]);
  const result=await game.move(from,to);
  assert.ok(result.ok,result.message);
  await playback.prepare();
  assert.equal(playback.deviation?.index,prefix,"Move was not the first departure");
  assert.ok(root.actor||root.register>=0,"No matching original local actor or register");
  const run=await openingRegisterGame(store,0,profile,{startPlayback:playback,maxPlies:prefix+1+limit,measure:true});
  const runtime=await physicalProbeFingerprint(import.meta.url);
  const directory=new URL("../../../audit-results/victory-march/component-starts/"+runtime+"/",import.meta.url);
  const body=JSON.stringify({preset,prefix,whiteInput,blackValue,offset,from,to,profile,limit,root,line,run,runtime,node:process.version});
  const hash=createHash("sha256").update(body).digest("hex");
  await mkdir(directory,{recursive:true});
  await writeFile(new URL([preset,prefix,from,to,profile,hash].join("_")+".json",directory),body);
  console.log(preset,prefix,from,to,profile,run.outcome,run.plies,run.trace[0],run.detail,hash);
  if(run.outcome!==(store.manifest.states.some(s=>s[6][0]==="halt")?"White captured king":"Lock pawn captured"))process.exitCode=1;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
