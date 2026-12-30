import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {ComponentPlayback} from "../../src/playback/component-lines.js";
import {ProgrammedPlay} from "../../src/playback/programmed-play.js";
import {proposeDeviatorWait} from "../../src/playback/deviator-wait.js";
import {SparseGame} from "../../src/chess/game.js";
import {PositionStore} from "../../src/chess/position-store.js";
import {localQueenReturn} from "../../src/playback/state-queen-local-return.js";

function position(pieces,{markers={},halt=false}={}) {
  const manifest={bounds:{minX:0,maxX:31,minY:0,maxY:31},chunkSize:64,maxComponentWidth:32,maxComponentHeight:32,
    chunks:{"0,0":{}},lines:[],states:halt?[[0,"H",0,31,0,31,["halt"]]]:[],registerRays:{},markers,
    kings:{white:pieces.filter(p=>p[2]==="kingsW").map(p=>p.slice(0,2)),black:pieces.filter(p=>p[2]==="kingsB").map(p=>p.slice(0,2))}};
  return new SparseGame(new PositionStore(manifest,[{source:"Test/wait",width:32,height:32,pieces}],"",{"0,0":[[0,0,0,0]]}));
}

test("a new pawn blockade leaves an unvisited three-sided route back to a local mark",async()=>{
  const home=[4,4],mark=[4,8],away=[12,4];
  const pieces=[[...home,"queensW"],[8,5,"pawnsB"],[20,20,"kingsB"],[24,24,"kingsW"]];
  // The queen can travel along the perimeter of the inner 9-by-9 square.
  // (8,5) is initially occupied by the pawn which cuts the bottom passage.
  for(let x=3;x<=13;x++)for(let y=3;y<=13;y++){
    const passage=x>=4&&x<=12&&y>=4&&y<=12&&(x===4||x===12||y===4||y===12);
    if(!passage&&(x!==8||y!==5))pieces.push([x,y,"pawnsW"]);
  }
  const game=position(pieces,{markers:{whiteQueenStart:home}}),squares={home,mark};
  const line={start:"start",bounds:{minX:3,maxX:13,minY:3,maxY:13},squares,
    actors:{stateQueen:{piece:"queensW",external:true}},
    nodes:{start:{edges:[{id:"advance",actor:"stateQueen",to:"mark",next:"complete"}]},complete:{edges:[]}}};
  const playback=new ComponentPlayback(game,{origin:[0,0],line,square:name=>squares[name]},{stateQueen:home});
  assert.ok((await game.move(home,away)).ok);
  assert.ok((await game.move([8,5],[8,4])).ok);playback.sync();
  assert.equal(await game.validatePattern("queensW",away,home,null),false);
  let queen=away,blackKing=[20,20],moves=0;
  while(queen.join()!==mark.join() && moves<6){
    const step=await proposeDeviatorWait(game,()=>true,playback);
    assert.equal(step.piece,"queensW",step.reason);assert.deepEqual(step.from,queen);
    assert.ok((await game.move(step.from,step.to)).ok);
    queen=step.to;moves++;
    const nextKing=[20,blackKing[1]===20?19:20];
    assert.ok((await game.move(blackKing,nextKing)).ok);blackKing=nextKing;playback.sync();
  }
  assert.deepEqual(queen,mark);assert.ok(moves>=3);
  assert.equal(await game.pieceAt(8,4),"pawnsB");
});

test("a distant return mark has distinct candidate squares near the exact coordinate limit",async()=>{
  const x=Number.MAX_SAFE_INTEGER-24,from=[-x,0],to=[x,0],target={to,captured:null};
  const game={dynamic:new Map(),removed:new Set(),
    slidingRayLimits:async()=>[{dx:1,dy:0,distance:Infinity,capture:false}]};
  const checked=new Set();
  const safe=async(_board,_from,landing)=>{
    assert.ok(landing.every(Number.isSafeInteger));
    if(landing[0]===x)return true;
    assert.equal(checked.has(landing[0]),false,"Scanned a staging square twice");
    checked.add(landing[0]);
    return false;
  };
  const route=await localQueenReturn(game,from,[target],safe,()=>assert.fail("An unsafe staging square was used"),{},()=>true);
  assert.equal(route,null);
  for(let offset=-12;offset<=12;offset++)if(offset)assert.ok(checked.has(x+offset),"Missed staging offset "+offset);
});

