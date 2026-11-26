import {localActors,clockBlackReply,clockKingWait,clockReplayActivations,localBlackReplies,seededClockDefense} from "./games/march-clock-branches.js";
import {SparseGame} from "../../chess/game.js";
import {WhiteStrategy} from "../../strategy/white/white-strategy.js";
import {chamberDefense} from "./games/march-halt-chamber-replays.js";

async function applyRecorded(game,m){
  const result=await game.move(m.from,m.to),actual=game.history.at(-1);
  if(!result.ok||actual.piece!==m.piece||actual.captured!==(m.captured??null)||game.halfmoves!==m.halfmoveClock)
    throw Error("The physical reference differs at ply "+(result.ok?game.history.length:game.history.length+1));
}

async function replies(f,game){
  const moves=await localBlackReplies(f,game),wait=await clockKingWait(f,game);
  if(await game.pieceAt(...wait.from)==="kingsB" && !await game.pieceAt(...wait.to))moves.push(wait);
  return moves;
}

export async function localReviewChoices(store,position,record){
  const game=new SparseGame(store),choices=[];
  const f=await localActors(store,record.crossingOrigin??record.clock,record.rookOrigin);
  let rookSquare=record.rookOrigin?.join();
  for(const m of [...position.mainline.slice(0,record.prefix),...record.moves]){
    if(game.history.length>=record.start&&game.turn==="B"){
      for(const move of await replies(f,game))choices.push({ply:game.history.length,move});
    }
    await applyRecorded(game,m);
    if(rookSquare===m.to.join())break;
    if(rookSquare===m.from.join())rookSquare=m.to.join();
  }
  for(let seed=1;seed<=record.seedCount;seed++)choices.push({seed,ply:record.start});
  return choices;
}

export async function localReviewNextPosition(store,position,record,choice){
  if(!choice?.move||choice.seed||choice.third)throw Error("Select a local Black move or bishop pair first.");
  return playLocalReview(store,position,record,choice,choice.second?2:1,true);
}

export async function localReviewBranch(store,position,record,choice,limit=record.rookOrigin?180:choice.seed?125:100){
  return (await playLocalReview(store,position,record,choice,limit,false)).branch;
}

async function playLocalReview(store,position,record,{ply,move,seed,second,third,chamber},limit,inspectNext){
  if(third&&!second)throw Error("A third Black move requires a second move.");
  const game=new SparseGame(store);
  const f=await localActors(store,record.crossingOrigin??record.clock,record.rookOrigin);
  const policy=new WhiteStrategy(store);
  const moves=record.moves.slice(0,ply-record.prefix);
  try{
    for(const m of [...position.mainline.slice(0,record.prefix),...moves])await applyRecorded(game,m);
    if(ply<record.start||game.history.length!==ply||game.turn!=="B"||game.outcome)throw Error("Select a Black turn in the recorded defense.");
    if(seed&&(!Number.isSafeInteger(seed)||seed<1||seed>record.seedCount||ply!==record.start))throw Error("Invalid HALT-clock variation.");
    const defense=chamber?await chamberDefense(game,position,record,ply,chamber):seed&&seededClockDefense(f,seed);
    const legal=defense?[]:await replies(f,game);
    const selected=legal.find(m=>m.from.join()===move.from.join()&&m.to.join()===move.to.join());
    if(!defense&&!selected)throw Error("The selected local Black move is unavailable.");
    let detail="White answered the selected Black move and captured the king.",outcome="White captured the king";
    const save=(role,stage,reason)=>{
      const {from,to,piece,captured}=game.history.at(-1);
      moves.push({from,to,piece,...(captured?{captured}:{}),role,...(stage?{stage}:{}),reason,halfmoveClock:game.halfmoves});
    };
    for(let n=0;n<limit&&!game.outcome;n++){
      let black;
      const request=n===1?second:n===2?third:null;
      if(request){
        black=(await replies(f,game)).find(m=>m.piece===request.piece&&m.from.join()===request.from.join()&&m.to.join()===request.to.join());
        if(!black)throw Error(`The ${n===1?"second":"third"} Black move is unavailable after White’s reply.`);
      }else black=defense?await defense(game):n?await clockBlackReply(f,game,second?"wait":record.defense):selected;
      const b=await game.move(black.from,black.to);if(!b.ok)throw Error(b.message);
      const role=record.rookOrigin?(black.piece==="rooksB"?"Crossing rook":"Local crossing reply"):"Local clock reply";
      save(black.role??role);
      if(game.outcome)break;
      const w=await policy.propose(game);
      if(!w.ok||w.priorInvariantFailure){detail=w.priorInvariantFailure?.reason??w.reason;outcome="No safe programmed reply";break;}
      const played=await policy.play(game,w);if(!played.ok)throw Error(played.message);
      save(w.role,w.marchStage,w.reason);
    }
    let choices;
    if(inspectNext&&!game.outcome&&game.turn==="B"&&outcome==="White captured the king"){
      choices=await replies(f,game);
      outcome="Choose the next Black reply";
      detail=second?"White has answered both bishop moves. Choose Black’s third move or continue with king shuttles.":
        "White has answered the first Black move. Choose Black’s next move or continue with the recorded defense.";
    }else if(outcome==="White captured the king"&&game.outcome?.winner!=="W"){
      outcome=game.outcome?.reason??"Turn limit";detail="The continuation ended without a physical Black king capture.";
    }
    const branch={...record,moves,activations:await clockReplayActivations(game),challengePly:ply+1,outcome,detail};
    return {branch,choices:choices??[]};
  }finally{policy.dispose();}
}
