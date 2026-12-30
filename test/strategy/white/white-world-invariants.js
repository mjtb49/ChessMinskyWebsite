import test from "node:test";
import assert from "node:assert/strict";
import {SparseGame,lockPlaybackMove} from "../../../src/chess/game.js";
import {pieceHistoryTrail,preparePieceHistory} from "../../../src/chess/piece-origins.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {BlackDeviationSession} from "../../../src/review/deviations/black-deviation-session.js";
import {chooseWhiteCapture,compileWhiteCapturePolicy,whiteCaptureViolation} from "../../../src/strategy/white/white-strategy.js";
import {WhiteWorldInvariants} from "../../../src/strategy/white/white-world-invariants.js";
import {pieceMobilityOffsets} from "../../../src/analysis/components/release-invariants.js";
import {readFile} from "node:fs/promises";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";

function fixture(pieces,extra={}){
  const template={source:"test/world-invariants",width:20,height:20,pieces,...extra};
  const manifest={bounds:{minX:0,minY:0,maxX:19,maxY:19},chunkSize:512,chunks:{"0,0":{file:"memory"}},
    maxComponentWidth:20,maxComponentHeight:20,lines:[],states:[],kings:{white:[],black:[]},markers:{},fiftyMoveRule:false};
  const store=new PositionStore(manifest,[template],"",{"0,0":[[0,0,0,0]]}),game=new SparseGame(store);
  const rules=new WhiteWorldInvariants(store,{policyFor:async t=>compileWhiteCapturePolicy(t)});
  return {template,store,game,rules};
}

test("after a Black wait the state queen checks beyond a defended bishop for another permitted capture",async()=>{
  const {marchStateQueenBishopCapture}=await import("../../../src/march/victory-march.js");
  const from=[5,5],first=[8,5],second=[2,5];
  const {game,rules}=fixture([[...from,"queensW"],[...first,"bishopsB"],[...second,"bishopsB"],
    [9,6,"pawnsB"],[15,16,"knightsB"]],{gateBishopGroups:[[first],[second]]});
  game.store.manifest.markers.whiteQueenStart=from;
  game.turn="B";assert.ok((await game.move([15,16],[16,18])).ok);
  const checked=[];
  const reply=await marchStateQueenBishopCapture(game,from,{invariants:rules,isCurrent:()=>true},async move=>{
    assert.ok(await game.validatePattern(move.piece,move.from,move.to,move.captured));
    checked.push(move.to);return (await rules.inspect(game,{move})).ok;
  });
  assert.deepEqual(checked,[first,second]);
  assert.deepEqual(reply.to,second);assert.equal(reply.captured,"bishopsB");
});

test("every initially immobile Black nonpawn is rejected on its first available move, after either side's ply",async()=>{
  for(const piece of ["rooksB","bishopsB","knightsB","queensB","kingsB"]){
    const blockers=pieceMobilityOffsets(piece).map(([dx,dy])=>[5+dx,5+dy,"pawnsB"]);
    const {game,rules}=fixture([[5,5,piece],...blockers,[0,0,"queensW"]]);
    assert.equal((await rules.inspect(game)).ok,true);
    const from=["queensB","kingsB"].includes(piece)?[6,4]:blockers[0].slice(0,2),to=[from[0],from[1]-1];
    game.turn="B";assert.equal((await game.move(from,to)).ok,true);
    const answer=await rules.inspect(game);assert.equal(answer.ok,false,piece);assert.equal(answer.invariantFailure,true);
    assert.equal(answer.analysis.recordedPly,1);const violation=answer.analysis.violations[0];
    assert.equal(violation.piece,piece);assert.deepEqual(violation.origin,[5,5]);
    assert.ok(violation.moves.some(move=>move.to.join()===from.join()),"The newly empty first square is already a violation.");
  }
});

test("a lookahead reuses only its checked prefix and still catches a new blockade violation",async()=>{
  const {game,store,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],
    [10,2,"pawnsW"],[12,5,"pawnsB"]]);
  assert.ok((await game.move([10,2],[10,3])).ok);
  assert.ok((await rules.inspect(game)).ok);
  const checked=[],examine=rules.changedPositionViolation.bind(rules);
  rules.changedPositionViolation=(...args)=>{checked.push(args[2].length);return examine(...args);};
  const branch=new SparseGame(store);
  branch.restore(game.snapshot());branch.history=[...game.history];
  assert.ok((await branch.move([4,5],[4,4])).ok);
  rules.inheritCheckedHistory(game,branch);
  const failure=await rules.inspect(branch);
  assert.equal(failure.analysis.recordedPly,2);
  assert.deepEqual(checked,[2]);
  assert.ok((await game.move([12,5],[12,4])).ok);
  assert.ok((await rules.inspect(game)).ok);
  assert.deepEqual(checked,[2,2]);

  const other=new SparseGame(store);
  other.restore(game.snapshot());other.history=game.history.map(entry=>({...entry}));
  rules.inheritCheckedHistory(game,other);
  other.removed.add("6,5");
  const edit=await rules.inspect(other);
  assert.equal(edit.analysis.setup,true);
  assert.deepEqual(checked.slice(2),[1,2,2]);
});

test("a second lookahead inherits the checked prefix and audits the pending move before its reply",async()=>{
  const {game,store,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],[10,2,"pawnsW"]]);
  assert.ok((await game.move([10,2],[10,3])).ok);
  assert.ok((await rules.inspect(game)).ok);
  assert.ok((await game.move([4,5],[4,4])).ok);
  const branch=new SparseGame(store);
  branch.restore(game);branch.history=game.history.slice();
  assert.ok((await branch.move([10,3],[10,4])).ok);
  const pending=branch.history[1];
  branch.history[1]={...pending};
  assert.ok(!rules.inheritCheckedHistory(game,branch),"A different parent move cannot share the branch");
  branch.history[1]=pending;
  const checked=[],examine=rules.changedPositionViolation.bind(rules);
  rules.changedPositionViolation=(...args)=>{checked.push(args[2].length);return examine(...args);};
  assert.ok(rules.inheritCheckedHistory(game,branch));
  const result=await rules.inspect(branch);
  assert.equal(result.analysis.recordedPly,2);
  assert.equal(result.analysis.violations[0].piece,"rooksB");
  assert.deepEqual(checked,[2]);
  assert.equal((await rules.inspect(game)).analysis.recordedPly,2);
});

test("a quiet recorded move with the wrong occupant cannot conceal an unlocked rook",async()=>{
  const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"]]);
  // Fast recorded playback accepts the claimed actor. The invariant audit
  // must still see the Black blocker that actually occupied its departure.
  assert.ok(game.recordedMove([6,5],[6,6],"pawnsW").ok);
  const result=await rules.inspect(game);
  assert.equal(result.analysis.recordedPly,1);
  assert.equal(result.analysis.violations[0].kind,"initially-immobile-black-piece-mobile");
});

test("a completed background prefix checks every actual move and preserves later failures and Undo",async()=>{
  const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],
    [10,10,"queensW"],[12,12,"queensB"]]);
  assert.ok(game.recordedMove([10,10],[11,10],"queensW").ok);
  const examined=[],check=rules.changedPositionViolation.bind(rules);
  rules.changedPositionViolation=(...args)=>{examined.push(args[2].length);return check(...args);};
  const pending=rules.checkpointHistory(game);
  assert.ok(game.recordedMove([6,5],[6,4],"pawnsB").ok);
  assert.equal(await pending,true);
  assert.equal((await rules.inspect(game)).analysis.recordedPly,2);
  assert.deepEqual(examined,[1,2]);
  assert.equal(game.undo(),true);
  assert.ok(game.recordedMove([12,12],[13,12],"queensB").ok);
  assert.ok((await rules.inspect(game)).ok);
  assert.ok(game.recordedMove([11,10],[10,10],"queensW").ok);
  examined.length=0;
  assert.equal(await rules.checkpointHistory(game),true);
  // A foreground inspection after Undo used the public mutable records.
  // The next speculative audit takes independent values for that branch.
  assert.deepEqual(examined,[1,2,3]);
  game.removed.add("6,5");
  assert.equal((await rules.inspect(game)).analysis.setup,true);
});