for(const side of ["W","B"])test(`${side} first deviates, shuttles its king and can choose another move without losing the responder`,async()=>{
  const game=position([[5,5,"kingsW"],[25,25,"kingsB"],[1,1,"rooksW"],[30,30,"rooksB"]],{halt:true});
  const from=side==="W"?[1,1]:[30,30],toward=side==="W"?1:-1;
  game.turn=side;
  const original=[...from],away=[from[0],from[1]+toward];
  await game.move(from,away);
  const playback={paused:"Deviation",deviation:{index:0,move:game.history[0]}};
  const guard=side==="W"?[25,25]:[5,5],guardStep=side==="W"?-1:1;
  const defender={propose:async()=>{
    const start=await game.pieceAt(...guard)==="kings"+game.turn;
    const other=[guard[0],guard[1]+guardStep];
    return {ok:true,from:start?guard:other,to:start?other:guard,reason:"Supported response"};
  },play:async(g,p,opts)=>g.move(p.from,p.to,opts)};
  const c=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback,whiteFor:()=>defender,blackFor:()=>defender});
  c.setBoth(true);
  assert.ok((await c.move()).ok);
  assert.equal(c.isDummyMove(game.history.at(-1)),false,"The defender's king move is a programmed reply");
  const first=await c.refresh();
  assert.equal(first.kind,"dummy");assert.equal(first.piece,"kings"+side);assert.equal(await c.refresh(),first);
  assert.ok((await c.move(first.from,first.to)).ok);
  assert.equal(c.isDummyMove(game.history.at(-1)),true,"Playing the exact dummy on the board counts");
  assert.equal((await c.refresh()).kind,"response");assert.ok((await c.move()).ok);
  const back=await c.refresh();
  assert.deepEqual([back.from,back.to],[first.to,first.from]);assert.ok((await c.move()).ok);
  assert.equal(c.isDummyMove(game.history.at(-1)),true,"The automatic king shuttle counts");
  assert.equal(c.automatic[side],true);
  game.undo();c.invalidate();
  const restored=await c.refresh();assert.deepEqual([restored.from,restored.to],[back.from,back.to]);
  assert.ok((await c.move(away,original)).ok);
  assert.equal(c.isDummyMove(game.history.at(-1)),false,"A different legal move on the same turn is manual");
  assert.equal((await c.refresh()).kind,"response");assert.equal(c.evaluate().firstDeviator,side);
  assert.equal(c.evaluate().kind,"strategy");
});

test("a blocked or attacked HALT king leaves the dummy turn to another safe king",async()=>{
  const game=position([[4,5,"kingsB"],[15,15,"kingsB"],[6,5,"knightsW"]],{halt:true});
  game.turn="B";
  const wait=await proposeDeviatorWait(game);
  assert.deepEqual(wait.from,[15,15]);assert.deepEqual(wait.to,[15,14]);
  assert.equal(game.history.length,0);assert.equal(await game.pieceAt(6,5),"knightsW");
});

test("successive waits recheck the actual enemy, path and original attack at a previous rejection offset",async()=>{
  async function waiting(pieces){
    const game=position(pieces);
    game.turn="B";game.dynamic.set("10,10","queensB");
    const rayFrom=game.store.firstOccupiedOnRay.bind(game.store),scanned=[];
    game.store.firstOccupiedOnRay=(from,...rest)=>{scanned.push(from.join());return rayFrom(from,...rest);};
    const move=await proposeDeviatorWait(game);
    return {move,scanned};
  }
  const first=[15,11,"pawnsW"],second=[15,9,"pawnsW"];
  const repeated=await waiting([first,second,[16,10,"pawnsW"]]);
  // Both vertical steps would make a new capture five files to the right.
  // The target five files right of the horizontal step was already attacked.
  assert.deepEqual(repeated.move.to,[11,10]);
  assert.ok(repeated.scanned.includes("10,11"));
  assert.ok(!repeated.scanned.includes("10,9"));
  assert.ok(repeated.scanned.includes("11,10"));
  // Reusing the offset cannot rule out a wait across a blocker, nor one
  // for which the corresponding enemy does not exist on this board.
  for(const material of [[first,second,[12,9,"pawnsB"]],[first]]){
    const checked=await waiting(material);
    assert.deepEqual(checked.move.to,[10,9]);
    assert.ok(checked.scanned.includes("10,9"));
  }
});

