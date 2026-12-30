import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {SparseGame,lockPlaybackMove} from "../../../src/chess/game.js";
import {preparePieceHistory} from "../../../src/chess/piece-origins.js";
import {gateGuardObligations,gateGuardPawnRules,classifyBlackPawnObligation,classifyExistingGateGuardObligation} from "../../../src/analysis/components/black-deviation-obligations.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
const boardOf=template=>new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
const key=p=>p.join(",");

test("every explicit deferred guard push matches its original pawn and authored bishop geometry",()=>{
  for(const record of Object.values(gateGuardObligations)) {
    const template=templates.find(t=>t.source===record.source),boardBefore=boardOf(template);
    assert.deepEqual(gateGuardPawnRules(template),record.guards,record.source);
    for(const rule of record.guards) {
      assert.equal(boardBefore.get(key(rule.from)),"pawnsB");
      assert.equal(boardBefore.has(key(rule.to)),false);
      assert.deepEqual(rule.to,[rule.from[0],rule.from[1]-1]);
      assert.ok(rule.bishopSquares.some(([x,y])=>y===rule.to[1]&&Math.abs(x-rule.to[0])===1),rule.binding);
      const result=classifyBlackPawnObligation(template,{piece:"pawnsB",from:rule.from,to:rule.to,captured:null},{boardBefore});
      assert.equal(result?.status,"deferred",`${record.source}: ${key(rule.from)}`);
      assert.equal(result.kind,"gate-guard-pawn-push");assert.deepEqual(result.manuscript.texLines,[291,324]);
    }
  }
});

test("guard-pawn exception refuses captures, later pushes, replacements, sacrifices, and changed geometry",()=>{
  const template=templates.find(t=>t.source==="state_caps/inc_state_top.txt"),boardBefore=boardOf(template);
  const move={piece:"pawnsB",from:[17,41],to:[17,40],captured:null};
  const classify=(m=move,options={})=>classifyBlackPawnObligation(template,m,{boardBefore,...options});
  assert.equal(classify()?.status,"deferred");
  assert.equal(classify({...move,captured:"queensW"}),null);
  assert.equal(classify({...move,from:[17,40],to:[17,39]}),null);
  assert.equal(classify({...move,from:[18,41],to:[18,40]}),null);
  assert.equal(classify(move,{history:[{piece:"pawnsB",from:[17,41],to:[17,40]}]}),null);
  assert.equal(classify(move,{history:[{piece:"queensB",from:[-1,0],to:[0,0],deploy:true}]}),null);
  for(const sacrifices of [1,2,3])assert.equal(classify(move,{history:Array.from({length:sacrifices},()=>
    ({piece:"queensW",from:[-2,-2],to:[-1,-1],captured:"queensB"}))}),null,"Sacrifice release probes keep strict recapture requirements");
  const damaged=new Map(boardBefore),white=template.pieces.find(p=>p[2]==="queensW");damaged.delete(key(white.slice(0,2)));
  assert.equal(classify(move,{boardBefore:damaged}),null);
  const wrongPhase=new Map(boardBefore);wrongPhase.delete("16,40");wrongPhase.set("15,39","bishopsB");
  assert.equal(classify(move,{boardBefore:wrongPhase}),null);
  const altered={...template,pieces:template.pieces.filter(p=>key(p.slice(0,2))!==key(white.slice(0,2)))};
  assert.equal(classifyBlackPawnObligation(altered,move,{boardBefore:damaged}),null);
});

test("an intact authored bishop phase retains the guard-pawn's deferred obligation",()=>{
  const template=templates.find(t=>t.source==="state_caps/inc_state_top.txt"),boardBefore=boardOf(template);
  boardBefore.delete("16,40");boardBefore.set("12,36","bishopsB");
  const move={piece:"pawnsB",from:[17,41],to:[17,40],captured:null};
  for(const history of [[],[{piece:"bishopsB",from:[16,40],to:[12,36],captured:null}]])
    assert.equal(classifyBlackPawnObligation(template,move,{boardBefore,history})?.status,"deferred");
});

