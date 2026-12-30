import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {publishedFourStateBoard} from "../../../tools/march/probes/probe-four-state-interiors.js";
import {expandFourStateMarch} from "../../../src/review/march/games/march-four-interiors.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {SparseGame} from "../../../src/chess/game.js";
import {haltClockFixture} from "../../../tools/march/probes/probe-halt-clock-defenses.js";
import {clockKingWait} from "../../../src/review/march/games/march-clock-branches.js";
import {clockReviewGames} from "../../../src/review/march/games/march-four-alternatives.js";
import {checkClockMarks} from "../../../tools/march/evidence/check-halt-clock-path.js";

const library=expandFourStateMarch(JSON.parse(await readFile(new URL("../../../src/data/march-four-interiors.json",import.meta.url))));
const record=library.games.find(g=>g.id==="four-state-machine-fifty-ply-493");
const {store}=await publishedFourStateBoard(true),at=([x,y])=>[18+x,36+y],square=(p,q)=>p.join()===q.join();
const moves=[...library.positions[record.position].mainline.slice(0,record.prefix),...record.moves];
const flank=moves.findIndex((m,i)=>i>record.activationPly&&m.piece==="queensW"&&m.captured==="pawnsB"&&[21,23].includes(m.to[0])&&m.to[1]===76);
assert.ok(flank>record.prefix);
const seed=new SparseGame(store);
for(const m of moves.slice(0,flank+1))assert.ok((await seed.move(m.from,m.to)).ok);
const gates=[
  {closed:at([12,26]),open:at([8,22]),guard:at([13,27]),mark:at([4,26]),critical:at([7,23]),cover:at([5,25])},
  {closed:at([10,14]),open:at([14,10]),guard:at([9,15]),mark:at([18,14]),critical:at([15,11]),cover:at([17,13])}
];

const clockGames=clockReviewGames(library,JSON.parse(await readFile(new URL("../../../src/data/march-halt-clock.json",import.meta.url))));
for(const [id,prefix,origin,via,closed,guard] of [
  ["497",561,[12,26],[13,25],[14,26],[13,27]],
  ["497-register",539,[12,26],[13,25],[14,26],[13,27]],
  ["497",573,[10,14],[9,13],[8,14],[9,15]],
  ["opposite-gates",353,[12,26],[16,22],[12,26],[13,27]],
  ["opposite-gates",353,[12,26],[13,25],[14,26],[13,27]]
]){
  test("clock "+id+" at ply "+prefix+" captures the reclosed bishop and its guard on "+closed,async()=>{
    const source=clockGames.find(g=>g.id==="halt-clock-"+id),game=new SparseGame(store),policy=new WhiteStrategy(store);
    const base=[...library.positions[source.position].mainline.slice(0,source.prefix),...source.moves];
    for(const m of base.slice(0,prefix))assert.ok((await game.move(m.from,m.to)).ok);
    let exchanged=false,offer;
    try{
      for(let turn=0;turn<80&&!game.outcome;turn++){
        const previous=game.history.at(-1),taking=previous.captured==="bishopsB"&&square(previous.to,at(closed));
        const black=turn===0?{from:at(origin),to:at(via)}:turn===1?{from:at(via),to:at(closed)}:
          taking?{from:at(guard),to:at(closed)}:await clockKingWait({store},game);
        const played=await game.move(black.from,black.to);assert.ok(played.ok,played.message);
        const w=await policy.propose(game);assert.ok(w.ok,w.reason);assert.ok(!w.priorInvariantFailure);
        if(w.captured==="bishopsB"&&square(w.to,at(closed))){
          const before=new SparseGame(store);before.restore(game.snapshot());before.history=[...game.history];
          offer={before,move:w};
        }
        if(taking){
          assert.equal(game.history.at(-1).captured,"queensW");assert.equal(w.captured,"pawnsB");assert.deepEqual(w.to,at(closed));
          assert.ok(offer);assert.notDeepEqual(w.from,offer.move.from);
          const support=w.from.join();offer.before.dynamic.delete(support);offer.before.removed.add(support);
          const violation=await (await policy.worldInvariants()).captureViolation(offer.before,offer.move,offer.before.history,{candidate:false});
          assert.equal(violation?.kind,"defended-gate-bishop-capture");
          exchanged=true;
        }
        assert.ok((await policy.play(game,w)).ok);
      }
      assert.ok(exchanged,"The original guard must take the released queen and be physically recaptured.");
      assert.equal(game.history.at(-1).captured,"kingsB");
      const marks=checkClockMarks(store,game.history,source.activationPly);assert.ok(marks.exit&&marks.visited.length===5);
    }finally{policy.dispose();}
  });
}