for(const side of ["B","W"])test("a missing king index still finds an unmoved "+side+" king on its actual placement",async()=>{
  const piece="kings"+side;
  const templates=[
    {source:"test/waiting-resources",width:32,height:32,pieces:[[26,25,"queensB"],[2,1,"pawnsW"]]},
    {source:"test/king-cell",width:4,height:4,pieces:[[1,2,piece]]},
    {source:"test/unplaced-king-cell",width:4,height:4,pieces:[[1,1,piece]]},
  ];
  const manifest={bounds:{minX:0,minY:0,maxX:31,maxY:31},chunkSize:64,maxComponentWidth:32,maxComponentHeight:32,
    chunks:{"0,0":{}},lines:[],states:[],markers:{registerQueens:[[26,25]],clockPawnStart:[2,1]},registerRays:{}};
  if(side==="W")manifest.kings={black:[]}; // Older indices can omit one side or the whole record.
  const chunks={"0,0":[[0,0,0,0],[1,1,8,9],[2,1,18,9]]};
  const game=new SparseGame(new PositionStore(manifest,templates,"",chunks));
  const old=[9,11],live=[19,11],edited=[14,22];
  game.restore({...game.snapshot(),turn:side,removed:new Set([old.join()])});
  const wait=await proposeDeviatorWait(game);
  assert.equal(wait.piece,piece,wait.reason);
  assert.deepEqual(wait.from,live);
  assert.ok((await game.move(wait.from,wait.to)).ok);

  // Replacing the position removes the other original. The cached static
  // lookup must yield to the current sparse overlay, also after Undo.
  game.undo();
  game.restore({...game.snapshot(),turn:side,removed:new Set([old.join(),live.join()]),dynamic:new Map([[edited.join(),piece]])});
  const replacement=await proposeDeviatorWait(game);
  assert.equal(replacement.piece,piece,replacement.reason);
  assert.deepEqual(replacement.from,edited);
  assert.ok((await game.move(replacement.from,replacement.to)).ok);
});

test("a king on the last exact rank chooses a legal step back onto the board",async()=>{
  const game=position([]),from=[0,Number.MAX_SAFE_INTEGER];
  game.restore({...game.snapshot(),turn:"B",dynamic:new Map([[from.join(),"kingsB"]])});
  const wait=await proposeDeviatorWait(game);
  assert.equal(wait.piece,"kingsB",wait.reason);
  assert.ok(wait.to.every(Number.isSafeInteger),"The proposed king destination must be an exact square.");
  assert.ok((await game.move(wait.from,wait.to)).ok);
});

test("a vacated king origin leaves the replacement rook's quiet waiting squares available",async()=>{
  const game=position([[4,4,"kingsB"]]);
  game.restore({...game.snapshot(),turn:"B",removed:new Set(["4,4"]),dynamic:new Map([["4,4","rooksB"]])});
  const wait=await proposeDeviatorWait(game);
  assert.equal(wait.piece,"rooksB",wait.reason);
  assert.match(wait.reason,/Black has no king/i);
  assert.deepEqual(wait.from,[4,4]);
  assert.ok((await game.move(wait.from,wait.to)).ok);
});

test("with several live kings the previous safe king shuttles back first",async()=>{
  const game=position([[5,5,"kingsB"],[25,25,"kingsB"],[12,16,"pawnsW"]],{halt:true});game.turn="B";
  const first=await proposeDeviatorWait(game);assert.ok((await game.move(first.from,first.to)).ok);
  assert.ok((await game.move([12,16],[12,17])).ok);
  const back=await proposeDeviatorWait(game);assert.deepEqual([back.from,back.to],[first.to,first.from]);
});

