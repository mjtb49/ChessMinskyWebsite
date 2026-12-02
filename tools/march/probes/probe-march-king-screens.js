import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir, writeFile} from "node:fs/promises";
import {clockPawnPosition} from "../../../src/chess/clock-pawn.js";
import {originalKingSquares, trackedKingSquare} from "../../../src/chess/king-squares.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {marchTravellingSquares} from "../../../src/march/routes/victory-march-route.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {captureBranchBoard} from "../../../src/review/march/captures/march-capture-branch.js";
import {choicesAfterWhite} from "../fixtures/march-counterplay.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {registerThreats} from "../fixtures/register-threats.js";
import {checkRoot, loadGames, replayGame} from "./probe-march-counterplay.js";

const starts = {
  "reported-jzdec":153, "reported-four-state-clock":217, "kingless-crossing":179, "clock-gate":133,
  "two-halts-left":137, "two-halts-right":139, "nice-5-roof":173, "nice-5-logic":167,
  "number-9-register":203, "collatz-20-jz-branch":207, "three-register-lower":159,
  "black-input-bypass":177, "jz-bypass":213, "repeated-raids":113, "register-raid":141,
};
const settings = {depth:16, tail:260, localOnly:true, scope:"contact", width:0, offers:"travellers"};
const key = m => m.from + ">" + m.to;
const value = {kingsW:100, queensW:9, rooksW:5, bishopsW:3, knightsW:3, pawnsW:1};
const success = new Set(["White king capture", "Bishop-lock pawn capture"]);

async function targets(board, stateQueen) {
  const points = new Map(), kings = new Map();
  function add(at, role) {
    if (!at) return;
    if (!points.has(at.join())) points.set(at.join(), {at, roles:[]});
    const list = points.get(at.join()).roles;
    if (!list.includes(role)) list.push(role);
  }
  for (const origin of await originalKingSquares(board.store, "W")) {
    const at = trackedKingSquare(origin, "kingsW", board.history);
    if (at && await board.pieceAt(...at) === "kingsW") kings.set(at.join(), at);
  }
  for (const [square, piece] of board.dynamic) if (piece === "kingsW") kings.set(square,square.split(",").map(Number));
  for (const at of kings.values()) {
    add(at,"king");
    for (const ray of await board.slidingRayLimits(at, "queensW")) {
      if (ray.blockerSquare && !ray.capture) add(ray.blockerSquare, "screen");
    }
  }
  add(stateQueen,"state");
  add(clockPawnPosition(board.store.manifest,board.history),"clock");
  for (const at of marchTravellingSquares(board,await victoryMarchState(board))) add(at,"traveller");
  const list=[];
  for (const target of points.values()) {
    const piece = await board.pieceAt(...target.at);
    if (piece?.endsWith("W")) list.push({...target,piece});
  }
  return list;
}

async function attacks(board) {
  const positions = machineSnapshot(board.store.manifest,board.history).positions;
  const victims = await targets(board,positions[0]);
  const moves = await registerThreats(board,positions.slice(1),victims,{collinear:true});
  return {victims,moves};
}

function isOpening(m) {
  return !m.captured && (m.threats.length > 1 ||
    m.threats.some(t=>t.roles.some(role=>["king","screen","clock"].includes(role))));
}

function groups(m) {
  return m.register + "/" + m.threats.flatMap(t=>t.roles).sort().join("+");
}

