import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {findBlackKingCapture} from "../../../src/chess/king-squares.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {forkMarchGame,marchHistoryFailure,pendingMarchDefense} from "../../../src/march/victory-march-history.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {marchMoveAllowed} from "../../../src/march/victory-march.js";
import {marchTravellingSquares,usesForbiddenMarchPipe} from "../../../src/march/routes/victory-march-route.js";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {proposeDeviatorWait} from "../../../src/playback/deviator-wait.js";
import {captureBranchBoard,captureBranchPoints} from "../../../src/review/march/captures/march-capture-branch.js";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {replayReportedMarch,reportedMarchFixtures} from "../../../test/helpers/march-replay.js";
import {choicesAfterWhite,followsReference,lateFirstVacancy,progressKey} from "../fixtures/march-counterplay.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";

const root = new URL("../../../",import.meta.url);
const data = new URL("src/data/",root);
const json = async url => JSON.parse(await readFile(url,"utf8"));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const key = m => m.from + ">" + m.to;
const increment = (table,id) => table[id]=(table[id]??0)+1;
const same = (a,b) => a && b && a[0]===b[0] && a[1]===b[1];
const examples = {"reported-jzdec":165,"reported-four-state-clock":227,"jzdec-bottom":57,"critical-crossing":51,"transition":99,"clock-gate":115,
  "jz-bypass":31,"black-input-bypass":31,"unclocked-exit":79,"number-9-register":213,"kingless-entrance":99};

export async function loadGames(){
  const name="victory-march-games.json", raw=await readFile(new URL(name,data));
  return {library:expandMarchGames(JSON.parse(raw)),inputs:{[name]:hash(raw)}};
}

async function reportedGame(source) {
  const game = await replayReportedMarch(source), manifest=game.store.manifest;
  const directory="src/data/positions/"+source.preset+"/";
  const files=["test/fixtures/"+source.fixture,"src/data/templates.json",directory+"manifest.json",
    ...Object.values(manifest.chunks).map(chunk=>directory+chunk.file)];
  const inputs=await Promise.all(files.map(async file=>[file,hash(await readFile(new URL(file,root)))]));
  const march = await victoryMarchState(game);
  return {game,moves:game.history,activationPly:march.activations[0].ply+1,seedSha256:hash(JSON.stringify(inputs))};
}

export async function replayGame(id,library) {
  if (Object.hasOwn(reportedMarchFixtures,id)) return reportedGame(reportedMarchFixtures[id]);
  const record = library.games.find(g=>g.id===id);
  if (!record?.activationPly) throw Error("No recorded march for "+id);
  const position = library.positions[record.position];
  const built = await createCustomPosition(position.definition,"victory-march-probe",await json(new URL("builder-pieces.json",data)));
  const store = new PositionStore(built.manifest,built.templates,"",built.chunks);
  const {game,moves} = await captureBranchPoints(store,position,record);
  return {game,moves,activationPly:record.activationPly,milestone:record.milestone,seedSha256:hash(JSON.stringify([position,record]))};
}

function describe(m) {
  return {from:m.from,to:m.to,piece:m.piece,...(m.captured?{captured:m.captured}:{}),
    ...(m.families?{families:m.families}:{}),...(m.component?{component:m.component,placement:m.placement,interior:m.interior,origin:m.origin}:{}),
    ...(m.register!==undefined?{register:m.register}:{}),...(m.interposition?{interposition:true}:{}),
    ...(m.offeredTo?.length?{offeredTo:m.offeredTo}:{}),
    ...(m.marchStage?{stage:m.marchStage}:{})};
}

function familyCounts(table,move) {
  for (const family of move.families) {
    const owner = family==="local" ? move.component+"@"+move.placement+"/"+move.interior : family;
    increment(table,[family,owner,move.piece,move.interposition?"interposition":move.captured?"takes-"+move.captured:"quiet"].join(" "));
  }
}

