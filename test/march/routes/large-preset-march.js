import test from "node:test";
import assert from "node:assert/strict";
import {SparseGame} from "../../../src/chess/game.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {proposeDeviatorWait} from "../../../src/playback/deviator-wait.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {originalMarchSquare,victoryMarchState} from "../../../src/march/victory-march-state.js";
import {marchHistoryFailure} from "../../../src/march/victory-march-history.js";
import {marchTravellingSquares} from "../../../src/march/routes/victory-march-route.js";
import {continueOutside} from "../../../src/march/routes/victory-march-exterior.js";
import {presetStore} from "../../helpers/march-replay.js";

const stores=new Map();
async function replay(t,preset,input,attacks,limit,check){
  if(!stores.has(preset))stores.set(preset,await presetStore(preset));
  const store=stores.get(preset),game=new SparseGame(store);
  const playback=await MachinePlayback.attach(game,{requireWhiteInput:true});
  const white=new WhiteStrategy(store);
  t.after(()=>white.dispose());
  const start=Math.min(...attacks.keys())-1;
  while(game.history.length<start){
    if(playback.needsWhiteInput)assert.ok(playback.confirmWhiteInput(input).ok);
    const step=await playback.next(null,playback.needsInput?{value:13,squareOffset:3}:null);
    assert.ok(step.ok,step.message);
  }
  const invariants=await white.worldInvariants();
  while(!game.outcome&&game.history.length<limit){
    const ply=game.history.length+1;
    if(game.turn==="B"){
      const move=attacks.get(ply);
      const {from,to}=move?{from:move[0],to:move[1]}:await proposeDeviatorWait(game);
      const result=await game.move(from,to);assert.ok(result.ok,result.message);
    }else{
      const reply=await white.propose(game);
      assert.ok(reply.ok,ply+" "+reply.reason);
      const current=await check(game,reply,ply,white)??reply;
      const result=await white.play(game,current);assert.ok(result.ok,result.message);
    }
    const march=await victoryMarchState(game);
    if(march?.part)assert.equal(await marchHistoryFailure(game,march,()=>true,invariants),null);
  }
  return game;
}

test("the Simulator changes files after delayed register attacks force a second roof opening",async t=>{
  // Withhold two registers until the first opening. The second release
  // is above a diagonal crossing and has no direct descent to HALT.
  const attacks=new Map([
    [1540,[[-1896,-74388],[-25,-72517]]],
    [1570,[[-295,-364174],[143371,-220508]]],
    [1572,[[-94,-364053],[-174,-364053]]],
    [1574,[[-174,-364053],[143369,-220510]]],
  ]);
  let first,second,approach;
  const game=await replay(t,"game-simulator",1,attacks,1760,async(game,reply)=>{
    if(reply.marchStage==="leave-wall"&&reply.to[1]===65660){
      if(!first)first=reply.to;
      else {assert.ok(!second,"do not keep opening holes");second=reply.to;}
    }else if(second&&!approach){
      assert.deepEqual(reply.from,second);
      assert.equal(reply.marchStage,"bishop-lock");
      assert.notEqual(reply.to[0],second[0]);
      assert.equal(await game.pieceAt(...first),"queensW");
      approach=reply.to;
    }
  });
  assert.ok(first&&second&&approach);
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
});

test("a perimeter pawn vacates its file by capturing outside, then a second register takes it",async t=>{
  const attacks=new Map([
    [1620,[[-134,-364093],[-134,65686]]],
    [1622,[[-295,-364174],[143378,-364174]]],
    [1624,[[143378,-364174],[143378,-219601]]],
    [1626,[[-134,65686],[143378,65686]]],
    [1628,[[143378,65686],[143378,-219601]]],
  ]);
  const exits=[];
  const game=await replay(t,"game-simulator",2,attacks,1661,async(game,reply,ply)=>{
    if(ply===1625)assert.deepEqual(reply.from,[143377,-219602]);
    if(ply===1629)assert.deepEqual(reply.from,[143376,-219603]);
    if(reply.marchStage==="exterior"&&!exits.length){
      const march=await victoryMarchState(game);
      exits.push(...marchTravellingSquares(game,march));
    }
  });
  assert.equal(exits.length,2);
  assert.ok(exits.every(([x])=>x>=143377));
  const latest=await victoryMarchState(game);
  assert.notEqual(latest.part[2],143370,"the pair activates the roof");
});