// Each first deployment has already been checked with the real White reply.
// Extend every nonterminal opening. Re-evaluate the next attack from the
// post-reply position, even when a different register has to continue.
function pressure(opening) {
  return async(board,ref,options,leg,wait,trace)=>{
    if (!trace.length) return {eligible:[opening], selected:[opening]};
    const {victims,moves} = await attacks(board);
    const priority = m => {
      const recapture = trace.at(-1).captured === "queensB" && String(trace.at(-1).to) === String(m.to);
      const targeted = victims.some(t=>String(t.at) === String(m.to));
      const prior = trace.filter(played=>played.piece==="queensB" && key(played)===key(m)).length;
      const follow = trace.length===2 && m.register===opening.register && opening.threats.some(t=>String(t.at)===String(m.to));
      const threat = Math.max(0,...m.threats.map(t=>value[t.piece]));
      return 5000*Number(m.captured==="kingsW") + 500*Number(Boolean(m.captured)) +
        110*Number(follow) + 60*Number(recapture) + 20*Number(targeted) + 4*(value[m.captured]??0) +
        threat + 3*m.threats.length - 200*prior;
    };
    const ranked = moves.filter(m=>m.captured || isOpening(m)).map(m=>({m,score:priority(m)}))
      .sort((a,b)=>b.score-a.score || key(a.m).localeCompare(key(b.m),"en"));
    if (ranked.length && ranked[0].score>=0) return {eligible:ranked.map(i=>i.m),selected:[ranked[0].m]};
    const {eligible} = await choicesAfterWhite(board,ref,options,leg,wait);
    const local = eligible.filter(m=>m.families.includes("local")).sort((a,b)=>
      (value[b.captured]??0)-(value[a.captured]??0) || key(a).localeCompare(key(b),"en"));
    const next = local[0] ?? eligible.find(m=>m.families.includes("wait"));
    return {eligible,selected:next?[next]:[]};
  };
}

const {library,inputs} = await loadGames();
const runtime = await physicalProbeFingerprint(import.meta.url);
const dir = new URL("../../../audit-results/victory-march/king-screens/"+runtime+"/",import.meta.url);
await mkdir(dir,{recursive:true});
const deadline=process.argv.includes("--deadline");
const ids=process.argv.slice(2).filter(arg=>arg!=="--deadline");
for (const id of ids.length?ids:Object.keys(starts)) {
  assert.ok(Object.hasOwn(starts,id),"Unknown recorded game");
  const start=starts[id], replay=await replayGame(id,library);
  const {moves,seedSha256}=replay;
  const game=captureBranchBoard(replay.game,start);
  if(deadline && game.store.manifest.fiftyMoveRule!==true)continue;
  const recordedClock=game.halfmoves;
  if(deadline)game.halfmoves=97;
  const strategy=new WhiteStrategy(game.store);
  try {
    let victims=[], openings=[];
    const scan=await checkRoot(game,moves,start,{...settings,depth:1,tail:0},strategy,async board=>{
      const inventory=await attacks(board);
      victims=inventory.victims;
      openings=inventory.moves.filter(isOpening);
      return {eligible:openings,selected:openings};
    });
    const extended=[], failures=[];
    for (const leaf of scan.leaves) {
      if (!openings.length && leaf.outcome==="No Black candidates") continue;
      if (success.has(leaf.outcome)) continue;
      if (leaf.outcome!=="Continuation bound") { failures.push(leaf); continue; }
      const [m,reply]=leaf.moves;
      const opening=openings.find(o=>key(o)===key(m));
      const taken=reply.captured==="queensB" && String(reply.to)===String(m.to);
      const group=groups(opening)+"/"+taken;
      extended.push({group,opening});
    }
    const lines=[];
    for (const {group,opening} of extended) {
      const report=await checkRoot(game,moves,start,settings,strategy,pressure(opening));
      lines.push({group,opening,report});
      failures.push(...report.leaves.filter(l=>!success.has(l.outcome)));
    }
    assert.equal(await physicalProbeFingerprint(import.meta.url),runtime);
    const data=JSON.stringify({id,start,recordedClock,clock:game.halfmoves,deadline,runtime,inputs,seedSha256,node:process.version,platform:process.platform,
      arch:process.arch,settings,victims,openings,scan,lines});
    const digest=createHash("sha256").update(data).digest("hex");
    await writeFile(new URL(id+(deadline?"-deadline-":"-recorded-")+digest+".json",dir),data);
    console.log(id,openings.length,"first moves",lines.length,"games",failures.length,"failures",digest);
    if(failures.length) {console.log(failures[0].outcome,failures[0].detail ?? failures[0].moves.at(-1));process.exitCode=1;}
  } finally {strategy.dispose();}
}