async function missedOfferedRegister(board,black,reply,invariants,checkAll) {
  if (reply.captured==="kingsB" || (!black.offeredTo?.length && (!checkAll || reply.captured))) return null;
  const registers=machineSnapshot(board.store.manifest,board.history).positions.slice(1).filter(Boolean);
  if (reply.captured==="queensB" && registers.some(at=>same(at,reply.to))) return null;
  const required = pendingMarchDefense(board);
  if (required && reply.captured===required.piece && same(reply.to,required.target)) return null;
  const march = await victoryMarchState(board);
  // A quiet reply can also miss a register that stayed put. Recompute
  // traveller attacks after the actual Black move, including a physical wait.
  const targets=checkAll && !reply.captured ? registers : [black.to];
  const travellers=checkAll && !reply.captured ? marchTravellingSquares(board,march) : black.offeredTo;
  for (const to of targets) {
    const attackers=[];
    for (const from of travellers) {
      if (await board.validatePattern("queensW",from,to,"queensB")) attackers.push(from);
    }
    if (!attackers.length) continue;
    const exposure = await invariants.queenTargetDefenses(board,to,{includeDefenderChain:false});
    if (exposure.some(row=>row.incomplete || row.defense?.unsafeInOriginalPosition)) continue;
    // An exposed register precedes an authored capture. Elsewhere a mandatory
    // local target can interrupt the march, even when a traveller sees the offer.
    if (reply.captured && !exposure.some(row=>row.originallyExposed) && await invariants.captureException(reply)) continue;
    for (const from of attackers) {
      const capture={from,to,piece:"queensW",captured:"queensB"};
      if (await marchMoveAllowed(board,capture,march,{invariants,prescribedCapture:true})) return capture;
    }
  }
  return null;
}