test("in-place edits to a witnessed physical move or historical occupancy are visible during and after a checkpoint",async()=>{
  for(const time of ["during","after"])for(const edit of ["actor","occupancy"]){
    const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],
      [10,10,"queensW"],[12,12,"queensB"]]);
    assert.ok(game.recordedMove([10,10],[11,10],"queensW").ok);
    assert.ok(game.recordedMove([12,12],[13,12],"queensB").ok);
    const entry=game.history[0],before=entry.before.removed;
    const task=rules.checkpointHistory(game);
    if(time==="after")assert.equal(await task,true);
    if(edit==="actor"){
      entry.piece="rooksB";entry.from[0]=5;entry.from[1]=5;
    }else before.add("6,5");
    if(time==="during")assert.equal(await task,false);
    const failure=await rules.inspect(game);
    assert.equal(failure.invariantFailure,true);
    assert.equal(failure.analysis.recordedPly,edit==="actor"?1:0);
  }
});

test("a fixed playback move still detects an edited Undo board and a replaced history entry",async()=>{
  for(const replace of [false,true]){
    const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],
      [10,10,"queensW"],[12,12,"queensB"]]);
    for(let n=0;n<24;n++){
      const [x,y,piece]=n%2?[12,12,"queensB"]:[10,10,"queensW"],step=n%4<2?0:1;
      assert.ok(game.recordedMove([x+step,y],[x+1-step,y],piece).ok);
      lockPlaybackMove(game.history[n]);
    }
    assert.ok(Object.isFrozen(game.history[18]));
    assert.ok(await rules.checkpointHistory(game));
    assert.ok((await rules.inspect(game)).ok);
    if(replace)game.history[18]={...game.history[18],piece:"rooksB",from:[5,5]};
    else game.history[18].before.removed.add("6,5");
    const result=await rules.inspect(game);
    assert.equal(result.invariantFailure,true);
    assert.equal(result.analysis.recordedPly,replace?19:18);
  }
});

test("lookahead rechecks early Undo edits after many later boards were opened",async()=>{
  const {game,rules,store}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],
    [10,10,"queensW"],[12,12,"queensB"]]);
  game.compactUndo=true;
  for(let n=0;n<300;n++){
    const [x,y,piece]=n%2?[12,12,"queensB"]:[10,10,"queensW"],step=n%4<2?0:1;
    game.recordedMove([x+step,y],[x+1-step,y],piece);
    lockPlaybackMove(game.history[n]);
  }
  assert.ok((await rules.inspect(game)).ok);
  const branch=new SparseGame(store);
  branch.restore(game);
  branch.history=game.history.slice();
  assert.ok(rules.inheritCheckedHistory(game,branch));
  const first=game.history[2].before;
  for(const move of game.history)void move.before;
  first.removed.add("6,5");
  for(const position of [game,branch]){
    const result=await rules.inspect(position);
    assert.equal(result.invariantFailure,true);
    assert.equal(result.analysis.recordedPly,2);
  }
});

test("extending the last decision's origin index rechecks the prefix and replaces the tail",async()=>{
  const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],
    [10,10,"queensW"],[12,12,"queensB"]]);
  game.compactUndo=true;
  for(let n=0;n<516;n++){
    const [x,y,piece]=n%2?[12,12,"queensB"]:[10,10,"queensW"],step=n%4<2?0:1;
    assert.ok(game.recordedMove([x+step,y],[x+1-step,y],piece).ok);
    lockPlaybackMove(game.history[n]);
  }
  const {decision}=await rules.inspect(game,{beginDecision:true});
  const lookup=preparePieceHistory(game.history);
  const move={from:[10,10],to:[11,10],piece:"queensW",captured:null};
  assert.ok((await rules.inspect(game,{move,decision,lookup})).ok);
  assert.ok(rules.finishDecision(game,decision));
  assert.ok((await game.move(move.from,move.to)).ok);
  assert.ok((await game.move([12,12],[13,12])).ok);
  const next=await rules.inspect(game,{beginDecision:true});
  assert.deepEqual(next.lookup.originAt([11,10],"queensW"),[10,10]);
  assert.deepEqual(next.lookup.positionOf([12,12],"queensB"),[13,12]);
  game.history[257].before.removed.add("6,5");
  assert.equal(rules.finishDecision(game,next.decision),false);
  const failure=await rules.inspect(game,{beginDecision:true});
  assert.equal(failure.invariantFailure,true);
  assert.equal(failure.analysis.recordedPly,257);
});

function quietPathFixture(extra=[]){
  const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],
    [10,10,"queensW"],[12,12,"queensB"],...extra]);
  game.compactUndo=true;
  for(let n=0;n<512;n++){
    const [x,y,piece]=n%2?[12,12,"queensB"]:[10,10,"queensW"],step=n%4<2?0:1;
    assert.ok(game.recordedMove([x+step,y],[x+1-step,y],piece).ok);
    lockPlaybackMove(game.history[n]);
  }
  return {game,rules};
}

test("replayed origins follow a capture and stay attached to their own line after Undo",async()=>{
  const {game,rules}=quietPathFixture([[10,8,"pawnsB"]]);
  const decisionLookup=async()=>{
    const result=await rules.inspect(game,{beginDecision:true});
    assert.ok(result.ok,result.reason);
    const lookup=preparePieceHistory(game.history);
    const scan=lookup.originAt;
    let scans=0;
    lookup.originAt=(...args)=>{scans++;return scan(...args);};
    rules.reuseDecisionOrigins(game,result.decision,lookup);
    assert.ok(rules.finishDecision(game,result.decision));
    return {lookup,scans:()=>scans};
  };
  const initial=await decisionLookup();
  assert.deepEqual(initial.lookup.originAt([10,8],"pawnsB"),[10,8]);
  assert.equal(initial.scans(),0);
  assert.ok((await game.move([10,10],[10,8])).ok);
  const taken=await decisionLookup();
  const origin=taken.lookup.originAt([10,8],"queensW");
  assert.deepEqual(origin,[10,10]);
  origin[0]=0;
  assert.equal(taken.lookup.originAt([10,8],"pawnsB"),null);
  assert.deepEqual(taken.lookup.originAt([10,8],"queensW"),[10,10]);
  assert.equal(taken.scans(),0);
  assert.deepEqual(initial.lookup.originAt([10,8],"pawnsB"),[10,8]);
  assert.ok(game.undo());
  assert.ok((await game.move([10,10],[11,10])).ok);
  const other=await decisionLookup();
  assert.deepEqual(other.lookup.originAt([11,10],"queensW"),[10,10]);
  assert.deepEqual(other.lookup.originAt([10,8],"pawnsB"),[10,8]);
  assert.deepEqual(taken.lookup.originAt([10,8],"queensW"),[10,10]);
});

