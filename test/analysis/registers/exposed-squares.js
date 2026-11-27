import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {analyzeExposedSquares,cachedExposedSquares,sequentialDefenderChain,whiteAttackedSquares,whiteCapturersOf,fixedOccupancyQueenAccess,createDefenderSafetyContext,defenderCaptureSafety,safeSequentialDefenderChain,classifyExposedDefense,exposedDefenseAt} from "../../../src/strategy/white/exposed-squares.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";
import {finiteMoves,finiteBlackReplies,boardMove} from "../../../src/chess/finite-review-board.js";
import {compileReleaseInvariants,checkReleaseInvariants} from "../../../src/analysis/components/release-invariants.js";
import {compileWhiteCapturePolicy,chooseWhiteCapture} from "../../../src/strategy/white/white-strategy.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url),"utf8"));
const black=templates.find(template=>template.source==="state_blocks/black_input_gate.txt");
const boardOf=template=>new Map(template.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
const key=point=>point.join(",");

test("the JZDEC bottom rook has three exposed assignments and can be approached through the former pawn diagonals",()=>{
  const bottom=templates.find(t=>t.source==="state_caps/jzdec_state_bottom.txt");
  const board=boardOf(bottom),analysis=cachedExposedSquares(bottom);
  assert.equal(board.get("264,39"),"bishopsW");
  assert.equal(board.get("265,39"),"rooksW");
  for(const square of ["264,40","266,40"]){
    assert.equal(analysis.attacked.has(square),false);
    assert.ok(analysis.safeReachable.has(square));
    assert.equal(analysis.defenses.has(square),false);
  }
  for(const [square,order] of [
    ["265,39",[[265,38],[265,37],[264,38],[266,38],[265,36]]],
    ["265,40",[[265,39],[265,38],[264,39],[266,39],[265,37]]],
    ["264,39",[[264,38],[263,39],[265,39],[264,37],[263,38]]],
    ["266,39",[[266,38],[265,39],[267,39],[266,37],[265,38]]],
  ]){
    const chain=analysis.defenses.get(square);
    assert.equal(chain.classification,"defended",square);
    assert.deepEqual(chain.defenders.map(d=>d.from),order,square);
  }
  assert.deepEqual(analysis.defendedByPiece.get("265,39"),new Set(["264,39","265,40","266,39"]));
});

test("BLACK exposure follows actual queen rays and reproduces the author's five defenders",()=>{
  const analysis=cachedExposedSquares(black);
  assert.equal(analysis.exposed.has("31,45"),true);
  assert.equal(analysis.exposed.has("30,45"),false);
  const chain=analysis.defenses.get("45,55");
  assert.equal(chain.complete,true);
  assert.deepEqual(chain.defenders.map(({from,piece})=>({from,piece})),[
    {from:[44,54],piece:"pawnsW"},{from:[43,53],piece:"queensW"},{from:[42,52],piece:"queensW"},
    {from:[41,51],piece:"queensW"},{from:[40,50],piece:"queensW"},
  ]);
  assert.equal(chain.totalManhattanDistance,30);
  assert.deepEqual(chain.defenders.map(defender=>defender.index),[1,2,3,4,5]);
  for(const defender of chain.defenders)assert.ok(analysis.defendedByPiece.get(key(defender.from)).has("45,55"));
  assert.equal(cachedExposedSquares(black),analysis,"immutable template analysis is reused");
});

test("the author's four BLACK anchors distinguish unsafe, defended, vulnerable and unexposed squares",()=>{
  const analysis=cachedExposedSquares(black);
  for(const [at,classification]of [["39,42","unsafe"],["38,41","defended"],["35,49","vulnerable"]]){
    assert.ok(analysis.exposed.has(at));assert.equal(analysis.defenses.get(at).classification,classification);
    assert.ok(analysis[classification].has(at));
    assert.equal(exposedDefenseAt(black,at.split(",").map(Number)).classification,classification);
  }
  assert.equal(analysis.exposed.has("31,43"),false);assert.equal(exposedDefenseAt(black,[31,43]),null);
  assert.deepEqual(analysis.classificationCounts,{defended:609,vulnerable:56,unsafe:2});
  assert.equal(Object.values(analysis.classificationCounts).reduce((sum,count)=>sum+count,0),analysis.exposed.size);
  assert.equal(analysis.defenses.get("35,49").defenders.length,2);
});

test("each sequential defender can legally capture a fresh queen on the same fixed target",()=>{
  const analysis=cachedExposedSquares(black),bounds=analysis.bounds;
  for(const chain of analysis.defenses.values()){
    const board=boardOf(black);board.set(key(chain.square),"queensB");
    for(const defender of chain.defenders){
      assert.equal(board.get(key(defender.from)),defender.piece);
      assert.ok(finiteMoves(defender.from,defender.piece,board,bounds).has(key(chain.square)),`${defender.from} -> ${chain.square}`);
      board.delete(key(defender.from)); // Black has recaptured this defender at the fixed target.
    }
  }
});

test("a Black arrival preserves the original exposed domain while current captures update its defenders",()=>{
  const initial=cachedExposedSquares(black),board=boardOf(black);board.set("45,55","queensB");
  const arrived=analyzeExposedSquares(black,{board,exposed:initial.exposed});
  assert.ok(arrived.exposed.has("45,55"));assert.equal(arrived.defenses.get("45,55").complete,true);
  board.delete("44,54");
  const afterCapture=analyzeExposedSquares(black,{board,exposed:initial.exposed});
  assert.ok(afterCapture.exposed.has("45,55"));assert.deepEqual(afterCapture.defenses.get("45,55").defenders[0].from,[43,53]);
  assert.ok(analyzeExposedSquares(black,{board}).exposed.has("45,55"),"omitting the cached domain still uses original template geometry");
});

test("fixed-target minimum total distance agrees with an exhaustive independent capture oracle",()=>{
  const bounds={minX:0,minY:0,maxX:8,maxY:8},target=[4,4];let seed=0x591315;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
  const pieces=["queensW","bishopsW","rooksW","pawnsW","knightsW","kingsW","pawnsB"];
  const exhaustive=(board,count)=>{
    if(!count)return {length:0,distance:0};let best={length:0,distance:0};
    for(const[square,piece]of board)if(piece.endsWith("W")){
      const from=square.split(",").map(Number);if(!finiteMoves(from,piece,board,bounds).has(key(target)))continue;
      const next=new Map(board);next.delete(square);const tail=exhaustive(next,count-1);
      const candidate={length:tail.length+1,distance:tail.distance+Math.abs(from[0]-4)+Math.abs(from[1]-4)};
      if(candidate.length>best.length||(candidate.length===best.length&&candidate.distance<best.distance))best=candidate;
    }
    return best;
  };
  for(let fixture=0;fixture<100;fixture++){
    const board=new Map([[key(target),"queensB"]]);
    for(let actor=0;actor<10;actor++){const square=`${random()%9},${random()%9}`;if(square!==key(target))board.set(square,pieces[random()%pieces.length]);}
    const actual=sequentialDefenderChain(board,target,{bounds,count:5}),expected=exhaustive(board,5);
    assert.equal(actual.defenders.length,expected.length);assert.equal(actual.totalManhattanDistance,expected.distance);
  }
});

test("attack geometry includes friendly occupied endpoints, pawn diagonals and genuine blockers",()=>{
  const board=new Map([["1,1","queensW"],["3,1","pawnsW"],["1,3","pawnsB"],["4,4","pawnsW"]]);
  const attacks=whiteAttackedSquares(board,{minX:0,minY:0,maxX:6,maxY:6});
  assert.ok(attacks.has("3,1"));assert.equal(attacks.has("4,1"),false);
  assert.ok(attacks.has("1,3"));assert.equal(attacks.has("1,4"),false);
  assert.ok(attacks.has("3,5"));assert.ok(attacks.has("5,5"));
  assert.equal(whiteCapturersOf(board,[4,1],{bounds:{minX:0,minY:0,maxX:6,maxY:6}}).length,0);
});

test("transition components are excluded, while top state caps admit only southern access",()=>{
  const transition=templates.find(template=>template.source==="transitions/transition_exit.txt"),excluded=analyzeExposedSquares(transition);
  assert.equal(excluded.excluded,true);assert.equal(excluded.exposed.size,0);
  const top=templates.find(template=>template.source==="state_caps/inc_state_top.txt"),analysis=analyzeExposedSquares(top);
  assert.deepEqual(analysis.accessEdges,["south"]);
  assert.equal([...analysis.safeReachable].some(square=>Number(square.split(",")[1])>=top.height),false);
});

test("safe access may cross an attacked edge without landing",()=>{
  const template={source:"state_caps/test_state_top.txt",width:5,height:5,pieces:[[1,1,"pawnsW"],[3,2,"knightsW"]]};
  const access=fixedOccupancyQueenAccess(template);
  assert.ok(access.attacked.has("2,0"));assert.ok(access.safeReachable.has("2,1"));assert.ok(access.exposed.has("2,2"));
  const analysis=analyzeExposedSquares(template);
  assert.ok(analysis.safeReachable.has("0,0"));assert.equal(analysis.exposed.has("0,0"),false);
});

test("capture-inclusive exposure preserves a final defender when removing every safe piece would lose it",()=>{
  const template={source:"test/pinned.txt",width:7,height:7,pieces:[
    [1,0,"pawnsW"],[6,4,"knightsW"],[3,3,"bishopsW"],[4,0,"pawnsB"],[4,3,"rooksW"],
    [3,5,"pawnsB"],[6,6,"pawnsB"],[2,5,"pawnsB"],[6,1,"pawnsB"],[3,4,"pawnsB"],[3,1,"pawnsB"],
    [5,1,"pawnsB"],[5,0,"pawnsB"],[2,0,"pawnsB"],[6,0,"pawnsB"],[5,4,"pawnsB"],[1,5,"pawnsB"],
    [5,3,"pawnsB"],[0,0,"pawnsB"],
  ]};
  assert.equal(fixedOccupancyQueenAccess(template).exposed.has("4,4"),false);
  const analysis=analyzeExposedSquares(template,{regions:{corridors:new Set()}}),witness=analysis.exposureWitnesses.get("4,4");
  assert.ok(analysis.exposed.has("4,4"));assert.deepEqual(witness.pinnedDefender,[3,3]);
  const board=boardOf(template);
  for(const round of witness.captureRounds)for(const capture of round){
    assert.equal(board.get(key(capture.square)),capture.piece);
    assert.equal(whiteCapturersOf(board,capture.square,{bounds:analysis.bounds}).length,0);
    board.delete(key(capture.square));
  }
  assert.deepEqual(whiteCapturersOf(board,[4,4],{bounds:analysis.bounds}).map(actor=>actor.from),[[3,3]]);
  assert.equal(fixedOccupancyQueenAccess(template,{board}).exposed.has("4,4"),true);
});

test("polynomial pinned closure matches exhaustive safe-capture subsets on finite boards",()=>{
  let seed=987652;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed;};
  const kinds=["pawnsW","knightsW","bishopsW","rooksW","queensW"];
  for(let fixture=0;fixture<50;fixture++){
    const pieces=new Map();
    for(let actor=0;actor<15;actor++)pieces.set(`${random()%6},${random()%6}`,actor<5?kinds[random()%kinds.length]:"pawnsB");
    const template={source:"test/closure.txt",width:6,height:6,pieces:[...pieces].map(([at,piece])=>[...at.split(",").map(Number),piece])};
    const pending=[{board:boardOf(template),removed:[]}],seen=new Set([""]),expected=new Set();
    for(let cursor=0;cursor<pending.length;cursor++){
      const {board,removed}=pending[cursor],access=fixedOccupancyQueenAccess(template,{board});
      for(const at of access.exposed)expected.add(at);
      for(const at of access.safeCaptureCandidates){
        const nextRemoved=[...removed,at].sort(),id=nextRemoved.join(";");if(seen.has(id))continue;
        seen.add(id);const next=new Map(board);next.delete(at);pending.push({board:next,removed:nextRemoved});
      }
    }
    const actual=analyzeExposedSquares(template,{regions:{corridors:new Set()},defenderCount:1});
    assert.deepEqual([...actual.exposed].sort(),[...expected].sort(),`capture subset fixture ${fixture}`);
  }
});

