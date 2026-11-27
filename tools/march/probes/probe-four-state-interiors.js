import { bundledMachineUrl } from "../../construction/node-machine-data.js";
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {SparseGame} from "../../../src/chess/game.js";
import {waitingMove,registerRaid} from "../../../src/review/march/games/march-four-black.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {compileBlackComponentBoundary} from "../../../src/analysis/components/black-component-boundary.js";
import {compileBlackInteriorPartition} from "../../../src/analysis/components/black-interior-partition.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {componentName} from "../../../src/ui/component-names.js";
import {awayClockReleaseStart,clockRouteStart} from "../fixtures/march-clock-arrival.js";

const root=new URL("../../../",import.meta.url);
const read=async name=>JSON.parse(await readFile(new URL(name,root),"utf8"));
export async function collectionFingerprint() {
  const pending=[new URL(import.meta.url),bundledMachineUrl("four_state_machine"),new URL("src/data/builder-pieces.json",root)];
  const files=new Map();
  while(pending.length){
    const url=pending.pop(),name=url.href.slice(root.href.length);
    if(files.has(name))continue;
    const body=await readFile(url,"utf8");files.set(name,body);
    if(name.endsWith(".js"))for(const match of body.matchAll(/(?:\b(?:import|export)\s+(?:[^;]*?\s+from\s*)?|\bimport\s*\()\s*["'](\.[^"']+)["']/g))pending.push(new URL(match[1],url));
  }
  const hash=createHash("sha256");
  for(const name of [...files.keys()].sort())hash.update(name+"\0"+files.get(name)+"\0");
  return hash.digest("hex");
}
const same=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];
const captureBudget=32, branchBudget=560;

const fourStateId=clocked=>clocked?"four-state-machine-fifty":"four-state-machine";
export const fourStateDefinitionHash=definition=>createHash("sha256").update(JSON.stringify(definition)).digest("hex");

export async function fourStateBoard(clocked, source) {
  const definition={...(source??await read(bundledMachineUrl("four_state_machine"))),fiftyMoveRule:clocked};
  const id=fourStateId(clocked);
  const {manifest,templates,chunks}=await createCustomPosition(definition,id,await read("src/data/builder-pieces.json"));
  return {id,definition,store:new PositionStore(manifest,templates,"",chunks),parts:Object.values(chunks).flat()};
}

// Refuse to replay a collection after the stock program changes underneath it.
export async function publishedFourStateBoard(clocked) {
  const published=await read("src/data/march-four-interiors.json");
  const fixture=await fourStateBoard(clocked);
  if(fourStateDefinitionHash(fixture.definition)!==fourStateDefinitionHash(published.positions[fixture.id].definition))
    throw Error("The four-state gallery needs rebuilding on the current machine definition.");
  return fixture;
}

export function fourStateInteriors(fixture) {
  const {store,parts,id}=fixture, perTemplate=new Map(),rows=[],byPawn=new Map();
  for(const [,i,x,y] of parts) {
    const t=store.templates[i];
    // As in the manuscript and local release audit, these crossings have no
    // interiors even though the visualization can draw the open transit mask.
    if(/^misc\/pipe_[lr]_(?:no_)?leak\.txt$/.test(t.source))continue;
    if(!perTemplate.has(i)){
      const regions=deviationRegions(t);
      const raw=regions.interiorAreas.filter(a=>a.runs.length);
      let pawns=[];
      if(raw.length){
        const boundary=compileBlackComponentBoundary(t),partition=compileBlackInteriorPartition({boundary,regions});
        pawns=boundary.actors.filter(a=>a.piece==="pawnsB").map(a=>[a.origin,partition.actorAreas.get(a.id)?.split("/").at(-1)]);
      }
      perTemplate.set(i,{raw,pawns});
    }
    const {raw,pawns}=perTemplate.get(i);
    const areas=new Map(raw.map(area=>{
      const row={position:id,source:t.source,componentOrigin:[x,y],interior:area.label,areaId:area.id,
        id:id+"/"+t.source+"@"+[x,y]+"/"+area.id,pawnCount:0};
      rows.push(row);return [area.id,row];
    }));
    for(const [[px,py],owner] of pawns) {
      const row=areas.get(owner);if(!row)continue;
      row.pawnCount++;
      const world=[x+px,y+py].join();
      const keys=byPawn.get(world)??[];keys.push(row);byPawn.set(world,keys);
    }
  }
  return {rows,byPawn};
}