test("consecutive quiet queen legs share only the matching projected board and still check each move",async()=>{
  const {game,rules}=quietPathFixture();
  const {decision}=await rules.inspect(game,{beginDecision:true});
  const base=preparePieceHistory(game.history),advance=pieceHistoryTrail(game.history,base);
  const branch=new SparseGame(game.store);branch.restore(game);
  const checked=[];
  const afterCandidate=async(board,[from,to],history)=>{
    assert.equal(await board.pieceAt(...from),null);
    assert.equal(await board.pieceAt(...to),"queensW");
    assert.equal(history.length,513+checked.length);
    checked.push(board);
  };
  afterCandidate.readOnlyHistory=true;
  let board=game,lookup=base,from=[10,10],token=decision;
  for(const to of [[11,10],[11,11],[6,11]]){
    const move={from,to,piece:"queensW",captured:null};
    assert.ok((await rules.inspect(board,{move,decision:token,lookup,afterCandidate})).ok);
    branch.applySparseMove(from,to,move.piece,null);
    ({history:branch.history,lookup}=advance(move));
    if(board===game){
      const old=branch.history[25];
      branch.history[25]=game.history[29];
      assert.equal(rules.pathContinuation(game,decision,branch,lookup),null);
      branch.history[25]=old;
      branch.removed.add("6,5");
      assert.equal(rules.pathContinuation(game,decision,branch,lookup),null);
      branch.removed.delete("6,5");
    }
    token=rules.pathContinuation(game,decision,branch,lookup);
    assert.ok(token);
    assert.equal(rules.pathContinuation(game,decision,branch,lookup),null);
    from=to;board=branch;
  }
  assert.equal(checked.length,3);assert.equal(new Set(checked).size,1);
  const capture={from,to:[6,5],piece:"queensW",captured:"pawnsB"};
  const rejected=await rules.inspect(branch,{move:capture,decision:token,lookup,afterCandidate});
  assert.equal(rejected.analysis.violations[0].kind,"static-capture-restriction");
  assert.equal(checked.length,3);
  assert.equal(await game.pieceAt(10,10),"queensW");
  assert.ok(rules.finishDecision(game,decision));
  assert.equal(rules.pathContinuation(game,decision,branch,lookup),null);
});

test("editing a private projected board retires its outstanding continuation",async()=>{
  const {game,rules}=quietPathFixture();
  const {decision}=await rules.inspect(game,{beginDecision:true});
  const base=preparePieceHistory(game.history);
  const move={from:[10,10],to:[11,10],piece:"queensW",captured:null};
  let saved;
  const afterCandidate=async board=>{saved=board;};
  afterCandidate.readOnlyHistory=true;
  assert.ok((await rules.inspect(game,{move,decision,lookup:base,afterCandidate})).ok);
  const branch=new SparseGame(game.store);branch.restore(game);
  branch.applySparseMove(move.from,move.to,move.piece,null);
  const {history,lookup}=pieceHistoryTrail(game.history,base)(move);
  branch.history=history;
  const token=rules.pathContinuation(game,decision,branch,lookup);
  assert.ok(token);
  saved.dynamic.set("20,20","pawnsB");
  const next={from:move.to,to:[11,11],piece:"queensW",captured:null};
  assert.ok((await rules.inspect(branch,{move:next,decision:token,lookup,afterCandidate})).cancelled);
});

test("a projected gate release keeps capture identities through the pawn and rook clearance",async()=>{
  const {game,rules}=quietPathFixture([[10,8,"pawnsB"],[10,7,"pawnsW"],[10,6,"rooksW"],[10,5,"queensW"]]);
  const {decision}=await rules.inspect(game,{beginDecision:true});
  const checks=[];
  const afterCandidate=async(board,changed,history,isCurrent,{lookup})=>{
    const {piece,to}=history.at(-1);
    assert.ok(lookup.matches(history));
    assert.equal(await board.pieceAt(...to),piece);
    checks.push(lookup.originAt(to,piece));
  };
  afterCandidate.readOnlyHistory=true;
  const landing=[10,8],take={from:[10,10],to:landing,piece:"queensW",captured:"pawnsB"};
  const steps=[take,{from:landing,to:[11,8],piece:"queensW",captured:null},
    {from:[10,7],to:landing,piece:"pawnsW",captured:null},
    {from:[10,6],to:[10,7],piece:"rooksW",captured:null}];
  let board=game,lookup=preparePieceHistory(game.history),advance,token=decision;
  for(const move of steps){
    assert.ok((await rules.inspect(board,{move,lookup,decision:token,afterCandidate})).ok);
    if(board===game||move.piece==="pawnsW"){
      advance=pieceHistoryTrail(board.history,lookup);
      const next=new SparseGame(game.store);next.restore(board);board=next;
    }
    board.applySparseMove(move.from,move.to,move.piece,move.captured);
    ({history:board.history,lookup}=advance(move));
    // Keep the new length, last move and occupancy, changing an earlier
    // capture in the private history. It must not be a continuation.
    if(move!==take){
      take.captured=null;
      assert.equal(rules.pathContinuation(game,decision,board,lookup),null);
      take.captured="pawnsB";
    }
    token=rules.pathContinuation(game,decision,board,lookup);
    assert.ok(token);
  }
  assert.deepEqual(checks,[[10,10],[10,10],[10,7],[10,6]]);
  const forbidden={from:[10,5],to:[6,5],piece:"queensW",captured:"pawnsB"};
  const result=await rules.inspect(board,{move:forbidden,lookup,decision:token,afterCandidate});
  assert.equal(result.analysis.violations[0].kind,"static-capture-restriction");
  assert.equal(checks.length,4);
  assert.equal(await game.pieceAt(...landing),"pawnsB");
  assert.equal(game.history.length,512);
  assert.ok(rules.finishDecision(game,decision));
});

test("foreground and post-checkpoint moves retain independent witnesses for historical edits",async()=>{
  for(const adopted of [false,true])for(const field of ["actor","occupancy"]){
    const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],
      [10,10,"queensW"],[12,12,"queensB"]]);
    assert.ok(game.recordedMove([10,10],[11,10],"queensW").ok);
    if(adopted)assert.ok(await rules.checkpointHistory(game));
    assert.ok(game.recordedMove([12,12],[13,12],"queensB").ok);
    assert.ok((await rules.inspect(game)).ok);
    const tail=game.history.at(-1);
    if(field==="actor"){tail.from[0]=5;tail.from[1]=5;tail.piece="rooksB";}
    else tail.before.removed.add("6,5");
    const failure=await rules.inspect(game);
    assert.equal(failure.invariantFailure,true);
    assert.equal(failure.analysis.recordedPly,field==="actor"?2:1);
    if(field==="actor"){tail.from[0]=12;tail.from[1]=12;tail.piece="queensB";}
    else tail.before.removed.delete("6,5");
    assert.ok((await rules.inspect(game)).ok);
  }
});

test("editing either compact board collection at the same size invalidates a decision's matching board",async()=>{
  for(const field of ["removed","dynamic"]){
    const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],
      [10,10,"queensW"],[12,12,"queensB"]]);
    game.compactUndo=true;
    assert.ok(game.recordedMove([10,10],[11,10],"queensW").ok);
    assert.ok(game.recordedMove([12,12],[13,12],"queensB").ok);
    const {decision}=await rules.inspect(game,{beginDecision:true});
    assert.ok(decision);
    const move={from:[11,10],to:[11,11],piece:"queensW",captured:null};
    assert.ok((await rules.inspect(game,{move,decision})).ok);
    const size=game[field].size;
    if(field==="removed"){
      game.removed.delete("12,12");
      game.removed.add("6,5");
    }else{
      game.dynamic.delete("13,12");
      game.dynamic.set("6,5","queensW");
    }
    assert.equal(game[field].size,size);
    const failure=await rules.inspect(game,{move,decision});
    assert.equal(failure.invariantFailure,true);
    assert.equal(failure.analysis.setup,true);
  }
});

