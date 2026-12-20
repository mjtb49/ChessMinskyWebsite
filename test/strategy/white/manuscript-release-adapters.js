import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {arrangementBoard,BlackDeviationSession} from "../../../src/review/deviations/black-deviation-session.js";
import {compileAuditWhitePolicy,localAuditArrangements} from "../../../src/analysis/search/black-deviation-audit.js";
import {finiteMoves} from "../../../src/chess/finite-review-board.js";
import {SparseGame} from "../../../src/chess/game.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {chooseWhiteQueenReleaseResponse} from "../../../src/strategy/release/white-queen-release-response.js";

const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
const {arrangements}=localAuditArrangements(templates);

// Each entry is an actual White response after Black has spent a tempo.
// The sandbox represents that tempo by an explicit pass. The assembled
// viewer needs a physical move and uses a distant knight.
const routes=[
  ...["l","r"].flatMap(side=>[false,true].map(input=>({
    name:`the ${side} entrance after a bishop sacrifice exposes an advancing defender${input?" with White input":""}`,
    source:`transitions/transition_entrance_${side}${input?"_with_white_input":""}.txt`,queen:[22,11],
    blackMoves:[[[22,15],[21,14]],[[21,14],[23,12]],[[24,12],[24,11]]],
    destinations:[[23,10],[23,12],[24,11],[25,10],...(input?[[24,9],[25,10],[25,9]]:[[27,10],[26,10],[27,10],[27,9]])],
    pieces:["queensW","pawnsW","queensW","queensW","queensW",...(input?["pawnsW","pawnsW"]:["queensW","pawnsW","bishopsW"])],
    captures:["pawnsB","bishopsB","pawnsB","pawnsB",...(input?[null,null,null]:["pawnsB",null,null,null])],
    liberated:[[26,7],input?[25,8]:[26,8]],
  }))),
  {name:"BLACK Input's unguarded ag44 and ai44 pawns",source:"state_blocks/black_input_gate.txt",queen:[27,72],
    destinations:[[35,80],[37,80],[36,80]],captures:["pawnsB","pawnsB",null],manualPrefix:2},
  {name:"BLACK Input's ignored ninth-move queen sacrifice on af11",source:"state_blocks/black_input_gate.txt",queen:[31,44],
    blackQueen:[35,48],blackMove:[[35,48],[34,47]],destinations:[[31,33]],captures:[null]},
  {name:"the critical crossing's unguarded entry, two turns and pawn capture",source:"misc/pipe_r_leak.txt",queen:[19,37],
    destinations:[[19,21],[7,21],[7,28],[8,28]],captures:[null,null,null,"pawnsB"]},
  {name:"the reflected critical crossing from its lower entrance",source:"misc/pipe_l_leak.txt",queen:[11,0],
    destinations:[[11,21],[23,21],[23,28],[22,28]],captures:[null,null,null,"pawnsB"]},
  {name:"the transition entrance's consecutive captures on s12 and u12",source:"transitions/transition_entrance_r.txt",queen:[22,11],
    destinations:[[23,10],[25,10]],captures:["pawnsB","pawnsB"]},
  {name:"the JZ left critical pawn, side file and wall capture",source:"state_blocks/jz.txt",queen:[28,49],
    destinations:[[26,51],[26,61],[27,61]],captures:["pawnsB",null,"pawnsB"]},
  {name:"the reflected JZ right critical pawn, side file and wall capture",source:"state_blocks/jz.txt",queen:[74,49],
    destinations:[[76,51],[76,61],[75,61]],captures:["pawnsB",null,"pawnsB"]},
  ...["clear file","conditionally blocked file","bishop sacrifice"].map(scenario=>{
    const detour=scenario==="conditionally blocked file",bishop=scenario==="bishop sacrifice";
    const destinations=[[54,49],...(bishop?[[56,49]]:[]),[55,49],...(detour?[[58,46]]:[]),[55,43],[56,44],[55,43],[55,42]];
    return {name:`the author's central JZ route with a ${scenario}`,source:"state_blocks/jz.txt",queen:[48,55],
      setup:detour?[[[55,47],"pawnsW"]]:[],blackMoves:bishop?{1:[[62,55],[56,49]],2:[[40,55],[50,45]]}:{},
      destinations,pieces:[...destinations.slice(0,-2).map(()=>"queensW"),"pawnsW","bishopsW"],
      captures:["pawnsB",...(bishop?["bishopsB"]:[]),null,...(detour?[null]:[]),"pawnsB",null,null,null],
      liberated:[[53,40],[54,41]]};
  }),
  ...[
    {name:"the rightward Figure 5 pawn staircase",queen:[66,17],target:63,step:1},
    {name:"the reflected Figure 5 pawn staircase",queen:[96,17],target:99,step:-1},
  ].map(({name,queen,target,step})=>({name,source:"misc/inc_state_middle.txt",queen,
    destinations:[[target,14],[target+step,14],[target,14],[target+step,13],
      [target+2*step,12],[target+step,13],[target+2*step,12]],
    pieces:["queensW","queensW","pawnsW","queensW","queensW","queensW","pawnsW"],
    captures:["pawnsB",null,null,"pawnsB","pawnsB",null,null]})),
];