test("an earlier wall queen at the HALT landing continues when the next queen reaches mark 5",async t=>{
  const f=await haltClockFixture(189),game=f.base,at=f.world;
  t.after(()=>f.policy.dispose());
  const flank=game.history.at(-1);
  game.undo();game.undo();
  // Before the lock breach, an earlier release sends a second queen down
  // the open file. A later march reaches the same clock from above.
  const path=[[11,16],[10,17],[9,16],[8,17],[7,16],[6,17],[5,17],[4,16],[4,15],[5,16]];
  const landing=at([4,-20]);
  const setup=[[at([11,16]),at([11,15])],...path.slice(1).map((from,i)=>[at(from),at(path[i])]),
    [at([4,15]),landing],[flank.from,flank.to]];
  for(const [i,[from,to]] of setup.entries()){
    const b=i===0?{from:at([10,14]),to:at([11,15])}:await clockKingWait(f,game);
    assert.ok((await game.move(b.from,b.to)).ok);
    assert.ok((await game.move(from,to)).ok);
  }
  let advanced=false;
  for(let turn=0;turn<60&&!game.outcome;turn++){
    const black=await clockKingWait(f,game);
    assert.ok((await game.move(black.from,black.to)).ok);
    const w=await f.policy.propose(game);assert.ok(w.ok,w.reason);assert.ok(!w.priorInvariantFailure);
    if(square(w.from,landing))advanced=true;
    assert.ok((await f.policy.play(game,w)).ok);
  }
  assert.ok(advanced);
  assert.equal(game.history.at(-1).captured,"kingsB");
  const marks=checkClockMarks(game.store,game.history,f.record.activationPly);
  assert.ok(marks.ok&&marks.visited.length===5);
});

test("a rook that recaptured on the lower clock route clears it before the queen continues",async t=>{
  const f=await haltClockFixture(189),game=f.base,at=f.world;
  t.after(()=>f.policy.dispose());
  // The bishop sacrifice and two shifts expose a rook. A Black pawn
  // then steps onto the segment between marks 4 and 5.
  const attacks=[[[10,14],[11,15]],null,null,[[9,15],[9,14]]];
  const shifts=[null,[[10,17],[11,16]],[[9,16],[10,17]]];
  let cleared=false;
  for(let turn=0;turn<40&&!game.outcome;turn++){
    const attack=attacks[turn],black=attack?{from:at(attack[0]),to:at(attack[1])}:await clockKingWait(f,game);
    assert.ok((await game.move(black.from,black.to)).ok);
    if(shifts[turn]){
      assert.ok((await game.move(...shifts[turn].map(at))).ok);
      continue;
    }
    const w=await f.policy.propose(game);
    assert.ok(w.ok,w.reason);assert.ok(!w.priorInvariantFailure);
    if(turn===3)assert.deepEqual([w.piece,w.to,w.captured],["rooksW",at([9,14]),"pawnsB"]);
    if(w.marchStage==="halt-clock-clearance"&&w.piece==="rooksW"){
      assert.deepEqual(w.from,at([9,14]));
      assert.notEqual(w.to[1],w.from[1]);
      cleared=true;
    }
    assert.ok((await f.policy.play(game,w)).ok);
  }
  assert.ok(cleared);
  assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
});

