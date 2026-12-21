// Sample full physical games at Black turns reached by normal machine play.
// Every attack is committed through ProgrammedPlay. The same invariant,
// confinement, vacancy, king-capture and clock checks as the opening relays
// run on the intervening moves, including the quiet tail and recaptures.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdir, writeFile} from "node:fs/promises";
import {SparseGame} from "../../../src/chess/game.js";
import {gameClockPawnPosition} from "../../../src/chess/clock-pawn.js";
import {findBlackKingCapture,originalKingSquares,trackedKingSquare} from "../../../src/chess/king-squares.js";
import {forkMarchGame} from "../../../src/march/victory-march-history.js";
import {gameMachineSnapshot} from "../../../src/playback/abstract-machine.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {marchTravellingSquares} from "../../../src/march/routes/victory-march-route.js";
import {presetStore} from "../../../test/helpers/march-replay.js";
import {localCandidates, choicesAfterWhite, interpositionSquares} from "../fixtures/march-counterplay.js";
import {blackArrivals} from "./probe-march-final-defenses.js";
import {physicalProbeFingerprint} from "../fixtures/march-physical-fingerprint.js";
import {registerThreats} from "../fixtures/register-threats.js";
import {inspectComponentDeparture} from "./probe-march-component-starts.js";
import {openingRegisterGame} from "./probe-opening-register-relays.js";

const key = m => m.from + ">" + m.to;
const distance = (a,b) => Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
const material = {kingsW:10000, queensW:800, rooksW:200, bishopsW:150, knightsW:150, pawnsW:100};
const groups = {
  mixed:["pursuit","switch","reserve","chamber"],
  late:["roof","local","varied","wait"],
  pressure:["siege","pocket","intercept","clock"],
  tactical:["trap","sustain","pincer","late-trap"],
  finish:["lock","gate","helper","escort"],
};
const profiles = Object.values(groups).flat();
const families = ["local","station","register","quiet","flank","capture"];

function randomIndex(seed) {
  return n => {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0;
    return Math.floor(seed/2**32*n);
  };
}

// Keep the generator and the explicit single-game replay syntax together.
// The sampled range uses odd ply numbers after White's recorded move.
function sample([,count,seed,max,min="3",group="mixed"]) {
  assert.ok([count,seed,max,min].every(n=>Number.isSafeInteger(+n)&&+n>=0) && +count>0 && +min>0 && +max>+min+1);
  const next=randomIndex(+seed), low=Math.floor(+min/2);
  const strategies = Object.hasOwn(groups,group)?groups[group]:[group];
  return Array.from({length:+count},(_,i)=>{
    let ply=2*(low+next(Math.floor(+max/2)-low))+1;
    // Avoid ending the game with the departure itself on a clocked board.
    if (ply%100===99) {
      if (ply+2<=+max) ply+=2;
      else if (ply-2>=+min) ply-=2;
    }
    return [ply,families[i%4],strategies[Math.floor(i/4)%strategies.length],next(500)].join("/");
  });
}

async function registerMoves(game, targets, leg) {
  const registers = gameMachineSnapshot(game).positions.slice(1);
  if (!registers.some(Boolean)) return [];
  const moves=await registerThreats(game, registers, targets, {collinear:true});
  if(leg) {
    for (const [register,from] of registers.entries()) if (from) {
      for (const ray of await game.slidingRayLimits(from,"queensB")) {
        let count=0;
        for (const to of interpositionSquares(from,ray,leg)) {
          if (++count>4) break; // Bound collinear overlaps on very long files.
          if (!await game.pieceAt(...to) && await game.validatePattern("queensB",from,to,null))
            moves.unshift({from,to,piece:"queensB",register,interpose:true,threats:[]});
        }
      }
    }
  }
  return moves;
}

// Forecast only on a private copy. The chosen countermove and the actual
// White response are always played and checked from the unchanged parent.
async function anticipatedMove(game,wait,white) {
  if(!wait?.ok||!wait.from||!wait.to)return;
  const probe=forkMarchGame(game);
  (await white.worldInvariants()).inheritCheckedHistory(game,probe);
  if(!(await probe.move(wait.from,wait.to)).ok||probe.outcome)return;
  const reply=await white.propose(probe);
  if(reply.ok)return {from:reply.from,to:reply.to,piece:reply.piece};
}