test("speculative move checks share an adopted root only until its edited history is verified for publication",async()=>{
  const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],
    [10,10,"queensW"],[12,12,"queensB"]]);
  for(let i=0;i<513;i++){
    assert.ok(game.recordedMove([10,10],[11,10],"queensW").ok);
    assert.ok(game.recordedMove([12,12],[13,12],"queensB").ok);
    assert.ok(game.recordedMove([11,10],[10,10],"queensW").ok);
    assert.ok(game.recordedMove([13,12],[12,12],"queensB").ok);
  }
  assert.ok(await rules.checkpointHistory(game));
  const move={from:[10,10],to:[11,10],piece:"queensW",captured:null};
  let slices=0;
  const begin=()=>rules.inspect(game,{beginDecision:true,checkpoint:async()=>{slices++;}});
  const first=await begin();
  assert.ok(first.decision&&slices);
  assert.ok((await rules.inspect(game,{move,decision:first.decision})).ok);
  const other=new SparseGame(game.store);other.restore(game.snapshot());other.history=[...game.history];
  assert.equal(rules.finishDecision(other,first.decision),false);
  assert.equal(rules.finishDecision(game,first.decision),true);
  assert.equal(rules.finishDecision(game,first.decision),false);
  let edited=false;
  const result=await rules.inspect(game,{beginDecision:true,checkpoint:async()=>{
    if(!edited){game.history[0].before.removed.add("6,5");edited=true;}
  }});
  assert.ok(result.decision&&edited);
  assert.equal(rules.finishDecision(game,result.decision),false);
  const failure=await rules.inspect(game,{move});
  assert.equal(failure.invariantFailure,true);assert.equal(failure.analysis.recordedPly,0);
});

test("background failures, prefix replacements, cancellations and racing foreground inspections never certify stale play",async()=>{
  for(const action of ["previous-failure","replace-first","undo","cancel","foreground"]){
    const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],
      [10,10,"queensW"],[12,12,"queensB"]]);
    assert.ok(game.recordedMove([10,10],[11,10],"queensW").ok);
    if(action==="previous-failure"){
      assert.ok(game.recordedMove([6,5],[6,4],"pawnsB").ok);
      assert.ok(game.recordedMove([11,10],[10,10],"queensW").ok);
      assert.equal(await rules.checkpointHistory(game),false);
      assert.equal((await rules.inspect(game)).analysis.recordedPly,2);
      continue;
    }
    assert.ok(game.recordedMove([12,12],[13,12],"queensB").ok);
    let active=true;
    const pending=rules.checkpointHistory(game,()=>active);
    if(action==="replace-first"){
      const move=game.history[0],before={...move.before,removed:new Set(["6,5"])};
      game.history[0]={...move,before};
    }else if(action==="undo"){
      assert.equal(game.undo(),true);
    }else if(action==="foreground"){
      assert.deepEqual(await rules.inspect(game),{ok:true});
    }else active=false;
    assert.equal(await pending,false,action);
    const inspected=await rules.inspect(game);
    if(action==="replace-first")assert.equal(inspected.analysis.recordedPly,0);
    else assert.deepEqual(inspected,{ok:true});
  }
});

test("late alternate moves reuse the checked prefix and check a newly freed original blocker",async()=>{
  const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],
    [10,10,"queensW"],[12,12,"queensB"]]);
  for(let turn=0;turn<150;turn++){
    const dx=turn%2;
    assert.ok(game.recordedMove([10+dx,10],[11-dx,10],"queensW").ok);
    assert.ok(game.recordedMove([12+dx,12],[13-dx,12],"queensB").ok);
  }
  assert.deepEqual(await rules.inspect(game),{ok:true});
  const examined=[],check=rules.changedPositionViolation.bind(rules);
  rules.changedPositionViolation=(...args)=>{examined.push(args[2].length);return check(...args);};
  assert.ok(game.recordedMove([10,10],[10,11],"queensW").ok);
  assert.ok(game.recordedMove([6,5],[6,4],"pawnsB").ok);
  assert.equal((await rules.inspect(game)).analysis.recordedPly,302);
  assert.ok(game.undo());
  assert.ok(game.recordedMove([12,12],[14,12],"queensB").ok);
  assert.deepEqual(await rules.inspect(game),{ok:true});
  assert.deepEqual(examined,[301,302,301,302]);

  // An unrelated board history can preserve the last move and the same ply
  // count. A change to an earlier represented setup invalidates its suffix.
  const replaced=game.history[7];
  const before={...replaced.before,removed:new Set([...replaced.before.removed,"4,5"])};
  game.history[7]={...replaced,before};
  const edited=await rules.inspect(game);
  assert.equal(edited.analysis.recordedPly,7);
  assert.equal(edited.analysis.setup,true);
});

test("cancelling a late inspection preserves only completed checkpoints for playback and Undo",async()=>{
  const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],
    [10,10,"queensW"],[12,12,"queensB"]]);
  game.compactUndo=true;
  const play=(...args)=>{
    assert.ok(game.recordedMove(...args).ok);
    lockPlaybackMove(game.history.at(-1));
  };
  for(let step=0;step<2;step++){
    for(let i=0;i<32;i++){
      play([10,10],[11,10],"queensW");play([12,12],[13,12],"queensB");
      play([11,10],[10,10],"queensW");play([13,12],[12,12],"queensB");
    }
    assert.ok(await rules.checkpointHistory(game));
  }
  play([10,10],[11,10],"queensW");
  let current=true;
  const examined=[],check=rules.changedPositionViolation.bind(rules);
  rules.changedPositionViolation=async(...args)=>{
    const result=await check(...args);
    examined.push(args[2].length);current=false;
    return result;
  };
  assert.ok((await rules.inspect(game,{isCurrent:()=>current})).cancelled);
  assert.ok(await rules.checkpointHistory(game),"A cancelled ply must not disable later background checks");
  assert.deepEqual(examined,[257,257]);
  for(let i=0;i<2;i++)assert.ok(game.undo());
  play([6,5],[6,4],"pawnsB");
  examined.length=0;
  assert.equal((await rules.inspect(game)).analysis.recordedPly,256);
  assert.equal(examined[0],129,"Retry from the preceding checked board");
});

test("an older in-flight replay cannot rewind the replacement decision",async()=>{
  const {game,rules}=fixture([[10,10,"queensW"],[12,12,"queensB"]]);
  for(let turn=0;turn<128;turn++){
    const dx=turn%2;
    assert.ok(game.recordedMove([10+dx,10],[11-dx,10],"queensW").ok);
    assert.ok(game.recordedMove([12+dx,12],[13-dx,12],"queensB").ok);
  }
  assert.ok(await rules.checkpointHistory(game));
  assert.ok(game.recordedMove([10,10],[11,10],"queensW").ok);
  let current=true,entered,resume;
  const waiting=new Promise(resolve=>{entered=resolve;}),held=new Promise(resolve=>{resume=resolve;});
  const examined=[],check=rules.changedPositionViolation.bind(rules);
  rules.changedPositionViolation=async(...args)=>{
    examined.push(args[2].length);
    if(examined.length===1){entered();await held;}
    return check(...args);
  };
  const old=rules.inspect(game,{isCurrent:()=>current});
  await waiting;
  current=false;
  assert.ok(game.undo());
  assert.ok(game.recordedMove([10,10],[10,11],"queensW").ok);
  const replacement=await rules.inspect(game,{beginDecision:true});
  resume();
  assert.ok((await old).cancelled);
  assert.ok(rules.finishDecision(game,replacement.decision));
  assert.deepEqual(examined,[257,257]);
});

