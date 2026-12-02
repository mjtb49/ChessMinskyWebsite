// Fork an assembled main line with a White piece other than the state queen.
// The finite local window and the remote clock/king origins are explicit.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {SparseGame} from "../../src/chess/game.js";
import {PositionStore,piecesInBounds} from "../../src/chess/position-store.js";
import {findBlackKingCapture,findWhiteKingCapture,originalKingSquares,trackedKingSquare} from "../../src/chess/king-squares.js";
import {gameMachineSnapshot} from "../../src/playback/abstract-machine.js";
import {MachinePlayback,clockPawnPosition} from "../../src/playback/machine-line.js";
import {MachineStrategy,ReviewedBlackOpponent} from "../../src/strategy/black/machine-strategy.js";
import {interiorAreaAt,deviationRegions} from "../../src/analysis/components/black-deviation-regions.js";
import {createCustomPosition} from "../../src/viewer/custom-position.js";
import {physicalProbeFingerprint} from "../march/fixtures/march-physical-fingerprint.js";
import {presetStore} from "../../test/helpers/march-replay.js";

const root = new URL("../../", import.meta.url);
const approvals = await readFile(new URL("src/data/reviews/component-redesign-reviews.json", root), "utf8");
const runtime = await physicalProbeFingerprint(import.meta.url);
const output = new URL("audit-results/white-side-moves/"+runtime+"/", root);
await mkdir(output,{recursive:true});
const prefixes = [0,6,16,24,28,34,36,38,48,64,88,124,152,214,318,478];
const radius = 12, sheltered = process.argv.includes("--sheltered"), limit = sheltered ? 52 : 12;
const ids = process.argv.slice(2).filter(s=>s!=="--sheltered");
assert.ok(ids.length, "Supply one or more preset directory names");
const hash = data => createHash("sha256").update(data).digest("hex");
async function position(id) {
  const match = /^(halt|two-halt)-(clock|bare)$/.exec(id);
  if (!match) return presetStore(id);
  const states = [{name:"H",instruction:["halt"]}];
  if (match[1]==="two-halt") states.unshift({name:"G",instruction:["halt"]},
    {name:"J",instruction:["jump if zero & decrement","0",["G"],["H"]]});
  const definition={name:id,start:match[1]==="halt"?"H":"J",states,registers:[["0",1],["1",0],["2",1]],
    defaultInputRegister:"0",fiftyMoveRule:match[2]==="clock"};
  const pieces=JSON.parse(await readFile(new URL("src/data/builder-pieces.json",root)));
  const p=await createCustomPosition(definition,id,pieces);
  return new PositionStore(p.manifest,p.templates,"",p.chunks);
}
const describe = ({from,to,piece,captured}) => ({from,to,piece,captured:captured??null});
const same = (a,b) => a && b && a[0]===b[0] && a[1]===b[1];
const box = ([x,y],r) => ({minX:x-r,maxX:x+r,minY:y-r,maxY:y+r});
const directions = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const knights = [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]];
const steps = {
  pawnsW:[[0,1],[-1,1],[1,1]], kingsW:directions, knightsW:knights,
  bishopsW:directions.slice(4), rooksW:directions.slice(0,4), queensW:directions,
};

async function available(game, from, piece) {
  if (!from || await game.pieceAt(...from)!==piece) return [];
  const found = [];
  for (const [dx,dy] of steps[piece]) {
    const to = [from[0]+dx, from[1]+dy], target = await game.pieceAt(...to);
    if (target?.endsWith("W") || !await game.validatePattern(piece,from,to,target)) continue;
    found.push({from,to,piece,captured:target??null});
  }
  return found;
}

async function kingAndClock(game, enclosed=false) {
  const options = [];
  for (const start of await originalKingSquares(game.store,"W")) {
    const from = trackedKingSquare(start,"kingsW",game.history);
    const moves=await available(game,from,"kingsW");
    options.push(...moves.filter(({to,captured})=>!enclosed || !captured && from[0]===start[0] &&
      to[0]===start[0] && Math.abs(from[1]-start[1])<=1 && Math.abs(to[1]-start[1])<=1));
  }
  const clock = clockPawnPosition(game.store.manifest,game.history);
  return [...options,...await available(game,clock,"pawnsW")];
}

async function shelteredMove(game, options) {
  const probe=new SparseGame(game.store);
  for (const move of options.toSorted((a,b)=>Number(b.piece==="kingsW")-Number(a.piece==="kingsW"))) {
    probe.restore(game.snapshot());
    probe.history=[...game.history];
    if((await probe.move(move.from,move.to)).ok && !await findBlackKingCapture(probe))return move;
  }
  return null;
}