const record=(game,role,stage)=>{
  const {from,to,piece,captured}=game.history.at(-1);
  return {from,to,piece,...(captured?{captured}:{}),halfmoveClock:game.halfmoves,role,...(stage?{stage}:{})};
};

// Follow the original victim backwards; a pawn that moved into another
// component still belongs to its original interior.
function originalPawn(history,to) {
  let at=to;
  for(let n=history.length-1;n>=0;n--){
    const m=history[n];if(m.piece==="pawnsB"&&same(m.to,at))at=m.from;
  }
  return at;
}

export async function runFourStateDeviation(game,playback,inventory,{discover,prefix,stopAtActivation=false,style="king",resume}) {
  const strategy=new WhiteStrategy(game.store),moves=[];
  let stateQueen=machineSnapshot(game.store.manifest,game.history).positions[0];
  let critical=null,detail=null,outcome=null,activationPly=null,invariantFailure=null;
  const prescribed=playback.choices;
  try {
    if(resume){
      for(const move of resume.record.moves.slice(0,resume.ply-prefix)){
        const played=await game.move(move.from,move.to),actual=game.history.at(-1);
        if(!played.ok||actual.piece!==move.piece||actual.captured!==(move.captured??null)||game.halfmoves!==move.halfmoveClock)
          throw Error("The physical four-state prefix changed before the clock contact at ply "+resume.ply);
        moves.push(move);
      }
      if(moves.length){
        critical=resume.record.critical;activationPly=resume.record.activationPly;
        stateQueen=machineSnapshot(game.store.manifest,game.history).positions[0];
      }
    }
    for(let n=moves.length;n<(discover?captureBudget:branchBudget)&&!game.outcome;n++){
      if(game.turn==="B"){
        const raid=critical&&style==="register"?await registerRaid(game,activationPly,moves):null;
        const b=raid??await waitingMove(game,n===0?prescribed:[],critical?style:"king");
        if(!b){detail="The Black waiting move was unavailable.";break;}
        const result=await game.move(b.from,b.to);
        if(!result.ok)throw Error(result.message);
        moves.push(record(game,n===0?"Black deviation":b.role));
      } else {
        const w=await strategy.propose(game,{playback});
        if(!w.ok){detail=w.reason;if(w.invariantFailure)invariantFailure=w.analysis;break;}
        if(w.priorInvariantFailure)invariantFailure=w.priorInvariantFailure.analysis;
        const movingStateQueen=w.piece==="queensW"&&same(w.from,stateQueen);
        const pawn=movingStateQueen&&await game.pieceAt(...w.to)==="pawnsB"
          ? originalPawn(game.history,w.to):null;
        const before=game.history.length;
        const played=await strategy.play(game,w);if(!played.ok){detail=played.message;break;}
        moves.push({...record(game,w.role??"White response",w.marchStage),...(w.marchGate?{marchGate:w.marchGate}:{})});
        if(pawn&&!critical){
          const owners=inventory.byPawn.get(pawn.join())??[];
          critical={origin:pawn,square:w.to,ply:before+1,areas:owners.map(row=>row.id)};
          if(discover)break;
        }
        if(movingStateQueen)stateQueen=w.to;
        else if(w.piece==="queensW"&&activationPly===null) {
          activationPly=before+1;
          if(stopAtActivation||(!critical&&discover))break;
        }
      }
    }
    if(game.outcome)outcome=game.outcome.reason==="king-capture"?(game.outcome.winner==="W"?"White captured the king":"Black captured the king"):"Fifty-move draw";
    const march=discover?null:await victoryMarchState(game);
    const activations=(march?.activations??[]).map(({part,ply,origin})=>({
      ply:ply+1,component:componentName(game.store.templates[part[1]].source),source:game.store.templates[part[1]].source,componentOrigin:[part[2],part[3]],queenOrigin:origin
    }));
    return {prefix,critical,activationPly,activations,moves,outcome,detail,...(invariantFailure?{invariantFailure}:{}),
      ...(resume?{resumedAfter:resume.ply,prefixFingerprint:resume.record.fingerprint}:{})};
  } finally {
    strategy.dispose();
    while(game.history.length>prefix)game.undo();
    playback.sync();
  }
}

