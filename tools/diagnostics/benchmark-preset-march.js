import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {setTimeout as delay} from "node:timers/promises";
import {withBrowser} from "../web/check-browser-guis.js";

// These functions execute in the browser, using the published relative URLs.
async function openProgrammedGame(id) {
  performance.setResourceTimingBufferSize(20000);
  const json = async url => {
    const response = await fetch(url);
    if (!response.ok) throw Error("Could not load " + url);
    return response.json();
  };
  const [{PositionStore}, {expandViewerTemplate}, {SparseGame}, {MachinePlayback},
    {ProgrammedPlay,yieldViewerControl}, {readViewerManifest}, catalog, packed] = await Promise.all([
    import("./chess/position-store.js"), import("./chess/template-rows.js"), import("./chess/game.js"),
    import("./playback/machine-line.js"), import("./playback/programmed-play.js"), import("./chess/viewer-manifest.js"),
    json("./data/positions.json"), json("./data/viewer-templates.json"),
  ]);
  const entry = catalog.positions.find(position => position.id === id);
  const store = new PositionStore(await readViewerManifest(entry), packed.map(expandViewerTemplate), "./data/positions/" + id);
  const game = new SparseGame(store);
  const playback = await MachinePlayback.attach(game,{requireWhiteInput:true,lockHistory:true});
  let white;
  const player = new ProgrammedPlay({
    getGame:()=>game, getPlayback:()=>playback,
    async whiteFor(activeGame,{kingCaptureOnly=false,isCurrent=()=>true}={}) {
      if (white) return white;
      if (kingCaptureOnly) {
        const {findWhiteKingCapture} = await import("./chess/king-squares.js");
        if (!await findWhiteKingCapture(activeGame,isCurrent)) return null;
      }
      const {WhiteStrategy} = await import("./strategy/white/white-strategy.js");
      return white ??= new WhiteStrategy(store,null,{yieldControl:yieldViewerControl,useExposureWorker:true});
    },
  });
  async function timedRefresh() {
    const start=performance.now();
    let last=start, maxGap=0, action;
    function tick() {
      const now=performance.now();
      maxGap=Math.max(maxGap,now-last);
      last=now;
    }
    const timer=setInterval(tick,8);
    try { action=await player.refresh(); }
    finally { tick(); clearInterval(timer); }
    return {action,ms:performance.now()-start,maxGap};
  }
  return {game,playback,player,timedRefresh,dispose:()=>white?.dispose()};
}

// Black supplies the recorded challenges. White must compute each recorded
// reply again before the board can advance.
async function* replay({id, rootPly, trace, whiteInput=1, blackInput=13, offset=3},openGame) {
  const {game,playback,player,timedRefresh,dispose} = await openGame(id);
  try {
    for (const [index,expected] of trace.entries()) {
      if (playback.needsWhiteInput && !playback.confirmWhiteInput(whiteInput).ok) throw Error("Missing White input");
      const {action,ms,maxGap} = await timedRefresh();
      const isWhite = game.turn === "W";
      if (isWhite && (!action?.ok || String(action.from) !== String(expected.from) || String(action.to) !== String(expected.to)))
        throw Error(`White's preview at ply ${index+1} differs from the trace: ${action?.reason ?? action?.to}`);
      const input = !isWhite && index < rootPly && playback.needsInput && !action?.endsGame;
      const played = input ? await playback.next(null,{value:String(blackInput),squareOffset:offset}) : await player.move(expected.from,expected.to);
      if (input) player.invalidate();
      const actual = game.history.at(-1);
      if (!played.ok || actual.piece !== expected.piece || actual.captured !== expected.captured
          || String(actual.to) !== String(expected.to) || String(actual.from) !== String(expected.from))
        throw Error("Physical replay differs at ply " + (index+1));
      yield {ply:index+1, isWhite, ms, maxGap, role:action?.role, stage:action?.marchStage};
    }
    const resources = performance.getEntriesByType("resource");
    const chunks = resources.filter(entry => entry.name.includes("/positions/"+id+"/chunks/"));
    const rayIndexes = resources.filter(entry => entry.name.includes("/positions/"+id+"/ray-chunks-"));
    return {outcome:game.outcome, chunkRequests:chunks.length, distinctChunks:new Set(chunks.map(entry => entry.name)).size,
      gzipBytes:chunks.reduce((total,entry) => total+entry.encodedBodySize,0), rayIndexRequests:rayIndexes.length,
      rayIndexGzipBytes:rayIndexes.reduce((total,entry) => total+entry.encodedBodySize,0)};
  } finally { dispose(); }
}