async function addScreens(game,targets) {
  for (const origin of await originalKingSquares(game.store,"W")) {
    const at=trackedKingSquare(origin,"kingsW",game.history);
    if (!at)continue;
    targets.push({at,piece:"kingsW",priority:2000});
    for(const ray of await game.slidingRayLimits(at,"queensW"))if(ray.blockerSquare && !ray.capture) {
      const piece=await game.pieceAt(...ray.blockerSquare);
      if(piece?.endsWith("W"))targets.push({at:ray.blockerSquare,piece,priority:600});
    }
  }
}

// Look one more Black turn ahead. Try to take the just-moved piece,
// interfere with the next named clearance, or exploit a newly opened
// register ray. Keep a pawn alternative even when a capture ranks higher.
async function followUp(game,white,reply,profile) {
  const {eligible}=await choicesAfterWhite(game,null,{scope:"contact",localOnly:true,width:0});
  const {sequence,cursor}=reply.release??{}, target=sequence?.[cursor];
  const world=square=>square.map((v,i)=>v+reply.component[i+2]);
  const leg=target&&reply.component?{from:world(target.from),to:world(target.to)}:null;
  const targets=[{at:reply.to,piece:reply.piece}];
  if(leg){
    targets.push({at:leg.from,piece:target.piece},{at:leg.to,piece:target.piece});
    eligible.push(...await blackArrivals(game,leg.to));
  }
  const moves=new Map();
  for(const move of [...eligible,...await registerMoves(game,targets,leg)]){
    const d=Math.min(...targets.map(t=>distance(move.to,t.at)));
    const score=(material[move.captured]??0)+100/(1+d)+(d===0?550:0)+(move.interpose?400:0)
      +100*(move.threats?.length??0);
    if(!moves.has(key(move))||score>moves.get(key(move)).score)moves.set(key(move),{move,score});
  }
  const ranked=[...moves.values()].sort((a,b)=>b.score-a.score);
  const next=new Set([ranked[0],ranked.find(r=>r.move.piece==="pawnsB"),ranked[1]]);
  const trials=[];
  for(const row of next)if(row)trials.push({...await trialReply(game,white,row.move,profile,row.score),move:row.move});
  return trials.sort((a,b)=>b.score-a.score);
}

// Compare different legal moves on independent boards. The continuation
// checks the real programmed reply and a physical follow-up capture. Keep
// a missing reply, draw or lost king ahead of material in every profile.
async function trialReply(game,white,move,profile,score,extend=false) {
  const probe=forkMarchGame(game);
  (await white.worldInvariants()).inheritCheckedHistory(game,probe);
  const played=await probe.move(move.from,move.to);
  assert.ok(played.ok,played.message);
  const item={attack:key(move)};
  if(probe.outcome)return {...item,score:1e6,outcome:probe.outcome.reason};
  const reply=await white.propose(probe);
  if(!reply.ok)return {...item,score:9e5,outcome:reply.reason};
  item.reply={from:reply.from,to:reply.to,piece:reply.piece,captured:reply.captured};
  const actual=await white.play(probe,reply);
  if(!actual.ok)return {...item,outcome:actual.message,score:9e5};
  if(probe.outcome)return {...item,score:probe.outcome.winner==="W"?-1e6:1e6,outcome:probe.outcome.reason};
  const win=await findBlackKingCapture(probe);
  if(win)return {...item,score:1e6,win};
  const lost=probe.history.at(-1).captured;
  if(lost==="queensB")score-=profile==="sustain"?1500:550;
  else if(lost)score-=150;
  if(reply.piece==="queensW"){
    const [take]=await blackArrivals(probe,reply.to);
    if(take){item.take=take;score+=profile==="trap"?1800:950;}
  }
  if(profile==="late-trap")score+=8*probe.halfmoves;
  if(extend){
    item.follow=await followUp(probe,white,reply,profile);
    const best=item.follow[0];
    if(best)score+=best.score>1e5?best.score:Math.max(-500,best.score)*0.65;
  }
  return {...item,score};
}

