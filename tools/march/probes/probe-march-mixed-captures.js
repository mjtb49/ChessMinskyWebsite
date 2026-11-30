import {createHash} from "node:crypto";
import {mkdir, writeFile} from "node:fs/promises";
import {cpus} from "node:os";
import {findBlackKingCapture} from "../../../src/chess/king-squares.js";
import {captureBranchBoard} from "../../../src/review/march/captures/march-capture-branch.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";
import {interiorActors, localCandidates, registerCandidates} from "../fixtures/march-counterplay.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {checkRoot, loadGames, replayGame} from "./probe-march-counterplay.js";

const roots = {
  "reported-jzdec": 135, "reported-four-state-clock": 185, "black-pipe-side": 139,
  "pair-exchange": 123, "kingless-crossing": 109, "two-halts-right": 153,
  "nice-5-roof": 143, "collatz-20-jz-branch": 183, "number-9-register": 169,
  "unclocked-exit": 87, "jz-bypass": 175, "three-register-logic": 163,
};
const baseSettings = {localOnly:true, offers:"travellers", checkBlackKingCapture:true};
const outcomes = new Set(["White king capture", "Bishop-lock pawn capture"]);
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const key = move => move.from + ">" + move.to;
const distance = (a,b) => Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
const owner = m => m.register !== undefined ? "R"+(m.register+1) : [m.component,m.interior].join("/");
const value = {kingsW:100, queensW:9, rooksW:5, bishopsW:3, knightsW:3, pawnsW:1};

// Keep the nearest placement with an original Black interior actor for each
// template. Fix the placements at the root, so an unrelated White response
// cannot silently remove the pocket responsible for the pending attack.
function originalPlacements(board) {
  const last = board.history.at(-1).to, parts = new Map();
  for (const [id,x,y] of board.store.manifest.overview.components) {
    const template = board.store.templates[id];
    const prior = parts.get(id);
    if (prior?.distance === 0 || !interiorActors(template).length) continue;
    const d = Math.max(x-last[0],last[0]-(x+template.width-1),y-last[1],last[1]-(y+template.height-1),0);
    if (!prior || d < prior.distance) parts.set(id,{distance:d, part:[null,id,x,y]});
  }
  return [...parts.values()].map(p => p.part);
}

async function captures(board, parts, family) {
  const rows = [];
  if (family !== "local") rows.push(...await registerCandidates(board,[],0,null,[]));
  if (family !== "register") rows.push(...await localCandidates(board,parts));
  return rows.filter(m => m.captured).map(m => ({...m,families:[m.family]}));
}

// Round-robin across classes after sorting by victim and proximity. This
// keeps an accessible pocket with many equivalent captures from consuming
// the entire first-move or long-line allowance.
function representatives(items, group, limit) {
  const groups = new Map();
  for (const item of items) {
    const id = group(item);
    if (!groups.has(id)) groups.set(id,[]);
    groups.get(id).push(item);
  }
  const selected = [];
  for (let i=0; selected.length<Math.min(items.length,limit); i++)
    for (const bucket of groups.values()) if (bucket[i] && selected.length<limit) selected.push(bucket[i]);
  return selected;
}

function policy(parts, opening, interception) {
  return async (board,_reference,_settings,_leg,wait,trace) => {
    const turn = trace.length / 2;
    if (!turn) {
      const win = await findBlackKingCapture(board);
      if (win) return {eligible:[{...win,families:["king capture"]}],selected:[{...win,families:["king capture"]}]};
    }
    const firstFamily = trace[0]?.families[0];
    const other = firstFamily === "register" ? "local" : "register";
    const preferred = turn%2 ? other : firstFamily;
    let moves = await captures(board,parts,turn ? preferred : undefined);
    // On the second turn a missing opposite-family capture is recorded as a
    // physical wait. After that, keep attacking with either family if possible.
    if (!moves.length && turn>=2) moves = await captures(board,parts,preferred==="local"?"register":"local");
    const last = board.history.at(-1);
    moves.sort((a,b) => (Number(String(b.to)===String(last.to))-Number(String(a.to)===String(last.to))) ||
      value[b.captured]-value[a.captured] || distance(a.to,last.to)-distance(b.to,last.to) ||
      key(a).localeCompare(key(b),"en"));
    if (!moves.length && wait?.from) moves.push({...wait,families:["wait"]});
    if(!turn && interception) moves.sort((a,b)=>Number(key(b)===key(interception))-Number(key(a)===key(interception)));
    let selected;
    if (opening && turn<2) {
      selected = moves.filter(m=>key(m)===key(opening[turn]));
      if (selected.length!==1) throw Error("Could not reproduce selected attack "+key(opening[turn]));
    } else if (turn===0) {
      selected = ["local","register","wait"].flatMap(f => representatives(moves.filter(m=>m.families[0]===f),owner,8));
    } else selected = turn===1 ? moves : moves.slice(0,1);
    return {eligible:moves,selected};
  };
}