test("a changed HALT chamber offers a safe side step before a register wait",async()=>{
  const game=position([[4,5,"kingsB"],[3,5,"pawnsB"],[4,6,"pawnsB"],[5,5,"pawnsB"],
    [6,5,"knightsW"],[10,10,"pawnsW"],[26,25,"queensB"]],{halt:true,markers:{registerQueens:[[26,25]]}});
  game.turn="B";assert.ok((await game.move([3,5],[3,4])).ok);
  assert.ok((await game.move([10,10],[10,11])).ok);
  const wait=await proposeDeviatorWait(game);
  assert.deepEqual([wait.from,wait.to],[[4,5],[3,5]]);assert.equal(wait.piece,"kingsB");
  assert.ok((await game.move(wait.from,wait.to)).ok);assert.ok((await game.move([10,11],[10,12])).ok);
  const back=await proposeDeviatorWait(game);assert.deepEqual([back.from,back.to],[wait.to,wait.from]);
});

test("a quiet shuttle by another king takes priority over a discovered attack",async()=>{
  const game=position([[4,5,"kingsB"],[15,15,"kingsB"],[1,5,"rooksB"],[9,5,"pawnsW"]],{halt:true});
  game.turn="B";
  assert.deepEqual((await proposeDeviatorWait(game)).from,[15,15]);
});

test("another quiet king shuttle takes priority over a new threat or a pawn attack on the landing",async()=>{
  for(const [x,y,target] of [[3,3,"pawnsW"],[4,3,"knightsW"]]) {
    const game=position([[4,5,"kingsB"],[15,15,"kingsB"],[x,y,target]],{halt:true});
    game.turn="B";
    assert.deepEqual((await proposeDeviatorWait(game)).from,[15,15]);
  }
});

for(const side of ["W","B"])test(`a safe ${side} king step with a new attack takes priority over another physical wait`,async()=>{
  const enemy=side==="W"?"B":"W",step=side==="W"?1:-1;
  const around=[[3,4],[5,4],[3,5],[5,5],[3,6],[5,6],[4,5-step]];
  const pieces=[...around.map(p=>[...p,"pawns"+side]),[4,5+2*step,"knights"+enemy],
    [26,25,side==="W"?"pawnsW":"queensB"]];
  const markers=side==="W"?{clockPawnStart:[26,25]}:{registerQueens:[[26,25]]};
  const fallback=position(pieces,{halt:true,markers});fallback.turn=side;
  const other=await proposeDeviatorWait(fallback);
  assert.deepEqual(other.from,[26,25]);assert.ok((await fallback.move(other.from,other.to)).ok);

  const game=position([...pieces,[4,5,"kings"+side]],{halt:true,markers});game.turn=side;
  const wait=await proposeDeviatorWait(game);
  assert.deepEqual([wait.from,wait.to],[[4,5],[4,5+step]]);
  assert.ok((await game.move(wait.from,wait.to)).ok);
  assert.ok(await game.validatePattern(wait.piece,wait.to,[4,5+2*step],"knights"+enemy));
  assert.equal(game.history.at(-1).captured,null);
});

test("a safe king step opening a rook attack takes priority over a register wait",async()=>{
  const game=position([[4,5,"kingsB"],[3,5,"rooksB"],[5,5,"pawnsW"],
    [26,25,"queensB"]],{halt:true,markers:{registerQueens:[[26,25]]}});game.turn="B";
  const wait=await proposeDeviatorWait(game);
  assert.equal(wait.piece,"kingsB");assert.deepEqual(wait.to,[4,4]);
  assert.ok((await game.move(wait.from,wait.to)).ok);
  assert.ok(await game.validatePattern("rooksB",[3,5],[5,5],"pawnsW"));
});

test("an unattacked king step that uncovers another friendly king cannot displace a register wait",async()=>{
  const walls=[[3,5],[5,5],[3,6],[5,6],[3,7],[4,7],[5,7]].map(p=>[...p,"pawnsB"]);
  const game=position([...walls,[4,4,"kingsB"],[4,6,"kingsB"],[4,3,"rooksW"],[6,6,"knightsW"],
    [26,25,"queensB"]],{halt:true,markers:{registerQueens:[[26,25]]}});game.turn="B";
  const wait=await proposeDeviatorWait(game);
  assert.equal(wait.piece,"queensB");assert.ok((await game.move(wait.from,wait.to)).ok);
  assert.match(wait.reason,/no safe king (?:move|step)/i);
});