async function scan(fixture,inventory,{discover,candidates=[],onlyPrefix=null,start=0,end=1000,stopAtActivation=false,style="king",fingerprint="",everyPrefix=false,resumes}) {
  const game=new SparseGame(fixture.store),playback=await MachinePlayback.attach(game);
  const definitionSha256=fourStateDefinitionHash(fixture.definition);
  playback.whiteIterations=2;
  const mainline=[],attempts=[],games=[];
  const settled=new Set();
  let blackTurns=0;
  while(!playback.complete&&game.history.length<650){
    const prefix=game.history.length;
    if(game.turn==="B"){
      blackTurns++;
      const rows=discover?[]:candidates.filter(c=>c.prefix===prefix&&(everyPrefix||!settled.has(c.areaId)));
      if(prefix>=start&&prefix<=end&&(onlyPrefix===null||prefix===onlyPrefix)&&(discover||rows.length)){
        const cache=fixture.id+"-"+(stopAtActivation?"scout-":"case-")+prefix+(style==="king"?"":"-"+style)+".json";
        let result;
        if(!discover){
          try{const saved=await scratchRead(cache);if(saved.fingerprint===fingerprint&&saved.definitionSha256===definitionSha256)result=saved;}
          catch(error){if(error.code!=="ENOENT")throw error;}
        }
        result??=await runFourStateDeviation(game,playback,inventory,{discover,prefix,stopAtActivation,style,resume:resumes?.get(prefix)});
        attempts.push({prefix,critical:result.critical,outcome:result.outcome,detail:result.detail,...(discover?{moves:result.moves}:{})});
        if(discover){
          if(result.critical)console.log(fixture.id,prefix,result.critical.areas.join(",")||"crossing",result.critical.origin);
        }else{
          const target=inventory.rows.find(row=>rows.some(r=>r.areaId===row.id));
          if(!target||!result.critical?.areas.includes(target.id))throw Error("Critical pawn ownership changed at "+prefix);
          const id=fixture.id+"-ply-"+prefix+(style==="king"?"":"-"+style);
          const title=componentName(target.source)+" ("+target.componentOrigin+") · "+target.interior;
          const outcome=result.outcome??"White response unavailable";
          games.push({...result,id,position:fixture.id,title,outcome,fingerprint,definitionSha256,style,detail:result.detail??(result.outcome==="White captured the king"?"White physically captured the Black king.":"The search reached its physical ply budget.")});
          const last=result.activations.at(-1);
          console.log(fixture.id,prefix,outcome,result.detail??"",result.moves.length,
            last?last.source+"@"+last.componentOrigin+" queen "+last.queenOrigin:"before activation");
          await write(cache,games.at(-1));
          if(result.outcome==="White captured the king"&&!result.invariantFailure||stopAtActivation)
            for(const row of rows)settled.add(row.areaId);
        }
      }
    }
    const step=await playback.next(null,playback.needsInput?7:null);
    if(!step.ok)throw Error("Invalid four-state main line at "+prefix+": "+step.message);
    mainline.push(record(game,"Main line"));
  }
  if(!game.outcome||game.outcome.winner!=="W")throw Error("Main line did not finish.");
  return {position:{definition:fixture.definition,mainline},attempts,games,blackTurns};
}