test("a late original guard push follows only its placement's bishop phases and retains remote captures",()=>{
  const template=templates.find(t=>t.source==="state_caps/inc_state_top.txt");
  const boardBefore=boardOf(template), offset=[65868,-17];
  const move={piece:"pawnsB",from:[17,41],to:[17,40]};
  boardBefore.delete("16,40");boardBefore.set("12,36","bishopsB");
  const shifted=([x,y])=>[x+offset[0],y+offset[1]];
  const elsewhere={piece:"queensW",from:[16,40],to:[12,36]};
  const gate={piece:"bishopsB",from:shifted([16,40]),to:shifted([12,36])};
  const push={piece:"pawnsB",from:shifted(move.from),to:shifted(move.to)};
  const history=Array(239317).fill(elsewhere);
  history.push(gate,push);
  const classify=()=>classifyBlackPawnObligation(template,move,{boardBefore,history,
    historyEnd:history.length-1,historyOffset:offset});
  assert.equal(classify()?.status,"deferred");
  history[0]={...elsewhere,captured:"rooksB"};
  assert.equal(classify(),null);
  history[0]={...elsewhere,to:shifted(move.from)};
  assert.equal(classify(),null);
  history[0]=elsewhere;
  history[history.length-2]={...gate,piece:"queensW"};
  assert.equal(classify(),null);
});

test("an indexed guard check keeps earlier gate visits, the editable tail and replaced playback moves",()=>{
  const template=templates.find(t=>t.source==="state_caps/inc_state_top.txt"),boardBefore=boardOf(template);
  const move={piece:"pawnsB",from:[17,41],to:[17,40]},game=new SparseGame({manifest:{}});
  game.compactUndo=true;
  const history=game.history;
  for(let i=0;i<4641;i++){
    const [from,to,piece]=i===21?[[16,40],[12,36],"bishopsB"]:i%2?
      [[1000,i],[1002,i+2],"bishopsB"]:[[1050,i/2],[1050,i/2+1],"pawnsW"];
    assert.ok(game.recordedMove(from,to,piece).ok);lockPlaybackMove(history.at(-1));
  }
  history.push(move);
  const lookup=preparePieceHistory(history);
  const check=()=>classifyBlackPawnObligation(template,move,{boardBefore,history,historyEnd:history.length-1,lookup});
  assert.equal(check(),null,"the original bishop moved in an earlier interval");
  boardBefore.delete("16,40");boardBefore.set("12,36","bishopsB");
  assert.equal(check()?.status,"deferred");
  for(const i of [0,2750,4640]){
    const saved=history[i];
    history[i]={...saved,captured:"rooksW"};assert.equal(check(),null);
    history[i]={...saved,to:move.from};assert.equal(check(),null);
    history[i]=saved;
  }
  assert.equal(check()?.status,"deferred");
});

test("audit distinguishes an already-mobile original guard after sacrifices from a newly released pawn",()=>{
  const template=templates.find(t=>t.source==="state_caps/inc_state_top.txt"),initialBoard=boardOf(template),boardBefore=new Map(initialBoard);
  const move={piece:"pawnsB",from:[17,41],to:[17,40],captured:null};
  const removedQueen=template.pieces.find(p=>p[2]==="queensW");boardBefore.delete(key(removedQueen.slice(0,2)));
  for(const count of [1,2,3]) {
    const history=Array.from({length:count},(_,i)=>({piece:"queensW",from:[-2,i],to:[-1,i],captured:"queensB"}));
    const options={initialBoard,boardBefore,history};
    const obligation=classifyExistingGateGuardObligation(template,move,options);
    assert.equal(obligation?.status,"deferred");assert.equal(obligation.kind,"existing-gate-guard-push");
    assert.equal(obligation.contextVerified,false);assert.match(obligation.reason,/not certified safe/);
    assert.equal(classifyBlackPawnObligation(template,move,options),null,"Runtime does not claim altered-context safety");
    assert.equal(classifyExistingGateGuardObligation(template,{...move,releaseProbe:true},options),null,
      "Newly legal post-sacrifice release moves retain the strict recapture requirement");
  }
  const options={initialBoard,boardBefore};
  for(const moved of [{...move,captured:"queensW"},{...move,from:[17,40],to:[17,39]}])
    assert.equal(classifyExistingGateGuardObligation(template,moved,options),null);
  assert.equal(classifyExistingGateGuardObligation(template,move,{...options,history:[{piece:"queensB",from:[0,0],to:move.from,captured:"pawnsB"}]}),null);
  assert.equal(classifyExistingGateGuardObligation(template,move,{...options,history:[move]}),null);
  const initiallyBlocked=new Map(initialBoard);initiallyBlocked.set(key(move.to),"queensW");
  assert.equal(classifyExistingGateGuardObligation(template,move,{...options,initialBoard:initiallyBlocked}),null);
});