test("BLACK's corrected interface retains its exposed defenses and original blue exclusions",()=>{
  const regions=deviationRegions(black),analysis=cachedExposedSquares(black);
  for(const y of [49,50])assert.equal(regions.corridors.has(`35,${y}`),false);
  for(const y of Array.from({length:29},(_,index)=>51+index))assert.ok(analysis.defenses.get(`35,${y}`)?.complete);
  assert.ok(analysis.defenses.get("31,44")?.complete);
  assert.ok(analysis.safeCaptureCandidates.size>0,"unguarded White approach captures must not be silently assumed absent");
});

const rookFixture=()=>({source:"test/rook-blockade.txt",width:10,height:10,pieces:[
  [3,7,"rooksB"],[2,7,"pawnsB"],[4,7,"pawnsB"],[3,6,"pawnsB"],[3,8,"pawnsB"],
  [2,6,"pawnsW"],[3,5,"pawnsW"],[4,6,"pawnsW"],[5,5,"bishopsW"],
  [6,4,"queensW"],[7,3,"queensW"],[8,2,"queensW"],[9,1,"queensW"],
]});

test("a defender must not unblock the Black pawn that holds an original immobile rook",()=>{
  const template=rookFixture(),board=boardOf(template);board.set("4,6","queensB");
  const context=createDefenderSafetyContext(template,{board}),pawn={from:[3,5],to:[4,6],piece:"pawnsW",captured:"queensB"};
  const unsafe=defenderCaptureSafety(board,pawn,{context});
  assert.equal(unsafe.ok,false);assert.deepEqual(unsafe.reply.from,[3,6]);assert.deepEqual(unsafe.reply.to,[3,5]);
  assert.deepEqual(unsafe.violations[0].origin,[3,7]);
  const bishop={from:[5,5],to:[4,6],piece:"bishopsW",captured:"queensB"};
  assert.equal(defenderCaptureSafety(board,bishop,{context}).ok,true);
  const chain=safeSequentialDefenderChain(board,[4,6],{context,bounds:{minX:0,minY:0,maxX:9,maxY:9}});
  assert.equal(chain.complete,true);assert.equal(chain.safety.geometricChainRejected,true);
  assert.equal(chain.classification,"defended");
  assert.deepEqual(chain.defenders.map(defender=>defender.from),[[5,5],[6,4],[7,3],[8,2],[9,1]]);
  assert.equal(chain.totalManhattanDistance,30);
});

