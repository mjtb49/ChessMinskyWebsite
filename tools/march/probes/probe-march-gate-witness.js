import {createHash} from "node:crypto";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {PositionStore} from "../../../src/chess/position-store.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {gateWitnessArrival,gateWitnessTarget} from "../../../src/review/march/captures/march-gate-witness.js";
import {marchMoveAllowed} from "../../../src/march/victory-march.js";
import {marchConfinementViolation} from "../../../src/march/victory-march-confinement.js";
import {activateMarchWall} from "../../../src/march/routes/victory-march-route.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {componentName} from "../../../src/ui/component-names.js";

const root=new URL("../../../",import.meta.url),data=async p=>JSON.parse(await readFile(new URL("src/data/"+p,root)));
const dir="positions/small-dec/",manifest=await data(dir+"manifest.json"),{templates}=await data("templates.json");
const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks).map(async([k,v])=>[k,await data(dir+v.file)])));
const store=new PositionStore(manifest,templates,"",chunks),{game,pair,part,roof}=await gateWitnessArrival(store);
const policy=new WhiteStrategy(store),rules=await policy.worldInvariants(),moves=[];
const wait=[[16,40],[12,36]],same=(a,b)=>a.join()===b.join();
const record={id:"small-dec-gate-interception",position:"small-dec",title:"Small JZDEC gate pawn captures a visiting queen",prefix:0,
  conditional:"Two released middle-wall queens start above the JZDEC bottom wall on (29, −1314) and (29, −1313). The stock machine supplies every other piece. Playback starts with this arrival."};
let attacked=false,retaken=false,detail,outcome;
for(let i=0;i<300 && !game.outcome;i++){
  let role,reason,stage;
  if(game.turn==="W"){
    const state=await victoryMarchState(game);
    if(!state?.part){
      const choice=await activateMarchWall(game,part,roof,pair,{accept:(move,context)=>marchMoveAllowed(game,move,state,{...context,invariants:rules})});
      if(!choice?.ok){detail="The initial receiving wall could not be opened.";break;}
      const {from,to}=choice.move,result=await game.move(from,to);if(!result.ok)throw Error(result.message);
      for(let n=0;n<pair.length;n++)if(same(pair[n],from))pair[n]=to;
      role="victory-march";reason=choice.reason;stage=choice.stage;
    }else{
      const reply=await policy.propose(game);
      if(!reply.ok){detail=reply.reason;break;}
      const result=await policy.play(game,reply);if(!result.ok)throw Error(result.message);
      role=reply.role;reason=reply.reason;stage=reply.marchStage;
      if(attacked && reply.captured==="pawnsB" && same(reply.to,gateWitnessTarget))retaken=true;
      if(result.marchMilestone){record.milestone=result.marchMilestone;outcome="Bishop-lock pawn captured";}
    }
  }else{
    const last=game.history.at(-1);
    let from,to;
    if(!attacked && last.piece==="queensW" && last.captured==="pawnsB" && same(last.to,gateWitnessTarget)){
      from=[50,-1355];to=gateWitnessTarget;role="Gate interception";reason="The gate pawn captures the visiting queen on the entrance-adjacent pawn's square.";attacked=true;
    }else{
      const n=await game.pieceAt(...wait[0])==="bishopsB"?0:1;
      from=wait[n];to=wait[1-n];role="Gate bishop";reason="The gate bishop makes a physical waiting move.";
    }
    const result=await game.move(from,to);if(!result.ok)throw Error(result.message);
  }
  const m=game.history.at(-1),violation=await marchConfinementViolation(game,[m.from,m.to],game.history,()=>true);
  if(violation)throw Error("Original actor confinement failed at ply "+(i+1)+": "+JSON.stringify(violation));
  moves.push({from:m.from,to:m.to,piece:m.piece,...(m.captured?{captured:m.captured}:{}),halfmoveClock:game.halfmoves,role,reason,...(stage?{stage}:{})});
  if(outcome)break;
}
policy.dispose();
const march=await victoryMarchState(game);
Object.assign(record,{moves,activations:(march?.activations??[]).map(({part:[,i,x,y],ply,origin})=>({component:componentName(templates[i].source),
  source:templates[i].source,componentOrigin:[x,y],ply:ply+1,queenOrigin:origin})),activationPly:march?.activations[0].ply+1,
  outcome:outcome??"White response unavailable",detail:detail??(outcome?"White captured the first original bishop-lock pawn.":"The conditional probe reached its 300-ply limit.")});
console.log({attacked,retaken,plies:moves.length,outcome:record.outcome,detail:record.detail});
const publish=process.argv.includes("--publish"),file=new URL(publish?"src/data/march-gate-witness.json":".tmp/march-gate-witness.json",root);
await mkdir(new URL(".",file),{recursive:true});
if(publish){
  if(!attacked || !retaken)throw Error("The required pawn interception and White recapture were not reached.");
  const old=await readFile(file).catch(e=>{if(e.code!=="ENOENT")throw e;});
  if(old){
    const archive=new URL("audit-results/victory-march/",root);
    await mkdir(archive,{recursive:true});await writeFile(new URL(createHash("sha256").update(old).digest("hex")+".json",archive),old);
  }
}
await writeFile(file,JSON.stringify(record)+"\n");