export async function checkRoot(base,moves,start,settings,strategy,choose=choicesAfterWhite) {
  const game = captureBranchBoard(base,start), invariants = await strategy.worldInvariants();
  const report = {start,nodes:[],leaves:[],eligible:{},played:{},outcomes:{},actualBlackPlies:0,actualWhitePlies:0};
  if (game.turn!=="B" || game.outcome || !(await victoryMarchState(game))?.part) throw Error("Expected an active Black turn after ply "+start);
  async function violation(board) {
    const world = await invariants.inspect(board);
    if (!world.ok) return world;
    return marchHistoryFailure(board,await victoryMarchState(board),()=>true,invariants);
  }
  function finish(outcome,moves,detail) {
    increment(report.outcomes,outcome);
    report.leaves.push({outcome,moves,...(detail?{detail}:{})});
  }
  function status(board) {
    if (board.outcome?.reason==="king-capture") return board.outcome.winner==="W"?"White king capture":"Black king capture";
    if (board.outcome) return "Draw";
    if (board.halfmoves>=100) return "Quiet-move deadline";
    return null;
  }
  async function playBlackWin(board,trace) {
    const win=await findBlackKingCapture(board);
    if (!win) return false;
    const capture=await board.move(win.from,win.to);
    if (!capture.ok || status(board)!=="Black king capture") throw Error("Invalid Black king-capture witness");
    report.actualBlackPlies++;
    trace.push({...describe(win),clock:board.halfmoves});
    finish("Black king capture",trace);
    return true;
  }
  async function pair(board,black,trace,seen) {
    const played = await board.move(black.from,black.to);
    if (!played.ok) throw Error("Illegal candidate "+key(black)+": "+played.message);
    report.actualBlackPlies++;
    trace.push({...describe({...black,...board.history.at(-1)}),clock:board.halfmoves});
    const blackViolation = await violation(board);
    if (blackViolation) { finish("Safety failure",trace,blackViolation); return false; }
    if (status(board)) { finish(status(board),trace); return false; }
    const reply = await strategy.propose(board);
    if (!reply.ok || reply.priorInvariantFailure) {
      const outcome=reply.invariantFailure||reply.priorInvariantFailure?"Safety failure":reply.clockResetUnavailable?"No safe clock reset":
        /of 40 White moves/.test(reply.reason)?"Vacancy budget exhausted":"Missing White reply";
      finish(outcome,trace,reply.priorInvariantFailure??reply);
      return false;
    }
    const capture=await missedOfferedRegister(board,black,reply,invariants,settings.offers==="travellers");
    if (capture) {
      finish("Missed register capture",trace,{capture,proposed:describe(reply)});
      return false;
    }
    const state = machineSnapshot(board.store.manifest,board.history).positions[0];
    if (reply.piece==="queensW" && reply.captured!=="kingsB" && !same(state,reply.from) &&
        await usesForbiddenMarchPipe(board,reply.from,reply.to)) {
      finish("Forbidden pipe",trace,describe(reply)); return false;
    }
    const playedWhite = await strategy.play(board,reply);
    if (!playedWhite.ok) { finish("Illegal White reply",trace,playedWhite.message); return false; }
    report.actualWhitePlies++;
    trace.push({...describe({...reply,...board.history.at(-1)}),clock:board.halfmoves});
    if (status(board)==="White king capture") { finish(status(board),trace); return false; }
    const whiteViolation = await violation(board);
    if (whiteViolation) { finish("Safety failure",trace,whiteViolation); return false; }
    if (status(board)) { finish(status(board),trace); return false; }
    // A restricted attacker inventory or a quiet tail must still account for
    // a win anywhere on the board, including after a kingless lock milestone.
    if (await playBlackWin(board,trace)) return false;
    if (playedWhite.marchMilestone) { finish("Bishop-lock pawn capture",trace); return false; }
    const march=await victoryMarchState(board);
    if (lateFirstVacancy(board,march,moves,start)) {
      finish("Vacancy budget exceeded",trace,{activationPly:march.ply+1}); return false;
    }
    const signature=progressKey(trace,march.ply), prior=seen.get(signature);
    if (prior) trace.at(-1).repeatedPosition={previousPly:prior.ply,visits:prior.visits+1};
    seen.set(signature,{ply:board.history.length,visits:(prior?.visits??0)+1});
    return true;
  }
  async function visit(board,remaining,trace,seen) {
    if (!remaining) {
      for (let i=0;i<settings.tail;i++) {
        const wait = await proposeDeviatorWait(board);
        if (!wait?.from) { finish("No physical wait",trace,wait?.reason); return; }
        if (!await pair(board,{...wait,families:["tail wait"]},trace,seen)) return;
      }
      finish(trace.at(-1)?.repeatedPosition?.visits>=3?"Repeated position at bound":"Continuation bound",trace);
      return;
    }
    const reference = followsReference(board,moves,start)?moves[board.history.length]:null;
    const wait = await proposeDeviatorWait(board);
    let leg;
    // Local actors are selected from the physical board. Only register
    // interpositions need White's hypothetical queen leg after a wait.
    if (wait?.from && !settings.localOnly) {
      const control = forkMarchGame(board);
      invariants.inheritCheckedHistory(board,control);
      const r = await control.move(wait.from,wait.to);
      if (!r.ok) throw Error("Invalid physical wait: "+r.message);
      const proposal = control.outcome?null:await strategy.propose(control);
      if (proposal?.ok && proposal.piece==="queensW") leg={from:proposal.from,to:proposal.to};
    }
    const choices = await choose(board,reference,settings,leg,wait,trace,remaining);
    const {eligible} = choices;
    const pageRoot = remaining===settings.depth && settings.firstCount!==undefined;
    const selected = pageRoot ? choices.selected.slice(settings.firstOffset,settings.firstOffset+settings.firstCount) : choices.selected;
    const played = new Set(selected.map(key));
    report.nodes.push({after:trace.map(key),...(leg?{intendedLeg:leg}:{}),candidates:eligible.map(m=>({...describe(m),selected:played.has(key(m))}))});
    for (const m of eligible) familyCounts(report.eligible,m);
    if (!selected.length) {
      if (pageRoot && choices.selected.length) throw Error("First-action offset is beyond this root's "+choices.selected.length+" selected moves");
      finish("No Black candidates",trace); return;
    }
    for (const m of selected) {
      const sibling = forkMarchGame(board), suffix = [...trace], positions=new Map(seen);
      invariants.inheritCheckedHistory(board,sibling);
      familyCounts(report.played,m);
      if (await pair(sibling,m,suffix,positions)) await visit(sibling,remaining-1,suffix,positions);
    }
  }
  const baseViolation = await violation(game);
  if (baseViolation) finish("Prefix safety failure",[],baseViolation);
  else if (!await playBlackWin(game,[])) {
    const march=await victoryMarchState(game), seen=new Map([[progressKey([],march.ply),{ply:start,visits:1}]]);
    await visit(game,settings.depth,[],seen);
  }
  return report;
}

function integer(s,name,min) {
  const n=Number(s);
  if (!Number.isSafeInteger(n) || n<min) throw Error("Invalid --"+name);
  return n;
}

