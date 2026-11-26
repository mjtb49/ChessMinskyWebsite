import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {machineSnapshot} from "../../../src/playback/abstract-machine.js";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {captureBranchBoard,captureBranchPoints} from "../../../src/review/march/captures/march-capture-branch.js";
import {componentName} from "../../../src/ui/component-names.js";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {usesForbiddenMarchPipe} from "../../../src/march/routes/victory-march-route.js";
import {victoryMarchState} from "../../../src/march/victory-march-state.js";
import {WhiteStrategy} from "../../../src/strategy/white/white-strategy.js";

const load=async name=>JSON.parse(await readFile(new URL("../../../src/data/"+name+".json",import.meta.url)));
const [library,catalog]=await Promise.all([load("victory-march-games").then(expandMarchGames),load("builder-pieces")]);
const sources=new Map(),same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
async function fixture(id){
  if(!sources.has(id)){
    const record=library.games.find(g=>g.id===id),position=library.positions[record.position];
    const built=await createCustomPosition(position.definition,"victory-march-probe",catalog);
    const store=new PositionStore(built.manifest,built.templates,"",built.chunks);
    const {game}=await captureBranchPoints(store,position,record);
    const wait=record.moves.find(m=>["HALT king","Gate bishop"].includes(m.role)&&!m.captured);
    sources.set(id,{base:game,store,wait,record});
  }
  return sources.get(id);
}

// Each test starts on the real game's Black turn. The first register move
// lines up the attack; an ordinary prescribed White move follows before
// Black sacrifices the very same register at the opening.
export const openingSacrificeCases=[
  ["INC crossing, empty exit","three-register-logic",97,[145,-286],[168,-309],[168,-263],null,"queensW"],
  ["INC crossing, departing queen","three-register-logic",99,[145,-286],[169,-310],[169,-264],"queensW","queensW"],
  ["JZDEC middle, empty exit","jz-pipe-side",99,[-94,-1493],[305,-1094],[305,-697],null,"queensW"],
  ["JZDEC middle, departing queen","jz-pipe-side",101,[-94,-1493],[306,-1093],[306,-698],"queensW","queensW"],
  ["JZDEC bottom, empty lateral entrance","jz-bypass",99,[-94,-1493],[206,-1193],[206,-1445],null,"pawnsW"],
  ["JZDEC bottom, newly activated queen","jz-bypass",101,[-94,-1493],[206,-1193],[206,-1445],"queensW","queensW"],
  ["Number 9 INC bottom, empty lateral entrance","number-9-register",91,[-175,-6334],[646,-5513],[646,-6285],null,"pawnsW"],
  ["Number 9 INC bottom, newly activated queen","number-9-register",93,[-175,-6334],[646,-5513],[646,-6285],"queensW","queensW"]
];
export async function playOpeningSacrifice([label,id,ply,register,station,target,victim,defender]){
  const {base,store,wait,record}=await fixture(id),game=captureBranchBoard(base,ply),strategy=new WhiteStrategy(store),moves=[];
  function save(role,proposal){
    const {from,to,piece,captured}=game.history.at(-1);
    moves.push({from,to,piece,...(captured?{captured}:{}),halfmoveClock:game.halfmoves,role,
      ...(proposal?.reason?{reason:proposal.reason}:{}),...(proposal?.marchStage?{stage:proposal.marchStage}:{}),
      ...(proposal?.marchGate?{marchGate:proposal.marchGate}:{})});
  }
  try{
    assert.ok(machineSnapshot(store.manifest,game.history).positions.slice(1).some(p=>same(p,register)));
    assert.equal(await game.pieceAt(...station),null);
    assert.ok((await game.move(register,station)).ok,"Physical register deployment");
    save("Register deployment");
    const planned=await strategy.propose(game);
    assert.ok(planned.ok,planned.reason);
    assert.ok(!planned.priorInvariantFailure,planned.priorInvariantFailure?.reason);
    assert.ok((await strategy.play(game,planned)).ok);
    const beforeOffer=game.history.at(-1);
    if(beforeOffer.piece==="queensW")assert.equal(await usesForbiddenMarchPipe(game,beforeOffer.from,beforeOffer.to),false);
    assert.ok(game.halfmoves<100);
    save(planned.role,planned);
    assert.equal(await game.pieceAt(...target),victim,"Occupant before the register sacrifice");
    assert.ok((await game.move(station,target)).ok,"Physical register sacrifice");
    assert.equal(game.history.at(-1).captured,victim);
    save("Register sacrifice");
    let recapture;
    for(let n=0;n<500&&!game.outcome;n++){
      if(game.turn==="W"){
        const move=await strategy.propose(game);
        assert.ok(move.ok,"White stopped after "+n+" plies: "+move.reason);
        assert.ok(!move.priorInvariantFailure,move.priorInvariantFailure?.reason);
        assert.ok((await strategy.play(game,move)).ok);
        save(move.role,move);
        const actual=game.history.at(-1);
        if(actual.piece==="queensW")assert.equal(await usesForbiddenMarchPipe(game,actual.from,actual.to),false);
        if(!n){
          assert.equal(actual.captured,"queensB");
          assert.equal(actual.piece,defender);
          assert.deepEqual(actual.to,target);
          recapture=actual.from;
        }
      }else{
        const forward=await game.pieceAt(...wait.from)===wait.piece;
        const result=await game.move(forward?wait.from:wait.to,forward?wait.to:wait.from);
        assert.ok(result.ok,result.message);
        save(wait.role);
      }
      assert.ok(game.halfmoves<100);
    }
    assert.ok(recapture,"White physically took the offered register");
    assert.equal(game.outcome?.reason,"king-capture");
    assert.equal(game.outcome.winner,"W");
    assert.equal(game.history.at(-1).captured,"kingsB");
    const {activations}=await victoryMarchState(game);
    return {id:id+(victim?"-exit-capture":"-exit-offer"),title:label,base:id,startPly:ply,position:record.position,
      prefix:record.prefix,moves,challengePly:ply+3,activationPly:activations[0].ply+1,
      activations:activations.map(({ply,origin,part})=>({ply:ply+1,source:store.templates[part[1]].source,
        component:componentName(store.templates[part[1]].source),componentOrigin:part.slice(2,4),queenOrigin:origin})),
      outcome:"White captured the king",detail:`Black ${victim?"captured the queen":"occupied the opening"} on (${target}). White took the register from (${recapture}) and captured the king on ply ${game.history.length}.`};
  }finally{strategy.dispose();}
}
