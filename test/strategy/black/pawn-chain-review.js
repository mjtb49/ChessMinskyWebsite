import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {analyzePawnChain} from "../../../src/strategy/black/pawn-chain-review.js";
import {boardMove,finiteMoves} from "../../../src/chess/finite-review-board.js";
import {classifyQueenCaptures,CaptureReview,parseReviewBundle} from "../../../src/review/components/capture-review.js";
import {diagonalPawnPorts,lowerDiagonalPorts,pawnChainOptions} from "../../../src/strategy/black/pawn-chain-ports.js";
import {throughRouteBindings,createThroughRouteCatalogue} from "../../../src/review/components/through-route-review.js";
import {createPhaseCatalogue} from "../../../src/review/components/strategy-review.js";
import {componentLineBindings} from "../../../src/playback/component-lines.js";
import {ReviewSession} from "../../../src/review/components/component-review.js";
import {RefutationAuthor} from "../../../src/review/components/refutation-author.js";
import {SparseGame} from "../../../src/chess/game.js";
const bounds={minX:-5,minY:-5,maxX:50,maxY:55};
const map=pieces=>new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p]));
const basic=[[1,1,"queensW"],[2,2,"pawnsB"],[2,1,"pawnsW"],[3,3,"pawnsB"]];
function analyze(pieces=basic,ignored=new Set(),options={}) {
  const before=map(pieces),after=boardMove(before,[2,2],[1,1]).board;
  const serialized=JSON.stringify([...before]);
  const result=analyzePawnChain(before,after,bounds,ignored,options);
  assert.equal(JSON.stringify([...before]),serialized);
  let board=after;
  for(const m of result.moves) {
    if (m.kind === "wait") { assert.equal(m.color,"B"); continue; }
    assert.equal(board.get(m.from.join(",")),m.piece);
    assert.equal(board.get(m.to.join(","))??null,m.captured);
    assert.ok(finiteMoves(m.from,m.piece,board,bounds).has(m.to.join(",")));
    board=boardMove(board,m.from,m.to).board;
  }
  return result;
}
test("forced pawn chain ends in containment and records alternating checked moves",()=>{
  const result=analyze(); assert.equal(result.status,"contained");
  assert.deepEqual(result.moves.map(m=>[m.from,m.to]),[[[2,1],[2,2]],[[3,3],[2,2]]]);
  const longer=[...basic]; for(let i=3;i<25;i++) longer.push([i,i-1,"pawnsW"],[i+1,i+1,"pawnsB"]);
  assert.equal(analyze(longer).moves.length,46);
});
test("backtracks past a losing Black recapture to the successful alternative",()=>{
  const pieces=[...basic.slice(0,3),[1,3,"pawnsB"],[1,2,"pawnsW"],basic[3]];
  const result=analyze(pieces);
  assert.equal(result.status,"contained"); assert.deepEqual(result.moves[1].from,[3,3]);
});
const waitingChain=[...basic.slice(0,3),[3,6,"pawnsB"],[3,5,"pawnsW"],[4,7,"pawnsB"]];
test("forced advances with Black waits can enter a recapture chain",()=>{
  const result=analyze(waitingChain);
  assert.equal(result.status,"contained");
  assert.equal(result.waits,3);
  assert.match(result.reason,/closing the next bishop lock/);
  assert.deepEqual(result.moves.filter(m=>m.kind === "wait").map(m=>m.action),["close-next-lock","king-wait","king-wait"]);
  assert.deepEqual(result.moves.filter(m=>m.piece === "pawnsB").map(m=>m.from),[[3,6],[4,7]]);
  assert.deepEqual(result.moves.filter(m=>m.kind === "wait").map(m=>m.color),["B","B","B"]);
  assert.equal(analyze(waitingChain,new Set(["3,5"])).moves.filter(m=>m.piece === "pawnsB").length,1);
  const pieces=[[8,8,"queensW"],...waitingChain.slice(1)];
  const classified=classifyQueenCaptures(pieces,bounds,[8,8],undefined,new Set(),{}).get("1,1");
  assert.equal(classified.safe,true); assert.equal(classified.captures[0].chain.waits,3);
});

