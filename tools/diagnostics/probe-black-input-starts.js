import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import {findBlackKingCapture} from "../../src/chess/king-squares.js";
import {SparseGame} from "../../src/chess/game.js";
import {gameMachineSnapshot} from "../../src/playback/abstract-machine.js";
import {MachinePlayback} from "../../src/playback/machine-line.js";
import {ProgrammedPlay} from "../../src/playback/programmed-play.js";
import {WhiteStrategy} from "../../src/strategy/white/white-strategy.js";
import {presetStore} from "../../test/helpers/march-replay.js";
import {localCandidates,registerCandidates} from "../march/fixtures/march-counterplay.js";
import {physicalProbeFingerprint} from "../march/fixtures/march-physical-fingerprint.js";

// Reach the first physical BLACK input block from the stock position. Only
// the original state queen and the actual chapter can establish the root.
const args=process.argv.slice(2),atPrompt=args.includes("--prompt");
const lockHistory=args.includes("--lock-history");
const [id,maxText="250000"]=args.filter(arg=>arg!=="--prompt"&&arg!=="--lock-history"),limit=Number(maxText);
assert.ok(id && Number.isSafeInteger(limit) && limit>0,"Provide a stock preset and optional positive main-line ply bound");
const runtime=await physicalProbeFingerprint(import.meta.url),store=await presetStore(id),game=new SparseGame(store);
const source="state_blocks/black_input_gate.txt";
const blocks=store.manifest.overview.components.filter(row=>store.templates[row[0]].source===source);
assert.ok(blocks.length,"The preset has no BLACK input block");
const playback=await MachinePlayback.attach(game,{requireWhiteInput:true,lockHistory});
let block,queen,chapter;
while(game.history.length<limit && !game.outcome){
  chapter=playback.chapters.at(-1)?.context;
  if(game.turn==="B" && chapter?.phase==="instruction" && store.manifest.states[chapter.state]?.[6][0]==="readblack"){
    queen=gameMachineSnapshot(game).positions[0];
    block=blocks.find(([t,x,y])=>queen[0]>=x&&queen[1]>=y&&queen[0]<x+store.templates[t].width&&queen[1]<y+store.templates[t].height);
    if(block && (!atPrompt || playback.needsInput))break;
    block=null;
  }
  if(playback.needsWhiteInput)assert.ok(playback.confirmWhiteInput(1).ok);
  const step=await playback.next(null,playback.needsInput?{value:17,squareOffset:3}:null);
  assert.ok(step.ok,step.message);
}
assert.ok(block,"No reachable BLACK input within the specified main-line bound");
assert.equal(await game.pieceAt(...queen),"queensW");
const prefix=game.history.map(m=>[m.from,m.to,m.piece,m.captured]),ply=prefix.length;
const initial=game.snapshot(),recorded=playback.choices.map(m=>[m.from,m.to]);
const key=(from,to)=>from+">"+to;
const locals=await localCandidates(game,[[null,...block]]);
const registers=await registerCandidates(game,[queen],2,null,[]);
const white=new WhiteStrategy(store);
const controls=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback,whiteFor:()=>white,
  blackFor:()=>{throw Error("White departed from its programmed reply");}});
const cases=[];
try {
  for(const move of [...locals,...registers]){
    if(recorded.some(([from,to])=>key(from,to)===key(move.from,move.to)))continue;
    const result=await game.move(move.from,move.to);
    assert.ok(result.ok,result.message);
    await playback.prepare();
    assert.equal(playback.deviation?.index,ply);
    controls.invalidate();
    const start=performance.now(),reply=await controls.refresh();
    const row={move,elapsedMs:performance.now()-start};
    cases.push(row);
    if(reply.ok){
      const step=await controls.move();
      assert.ok(step.ok,step.message);
      const played=game.history.at(-1);
      row.reply={from:played.from,to:played.to,piece:played.piece,captured:played.captured,role:reply.role,clock:game.halfmoves};
      if(game.outcome)row.outcome=game.outcome;
      else{
        const checked=await (await white.worldInvariants()).inspect(game);
        if(!checked.ok)row.issue=checked.reason;
        const win=await findBlackKingCapture(game);
        if(win)row.blackWin={from:win.from,to:win.to};
      }
    }else row.issue=reply.reason;
    while(game.history.length>ply)assert.ok(playback.previous());
    await playback.prepare();controls.invalidate();
    assert.deepEqual(game.snapshot(),initial);
    assert.equal(playback.paused,null);
  }
}finally{white.dispose();}
const failed=cases.filter(row=>row.issue||row.blackWin);
const body=JSON.stringify({node:process.version,runtime,id,limit,atPrompt,...(lockHistory&&{lockHistory}),source,queen,block,chapter,ply,recorded,prefix,
  localCount:locals.length,registerCount:registers.length,cases});
const hash=createHash("sha256").update(body).digest("hex");
const dir=new URL("../../audit-results/victory-march/black-input-starts/"+runtime+"/",import.meta.url);
await mkdir(dir,{recursive:true});
await writeFile(new URL(id+"-"+hash+".json",dir),body);
console.log(id,ply,locals.length,registers.length,cases.length,failed.length,hash);
if(failed.length)process.exitCode=1;
