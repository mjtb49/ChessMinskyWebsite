import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {expandFourStateMarch,extraFourStateGames} from "../../../src/review/march/games/march-four-interiors.js";
import {unpackMarchCaptureReport} from "../../../src/review/march/captures/march-capture-report.js";
import {publishedFourStateBoard,fourStateDefinitionHash,fourStateInteriors} from "../../../tools/march/probes/probe-four-state-interiors.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {SparseGame} from "../../../src/chess/game.js";
import {readMarchReplay} from "../../../src/review/march/victory-march-review.js";
import {usesForbiddenMarchPipe} from "../../../src/march/routes/victory-march-route.js";

const bytes=await readFile(new URL("../../../src/data/march-four-interiors.json",import.meta.url));
const wire=JSON.parse(bytes);
const library=expandFourStateMarch(wire);
const square=(a,b)=>a?.[0]===b?.[0]&&a?.[1]===b?.[1];

test("opening full local results verifies the evidence digest and adds only the extra trials",async()=>{
  const bytes=JSON.stringify({gameSets:{a:[{id:"served"},{id:"local"}],b:[{id:"other"}]}});
  const four={positions:{a:{},b:{}},games:[{id:"served"}],runtime:{fullEvidenceSha256:createHash("sha256").update(bytes).digest("hex")}};
  assert.deepEqual(await extraFourStateGames(new Blob([bytes]),four),[{id:"local"},{id:"other"}]);
  await assert.rejects(extraFourStateGames(new Blob([bytes+" "]),four),/four-state evidence file/);
});

test("the four-state capture selector uses the matching physical games and counts every measured outcome once",async()=>{
  const report=unpackMarchCaptureReport(JSON.parse(await readFile(new URL("../../../src/data/four-state-capture-tests.json",import.meta.url))));
  assert.equal(report.sourceSha256,createHash("sha256").update(bytes).digest("hex"));
  assert.deepEqual(report.inventory.map(row=>row.game),library.games.map(g=>g.id));
  const counts={};let pending=0;
  for(const row of report.inventory){
    const singles=row.points.filter(p=>!p.chain);
    assert.equal(row.eligible,singles.length);
    assert.equal(new Set(singles.map(p=>p.ply)).size,singles.length);
    assert.equal(row.points.length,singles.length+(singles.length?1:0));
    if(singles.length)assert.ok(row.points.find(p=>p.chain)?.outcome,"Every eligible game has a measured first-breach chain.");
    for(const p of row.points){
      if(!p.outcome){pending++;continue;}
      assert.ok(p.registers>=1&&p.registers<=3&&p.plies>0&&p.plies<=report.maxPlies);
      counts[p.outcome]=(counts[p.outcome]??0)+1;
    }
  }
  assert.equal(pending,report.pending);
  assert.equal(report.physicalEvidenceSha256,library.runtime.fullEvidenceSha256);
  assert.ok(report.executed>0);
  assert.equal(Object.values(counts).reduce((n,v)=>n+v,0),report.executed);
  assert.deepEqual(counts,report.outcomes);
  assert.deepEqual(counts,{"White captured the king":report.executed});
});

