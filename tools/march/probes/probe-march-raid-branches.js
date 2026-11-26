import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {componentName} from "../../../src/ui/component-names.js";
import {expandMarchRaidBranches,packMarchRaids,unpackMarchRaids} from "../../../src/review/march/captures/march-raid-replays.js";
import {readMarchGameSource} from "../fixtures/march-game-source.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";

const root=new URL("../../../",import.meta.url),read=path=>readFile(new URL(path,root));
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const input=await readMarchGameSource(new URL("src/data/victory-march-games.json",root)),data=JSON.parse(input);
const catalog=JSON.parse(await read("src/data/builder-pieces.json")),stores=new Map(),maxPlies=260;
const args=process.argv.slice(2);
if(args.length>1 || args.some(a=>!["--publish","--expand"].includes(a)))throw Error("Use [--publish | --expand].");
if(args.includes("--expand")){
  const raids=JSON.parse(await read("src/data/march-raid-branches.json"));
  if(raids.sourceSha256!==hash(input))throw Error("Raid branches do not match the standard collection.");
  const expanded=expandMarchRaidBranches(data,raids),file=new URL(".tmp/victory-march-raid-games.json",root);
  await mkdir(new URL(".",file),{recursive:true});await writeFile(file,JSON.stringify(expanded)+"\n");
  console.log(".tmp/victory-march-raid-games.json");process.exit(0);
}

async function branch(record){
  const position=data.positions[record.position];
  let store=stores.get(record.position);
  if(!store){
    const built=await createCustomPosition(position.definition,"victory-march-probe",catalog);
    store=new PositionStore(built.manifest,built.templates,"",built.chunks);
    stores.set(record.position,store);
  }
  const game=new SparseGame(store),policy=new WhiteStrategy(store);
  const startPly=record.activations.find(a=>a.source.endsWith("_state_bottom.txt")).ply;
  const prefix=[...position.mainline.slice(0,record.prefix),...record.moves].slice(0,startPly);
  for(const [i,m] of prefix.entries()){
    const result=await game.move(m.from,m.to);
    if(!result.ok || game.history.at(-1).piece!==m.piece || game.halfmoves!==m.halfmoveClock)
      throw Error(`Invalid ${record.id} prefix at ply ${i+1}.`);
  }
  const [id,x,y]=store.manifest.overview.components.find(([i])=>store.templates[i].source.endsWith("wall_bottom_left_corner.txt"));
  const floor=store.templates[id].pieces.filter(([,v,p])=>v===1 && p==="pawnsW");
  const target=[x+Math.min(...floor.map(([u])=>u)),y+1];
  const shuttle=record.moves.find(m=>["Gate bishop","HALT king"].includes(m.role)&&!m.captured);
  async function legal(piece,from,to){
    const occupant=await game.pieceAt(...to);
    return await game.pieceAt(...from)===piece && occupant?.at(-1)!==piece.at(-1) &&
      game.validatePattern(piece,from,to,occupant);
  }
  const moves=[];let raided=false,outcome,detail;
  try{
    for(let i=0;i<maxPlies&&!game.outcome;i++){
      let role,reason;
      if(game.turn==="W"){
        const reply=await policy.propose(game);
        if(!reply.ok){outcome="White response unavailable";detail=reply.reason;break;}
        const result=await policy.play(game,reply);
        if(!result.ok)throw Error(result.message);
        role=reply.role;reason=reply.reason;
      }else{
        const registers=machineSnapshot(store.manifest,game.history).positions.slice(1).filter(Boolean);
        let choice;
        if(!raided && await game.pieceAt(...target)==="pawnsW"){
          for(const from of registers)if(await legal("queensB",from,target)){
            choice=[from,target];role="Register raid";reason="Capture the outer pawn of the bottom-left corner.";raided=true;break;
          }
          if(!choice)for(const from of registers){
            const to=[from[0],target[1]];
            if(await legal("queensB",from,to)){
              choice=[from,to];role="Register deployment";reason="Take a station on the rank of the bottom-left corner pawn.";break;
            }
          }
        }
        const last=game.history.at(-1);
        if(!choice && last.piece==="queensW")for(const from of registers)if(await legal("queensB",from,last.to)){
          choice=[from,last.to];role="Register interception";reason="Capture the White queen on an open ray.";break;
        }
        if(!choice && shuttle)for(const [from,to] of [[shuttle.from,shuttle.to],[shuttle.to,shuttle.from]]){
          if(!await game.pieceAt(...to) && await legal(shuttle.piece,from,to)){
            choice=[from,to];role=shuttle.role;reason=shuttle.reason;break;
          }
        }
        if(!choice){outcome="Black probe exhausted";detail="The physical raid and its waiting replies are unavailable.";break;}
        const result=await game.move(...choice);
        if(!result.ok)throw Error(result.message);
      }
      const {piece,from,to,captured}=game.history.at(-1);
      moves.push({piece,from,to,...(captured?{captured}:{}),role,reason,halfmoveClock:game.halfmoves});
    }
    if(game.outcome){
      outcome=game.outcome.reason==="king-capture"?(game.outcome.winner==="W"?"White captured the king":"Black captured the king"):"Fifty-move draw";
      detail=game.outcome.reason==="king-capture"?"The king was physically captured.":"The clock reached 100 halfmoves.";
    }
    const {activations}=await victoryMarchState(game);
    return {id:record.id+"-corner-raid",base:record.id,startPly,title:record.title+" (bottom-corner raid)",
      outcome:outcome??"Ply budget reached",detail:detail??`The branch reached ${maxPlies} continuation plies.`,
      raided,moves,activations:activations.map(({part,ply,origin})=>({component:componentName(store.templates[part[1]].source),
        source:store.templates[part[1]].source,componentOrigin:part.slice(2,4),ply:ply+1,queenOrigin:origin}))};
  }finally{policy.dispose();}
}
const branches=[],responderSha256=await physicalProbeFingerprint(import.meta.url);
const starts=new Set(["jz-bypass","black-input-bypass","jz-pipe-side","number-9-register",
  "collatz-13-exterior","collatz-20-jz-entry","collatz-20-jz-branch"]);
for(const record of data.games.filter(g=>starts.has(g.id) && g.activations.some(a=>a.source.endsWith("_state_bottom.txt")))){
  const result=await branch(record);
  branches.push(result);console.log(record.id,result.outcome,result.moves.length);
}
if(responderSha256!==await physicalProbeFingerprint(import.meta.url))throw Error("The physical responder changed during the corner raids.");
const report={version:1,sourceSha256:hash(input),maxPlies,runtime:{node:process.versions.node,responderSha256,
  strategySha256:data.runtime.sha256,probeSha256:hash(await readFile(new URL(import.meta.url)))},branches};
const publish=args.includes("--publish"),file=new URL(publish?"src/data/march-raid-branches.json":".tmp/march-raid-branches.json",root);
await mkdir(new URL(".",file),{recursive:true});
if(publish){
  const old=await readFile(file).catch(e=>{if(e.code!=="ENOENT")throw e;});
  const archive=new URL("audit-results/victory-march/",root);
  await mkdir(archive,{recursive:true});
  if(old)await writeFile(new URL(hash(old)+".json",archive),old);
  const full=JSON.stringify(report)+"\n";await writeFile(new URL(hash(full)+".json",archive),full);
}
const packed=packMarchRaids(report);
if(JSON.stringify(unpackMarchRaids(packed))!==JSON.stringify(report))throw Error("The raid moves changed during publication.");
await writeFile(file,JSON.stringify(packed)+"\n");