// Two highest scores, representatives of both attack types, a seeded
// alternative and a king wait. No two speculative positions share a board.
async function compareReplies(game,white,candidates,wait,profile,next,extend) {
  const options=new Map();
  function add(row) { if(row)options.set(key(row.move),row); }
  add(candidates[0]);add(candidates[1]);
  for(const register of [false,true])add(candidates.find(c=>(c.move.register!==undefined)===register));
  add(candidates[next(candidates.length)]);
  if(wait?.ok && wait.piece==="kingsB" && wait.from && wait.to && !options.has(key(wait)))
    add({move:{from:wait.from,to:wait.to,piece:wait.piece},score:-100});
  const trials=[];
  for(const {move,score} of options.values())trials.push(await trialReply(game,white,move,profile,score,extend));
  trials.sort((a,b)=>b.score-a.score);
  return {selected:options.get(trials[0].attack).move,trials};
}

function attacker(store, profile, seed, turns) {
  const repeated = new Map(), hits = new Map();
  const next = randomIndex(seed);
  const roof = store.manifest.overview.walls.find(w=>w[0]==="h")?.[2];
  let release,pending,probes=0;
  const delayed=groups.finish.includes(profile);
  const tactical=groups.tactical.includes(profile)||delayed;
  const chamber = store.manifest.overview.components.filter(([id]) => {
    const source = store.templates[id].source;
    return source === "state_caps/halt_state_top.txt" || source.startsWith("transitions/fifty_move_rule_gate");
  });
  const halt = chamber.find(([id]) => store.templates[id].source === "state_caps/halt_state_top.txt");
  const defenders = halt ? chamber.filter(([,x]) => x===halt[1] || x+4===halt[1]+22).map(p=>[null,...p]) : [];
  return async (game, turn, march, wait, white) => {
    const last = game.history.at(-1), travellers = marchTravellingSquares(game,march);
    if (profile==="wait") return;
    if (profile==="roof") {
      if (last.piece==="queensW" && last.from[1]>roof && last.to[1]<=roof) release??=turn+seed%5;
      if (turn<(release??Math.floor(turns*0.75))) return;
    }
    // Reopen the fight at the destination even on a long lock traversal.
    const nearHalt = halt && distance(last.to, halt.slice(1,3)) < 100;
    if(delayed && release===undefined) {
      // Start on a physical event, even thousands of moves after the
      // departure. Keep the registers and local defenders in reserve.
      const stage=last.whiteResponse?.marchStage;
      const trigger=profile==="lock" ? stage?.startsWith("bishop-lock")
        : profile==="gate" ? stage?.startsWith("halt-clock")
        : profile==="helper" ? stage==="halt-clock-critical" || stage==="halt-clock-release"
        : stage==="halt-clock-escort";
      if(!trigger)return;
      release=turn;
    }
    const elapsed=delayed?turn-release:turn;
    if (elapsed >= turns && (!nearHalt || profile!=="chamber")) return;
    if(pending){
      const trials=pending,selected=trials[0].move;
      pending=null;
      repeated.set(key(selected),(repeated.get(key(selected))??0)+1);
      if(selected.register!==undefined)hits.set(selected.register,true);
      return {trials,selected,continuation:true};
    }
    if(profile==="late-trap" && !nearHalt && turn<turns/2 && game.halfmoves<80 && last.to[1]>roof)return;
    const {eligible:local} = await choicesAfterWhite(game,null,{scope:"contact",localOnly:true,width:0});
    const targets = travellers.map(at=>({at,piece:"queensW"}));
    if (!targets.some(t=>String(t.at)===String(last.to))) targets.push({at:last.to,piece:last.piece});
    let forecast,queen;
    if((profile==="intercept" || (profile==="trap"||delayed) && probes<12) && march?.part) {
      forecast=await anticipatedMove(game,wait,white);
      if(forecast) {
        targets.push({at:forecast.to,piece:forecast.piece,priority:600});
        local.unshift(...await blackArrivals(game,forecast.to));
      }
    }
    if(profile==="pocket") {
      [queen]=gameMachineSnapshot(game).positions;
      if(queen) {
        const [x,y]=queen;
        const parts=await store.componentsFor({minX:x,maxX:x,minY:y,maxY:y});
        local.push(...await localCandidates(game,parts));
        targets.push({at:queen,piece:"queensW",priority:800});
      }
    }
    if(profile==="siege")await addScreens(game,targets);
    if(profile==="pincer") {
      for(const at of gameMachineSnapshot(game).positions.slice(1))if(at)
        targets.push({at,piece:"queensB",priority:240});
    }
    if(profile==="clock"){
      const pawn=gameClockPawnPosition(game);
      if(pawn)targets.push({at:pawn,piece:"pawnsW",priority:1200});
      if(game.halfmoves>=24+seed%48)release??=turn;
      if(turn<(release??Math.floor(turns*0.8)))return;
    }
    const reserves = profile==="reserve" && turn<turns/2 && !travellers.length;
    const threats = reserves || profile==="local" ? [] : await registerMoves(game,targets,forecast);
    if (delayed || profile==="chamber" && (nearHalt || turn%4===0)) local.push(...await localCandidates(game,defenders));
    const moves = new Map();
    for (const move of [...local,...threats]) {
      const id = key(move);
      if (moves.has(id)) continue;
      const register = move.register!==undefined;
      const count = repeated.get(id)??0;
      // Do not let a pair of reversible moves displace every new attack.
      if (count>=2 && !move.captured) continue;
      const near = distance(move.to,last.to);
      const victim = travellers.some(at=>String(at)===String(move.to));
      let score = (material[move.captured]??0) + (victim ? 800 : 0) - 65*count;
      if(forecast && (move.interpose || String(move.to)===String(forecast.to)))score+=1200;
      if(queen && !register && move.piece==="bishopsB") {
        const after=new SparseGame(store);
        after.restore(game);
        after.applySparseMove(move.from,move.to,move.piece,move.captured);
        if(await after.validatePattern("bishopsB",move.to,queen,"queensW"))score+=900;
      }
      for(const target of targets)if(target.priority && String(move.to)===String(target.at))score+=target.priority;
      if (register) {
        score += (move.threats?.length??0)*110;
        for(const target of move.threats)score+=target.priority??0;
        if (!hits.has(move.register)) score += 15;
      }
      if (profile==="switch" && register===(turn%2===seed%2)) score += 330;
      if (profile==="chamber" && !register && halt && distance(move.to,halt.slice(1,3))<90) score += 180;
      if (delayed && !register && halt && distance(move.to,halt.slice(1,3))<90) {
        score+=180;
        if(move.piece==="bishopsB")score+=profile==="gate"?500:125;
        if(move.piece==="pawnsB")score+=profile==="helper"?500:120;
        if(profile==="escort"&&move.captured)score+=500;
      }
      if (profile==="reserve" && register && !victim && !move.threats.length) score -= 90;
      if (profile==="pursuit" && !register && near<6) score+=80;
      if (move.piece==="kingsB" && !move.captured) score-=50;
      moves.set(id,{move,score,near});
    }
    const candidates = [...moves.values()].sort((a,b)=>b.score-a.score || a.near-b.near);
    const pick = profile==="varied" ? next(Math.min(4,candidates.length)) : 0;
    let selected = candidates[pick]?.move,trials;
    if(tactical && candidates.length && probes<12) {
      ({selected,trials}=await compareReplies(game,white,candidates,wait,profile,next,probes<extensions&&elapsed+1<turns));
      if(trials[0].follow?.length)pending=trials[0].follow;
      probes++;
    }
    if (selected) {
      repeated.set(key(selected),(repeated.get(key(selected))??0)+1);
      if (selected.register!==undefined) hits.set(selected.register,true);
    }
    return {selected,candidates,forecast,trials};
  };
}