test("a pawn-threatened target with five safe defenders needs a safe sixth alternative",()=>{
  const template=rookFixture();
  template.width=11;
  template.pieces.push([5,7,"pawnsB"]); // Attacks the White pawn already on (4,6).
  const unsafe=cachedExposedSquares(template).defenses.get("4,6");
  assert.equal(unsafe.requiredDefenders,6);
  assert.equal(unsafe.geometricDefenderCount,6);
  assert.equal(unsafe.defenders.length,5);
  assert.equal(unsafe.classification,"unsafe");
  assert.deepEqual(unsafe.safety.rejectedCapture.from,[3,5]);

  const deeper={...template,pieces:[...template.pieces,[10,0,"queensW"]]};
  const alternative=cachedExposedSquares(deeper).defenses.get("4,6");
  assert.ok(alternative.safety.geometricChainRejected);
  assert.equal(alternative.classification,"defended");
  assert.deepEqual(alternative.defenders.map(actor=>actor.from),[[5,5],[6,4],[7,3],[8,2],[9,1],[10,0]]);
});

test("a doubly pawn-attacked target needs seven safe defenders even when seven pieces can reach it",()=>{
  const template={source:"test/seventh-defender",width:11,height:9,pieces:[
    [2,6,"rooksB"],[1,6,"pawnsB"],[2,5,"pawnsB"],[2,7,"pawnsB"],[3,6,"pawnsB"],
    [1,5,"pawnsB"],[2,4,"pawnsB"],[3,7,"pawnsB"],[5,7,"pawnsB"],
    [3,5,"pawnsW"],[4,6,"pawnsW"],[5,5,"bishopsW"],...[1,2,3,4,5].map(i=>[5+i,5-i,"queensW"]),
  ]};
  // Vacating (3,5) lets the pawn on (3,6) push and free the rook on (2,6).
  const unsafe=cachedExposedSquares(template).defenses.get("4,6");
  assert.equal(unsafe.geometricDefenderCount,7);
  assert.equal(unsafe.defenders.length,6);
  assert.deepEqual(unsafe.safety.rejectedCapture.from,[3,5]);
  assert.equal(unsafe.classification,"unsafe");
  assert.equal(unsafe.reason,"no-seven-safe-defender-chain");

  const extraQueen={...template,pieces:[...template.pieces,[4,0,"queensW"]]};
  const safe=cachedExposedSquares(extraQueen).defenses.get("4,6");
  assert.equal(safe.classification,"defended");
  assert.equal(safe.defenders.length,7);
  assert.ok(safe.defenders.some(actor=>key(actor.from)==="4,0"));
  assert.ok(safe.defenders.every(actor=>key(actor.from)!=="3,5"));
});