test("consecutive-wait cap is conservative, configurable, and resets after recaptures",()=>{
  assert.equal(analyze(waitingChain,new Set(),{maxConsecutiveWaits:3}).status,"contained");
  const capped=analyze(waitingChain,new Set(),{maxConsecutiveWaits:2});
  assert.equal(capped.status,"unresolved"); assert.match(capped.reason,/wait limit/);
  const pieces=[[0,0,"pawnsW"],[0,1,"pawnsB"],[1,4,"pawnsW"],[1,5,"pawnsB"],[2,8,"pawnsW"],[2,9,"pawnsB"],[3,10,"pawnsB"]];
  const before=map(pieces),after=new Map(before);after.delete("0,1");
  const reset=analyzePawnChain(before,after,bounds,new Set(),{maxConsecutiveWaits:3});
  assert.equal(reset.status,"contained");assert.equal(reset.waits,6,"Two runs of three waits, separated by recapture");
  const wall=map([[0,0,"pawnsW"],[0,2,"pawnsB"]]);
  assert.equal(analyzePawnChain(wall,wall,bounds,new Set(),{maxConsecutiveWaits:0}).status,"contained","A terminal White move needs no Black wait");
});
test("waiting advances may stop at a wall, but may not run off an unknown edge",()=>{
  const wall=[...basic.slice(0,3),[2,6,"pawnsB"]];
  const result=analyze(wall);
  assert.equal(result.status,"contained"); assert.equal(result.waits,3);
  assert.deepEqual(result.moves.at(-1).to,[2,5]);
  assert.equal(analyze(basic.slice(0,3)).status,"unresolved");
  assert.equal(analyze(waitingChain,new Set(),{maxDepth:2}).status,"unresolved");
});
test("an escaping alternative or a newly freed non-pawn cannot be certified",()=>{
  assert.equal(analyze([...waitingChain,[1,4,"rooksB"]]).status,"unresolved");
  // A separate initially blocked pawn must not be silently dropped if freed.
  const before=map([[2,1,"pawnsW"],[2,2,"pawnsB"],[2,0,"pawnsW"]]);
  const after=new Map(before); after.delete("2,2");
  assert.equal(analyzePawnChain(before,after,bounds).status,"unresolved");
  const nonpawn=map([[2,1,"pawnsW"],[2,2,"pawnsB"],[2,0,"rooksW"]]);
  const released=new Map(nonpawn); released.delete("2,2");
  assert.match(analyzePawnChain(nonpawn,released,bounds).reason,/Non-pawn/);
});
test("each pawn turn rechecks both ends of a lock closure and retains distant alternatives",()=>{
  assert.match(analyze([...basic,[0,0,"knightsW"]]).reason,/knightsW/);
  const pair=map([[0,0,"pawnsW"],[0,2,"pawnsB"],[10,0,"pawnsW"],[10,2,"pawnsB"]]);
  const result=analyzePawnChain(pair,pair,bounds);
  assert.equal(result.status,"contained");
  assert.equal(result.branches.length,2);
  for(const branch of result.branches)assert.equal(branch.moves.filter(m=>m.piece==="pawnsW").length,2);

  for(const [from,to] of [[[10,1],[11,2]],[[13,3],[11,1]]]){
    const board=map([[0,0,"pawnsW"],[0,3,"pawnsB"],[10,0,"pawnsW"],[10,1,"pawnsB"],[...from,"bishopsB"]]);
    const line=analyzePawnChain(board,board,bounds,new Set(),{waitingLock:{from,to},maxActivePawns:1});
    assert.equal(line.status,"unresolved");
    assert.match(line.reason,/More than 1/,"The lock opens a push or offers a capture");
  }
});