const scratch=new URL(".tmp/four-state-interiors/",root);
const write=async(name,data)=>writeFile(new URL(name,scratch),JSON.stringify(data)+"\n");
const scratchRead=async name=>JSON.parse(await readFile(new URL(name,scratch),"utf8"));

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const args=process.argv.slice(2),mode=args[0]??"discover";
  const fingerprint=await collectionFingerprint();
  const style=args.includes("--register-raid")?"register":args.includes("--bishop-waits")?"bishop":"king";
  const clocks=args.includes("--clocked")?[true]:args.includes("--unclocked")?[false]:[false,true];
  const prefixArg=args.find(a=>a.startsWith("--prefix="));
  const positionRange=args.find(a=>a.startsWith("--range="))?.slice(8).split("-").map(Number);
  await mkdir(scratch,{recursive:true});
  for(const clocked of clocks){
    const spec=await fourStateBoard(clocked),inv=fourStateInteriors(spec);
    const scanFile=spec.id+"-scan.json";
    console.log(spec.id,inv.rows.length+" original interiors");
    if(mode==="discover"){
      const ran=await scan(spec,inv,{discover:true,...(positionRange?{start:positionRange[0],end:positionRange[1]}:{})});
      await write(positionRange?spec.id+"-scan-"+positionRange.join("-")+".json":scanFile,{...ran,fingerprint});
    }else if(mode==="clock-routes"||mode==="clock-releases"){
      const published=await read("src/data/march-four-interiors.json"),digest=published.runtime.fullEvidenceSha256;
      const bytes=await readFile(new URL("audit-results/victory-march/four-interiors-"+digest+".json",root));
      if(createHash("sha256").update(bytes).digest("hex")!==digest)throw Error("The full four-state archive has changed.");
      const old=JSON.parse(bytes),resumes=new Map(),originals=[];
      if(fourStateDefinitionHash(old.scanSets[spec.id].position.definition)!==fourStateDefinitionHash(spec.definition))
        throw Error("The archived scan and published replay use different machine definitions for "+spec.id+".");
      for(const g of old.gameSets[spec.id]){
        if(g.style!==style||positionRange&&(g.prefix<positionRange[0]||g.prefix>positionRange[1]))continue;
        const ply=mode==="clock-releases"?awayClockReleaseStart(spec.store,g):clockRouteStart(spec.store,old.scanSets[spec.id].position,g);
        if(ply===null)continue;
        originals.push(g);resumes.set(g.prefix,{record:g,ply});
      }
      if(!originals.length)continue;
      const candidates=originals.map(g=>({prefix:g.prefix,areaId:g.critical.areas[0]}));
      const ran=await scan(spec,inv,{discover:false,candidates,style,fingerprint,everyPrefix:true,resumes});
      if(ran.games.length!==originals.length)throw Error("An original clock-route probe is missing.");
      await write(spec.id+"-"+mode+"-"+style+(positionRange?"-"+positionRange.join("-"):"")+".json",{...ran,fingerprint});
    }else if(mode==="repeat"){
      // Use the published schedule only to select turns and Black policies.
      // Replay the main line and both sides of every case on the current board.
      const collection=await read("src/data/march-four-interiors.json"),seeds=await read("src/data/march-four-seeds.json");
      const prefixes=new Set(collection.games.filter(g=>g.position===spec.id&&(g.style??"king")===style).map(g=>g.prefix));
      for(const [prefix] of seeds.positions[spec.id]?.[style]??[])prefixes.add(prefix);
      const [index,count]=(args.find(a=>a.startsWith("--shard="))?.slice(8)??"0/1").split("/").map(Number);
      if(!Number.isInteger(index)||!Number.isInteger(count)||index<0||index>=count)throw Error("Expected a shard such as --shard=0/4.");
      const selected=[...prefixes].sort((a,b)=>a-b).filter((prefix,n)=>n%count===index&&
        (!positionRange||prefix>=positionRange[0]&&prefix<=positionRange[1]));
      const scanned=await scratchRead(scanFile);
      if(fourStateDefinitionHash(scanned.position.definition)!==fourStateDefinitionHash(spec.definition))
        throw Error("Run discover on the current board first.");
      const candidates=selected.flatMap(prefix=>{
        const areas=scanned.attempts.find(t=>t.prefix===prefix)?.critical?.areas;
        if(!areas?.length)throw Error("No critical pawn on the current board at "+spec.id+" prefix "+prefix);
        return areas.map(areaId=>({prefix,areaId}));
      });
      await scan(spec,inv,{discover:false,candidates,style,fingerprint,everyPrefix:true});
    }else if(mode==="games"||mode==="scout"){
      const scanned=await scratchRead(scanFile);
      if(JSON.stringify(scanned.position.definition)!==JSON.stringify(spec.definition))
        throw Error("This discovery scan used another machine definition. Run discover for "+spec.id+".");
      const all=scanned.attempts.filter(a=>a.critical?.areas.length);
      const candidates=inv.rows.flatMap(row=>{
        const hits=all.filter(a=>a.critical.areas.includes(row.id));
        if(!hits.length||positionRange&&(hits[0].prefix<positionRange[0]||hits[0].prefix>positionRange[1]))return [];
        const selected=args.includes("--retry")||prefixArg?hits:hits.slice(0,1);
        return selected.map(hit=>({areaId:row.id,prefix:hit.prefix}));
      });
      const ran=await scan(spec,inv,{discover:false,candidates,onlyPrefix:prefixArg?Number(prefixArg.slice(9)):null,
        stopAtActivation:mode==="scout",style,fingerprint});
      const suffix=(prefixArg?"-"+prefixArg.slice(9):positionRange?"-"+positionRange.join("-"):"")
        +(args.includes("--retry")?"-retry":"")+(style==="king"?"":"-"+style);
      await write(spec.id+"-"+mode+suffix+".json",{...ran,fingerprint});
    }else throw Error("Expected discover, games, scout, repeat, clock-routes or clock-releases.");
  }
}