test("geometric five-deep coverage is unsafe when no five safe captures preserve the blockade",()=>{
  const template=rookFixture();template.pieces=template.pieces.filter(([x,y])=>x!==9||y!==1);
  const board=boardOf(template);board.set("4,6","queensB");
  const chain=safeSequentialDefenderChain(board,[4,6],{context:createDefenderSafetyContext(template,{board}),bounds:{minX:0,minY:0,maxX:9,maxY:9}});
  assert.equal(chain.geometricDefenderCount,5);assert.equal(chain.complete,false);assert.equal(chain.defenders.length,4);
  assert.equal(chain.classification,"unsafe");
  assert.equal(chain.reason,"no-five-safe-defender-chain");
});

test("an entirely safe short chain is vulnerable, while safety reducing even a short chain is unsafe",()=>{
  const template={source:"test/short-defenders.txt",width:8,height:8,pieces:[[3,3,"pawnsW"],[5,3,"pawnsW"]]},board=boardOf(template);
  const chain=safeSequentialDefenderChain(board,[4,4],{context:createDefenderSafetyContext(template),bounds:{minX:0,minY:0,maxX:7,maxY:7}});
  assert.equal(chain.complete,false);assert.equal(chain.defenders.length,2);assert.equal(chain.geometricDefenderCount,2);
  assert.equal(chain.classification,"vulnerable");
  assert.equal(classifyExposedDefense({...chain,defenders:chain.defenders.slice(0,1)}),"unsafe");
  assert.equal(classifyExposedDefense({...chain,defenders:[],geometricDefenderCount:0}),"vulnerable");
});

