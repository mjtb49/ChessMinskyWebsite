import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {compileAuditWhitePolicy} from '../../../src/analysis/search/black-deviation-audit.js';
import {authoredGateBishopGroups,chooseWhiteCapture} from '../../../src/strategy/white/white-strategy.js';
import {boardMove,finiteMoves} from '../../../src/chess/finite-review-board.js';
import {chooseWhiteQueenRelease,localWhiteMainLineMove,localWhiteMainLineChoices,legalWhiteReleaseMove} from '../../../src/strategy/release/white-queen-release.js';
import {chooseWhiteQueenReleaseResponse} from '../../../src/strategy/release/white-queen-release-response.js';
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove} from '../../../src/analysis/components/release-invariants.js';
import {compileBlackComponentConfinement,checkBlackComponentConfinement} from '../../../src/analysis/components/black-component-confinement.js';
import {deviationRegions} from '../../../src/analysis/components/black-deviation-regions.js';
import {scopedBlackReplies} from '../../../src/analysis/components/interior-analysis.js';

const template=JSON.parse(await readFile(new URL('../../../src/data/templates.json',import.meta.url))).templates.find(t=>t.source==='state_blocks/jz.txt');
const origin=[48,70],prefix=[
  {side:'W',from:[48,70],to:[48,55],piece:'queensW',captured:null},
  {side:'B',from:[39,56],to:[39,55],piece:'pawnsB',captured:null},
  {side:'W',from:[48,55],to:[40,55],piece:'queensW',captured:'bishopsB'},
  {side:'B',from:[39,55],to:[39,54],piece:'pawnsB',captured:null},
  {side:'W',from:[40,55],to:[48,55],piece:'queensW',captured:null},
  {side:'B',from:[62,55],to:[55,48],piece:'bishopsB',captured:null},
];
function fixture(){
  const initial=new Map(template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));initial.set(origin.join(),'queensW');
  const baseline=compileReleaseInvariants(template,{gateBishopGroups:authoredGateBishopGroups(template.source)});
  const actorLocations=releaseInvariantActorLocations(initial,{baseline}),regions=deviationRegions(template);
  const policy=compileAuditWhitePolicy(template,initial,null,{stateQueenOrigin:origin});
  const confinement=compileBlackComponentConfinement(template,{board:initial,regions,originalActors:baseline.actors,actorLocations});
  const f={template,initial,baseline,actorLocations,regions,policy,confinement};
  const options=n=>({...f,history:n.history,stateQueen:n.queen,stateQueenOrigin:origin,continuation:n.continuation,
    mainLineMove:localWhiteMainLineMove(template,n.queen,n.board),limits:{maxNodes:64,maxWhiteMoves:128}});
  const check=(n,blackToMove)=>{
    assert.deepEqual(checkReleaseInvariants(n.board,{baseline,actorLocations,history:n.history}).violations,[]);
    assert.deepEqual(checkBlackComponentConfinement(n.board,{baseline:confinement,history:n.history,blackToMove,allowPendingPawnCapture:!blackToMove}).violations,[]);
  };
  const apply=(n,move,side)=>{
    const changed=move.pass?{board:n.board,move}:boardMove(n.board,move.from,move.to);
    const next={board:changed.board,history:[...n.history,{...changed.move,side}],queen:n.queen,
      continuation:move.release??n.continuation};
    if(move.from?.join()===n.queen?.join())next.queen=move.to;
    else if(move.to?.join()===n.queen?.join()&&move.captured)next.queen=null;
    check(next,side==='W');return next;
  };
  const choose=n=>{
    let reply=n.history.length?chooseWhiteCapture(n.board,n.history.at(-1),policy,{history:n.history,excludedOrigins:[origin]}):{ok:false};
    if(!reply.ok||n.continuation&&reply.piece!=='queensW'&&!reply.authoredCaptureException&&reply.captured!=='kingsB')
      reply=chooseWhiteQueenReleaseResponse(n.board,{...options(n),...(reply.ok?{guardianCapture:reply}:{})}).reply;
    return reply;
  };
  let node={board:initial,history:[],queen:origin,continuation:null};
  for(const expected of prefix){let move=expected;if(expected.side==='W'){
    move=choose(node);assert.equal(move.ok,true,move.reason);assert.deepEqual([move.from,move.to],[expected.from,expected.to]);
    assert.equal(move.release?.jzDualGateFallback,undefined,'Earlier supported replies retain their priority');
  }else assert.ok(finiteMoves(move.from,move.piece,node.board,regions.bounds,true).has(move.to.join()));
    node=apply(node,move,expected.side);
  }
  return {...f,node,options,check,apply,choose};
}