function longPrefixes(leaves, direction, limit) {
  const lines=leaves.filter(l=>l.moves[0].families[0]===direction).map(l=>l.moves);
  const actors=line=>[owner(line[0]),owner(line[2]),line[0].captured,line[2].captured].join(":");
  const selected=representatives(lines,actors,Math.min(4,limit));
  const first=new Set(selected.map(line=>key(line[0]))),second=new Set(selected.map(line=>key(line[2])));
  const remaining=lines.filter(line=>!selected.includes(line));
  while(selected.length<limit && remaining.length){
    const score=([a,reply,b])=>4*Number(!first.has(key(a)))+3*Number(!second.has(key(b)))+
      2*Number(String(reply.to)===String(b.to))+Number(a.captured==="queensW" || b.captured==="queensW");
    let best=0;
    for(let i=1;i<remaining.length;i++)if(score(remaining[i])>score(remaining[best]))best=i;
    const line=remaining.splice(best,1)[0];
    selected.push(line);first.add(key(line[0]));second.add(key(line[2]));
  }
  return selected.map(line=>[line[0],line[2]]);
}

const args=process.argv.slice(2);
const options=args.filter(arg=>arg.startsWith("--extend="));
if(options.length>1)throw Error("Pass a single extension count per capture order");
const extend=Number(options[0]?.slice(9)??4);
if(!Number.isSafeInteger(extend)||extend<0)throw Error("Expected a nonnegative --extend count");
const interceptions=args.includes("--interceptions");
const ids=args.filter(arg=>!options.includes(arg) && arg!=="--interceptions");
if(!ids.length && !interceptions) ids.push(...Object.keys(roots));
if(!interceptions && ids.some(id=>!Object.hasOwn(roots,id)))throw Error("Unknown mixed-capture root");
const runtime=await physicalProbeFingerprint(import.meta.url);
const directory=new URL("../../../audit-results/victory-march/mixed-captures/"+runtime+"/",import.meta.url);
await mkdir(directory,{recursive:true});
const {library,inputs}=await loadGames();
if(!ids.length) ids.push(...library.games.filter(g=>g.moves?.some(m=>m.captured==="queensW")).map(g=>g.id));
for(const id of ids){
  const {game,moves,activationPly,seedSha256}=await replayGame(id,library);
  const starts=interceptions?moves.flatMap((m,i)=>i>=activationPly && m.captured==="queensW"?[i]:[]):[roots[id]];
  for(const start of starts) await probe(id,game,moves,start,seedSha256);
}

async function probe(id,game,moves,start,seedSha256){
  const board=captureBranchBoard(game,start),parts=originalPlacements(board);
  const interception=interceptions?moves[start]:null;
  if(interception && interception.piece!=="queensB"){
    const [x,y]=interception.from;
    for(const part of await game.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y})){
      const template=game.store.templates[part[1]];
      if(x>=part[2] && y>=part[3] && x<part[2]+template.width && y<part[3]+template.height &&
          !parts.some(p=>p[1]===part[1] && p[2]===part[2] && p[3]===part[3]))parts.push(part);
    }
  }
  const strategy=new WhiteStrategy(game.store);
  try{
    const settings={...baseSettings,depth:2,tail:0};
    const sweep=await checkRoot(game,moves,start,settings,strategy,policy(parts,null,interception));
    if(interception && !sweep.nodes[0]?.candidates.some(m=>m.selected && key(m)===key(interception)))
      throw Error("Recorded live interception missing from selected root "+id+" "+start);
    const longSettings={...baseSettings,depth:12,tail:260};
    const mixed=sweep.leaves.filter(l=>l.outcome==="Continuation bound" &&
      l.moves[0]?.captured && l.moves[2]?.captured && l.moves[0].families[0]!==l.moves[2].families[0] &&
      (!interceptions || l.moves[0].captured==="queensW" || l.moves[2].captured==="queensW"));
    const extended=[];
    for(const direction of ["local","register"]){
      for(const pair of longPrefixes(mixed,direction,extend)){
        extended.push(await checkRoot(game,moves,start,longSettings,strategy,policy(parts,pair)));
      }
    }
    if(await physicalProbeFingerprint(import.meta.url)!==runtime)throw Error("Runtime changed during campaign");
    const bytes=JSON.stringify({id,start,parts,seedSha256,inputs,runtime,node:process.version,platform:process.platform,
      arch:process.arch,processor:cpus()[0].model,settings,sweep,longSettings,extend,interceptions,extended});
    const digest=hash(bytes);
    await writeFile(new URL(id+"-"+digest+".json",directory),bytes,{flag:"wx"})
      .catch(error=>{if(error.code!=="EEXIST")throw error;});
    const endings=extended.map(r=>r.leaves[0].outcome);
    console.log(id,start,sweep.nodes[0]?.candidates.length,JSON.stringify(sweep.outcomes),mixed.length,JSON.stringify(endings),digest);
    if(sweep.leaves.some(l=>!outcomes.has(l.outcome) && l.outcome!=="Continuation bound") ||
        endings.some(s=>!outcomes.has(s)))process.exitCode=1;
  }finally{strategy.dispose();}
}