test("an originally unsafe target stays forbidden after a changed board supplies a safe complete chain",()=>{
  const template=rookFixture();template.pieces=template.pieces.filter(([x,y])=>x!==9||y!==1);
  const original=cachedExposedSquares(template),target=[4,6],at=key(target),board=boardOf(template);
  assert.equal(original.defenses.get(at).classification,"unsafe");
  const capture={side:"W",from:[2,6],to:[3,7],piece:"pawnsW",captured:"rooksB"};
  board.delete("2,6");board.set("3,7","pawnsW");board.set(at,"queensB");
  const chain=exposedDefenseAt(template,target,{board,history:[capture]});
  assert.equal(chain.captureAssessment,"forbidden-by-original-classification");assert.equal(chain.practicalChain,null);
  assert.equal(chain.classification,"unsafe");assert.equal(chain.unsafeInOriginalPosition,true);
  for(const suppliedDomain of [undefined,original.exposed]){
    const current=analyzeExposedSquares(template,{board,history:[capture],exposed:suppliedDomain});
    assert.ok(current.unsafe.has(at));assert.equal(current.defended.has(at),false);
    for(const targets of current.defendedByPiece.values())assert.equal(targets.has(at),false,"no unsafe target is assigned to a defender");
  }
});

test("BLACK's two geometric six-defender holes are unsafe when their pawn recapture frees the original bishop",()=>{
  const analysis=cachedExposedSquares(black),baseline=compileReleaseInvariants(black);
  for(const square of [[39,41],[39,42]]){
    const chain=analysis.defenses.get(key(square));
    assert.equal(chain.requiredDefenders,6);assert.equal(chain.geometricDefenderCount,6);assert.equal(chain.complete,false);assert.equal(chain.defenders.length,0);
    assert.equal(chain.classification,"unsafe");assert.equal(chain.unsafeInOriginalPosition,true);
    assert.equal(chain.reason,"no-six-safe-defender-chain");
    assert.deepEqual(chain.safety.violations[0].origin,[37,43]);assert.deepEqual(chain.safety.reply.from,[38,42]);
    const board=boardOf(black);board.set(key(square),"queensB");
    const capture={...chain.safety.rejectedCapture,side:"W"},after=boardMove(board,capture.from,capture.to).board;
    assert.equal(checkReleaseInvariants(after,{baseline,history:[capture]}).ok,true,"the pawn problem is not an immediate White-move liberation");
    const reply=chain.safety.reply,next=boardMove(after,reply.from,reply.to).board;
    assert.ok(finiteMoves(reply.from,reply.piece,after,analysis.bounds).has(key(reply.to)));
    assert.ok(checkReleaseInvariants(next,{baseline,history:[capture,reply]}).violations.some(violation=>violation.kind==="initially-immobile-black-piece-mobile"&&key(violation.origin)==="37,43"));
  }
});