// Each case starts on a fresh board and browser profile of its own.
// Check both the physically present tracked queen and the original placement
// before admitting Black's first departure. Later Black moves are real waits.
async function componentStart(spec,openGame,progress,prepareHistory,verifyUndo) {
  const {id,rootPly,source,queen,from,to,whiteInput=1,blackInput=13,offset=3,whiteTurns=8} = spec;
  const {game,playback,player,timedRefresh,dispose} = await openGame(id);
  const {gameMachineSnapshot} = await import("./playback/abstract-machine.js");
  const same = (a,b) => a?.[0]===b?.[0] && a?.[1]===b?.[1];
  try {
    const started=performance.now();
    let checkpointsStarted=0, checkpointsCompleted=0;
    while (game.history.length<rootPly) {
      if (playback.needsWhiteInput && !playback.confirmWhiteInput(whiteInput).ok) throw Error("Missing White input");
      const result = await playback.next(null,playback.needsInput ? {value:String(blackInput),squareOffset:offset} : null);
      if (!result.ok || game.outcome) throw Error("Cannot reach requested fork at " + game.history.length);
      if (prepareHistory) {
        const checkpoint=player.checkpointMainline();
        if (checkpoint) {
          checkpointsStarted++;
          checkpoint.then(adopted=>{if(adopted)checkpointsCompleted++;});
        }
      }
      if (game.history.length%512===0) progress(game.history.length);
      // The visible player returns to the event loop between physical moves.
      // Even at accelerated speed, give the browser tasks for input and for
      // cooperative checks posted by already-played moves.
      if (game.history.length%32===0) await (globalThis.scheduler?.yield?.() ??
        new Promise(resolve=>setTimeout(resolve,0)));
    }
    if (game.turn!=="B" || playback.deviation) throw Error("Expected Black's first departure");
    const [tracked] = gameMachineSnapshot(game).positions;
    if (!same(queen,tracked) || await game.pieceAt(...queen)!=="queensW") throw Error("Tracked state queen differs");
    const [x,y] = queen;
    const owners = await game.store.componentsFor({minX:x,maxX:x,minY:y,maxY:y});
    const part = owners.find(([,i])=>game.store.templates[i].source===source);
    if (!part) throw Error("State queen outside requested component");
    const [,i,ox,oy] = part, template=game.store.templates[i];
    const localActor = from[0]>=ox && from[0]<ox+template.width && from[1]>=oy && from[1]<oy+template.height;
    const departure = await player.move(from,to);
    if (!departure.ok || playback.deviation?.index!==rootPly) throw Error("Move did not depart from the main line");
    const first = game.history.at(-1);
    const root = {pieceCount:game.store.manifest.pieceCount,origin:[ox,oy],localQueen:[x-ox,y-oy],
      prepareHistory,checkpointsStarted,checkpointsCompleted,prefixAndDepartureMs:Math.round(performance.now()-started),
      localActor,departurePiece:first.piece,departureCapture:first.captured};
    progress(game.history.length);
    const samples = [];
    const boardSignature=()=>JSON.stringify([game.turn,game.halfmoves,game.outcome,[...game.removed],[...game.dynamic]]);
    let firstReplyBoard;
    for (let turn=0;turn<whiteTurns && !game.outcome;turn++) {
      const {action,ms:elapsedMs,maxGap} = await timedRefresh();
      if (!action?.ok) return {root,samples,reason:action?.reason};
      const result = await player.move();
      if (!result.ok) throw Error(result.message);
      const move = game.history.at(-1);
      if(verifyUndo&&turn===0)firstReplyBoard=boardSignature();
      samples.push({ply:game.history.length,elapsedMs:+elapsedMs.toFixed(2),maxTimerGapMs:+maxGap.toFixed(2),from:move.from,to:move.to,
        piece:move.piece,capture:move.captured,role:action.role,stage:action.marchStage});
      progress(game.history.length);
      if (turn+1<whiteTurns && !game.outcome) {
        const wait = await player.move();
        if (!wait.ok) return {root,samples,reason:wait.reason??wait.message};
      }
    }
    const outcome=game.outcome;
    if(verifyUndo&&samples.length){
      while(game.history.length>rootPly+1)if(!game.undo())throw Error("Could not undo to the first departure");
      player.invalidate();
      await playback.prepare();
      const {action}=await timedRefresh(),expected=samples[0];
      if(!action?.ok||!same(action.from,expected.from)||!same(action.to,expected.to)||action.role!==expected.role)
        throw Error("The first programmed response changed after Undo");
      const played=await player.move(expected.from,expected.to),actual=game.history.at(-1);
      if(!played.ok||actual.piece!==expected.piece||actual.captured!==expected.capture||boardSignature()!==firstReplyBoard)
        throw Error("Exact manual replay after Undo produced a different position");
    }
    return {root,samples,outcome,...(verifyUndo?{verifiedUndo:true}:{})};
  } finally { dispose(); }
}