test("a cancelled historical check never promotes a partially checked ply",async()=>{
  const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"]]);
  game.turn="B";assert.ok((await game.move([6,5],[6,4])).ok);
  let live=true;
  const examine=rules.changedPositionViolation.bind(rules);
  rules.changedPositionViolation=async(...args)=>{const answer=await examine(...args);live=false;return answer;};
  assert.equal((await rules.inspect(game,{isCurrent:()=>live})).cancelled,true);
  rules.changedPositionViolation=examine;
  assert.equal((await rules.inspect(game)).analysis.recordedPly,1);
});

test("an adjoining template completes a blockade and restricts the pawn's empty recapture square",async()=>{
  const left={source:"test/left",width:5,height:8,pieces:[[4,4,"rooksB"],[3,4,"pawnsB"],[4,3,"pawnsB"],[4,5,"pawnsB"]]};
  const right={source:"test/right",width:5,height:8,pieces:[[0,4,"pawnsB"],[1,1,"rooksW"]]};
  const store=new PositionStore({bounds:{minX:20,maxX:29,minY:0,maxY:7},chunkSize:64,chunks:{"0,0":{file:"memory"}},
    maxComponentWidth:5,maxComponentHeight:8,lines:[],states:[],kings:{white:[],black:[]},markers:{}},
    [left,right],"",{"0,0":[[0,0,20,0],[1,1,25,0]]});
  assert.equal(compileWhiteCapturePolicy(left).staticCaptureSquares["6,3"],undefined);
  const game=new SparseGame(store),rules=await new WhiteStrategy(store).worldInvariants(),to=[26,3];
  const square=await rules.staticCaptureRestriction(to);
  assert.equal(square.kind,"pawn-recapture");assert.deepEqual(square.origin,[24,4]);assert.deepEqual(square.blocker,[25,4]);
  game.dynamic.set("26,3","rooksB");
  const move={from:[26,1],to,piece:"rooksW",captured:"rooksB"};
  assert.equal((await rules.inspect(game,{move})).analysis.violations[0].kind,"static-capture-restriction");
  assert.equal(await rules.staticCaptureRestriction(to),square);
});

test("a pawn file continued by a sparse ray transmits a capture restriction across chunks until its first gap",async()=>{
  const cap={source:"test/rook-blockade",width:3,height:3,
    pieces:[[0,0,"pawnsB"],[0,1,"pawnsB"],[1,1,"rooksB"],[2,1,"pawnsB"],[1,0,"pawnsB"],[1,2,"pawnsB"]]};
  const atom={source:"test/pawn",width:1,height:1,pieces:[[0,0,"pawnsB"]]};
  const to=[25,0],halt="state_caps/halt_state_top.txt";
  for(const [lastRank,actorInHalt] of [[28,false],[27,false],[28,true]]){
    // Put HALT at opposite ends of the file. The target template overlaps
    // the rook's square but only the rook's actual home owns the exception.
    const rookHome={...cap,source:actorInHalt?halt:cap.source};
    const targetHome={source:actorInHalt?"test/target":halt,width:1,height:31,pieces:[[0,0,"pawnsB"]]};
    const manifest={bounds:{minX:24,maxX:26,minY:0,maxY:1_000_000_000},chunkSize:16,
      chunks:{"1,0":{file:"target"},"1,1":{file:"cap"},"1,62500000":{file:"distant"}},maxComponentWidth:3,maxComponentHeight:31,
      lines:[[1,24,1,0,1,lastRank-1,0,0]],states:[],kings:{white:[],black:[]},markers:{}};
    const store=new PositionStore(manifest,[rookHome,atom,targetHome],"",{"1,0":[[1,2,...to]],"1,1":[[0,0,24,29]]});
    const rules=await new WhiteStrategy(store).worldInvariants();
    const pieces=[[...to,"pawnsB"],...cap.pieces.map(([x,y,p])=>[24+x,29+y,p]),...Array.from({length:lastRank},(_,i)=>[24,i+1,"pawnsB"])];
    const local=compileWhiteCapturePolicy({source:rookHome.source,width:27,height:32,pieces}).staticCaptureSquares[to.join(",")];
    const actual=await rules.staticCaptureRestriction(to);
    assert.deepEqual(actual,local??null);
    if(lastRank===28&&!actorInHalt)assert.deepEqual(actual.origin,[25,30]);
    else assert.equal(actual,null);
    assert.equal(store.chunkCache.has("1,62500000"),false);
  }
});

test("the world state queen's origin can conceal the gate bishop defending its pawn target",async()=>{
  const {game,rules,store}=fixture([[2,2,"bishopsB"],[3,3,"queensW"],[5,5,"pawnsB"],[5,1,"queensW"]],{gateBishopGroups:[[[2,2]]]});
  store.manifest.markers.whiteQueenStart=[3,3];
  const move={from:[3,3],to:[5,5],piece:"queensW",captured:"pawnsB"};
  assert.equal((await rules.inspect(game,{move})).analysis.violations[0].kind,"gate-bishop-defends-pawn");
  assert.equal((await rules.inspect(game,{move:{...move,from:[5,1]}})).ok,true);
});

test("a named bishop originally blockaded by Black pawns is outside the state queen's pawn-defense rule",async()=>{
  const pieces=[[2,2,"bishopsB"],[4,5,"queensW"],[4,4,"pawnsB"],...[[1,1],[3,1],[1,3],[3,3]].map(at=>[...at,"pawnsB"])];
  const {game,rules,store}=fixture(pieces,{gateBishopGroups:[[[2,2]]]});
  store.manifest.markers.whiteQueenStart=[4,5];game.turn="B";
  assert.ok((await game.move([3,3],[3,2])).ok);
  const move={from:[4,5],to:[4,4],piece:"queensW",captured:"pawnsB"};
  assert.equal(await rules.captureViolation(game,move,game.history),null);
  assert.equal((await rules.inspect(game,{move})).analysis.violations[0].kind,"initially-immobile-black-piece-mobile");
});

test("a White capture that gives a boxed rook even one recapture is rejected before execution",async()=>{
  const {game,store,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],[8,4,"knightsW"]]);
  let queries=0;const read=store.staticPieceAt.bind(store);store.staticPieceAt=async(...args)=>{queries++;return read(...args);};
  const move={from:[8,4],to:[6,5],piece:"knightsW",captured:"pawnsB"},before=game.snapshot();
  assert.equal(await game.validatePattern(move.piece,move.from,move.to,move.captured),true);
  const rejected=await rules.inspect(game,{move});assert.equal(rejected.ok,false);assert.deepEqual(rejected.analysis.rejectedCandidate,move);
  assert.deepEqual(game.snapshot(),before);assert.equal(game.history.length,0);
  assert.ok(queries<250,"The live check examines changed neighborhoods, not the entire generated board.");
  assert.equal((await game.move(move.from,move.to)).ok,true);assert.equal((await rules.inspect(game)).ok,false);
  assert.equal(game.undo(),true);assert.equal((await rules.inspect(game)).ok,true,"Undo before the violation restores validity.");
});

test("a replacement rook retains its own initially mobile identity after the boxed original was captured",async()=>{
  const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],
    [8,5,"rooksB"],[7,4,"knightsW"]]);
  for(const [from,to]of [[[7,4],[5,5]],[[6,5],[6,4]],[[5,5],[7,6]],[[8,5],[5,5]]]){
    assert.equal((await game.move(from,to)).ok,true);assert.equal((await rules.inspect(game)).ok,true);
  }
  assert.equal(await game.pieceAt(5,5),"rooksB");
});

