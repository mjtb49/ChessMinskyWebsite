import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {cpus} from "node:os";
import {SparseGame} from "../../../src/chess/game.js";
import {findBlackKingCapture,findWhiteKingCapture,trackedKingSquare} from "../../../src/chess/king-squares.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {forkMarchGame,marchHistoryFailure} from "../../../src/march/victory-march-history.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {localBlackReplies} from "../../../src/review/march/games/march-clock-branches.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {twoHaltDefinition} from "../fixtures/march-probe-machines.js";

const root=new URL("../../../",import.meta.url);
const material=await readFile(new URL("src/data/builder-pieces.json",root));
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const bounds={prefixPlies:650,blackTurns:8,nodesPerRoot:12000};
const runtime=await physicalProbeFingerprint(import.meta.url);
const dir=new URL("audit-results/victory-march/halt-chamber-switches/"+runtime+"/",root);
const compact=m=>({from:m.from,to:m.to,piece:m.piece,captured:m.captured??null});
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const count=(table,key)=>{table[key]=(table[key]??0)+1;};

function machine(chambers,target,clock){
  const definition=twoHaltDefinition(target,clock);
  if(chambers===3){
    // Two successive JZDEC instructions can reach each of the three HALTs.
    definition.name="Three HALT chambers";
    definition.states.splice(2,0,{name:"Third",instruction:["halt"]});
    definition.states.at(-1).instruction[3]=["Choose"];
    definition.states.push({name:"Choose",instruction:["jump if zero & decrement","0",["Second"],["Third"]]});
  }
  return definition;
}

function pockets(store){
  return store.manifest.overview.components.filter(([i])=>store.templates[i].source==="state_caps/halt_state_top.txt")
    .sort((a,b)=>a[1]-b[1]).map(([id,x,y])=>{
      const t=store.templates[id],pieces=t.pieces.filter(([, ,p])=>p.endsWith("B"));
      return {store,originals:new Map(pieces.map(([u,v,p])=>[[x+u,y+v].join(),p])),
        bounds:{minX:x,maxX:x+t.width-1,minY:y,maxY:y+t.height-1}};
    });
}

async function candidates(f,board){
  const moves=[];
  for(const [chamber,pocket] of f.pockets.entries()){
    for(const move of await localBlackReplies(pocket,board))moves.push({...compact(move),chamber});
  }
  return moves;
}

async function audit(f,board){
  const result=await f.invariants.inspect(board);
  assert.ok(result.ok,result.reason);
  const march=await victoryMarchState(board);
  if(march?.part){
    const failure=await marchHistoryFailure(board,march,undefined,f.invariants);
    assert.ok(!failure,failure?.reason);
  }
  if(board.turn==="B"&&!board.outcome){
    const win=await findBlackKingCapture(board);
    assert.ok(!win,"Black can capture a White king with "+JSON.stringify(win));
  }
}

async function pair(f,board,black,playback){
  const b=await board.move(black.from,black.to);
  assert.ok(b.ok,b.message);assert.ok(!board.outcome,"Black ended the game.");
  const blackClock=board.halfmoves;
  await audit(f,board);
  const white=await f.white.propose(board,{playback});
  assert.ok(white.ok&&!white.priorInvariantFailure,white.priorInvariantFailure?.reason??white.reason);
  const w=await f.white.play(board,white);
  assert.ok(w.ok,w.message);
  if(board.outcome){
    assert.equal(board.outcome.reason,"king-capture");
    assert.equal(board.outcome.winner,"W");
    assert.equal(white.captured,"kingsB");
  }else await audit(f,board);
  return {black,blackClock,white:{...compact(white),stage:white.marchStage??white.role},clock:board.halfmoves};
}

async function entry(f,board,target,preparation){
  const playback=await MachinePlayback.attach(board),visits=new Map();
  while(!(board.turn==="B"&&playback.active.instance.binding.id.startsWith("transition-arrive-")&&
      playback.chapters.at(-1).context.state===target)){
    assert.ok(board.history.length<bounds.prefixPlies);
    const played=await playback.next();assert.ok(played.ok,played.message);
  }
  const firstDeviation=board.history.length+1,remote=(target+1)%f.pockets.length;
  const home=board.store.manifest.kings.black[remote],away=[home[0],home[1]-1];
  const top=f.pockets[target].bounds;
  for(let turn=0;board.history.length<bounds.prefixPlies;turn++){
    let black;
    if(preparation==="shuttle"||turn===0){
      const down=await board.pieceAt(...home)==="kingsB";
      black={from:down?home:away,to:down?away:home,piece:"kingsB",captured:null,chamber:remote};
    }else{
      const moves=await candidates(f,board);
      // Give every chamber turns before the attack and try to interpose a
      // rook over the king's original square. Prefer a new move on repeats.
      const preferred=(target+turn-1)%f.pockets.length;
      const score=m=>90*Number(m.captured==="queensW")+60*Number(m.chamber===preferred)+
        35*Number(m.piece==="rooksB"&&m.to[1]<m.from[1])+12*Number(m.piece==="pawnsB")-
        25*(visits.get(m.from+">"+m.to)??0);
      for(const candidate of moves.sort((a,b)=>score(b)-score(a))){
        const after=forkMarchGame(board),played=await after.move(candidate.from,candidate.to);
        assert.ok(played.ok,played.message);
        if(!after.outcome&&!await findWhiteKingCapture(after)){black=candidate;break;}
      }
    }
    assert.ok(black,"Every preparation move exposes a king before White enters HALT.");
    const k=black.from+">"+black.to;visits.set(k,(visits.get(k)??0)+1);
    const edge=await pair(f,board,black,playback),{from,to,piece}=edge.white;
    if(piece==="queensW"&&from[1]>top.maxY&&to[1]<=top.maxY&&to[1]>=top.minY&&to[0]>=top.minX&&to[0]<=top.maxX){
      // Rewind both physical plies to Black's turn before the visitor entered HALT.
      assert.ok(board.undo());assert.ok(board.undo());await audit(f,board);
      return firstDeviation;
    }
    assert.ok(!board.outcome,"The king fell before the expected first entry into HALT.");
  }
  throw Error("Could not reach the HALT entry.");
}