for(const clocked of [false,true])test("four-state critical captures belong to the displayed original interiors, clock "+clocked,async()=>{
  const fixture=await publishedFourStateBoard(clocked), actual=fourStateInteriors(fixture);
  assert.equal(fixture.definition.states.find(s=>s.instruction[0]==="readwhite").instruction[1],"0");
  assert.equal(wire.runtime.definitionSha256[fixture.id],fourStateDefinitionHash(fixture.definition));
  const rows=library.inventory.filter(row=>row.position===fixture.id);
  assert.deepEqual(new Set(rows.map(row=>row.id)),new Set(actual.rows.map(row=>row.id)));
  assert.equal(rows.length,clocked?110:84);
  assert.equal(rows.filter(row=>row.status==="pass-through").length,15);
  const games=library.games.filter(g=>g.position===fixture.id);
  assert.equal(rows.filter(row=>row.gameId).length,clocked?95:69);
  const originalQueen=fixture.store.manifest.markers.whiteQueenStart;
  for(const game of games){
    const row=rows.find(r=>[r.gameId,r.passiveGameId,r.registerGameId,...(r.additionalGameIds??[]),...(r.failedGameIds??[])].includes(game.id)),mainline=library.positions[fixture.id].mainline;
    assert.ok(row&&row.blackTurns>0,game.id);
    assert.equal(game.prefix%2,1);
    const first=game.moves[0],prescribed=mainline[game.prefix];
    assert.ok(!square(first.from,prescribed.from)||!square(first.to,prescribed.to),game.id+" Black plays a different physical move");
    let queen=originalQueen,firstCapture=null;
    const pawnOrigins=new Map(),registers=fixture.store.manifest.markers.registerQueens.map(p=>[...p]);
    const history=[...mainline.slice(0,game.prefix),...game.moves];
    for(const [index,m] of history.entries()){
      if(game.activationPly!==null&&index+1>=game.activationPly&&m.piece==="queensW"&&!square(queen,m.from)){
        assert.equal(await usesForbiddenMarchPipe(fixture,m.from,m.to),false,
          game.id+" sends a marching queen through a forbidden pipe on ply "+(index+1));
      }
      const register=registers.findIndex(p=>square(p,m.from));
      if(m.role.startsWith("Register roof ")){
        assert.ok(index+1>game.critical.ply && register!==-1,game.id+" uses a live original register after the first critical capture");
        assert.equal(m.piece,"queensB");
      }
      if(m.captured==="queensB"){
        const lost=registers.findIndex(p=>square(p,m.to));if(lost!==-1)registers[lost]=null;
      }
      if(m.piece==="queensB"&&register!==-1)registers[register]=m.to;
      if(m.piece==="queensW"&&square(m.from,queen)){
        queen=m.to;
        if(index>=game.prefix&&m.captured==="pawnsB"&&!firstCapture)firstCapture={
          ply:index+1,square:m.to,origin:pawnOrigins.get(m.to.join())??m.to
        };
      }
      if(m.captured==="pawnsB")pawnOrigins.delete(m.to.join());
      if(m.piece==="pawnsB"){
        const origin=pawnOrigins.get(m.from.join())??m.from;
        pawnOrigins.delete(m.from.join());pawnOrigins.set(m.to.join(),origin);
      }
    }
    assert.ok(firstCapture,game.id);
    for(const field of ["ply","square","origin"])assert.deepEqual(firstCapture[field],game.critical[field],game.id);
    assert.ok(actual.byPawn.get(firstCapture.origin.join()).some(owner=>owner.id===row.id),game.id);
    assert.ok(game.critical.areas.includes(row.id),game.id);
    const replay=await readMarchReplay(fixture.store,library,game);
    assert.equal(replay.moves.length,history.length);
    assert.equal(game.outcome==="White captured the king",replay.moves.at(-1).captured==="kingsB");
    if(row.gameId===game.id)assert.equal(row.status==="king-captured",game.outcome==="White captured the king"&&!game.invariantFailure);
    if(game.style==="register"&&row.registerGameId){
      const raid=game.moves.findIndex(m=>m.role==="Register roof capture");
      if(raid>=0)assert.ok(raid+1+game.prefix>game.activationPly);
      if(row.passiveStatus==="unfinished")assert.ok(library.games.some(g=>g.id===row.passiveGameId&&(g.outcome!=="White captured the king"||g.invariantFailure)));
    }
    if(game.activationPly){
      assert.ok(game.activationPly>firstCapture.ply,game.id);
      if(game.outcome==="White captured the king")assert.ok(game.moves.slice(game.activationPly-game.prefix-1)
        .every(move=>move.halfmoveClock<100),game.id+" resets before 100 quiet halfmoves throughout its march");
    }
  }
});

for(const clocked of [false,true])test("every Black turn of the four-state run has a physical, separately inspectable probe, clock "+clocked,async()=>{
  const fixture=await publishedFourStateBoard(clocked),id=fixture.id,game=new SparseGame(fixture.store);
  const play=await MachinePlayback.attach(game);play.whiteIterations=2;
  const main=library.positions[id].mainline,probes=library.trials.filter(row=>row.position===id);
  const byPrefix=new Map(probes.map(t=>[t.prefix,t])),rows=library.inventory.filter(row=>row.position===id);
  const listed=[...rows.flatMap(row=>row.probes.map(p=>p.trialId)),...library.unassigned[id]];
  assert.deepEqual(new Set(listed),new Set(probes.map(t=>t.id)));
  assert.equal(byPrefix.size,clocked?257:183);
  for(let prefix=0;prefix<main.length;prefix++){
    if(game.turn==="B"){
      const trial=byPrefix.get(prefix);assert.ok(trial,"missing Black turn "+prefix);
      const first=trial.moves[0];
      assert.ok(!play.choices.some(m=>square(m.from,first.from)&&square(m.to,first.to)));
      for(const m of trial.moves){
        assert.equal(await game.pieceAt(...m.from),m.piece);
        assert.equal(await game.pieceAt(...m.to),m.captured??null);
        const applied=await game.move(m.from,m.to);assert.ok(applied.ok,applied.message);
        assert.equal(game.halfmoves,m.halfmoveClock);
      }
      if(trial.critical){
        assert.equal(trial.critical.ply,game.history.length);
        assert.equal(game.history.at(-1).captured,"pawnsB");
        assert.deepEqual(game.history.at(-1).to,trial.critical.square);
      }else if(trial.outcome==="White captured the king")assert.equal(game.outcome?.winner,"W");
      while(game.history.length>prefix)game.undo();
    }
    const step=await play.next(null,play.needsInput?7:null);assert.ok(step.ok,step.message);
    const m=game.history.at(-1);assert.deepEqual(m.from,main[prefix].from);assert.deepEqual(m.to,main[prefix].to);
  }
  assert.equal(game.outcome.winner,"W");
});
