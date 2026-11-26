import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {componentName} from "../../../src/ui/component-names.js";
import {readMarchReplay} from "../../../src/review/march/victory-march-review.js";

const root=new URL("../../../",import.meta.url),json=async name=>JSON.parse(await readFile(new URL("src/data/"+name,root)));
const dir="positions/small-dec/",manifest=await json(dir+"manifest.json"),{templates}=await json("templates.json");
const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks).map(async([key,c])=>[key,await json(dir+c.file)])));
const store=new PositionStore(manifest,templates,"",chunks),game=new SparseGame(store),playback=await MachinePlayback.attach(game);
const policy=new WhiteStrategy(store),mainline=[],moves=[],prefix=13,target=[139,-1356],defender=[138,-1355];
const same=(p,q)=>p&&q&&p[0]===q[0]&&p[1]===q[1];
function save(role,proposal){
  const {from,to,piece,captured}=game.history.at(-1);
  return {from,to,piece,...(captured?{captured}:{}),halfmoveClock:game.halfmoves,role,
    ...(proposal?.marchStage?{stage:proposal.marchStage}:{}),...(proposal?.marchGate?{marchGate:proposal.marchGate}:{})};
}
let milestone,intercepted=false,retaken=false;
try{
  for(let i=0;i<prefix;i++){assert.ok((await playback.next()).ok);mainline.push(save("Main line"));}
  for(let n=0;n<500&&!milestone;n++){
    if(game.turn==="W"){
      const reply=await policy.propose(game,{playback});assert.ok(reply.ok,reply.reason);
      const result=await policy.play(game,reply);assert.ok(result.ok,result.message);
      assert.ok(!reply.priorInvariantFailure,reply.priorInvariantFailure?.reason);
      if(intercepted&&same(reply.to,target)&&reply.captured==="pawnsB")retaken=true;
      milestone=result.marchMilestone;moves.push(save(reply.role,reply));
    }else{
      let from,to,role;
      if(n===0){
        from=[23,70];to=[22,69];role="Black deviation";
        assert.ok(!playback.choices.some(action=>same(action.from,from)&&same(action.to,to)));
      }else if(!intercepted&&same(game.history.at(-1).to,target)&&game.history.at(-1).captured==="pawnsB"){
        from=defender;to=target;role="Gate interception";intercepted=true;
      }else{
        const home=[16,40],away=[12,36],out=await game.pieceAt(...home)==="bishopsB";
        [from,to]=out?[home,away]:[away,home];role="Gate bishop";
      }
      const result=await game.move(from,to);assert.ok(result.ok,result.message);moves.push(save(role));
    }
  }
}finally{policy.dispose();}
assert.ok(milestone&&intercepted&&retaken,"Missing the defended gate exchange or physical lock capture.");
const {activations}=await victoryMarchState(game);
const record={id:"stock-jzdec-from-start",title:"Small JZDEC from the starting board · defended gate on file 139",position:"small-dec",
  prefix,moves,activationPly:activations[0].ply+1,activations:activations.map(({part,ply,origin})=>({ply:ply+1,
    source:templates[part[1]].source,component:componentName(templates[part[1]].source),componentOrigin:part.slice(2,4),queenOrigin:origin})),
  outcome:"Bishop-lock pawn captured",milestone,detail:"Black captures the visitor on (139, −1356). White recaptures and reaches the first original bishop-lock pawn."};
await readMarchReplay(store,{mainline},record);
const dest=new URL(process.argv.includes("--publish")?"src/data/march-stock-gate.json":".tmp/march-stock-gate.json",root);
const old=await readFile(dest).catch(e=>{if(e.code!=="ENOENT")throw e;});
if(old&&process.argv.includes("--publish")){
  const archive=new URL("audit-results/victory-march/",root);await mkdir(archive,{recursive:true});
  await writeFile(new URL(createHash("sha256").update(old).digest("hex")+".json",archive),old);
}
await writeFile(dest,JSON.stringify({mainline,record})+"\n");
console.log("Physical defended gate and lock capture on ply "+milestone.ply+".");