async function survey(spec,earlier){
  const [size,index,layout,prep]=spec.split("-"),chambers=Number(size),target=Number(index);
  const definition=machine(chambers,target,layout==="clock");
  const {manifest,templates,chunks}=await createCustomPosition(definition,"halt-switches",JSON.parse(material));
  const store=new PositionStore(manifest,templates,"",chunks),board=new SparseGame(store),white=new WhiteStrategy(store);
  const f={white,invariants:await white.worldInvariants(),pockets:pockets(store)};
  const stats={nodes:0,choices:0,wins:0,blackActors:{},winDepth:{},capturedKing:{},lastChamber:{},
    prefixesWithSwitch:0,winWithSwitch:0,maxClock:0};
  const result={spec,definition,bounds,earlier,runtime,material:sha(material),node:process.version,platform:process.platform,
    cpu:cpus()[0].model,roots:manifest.kings,stats,edges:[],stops:[],failures:[]};
  async function visit(g,depth,parent,last,switched){
    if(depth===bounds.blackTurns||stats.nodes>=bounds.nodesPerRoot){result.stops.push(parent);return;}
    stats.nodes++;
    const moves=await candidates(f,g);assert.ok(moves.length,"No native chamber move");
    for(const m of moves){
      const id=result.edges.length,branch=forkMarchGame(g);
      const changed=last!==undefined&&last!==m.chamber,hasSwitch=changed||switched;
      if(changed)stats.prefixesWithSwitch++;
      f.invariants.inheritCheckedHistory(g,branch);
      let edge={parent,black:m};
      result.edges.push(edge);stats.choices++;
      count(stats.blackActors,[m.chamber,m.piece,m.captured??"quiet"].join("/"));
      try{
        Object.assign(edge,await pair(f,branch,m));
        stats.maxClock=Math.max(stats.maxClock,edge.blackClock,edge.clock);
        if(branch.outcome){
          const winner=manifest.kings.black.findIndex(home=>same(trackedKingSquare(home,"kingsB",branch.history.slice(0,-1)),edge.white.to));
          assert.ok(winner>=0);edge.king=winner;
          stats.wins++;stats.winWithSwitch+=Number(hasSwitch);
          count(stats.winDepth,depth+1);count(stats.capturedKing,winner);count(stats.lastChamber,m.chamber);
        }else await visit(branch,depth+1,id,m.chamber,hasSwitch);
      }catch(error){result.failures.push({edge:id,reason:error.message});}
    }
  }
  try{
    result.firstDeviation=await entry(f,board,target,prep);
    for(let n=0;n<2*earlier;n++)assert.ok(board.undo());
    await audit(f,board);
    result.clock=board.halfmoves;stats.maxClock=board.halfmoves;
    result.positionSha256=sha(JSON.stringify([[...board.removed].sort(),[...board.dynamic].sort(),board.turn,board.halfmoves]));
    result.prefix=board.history.map(compact);
    await visit(board,0,-1,undefined,false);
  }catch(error){result.failures.push({edge:-1,reason:error.message});}
  finally{white.dispose();}
  assert.equal(await physicalProbeFingerprint(import.meta.url),runtime,"Source changed during probe");
  const bytes=JSON.stringify(result),hash=sha(bytes);
  await mkdir(dir,{recursive:true});await writeFile(new URL(spec+"-earlier"+earlier+"-"+hash+".json",dir),bytes);
  console.log(spec,"earlier",earlier,result.prefix?.length,JSON.stringify(stats),result.stops.length,"stops",result.failures.length,"failures",hash);
  if(result.failures.length)console.log(result.failures[0]);
  if(result.stops.length||result.failures.length)process.exitCode=1;
}

const specs=[];
for(const size of [2,3])for(let target=0;target<size;target++)for(const layout of ["clock","bare"])for(const prep of ["shuttle","rook"]){
  specs.push([size,target,layout,prep].join("-"));
}
const option=process.argv.slice(2).find(arg=>arg.startsWith("--earlier="));
const earlier=option===undefined?0:Number(option.slice("--earlier=".length));
assert.ok(Number.isInteger(earlier)&&earlier>=0&&earlier<=2,"--earlier accepts 0, 1 or 2 Black turns");
const args=process.argv.slice(2).filter(arg=>arg!==option);
for(const spec of args.length?args:specs){
  assert.ok(specs.includes(spec),"Expected one or more of "+specs.join(" "));
  await survey(spec,earlier);
}