test("waiting does not rescue a line when a White alternative escapes",()=>{
  const pieces=[...basic,[4,2,"bishopsW"]];
  // Recapture opens the bishop's ray; waiting gives the pawn two moves.
  assert.equal(analyze(pieces).status,"unresolved");
});
test("declines an available recapture that releases a bishop and waits for containment",()=>{
  const pieces=[...basic.slice(0,3),[4,2,"rooksB"],[5,1,"bishopsW"],[2,6,"pawnsB"]];
  const captureOnly=analyze(pieces,new Set(),{allowWaiting:false});
  assert.match(captureOnly.reason,/Non-pawn/);
  const result=analyze(pieces);
  assert.equal(result.status,"contained");
  assert.equal(result.waits,3);
  assert.equal(result.moves[1].action,"close-next-lock");
  assert.ok(!result.moves.some(m=>m.piece?.endsWith("B")),"The tempting rook recapture must not be played");
  assert.deepEqual(result.moves.at(-1).to,[2,5]);
});
test("recording stops at real Black turns; concrete waits allow rechecked continuation",async()=>{
  const pieces=[[8,8,"queensW"],...waitingChain.slice(1),[10,10,"kingsB"],[10,8,"bishopsB"]];
  const store={manifest:{bounds,fiftyMoveRule:false},
    staticPieceAt:(x,y)=>pieces.find(p=>p[0]===x&&p[1]===y)?.[2]??null,
    visiblePieces:(_bounds,removed,dynamic)=>{
      const all=map(pieces.filter(([x,y])=>!removed.has(`${x},${y}`)));
      for(const [k,p] of dynamic) all.set(k,p);
      return {pieces:[...all].map(([k,p])=>[...k.split(",").map(Number),p]),truncated:false};
    }};
  let author=await RefutationAuthor.create(store,new SparseGame(store),[8,8],[1,1],[2,2],"waiting-test");
  const initial=new RefutationAuthor(store,author.tree).game;
  const before=map(store.visiblePieces(bounds,initial.removed,initial.dynamic).pieces);
  await assert.rejects(author.recordContinuation([{kind:"wait",color:"B"}],"Invalid White-turn wait"));
  let waits=0;
  for(let segment=0;segment<5;segment++) {
    const after=map(store.visiblePieces(bounds,author.game.removed,author.game.dynamic).pieces);
    const chain=analyzePawnChain(before,after,bounds,new Set(),{waitingLock:{closed:author.waitingLockClosed}});
    assert.equal(chain.status,"contained");
    author=await author.recordContinuation(chain.moves,chain.reason);
    await author.goTo(author.tree.nodes.length-1);
    if(!chain.waits) break;
    assert.equal(author.game.turn,"B");
    assert.match(author.tree.nodes[author.node].notes,/Black waiting move required/);
    assert.equal(author.tree.nodes[author.node].waitingAction,waits===0 ? "close-next-lock" : "king-wait");
    const from=waits===0 ? [10,8] : waits===1 ? [10,10] : [10,11], to=waits===0 ? [11,9] : waits===1 ? [10,11] : [10,10];
    assert.equal((await author.move(from,to)).ok,true); waits++;
    assert.equal(author.waitingLockClosed,true);
  }
  assert.equal(waits,3);
  assert.equal(author.game.turn,"W");
  assert.ok(author.tree.nodes.slice(1).every(n=>n.move.piece&&n.move.from&&n.move.to),"No symbolic passes enter recorded chess history");
  const review=new CaptureReview("waiting-fixture"); author.saveTo(review);
  const restored=new CaptureReview("waiting-fixture"); restored.import(review.export());
  const replay=new RefutationAuthor(store,restored.authors[0]); await replay.goTo(author.node);
  assert.deepEqual(replay.game.snapshot(),author.game.snapshot());
  assert.equal(replay.waitingLockClosed,true);
  await replay.goTo(1); assert.equal(replay.waitingLockClosed,false);
});
test("known local lock closures change the analyzed board, and missing fixture bishops cannot become external waits",()=>{
  const pieces=[...waitingChain,[10,8,"bishopsB"]];
  const result=analyze(pieces,new Set(),{waitingLock:{from:[10,8],to:[11,9]}});
  assert.equal(result.status,"contained");
  assert.equal(result.moves[1].piece,"bishopsB"); assert.equal(result.waits,2);
  assert.ok(result.moves.filter(m=>m.kind === "wait").every(m=>m.action === "king-wait"));
  assert.equal(analyze(pieces,new Set(),{waitingLock:{from:[10,8],to:[10,9]}}).status,"unresolved");
  assert.equal(analyze(pieces,new Set(),{waitingLock:{from:[10,8],to:[11,9],closed:true}}).status,"unresolved","A stale closed flag must not permit king waits after the local bishop leaves");
  const opts=pawnChainOptions({componentSource:"transitions/bishop_lock.txt"},waitingChain);
  assert.equal(opts.allowWaiting,true);
  assert.deepEqual(opts.waitingLock,{from:[5,9],to:[4,8],closed:false});
  assert.equal(analyze(waitingChain,new Set(),opts).status,"unresolved");
});
test("does not forget extra pawns, non-pawns, or alternative pawn moves",()=>{
  assert.equal(analyze([...basic,[0,0,"pawnsW"]]).status,"unresolved");
  assert.match(analyze([...basic,[0,0,"bishopsW"]]).reason,/Non-pawn/);
  assert.equal(analyze([...basic,[1,2,"pawnsB"]]).status,"unresolved");
  assert.equal(analyze([...basic,[0,0,"pawnsW"]],new Set(["0,0"])).status,"contained");
  assert.equal(analyze(basic,new Set(["2,1"])).moves.length,0);
  assert.equal(analyze([...basic,[-3,-3,"pawnsW"]]).status,"unresolved","Previously freed non-ignorable pawns cannot be forgotten");
  assert.equal(analyze([...basic,[-3,-3,"pawnsW"]],new Set(["-3,-3"])).status,"contained");
});
test("depth/node limits and unrecognized boundary exits are never containment",()=>{
  assert.equal(analyze(basic,new Set(),{maxNodes:1}).status,"unresolved");
  const before=map([[0,1,"pawnsW"],[0,2,"pawnsB"]]),after=new Map(before); after.delete("0,2");
  assert.equal(analyzePawnChain(before,after,{minX:-1,maxX:1,minY:0,maxY:1}).status,"unresolved");
});
test("auto-classification uses chains but explicit red annotations still win",()=>{
  const pieces=[[5,5,"queensW"],...basic.slice(1)];
  const old=classifyQueenCaptures(pieces,bounds,[5,5]);
  const next=classifyQueenCaptures(pieces,bounds,[5,5],undefined,new Set(),{});
  assert.equal(old.get("1,1").safe,false); assert.equal(next.get("1,1").safe,true);
  const r=new CaptureReview("geometry"); r.forbidAmber("c",old);
  assert.equal(r.effectiveMarks("c",next).has("1,1"),false);
  r.marks.set("1,1","unsafe"); assert.equal(r.effectiveMarks("c",next).get("1,1"),"unsafe");
});
test("named diagonal pipe ports match the construction flags",async()=>{
  for(const [source,ports] of Object.entries(lowerDiagonalPorts)) {
    const {flags}=JSON.parse(await readFile(new URL(`../../../data/components/${source}`,import.meta.url)));
    for(const {at,dx} of ports) {
      const dirs=dx===1?["northeast","southwest"]:["northwest","southeast"];
      assert.ok([flags.path,flags.pathEntrance,flags.pathExit].some(group=>
        dirs.some(dir=>group[dir].includes(at.join()))),`${source}: stale lower port ${at}`);
    }
  }
  for(const [source,ports] of Object.entries(diagonalPawnPorts)) {
    const data=JSON.parse(await readFile(new URL(`../../../data/components/${source}`,import.meta.url)));
    for(const p of ports) {
      const [type,dir,coordinate]=p.id.split(":");
      assert.ok(data.flags[type][dir].includes(coordinate),`${source}: stale ${p.id}`);
      assert.equal(p.at.join(","),coordinate);
      const namedX=dir.endsWith("west") ? -1 : 1, namedY=dir.startsWith("north") ? 1 : -1;
      assert.deepEqual(p.direction,[namedX*namedY,1],`${source}: wrong upward continuation`);
    }
  }
});
const templates=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url))).templates;
test("redesigned transition entrances use their real terminal pawn and bounded named handoff",async()=>{
  for(const binding of componentLineBindings.filter(b=>b.source.includes("transition_entrance"))) {
    const cat=await createPhaseCatalogue(templates,binding);
    const pieces=cat.geometry.pieces.map(([x,y,p])=>[x,y-32,p]), options=pawnChainOptions(cat,pieces);
    const port=diagonalPawnPorts[binding.source][0];
    assert.equal(port.at[1],binding.source.includes("entrance_l") ? 57 : 56,binding.id);
    assert.equal(options.handoffs.length,1,binding.id);
    assert.equal(options.virtualPieces.length,4,"Two collar quanta only, independent of pipe length");
    const handoff=options.handoffs[0],before=map(pieces);
    before.delete(cat.manifest.markers.whiteQueenStart.join(","));
    assert.equal(before.get(handoff.from.join(",")),"pawnsW");
    assert.equal(before.get(handoff.to.join(",")),"pawnsB");
    assert.ok(handoff.from[0]>=cat.manifest.bounds.minX && handoff.from[0]<=cat.manifest.bounds.maxX);
    assert.ok(handoff.from[1]>=cat.manifest.bounds.minY && handoff.from[1]<=cat.manifest.bounds.maxY);
    for(const [x,y] of options.virtualPieces) assert.equal(before.has(`${x},${y}`),false,"The collar cannot overwrite real geometry");
    const after=new Map(before); after.delete(handoff.to.join(","));
    const result=analyzePawnChain(before,after,cat.manifest.bounds,new Set(),options);
    assert.equal(result.status,"pipe-handoff",`${binding.id}: ${result.reason}`);
    assert.equal(result.handoff.id,handoff.id);
    assert.match(result.handoff.obligation,/receiving component/);
    const damaged=pieces.filter(([x,y])=>`${x},${y}`!==handoff.from.join(","));
    assert.equal(pawnChainOptions(cat,damaged).handoffs.length,0,"A missing real endpoint pawn cannot be synthesized");
    assert.deepEqual(new CaptureReview(cat.annotationFingerprint).phaseReviews,{},"A detected boundary is not approval");
  }
});

