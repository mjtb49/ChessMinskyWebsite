import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir, writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {marchExchangeState} from "../../../src/march/victory-march.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {proposeDeviatorWait} from "../../../src/playback/deviator-wait.js";
import {captureBranchBoard} from "../../../src/review/march/captures/march-capture-branch.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {choicesAfterWhite} from "../fixtures/march-counterplay.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {checkRoot, loadGames, replayGame} from "./probe-march-counterplay.js";

export const reunionGames=[
  {id:"black-pipe-side",start:135,from:[158,-1038],to:[159,-1037]},
  {id:"jz-pipe-side",start:235,from:[132,-1477],to:[133,-1476]},
];

// Fork on Black's turn immediately after a second register exchange has
// separated the active pair while an earlier solo recapturer is still alive.
export async function playToReunion(game,strategy,{from,to}){
  const attack=await game.move(from,to);
  assert.ok(attack.ok,attack.message);
  assert.equal(game.history.at(-1).captured,"pawnsW");
  for(let turn=0;turn<40;turn++){
    const reply=await strategy.propose(game);
    assert.ok(reply.ok,reply.reason);
    assert.ok(!reply.priorInvariantFailure,reply.priorInvariantFailure?.reason);
    assert.ok((await strategy.play(game,reply)).ok);
    if(reply.captured==="queensB"){
      const exchange=await marchExchangeState(game,await victoryMarchState(game));
      if(exchange.separatedPairs.length>1 && exchange.separatedPairs.some(pair=>
        pair.some(at=>exchange.survivors.has(at.join()))))return;
    }
    const wait=await proposeDeviatorWait(game);
    assert.ok(wait.ok,wait.reason);
    assert.ok((await game.move(wait.from,wait.to)).ok);
  }
  assert.fail("The two register exchanges did not occur");
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const ids=process.argv.slice(2);
  if(ids.some(id=>!reunionGames.some(seed=>seed.id===id)))throw Error("Unknown reunion game");
  const settings={depth:2,tail:180,scope:"contact",radius:5,offers:"travellers",width:1,checkBlackKingCapture:true};
  const {library,inputs}=await loadGames(),runtime=await physicalProbeFingerprint(import.meta.url);
  const directory=new URL("../../../audit-results/victory-march/escort-reunions/",import.meta.url);
  await mkdir(directory,{recursive:true});
  for(const seed of reunionGames.filter(s=>!ids.length||ids.includes(s.id))){
    const {game:base,seedSha256}=await replayGame(seed.id,library);
    const game=captureBranchBoard(base,seed.start),strategy=new WhiteStrategy(game.store);
    try{
      await playToReunion(game,strategy,seed);
      const prefix=game.history.slice(seed.start).map(({from,to,piece,captured})=>({from,to,piece,captured}));
      const report=await checkRoot(game,game.history,game.history.length,settings,strategy,
        (board,reference,options,leg,wait,trace)=>choicesAfterWhite(board,reference,
          {...options,width:trace.length?options.width:Infinity},leg,wait));
      assert.equal(await physicalProbeFingerprint(import.meta.url),runtime,"Probe runtime changed");
      const result=JSON.stringify({...seed,prefix,settings,inputs,seedSha256,runtime,node:process.version,report});
      const digest=createHash("sha256").update(result).digest("hex");
      await writeFile(new URL(seed.id+"-"+digest+".json",directory),result);
      console.log(seed.id,report.start,report.outcomes,report.actualBlackPlies,digest);
      if(Object.keys(report.outcomes).some(key=>key!=="White king capture"))process.exitCode=1;
    }finally{strategy.dispose();}
  }
}