export async function main(argv) {
  const args = Object.fromEntries(argv.map(s=>{
    if (!/^--(game|ply|depth|width|tail|radius|scope|offers|first-offset|first-count|library)=.+$/.test(s)) throw Error("Unknown option "+s);
    return s.slice(2).split("=");
  }));
  const settings = {depth:integer(args.depth??2,"depth",1),width:args.width==="all"?Infinity:integer(args.width??1,"width",1),
    tail:integer(args.tail??2,"tail",0),radius:integer(args.radius??2,"radius",0),scope:args.scope??"contact"};
  if (!["contact","all"].includes(settings.scope)) throw Error("Unknown --scope");
  if (args.offers!==undefined) {
    if (args.offers!=="travellers") throw Error("Use --offers=travellers");
    settings.offers=args.offers;
  }
  if (args["first-count"]!==undefined || args["first-offset"]!==undefined) {
    settings.firstCount=integer(args["first-count"]??1,"first-count",1);
    settings.firstOffset=integer(args["first-offset"]??0,"first-offset",0);
  }
  if(args.library && args.library!=="current")throw Error("The supported library is current.");
  const {library,inputs}=await loadGames();
  const ids = args.game==="all"?[...Object.keys(reportedMarchFixtures),...library.games.filter(r=>r.activationPly).map(r=>r.id)]:
    args.game?.split(",")??Object.keys(examples);
  const dir = new URL("audit-results/victory-march/counterplay/",root);
  await mkdir(dir,{recursive:true});
  const runtimeSha256 = await physicalProbeFingerprint(import.meta.url);
  let failures = 0;
  for (const id of ids) {
    const {game,moves,activationPly,milestone,seedSha256} = await replayGame(id,library), strategy = new WhiteStrategy(game.store);
    const eligibleRoots = [];
    for (let ply=activationPly;ply<=moves.length;ply++) if (moves[ply-1].piece.endsWith("W") &&
      !(ply===moves.length && (game.outcome||milestone)) && moves[ply-1].captured!=="kingsB") eligibleRoots.push(ply);
    const stages = new Map();
    for (const ply of eligibleRoots) {
      const m=moves[ply-1], label=[m.stage??m.role??m.piece,m.captured??"quiet"].join("/");
      if (!stages.has(label)) stages.set(label,ply);
    }
    const roots = args.ply==="all"?eligibleRoots:args.ply==="stages"?[...stages.values()]:
      args.ply?args.ply.split(",").map(n=>integer(n,"ply",1)):[examples[id]??activationPly];
    try {
      for (const start of roots) {
        if (!eligibleRoots.includes(start)) throw Error("Invalid root "+id+" after ply "+start);
        const report = await checkRoot(game,moves,start,settings,strategy);
        const finalSha256 = await physicalProbeFingerprint(import.meta.url);
        const authorTranscript=Object.hasOwn(reportedMarchFixtures,id);
        const result = {version:1,id,library:authorTranscript?"author-transcript":"current",libraryInputs:authorTranscript?{}:inputs,
          seedSha256,runtimeSha256,finalSha256,node:process.version,settings:{...settings,width:args.width==="all"?"all":settings.width},
          eligibleRoots,...report};
        const bytes = JSON.stringify(result), digest = hash(bytes), filename = id+"-"+start+"-"+digest+".json";
        try { await writeFile(new URL(filename,dir),bytes,{flag:"wx"}); }
        catch (error) { if (error.code!=="EEXIST") throw error; }
        const selected = report.nodes.reduce((n,r)=>n+r.candidates.filter(m=>m.selected).length,0);
        const eligible = report.nodes.reduce((n,r)=>n+r.candidates.length,0);
        console.log(id,start,selected+"/"+eligible,JSON.stringify(report.outcomes),filename);
        failures += Object.entries(report.outcomes).filter(([outcome])=>!["Continuation bound","White king capture","Bishop-lock pawn capture"].includes(outcome)).reduce((n,[,count])=>n+count,0);
        if (finalSha256!==runtimeSha256) throw Error("Runtime changed during campaign. Repeat this shard.");
      }
    } finally { strategy.dispose(); }
  }
  return failures?1:0;
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) process.exitCode=await main(process.argv.slice(2));