test("repeated diagonal pipe ends in a named handoff, not a truncation success",async()=>{
  for(const id of ["diagonal-pipe-ne-through","diagonal-pipe-nw-through"]) {
    const cat=await createThroughRouteCatalogue(templates,throughRouteBindings.find(b=>b.id===id));
    const pieces=cat.geometry.pieces.map(([x,y,p])=>[x,y-32,p]);
    const options=pawnChainOptions(cat,pieces);
    assert.equal(options.handoffs.length,1);
    const before=map(pieces); before.delete(cat.manifest.markers.whiteQueenStart.join(","));
    const first=pieces.find(p=>p[2]==="pawnsB");
    const after=new Map(before); after.delete(first.slice(0,2).join(","));
    const result=analyzePawnChain(before,after,cat.manifest.bounds,new Set(),options);
    assert.equal(result.status,"pipe-handoff",JSON.stringify(result));
    assert.equal(result.moves.length,64); assert.ok(result.handoff.obligation.includes("receiving component"));
  }
});
test("attached bundle is validated, preserved, and seeds matching component reviews",async()=>{
  const raw=await readFile(new URL("../../../src/data/reviews/component-reviews.json",import.meta.url),"utf8");
  const reviews=parseReviewBundle(raw); assert.equal(reviews.length,60);
  assert.equal(reviews.flatMap(r=>r.authors).length,0,"The latest author export removed the superseded manual trees; do not resurrect them");
  assert.equal(reviews.reduce((n,r)=>n+Object.keys(r.phaseReviews).length,0),147);
  const redesigned=await createPhaseCatalogue(templates,componentLineBindings[0]);
  assert.equal(reviews.find(r=>r.fingerprint===redesigned.annotationFingerprint),undefined,"Rebuilt gates must not inherit the older geometry's annotations");
  const cat=await createThroughRouteCatalogue(templates,throughRouteBindings.find(b=>b.id==="bishop-lock-through"));
  const shared=reviews.find(r=>r.fingerprint===cat.annotationFingerprint); assert.ok(shared);
  const local=new CaptureReview(shared.fingerprint,{getItem:()=>new CaptureReview(shared.fingerprint).export(),setItem:()=>{}},shared.export());
  assert.equal(local.ignoredPawns.size,0,"Existing browser work takes precedence");
});
test("transition certificates replay through the actual game/authoring engine",async()=>{
  const binding=componentLineBindings.find(b=>b.id==="transition-merger-right");
  const cat=await createPhaseCatalogue(templates,binding);
  const session=await ReviewSession.create(cat,cat.cases[0].id);
  await session.game.store.ensureBounds(cat.manifest.bounds);
  const pieces=session.game.store.visiblePieces(cat.manifest.bounds,session.game.removed,session.game.dynamic).pieces;
  const queen=cat.manifest.markers.whiteQueenStart;
  const classes=classifyQueenCaptures(pieces,cat.manifest.bounds,queen,undefined,new Set(),pawnChainOptions(cat,pieces));
  const certificates=[...classes].flatMap(([k,c])=>c.captures.filter(c=>c.safe&&c.chain?.moves.length).map(c=>({target:k.split(",").map(Number),...c})));
  assert.ok(certificates.length,"Expected real component pawn-chain certificates");
  for(const c of certificates) {
    const author=await RefutationAuthor.create(session.game.store,session.game,queen,c.target,c.from,session.item.id);
    const original=JSON.stringify(author.tree);
    const recorded=await author.recordContinuation(c.chain.moves,c.chain.reason);
    assert.equal(JSON.stringify(author.tree),original,"Recording is atomic and preserves source author");
    assert.equal(recorded.node,1,"Ready to step through from just after the sacrifice");
    const waitIndex=c.chain.moves.findIndex(m=>m.kind === "wait");
    const prefix=waitIndex<0 ? c.chain.moves : c.chain.moves.slice(0,waitIndex);
    assert.equal(recorded.tree.nodes.length,2+prefix.length);
    assert.equal(recorded.tree.nodes.at(-1).status,"open","Never create a human approval");
    assert.ok(recorded.tree.nodes.at(-1).notes.endsWith(c.chain.reason));
    if(waitIndex>=0) assert.match(recorded.tree.nodes.at(-1).notes,/Black waiting move required/);
    const bad=[...prefix,{from:[-999,-999],to:[0,0],piece:"pawnsW",captured:null}];
    await assert.rejects(author.recordContinuation(bad,"must fail"));
    assert.equal(JSON.stringify(author.tree),original);
    for(const m of prefix) {
      assert.equal(await author.game.pieceAt(...m.from),m.piece);
      const result=await author.move(m.from,m.to); assert.equal(result.ok,true,result.message);
    }
  }
});
