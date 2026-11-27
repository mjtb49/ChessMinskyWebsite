import {readFile,writeFile,mkdir,readdir} from "node:fs/promises";
import {createHash} from "node:crypto";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {fourStateBoard,fourStateDefinitionHash,fourStateInteriors,collectionFingerprint} from "../probes/probe-four-state-interiors.js";
import {awayClockReleaseStart,clockRouteStart} from "../fixtures/march-clock-arrival.js";
import {writeFourStateSeeds} from "../fixtures/four-state-live-seeds.js";

const root=new URL("../../../",import.meta.url),scratch=new URL(".tmp/four-state-interiors/",root);
const read=async name=>JSON.parse(await readFile(new URL(name,scratch),"utf8"));

export function packFourStateMarch(positions,games,trials=[]) {
  const dictionary=[],byMove=new Map(),roles=[],stages=[],fingerprints=[];
  function index(list,value) {let at=list.indexOf(value);if(at<0){at=list.length;list.push(value);}return at;}
  function pack(m) {
    const row=[...m.from,...m.to,m.piece,m.captured??null,m.halfmoveClock,index(roles,m.role)];
    if(m.stage||m.marchGate)row.push(m.stage?index(stages,m.stage):null);
    if(m.marchGate)row.push(m.marchGate);
    const key=JSON.stringify(row);
    if(!byMove.has(key)){byMove.set(key,dictionary.length);dictionary.push(row);}
    return byMove.get(key);
  }
  const compactPositions=Object.fromEntries(Object.entries(positions).map(([k,p])=>[k,{...p,mainline:p.mainline.map(pack)}]));
  return {format:"four-state-interior-march/v1",roles,stages,dictionary,fingerprints,positions:compactPositions,
    games:games.map(({moves,fingerprint,prefixFingerprint,definitionSha256,...record})=>({...record,
      ...(fingerprint?{fingerprint:index(fingerprints,fingerprint)}:{}),
      ...(prefixFingerprint?{prefixFingerprint:index(fingerprints,prefixFingerprint)}:{}),moves:moves.map(pack)})),
    trials:trials.map(({moves,...record})=>({...record,moves:moves.map(pack)}))};
}

function diagnostic(row) {
  if(row.pawnCount===0)return "This original pocket owns no Black pawn.";
  if(row.source==="transitions/bishop_lock.txt")return "The main line passes this lock. It has no authored state-queen stop requiring Black to defend a critical pawn. Marching wall queens can break locks later.";
  if(row.source==="transitions/crossing.txt")return "The state queen follows the transition diagonal through this crossing. It has no authored stop or critical-pawn defense.";
  if(row.source==="transitions/horizontal_white_input_connector.txt")return "WHITE repeat passes horizontally through this connector. It has no authored stop or critical-pawn defense.";
  return "None of the physical missed-defense probes produced a first state-queen capture of a pawn owned by this interior.";
}

// A long visibility ray is a single chess move. Link to its physical ply
// through the connector's center even though Black cannot move in mid-flight.
function transitExample(row,fixture,mainline,games){
  const center=row.source==="transitions/bishop_lock.txt"?[4,8]:
    row.source==="transitions/horizontal_white_input_connector.txt"?[22,12]:[22,22];
  const [x,y]=center.map((v,i)=>v+row.componentOrigin[i]);
  let queen=fixture.store.manifest.markers.whiteQueenStart;
  const crossings=[];
  for(const [n,m] of mainline.entries()){
    if(m.piece!=="queensW"||m.from[0]!==queen[0]||m.from[1]!==queen[1])continue;
    queen=m.to;
    const [dx,dy]=m.to.map((v,i)=>v-m.from[i]),rx=x-m.from[0],ry=y-m.from[1];
    if(rx*dy===ry*dx&&Math.abs(rx)<=Math.abs(dx)&&Math.abs(ry)<=Math.abs(dy)&&
      rx*dx>=0&&ry*dy>=0)crossings.push(n+1);
  }
  for(const ply of crossings){
    const next=games.find(game=>game.prefix===ply);
    if(next)return {transitPly:ply,relatedGameId:next.id,relatedReason:"The state queen crossed this component on the preceding move. The displayed deviation concerns the next threatened pawn."};
  }
  if(crossings.length){
    const ply=crossings[0],example=games.filter(game=>game.prefix>=ply).sort((a,b)=>a.prefix-b.prefix)[0];
    return {transitPly:ply,...(example?{relatedGameId:example.id,relatedReason:"The game's main-line prefix shows this passage. Black's later deviation concerns another component."}:{})};
  }
  return {};
}

