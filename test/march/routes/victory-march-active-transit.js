import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {marchMoveAllowed} from "../../../src/march/victory-march.js";
import {chooseVictoryMarchRoute,horizontalWallDescent} from "../../../src/march/routes/victory-march-route.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {prepareReleaseEscape,releaseEscapeCases} from "../../../tools/march/fixtures/march-release-escape.js";

const scenarios=[
  {id:"small-dec",source:"state_blocks/jz.txt",divider:"misc/jzdec_state_middle.txt",
    sequence:[[[48,55],[54,49]],[[54,49],[55,49]],[[55,49],[55,43]],[[55,43],[56,44]],
      [[55,42],[55,43]],[[55,41],[55,42]],[[55,40],[55,41]]],bishop:[[16,40],[12,36]]},
  {id:"small-dec",source:"state_blocks/jz.txt",divider:"misc/jzdec_state_middle.txt",upper:[25,68],
    sequence:[[[28,49],[26,51]],[[26,51],[26,61]],[[26,61],[27,61]],[[27,61],[26,60]],
      [[27,60],[27,61]],[[28,59],[27,60]]],bishop:[[16,40],[12,36]]},
  {id:"small-dec",source:"state_blocks/jz.txt",divider:"misc/jzdec_state_middle.txt",upper:[75,68],
    sequence:[[[66,70],[63,67]],[[63,67],[64,67]],[[63,66],[63,67]],[[64,67],[64,66]],
      [[64,66],[65,65]],[[65,65],[64,66]],[[65,64],[65,65]],[[64,63],[65,64]],[[65,62],[64,63]]],
    bishop:[[16,40],[12,36]]},
  {id:"small-black-io",source:"state_blocks/black_input_gate.txt",divider:"misc/black_input_state_middle.txt",
    firstReply:[[23,33],[27,29]],
    sequence:[[[31,44],[31,33]],[[31,33],[13,33]],[[13,33],[18,28]],[[18,28],[16,30]],[[18,27],[18,28]],[[18,26],[18,27]],
      [[18,25],[18,26]],[[19,24],[18,25]]],bishop:[[16,32],[12,28]]}
];
const data=async path=>JSON.parse(await readFile(new URL("../../../src/data/"+path,import.meta.url),"utf8"));

test("the narrow BLACK-input roof sends its escort through the same local gate as the lead",async()=>{
  const fixture=(await releaseEscapeCases()).find(c=>c.item.id.startsWith("41:release-13:"));
  const {game,strategy,march,king}=await prepareReleaseEscape(fixture),[, ,x,y]=march.part;
  const moves=[];
  for(let turn=1;turn<=31;turn++){
    const waiting=[king[0],king[1]-1],out=await game.pieceAt(...king)==="kingsB";
    assert.ok((await game.move(out?king:waiting,out?waiting:king)).ok);
    const plan=await strategy.propose(game);assert.ok(plan.ok,plan.reason);
    assert.ok((await strategy.play(game,plan)).ok);
    if(turn>=29)moves.push({from:[plan.from[0]-x,plan.from[1]-y],to:[plan.to[0]-x,plan.to[1]-y],gate:plan.marchGate?.[4]});
  }
  assert.deepEqual(moves.map(m=>[m.from,m.to]),[[[31,69],[34,72]],[[34,72],[35,73]],[[30,68],[34,72]]]);
  assert.equal(moves[0].gate,"interior-7");assert.equal(moves[2].gate,moves[0].gate);
});

for(const {id,source,divider,sequence,bishop,firstReply,upper} of scenarios)test(`native release at ${source} (${sequence.at(-1)[0]}) reaches the horizontal divider`,async()=>{
  const prefix="positions/"+id+"/",manifest=await data(prefix+"manifest.json"),{templates}=await data("templates.json");
  const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks).map(async([k,v])=>[k,await data(prefix+v.file)])));
  const store=new PositionStore(manifest,templates,"",chunks),game=new SparseGame(store);
  const [,x,y]=manifest.overview.components.find(([i])=>templates[i].source===source);
  const world=([u,v])=>[x+u,y+v];
  // Begin at the component's physical critical threat. The state queen is
  // the only edited placement. From here both sides play actual legal plies.
  const entry=world(sequence[0][0]);
  assert.equal(await game.pieceAt(...entry),null);
  game.removed.add(manifest.markers.whiteQueenStart.join());
  manifest.markers.whiteQueenStart=entry;
  game.dynamic.set(entry.join(),"queensW");
  async function turn(from,to){
    const w=await game.move(from,to);assert.ok(w.ok,w.message);
    const side=await game.pieceAt(...bishop[0])==="bishopsB"?0:1;
    const response=game.history.length===1&&firstReply?firstReply.map(world):[bishop[side],bishop[1-side]];
    const b=await game.move(...response);assert.ok(b.ok,b.message);
  }
  for(const [a,b] of sequence)await turn(world(a),world(b));
  const rules=await new WhiteStrategy(store).worldInvariants();
  let march=await victoryMarchState(game),shuffles=0;
  const upperOpenings=[];
  assert.deepEqual(march.activations.map(a=>templates[a.part[1]].source),[source]);
  for(let i=0;i<65&&march.activations.length===1;i++){
    const choice=await chooseVictoryMarchRoute(game,march,{accept:(move,ctx)=>
      marchMoveAllowed(game,move,march,{...ctx,invariants:rules})});
    assert.ok(choice.ok,choice.reason);
    if(choice.stage==="shift-vacancy")shuffles++;
    if(choice.stage==="open-upper-wall")upperOpenings.push(choice.move.from);
    await turn(choice.move.from,choice.move.to);
    march=await victoryMarchState(game);
  }
  assert.ok(shuffles<=40);
  if(upper)assert.deepEqual(upperOpenings,[world(upper)]);
  assert.deepEqual(march.activations.map(a=>templates[a.part[1]].source),[source,divider]);
});

test("side strips on opposite sides of the middle T choose their respective next divider lazily",async()=>{
  const prefix="positions/small-inc/",manifest=await data(prefix+"manifest.json"),{templates}=await data("templates.json");
  const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks).map(async([k,v])=>[k,await data(prefix+v.file)])));
  const store=new PositionStore(manifest,templates,"",chunks),game=new SparseGame(store);
  const ray=store.firstOccupiedOnRay.bind(store);
  let checks=0;
  store.firstOccupiedOnRay=async(...args)=>{checks++;return ray(...args);};
  for(const [rank,destination] of [[-407,"misc/wall_bottom_left_corner.txt"],[-389,"misc/wall_left_t.txt"]]){
    const part=Object.values(chunks).flat().find(([,i,x,y])=>x===-26&&y===rank&&templates[i].source==="misc/wall_vertical.txt");
    const hole=[-19,rank],visitors=[[-18,rank],[-17,rank]];
    const plans=horizontalWallDescent(game,{part,origin:hole},visitors).approaches(hole);
    const first=(await plans.next()).value,firstChecks=checks;
    assert.equal(templates[first.part[1]].source,destination);
    const turns=new Set([first.bend.join()]);
    for await(const plan of plans)if(plan.to.join()===first.to.join())turns.add(plan.bend.join());
    assert.ok(turns.size>1,"a second geometrically clear bend is available on the first receiver's file");
    assert.ok(checks>firstChecks,"accepting the first approach omits the later physical ray checks");
  }
});
