// Play every generated contact actor's alternative at a real main-line clock
// deadline. Keep the actual White reply and the board on which Black moves next.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,writeFile} from "node:fs/promises";
import {SparseGame} from "../../src/chess/game.js";
import {findBlackKingCapture} from "../../src/chess/king-squares.js";
import {MachinePlayback} from "../../src/playback/machine-line.js";
import {ProgrammedPlay} from "../../src/playback/programmed-play.js";
import {WhiteStrategy} from "../../src/strategy/white/white-strategy.js";
import {presetStore} from "../../test/helpers/march-replay.js";
import {choicesAfterWhite} from "../march/fixtures/march-counterplay.js";
import {physicalProbeFingerprint} from "../march/fixtures/march-physical-fingerprint.js";

const [id,...args]=process.argv.slice(2),plies=args.map(Number);
assert.ok(id && plies.length && plies.every((p,i)=>Number.isSafeInteger(p)&&p>0&&p%2===1&&(!i||p>plies[i-1])),
  "Pass a preset ID and increasing main-line Black-to-move ply numbers");
const runtime=await physicalProbeFingerprint(import.meta.url);
const store=await presetStore(id),game=new SparseGame(store),policy=new WhiteStrategy(store);
const playback=await MachinePlayback.attach(game,{requireWhiteInput:true});
const controls=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback,whiteFor:()=>policy,
  blackFor:()=>{throw Error("White departed from its programmed move");}});
const describe=move=>({from:move.from,to:move.to,piece:move.piece,captured:move.captured,role:move.role,stage:move.marchStage});
const roots=[];
try{
  const invariants=await policy.worldInvariants();
  for(const ply of plies){
    while(game.history.length<ply && !game.outcome){
      if(playback.needsWhiteInput)assert.ok(playback.confirmWhiteInput(2).ok);
      const step=await playback.next(null,playback.needsInput?{value:17,squareOffset:3}:null);
      assert.ok(step.ok,step.message);
    }
    assert.equal(game.history.length,ply);
    assert.ok(!game.outcome && game.halfmoves>=98 && game.turn==="B","Expected Black's clock-deadline turn");
    const root={ply,clock:game.halfmoves,chapter:playback.chapters.at(-1)?.context,
      prefix:game.history.map(describe),cases:[]};
    roots.push(root);
    const {eligible}=await choicesAfterWhite(game,null,{localOnly:true,width:Infinity,scope:"contact"});
    const initial=game.snapshot();
    for(const move of eligible){
      controls.invalidate();
      await controls.refresh();
      const black=await controls.move(move.from,move.to);
      assert.ok(black.ok,black.message);
      const row={move,clockAfterBlack:game.halfmoves,recorded:!playback.deviation};
      root.cases.push(row);
      if(!row.recorded){
        const checked=await invariants.inspect(game);
        if(!checked.ok)row.issue=checked.reason;
        if(!row.issue && !game.outcome){
          const reply=await controls.refresh();
          if(!reply.ok)row.issue=reply.reason;
          else{
            const played=await controls.move();
            assert.ok(played.ok,played.message);
            row.reply=describe({...reply,...game.history.at(-1)});
            row.clockAfterWhite=game.halfmoves;
            if(!game.outcome){
              const after=await invariants.inspect(game),win=await findBlackKingCapture(game);
              if(!after.ok)row.issue=after.reason;
              if(win){
                row.kingCapture=describe(win);
                assert.ok((await game.move(win.from,win.to)).ok && game.outcome?.winner==="B");
              }
            }
          }
        }
        row.outcome=game.outcome;
      }
      while(game.history.length>ply)assert.ok(playback.previous());
      await playback.prepare();
      assert.deepEqual(game.snapshot(),initial);
      assert.equal(playback.paused,null);
    }
  }
}finally{policy.dispose();}
assert.equal(await physicalProbeFingerprint(import.meta.url),runtime);
const directory=new URL("../../audit-results/victory-march/late-clock-gates/",import.meta.url);
await mkdir(directory,{recursive:true});
const body=JSON.stringify({id,node:process.version,runtime,roots});
const sha=createHash("sha256").update(body).digest("hex");
await writeFile(new URL(id+"-"+sha+".json",directory),body);
const rows=roots.flatMap(root=>root.cases),issues=rows.filter(r=>r.issue||r.outcome&&r.outcome.winner!=="W");
console.log(id,roots.map(r=>[r.ply,r.cases.length]),issues.length,"failed replies",sha);
if(issues.length)process.exitCode=1;
