import {SparseGame} from "../../../chess/game.js";
import {PositionStore} from "../../../chess/position-store.js";
import {WhiteStrategy} from "../../../strategy/white/white-strategy.js";
import {componentName} from "../../../ui/component-names.js";
import {marchGameResult} from "../march-game-result.js";

const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];

export async function restoreReleasePrefix(built,{marker,removed,dynamic,prefix}){
  const manifest={...built.manifest,markers:{...built.manifest.markers,whiteQueenStart:marker}};
  const store=new PositionStore(manifest,built.templates,"",built.chunks),game=new SparseGame(store);
  game.restore({removed:new Set(removed),dynamic:new Map(dynamic),turn:"W",halfmoves:0,outcome:null});
  for(const [x,y,u,v,side,clock] of prefix){
    game.turn=side;game.halfmoves=clock;
    if(!(await game.move([x,y],[u,v])).ok)throw Error("Could not replay the physical release prefix.");
  }
  if(game.history.at(-1)?.piece!=="queensW")throw Error("The selected setup does not end at a queen activation.");
  return game;
}

export async function replayFirstExit(built,seed,limit){
  const {row}=seed,game=await restoreReleasePrefix(built,seed),store=game.store;
  const origin=game.history.at(-1),moves=[],positions=[origin.before],king=store.manifest.kings.black[0];
  function save(role,reason,proposal){
    const {from,to,piece,captured}=game.history.at(-1);
    moves.push({from,to,piece,...(captured?{captured}:{}),halfmoveClock:game.halfmoves,role,reason,
      ...(proposal?.marchStage?{stage:proposal.marchStage}:{}),...(proposal?.marchGate?{marchGate:proposal.marchGate}:{})});
    positions.push(game.snapshot());
  }
  save("Native queen activation","The first physical move of an original wall queen.");
  const strategy=new WhiteStrategy(store);
  try{
    for(let white=1;white<=(row.white??limit);white++){
      const other=[king[0],king[1]-1],out=await game.pieceAt(...king)==="kingsB";
      if(!(await game.move(out?king:other,out?other:king)).ok)throw Error("The remote Black king could not shuttle.");
      save("HALT king","The remote Black king makes the fixture's physical waiting move.");
      if(game.outcome)break;
      const reply=await strategy.propose(game);
      if(!reply.ok){if(row.white)throw Error("The current responder stopped before the published departure. "+reply.reason);break;}
      if(!(await strategy.play(game,reply)).ok)throw Error("The prescribed White move could not be played.");
      save(reply.role,reply.reason,reply);
      if(game.outcome)break;
    }
  }finally{strategy.dispose();}
  const last=moves.at(-1);
  if(row.white&&(!same(row.from,last.from)||!same(row.to,last.to)||
    (game.outcome?row.outcome!==marchGameResult(game):row.outcome==="White captured the king")))
    throw Error("The live end position differs from the published first-departure result.");
  const activations=[{ply:1,component:componentName(row.source),componentOrigin:row.origin}];
  return {moves,positions,activations,target:row.to??null,targetLabel:row.outcome==="White captured the king"?"Captured king":"First departure"};
}