test("a distant separated escort rejoins before a critical pawn clearance inside the HALT clock",async t=>{
  const attacks=new Map([
    [3152,[[-134,-289341],[-151,-289358]]],
    [3314,[[-151,-289358],[-151,43107]]],
    [3316,[[-151,43107],[-26,43107]]],
    [3318,[[-215,-289382],[-215,154624]]],
  ]);
  const game=await replay(t,"universal",2,attacks,3410,(game,reply,ply)=>{
    if(ply===3317)assert.equal(reply.captured,"queensB");
    if(ply===3319)assert.equal(reply.marchStage,"rejoin-escort");
    if(ply===3321){
      assert.equal(reply.marchStage,"halt-clock-release");
      assert.equal(reply.piece,"pawnsW");
    }
  });
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
});

test("a clock activated from inside before lock contact can resume after a remote escort reunion",async t=>{
  const attacks=new Map([
    [7342,[[-134,-66294],[-117,-66294]]],
    [7422,[[28,50],[29,51]]],
    [7424,[[27,51],[27,50]]],
    [7426,[[-117,-66294],[-117,43076]]],
    [7428,[[31,63],[31,62]]],
  ]);
  const game=await replay(t,"universal",1,attacks,7431,async(game,reply,ply)=>{
    if(ply===7423)assert.deepEqual([reply.to,reply.captured],[[29,51],"bishopsB"]);
    if(ply===7427)assert.deepEqual([reply.to,reply.captured],[[-117,43076],"queensB"]);
    if(ply===7429){
      assert.equal(reply.marchStage,"rejoin-escort");
      assert.deepEqual(reply.from,[-117,43076]);
    }
    if(ply===7431){
      assert.equal(reply.marchStage,"halt-clock-gate");
      assert.deepEqual(reply.from,[30,50]);
    }
  });
  assert.equal(game.history.length,7431);
});

test("a diagonal turn follows the exit whose receiving wall can actually open",async t=>{
  const attacks=new Map([[1790,[[39882,32605],[39881,32604]]]]);
  let arrival,release,lock;
  await replay(t,"universal",2,attacks,1865,async(game,reply,ply,white)=>{
    if(reply.marchStage==="diagonal-transit"&&reply.to[1]<200){
      arrival=reply.to;
      assert.ok(arrival[0]>reply.from[0],"avoid the defended pawn at the nearer entrance");
      const result=await white.play(game,reply);
      assert.ok(result.ok,result.message);
      game.undo();
      const again=await white.propose(game);
      assert.deepEqual([again.from,again.to],[reply.from,reply.to]);
      assert.equal((await white.play(game,reply)).ok,false,"Undo invalidates the first proposal");
      return again;
    }
    if(reply.marchStage==="diagonal-gate-release"&&!release){
      assert.deepEqual(reply.from,arrival);
      assert.equal(reply.captured,"pawnsB");
      release=reply.to;
    }
    if(reply.marchStage==="bishop-lock")lock=reply.to;
  });
  assert.ok(arrival&&release&&lock);
});

test("the other end of the turn has a boxed-in helper and a state queen with an open diagonal",async t=>{
  const attacks=new Map([[1792,[[39880,32603],[39881,32604]]]]);
  let state,opened;
  await replay(t,"universal",1,attacks,1855,(game,reply)=>{
    if(reply.marchStage==="diagonal-transit"){
      state=originalMarchSquare(game,reply.from,"queensW");
      assert.deepEqual(state,game.store.manifest.markers.whiteQueenStart);
    }
    if(reply.marchStage==="diagonal-gate-release"&&reply.captured==="pawnsB"){
      assert.deepEqual(originalMarchSquare(game,reply.from,"queensW"),state);
      opened=reply.to;
    }
  });
  assert.ok(state&&opened);
});

