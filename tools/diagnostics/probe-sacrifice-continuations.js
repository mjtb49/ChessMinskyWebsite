// Replay accepted state-queen sacrifices from probe-white-queen-departures.js
// and physically branch at the first White decision after the capture.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {SparseGame} from "../../src/chess/game.js";
import {findWhiteKingCapture,originalKingSquares,trackedKingSquare} from "../../src/chess/king-squares.js";
import {PositionStore} from "../../src/chess/position-store.js";
import {clockPawnPosition,MachinePlayback} from "../../src/playback/machine-line.js";
import {MachineStrategy,ReviewedBlackOpponent} from "../../src/strategy/black/machine-strategy.js";
import {physicalProbeFingerprint} from "../march/fixtures/march-physical-fingerprint.js";

const paths=process.argv.slice(2);
assert.ok(paths.length,"Pass the JSON evidence file(s) from probe-white-queen-departures.js");
const data=new URL("../../src/data/",import.meta.url),read=async url=>JSON.parse(await readFile(url));
const digest=value=>createHash("sha256").update(value).digest("hex");
const templates=(await read(new URL("templates.json",data))).templates;
const approvals=await readFile(new URL("reviews/component-redesign-reviews.json",data),"utf8");
const runtime=await physicalProbeFingerprint(import.meta.url);
const directory=new URL("../../audit-results/sacrifice-continuations/",import.meta.url);
await mkdir(directory,{recursive:true});
const describe=({from,to,piece,captured})=>({from,to,piece,captured:captured??null});
const offered=row=>row.black?.captured==="queensW";

async function whiteChoices(game,entry,sacrifice) {
  const found=new Map(),add=(from,to,piece,kind)=>found.set(JSON.stringify([from,to]),{from,to,piece,kind});
  // Each move into or away from these three squares can uncover a pawn push
  // or capture. Also include every explicitly signed first White branch.
  for(const [x,y] of [sacrifice.from,sacrifice.to,entry.move.from]) {
    for(const dx of [-1,0,1]) {
      const from=[x+dx,y-1];
      if(await game.pieceAt(...from)!=="pawnsW")continue;
      for(const delta of [-1,0,1])add(from,[from[0]+delta,y],"pawnsW","local pawn");
    }
  }
  const root=entry.preview.nodes[1];
  for(const child of root.children) {
    const m=entry.preview.nodes[child].move;
    if(m.piece?.endsWith("W"))add(entry.context.world(m.from),entry.context.world(m.to),m.piece,"certified");
  }
  if(root.handoff)add(entry.context.world(root.handoff.from),entry.context.world(root.handoff.to),"pawnsW","handoff");
  const clock=clockPawnPosition(game.store.manifest,game.history);
  if(clock)add(clock,[clock[0],clock[1]+1],"pawnsW","clock");
  for(const start of await originalKingSquares(game.store,"W")) {
    const from=trackedKingSquare(start,"kingsW",game.history);
    if(from)for(const dy of [-1,1])add(from,[from[0],from[1]+dy],"kingsW","king");
  }
  const legal=[];
  for(const move of found.values()) {
    const target=await game.pieceAt(...move.to);
    if(!target?.endsWith("W") && await game.pieceAt(...move.from)===move.piece
      && await game.validatePattern(move.piece,move.from,move.to,target))legal.push(move);
  }
  return legal;
}

for(const path of paths) {
  const raw=await readFile(path),source=JSON.parse(raw),preset=new URL("positions/"+source.id+"/",data);
  assert.equal(digest(approvals),source.approvals);
  const manifest=await read(new URL("manifest.json",preset));
  const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks).map(async([key,value])=>
    [key,await read(new URL(value.file,preset))])));
  const game=new SparseGame(new PositionStore(manifest,templates,"",chunks));
  const line=await MachinePlayback.attach(game,{requireWhiteInput:true});
  const strategy=new MachineStrategy(game.store,approvals),roots=[];
  let decisions=0,played=0,paired=0,immediateWins=0;
  const undoTo=length=>{while(game.history.length>length)assert.ok(game.undo());};
  async function reply(opponent,move) {
    const white=await game.move(move.from,move.to);
    assert.ok(white.ok,white.message);
    const row={kind:move.kind,white:describe(game.history.at(-1))};
    decisions++;
    let response=await opponent.propose(game,line);
    if(response.blackInput)response=await opponent.resolveInput(game,response,{value:"7",squareOffset:17});
    row.reason=response.reason;
    if(response.ok) {
      const physical=await opponent.play(game,response);
      assert.ok(physical.ok,physical.message);
      row.black=describe(game.history.at(-1));played++;
      const win=await findWhiteKingCapture(game);
      if(win){row.whiteWin=describe(win);immediateWins++;}
    }
    return row;
  }
  async function inspect(opponent,record) {
    const entry=opponent.certificates.at(-1),length=game.history.length;
    assert.equal(entry.move,game.history.at(-1));
    const options=await whiteChoices(game,entry,record.white);
    const root={ply:length-2,white:record.white,black:record.black,choices:[]};
    roots.push(root);
    for(const move of options) {
      const row=await reply(opponent,move);
      root.choices.push(row);
      if(row.black && !game.outcome && ["clock","king"].includes(move.kind)) {
        row.delayed=[];
        const afterWait=await whiteChoices(game,entry,record.white);
        for(const candidate of afterWait.filter(m=>!["clock","king"].includes(m.kind))) {
          const delayed=await reply(opponent,candidate);
          row.delayed.push(delayed);paired++;
          undoTo(length+2);
        }
      }
      undoTo(length);
    }
  }
  async function playRecorded(opponent,record) {
    const moved=await game.move(record.white.from,record.white.to);
    assert.ok(moved.ok,moved.message);
    await line.prepare();
    let response=await opponent.propose(game,line);
    if(response.blackInput)response=await opponent.resolveInput(game,response,record.input);
    const result=await opponent.play(game,response);
    assert.ok(result.ok,response.reason??result.message);
    assert.deepEqual(describe(game.history.at(-1)),record.black);
  }
  for(let ply=0;ply<=source.prefix.length;ply++) {
    if(line.needsWhiteInput)assert.ok(line.confirmWhiteInput(2).ok);
    for(const br of source.branches.filter(b=>b.ply===ply && (offered(b) || b.continuations.some(offered)))) {
      const opponent=new ReviewedBlackOpponent(strategy);
      await playRecorded(opponent,br);
      if(offered(br))await inspect(opponent,br);
      for(const next of br.continuations.filter(offered)) {
        await playRecorded(opponent,next);
        await inspect(opponent,next);
        undoTo(ply+2);
      }
      undoTo(ply);await line.prepare();
      if(line.needsWhiteInput)assert.ok(line.confirmWhiteInput(2).ok);
    }
    if(ply<source.prefix.length) {
      const next=await line.next(null,line.needsInput?{value:"7",squareOffset:17}:null);
      assert.ok(next.ok,next.message);
      assert.deepEqual(describe(game.history.at(-1)),source.prefix[ply]);
    }
  }
  assert.equal(await physicalProbeFingerprint(import.meta.url),runtime,"Source changed during probe");
  const counts={sacrifices:roots.length,decisions,played,paired,immediateWins};
  const result=JSON.stringify({id:source.id,node:process.version,runtime,inputSha256:digest(raw),counts,roots});
  const hash=digest(result);
  await writeFile(new URL(hash+".json",directory),result);
  console.log(source.id,JSON.stringify(counts),hash);
}
