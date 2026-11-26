import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {compileBlackComponentConfinement,checkBlackComponentConfinement,createTrustedBlackComponentConfinementChecker} from "../../../src/analysis/components/black-component-confinement.js";
import {BLUE_ENTRANCE_EXEMPT_ACTORS,BLUE_ENTRANCE_EXEMPT_PAWN_SOURCES} from "../../../src/analysis/components/black-component-criteria.js";
import {boardMove,finiteMoves} from "../../../src/chess/finite-review-board.js";
import {deviationRegions} from "../../../src/analysis/components/black-deviation-regions.js";

const boardOf=pieces=>new Map(pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
function fixture(template,regions,options={}){
  const board=options.board??boardOf(template.pieces),baseline=compileBlackComponentConfinement(template,{board,regions,...options});
  return {board,history:[],baseline,fast:createTrustedBlackComponentConfinementChecker(board,{baseline})};
}
function check(f,allowPendingPawnCapture=false){
  const options={history:f.history,allowPendingPawnCapture},result=checkBlackComponentConfinement(f.board,{baseline:f.baseline,...options});
  assert.deepEqual(f.fast(f.board,options),result,"Trusted and complete checking must agree after every prefix");
  return result;
}
function move(f,from,to){
  const current=f.board.get(from.join()),bounds={minX:-500,maxX:500,minY:-500,maxY:500};
  assert.ok(finiteMoves(from,current,f.board,bounds).has(to.join()),`${current} ${from} to ${to} must be legal`);
  const next=boardMove(f.board,from,to);f.board=next.board;f.history.push({...next.move,side:current.endsWith("B")?"B":"W"});
  return check(f);
}
const wait=f=>{f.history.push({side:"W",kind:"wait"});return check(f);};

test("the two real original actors are exempt from actual blue arrivals at their authored local coordinates",async()=>{
  const {templates}=JSON.parse(await readFile(new URL("../../../src/data/templates.json",import.meta.url)));
  for(const [source,piece,from,to]of [["transitions/crossing.txt","rooksB",[22,23],[23,23]],["transitions/bishop_lock.txt","bishopsB",[5,9],[4,10]]]){
    const template=templates.find(t=>t.source===source);assert.equal(boardOf(template.pieces).get(from.join()),piece);
    const f=fixture(template,deviationRegions(template));assert.equal(check(f).ok,true);
    assert.equal(f.baseline.boundary.actors.find(a=>a.origin.join()===from.join()).blueEntranceExempt,true);
    assert.equal(move(f,from,to).ok,true);assert.equal(wait(f).ok,true,"These actors need no immediate White recapture");
    assert.equal(move(f,to,from).ok,true);
  }
});

test("translated padded owners preserve original blue exemptions, but the same named actors still cannot reach an edge",()=>{
  for(const rule of BLUE_ENTRANCE_EXEMPT_ACTORS){
    const offset=[100,-70],from=rule.localOrigin.map((n,i)=>n+offset[i]),to=[from[0]+1,from[1]+(rule.piece==="bishopsB"?1:0)];
    const regions={bounds:{minX:-2,maxX:43,minY:-3,maxY:46},runs:{corridors:[[to[1]-offset[1],to[0]-offset[0],to[0]-offset[0]]]}};
    const part={source:rule.source,offset,regions},template={source:"joined/root",width:10,height:10,pieces:[]};
    const f=fixture(template,{bounds:{minX:0,maxX:9,minY:0,maxY:9}},{board:boardOf([[...from,rule.piece]]),parts:[part]});
    assert.equal(check(f).ok,true);assert.equal(move(f,from,to).ok,true);assert.equal(wait(f).ok,true);
    const actor=f.baseline.boundary.actors[0];assert.equal(actor.blueEntranceExempt,true);assert.equal(actor.owner.minX,98);
    const edge=rule.piece==="rooksB"?[143,to[1]]:[143,to[1]+143-to[0]],failed=move(f,to,edge);
    assert.equal(failed.ok,false);assert.equal(failed.violations[0].kind,"black-piece-reached-component-boundary");
    assert.equal(failed.violations[0].owner.source,rule.source);
  }
});

test("neighboring and replacement non-pawns never inherit the named original actor exemption",()=>{
  for(const [source,piece,origin,other,white]of [
    ["transitions/crossing.txt","rooksB",[22,23],[22,21],[22,24]],
    ["transitions/bishop_lock.txt","bishopsB",[5,9],[3,7],[5,10]],
  ]){
    const template={source,width:44,height:47,pieces:[[...origin,piece],[...other,piece],[...white,"queensW"]]};
    const f=fixture(template,{bounds:{minX:0,maxX:43,minY:0,maxY:46},runs:{corridors:[[origin[1],origin[0],origin[0]]]}});
    assert.equal(check(f).ok,true);assert.equal(f.baseline.boundary.actors.find(a=>a.origin.join()===other.join()).blueEntranceExempt,undefined);
    assert.equal(move(f,white,origin).ok,true);
    const failed=move(f,other,origin);assert.equal(failed.ok,false);const violation=failed.violations.find(v=>v.kind==="black-piece-on-entrance-ray");
    assert.ok(violation);assert.deepEqual(violation.origin,other);assert.equal(violation.piece,piece);
  }
  const source="transitions/unrelated.txt",template={source,width:44,height:47,pieces:[[22,23,"rooksB"]]};
  const unrelated=fixture(template,{bounds:{minX:0,maxX:43,minY:0,maxY:46},runs:{corridors:[[23,23,23]]}});
  assert.equal(move(unrelated,[22,23],[23,23]).violations[0].kind,"black-piece-on-entrance-ray");
});

test("explicit original setup identities preserve exemptions after relocation",()=>{
  for(const rule of BLUE_ENTRANCE_EXEMPT_ACTORS){
    const origin=rule.localOrigin,at=[origin[0]+1,origin[1]+1],id=origin.join();
    const template={source:rule.source,width:44,height:47,pieces:[[...origin,rule.piece]]},board=boardOf([[...at,rule.piece]]);
    const f=fixture(template,{bounds:{minX:0,maxX:43,minY:0,maxY:46},runs:{corridors:[[at[1],at[0],at[0]]]}},
      {board,originalActors:[{id,origin,piece:rule.piece}],actorLocations:new Map([[id,at]])});
    assert.deepEqual(f.baseline.boundary.actors[0].origin,origin);assert.equal(check(f).ok,true);
  }
});

test("all four pipe pawn classes may remain on blue, but neighboring owners and non-pawns stay restricted",()=>{
  for(const source of BLUE_ENTRANCE_EXEMPT_PAWN_SOURCES){
    const template={source,width:9,height:9,pieces:[[4,5,"pawnsB"]]},regions={bounds:{minX:0,maxX:8,minY:0,maxY:8},runs:{corridors:[[4,4,4],[3,4,4]]}};
    const f=fixture(template,regions);assert.equal(move(f,[4,5],[4,4]).ok,true);assert.equal(wait(f).ok,true);
    assert.equal(move(f,[4,4],[4,3]).ok,true);assert.equal(wait(f).ok,true);
    for(const to of [[4,2],[4,1]])assert.equal(move(f,[4,to[1]+1],to).ok,true);
    const edge=move(f,[4,1],[4,0]);assert.equal(edge.violations[0].kind,"black-piece-reached-component-boundary");
    const other=fixture({...template,pieces:[[4,5,"rooksB"]]},regions);
    assert.equal(move(other,[4,5],[4,4]).violations[0].kind,"black-piece-on-entrance-ray");
    const neighbor=fixture({source:"other",width:9,height:9,pieces:[]},{...regions,source,runs:{corridors:[[4,12,12]]}},
      {board:boardOf([[13,5,"pawnsB"],[12,4,"pawnsW"]]),
      parts:[{source,offset:[0,0],width:9,height:9},{source:"neighbor",offset:[9,0],width:9,height:9}],
      ownerBySquare:{"13,5":{source:"neighbor",minX:9,maxX:17,minY:0,maxY:8}}});
    // The foreign pawn enters a blue square belonging to the pipe's geometry.
    const entered=move(neighbor,[13,5],[12,4]);assert.equal(entered.violations[0].kind,"black-pawn-survived-entrance");
  }
});

test("pawn lateral moves/setups are permitted while original top/bottom and corners remain forbidden",()=>{
  const template={source:"test/edge-pawns",width:9,height:9,pieces:[[1,5,"pawnsB"],[0,4,"pawnsW"],[-1,3,"pawnsW"]]},regions={bounds:{minX:0,maxX:8,minY:0,maxY:8}};
  const f=fixture(template,regions);assert.equal(move(f,[1,5],[0,4]).ok,true);assert.equal(move(f,[0,4],[-1,3]).ok,true);
  assert.equal(move(f,[-1,3],[-1,2]).ok,true);assert.equal(move(f,[-1,2],[-1,1]).ok,true);
  const corner=move(f,[-1,1],[-1,0]);assert.equal(corner.ok,false);assert.deepEqual(corner.violations[0].to,[-1,0]);
  assert.equal(corner.violations[0].requiresAdjoiningGeometry,true,"Forbidden Y arrival outside supplied X geometry is conditional");
  for(const [at,valid]of [[[-1,4],true],[[9,4],true],[[4,-1],false],[[4,9],false],[[0,0],false],[[8,8],false]]){
    const original={id:"4,4",piece:"pawnsB",origin:[4,4]},owner={source:template.source,...regions.bounds};
    const setup=fixture({...template,pieces:[[4,4,"pawnsB"]]},regions,{board:boardOf([[...at,"pawnsB"]]),originalActors:[original],
      actorLocations:new Map([[original.id,at]]),ownerBySquare:{"4,4":owner}});
    assert.equal(check(setup).ok,valid,`${at}`);if(!valid)assert.equal(check(setup).violations[0].setup,true);
  }
});

test("translated pawn owners keep their own vertical limits after side passage into a neighbor",()=>{
  const parts=[{source:"home",offset:[100,-30],width:9,height:9},{source:"neighbor",offset:[109,-30],width:9,height:9}];
  const f=fixture({source:"root",width:9,height:9,pieces:[]},{bounds:{minX:0,maxX:8,minY:0,maxY:8}},
    {parts,board:boardOf([[107,-26,"pawnsB"],[108,-27,"pawnsW"],[109,-28,"pawnsW"]])});
  assert.equal(move(f,[107,-26],[108,-27]).ok,true);assert.equal(move(f,[108,-27],[109,-28]).ok,true);
  assert.equal(move(f,[109,-28],[109,-29]).ok,true);const failed=move(f,[109,-29],[109,-30]);
  assert.equal(failed.ok,false);assert.deepEqual(failed.violations[0].owner,{source:"home",minX:100,maxX:108,minY:-30,maxY:-22});
  assert.equal(failed.violations[0].recordedPly,4);assert.equal(failed.violations[0].requiresAdjoiningGeometry,false);
});

test("BLACK-input blue exceptions distinguish original35,80 arrival79 from every locally owned pawn on78",()=>{
  const source="state_blocks/black_input_gate.txt",offset=[70,-20],shift=p=>p.map((n,i)=>n+offset[i]);
  const regions={bounds:{minX:0,maxX:44,minY:0,maxY:117},runs:{corridors:[[79,35,35],[78,35,35],[77,35,35]]}};
  const template={source:"joined/root",width:9,height:9,pieces:[]},parts=[{source,offset,regions}];
  const f=fixture(template,null,{parts,board:boardOf([[...shift([35,80]),"pawnsB"]])});
  assert.deepEqual(f.baseline.boundary.actors[0].blueEntranceAllowedSquares,[shift([35,79]),shift([35,78])]);
  assert.equal(move(f,shift([35,80]),shift([35,79])).ok,true);assert.equal(wait(f).ok,true);
  assert.equal(move(f,shift([35,79]),shift([35,78])).ok,true);assert.equal(wait(f).ok,true);
  const next=move(f,shift([35,78]),shift([35,77]));assert.equal(next.violations[0].kind,"black-pawn-survived-entrance");
  assert.deepEqual(next.violations[0].origin,shift([35,80]));
  const replacement=fixture(template,null,{parts,board:boardOf([[...shift([35,80]),"pawnsB"],[...shift([34,80]),"pawnsB"],[...shift([35,81]),"rooksW"]])});
  assert.equal(move(replacement,shift([35,80]),shift([35,79])).ok,true);
  assert.equal(move(replacement,shift([35,81]),shift([35,79])).ok,true);
  const captured=move(replacement,shift([34,80]),shift([35,79]));
  assert.equal(captured.violations[0].kind,"black-pawn-survived-entrance");assert.deepEqual(captured.violations[0].origin,shift([34,80]));
  const wrong=fixture({source:"other",width:45,height:118,pieces:[[35,80,"pawnsB"]]},regions);
  assert.equal(move(wrong,[35,80],[35,79]).violations[0].kind,"black-pawn-survived-entrance");
  const recapture=fixture(template,null,{parts,board:boardOf([[...shift([36,79]),"pawnsB"],[...shift([35,78]),"pawnsW"]])});
  assert.equal(move(recapture,shift([36,79]),shift([35,78])).ok,true);assert.equal(wait(recapture).ok,true);
  const foreign=fixture({source:"other",width:45,height:118,pieces:[[36,79,"pawnsB"],[35,78,"pawnsW"]]},regions);
  assert.equal(move(foreign,[36,79],[35,78]).violations[0].kind,"black-pawn-survived-entrance");
  const localTemplate={source,width:45,height:118,pieces:[[35,80,"pawnsB"]]},setupBoard=boardOf([[35,79,"pawnsB"]]);
  const ambiguous=fixture(localTemplate,regions,{board:setupBoard});
  assert.equal(check(ambiguous).violations[0].kind,"black-pawn-survived-entrance","An unlabeled setup does not silently assume the original35,80 identity");
  const mapped=fixture(localTemplate,regions,{board:setupBoard,originalActors:[{id:"35,80",origin:[35,80],piece:"pawnsB"}],
    actorLocations:new Map([["35,80",[35,79]]])});
  assert.equal(check(mapped).ok,true,"An explicit original-pawn setup mapping supplies the missing identity");
});
