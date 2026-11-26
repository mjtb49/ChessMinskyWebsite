import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {bishopDefenseSurvey,replayBishopDefense} from "../../../tools/march/probes/probe-march-bishop-defenses.js";

test("every threatened entrance found at the first release has a physical White interception",async()=>{
  const {data,counts,witnesses}=await bishopDefenseSurvey();
  assert.deepEqual(counts,{templates:56,gateTemplates:30,releasedGateTemplates:29,distinctReleasePositions:762,
    legalInsideLandings:23124,threats:9,differentThreats:9,affectedTemplates:8});
  const worlds=new Map(),pieces=JSON.parse(await readFile(new URL("../../../src/data/builder-pieces.json",import.meta.url)));
  const position=async i=>{
    if(!worlds.has(i))worlds.set(i,await createCustomPosition(data.positions[i],"release-escape",pieces));
    return worlds.get(i);
  };
  for(const w of witnesses){
    const {reply,intercept,win}=await replayBishopDefense(data,w,await position(data.starts[w.row.start][0]));
    assert.ok(intercept||win,w.row.source+" "+reply.reason);
  }
  // Black can choose a different legal bishop waiting square while White
  // breaks the three-pawn line. Exercise that choice on each real entrance:
  // the resulting state queen is the only White piece that can take the bishop.
  const sources=[...new Set(data.cases.map(r=>r.source))].filter(s=>s.includes("/transition_entrance_"));
  assert.equal(sources.length,4);
  for(const source of sources){
    const row=data.cases.find(r=>r.source===source&&r.id.includes("release-0:")&&r.scope.endsWith("interior-1"));
    const [id,marker,removed,dynamic]=data.starts[row.start],built=await position(id);
    const manifest={...built.manifest,markers:{...built.manifest.markers,whiteQueenStart:marker}};
    const store=new PositionStore(manifest,built.templates,"",built.chunks),game=new SparseGame(store);
    game.restore({removed:new Set(removed),dynamic:new Map(dynamic),turn:"W",halfmoves:0,outcome:null});
    const at=p=>p.map((n,i)=>n+row.origin[i]);
    const move=async(from,to)=>{const played=await game.move(from,to);assert.ok(played.ok,source+" "+[from,to]+" "+played.message);};
    const king=manifest.kings.black[0],shuttle=[king[0],king[1]-1];
    const wait=async()=>{if(await game.pieceAt(...king)==="kingsB")await move(king,shuttle);else await move(shuttle,king);};
    for(const [white,black] of [
      [[[22,11],[23,10]],[[22,15],[21,14]]],
      [[[23,10],[25,10]],null],[[[25,10],[27,10]],[[21,14],[20,13]]],
      [[[27,10],[26,10]],null],[[[27,9],[27,10]],null],[[[26,8],[27,9]],null],
      [[[26,7],[26,8]],[[20,13],[23,10]]]
    ]){
      await move(...white.map(at));if(black)await move(...black.map(at));else await wait();
    }
    assert.equal((await victoryMarchState(game)).activations.length,1,source);
    const policy=new WhiteStrategy(store);
    try{
      const choice=await policy.propose(game);
      assert.deepEqual([choice.from,choice.to,choice.captured],[at([26,10]),at([23,10]),"bishopsB"],source+" "+choice.reason);
      assert.ok((await policy.play(game,choice)).ok);
      await wait();
      const next=await policy.propose(game);
      assert.ok(next.ok,source+" "+next.reason);
      assert.ok((await policy.play(game,next)).ok);
    }finally{policy.dispose();}
  }
});