for(const route of routes)test(`live and sandbox follow ${route.name}`,async()=>{
  const template=templates.find(t=>t.source===route.source),offset=[100,200],world=at=>at.map((n,i)=>n+offset[i]);
  const extras=route.setup??[],setup=extras.map(([at,piece])=>[at.join(),piece]);
  if(route.blackQueen)setup.push([route.blackQueen.join(),"queensB"]);
  const context=arrangements.get(route.source)?.[0].context,arrangement={setup,context};
  const policy=context?compileAuditWhitePolicy(template,arrangementBoard(template,arrangement),context):null;
  const session=new BlackDeviationSession({template,arrangement,policy,stateQueen:route.queen,queenStops:[route.queen],queenBudget:route.blackQueen?1:0});
  const manifest={bounds:{minX:100,maxX:100+template.width,minY:200,maxY:200+template.height},chunkSize:512,
    maxComponentWidth:template.width,maxComponentHeight:template.height,chunks:{"0,0":{file:"memory"}},lines:[],states:[],
    markers:{whiteQueenStart:world(route.queen),registerQueens:route.blackQueen?[world(route.blackQueen)]:[]},kings:{white:[],black:[]}};
  const tiles=[template],placements=[[0,0,...offset]];
  // Both responders must see the same adjoining bishops and blockers.
  for(const part of context?.parts??[]){
    if(part.offset[0]===0&&part.offset[1]===0)continue;
    const tile=templates.find(t=>t.source===part.source),[x,y]=world(part.offset);
    placements.push([placements.length,tiles.length,x,y]);
    tiles.push(tile);
    manifest.bounds.maxX=Math.max(manifest.bounds.maxX,x+tile.width);
    manifest.bounds.maxY=Math.max(manifest.bounds.maxY,y+tile.height);
    manifest.maxComponentWidth=Math.max(manifest.maxComponentWidth,tile.width);
    manifest.maxComponentHeight=Math.max(manifest.maxComponentHeight,tile.height);
  }
  const store=new PositionStore(manifest,tiles,"",{"0,0":placements}),game=new SparseGame(store),strategy=new WhiteStrategy(store);
  game.dynamic.set(world(route.queen).join(),"queensW");
  if(route.blackQueen)game.dynamic.set(world(route.blackQueen).join(),"queensB");
  for(const [at,piece]of extras)game.dynamic.set(world(at).join(),piece);
  const bounds={minX:0,minY:0,maxX:template.width-1,maxY:template.height-1};
  if(route.liberated)assert.equal(finiteMoves(route.liberated[0],"queensW",session.board,bounds).size,0);
  let knight=[1000,1100];game.dynamic.set(knight.join(),"knightsB");game.turn="B";
  for(const [index,to] of route.destinations.entries()){
    const black=route.blackMoves?.[index]??(index===0?route.blackMove:null);
    // A manual prefix has physical move history and no saved release cursor.
    // Resume that same history through the sandbox's worker request format.
    let releaseReply;
    if(index===route.manualPrefix){
      const request=structuredClone(session.queenReleaseRequest(null,null,{pass:true}));
      releaseReply=chooseWhiteQueenReleaseResponse(new Map(request.board),{...request.options,continuation:null}).reply;
      assert.deepEqual(releaseReply.to,to);
    }
    const local=black?session.play(...black):session.pass({releaseReply});
    assert.ok(local.ok,local.message);
    let played;
    if(black)played=await game.move(...black.map(world));
    else{
      const next=knight[0]===1000?[1001,1102]:[1000,1100];
      played=await game.move(knight,next);knight=next;
    }
    assert.ok(played.ok,played.message);
    const reply=await strategy.propose(game);
    assert.ok(reply.ok,`White move ${index+1} to ${to} failed. ${reply.reason}`);assert.equal(reply.piece,route.pieces?.[index]??"queensW");
    assert.deepEqual(reply.to,world(to));assert.equal(reply.captured,route.captures[index]);
    assert.deepEqual(world(local.turn.white.from),reply.from);
    assert.deepEqual(local.turn.white.to,to);assert.equal(local.turn.white.captured,reply.captured);
    const result=index<route.manualPrefix?await game.move(reply.from,reply.to):await strategy.play(game,reply);
    assert.ok(result.ok,result.message);
  }
  if(route.liberated){
    const [queen,destination]=route.liberated;
    assert.equal(session.board.get(queen.join()),"queensW");
    assert.ok(finiteMoves(queen,"queensW",session.board,bounds).has(destination.join()));
    assert.equal(await game.pieceAt(...world(queen)),"queensW");
    assert.ok(await game.validatePattern("queensW",world(queen),world(destination),null));
  }
});
