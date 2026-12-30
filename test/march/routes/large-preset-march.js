import test from "node:test";
import assert from "node:assert/strict";
import {SparseGame} from "../../../src/chess/game.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {proposeDeviatorWait} from "../../../src/playback/deviator-wait.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {originalMarchSquare,victoryMarchState} from "../../../src/march/victory-march-state.js";
import {forkMarchGame,marchHistoryFailure} from "../../../src/march/victory-march-history.js";
import {horizontalWallDescent,marchTravellingSquares} from "../../../src/march/routes/victory-march-route.js";
import {continueOutside} from "../../../src/march/routes/victory-march-exterior.js";
import {presetStore} from "../../helpers/march-replay.js";

const stores=new Map();
async function replay(t,preset,input,attacks,limit,check,{lockHistory=false,setup}={}){
  if(!stores.has(preset))stores.set(preset,await presetStore(preset));
  const store=stores.get(preset),game=new SparseGame(store);
  const playback=await MachinePlayback.attach(game,{requireWhiteInput:true,lockHistory});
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
    if(game.turn==="B"||setup?.has(ply)){
      const move=game.turn==="B"?attacks.get(ply):setup.get(ply);
      const {from,to}=move?{from:move[0],to:move[1]}:await proposeDeviatorWait(game);
      const result=await game.move(from,to);assert.ok(result.ok,ply+" "+result.message);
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

for(const before of [true,false])test("a guarded exit with a blocked passage "+(before?"before":"after")+" landing",async t=>{
  const guard=[[72396,104],[72394,102]],block=[[72397,105],[72397,104]];
  const attacks=new Map([
    [1790,[[39882,32605],[39881,32604]]],
    [1832,before?guard:block],
    [1834,before?block:guard]
  ]);
  let atLock=false;
  await replay(t,"universal",2,attacks,1869,(_game,reply,ply)=>{
    if(ply===1833)assert.deepEqual(reply.to,before?[72393,104]:[72394,103]);
    if(!before&&ply===1835)assert.deepEqual(reply.to,[72393,104]);
    if(ply===(before?1835:1837))assert.deepEqual([reply.to,reply.captured],[[72397,104],"pawnsB"]);
    if(ply===(before?1837:1839))assert.deepEqual([reply.from,reply.to],[[72397,104],[72402,104]]);
    if(reply.marchStage==="bishop-lock"&&reply.captured==="pawnsB")atLock=true;
  });
  assert.ok(atLock);
});

test("a bishop can reopen the side pawn route while the visitor changes landings",async t=>{
  const attacks=new Map([
    [1790,[[39882,32605],[39881,32604]]],
    [1834,[[72396,104],[72394,102]]],
    [1836,[[72394,102],[72396,104]]]
  ]);
  await replay(t,"universal",2,attacks,1837,(_game,reply,ply)=>{
    if(ply===1835)assert.deepEqual(reply.to,[72393,104]);
    if(ply===1837)assert.deepEqual([reply.to,reply.captured],[[72393,103],"pawnsB"]);
  });
});

test("after a rook falls the incoming visitor makes way for the newly activated upper wall",async t=>{
  const attacks=new Map([
    [1790,[[39882,32605],[39881,32604]]],
    [1830,[[72396,104],[72394,102]]],
    [1832,[[72397,105],[72397,104]]],
    [1838,[[72394,102],[72398,106]]]
  ]);
  const centre=[72402,104];
  let atLock=false;
  await replay(t,"universal",2,attacks,1877,(_game,reply,ply)=>{
    if(ply===1837)assert.deepEqual(reply.to,centre);
    if(ply===1839)assert.deepEqual([reply.to,reply.captured],[[72398,106],"bishopsB"]);
    if(ply===1847)assert.deepEqual([reply.from,reply.marchStage],[centre,"clear-travel-path"]);
    if(ply===1849)assert.deepEqual([reply.from,reply.to],[[72400,106],centre]);
    if(ply===1851)assert.deepEqual([reply.from,reply.marchStage],[centre,"assemble-lock"]);
    if(reply.marchStage==="bishop-lock"&&reply.captured==="pawnsB")atLock=true;
  });
  assert.ok(atLock);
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

function turnAttacks(){
  return new Map([
    [792,[[26925,23388],[26925,23387]]],
    [794,[[26922,23385],[26927,23390]]],
    [796,[[26928,23390],[26928,23389]]],
    [798,[[26927,23389],[26927,23388]]],
    [800,[[26927,23388],[26927,23387]]],
    [802,[[26925,23387],[26925,23386]]],
    [804,[[26927,23387],[26927,23386]]],
    [806,[[26927,23386],[26927,23385]]],
    [808,[[26927,23385],[26927,23384]]]
  ]);
}

test("a forced bishop recapture in the receiving gate preserves the visitor's checked release",async t=>{
  const attacks=turnAttacks();
  attacks.set(822,[[50220,104],[50219,105]]);
  attacks.set(824,[[50221,105],[50221,104]]);
  // Retain the physical position at the turn's own exit. The faster route
  // through a crossing now takes play to a different gate.
  const setup=new Map([
    [817,[[26927,23375],[26929,23373]]],
    [819,[[26931,23384],[26934,23387]]],
    [821,[[26934,23387],[50218,103]]],
  ]);
  let release=0;
  await replay(t,"universal",1,attacks,853,(_game,reply,ply)=>{
    if(ply===823)assert.deepEqual([reply.piece,reply.captured,reply.to],["bishopsW","bishopsB",[50219,105]]);
    if(ply===825)assert.deepEqual([reply.from,reply.to],[[50218,103],[50217,103]]);
    if(reply.marchStage==="diagonal-gate-release")release++;
    if(ply===853)assert.equal(reply.marchStage,"bishop-lock");
  },{setup});
  assert.equal(release,9);
});

for(const ply of [900,902])test("a bishop interrupts the nearer exit "+(ply===900?"on arrival":"after the first capture"),async t=>{
  const attacks=turnAttacks();
  attacks.set(ply,[[3768,104],[3769,105]]);
  attacks.set(ply+2,[[3767,105],[3767,104]]);
  let atLock=false;
  await replay(t,"universal",1,attacks,939,(_game,reply,index)=>{
    if(index===899)assert.deepEqual(reply.to,[3770,103]);
    if(index===ply+1)assert.deepEqual([reply.piece,reply.captured,reply.to],
      [ply===900?"bishopsW":"queensW","bishopsB",[3769,105]]);
    if(index===ply+3)assert.deepEqual([reply.from,reply.to],
      [ply===900?[3770,103]:[3769,105],[3771,103]]);
    if(reply.marchStage==="bishop-lock"&&reply.captured==="pawnsB")atLock=true;
  });
  assert.ok(atLock);
});

test("a bishop sacrifice above a spent INC entrance opens the lower band through both pawns",async t=>{
  // Start with a king wait. After the first release, take a floor pawn
  // with the gate bishop and send the adjacent pawn after the recapturer.
  const attacks=new Map([
    [724,null],
    [742,[[3740,-289325],[3741,-289324]]],
    [744,[[3739,-289324],[3739,-289325]]],
    [746,[[3739,-289325],[3739,-289326]]],
  ]);
  const moves=[];
  let first;
  const game=await replay(t,"universal",1,attacks,950,async(game,reply,ply)=>{
    if(ply===743)first=await victoryMarchState(game);
    if(ply>=749 && ply<=759)moves.push([reply.marchStage,...reply.to]);
    if(ply===761){
      const current=await victoryMarchState(game);
      assert.equal(current.sector,first.sector);
      assert.equal(current.ply,758);
    }
  });
  assert.deepEqual(moves,[
    ["breach-wall",3745,-289330],["clear-pawn-file",3745,-289329],
    ["push-wall-pawn",3745,-289330],["push-wall-pawn",3745,-289331],
    ["clear-guardian",3745,-289332],["activate-wall",3745,-289333],
  ]);
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
});

test("an interposing pawn still needs taking after a new wall activates and a register falls",async t=>{
  // Cut the diagonal between the first two visitors after the lower
  // wall's queen has emerged. The register capture takes priority.
  const attacks=new Map([
    [724,null],
    [742,[[3740,-289325],[3741,-289324]]],
    [772,[[3739,-289324],[3739,-289325]]],
    [774,[[3739,-289325],[3739,-289326]]],
  ]);
  const game=await replay(t,"universal",1,attacks,950,async(game,reply,ply)=>{
    if(ply===775)assert.equal(reply.captured,"queensB");
    if(ply===777){
      assert.equal(reply.marchStage,"restore-escort");
      assert.deepEqual(reply.to,[3739,-289326]);
      assert.equal(reply.captured,"pawnsB");
    }
  },{lockHistory:true});
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
});

test("an early bishop attack leaves the state queen away from the receiving pawn",async t=>{
  const at=(x,y)=>[65868+x,-364053+y];
  const attacks=new Map([
    [44,null],
    [52,[at(131,17),at(131,16)]],[54,[at(132,16),at(130,18)]],
    [56,[at(131,16),at(131,15)]],[58,[at(44,16),at(45,17)]],
    [60,[at(43,17),at(43,16)]],[62,[at(43,16),at(43,15)]],
  ]);
  const game=await replay(t,"game-simulator",1,attacks,280,async(game,reply,ply)=>{
    if(ply===65){
      assert.equal(await game.pieceAt(...at(51,11)),"queensW");
      assert.deepEqual([reply.from,reply.to],[at(45,17),at(45,15)]);
    }
    if(ply===67)assert.deepEqual([reply.from,reply.to,reply.captured],[at(45,15),at(49,11),"pawnsB"]);
  });
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
});

test("after two rook losses the Simulator opens a diagonal to a lower pawn file",async t=>{
  const at=(x,y)=>[65868+x,-364053+y];
  const attacks=new Map([
    [44,null],
    [62,[at(131,17),at(131,16)]],[64,[at(43,17),at(43,16)]],
    [66,[at(131,16),at(131,15)]],[68,[at(43,16),at(43,15)]],
    [70,[at(132,16),at(130,18)]],[72,[at(44,16),at(42,18)]],
  ]);
  const game=await replay(t,"game-simulator",1,attacks,280,async(game,reply,ply)=>{
    if(ply===83)assert.deepEqual(reply.from,at(45,17));
    if(ply===89)assert.deepEqual([reply.from,reply.to,reply.captured],[at(44,16),at(49,11),"pawnsB"]);
    if(ply===99)assert.equal(reply.marchStage,"activate-wall");
  });
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
});

test("a side wall refills the diagonal after two registers take successive travellers",async t=>{
  const attacks=new Map([
    [1540,[[-1896,-74388],[-25,-72517]]],
    [1542,[[-94,-364053],[-174,-364053]]],
    [1544,[[-295,-364174],[-430142,65673]]],
    [1546,[[-430142,65673],[-26,65673]]],
    [1548,[[-26,65673],[-26,-72516]]],
    [1550,[[-174,-364053],[-174,65821]]],
    [1552,[[-174,65821],[-26,65673]]],
  ]);
  const game=await replay(t,"game-simulator",1,attacks,1850,async(game,reply,ply)=>{
    if(ply===1553){
      assert.equal(reply.marchStage,"side-wall");
      assert.deepEqual([reply.from,reply.to],[[-22,-72518],[-24,-72518]]);
      assert.equal(await game.pieceAt(-23,-72518),null);
    }
  });
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
});

// Keep the state queen at the first approach while the registers deploy.
function perimeterSetup(...steps){
  return new Map([[3,[[44964,62],[44946,62]]],[5,[[44946,62],[44964,62]]],...steps]);
}

test("separated escorts can turn above a long register capture without scanning the roof",async t=>{
  const attacks=new Map([
    [2,[[-175,-289342],[-173,-289344]]],
    [4,[[-256,-289343],[-256,-289501]]],
    [6,[[-173,-289344],[-25,-289196]]],
    [10,[[-256,-289501],[-330,-289501]]],
  ]);
  const game=await replay(t,"universal",2,attacks,200,(game,reply,ply)=>{
    if(ply===13){
      let queries=0;
      const read=game.store.componentsFor.bind(game.store);
      t.mock.method(game.store,"componentsFor",bounds=>{
        if(game.history.length===14)assert.ok(++queries<100,"walked along the whole roof");
        return read(bounds);
      });
    }
    if(ply===15)assert.equal(reply.marchStage,"exterior");
  },{setup:perimeterSetup()});
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
});

test("a replacement pair refills its own perimeter strip two ranks below the opening",async t=>{
  const attacks=new Map([
    [2,[[-94,-289341],[156965,-289341]]],
    [4,[[156965,-289341],[156965,-289382]]],
    [6,[[156965,-289382],[111301,-243718]]],
    [8,[[-175,-289342],[111302,-289342]]],
    [10,[[111302,-289342],[111302,-243717]]],
    [12,[[-256,-289343],[-332678,43079]]],
    [16,[[-332678,43079],[111303,43079]]],
  ]);
  const setup=perimeterSetup([9,[[111301,-243718],[111302,-243717]]]);
  const game=await replay(t,"universal",2,attacks,200,(game,reply,ply)=>{
    if(ply===17){
      assert.equal(game.history.at(-1).captured,"queensW");
      assert.deepEqual(reply.to,[111299,-243720]);
    }
    if(ply===19)assert.deepEqual([reply.from,reply.to],[[111299,-243720],[111301,-243718]]);
  },{setup});
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
});

test("the side escort uses a filled opening before shuffling between blocked roof exits",async t=>{
  const attacks=new Map([
    [2,[[-94,-289341],[249003,-289341]]],
    [4,[[-175,-289342],[-175,-289359]]],
    [6,[[249003,-289341],[111301,-151639]]],
    [8,[[-175,-289359],[111302,-289359]]],
    [20,[[111302,-289359],[111302,-151639]]],
  ]);
  const game=await replay(t,"universal",2,attacks,170,(game,reply,ply)=>{
    if(ply===19)assert.equal(reply.marchStage,"side-wall");
    if(ply===21)assert.equal(reply.captured,"queensB");
  },{setup:perimeterSetup()});
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
});

test("after the last register falls a solo turn does not lead straight back into the side wall",async t=>{
  const attacks=new Map([
    [2,[[-175,-289342],[-240219,-289342]]],
    [4,[[-256,-289343],[-256,-289471]]],
    [6,[[-240219,-289342],[-25,-49148]]],
    [10,[[-256,-289471],[-240348,-289471]]],
    [12,[[-94,-289341],[-240348,-289341]]],
  ]);
  const game=await replay(t,"universal",2,attacks,180,(game,reply,ply)=>{
    if(ply===23)assert.notDeepEqual(reply.to,game.history.at(-2).from);
  },{setup:perimeterSetup()});
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
});

test("a surviving visitor can cross from the top corner to a horizontal roof after an interception",async t=>{
  const attacks=new Map([
    [2,[[-175,-289342],[-332432,-289342]]],
    [4,[[-256,-289343],[-256,-289501]]],
    [6,[[-332432,-289342],[-25,43065]]],
    [8,[[-256,-289501],[-26,-289501]]],
    [22,[[-26,-289501],[-332606,43079]]],
    [24,[[-94,-289341],[-25,-289341]]],
    [26,[[-25,-289341],[-332445,43079]]],
    [28,[[-332445,43079],[-26,43079]]],
    [30,[[-332606,43079],[-26,43079]]],
  ]);
  const game=await replay(t,"universal",2,attacks,200,(game,reply,ply)=>{
    if(ply===31){
      assert.equal(game.history.at(-1).captured,"queensW");
      assert.deepEqual(reply.from,[-27,43077]);
      assert.equal(reply.marchStage,"exterior");
    }
  },{setup:perimeterSetup()});
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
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

test("split escorts check distant roof captures and unfinished openings without scanning the roof",async t=>{
  const store=await presetStore("game-simulator"),game=new SparseGame(store);
  const read=store.componentsFor.bind(store);
  let queries=0;
  t.mock.method(store,"componentsFor",bounds=>{
    assert.ok(++queries<100,"walked along the whole roof");
    return read(bounds);
  });
  const y=65669,hole=[69683,-364052];
  for(const [visitor,goal,stage] of [
    [[72327,y+240001],72327,"breach-wall"],
    [[72326,y],72325,"breach-wall"],
    [[72326,y+72324],21379,"push-wall-pawn"],
  ]){
    game.reset();
    const travellers=[[4,y+1274],visitor];
    for(const at of travellers)game.dynamic.set(at.join(),"queensW");
    if(stage==="push-wall-pawn")game.removed.add([goal,y].join());
    const reply=await continueOutside(game,{},{
      hole,travellers,isCurrent:()=>true,accept:()=>true
    });
    assert.ok(reply.ok,reply.reason);
    assert.equal(reply.stage,stage);
    assert.deepEqual(reply.move.to,[goal,y]);
    assert.ok((await game.move(reply.move.from,reply.move.to)).ok);
  }
});

test("a register interception on a long empty diagonal stops the search at the first forbidden pipe",async t=>{
  const store=await presetStore("universal"),game=new SparseGame(store);
  const part=store.manifest.overview.components.find(([,x,y])=>x===55660 && y===-177727);
  const hole=[55791,-177709],travellers=[[55777,-177725],[55776,-233471]];
  game.removed.add(hole.join());
  for(const at of travellers)game.dynamic.set(at.join(),"queensW");
  let probes=0;
  const ray=store.firstOccupiedOnRay.bind(store);
  t.mock.method(store,"firstOccupiedOnRay",(...args)=>{
    assert.ok(++probes<500,"tested receiving files across a forbidden vertical pipe");
    return ray(...args);
  });
  const descent=horizontalWallDescent(game,{part:[null,...part]},travellers);
  const {value}=await descent.approaches(hole).next();
  assert.deepEqual(value.to,[55777,-289290]);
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

test("a remote turn bypasses crossings between defended entrances for a nearer verified exit",async t=>{
  const attacks=new Map([[790,[[26924,23387],[26928,23383]]]]);
  let exit,lock;
  const game=await replay(t,"universal",1,attacks,941,(_game,reply)=>{
    if(reply.marchStage==="diagonal-gate-release")exit??=reply.from;
    if(reply.marchStage==="bishop-lock"&&reply.captured==="pawnsB")lock??=reply.to;
  });
  const crossings=(await victoryMarchState(game)).activations
    .filter(a=>game.store.templates[a.part[1]].source==="transitions/crossing.txt");
  assert.deepEqual([...new Set(crossings.map(a=>a.part.slice(2,4).join()))],["26796,23129"]);
  assert.deepEqual(exit,[3770,103]);
  assert.deepEqual(lock,[3763,76]);
});

test("a high Simulator junction chooses a shorter lock run and reaches the physical king",async t=>{
  const attacks=new Map([[15992,[[-1495,-365374],[-1493,-365374]]]]);
  let firstLock;
  const game=await replay(t,"game-simulator",1,attacks,16349,(_game,reply)=>{
    if(reply.marchStage==="bishop-lock"&&reply.captured==="pawnsB")firstLock??=reply.to;
  },{lockHistory:true});
  assert.ok(firstLock?.[0]<2000);
  assert.equal(game.outcome?.reason,"king-capture");
  assert.equal(game.outcome.winner,"W");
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

test("a closed turn admits a distant crossing even when its rook changes guard twice",async t=>{
  const attacks=new Map([
    [8590,[[-94,-289341],[-93,-289341]]],
    [8626,[[395,163],[394,163]]],
    [8628,[[394,163],[396,163]]],
    [8646,[[396,163],[395,163]]],
  ]);
  let approach,breach;
  const game=await replay(t,"universal",2,attacks,8860,async(board,reply,ply)=>{
    if(reply.marchStage!=="transition-crossing"||breach)return;
    if(!approach){
      assert.ok(reply.from[1]-reply.to[1]>22000);
      assert.equal(reply.captured,null);
      approach=reply.to;
    }else{
      assert.deepEqual(reply.from,approach);
      assert.equal(reply.captured,"pawnsB");
      breach=reply.to;
    }
  },{lockHistory:true});
  assert.deepEqual(breach,[395,172]);
  const {activations}=await victoryMarchState(game);
  const crossings=activations.filter(a=>game.store.templates[a.part[1]].source==="transitions/crossing.txt");
  assert.deepEqual([...new Set(crossings.map(a=>a.part.slice(2,4).join()))],["373,140"]);
  assert.equal(game.outcome?.reason,"king-capture");
  assert.equal(game.outcome.winner,"W");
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

test("a bishop covering the queen release leaves the adjacent pawn and rook file available",async t=>{
  const attacks=new Map([
    [18890,[[-256,-289343],[-254,-289345]]],
    [19004,[[3630,77],[3623,84]]],
    [19006,[[3623,84],[3622,83]]]
  ]);
  let released=false,atLock=false;
  await replay(t,"universal",3,attacks,19029,async(game,reply,ply)=>{
    if(ply<19007)return;
    assert.equal(await game.pieceAt(3620,85),"pawnsW","keep the screen on the bishop's diagonal");
    if(reply.marchStage==="activate-wall"){
      assert.deepEqual([reply.from,reply.to],[[3618,84],[3618,85]]);
      released=true;
    }
    if(reply.marchStage==="bishop-lock"&&reply.captured==="pawnsB")atLock=true;
  },{lockHistory:true});
  assert.ok(released&&atLock);
});

test("two guarded entrances let the crossing escort recapture or a guardian open the receiving wall",async t=>{
  const attacks=new Map([[18890,[[-256,-289343],[-254,-289345]]]]);
  const bishop=[3630,77],critical=[3620,87],offering=[3621,86];
  const branches=new Set();
  let firstLock;
  await replay(t,"universal",3,attacks,19045,async(game,reply,ply,white)=>{
    if(reply.marchStage==="bishop-lock"&&reply.captured==="pawnsB")firstLock??=ply;
    const early=ply===19003;
    const takingVisitor=reply.captured==="pawnsB"&&String(reply.to)===String(critical);
    if(!early&&!takingVisitor)return;
    // Fork the physical line without annotating the visitor's last move.
    // Earlier, the bishop can instead offer itself before she even arrives.
    const b=forkMarchGame(game),inv=await white.worldInvariants();
    inv.inheritCheckedHistory(game,b);
    const check=async()=>assert.equal(await marchHistoryFailure(b,await victoryMarchState(b),()=>true,inv),null);
    assert.ok((await b.move(reply.from,reply.to)).ok);
    await check();
    const target=early?offering:critical;
    assert.ok((await b.move(bishop,target)).ok);
    await check();
    for(let i=0;i<2;i++){
      const step=await white.propose(b);
      assert.ok(step.ok,step.reason);
      if(i===0){
        assert.deepEqual(step.to,target);
        assert.equal(step.captured,"bishopsB");
        assert.equal(step.piece,early?"pawnsW":"queensW");
        if(!early)assert.ok(step.from[1]>20000,"the escort recaptures down the open diagonal");
      }else{
        assert.equal(step.piece,"queensW");
        assert.deepEqual(step.to,early?[3620,85]:[3618,87]);
      }
      assert.ok((await white.play(b,step)).ok);
      await check();
      if(!i){
        const wait=await proposeDeviatorWait(b);
        assert.ok((await b.move(wait.from,wait.to)).ok);
        await check();
      }
    }
    branches.add(early?"offer":"take");
  },{lockHistory:true});
  assert.deepEqual([...branches],["offer","take"]);
  assert.ok(firstLock<=19045,"Black can decline both exchanges");
});