test("formerly mobile Black bishops are not promoted to the immobile original baseline",()=>{
  const template={source:"test/mobile.txt",width:6,height:6,pieces:[[1,1,"bishopsB"],[2,2,"pawnsW"]]},board=boardOf(template);
  board.set("3,3","queensB");
  assert.equal(defenderCaptureSafety(board,{from:[2,2],to:[3,3],piece:"pawnsW"},{template}).ok,true);
});

test("ordinary White recapture stops the pawn enabled by two INC-bottom exposed defenders",()=>{
  const template=templates.find(item=>item.source==="state_caps/inc_state_bottom.txt");
  const analysis=cachedExposedSquares(template),chain=analysis.defenses.get("10,51");
  const baseline=compileReleaseInvariants(template),policy=compileWhiteCapturePolicy(template),history=[];
  let board=boardOf(template);
  assert.equal(chain.complete,true);
  assert.deepEqual(chain.defenders.slice(0,2).map(defender=>defender.from),[[9,50],[11,50]]);
  assert.equal(finiteMoves([11,51],"pawnsB",board,analysis.bounds).has("11,50"),false);
  for(const defender of chain.defenders.slice(0,2)){
    // A fresh register queen arrives on the same exposed target each time.
    const arrival={side:"B",from:[10,template.height+1],to:[10,51],piece:"queensB",captured:board.get("10,51")??null};
    board.set("10,51","queensB");history.push(arrival);
    const capture={side:"W",from:defender.from,to:[10,51],piece:defender.piece,captured:"queensB"};
    assert.ok(finiteMoves(capture.from,capture.piece,board,analysis.bounds).has("10,51"));
    board=boardMove(board,capture.from,capture.to).board;history.push(capture);
    assert.equal(checkReleaseInvariants(board,{baseline,history}).ok,true);
  }
  const advance={side:"B",from:[11,51],to:[11,50],piece:"pawnsB",captured:null};
  assert.ok(finiteMoves(advance.from,advance.piece,board,analysis.bounds).has("11,50"));
  board=boardMove(board,advance.from,advance.to).board;history.push(advance);
  assert.equal(checkReleaseInvariants(board,{baseline,history}).ok,true);
  const response=chooseWhiteCapture(board,advance,policy,{history});
  assert.equal(response.ok,true);assert.equal(response.piece,"rooksW");
  assert.deepEqual(response.from,[11,49]);assert.deepEqual(response.to,[11,50]);
  assert.ok(finiteMoves(response.from,response.piece,board,analysis.bounds).has("11,50"));
  board=boardMove(board,response.from,response.to).board;history.push({side:"W",...response});
  assert.equal(checkReleaseInvariants(board,{baseline,history}).ok,true);
  assert.equal(board.get("11,50"),"rooksW");
  // Without this White reply, repeated pawn advances/captures can eventually
  // remove WP(10,31), allow BP(10,32) to advance, and free original BB(11,33).
  // The next-reply guarantee is not an arbitrary Black-only closure proof.
});

test("indexed safety agrees with complete local Black-reply checks for every candidate in the rook fixture",()=>{
  const template=rookFixture(),original=boardOf(template),baseline=compileReleaseInvariants(template),bounds={minX:-1,minY:-1,maxX:10,maxY:10};
  for(const target of [[4,6],[2,6],[4,5],[5,6],[1,5]]){
    if(original.get(key(target))?.endsWith("B"))continue;
    const board=new Map(original);board.set(key(target),"queensB");
    const context=createDefenderSafetyContext(template,{board});
    for(const defender of whiteCapturersOf(board,target,{bounds})){
      const capture={from:defender.from,to:target,piece:defender.piece,captured:"queensB",side:"W"},after=boardMove(board,defender.from,target).board;
      let safe=checkReleaseInvariants(after,{baseline,history:[capture]}).ok;
      for(const reply of finiteBlackReplies(after,bounds))if(reply.piece!=="queensB"){
        const next=boardMove(after,reply.from,reply.to).board;
        if(checkReleaseInvariants(next,{baseline,history:[capture,reply]}).violations.some(item=>item.kind.startsWith("initially-immobile-")))safe=false;
      }
      assert.equal(defenderCaptureSafety(board,capture,{context}).ok,safe,`${defender.from} -> ${target}`);
    }
  }
});