test("the upper bishop recloses while the other two bishops and both guards interfere",async()=>{
  const f=await haltClockFixture(189),game=f.base,local=f.local;
  const openings=[[[12,26],[9,23]],[[9,15],[9,14]],[[10,14],[11,15]],[[9,14],[9,13]],
    [[9,23],[12,26]],[[24,12],[30,18]]];
  const exchanges=[];
  try{
    for(let turn=0;turn<80&&!game.outcome;turn++){
      const last=game.history.at(-1);let choice=openings[turn];
      if(!choice&&last.captured==="bishopsB"&&square(local(last.to),[12,26]))choice=[[13,27],[12,26]];
      if(!choice){
        const bishop=await game.pieceAt(...f.world([30,18]))==="bishopsB"?[30,18]:
          await game.pieceAt(...f.world([29,17]))==="bishopsB"?[29,17]:null;
        if(bishop)choice=[bishop,last.captured==="pawnsB"&&square(local(last.to),[12,26])?[26,20]:
          square(bishop,[30,18])?[29,17]:[30,18]];
      }
      const black=choice?{from:f.world(choice[0]),to:f.world(choice[1])}:await clockKingWait(f,game);
      const played=await game.move(black.from,black.to);assert.ok(played.ok,played.message);
      const b=game.history.at(-1),white=await f.policy.propose(game);assert.ok(white.ok,white.reason);
      assert.ok(!white.priorInvariantFailure);assert.ok((await f.policy.play(game,white)).ok);
      if(b.captured)exchanges.push([b.piece,local(b.to),b.captured,white.piece,local(white.to),white.captured]);
    }
    assert.deepEqual(exchanges,[["bishopsB",[11,15],"pawnsW","queensW",[11,15],"bishopsB"],
      ["pawnsB",[12,26],"queensW","queensW",[12,26],"pawnsB"]]);
    assert.ok(game.history.some(m=>m.piece==="pawnsW"&&m.captured==="bishopsB"&&square(local(m.to),[26,20])));
    const marks=checkClockMarks(f.store,game.history,f.record.activationPly);
    assert.ok(marks.exit&&marks.visited.length===5);assert.equal(game.history.at(-1).captured,"kingsB");
  }finally{f.policy.dispose();}
});

for(const styles of [["hold","hold"],["take","take"],["yield","yield"],["delay","take"],["take","delay"],["switch","switch"],["advance","advance"],["reclose","reclose"]]){
  test("the HALT clock reaches the king through both gates when Black chooses "+styles.join(" then "),async()=>{
    const game=new SparseGame(store),policy=new WhiteStrategy(store),turns=[],fired=new Set(),opened=new Set();
    game.restore(seed.snapshot());game.history=[...seed.history];
    const king=store.manifest.kings.black[0],away=[king[0],king[1]-1];
    try{
      while(!game.outcome&&game.history.length<seed.history.length+160){
        const previous=game.history.at(-1);
        if(game.turn==="B"){
          let choice=null;
          for(const [i,gate] of gates.entries()){
            if(fired.has(i))continue;
            if(styles[i]==="reclose"&&!opened.has(i)&&previous.piece==="pawnsW"&&square(previous.to,gate.critical)){
              choice=[gate.closed,gate.open];opened.add(i);break;
            }else if(styles[i]==="reclose"&&opened.has(i)){
              choice=[gate.open,gate.closed];
            }else if(styles[i]==="take"&&previous.captured==="bishopsB"&&square(previous.to,gate.closed)){
              choice=[gate.guard,gate.closed];
            }else if(styles[i]==="advance"&&square(previous.to,gate.mark)){
              choice=[gate.guard,[gate.guard[0],gate.guard[1]-1]];
            }else if(styles[i]==="yield"&&square(previous.to,gate.mark)||styles[i]==="switch"&&square(previous.to,gate.cover)||
                styles[i]==="delay"&&square(previous.to,gate.critical)&&previous.captured==="pawnsB"){
              choice=[gate.closed,gate.open];
            }
            if(choice){fired.add(i);break;}
          }
          choice??=await game.pieceAt(...king)==="kingsB"?[king,away]:[away,king];
          const b=await game.move(...choice);assert.ok(b.ok,b.message);
          continue;
        }
        const w=await policy.propose(game);
        assert.ok(w.ok,`White ply ${game.history.length+1}: ${w.reason}`);
        assert.ok(!w.priorInvariantFailure,JSON.stringify(w.priorInvariantFailure));
        turns.push(w);
        if(w.marchStage==="halt-clock-bishop"){
          const world=await policy.worldInvariants();
          assert.equal(await world.captureViolation(game,w,game.history,{candidate:false}),null);
          // The same defended bishop and geometric capture are forbidden
          // without the actual earlier breach of this particular HALT lock.
          const withoutEntry=game.history.filter(m=>!(m.piece==="queensW"&&square(m.to,at([4,26]))&&m.from[1]>m.to[1]));
          assert.equal((await world.captureViolation(game,w,withoutEntry,{candidate:false}))?.kind,"defended-gate-bishop-capture");
          if(square(w.to,gates[0].closed)){
            const unsupported=new SparseGame(store),escort=gates[0].mark.join();
            unsupported.restore(game.snapshot());unsupported.history=game.history;
            unsupported.dynamic.delete(escort);unsupported.removed.add(escort);
            assert.equal((await world.captureViolation(unsupported,w,game.history,{candidate:false}))?.kind,"defended-gate-bishop-capture");
          }
        }
        // Manual physical entry must reconstruct the same exchange and next
        // decision, without any victory-march stage supplied as evidence.
        const played=await game.move(w.from,w.to);assert.ok(played.ok,played.message);
      }
      assert.deepEqual(game.outcome,{result:"win",winner:"W",reason:"king-capture"});
      assert.equal(fired.size,styles.filter(s=>s!=="hold").length);
      assert.equal(turns.filter(w=>w.marchStage==="halt-clock-bishop").length,styles.filter(s=>["hold","take","reclose"].includes(s)).length);
      for(const [i,style] of styles.entries())if(style==="take")
        assert.ok(turns.some(w=>w.piece==="queensW"&&w.captured==="pawnsB"&&square(w.to,gates[i].closed)));
      for(const [i,style] of styles.entries())if(style==="switch")
        assert.ok(turns.some(w=>w.piece==="queensW"&&w.captured==="bishopsB"&&square(w.to,gates[i].open)));
      for(const [i,style] of styles.entries())if(style==="advance")
        assert.ok(turns.some(w=>w.piece==="queensW"&&w.captured==="pawnsB"&&square(w.to,[gates[i].guard[0],gates[i].guard[1]-1])));
      assert.ok(turns.some(w=>square(w.from,at([4,14]))&&w.to[0]===22&&w.to[1]<36));
    }finally{policy.dispose();}
  });
}