const paths = process.argv.slice(2).filter(arg => !arg.startsWith("--"));
if (!paths.length) throw Error("Pass an opening-register-relay JSON file, or --starts with a JSON array of first departures.");
const limitArg=process.argv.find(arg=>arg.startsWith("--max-ms="));
const maxMs=limitArg?Number(limitArg.slice("--max-ms=".length)):null;
if(limitArg&&!(Number.isFinite(maxMs)&&maxMs>0))throw Error("--max-ms must be positive.");
function checkLatency(samples) {
  if(maxMs===null)return;
  const slow=samples.filter(row=>row.ms>maxMs);
  console.log(JSON.stringify({maxMs,decisions:samples.length,overLimit:slow}));
  if(slow.length)process.exitCode=1;
}
for (const path of paths) {
  if (process.argv.includes("--starts")) {
    const cases=JSON.parse(await readFile(path,"utf8"));
    for (const spec of cases) await withBrowser(async ({open,evaluate,call}) => {
      await call("Network.setCacheDisabled",{cacheDisabled:true});
      await open("index.html");
      // An actual main-line prefix can span hundreds of thousands of plies.
      // Keep requests short while it advances. Report a truly stalled case.
      await evaluate(`window.forkRun={ply:0};
        (${componentStart})(${JSON.stringify(spec)},${openProgrammedGame},ply=>{window.forkRun.ply=ply},${!process.argv.includes("--cold-history")},${process.argv.includes("--verify-undo")})
        .then(result=>{window.forkRun.result=result},err=>{window.forkRun.error=String(err)}); true`);
      let state, lastPly=-1, lastChange=Date.now();
      do {
        await delay(250);
        state=await evaluate("window.forkRun");
        if (state.error) throw Error(state.error);
        if (state.ply!==lastPly) {
          lastPly=state.ply;
          lastChange=Date.now();
          if (lastPly && lastPly%16384===0) console.error(spec.id, "replayed", lastPly, "plies");
        }
        if (Date.now()-lastChange>300000) throw Error("No benchmark progress for five minutes at ply "+lastPly);
      } while (!state.result);
      const {result}=state;
      console.log(JSON.stringify({spec,browser:(await call("Browser.getVersion")).product,...result}));
      checkLatency(result.samples.map(({ply,role,stage,elapsedMs})=>({ply,role,stage,ms:elapsedMs})));
      if (result.reason || !result.samples.length) process.exitCode=1;
    },{built:process.argv.includes("--built")});
    continue;
  }
  const record=JSON.parse(await readFile(path,"utf8"));
  const id=record.stockMachine??record.preset, {run}=record;
  assert.ok(id && run?.trace?.length && run.outcome === "White captured king", "Expected a stock physical king-capture game");
  const rootPly=record.prefix??record.line?.length??run.rootPly;
  const departure=record.departure;
  const trace=record.line ? [
    ...record.line.map(([from,to,piece,captured])=>({from,to,piece,captured})),
    departure?{...departure,captured:departure.captured??null}:
      {from:record.from,to:record.to,piece:record.root.piece,captured:record.root.captured},
    ...run.trace,
  ] : run.trace;
  assert.equal(trace.length,run.plies);
  await withBrowser(async ({open,evaluate,call}) => {
    await call("Network.setCacheDisabled",{cacheDisabled:true});
    await open("index.html");
    const input = JSON.stringify({id,rootPly,trace,whiteInput:record.whiteInput,
      blackInput:record.blackValue??record.blackInput?.value,offset:record.offset??record.blackInput?.squareOffset});
    await evaluate(`window.presetMarch = (${replay})(${input},${openProgrammedGame}); true`);
    const rows = [];
    let transfer;
    for (;;) {
      const {value,done} = await evaluate("window.presetMarch.next()");
      if (done) {
        const {outcome,...counts} = value;
        assert.deepEqual(outcome,{result:"win",winner:"W",reason:"king-capture"});
        transfer = counts;
        break;
      }
      rows.push(value);
    }
    function timing(samples) {
      const ranked = samples.slice().sort((a,b) => a.ms-b.ms);
      const at = p => Number(ranked[Math.ceil(p*ranked.length)-1].ms.toFixed(2));
      return !ranked.length ? null : {count:ranked.length,medianMs:at(.5),p95Ms:at(.95),maxMs:at(1),
        worstPly:ranked.at(-1).ply, maxTimerGapMs:+ranked.reduce((max,row)=>Math.max(max,row.maxGap),0).toFixed(2)};
    }
    const white=rows.filter(row=>row.isWhite);
    console.log(JSON.stringify({id,browser:(await call("Browser.getVersion")).product,plies:trace.length, transfer,
      mainLine:timing(white.filter(row => row.ply<=rootPly)), replies:timing(white.filter(row => row.ply>rootPly)),
      allDecisions:timing(rows)}));
    if (process.argv.includes("--samples")) console.log(JSON.stringify(white));
    checkLatency(rows);
  },{built:process.argv.includes("--built")});
}