test("world gate-bishop capture checks include distant register defenders outside drawing bounds",async()=>{
  const {game,rules}=fixture([[4,4,"bishopsB"],[4,3,"rooksW"]],{gateBishopGroups:[[[4,4]]]});
  game.dynamic.set("1000,4","rooksB");
  const move={from:[4,3],to:[4,4],piece:"rooksW",captured:"bishopsB"};
  const answer=await rules.inspect(game,{move});assert.equal(answer.ok,false);
  assert.equal(answer.analysis.violations[0].kind,"defended-gate-bishop-capture");
  assert.deepEqual(answer.analysis.violations[0].defenders[0].from,[1000,4]);
  game.dynamic.set("500,4","pawnsW");assert.equal((await rules.inspect(game,{move})).ok,true,"Actual intervening blockers are respected.");
});

test("a wall queen can take a mutually guarded gate bishop across components when the surviving bishop stays confined",async t=>{
  const template={source:"test/paired-gate",width:5,height:5,gateBishopGroups:[[[4,2]]],
    pieces:[[4,2,"bishopsB"],[3,0,"queensW"]]};
  // The two placements overlap. The remaining bishop can retake on (3,3)
  // inside its own component. Its other three diagonal rays end at pawns.
  const far={source:"test/paired-gate-receiver",width:12,height:12,gateBishopGroups:[[[8,8]]],
    pieces:[[8,8,"bishopsB"],[7,6,"queensW"],[9,9,"pawnsB"],[7,9,"pawnsB"],[9,7,"pawnsB"]]};
  const manifest={bounds:{minX:0,minY:0,maxX:12,maxY:12},chunkSize:32,
    chunks:{"0,0":{file:"memory"}},maxComponentWidth:12,maxComponentHeight:12,lines:[],states:[],
    kings:{white:[],black:[]},markers:{whiteQueenStart:[8,7]},fiftyMoveRule:false};
  for(const confined of [true,false]){
    const placements=[[0,0,0,0],confined?[1,1,1,1]:[1,0,5,7]];
    const store=new PositionStore(manifest,[template,far],"",{"0,0":placements}),game=new SparseGame(store);
    game.turn="B";assert.ok((await game.move([4,2],[3,3])).ok);
    const strategy=new WhiteStrategy(store);t.after(()=>strategy.dispose());
    const capture=await strategy.proposeCapture(game);
    assert.ok(capture.ok,capture.reason);assert.deepEqual(capture.from,[3,0]);assert.deepEqual(capture.to,[3,3]);
    const reply=await strategy.propose(game);
    if(!confined){
      assert.equal(reply.ok,false);assert.match(reply.reason,/outside its original component/);
      continue;
    }
    assert.ok(reply.ok,reply.reason);assert.deepEqual(reply.from,capture.from);assert.deepEqual(reply.to,capture.to);
    assert.equal(reply.piece,"queensW");assert.equal(reply.captured,"bishopsB");
    assert.ok((await strategy.play(game,reply)).ok);
  }
});

test("a tracked state queen and a queen exposing the bishop diagonal must both decline the capture",async()=>{
  const gates={gateBishopGroups:[[[4,4]],[[8,8]]]};
  const {game,store,rules}=fixture([[4,4,"bishopsB"],[8,8,"bishopsB"],[4,0,"queensW"]],gates);
  store.manifest.markers.whiteQueenStart=[4,0];assert.ok((await game.move([4,0],[4,1])).ok);
  const guarded=await rules.captureViolation(game,{from:[4,1],to:[4,4],piece:"queensW",captured:"bishopsB"},game.history);
  assert.equal(guarded.kind,"defended-gate-bishop-capture");assert.deepEqual(guarded.defenders.map(d=>d.from),[[8,8]]);
  const concealed=fixture([[4,4,"bishopsB"],[8,8,"bishopsB"],[6,6,"bishopsW"]],gates);
  const discovered=await concealed.rules.captureViolation(concealed.game,{from:[6,6],to:[4,4],piece:"bishopsW",captured:"bishopsB"},[]);
  assert.equal(discovered.kind,"defended-gate-bishop-capture");assert.deepEqual(discovered.defenders[0].from,[8,8]);
});

test("independent defenders, replacement bishops and White capture restrictions survive the mutual-gate exception",async()=>{
  const gates={gateBishopGroups:[[[4,4]],[[8,8]]]},pieces=[[4,4,"bishopsB"],[8,8,"bishopsB"],[4,1,"rooksW"]];
  const move={from:[4,1],to:[4,4],piece:"rooksW",captured:"bishopsB"};
  const independent=fixture([...pieces,[3,5,"pawnsB"]],gates);
  const denied=await independent.rules.captureViolation(independent.game,move,[]);
  assert.deepEqual(denied.defenders.map(d=>[d.piece,d.from]),[["pawnsB",[3,5]]]);
  const threeGates=fixture([...pieces,[1,7,"bishopsB"]],{gateBishopGroups:[...gates.gateBishopGroups,[[1,7]]]});
  const third=await threeGates.rules.captureViolation(threeGates.game,move,[]);
  assert.equal(third.kind,"defended-gate-bishop-capture");assert.equal(third.defenders.length,1);
  const replacement=fixture([...pieces,[7,7,"pawnsW"],[10,6,"bishopsB"]],gates);
  assert.ok((await replacement.game.move([7,7],[8,8])).ok);
  assert.ok((await replacement.game.move([10,6],[8,8])).ok);
  const replaced=await replacement.rules.captureViolation(replacement.game,move,replacement.game.history);
  assert.equal(replaced.kind,"defended-gate-bishop-capture");assert.deepEqual(replaced.defenders[0].from,[8,8]);
  const immobile=fixture([...pieces,...[[7,7],[7,9],[9,7],[9,9]].map(at=>[...at,"pawnsB"])],gates);
  immobile.game.turn="B";assert.ok((await immobile.game.move([7,7],[7,6])).ok);
  const unblocked=await immobile.rules.captureViolation(immobile.game,move,immobile.game.history);
  assert.equal(unblocked.kind,"defended-gate-bishop-capture");assert.deepEqual(unblocked.defenders[0].from,[8,8]);
  const restricted=fixture([...pieces,[3,4,"rooksB"],[2,4,"pawnsB"],[3,5,"pawnsB"],[3,3,"pawnsB"]],gates);
  assert.equal((await restricted.rules.captureViolation(restricted.game,move,[])).kind,"static-capture-restriction");
});