for(const gate of gates){
  test("the lead queen rejoins the marked clock passage after following the guard pawn at "+gate.guard,async()=>{
    const game=new SparseGame(store),policy=new WhiteStrategy(store);
    game.restore(seed.snapshot());game.history=[...seed.history];
    const [x,y]=gate.guard;
    const path=[gate.guard,[x,y-1],[x,y-2]];
    let pushes=0,recaptured=false;
    try{
      while(!game.outcome&&game.history.length<seed.history.length+200){
        if(game.turn==="B"){
          const last=game.history.at(-1);
          const advance=pushes===0&&square(last.to,gate.mark)||
            pushes===1&&last.captured==="bishopsB"&&square(last.to,gate.closed);
          const move=advance?{from:path[pushes],to:path[++pushes]}:await clockKingWait({store},game);
          const played=await game.move(move.from,move.to);
          assert.ok(played.ok,played.message);
        }else{
          const reply=await policy.propose(game);
          assert.ok(reply.ok,reply.reason);
          assert.ok(!reply.priorInvariantFailure);
          if(pushes===2&&reply.captured==="pawnsB"&&square(reply.to,path[2]))recaptured=true;
          assert.ok((await policy.play(game,reply)).ok);
        }
        assert.ok(game.halfmoves<100);
      }
      assert.equal(pushes,2);
      assert.ok(recaptured);
      assert.equal(game.outcome?.winner,"W");
      assert.equal(game.history.at(-1).captured,"kingsB");
      const marks=checkClockMarks(store,game.history,record.activationPly);
      assert.ok(marks.ok&&marks.visited.length===5&&marks.exit);
    }finally{policy.dispose();}
  });
}

test("a protected original bishop in a different clock keeps its capture restriction",async()=>{
  const game=new SparseGame(store),policy=new WhiteStrategy(store);
  game.restore(seed.snapshot());game.history=[...seed.history];
  // Give White both physical rays in the regular clock on file 242 after
  // the real HALT lock on file 22 has been breached.
  const from=[249,62],to=[250,62],escort=[248,62];
  assert.equal(await game.pieceAt(...to),"bishopsB");
  assert.equal(await game.pieceAt(251,63),"pawnsB");
  assert.equal(await game.pieceAt(...from),null);assert.equal(await game.pieceAt(...escort),null);
  game.dynamic.set(from.join(),"queensW");game.dynamic.set(escort.join(),"queensW");
  try{
    const move={from,to,piece:"queensW",captured:"bishopsB"};
    assert.ok(await game.validatePattern(move.piece,move.from,move.to,move.captured));
    const denied=await (await policy.worldInvariants()).captureViolation(game,move,game.history);
    assert.equal(denied?.kind,"defended-gate-bishop-capture");
    assert.deepEqual(denied.defenders.map(m=>m.from),[[251,63]]);
  }finally{policy.dispose();}
});
