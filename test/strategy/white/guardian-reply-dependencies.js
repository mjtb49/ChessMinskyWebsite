import test from "node:test";
import assert from "node:assert/strict";
import {compileReleaseInvariants,checkReleaseInvariants,immobileBlackReplyOrigins,pieceMobilityOffsets} from "../../../src/analysis/components/release-invariants.js";
import {finiteBlackReplies,boardMove,squarePoint} from "../../../src/chess/finite-review-board.js";

test("guardian dependency filtering preserves every immobility violation across deterministic varied boards",()=>{
  let seed=0x5c31af,checked=0,skipped=0,threats=0;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
  const kinds=["queensB","rooksB","bishopsB","knightsB","kingsB"];
  for(let trial=0;trial<240;trial++){
    const piece=kinds[trial%kinds.length],board=new Map([["4,4",piece]]);
    for(const [dx,dy]of pieceMobilityOffsets(piece))board.set(`${4+dx},${4+dy}`,"pawnsB");
    for(let i=0;i<25;i++){
      const at=`${Math.floor(random()*10)},${Math.floor(random()*10)}`;
      if(!board.has(at))board.set(at,[...kinds,"pawnsB","pawnsW"][Math.floor(random()*7)]);
    }
    const template={source:"synthetic/blocker-filter.txt",width:10,height:10,pieces:[...board].map(([at,p])=>[...squarePoint(at),p])};
    const baseline=compileReleaseInvariants(template),options={baseline,history:[]};
    assert.equal(checkReleaseInvariants(board,options).ok,true);
    const origins=immobileBlackReplyOrigins(board,options);
    for(const reply of finiteBlackReplies(board,{minX:0,minY:0,maxX:9,maxY:9})){
      const after=boardMove(board,reply.from,reply.to);
      const violations=checkReleaseInvariants(after.board,{baseline,history:[reply]}).violations.filter(v=>v.kind.startsWith("initially-immobile"));
      checked++;if(!origins.has(reply.from.join())){skipped++;assert.deepEqual(violations,[],JSON.stringify({trial,reply}));}
      if(violations.length)threats++;
    }
  }
  assert.equal(checked,32152);assert.equal(skipped,31250);assert.equal(threats,902);
});

test("captured original actors and the authored HALT rook do not acquire blocker dependencies",()=>{
  const board=new Map([["4,4","rooksB"],["4,3","pawnsB"],["4,5","pawnsB"],["3,4","pawnsB"],["5,4","pawnsB"],["0,0","queensW"],["7,7","queensB"]]);
  const baseline=compileReleaseInvariants({source:"synthetic/identity.txt",pieces:[...board].map(([at,p])=>[...squarePoint(at),p])});
  assert.equal(immobileBlackReplyOrigins(board,{baseline}).size,4);
  const captured=boardMove(board,[0,0],[4,4]),replacement=boardMove(captured.board,[7,7],[4,4]);
  assert.deepEqual([...immobileBlackReplyOrigins(replacement.board,{baseline,history:[captured.move,replacement.move]})],[]);
  const rook=baseline.actors.find(a=>a.id==="4,4");
  const shuffleBaseline={...baseline,actors:[{...rook,rookShuffle:{squares:[[4,4],[4,3]]}}]};
  assert.deepEqual([...immobileBlackReplyOrigins(board,{baseline:shuffleBaseline})],[]);
});

test("the coordinate cache preserves fresh arrays and Number parsing through eviction",()=>{
  for(const key of ["1,2","-300,400","1e3,-02","","foo,3","1,2,3"]){
    const expected=key.split(",").map(Number),first=squarePoint(key);
    assert.deepEqual(first,expected);first[0]=999;
    assert.deepEqual(squarePoint(key),expected);assert.notEqual(squarePoint(key),squarePoint(key));
  }
  for(let i=0;i<33000;i++)assert.deepEqual(squarePoint(`${i},-1`),[i,-1]);
  assert.deepEqual(squarePoint("1,2"),[1,2]);
});
