import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {boardMove,finiteMoves} from "../dist/finite-review-board.js";
import {compileAuditWhitePolicy} from "../dist/black-deviation-audit.js";
import {authoredGateBishopGroups,chooseWhiteCapture} from "../dist/white-strategy.js";
import {chooseWhiteQueenReleaseResponse} from "../dist/white-queen-release-response.js";
import {WHITE_QUEEN_RELEASE_VERSION,localWhiteMainLineMove} from "../dist/white-queen-release.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove} from "../dist/release-invariants.js";
import {compileBlackComponentConfinement,checkBlackComponentConfinement} from "../dist/black-component-confinement.js";
import {deviationRegions} from "../dist/black-deviation-regions.js";
import {scopedBlackReplies} from "../dist/interior-analysis.js";

const original=JSON.parse(await readFile(new URL("../dist/data/templates.json",import.meta.url))).templates.find(template=>template.source==="state_blocks/jz.txt");
const origin=[48,55],key=point=>point.join(",");
function fixture(edits=[]){
  const pieces=new Map(original.pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
  for(const [at,piece]of edits)if(piece===null)pieces.delete(at);else pieces.set(at,piece);
  const template={...original,pieces:[...pieces].map(([at,piece])=>[...at.split(",").map(Number),piece])},initial=new Map(pieces);initial.set(key(origin),"queensW");
  const policy=compileAuditWhitePolicy(template,initial,null,{stateQueenOrigin:origin});
  const baseline=compileReleaseInvariants(template,{gateBishopGroups:authoredGateBishopGroups(template.source)});
  const actorLocations=releaseInvariantActorLocations(initial,{baseline}),regions=deviationRegions(template);
  const options=node=>({template,policy,baseline,actorLocations,regions,history:node.history,stateQueen:node.queen,stateQueenOrigin:origin,
    continuation:node.continuation,mainLineMove:localWhiteMainLineMove(template,node.queen,node.board),limits:{maxNodes:64,maxWhiteMoves:128}});
  const choose=node=>{let guardian=node.history.length?chooseWhiteCapture(node.board,node.history.at(-1),policy,{history:node.history,excludedOrigins:[origin]}):{ok:false};
    if(!guardian.ok||node.continuation?.version===WHITE_QUEEN_RELEASE_VERSION&&guardian.piece!=="queensW"&&!guardian.authoredCaptureException&&guardian.captured!=="kingsB")
      return chooseWhiteQueenReleaseResponse(node.board,{...options(node),...(guardian.ok?{guardianCapture:guardian}:{})}).reply;
    return guardian;};
  const apply=(node,move,side)=>{const next=boardMove(node.board,move.from,move.to);return{board:next.board,history:[...node.history,{...next.move,side}],
    queen:key(move.from)===key(node.queen)?move.to:node.queen,continuation:move.release??node.continuation};};
  let node={board:initial,history:[],queen:origin,continuation:null};
  for(const [index,[from,to]]of [[[48,55],[54,49]],[[62,55],[57,50]],[[54,49],[57,46]],[[57,50],[59,48]]].entries()){
    const move=index%2?{from,to}:choose(node);assert.deepEqual(move.from,from);assert.deepEqual(move.to,to);
    node=apply(node,move,index%2?"B":"W");
  }
  const guardian=chooseWhiteCapture(node.board,node.history.at(-1),policy,{history:node.history,excludedOrigins:[origin]});
  return{template,initial,policy,baseline,actorLocations,regions,options,choose,apply,node,guardian};
}

test("JZ keeps the prescribed bishop recapture that blocks the critical pawn and frees a wall queen",()=>{
  const f=fixture(),reply=f.choose(f.node);assert.equal(reply.guardianBishopEndpointPreference,true);
  assert.equal(reply.piece,"bishopsW");assert.deepEqual(reply.from,[60,47]);assert.deepEqual(reply.to,[59,48]);assert.deepEqual(reply.actorOrigin,[60,47]);
  const after=f.apply(f.node,reply,"W");assert.equal(after.board.get("59,48"),"bishopsW");assert.equal(after.board.has("60,47"),false);
  assert.equal(finiteMoves([59,49],"pawnsB",after.board,f.regions.bounds).has("59,48"),false);
});

test("the earlier state-queen detour really lets a Black pawn wake the original immobile bishop",()=>{
  const f=fixture();let node=f.node;
  const moves=[[[57,46],[59,48],"W"],[[40,55],[45,50],"B"],[[59,48],[57,46],"W"],[[59,49],[59,48],"B"]];
  for(const [index,[from,to,side]]of moves.entries()){
    assert.ok(finiteMoves(from,node.board.get(key(from)),node.board,f.regions.bounds,true).has(key(to)));
    node=f.apply(node,{from,to},side);const check=checkReleaseInvariants(node.board,{baseline:f.baseline,actorLocations:f.actorLocations,history:node.history});
    if(index<3)assert.equal(check.ok,true);
    else assert.ok(check.violations.some(violation=>violation.kind==="initially-immobile-black-piece-mobile"
      &&key(violation.origin)==="60,50"&&violation.destinations.some(to=>key(to)==="59,49")));
  }
});

test("every full-board Black reply after the actual JZ guardian choice reaches a checked queen endpoint",()=>{
  const f=fixture(),root=f.apply(f.node,f.choose(f.node),"W");
  const confinement=compileBlackComponentConfinement(f.template,{board:f.initial,regions:f.regions,originalActors:f.baseline.actors,actorLocations:f.actorLocations});
  const fullCheck=(node,blackToMove)=>{
    assert.equal(checkReleaseInvariants(node.board,{baseline:f.baseline,actorLocations:f.actorLocations,history:node.history,allowPendingKingCapture:!blackToMove}).ok,true);
    assert.equal(checkBlackComponentConfinement(node.board,{baseline:confinement,history:node.history,blackToMove,allowPendingPawnCapture:!blackToMove}).ok,true);
  };
  fullCheck(root,true);const replies=scopedBlackReplies(root.board,f.regions.bounds,{history:root.history,allowBlackPass:true});
  assert.equal(replies.length,60);assert.equal(replies.filter(move=>move.pass).length,1);
  for(const black of replies){const node=black.pass?{...root,history:[...root.history,black]}:f.apply(root,black,"B");fullCheck(node,false);
    const white=f.choose(node);assert.equal(white.ok,true,white.reason);assert.equal(white.piece,"queensW");assert.notDeepEqual(white.from,node.queen);
    assert.equal(checkReleaseMove(node.board,white,{baseline:f.baseline,actorLocations:f.actorLocations,history:node.history}).ok,true);
    assert.ok(finiteMoves(white.from,white.piece,node.board,f.regions.bounds,true).has(key(white.to)));fullCheck(f.apply(node,white,"W"),true);
  }
});

test("JZ endpoint priority needs the active source, same target and original enabled guardian",()=>{
  const f=fixture(),base=f.options(f.node),choose=changes=>chooseWhiteQueenReleaseResponse(f.node.board,{...base,guardianCapture:f.guardian,...changes}).reply;
  assert.notEqual(choose({continuation:null}).guardianBishopEndpointPreference,true);
  assert.notEqual(choose({template:{...f.template,source:"synthetic/other.txt"},continuation:{...base.continuation,source:"synthetic/other.txt"}}).guardianBishopEndpointPreference,true);
  assert.notEqual(choose({guardianCapture:{...f.guardian,to:[58,49]}}).guardianBishopEndpointPreference,true);
  const disabled={...f.policy,actors:f.policy.actors.map(actor=>key(actor.origin)==="60,47"?{...actor,enabled:false}:actor)};
  assert.notEqual(choose({policy:disabled}).guardianBishopEndpointPreference,true);
  const verified=choose({guardianCapture:{...f.guardian,actorOrigin:[1,1]}});assert.deepEqual(verified.actorOrigin,[60,47]);
});

test("the same-target guardian preference requires an actual queen endpoint at its vacated square",()=>{
  const f=fixture(),board=new Map(f.node.board);board.set("60,46","pawnsW");board.set("61,46","pawnsW");
  const reply=chooseWhiteQueenReleaseResponse(board,{...f.options({...f.node,board}),guardianCapture:f.guardian}).reply;
  assert.notEqual(reply.guardianBishopEndpointPreference,true);assert.deepEqual(reply.from,[57,46]);
});

test("a guardian shortcut that exposes an original immobile actor on Black's next move is rejected",()=>{
  const f=fixture([["60,48","pawnsB"],["61,49","bishopsB"],["62,48","pawnsB"],["62,50","pawnsB"]]);
  const after=f.apply(f.node,f.guardian,"W"),pushed=f.apply(after,{from:[60,48],to:[60,47]},"B");
  assert.ok(checkReleaseInvariants(pushed.board,{baseline:f.baseline,actorLocations:f.actorLocations,history:pushed.history}).violations
    .some(violation=>violation.kind==="initially-immobile-black-piece-mobile"&&key(violation.origin)==="61,49"));
  assert.notEqual(f.choose(f.node).guardianBishopEndpointPreference,true);
});