async function inventory(game) {
  const queen = gameMachineSnapshot(game).positions[0];
  const pieces = new Map(), choices = new Map();
  for (const center of [queen,game.history.at(-1)?.to].filter(Boolean)) {
    const {pieces:visible,truncated} = await piecesInBounds(game.store,box(center,radius),game.removed,game.dynamic);
    assert.ok(!truncated);
    for (const [x,y,piece] of visible) if (piece.endsWith("W") && !same([x,y],queen)) pieces.set([x,y].join(),piece);
  }
  const add = move => choices.set(move.from+">"+move.to,move);
  for (const move of await kingAndClock(game)) add(move);
  for (const [square,piece] of pieces) {
    for (const move of await available(game,square.split(",").map(Number),piece)) add(move);
  }
  return [...choices.values()].sort((a,b)=>a.from[0]-b.from[0]||a.from[1]-b.from[1]||a.to[0]-b.to[0]||a.to[1]-b.to[1]);
}

const regions = new WeakMap();
async function owner(store, at) {
  for (const part of await store.componentsFor(box(at,0))) {
    const t = store.templates[part[1]], local = [at[0]-part[2],at[1]-part[3]];
    if (local[0]<0 || local[1]<0 || local[0]>=t.width || local[1]>=t.height) continue;
    if (!regions.has(t)) regions.set(t,deviationRegions(t));
    return {source:t.source,local,interior:interiorAreaAt(regions.get(t),local)};
  }
  return {source:"outside",interior:null};
}

for (const id of ids) {
  const store = await position(id), game = new SparseGame(store);
  const line = await MachinePlayback.attach(game,{requireWhiteInput:true});
  const strategy = new MachineStrategy(store,approvals), roots = [];
  for (let ply=0; ply<=prefixes.at(-1) && !game.outcome && !line.complete; ply++) {
    if (line.needsWhiteInput) assert.ok(line.confirmWhiteInput(2).ok);
    const visit=line.chapters.at(-1)?.context;
    const halt=visit?.phase==="instruction" && store.manifest.states[visit.state]?.[6]?.[0]==="halt";
    if (prefixes.includes(ply) || (halt && game.turn==="W")) {
      const before = game.snapshot(), candidates = await inventory(game);
      const record = {ply,candidates,branches:[],recorded:0}; roots.push(record);
      for (let index=0; index<candidates.length; index++) {
        let move = candidates[index], traveller = move.from;
        const piece = move.piece, opponent = new ReviewedBlackOpponent(strategy);
        const origin = await owner(store,move.from), rounds = [];
        let ending = "bound";
        for (let n=0; n<limit; n++) {
          if (same(move.from,traveller) && move.piece===piece) traveller=move.to;
          const moved = await game.move(move.from,move.to);
          assert.ok(moved.ok,moved.message);
          await line.prepare();
          if (!n && !line.paused && !game.outcome) {ending="recorded";record.recorded++;break;}
          const row = {white:describe(game.history.at(-1))}; rounds.push(row);
          if (game.outcome) {ending=game.outcome.reason;row.outcome=game.outcome;break;}
          let reply = await opponent.propose(game,line);
          if (reply.blackInput) reply = await opponent.resolveInput(game,reply,{value:"7",squareOffset:17});
          row.reason = reply.reason;
          if (!reply.ok) {ending="manual";break;}
          const played = await opponent.play(game,reply);
          assert.ok(played.ok,played.message);
          row.black=describe(game.history.at(-1)); row.clock=game.halfmoves;
          if (game.outcome) {ending=game.outcome.reason;row.outcome=game.outcome;break;}
          const capture = await findWhiteKingCapture(game);
          if (capture) {row.winningWhiteReply=describe(capture);ending="White king capture available";break;}
          const actor = await available(game,traveller,piece), waits = await kingAndClock(game,sheltered);
          const alternates = waits.filter(m=>!same(m.from,traveller));
          // Repeated advances and captures alternate with physical interruptions.
          const next = n%3===1 && alternates.length ? alternates : actor.length ? actor : waits;
          move = sheltered ? await shelteredMove(game,piece==="kingsW"?waits:[...waits,...actor]) :
            next.find(m=>m.captured) ?? next[(index+n)%next.length];
          if (!move) {ending="no selected White move";break;}
        }
        if (ending!=="recorded") record.branches.push({index,origin,ending,rounds});
        while (game.history.length>ply) assert.ok(game.undo());
        await line.prepare();
        if (line.needsWhiteInput) assert.ok(line.confirmWhiteInput(2).ok);
        assert.deepEqual(game.snapshot(),before);
      }
    }
    if (ply===prefixes.at(-1)) break;
    const advanced = await line.next(null,line.needsInput?{value:"7",squareOffset:17}:null);
    assert.ok(advanced.ok,advanced.message);
  }
  assert.equal(await physicalProbeFingerprint(import.meta.url),runtime,"Source changed during collection");
  const evidence = JSON.stringify({id,node:process.version,runtime,approvals:hash(approvals),prefixes,radius,limit,sheltered,roots});
  const digest = hash(evidence);
  await writeFile(new URL(id+"-"+digest+".json",output),evidence);
  console.log(id,roots.reduce((n,r)=>n+r.branches.length,0),"first deviations",digest);
}