test('JZ recovers the retained bishop detour through a complete authored-branch release candidate',()=>{
  const f=fixture(),n=f.node,reply=f.choose(n);
  assert.equal(localWhiteMainLineChoices(template,n.queen,n.board).length,2);assert.equal(localWhiteMainLineMove(template,n.queen,n.board),null);
  assert.equal(reply.ok,true,reply.reason);assert.equal(reply.release.jzDualGateFallback,true);
  assert.deepEqual(reply.to,[34,55]);assert.equal(reply.release.sequence.length,10);
  assert.deepEqual(reply.release.endpoint.from,[36,47]);assert.deepEqual(reply.release.endpoint.to,[35,48]);
  let current=n;
  for(const [index,move]of reply.release.sequence.entries()){
    assert.ok(legalWhiteReleaseMove(current.board,move));assert.equal(checkReleaseMove(current.board,move,{baseline:f.baseline,actorLocations:f.actorLocations,history:current.history}).ok,true);
    assert.equal(move.piece==='queensW'&&move.from.join()!==current.queen.join(),index===reply.release.sequence.length-1);
    current=f.apply(current,move,'W');
  }
});

test('every full-board Black reply after the new JZ branch entry retains a safe supported White response',()=>{
  const f=fixture(),first=f.choose(f.node),entered=f.apply(f.node,first,'W');
  const replies=scopedBlackReplies(entered.board,f.regions.bounds,{history:entered.history,allowBlackPass:true});
  assert.ok(replies.length>20);assert.ok(replies.some(move=>move.pass));
  for(const move of replies){
    const black=f.apply(entered,move,'B'),reply=f.choose(black);assert.equal(reply.ok,true,JSON.stringify({move,reply}));
    assert.ok(legalWhiteReleaseMove(black.board,reply));
    assert.equal(checkReleaseMove(black.board,reply,{baseline:f.baseline,actorLocations:f.actorLocations,history:black.history}).ok,true,JSON.stringify({move,reply}));
    f.apply(black,reply,'W');
  }
});

test('the JZ recovery does not invent an active detour, bypass an endpoint or ignore an insufficient move budget',()=>{
  const f=fixture(),options=f.options(f.node);
  const noDetour=chooseWhiteQueenRelease(f.node.board,{...options,continuation:null});assert.equal(noDetour.ok,false);
  const wrongSource=chooseWhiteQueenRelease(f.node.board,{...options,template:{...template,source:'test/other-component.txt'}});assert.equal(wrongSource.ok,false);
  const missingCapture=chooseWhiteQueenRelease(f.node.board,{...options,continuation:{...options.continuation,opening:{kind:'unguarded-gate-bishop'}}});assert.equal(missingCapture.ok,false);
  const finished={...options.continuation,endpoint:{from:[36,47],to:[35,48],piece:'queensW'},sequence:[],cursor:0};
  const endpoint=chooseWhiteQueenRelease(f.node.board,{...options,continuation:finished});assert.equal(endpoint.ok,false);assert.equal(endpoint.endpointReached,true);
  const limited=chooseWhiteQueenRelease(f.node.board,{...options,limits:{maxNodes:64,maxWhiteMoves:1}});assert.equal(limited.ok,false);
});