test("a forced bishop recapture in the receiving gate preserves the visitor's checked release",async t=>{
  const attacks=new Map([
    [792,[[26925,23388],[26925,23387]]],
    [794,[[26922,23385],[26927,23390]]],
    [796,[[26928,23390],[26928,23389]]],
    [798,[[26927,23389],[26927,23388]]],
    [800,[[26927,23388],[26927,23387]]],
    [802,[[26925,23387],[26925,23386]]],
    [804,[[26927,23387],[26927,23386]]],
    [806,[[26927,23386],[26927,23385]]],
    [808,[[26927,23385],[26927,23384]]],
    [822,[[50220,104],[50219,105]]],
    [824,[[50221,105],[50221,104]]]
  ]);
  let release=0;
  await replay(t,"universal",1,attacks,853,(_game,reply,ply)=>{
    if(ply===823)assert.deepEqual([reply.piece,reply.captured,reply.to],["bishopsW","bishopsB",[50219,105]]);
    if(ply===825)assert.deepEqual([reply.from,reply.to],[[50218,103],[50217,103]]);
    if(reply.marchStage==="diagonal-gate-release")release++;
    if(ply===853)assert.equal(reply.marchStage,"bishop-lock");
  });
  assert.equal(release,9);
});

test("a replacement side-wall queen crosses the hole while taking the last register",async t=>{
  const attacks=new Map([
    [6446,[[-215,-289382],[-215,-289365]]],
    [6448,[[-215,-289365],[-25,-289175]]],
    [6450,[[-174,73],[-174,-289026]]],
    [6452,[[-256,-289343],[-166426,-123173]]],
    [6454,[[-166426,-123173],[-174,43079]]],
    [6456,[[-174,43079],[-174,-289026]]],
  ]);
  let replacement;
  await replay(t,"universal",2,attacks,6461,(game,reply,ply)=>{
    if(ply===6457){
      assert.equal(reply.captured,"queensB");
      assert.deepEqual(reply.to,[-174,-289026]);
      replacement=originalMarchSquare(game,reply.from,"queensW");
    }
    if(ply===6459){
      assert.equal(reply.marchStage,"exterior");
      assert.deepEqual(originalMarchSquare(game,reply.from,"queensW"),replacement);
    }
  });
  assert.deepEqual(replacement,[-23,-289176]);
});

test("a neighboring strip can share the aperture of the live side-wall visitor",async t=>{
  const attacks=new Map([
    [1946,[[-335,234],[143371,-143472]]],
    [1948,[[-174,-364133],[-174,73]]],
    [1950,[[-174,73],[143373,-143474]]],
    [1952,[[-1816,-365615],[-1816,1715]]],
    [1954,[[-1816,1715],[143373,-143474]]],
  ]);
  const run=await replay(t,"game-simulator",3,attacks,1961,(game,reply,ply)=>{
    if(ply===1953)assert.equal(reply.marchStage,"breach-wall");
    if(ply===1955)assert.equal(reply.captured,"queensB");
    if(ply===1957)assert.equal(reply.marchStage,"clear-pawn-file");
  });
  assert.equal(run.history.at(-1).piece,"rooksW");
});

test("a later side-wall activation uses a new file once the earlier visitor has released the bottom wall",async t=>{
  const attacks=new Map([
    [2210,[[-174,-364133],[143371,-220588]]],
    [2212,[[-335,-364214],[-255,-364214]]],
    [2234,[[-1736,-365535],[143369,-365535]]],
    [2236,[[-255,-364214],[143372,-220587]]],
    [2238,[[143369,-365535],[143369,-364052]]],
  ]);
  const files=[];
  await replay(t,"game-simulator",3,attacks,2253,(game,reply,ply)=>{
    if(ply===2241){
      assert.equal(reply.marchStage,"side-wall");
      assert.deepEqual(originalMarchSquare(game,reply.from,"queensW"),[143372,-220588]);
      assert.deepEqual(reply.to,[143371,-220588]);
    }
    if(reply.marchStage==="breach-wall"){
      assert.equal(reply.captured,"pawnsB");
      files.push(reply.to[0]);
    }
  });
  assert.equal(new Set(files).size,2);
});