async function departures(playback, family) {
  const {game} = playback;
  const [queen,...registers] = gameMachineSnapshot(game).positions;
  const detail = await inspectComponentDeparture(playback,queen,queen);
  const local = detail.candidates;
  let candidates;
  if (family==="local") candidates=local;
  else if (family==="capture") candidates=local.filter(m=>m.captured);
  else if (family==="quiet") candidates=local.filter(m=>!m.captured);
  else if (family==="register"||family==="flank") {
    candidates=await registerMoves(game,[{at:queen,piece:"queensW"}]);
    if (family==="flank") {
      const [,id,left]=game.store.manifest.overview.walls.filter(w=>w[0]==="v")
        .sort((a,b)=>a[2]-b[2])[0];
      candidates=candidates.filter(m=>m.captured && m.to[0]>=left && m.to[0]<left+game.store.templates[id].width);
    }
  }
  else {
    candidates=[];
    for (const [register,from] of registers.entries()) if (from) {
      for (const ray of await game.slidingRayLimits(from,"queensB")) {
        const d=ray.capture?ray.distance-1:ray.distance;
        for (const n of new Set([1,2,17,d])) if (Number.isSafeInteger(n) && n>0 && n<=d) {
          const to=[from[0]+n*ray.dx,from[1]+n*ray.dy];
          if (to.every(Number.isSafeInteger)) candidates.push({register,from,to,piece:"queensB"});
        }
      }
    }
  }
  return {queen,owners:detail.queenOwners,candidates};
}

