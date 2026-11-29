import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {SparseGame} from "../../src/chess/game.js";
import {PositionStore} from "../../src/chess/position-store.js";
import {victoryMarchState} from "../../src/march/victory-march-state.js";
import {MachinePlayback} from "../../src/playback/machine-line.js";
import {WhiteStrategy} from "../../src/strategy/white/white-strategy.js";
import {createCustomPosition} from "../../src/viewer/custom-position.js";
import {physicalProbeFingerprint} from "../march/fixtures/march-physical-fingerprint.js";

// Two isolated BLACK-input frontiers pause at the same input prompt. Recreate
// the opening with its physical register and let White choose every response.
const root=new URL("../../",import.meta.url),runtime=await physicalProbeFingerprint(import.meta.url);
const material=JSON.parse(await readFile(new URL("src/data/builder-pieces.json",root)));
const position=await createCustomPosition({name:"BLACK input then HALT",start:"B",
  states:[{name:"B",instruction:["readblack",["H"]]},{name:"H",instruction:["halt"]}],
  registers:[["0",0],["1",0],["2",0]],defaultInputRegister:"0",fiftyMoveRule:true},"release-frontier",material);
const game=new SparseGame(new PositionStore(position.manifest,position.templates,"",position.chunks));
const playback=await MachinePlayback.attach(game),white=new WhiteStrategy(game.store);
const source="state_blocks/black_input_gate.txt";
const [,x,y]=position.manifest.overview.components.find(([i])=>position.templates[i].source===source);
const world=([file,rank])=>[file+x,rank+y];
const checks=await white.worldInvariants(),king=position.manifest.kings.black[0],shuttle=[king[0],king[1]-1];
let deviationPly=null;
try{
  while(game.history.length<400&&!game.outcome){
    if(deviationPly===null){
      await playback.prepare();
      if(!playback.needsInput){
        const result=await playback.next();
        assert.ok(result.ok,result.message);
        continue;
      }
      assert.equal(playback.active.instance.line.id,"black-input-traversal");
      const result=await game.move(world([23,33]),world([27,29]));
      assert.ok(result.ok,result.message);
      deviationPly=game.history.length;
    }else if(game.turn==="W"){
      const move=await white.propose(game,{playback});
      assert.ok(move.ok,move.reason);
      const result=await white.play(game,move);
      assert.ok(result.ok,result.message);
      if(game.history.length===deviationPly+1){
        assert.deepEqual(move.to,world([35,48]));
        assert.equal(move.captured,"queensB");
      }
    }else{
      const atHome=await game.pieceAt(...king)==="kingsB";
      const result=await game.move(atHome?king:shuttle,atHome?shuttle:king);
      assert.ok(result.ok,result.message);
    }
    if(!game.outcome){
      const occupied=await checks.inspect(game);
      assert.ok(occupied.ok,occupied.reason);
    }
  }
  assert.equal(game.outcome?.winner,"W");
  assert.equal(game.outcome.reason,"king-capture");
  const march=await victoryMarchState(game),firstQueenPly=march.activations[0].ply+1;
  const moves=game.history.map(({from,to,piece,captured})=>({from,to,piece,captured}));
  const finalRuntime=await physicalProbeFingerprint(import.meta.url);
  assert.equal(finalRuntime,runtime);
  const bytes=JSON.stringify({node:process.version,runtime,source,deviationPly,firstQueenPly,plyLimit:400,outcome:game.outcome,moves});
  const hash=createHash("sha256").update(bytes).digest("hex"),dir=new URL("audit-results/pre-march-frontiers/",root);
  await mkdir(dir,{recursive:true});await writeFile(new URL(hash+".json",dir),bytes);
  console.log(source,deviationPly,firstQueenPly,moves.length,hash);
}finally{
  white.dispose();
}