test("a side-wall recapturer returns below the floor after taking the last register",async t=>{
  const challenges=[
    [[-174,-364133],[-174,-364132]],[[-175,-364054],[-175,-364052]],
    [[67372,-364021],[67374,-364023]],[[67188,-364037],[67189,-364036]],
    [[67390,-364037],[67389,-364038]],[[67187,-364036],[67188,-364037]],
    [[67276,-364037],[67277,-364036]],[[67389,-364038],[67388,-364037]],
    [[67275,-364036],[67276,-364037]],[[67354,-364005],[67351,-364008]],
    [[67388,-364037],[67387,-364038]],[[67282,-364041],[67283,-364042]],
    [[67374,-364023],[67376,-364025]],[[-175,-364052],[-24,-363901]],
    [[-174,-364132],[-174,-364051]],[[365834,-365975],[1750,-365975]]
  ];
  const attacks=new Map(challenges.map((m,i)=>[660+2*i,m]));
  let queries=0;
  const result=await replay(t,"game-simulator",3,attacks,699,(game,reply,ply)=>{
    if(ply===691){
      assert.equal(reply.captured,"queensB");
      const read=game.store.componentsFor.bind(game.store);
      t.mock.method(game.store,"componentsFor",bounds=>{
        assert.ok(++queries<1000,"walked along the whole roof");
        return read(bounds);
      });
    }else if(ply===693){
      assert.equal(reply.marchStage,"exterior");
      assert.deepEqual(reply.from,[1750,-365975]);
      assert.ok(reply.to[0]<-44 && reply.to[1]<-364053);
    }
  });
  assert.equal(result.history.at(-1).captured,"pawnsB");
});

test("both side exits admit the lower exterior but exclude squares inside the perimeter",async t=>{
  const store=await presetStore("game-simulator"),game=new SparseGame(store);
  const read=store.componentsFor.bind(store);
  let queries=0;
  t.mock.method(store,"componentsFor",bounds=>{
    assert.ok(++queries<100,"looked for a different file without a possible departure");
    return read(bounds);
  });
  for(const sideExit of [-1,1])for(const below of [false,true]){
    const hole=[sideExit<0?-25:143371,-363902],at=[1750,below?-365975:-364000];
    game.reset();
    game.dynamic.set(at.join(),"queensW");
    const result=await continueOutside(game,{},{
      hole,sideExit,travellers:[at],exchange:{survivors:new Set([at.join()])},
      isCurrent:()=>true,accept:()=>true
    });
    assert.equal(result.ok,below,result.reason);
    if(below){
      assert.ok((result.move.to[0]-hole[0])*sideExit>0);
      assert.ok((await game.move(at,result.move.to)).ok);
    }
  }
});

test("the upper exit from a remote merger includes the flank pawn beyond the rook vacancy",async t=>{
  const attacks=new Map([
    [690,[[26866,23189],[26863,23186]]],
    [692,[[26863,23186],[26867,23190]]],
    [694,[[26865,23190],[26865,23189]]],
    [696,[[26865,23189],[26865,23188]]],
  ]);
  let release;
  await replay(t,"universal",1,attacks,723,(game,reply,ply)=>{
    if(ply===701){
      assert.equal(reply.marchStage,"leave-upper-wall");
      assert.equal(reply.captured,"pawnsB");
    }
    assert.notEqual(reply.marchStage,"transition-crossing");
    if(reply.marchStage==="diagonal-gate-release")release??=ply;
  });
  assert.ok(release<=713);
});

test("a remote turn uses its exit before a crossing between two defended entrances",async t=>{
  const attacks=new Map([[790,[[26924,23387],[26928,23383]]]]);
  let lock;
  await replay(t,"universal",1,attacks,867,(game,reply,ply)=>{
    assert.notEqual(reply.marchStage,"transition-crossing");
    if(reply.marchStage==="bishop-lock"&&reply.captured==="pawnsB")lock??=ply;
  });
  assert.ok(lock<=867);
});

test("staggered locks favor the passage toward HALT over a shorter move in the opposite direction",async t=>{
  const attacks=new Map([[7392,[[-256,-289343],[-256,-289340]]]]);
  let first,second;
  await replay(t,"universal",2,attacks,7483,(game,reply,ply)=>{
    if(reply.marchStage!=="bishop-lock" || reply.captured!=="pawnsB")return;
    if(reply.to[1]===76&&reply.to[0]===47057)first=ply;
    if(first&&reply.to[0]<47054&&reply.to[1]===48)second??=ply;
  });
  assert.ok(first&&second);
  assert.ok(second-first<=6,"the next rank is reachable in three White turns");
});

test("the first crossing uses a verified exit without repeated sorties toward a defended entrance",async t=>{
  const attacks=new Map([[690,[[26866,23189],[26862,23185]]]]);
  let transits=0,opened=false;
  await replay(t,"universal",1,attacks,837,(game,reply)=>{
    if(reply.marchStage==="diagonal-transit")transits++;
    if(reply.marchStage==="diagonal-gate-release")opened=true;
    assert.notEqual(reply.marchStage,"clock-pawn");
  });
  assert.ok(opened&&transits>0&&transits<=5);
});