for(const [victim,arrival,extra] of [["bishopsB",[8,8],[[6,6,"pawnsW"]]],["pawnsB",[6,7],[]]]){
test(`White tries another guardian for the ${victim} when the first would unpin a Black pawn`,async()=>{
  const {game,rules,store,template}=fixture([[...arrival,victim],...extra,[5,5,"pawnsW"],[6,2,"rooksW"],
    ...[[3,5],[3,7],[5,7]].map(at=>[...at,"pawnsW"]),
    [4,7,"bishopsB"],...[[3,6],[3,8],[5,6],[5,8]].map(at=>[...at,"pawnsB"])]);
  game.turn="B";assert.ok((await game.move(arrival,[6,6])).ok);
  const unsafe={from:[5,5],to:[6,6],piece:"pawnsW",captured:victim};
  const board=new Map(template.pieces.map(([x,y,p])=>[[x,y].join(),p]));
  board.delete(arrival.join());board.set("6,6",victim);
  const policy=compileWhiteCapturePolicy(template),options={history:game.history};
  assert.equal(policy.staticCaptureSquares["6,6"],undefined);
  assert.deepEqual(whiteCaptureViolation(board,unsafe,policy,options).blackReply.from,[5,6]);
  assert.deepEqual(chooseWhiteCapture(board,game.history.at(-1),policy,options).from,[6,2]);
  const sandbox=new BlackDeviationSession({template,policy,queenBudget:0});
  const turn=sandbox.play(arrival,[6,6]);
  assert.ok(turn.ok,turn.message);assert.deepEqual(turn.turn.white.from,[6,2]);
  const replacementHistory=[{from:[1,1],to:[4,7],piece:"queensW",captured:"bishopsB"},
    {from:[1,4],to:[4,7],piece:"bishopsB",captured:"queensW"},...game.history];
  assert.equal(whiteCaptureViolation(board,unsafe,policy,{history:replacementHistory}),null);
  board.set("6,6","kingsB");
  assert.equal(whiteCaptureViolation(board,{...unsafe,captured:"kingsB"},policy,options),null);
  const denied=await rules.inspect(game,{move:unsafe});assert.equal(denied.status,"unsafe-guardian-capture");
  assert.equal(denied.invariantFailure,false);assert.equal(denied.analysis.diagnosticMovesPlayed,false);
  assert.deepEqual(denied.analysis.blackReply.from,[5,6]);assert.deepEqual(denied.analysis.blackReply.to,[5,5]);
  assert.deepEqual(denied.analysis.violations[0].origin,[4,7]);assert.equal(game.history.length,1);
  const strategy=new WhiteStrategy(store),reply=await strategy.propose(game);assert.ok(reply.ok,reply.reason);
  assert.deepEqual(reply.from,[6,2]);assert.deepEqual(reply.to,[6,6]);assert.ok((await strategy.play(game,reply)).ok);
});
}

test("central JZ keeps the rook on (49,42) in front of the pawn that blockades the original bishop",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="state_blocks/jz.txt");
  const sandbox=new BlackDeviationSession({template,queenBudget:0});
  const moves=[
    [39,56,39,55],[39,55,39,54],[63,56,63,55],[63,55,63,54],[40,55,41,54],[62,55,63,56],
    [63,56,64,55],[41,54,46,49],[46,49,47,50],[64,55,63,56],[63,56,57,50],[57,50,58,49],
    [47,50,48,51],[58,49,52,43],[51,44,52,43],[48,51,46,49],[46,49,51,44],[51,44,49,42],
  ];
  for(const [x,y,u,v] of moves){
    const played=sandbox.play([x,y],[u,v]);assert.ok(played.ok,played.message);
  }
  assert.equal(sandbox.board.get("49,42"),"rooksW");
  const last=sandbox.play([53,43],[53,42]);assert.ok(last.ok,last.message);
  assert.deepEqual([last.turn.white.from,last.turn.white.to],[[53,41],[53,42]]);
  assert.equal(sandbox.board.get("49,42"),"rooksW");
  assert.equal(sandbox.play([49,43],[49,42]).ok,false);
});

test("the entrance exception still bars the tracked state queen from capturing a member of a mutually guarding mobile gate pair",async()=>{
  for(const paired of [true,false]){
    const t={source:"transitions/transition_entrance_r.txt",width:28,height:30,gateBishopGroups:paired?[[[13,24]],[[15,26]]]:[[[13,24]]],
      pieces:[[13,24,"bishopsB"],[15,26,"bishopsB"],[12,25,"pawnsB"],[12,23,"pawnsW"],[13,20,"queensW"]]};
    const {game,rules,store}=componentFixture(t);store.manifest.markers.whiteQueenStart=[13,20];
    const captured={to:[13,24],captured:"bishopsB"};
    const queen=await rules.captureViolation(game,{...captured,from:[13,20],piece:"queensW"},[]);
    if(paired){assert.equal(queen.kind,"defended-gate-bishop-capture");assert.deepEqual(queen.defenders.map(d=>d.from),[[15,26]]);}
    else assert.equal(queen,null);
    assert.equal(await rules.captureViolation(game,{...captured,from:[12,23],piece:"pawnsW"},[]),null);
  }
});

test("cancellation does not authorize a move or mutate the game",async()=>{
  const {game,rules}=fixture([[0,0,"queensW"]]),before=game.snapshot();
  const answer=await rules.inspect(game,{move:{from:[0,0],to:[0,1],piece:"queensW",captured:null},isCurrent:()=>false});
  assert.equal(answer.ok,false);assert.equal(answer.cancelled,true);assert.deepEqual(game.snapshot(),before);
});

test("an invalid initial sparse setup cannot be hidden by an unrelated recorded move",async()=>{
  const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],[0,0,"queensW"]]);
  game.removed.add("6,5");assert.equal((await game.move([0,0],[0,1])).ok,true);
  const answer=await rules.inspect(game);assert.equal(answer.ok,false);assert.equal(answer.analysis.setup,true);
  assert.equal(answer.analysis.recordedPly,0);assert.equal(answer.analysis.violations[0].piece,"rooksB");
});

test("removing or relocating the boxed original during setup cannot redefine it as an already-mobile piece",async()=>{
  for(const relocated of [false,true])for(const recorded of [false,true]){
    const {game,rules}=fixture([[5,5,"rooksB"],[4,5,"pawnsB"],[6,5,"pawnsB"],[5,4,"pawnsB"],[5,6,"pawnsB"],[0,0,"queensW"]]);
    game.removed.add("5,5");if(relocated)game.dynamic.set("9,9","rooksB");
    if(recorded)assert.equal((await game.move([0,0],[0,1])).ok,true);
    const answer=await rules.inspect(game);assert.equal(answer.ok,false);assert.equal(answer.analysis.setup,true);
    assert.equal(answer.analysis.violations[0].kind,"release-actor-identity-unknown");
    assert.deepEqual(answer.analysis.violations[0].origin,[5,5]);
  }
});

test("an unrecorded gate-bishop relocation cannot bypass the defended-capture rule",async()=>{
  for(const recorded of [false,true]){
    const {game,rules}=fixture([[4,4,"bishopsB"],[8,7,"rooksW"],[9,9,"pawnsB"],[0,0,"queensW"]],
      {gateBishopGroups:[[[4,4]]]});
    game.removed.add("4,4");game.dynamic.set("8,8","bishopsB");
    if(recorded)assert.equal((await game.move([0,0],[0,1])).ok,true);
    const answer=await rules.inspect(game,{move:{from:[8,7],to:[8,8],piece:"rooksW",captured:"bishopsB"}});
    assert.equal(answer.ok,false);assert.equal(answer.analysis.setup,true);
    assert.equal(answer.analysis.violations[0].kind,"release-actor-identity-unknown");
    assert.deepEqual(answer.analysis.violations[0].origin,[4,4]);
  }
});

function componentFixture(template,origin=[0,0]){
  const manifest={bounds:{minX:origin[0],minY:origin[1],maxX:origin[0]+template.width-1,maxY:origin[1]+template.height-1},chunkSize:512,
    chunks:{"0,0":{file:"memory"}},maxComponentWidth:template.width,maxComponentHeight:template.height,lines:[],states:[],
    kings:{white:[],black:[]},markers:{},fiftyMoveRule:false};
  const store=new PositionStore(manifest,[template],"",{"0,0":[[0,0,...origin]]}),game=new SparseGame(store);
  return {game,store,rules:new WhiteWorldInvariants(store,{policyFor:async t=>compileWhiteCapturePolicy(t)})};
}