test("the kingless Small INC has a physical register wait and an independent White clock pawn",async()=>{
  const load=async path=>JSON.parse(await readFile(new URL("../../src/data/"+path,import.meta.url)));
  const id="small-inc",prefix="positions/"+id+"/",manifest=await load(prefix+"manifest.json"),{templates}=await load("templates.json");
  const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks).map(async([k,v])=>[k,await load(prefix+v.file)])));
  const game=new SparseGame(new PositionStore(manifest,templates,"",chunks));
  const white=await proposeDeviatorWait(game);assert.equal(white.piece,"pawnsW");
  assert.deepEqual(white.from,manifest.markers.clockPawnStart);
  assert.ok((await game.move(white.from,white.to)).ok);
  const black=await proposeDeviatorWait(game);assert.equal(black.piece,"queensB");
  assert.ok(manifest.markers.registerQueens.some(p=>p.join()===black.from.join()));
  assert.ok((await game.move(black.from,black.to)).ok);assert.equal(game.history.at(-1).captured,null);
});

for(const side of ["W","B"])test(`a loose ${side} queen can wait farther down a blocked pipe when adjacent steps create attacks`,async()=>{
  const friends=[[9,9],[10,9],[11,9],[9,10],[11,10],[9,11],[11,11],[10,14]].map(p=>[...p,"pawns"+side]);
  const enemy=side==="W"?"B":"W";
  const game=position([...friends,[14,15,"pawns"+enemy],[14,12,"pawns"+enemy]]);
  game.turn=side;game.dynamic.set("10,10","queens"+side);
  const before=game.snapshot(),wait=await proposeDeviatorWait(game);
  assert.ok(wait.ok,wait.reason);
  assert.deepEqual(wait.from,[10,10]);assert.deepEqual(wait.to,[10,13]);
  assert.deepEqual(game.snapshot(),before);
  assert.ok((await game.move(wait.from,wait.to)).ok);
  assert.equal(game.history.at(-1).captured,null);
  game.undo();
  // A new guard controlling the only quiet landing rules out that wait.
  game.restore({...game.snapshot(),dynamic:new Map([...game.dynamic,["12,14","knights"+enemy]])});
  assert.equal((await proposeDeviatorWait(game)).manual,true);
});

test("when the only empty king destination is attacked the viewer leaves the deviator in manual control",async()=>{
  const occupied=[[3,4],[5,4],[3,5],[5,5],[3,6],[4,6],[5,6]].map(p=>[...p,"pawnsW"]);
  const game=position([[4,5,"kingsB"],[6,5,"knightsW"],...occupied],{halt:true});
  game.turn="B";
  const action=await proposeDeviatorWait(game);
  assert.equal(action.ok,false);assert.equal(action.manual,true);assert.equal(game.history.length,0);
});

test("changing position during a physical dummy safety scan discards the old decision",async()=>{
  const game=position([[4,5,"kingsB"],[30,30,"rooksB"],[12,10,"rooksW"]],{halt:true});
  game.turn="B";await game.move([30,30],[30,29]);await game.move([12,10],[12,11]);
  const playback={paused:"deviation",deviation:{index:0,move:game.history[0]}};
  const c=new ProgrammedPlay({getGame:()=>game,getPlayback:()=>playback});
  c.records.set(game.history[1],{side:"W",verified:true,matches:true});
  let start,resume;
  const entered=new Promise(done=>start=done),gate=new Promise(done=>resume=done);
  const read=game.pieceAt.bind(game);
  game.pieceAt=async(x,y)=>{start();await gate;return read(x,y);};
  const pending=c.refresh();await entered;
  game.undo();c.invalidate();resume();
  assert.equal(await pending,null);assert.equal(c.action,null);assert.equal(game.history.length,1);
});