// Reproduce a sequence of local interruptions before adaptive play.
// The initial deviation still comes from the requested departure family.
// Intervening turns use the viewer's physical wait, never a pass.
const args=process.argv.slice(2),script=new Map();
for(const arg of args)if(arg.startsWith("--attack=")){
  const fields=arg.slice(9).split(",");
  const [ply,x,y,u,v]=fields.map(Number);
  assert.ok(fields.length===5&&fields.every(f=>/^-?\d+$/.test(f)&&Number.isSafeInteger(Number(f)))&&
    ply>0&&ply%2===0&&!script.has(ply),"Use --attack=evenPly,fromX,fromY,toX,toY once per Black turn");
  script.set(ply,{from:[x,y],to:[u,v]});
}
const [preset, specs, turnText="48", limitText="6000", whiteText="1", blackText="13", offsetText="3", extendText="0"] =
  args.filter(arg=>!arg.startsWith("--attack="));
const extensions=Number(extendText);
assert.ok(Number.isInteger(extensions)&&extensions>=0&&extensions<=12);
const turns=Number(turnText), limit=Number(limitText), whiteInput=Number(whiteText);
assert.ok([turns,limit,whiteInput].every(n=>Number.isSafeInteger(n)&&n>0));
const cases=(specs?.startsWith("sample/")?sample(specs.split("/")):(specs??"").split(",")).map(spec=>{
  const [ply,family,profile,index] = spec.split("/");
  assert.ok(families.includes(family)&&profiles.includes(profile)&&spec.split("/").length===4,
    "Specify ply/("+families.join("|")+")/("+profiles.join("|")+")/index or sample/count/seed/maximumPly[/minimumPly/"+Object.keys(groups).join("|")+"]");
  assert.ok(Number.isSafeInteger(+ply)&&+ply%2===1&&Number.isSafeInteger(+index)&&+index>=0);
  return {spec,ply:+ply,family,profile,index:+index};
}).sort((a,b)=>a.ply-b.ply);
const runtime=await physicalProbeFingerprint(import.meta.url);
const dir = new URL("../../../audit-results/victory-march/large-games/"+runtime+"/", import.meta.url);
await mkdir(dir,{recursive:true});
const store=await presetStore(preset),game=new SparseGame(store);
const playback=await MachinePlayback.attach(game,{requireWhiteInput:true,lockHistory:true});
const blackInput={value:Number(blackText),squareOffset:Number(offsetText)};
assert.ok(Object.values(blackInput).every(n=>Number.isSafeInteger(n)&&n>=0));
console.log(preset,process.version,runtime);
for (const {spec,ply,family,profile,index} of cases) {
  while (game.history.length<ply) {
    if (playback.needsWhiteInput) assert.ok(playback.confirmWhiteInput(whiteInput).ok);
    const next=await playback.next(null,playback.needsInput?blackInput:null);
    assert.ok(next.ok,next.message);
  }
  const before=game.snapshot(),root=await departures(playback,family);
  const line=game.history.map(m=>[m.from,m.to,m.piece,m.captured]);
  let departure;
  for(let i=0;i<root.candidates.length;i++) {
    const move=root.candidates[(i+index)%root.candidates.length];
    const result=await game.move(move.from,move.to);
    assert.ok(result.ok,result.message);
    await playback.prepare();
    if (playback.deviation?.index===ply) {departure=move;break;}
    assert.ok(playback.previous());
    await playback.prepare();
  }
  if(!departure) {
    console.error(spec,"No distinct physical departure in family",root.owners);
    process.exitCode=1;
    continue;
  }
  console.log("start",spec,root.owners.map(r=>r.source),key(departure),departure.piece,departure.captured??"-");
  const attack=attacker(store,profile,index,turns);
  const lastAttack=Math.max(0,...script.keys());
  for(const at of script.keys())assert.ok(at>ply+1&&at<=ply+limit,"Scheduled attack outside the replay");
  const blackPolicy=async(board,turn,march,wait,white)=>{
    const at=board.history.length+1;
    if(at>lastAttack)return attack(board,(at-lastAttack)/2-1,march,wait,white);
    const fixed=script.get(at);
    if(!fixed)return {programmedWait:true};
    const piece=await board.pieceAt(...fixed.from),captured=await board.pieceAt(...fixed.to);
    return {selected:{...fixed,piece,captured},scheduled:true};
  };
  const run=await openingRegisterGame(store,index,profile,{startPlayback:playback,whiteInput,maxPlies:ply+limit,
    measure:true,blackPolicy:script.size?blackPolicy:attack});
  // A speculative branch may never alter the real position or decision.
  for(const {trials,selected,ply:turn} of run.attacks)if(trials?.length){
    const prediction=trials[0],played=run.trace[turn-ply-2],reply=run.trace[turn-ply-1];
    assert.equal(prediction.attack,key(selected));
    if(played)assert.equal(key(played),prediction.attack);
    if(prediction.reply && reply){
      assert.equal(key(reply),key(prediction.reply));
      assert.equal(reply.piece,prediction.reply.piece);
      assert.equal(reply.captured??null,prediction.reply.captured??null);
    }
  }
  const body=JSON.stringify({runtime,node:process.version,preset,spec,turns,limit,whiteInput,blackInput,extensions,
    ...(script.size?{script:[...script]}:{}),root,line,departure,run});
  const digest=createHash("sha256").update(body).digest("hex");
  await writeFile(new URL(preset+"-"+spec.replaceAll("/","-")+"-"+digest+".json",dir),body);
  const sorted=run.timings.white.toSorted((a,b)=>a-b);
  console.log("finish",spec,run.outcome,run.plies-ply,run.maxClock,run.attacks.length,
    "White ms",...[.5,.95,1].map(q=>Math.round(sorted[Math.ceil(sorted.length*q)-1])),digest,run.detail??"");
  if (run.outcome!==(store.manifest.kings.black.length?"White captured king":"Lock pawn captured")) process.exitCode=1;
  for(const [at,move] of script){
    const played=run.trace[at-ply-2];
    if(!played||key(played)!==key(move)){
      console.error(spec,"Scheduled attack not played at ply",at,key(move));
      process.exitCode=1;
    }
  }
  while(game.history.length>ply) assert.ok(playback.previous());
  await playback.prepare();
  assert.equal(playback.paused,null);
  assert.deepEqual(game.snapshot(),before);
}
assert.equal(await physicalProbeFingerprint(import.meta.url),runtime,"Source changed during collection");