const winner=game=>game?.outcome==="White captured the king"&&!game.invariantFailure;
const upperLockExample=g=>g?.moves.some(m=>m.stage==="bishop-lock-assault"&&m.to[0]===242&&m.to[1]===84);

export async function collectFourState({gameSets,scanSets,linkedGames=new Set()}) {
  const positions={},games=[],inventory=[],summary={},trials=[],unassigned={};
  for(const id of ["four-state-machine","four-state-machine-fifty"]){
    const scanned=scanSets[id],records=gameSets[id],{definition}=scanned.position;
    const fixture=await fourStateBoard(definition.fiftyMoveRule);
    const definitionHash=fourStateDefinitionHash(definition);
    if(definitionHash!==fourStateDefinitionHash(fixture.definition))
      throw Error("The four-state publication must use the current bundled machine.");
    if(records.some(g=>g.definitionSha256!==definitionHash))
      throw Error("Every long game needs a physical replay on the selected four-state board: "+id);
    const coverage=fourStateInteriors(fixture),byArea=new Map();
    const trialId=a=>id+"-probe-"+a.prefix;
    if(scanned.attempts.length!==scanned.blackTurns||scanned.attempts.some((a,n)=>!a.moves?.length||a.prefix!==2*n+1))
      throw Error("Every Black turn needs a physical trial on "+id);
    unassigned[id]=scanned.attempts.filter(a=>!a.critical?.areas.length).map(trialId);
    for(const a of scanned.attempts){
      const last=a.moves.at(-1),outcome=a.outcome??(a.critical?"Critical pawn captured":"Probe ended");
      const detail=a.detail??(a.critical?"The state queen captured the original pawn on ("+a.critical.origin+").":
        last.captured==="kingsB"?"White captured the Black king.":"No first critical capture in the selected probe.");
      trials.push({id:trialId(a),position:id,title:"Missed defense on ply "+(a.prefix+1),prefix:a.prefix,
        critical:a.critical,moves:a.moves,outcome,detail,activationPly:null,activations:[]});
    }
    for(const game of records)for(const area of game.critical.areas){
      if(!byArea.has(area))byArea.set(area,new Map());
      const policies=byArea.get(area),style=game.style??"king",previous=policies.get(style);
      if(!previous||winner(game)&&(!winner(previous)||upperLockExample(game)&&!upperLockExample(previous)))
        policies.set(style,game);
    }
    const kept=new Set(),raidTypes=new Set();
    for(const row of coverage.rows){
      const policies=byArea.get(row.id),king=policies?.get("king"),bishop=policies?.get("bishop"),raid=policies?.get("register");
      const passive=winner(king)?king:winner(bishop)?bishop:(king??bishop);
      const game=winner(passive)?passive:winner(raid)?raid:(passive??raid);
      const hits=scanned.attempts.filter(a=>a.critical?.areas.includes(row.id));
      if(hits.length&&!game)throw Error("Incomplete game collection for "+row.id);
      if(game)kept.add(game);
      // Keep an actual comparison if the win required an additional Black
      // error. Display a passive failure even when another policy wins.
      if(passive&&passive!==game)kept.add(passive);
      // A resisted branch which stops is independent evidence even where
      // waiting would let White finish the game. Keep it available for replay.
      if(raid&&!winner(raid))kept.add(raid);
      const clockBands=new Map();
      for(const trial of records){
        if(trial.style!=="register"||!winner(trial)||!trial.critical.areas.includes(row.id)||
            !trial.moves.some(m=>m.role==="Register roof capture"))continue;
        const first=trial.activations[0];
        if(!first?.source.startsWith("transitions/fifty_move_rule_gate"))continue;
        const id=first.queenOrigin.join();
        if(!clockBands.has(id)){clockBands.set(id,trial);kept.add(trial);}
      }
      const additional=[...clockBands.values()].filter(t=>t!==game&&t!==passive&&t!==raid);
      if(!raidTypes.has(row.source)){
        const representative=records.find(t=>t.style==="register"&&winner(t)&&t.critical.areas.includes(row.id)&&
          t.moves.some(m=>m.role==="Register roof capture"));
        if(representative){
          raidTypes.add(row.source);kept.add(representative);
          if(representative!==raid&&representative!==game&&!additional.includes(representative))additional.push(representative);
        }
      }
      const diagonal=records.find(t=>t.style==="king"&&winner(t)&&t.critical.areas.includes(row.id)&&
        t.activations.some(a=>/transition_entrance_[lr]_with_white_input/.test(a.source)&&
          a.queenOrigin[0]===a.componentOrigin[0]+40&&a.queenOrigin[1]===a.componentOrigin[1]+21&&
          t.moves.some(m=>m.stage==="gate-wall"&&m.captured==="pawnsB"&&
            m.to[0]===a.componentOrigin[0]+39&&m.to[1]===a.componentOrigin[1]+24)));
      if(diagonal&&!kept.has(diagonal)){kept.add(diagonal);additional.push(diagonal);}
      const failures=new Map();
      for(const trial of records)if(trial.critical.areas.includes(row.id)&&!winner(trial)&&!failures.has(trial.style)){
        failures.set(trial.style,trial);kept.add(trial);
      }
      // Preserve direct links to a measured game when it has been replayed
      // successfully on the replacement board, even if the default changed.
      for(const trial of records){
        if(linkedGames.has(trial.id)&&trial.critical.areas.includes(row.id)&&!kept.has(trial)){
          kept.add(trial);additional.push(trial);
        }
      }
      const status=game?(winner(game)?"king-captured":"unfinished"):
        ["transitions/bishop_lock.txt","transitions/crossing.txt","transitions/horizontal_white_input_connector.txt"].includes(row.source)?"pass-through":"no-witness";
      inventory.push({...row,gameId:game?.id??null,status,blackTurns:hits.length,
        ...(additional.length?{additionalGameIds:additional.map(t=>t.id)}:{}),
        ...(failures.size?{failedGameIds:[...failures.values()].map(g=>g.id)}:{}),
        ...(passive?{passiveGameId:passive.id,passiveStatus:winner(passive)?"king-captured":"unfinished"}:{}),
        ...(raid?{registerStatus:winner(raid)?"king-captured":"unfinished"}:{}),
        ...(raid&&kept.has(raid)?{registerGameId:raid.id}:{}),
        probes:hits.map(a=>({prefix:a.prefix,trialId:trialId(a),ply:a.critical.ply,square:a.critical.square,origin:a.critical.origin})),reason:game?.detail??diagnostic(row)});
    }
    for(const row of inventory.filter(r=>r.position===id&&r.status==="pass-through")){
      Object.assign(row,transitExample(row,fixture,scanned.position.mainline,[...kept]));
    }
    positions[id]=scanned.position;games.push(...kept);
    const rows=inventory.filter(r=>r.position===id);
    const quiet=[...kept].filter(g=>winner(g)&&g.activationPly).flatMap(g=>
      g.moves.slice(g.activationPly-g.prefix-1).map(m=>m.halfmoveClock));
    summary[id]={mainLinePlies:scanned.position.mainline.length,blackTurns:scanned.blackTurns,interiors:rows.length,
      longTrials:records.length,winningTrials:records.filter(winner).length,
      policies:Object.fromEntries(["king","bishop","register"].map(style=>[style,records.filter(g=>g.style===style).length])),
      games:kept.size,maximumWinningMarchQuietPlies:Math.max(0,...quiet),
      criticalCapture:rows.filter(r=>r.gameId).length,kingCaptured:rows.filter(r=>r.status==="king-captured").length,
      passiveKingCaptured:rows.filter(r=>r.passiveStatus==="king-captured").length,
      registerOnlyKingCaptured:rows.filter(r=>r.status==="king-captured"&&r.passiveStatus==="unfinished").length,
      pendingPassive:rows.filter(r=>r.gameId&&!r.passiveGameId).length,
      registerKingCaptured:rows.filter(r=>r.registerStatus==="king-captured").length,registerUnfinished:rows.filter(r=>r.registerStatus==="unfinished").length,
      passThrough:rows.filter(r=>r.status==="pass-through").length,unfinished:rows.filter(r=>r.status==="unfinished").length};
  }
  return {...packFourStateMarch(positions,games,trials),summary,inventory,unassigned,styles:{
    king:"HALT king waits inside its chamber",
    bishop:"Gate bishop waits after the critical capture",
    register:"After the critical capture, a register approaches the roof. After native activation it captures a roof guardian if available."
  }};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const files=process.argv.slice(2).filter(a=>!a.startsWith("--"));
  const gameSets={},scanSets={},fingerprint=await collectionFingerprint();
  const releaseRoutes=process.argv.includes("--refresh-clock-releases");
  const refreshClock=releaseRoutes||process.argv.includes("--refresh-clock-routes");
  let prior,priorDigest;
  if(refreshClock){
    const published=JSON.parse(await readFile(new URL("src/data/march-four-interiors.json",root)));
    const digest=published.runtime.fullEvidenceSha256;
    const bytes=await readFile(new URL("audit-results/victory-march/four-interiors-"+digest+".json",root));
    if(createHash("sha256").update(bytes).digest("hex")!==digest)throw Error("The full four-state archive has changed.");
    prior=JSON.parse(bytes);priorDigest=digest;
  }
  const sourceArg=process.argv.find(s=>s.startsWith("--sources="));
  const sources=sourceArg?new Set(sourceArg.slice(10).split(",")):null;
  for(const id of ["four-state-machine","four-state-machine-fifty"]){
    scanSets[id]=prior?.scanSets[id]??await read(id+"-scan.json");gameSets[id]=[];
    const definitionSha256=fourStateDefinitionHash(scanSets[id].position.definition);
    if(prior){
      const fixture=await fourStateBoard(id.endsWith("-fifty"),scanSets[id].position.definition);
      for(const g of prior.gameSets[id]){
        const start=releaseRoutes?awayClockReleaseStart(fixture.store,g):clockRouteStart(fixture.store,scanSets[id].position,g);
        if(start===null){gameSets[id].push(g);continue;}
        const suffix=g.style==="king"?"":"-"+g.style,updated=await read(id+"-case-"+g.prefix+suffix+".json");
        if(updated.id!==g.id||updated.fingerprint!==fingerprint||updated.definitionSha256!==definitionSha256||JSON.stringify(updated.critical)!==JSON.stringify(g.critical))
          throw Error("A current physical clock route is required for "+g.id+".");
        if(JSON.stringify(updated.moves.slice(0,start-g.prefix))!==JSON.stringify(g.moves.slice(0,start-g.prefix)))
          throw Error("The earlier verified four-state prefix changed for "+g.id+".");
        if(releaseRoutes&&(!winner(updated)||updated.moves.at(-1)?.captured!=="kingsB"))
          throw Error("The clock release did not reach a physical king capture in "+g.id);
        gameSets[id].push(updated);
      }
    }else if(process.argv.includes("--cases")){
      const names=(await readdir(scratch)).filter(n=>n.startsWith(id+"-case-")&&n.endsWith(".json"));
      gameSets[id]=(await Promise.all(names.map(read)))
        .filter(g=>g.definitionSha256===definitionSha256)
        .filter(g=>sources?sources.has(g.fingerprint):process.argv.includes("--recorded-sources")||g.fingerprint===fingerprint)
        .sort((a,b)=>a.prefix-b.prefix);
    }else{
      const targets=files.length?files.filter(f=>f.startsWith(id+"-games")):[id+"-games.json"];
      for(const name of targets){
        const batch=await read(name);
        if(fourStateDefinitionHash(batch.position.definition)!==definitionSha256)throw Error("The game batch and discovery scan use different machine definitions: "+name);
        gameSets[id].push(...batch.games);
      }
    }
  }
  // Physical studies may be collected in parallel while the responder is
  // being developed. Preserve the exact generator hash for each record.
  // A standard publication still requires every branch to use current code.
  const snapshots=[...new Set([...Object.values(scanSets).map(b=>b.fingerprint),
    ...Object.values(gameSets).flat().map(g=>g.fingerprint)])].sort();
  if(process.argv.includes("--publish")&&!refreshClock&&!process.argv.includes("--recorded-sources")&&snapshots.some(s=>s!==fingerprint))
    throw Error("Rerun the four-state games and Black-turn inventory on the current responder before publishing.");
  let linkedGames=new Set();
  if(process.argv.includes("--repeat")){
    const previous=JSON.parse(await readFile(new URL("src/data/march-four-interiors.json",root)));
    const seeds=JSON.parse(await readFile(new URL("src/data/march-four-seeds.json",root)));
    if(seeds.evidenceSha256!==previous.runtime.fullEvidenceSha256)throw Error("The published schedule and seed index differ.");
    linkedGames=new Set(previous.games.map(g=>g.id));
    const planned=new Set(linkedGames);
    for(const [id,styles] of Object.entries(seeds.positions))
      for(const [style,rows] of Object.entries(styles))
        for(const [prefix] of rows)planned.add(id+"-ply-"+prefix+(style==="king"?"":"-"+style));
    const measured=new Set(Object.values(gameSets).flat().map(g=>g.id));
    for(const id of planned)if(!measured.has(id))throw Error("Missing a current physical replay for "+id);
  }
  const compact=await collectFourState({gameSets,scanSets,linkedGames});
  const hash=body=>createHash("sha256").update(body).digest("hex");
  const full=JSON.stringify({gameSets,scanSets,...(priorDigest?{prefixEvidenceSha256:priorDigest}:{})})+"\n",digest=hash(full);
  const archive=new URL("audit-results/victory-march/",root);
  await mkdir(archive,{recursive:true});await writeFile(new URL("four-interiors-"+digest+".json",archive),full);
  compact.runtime={node:process.versions.node,collectorSha256:fingerprint,sourceFingerprints:snapshots,
    definitionSha256:Object.fromEntries(Object.entries(scanSets).map(([id,s])=>[id,fourStateDefinitionHash(s.position.definition)])),
    discoveryFingerprints:Object.fromEntries(Object.entries(scanSets).map(([id,s])=>[id,s.fingerprint])),
    ...(priorDigest?{prefixEvidenceSha256:priorDigest}:{}),fullEvidenceSha256:digest};
  compact.limits={mainLinePlies:650,criticalCapturePlies:32,gamePlies:560,whiteIterations:2,blackInput:7};
  const output=process.argv.includes("--publish")?new URL("src/data/march-four-interiors.json",root):new URL("compact.json",scratch);
  if(process.argv.includes("--publish")){
    const prior=await readFile(output).catch(e=>{if(e.code!=="ENOENT")throw e;});
    if(prior)await writeFile(new URL("four-interiors-compact-"+hash(prior)+".json",archive),prior);
  }
  await writeFile(output,JSON.stringify(compact)+"\n");
  if(process.argv.includes("--publish"))await writeFourStateSeeds(compact,gameSets);
  console.log(compact.summary,output.pathname);
}