test("live translated entrances capture the defended bishop on authored square (13,24)",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  for(const template of templates.filter(t=>/^transitions\/transition_entrance_[rl](?:_with_white_input)?\.txt$/.test(t.source))){
    const origin=[300,100],shift=p=>p.map((n,i)=>n+origin[i]),{game,store,rules}=componentFixture(template,origin),strategy=new WhiteStrategy(store);
    game.turn="B";assert.equal((await game.move(shift([22,15]),shift([13,24]))).ok,true);
    assert.equal((await rules.inspect(game)).ok,true);
    const capture=await strategy.proposeCapture(game);assert.equal(capture.ok,true,capture.reason);
    assert.deepEqual(capture.from,shift([12,23]));assert.deepEqual(capture.to,shift([13,24]));
    assert.equal(capture.authoredCaptureException,"transition-entrance-recapture");
    assert.equal((await rules.inspect(game,{move:capture})).ok,true);
    assert.equal((await strategy.play(game,capture)).ok,true);assert.equal((await rules.inspect(game)).ok,true);
  }
});

test("live translated HALT king and rook shuttles retain the immediate king-capture obligation",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url))),template=templates.find(t=>t.source==="state_caps/halt_state_top.txt");
  for(const origin of [[0,0],[300,100]]){
    const shift=at=>at.map((n,i)=>n+origin[i]),{game,rules}=componentFixture(template,origin);
    for(const [from,to]of [[[25,19],[25,18]],[[25,20],[25,19]],[[25,19],[25,20]],[[25,20],[25,19]]]){
      game.turn="B";assert.equal((await game.move(shift(from),shift(to))).ok,true);assert.equal((await rules.inspect(game)).ok,true);
    }
    assert.equal(game.undo(),true);assert.equal((await rules.inspect(game)).ok,true);
    game.turn="B";assert.equal((await game.move(shift([25,20]),shift([25,19]))).ok,true);
    game.turn="B";assert.equal((await game.move(shift([25,18]),shift([25,17]))).ok,true);assert.equal((await rules.inspect(game)).ok,true);
    assert.equal((await rules.inspect(game,{allowPendingKingCapture:false})).analysis.violations[0].kind,"halt-king-left-shuffle");
    const pawn=template.pieces.find(([x,y,p])=>p==="pawnsW"&&y===template.height-1),
      quiet={from:shift(pawn.slice(0,2)),to:shift([pawn[0],pawn[1]+1]),piece:"pawnsW",captured:null};
    assert.equal(await game.validatePattern(quiet.piece,quiet.from,quiet.to,null),true);
    assert.equal((await rules.inspect(game,{move:quiet})).analysis.violations[0].kind,"halt-king-left-shuffle","A distant White move cannot evade the immediate capture obligation.");
    const capture={from:shift([26,16]),to:shift([25,17]),piece:"pawnsW",captured:"kingsB"};
    assert.equal((await rules.inspect(game,{move:capture})).ok,true);
    assert.equal((await game.move(capture.from,capture.to)).ok,true);assert.equal((await rules.inspect(game)).ok,true);
  }
});

test("translated HALT keeps direct blockades and immediate pawn recaptures while allowing the archived guardian targets",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  const template=templates.find(t=>t.source==="state_caps/halt_state_top.txt"),origin=[300,100];
  const {rules}=componentFixture(template,origin),shift=at=>at.map((n,i)=>n+origin[i]);
  for(const at of [[25,15],[25,16]])assert.equal(await rules.staticCaptureRestriction(shift(at)),null);
  for(const [at,kind] of [[[26,22],"direct-blocker"],[[27,21],"pawn-recapture"]]){
    const restriction=await rules.staticCaptureRestriction(shift(at));
    assert.equal(restriction.kind,kind);assert.deepEqual(restriction.origin,shift([25,21]));
    assert.deepEqual(restriction.blocker,shift([26,22]));
  }
});

test("live HALT rejects an original rook's earlier outside move even after its return or capture",async()=>{
  const template={source:"state_caps/halt_state_top.txt",width:88,height:36,
    pieces:[[25,20,"rooksB"],[25,19,"kingsB"],[24,20,"pawnsB"],[26,20,"pawnsB"],[25,21,"pawnsB"],[23,18,"queensW"]]};
  for(const captured of [false,true]){
    const {game,rules}=componentFixture(template);
    for(const [from,to]of [[[25,19],[25,18]],[[25,20],[25,19]]]){game.turn="B";assert.equal((await game.move(from,to)).ok,true);}
    assert.equal((await rules.inspect(game)).ok,true,"Availability outside the pair alone is permitted.");
    const outside={from:[25,19],to:[24,19],piece:"rooksB",captured:null};
    assert.equal((await rules.inspect(game,{move:outside})).analysis.violations[0].kind,"halt-rook-left-shuffle");
    game.turn="B";assert.equal((await game.move(outside.from,outside.to)).ok,true);
    game.turn=captured?"W":"B";
    assert.equal((await game.move(captured?[23,18]:[24,19],captured?[24,19]:[25,19])).ok,true);
    const result=await rules.inspect(game);assert.equal(result.ok,false);assert.equal(result.analysis.recordedPly,3);
    assert.equal(result.analysis.violations[0].kind,"halt-rook-left-shuffle");
    assert.deepEqual(result.analysis.violations[0].origin,[25,20]);
    game.undo();game.undo();assert.equal((await rules.inspect(game)).ok,true,"Undo removes the offending history prefix.");
  }
});

test("live entrance exception captures a newly exposed bishop before Black's different moved pawn",async()=>{
  const template={source:"transitions/transition_entrance_r.txt",width:44,height:59,gateBishopGroups:[[[13,24]]],
    pieces:[[13,20,"queensW"],[12,21,"knightsW"],[13,22,"pawnsB"],[13,24,"bishopsB"],[14,25,"pawnsB"]]};
  const {game,store}=componentFixture(template),strategy=new WhiteStrategy(store);game.turn="B";
  assert.equal((await game.move([13,22],[12,21])).ok,true);
  const reply=await strategy.proposeCapture(game);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.from,[13,20]);assert.deepEqual(reply.to,[13,24]);assert.equal(reply.captured,"bishopsB");
  assert.equal((await strategy.play(game,reply)).ok,true);
});

test("a surviving entrance target is captured after an unrelated Black move in another component",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url))),template=templates.find(t=>t.source==="transitions/transition_entrance_r.txt");
  const {store:fixtureStore}=componentFixture(template);
  const remote={source:"synthetic/remote-pawn",width:5,height:5,pieces:[[0,3,"pawnsB"]]};
  const manifest={...fixtureStore.manifest,chunks:{"0,0":{file:"memory"},"1,0":{file:"memory"}}};
  const store=new PositionStore(manifest,[template,remote],"",{"0,0":[[0,0,0,0]],"1,0":[[1,1,600,0]]}),game=new SparseGame(store);
  game.dynamic.set("22,13","queensW");store.manifest.markers.whiteQueenStart=[22,13];game.turn="B";
  assert.equal((await game.move([22,15],[13,24])).ok,true);
  assert.equal((await game.move([22,13],[22,14])).ok,true,"Manual White play can leave the required capture outstanding.");
  assert.equal((await game.move([600,3],[600,2])).ok,true);
  const strategy=new WhiteStrategy(store),queries=[],original=store.componentsFor.bind(store);
  store.componentsFor=async bounds=>{queries.push(bounds);return original(bounds);};
  const reply=await strategy.proposeCapture(game);assert.equal(reply.ok,true,reply.reason);
  assert.deepEqual(reply.from,[12,23]);assert.deepEqual(reply.to,[13,24]);assert.equal(reply.authoredCaptureException,"transition-entrance-recapture");
  assert.ok(queries.every(bounds=>bounds.maxX-bounds.minX<=10&&bounds.maxY-bounds.minY<=10),"The live lookup reads only small local bands.");
});
