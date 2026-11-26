import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {expandMarchGames} from "../../../src/review/march/march-game-library.js";
import {expandMarchSacrifices} from "../../../src/review/march/captures/march-sacrifice-games.js";
import {readMarchReplay} from "../../../src/review/march/march-physical-replay.js";

test("each recorded opening sacrifice has a physical register, immediate recapture and terminal target",async()=>{
  const load=async path=>JSON.parse(await readFile(new URL("../../../src/data/"+path+".json",import.meta.url)));
  const [wire,packed,catalog]=await Promise.all([load("victory-march-games"),load("march-opening-sacrifices"),load("builder-pieces")]);
  const library=expandMarchSacrifices(expandMarchGames(wire),packed),stores=new Map(),endings=[];
  assert.equal(new Set(library.games.map(g=>g.id)).size,11);
  for(const g of library.games){
    const position=library.positions[g.position];
    if(!stores.has(g.position)){
      let built;
      if(position.stockMachine){
        const root="positions/"+position.stockMachine+"/",manifest=await load(root+"manifest"),{templates}=await load("templates");
        const chunks=Object.fromEntries(await Promise.all(Object.entries(manifest.chunks).map(async([key,c])=>
          [key,JSON.parse(await readFile(new URL("../../../src/data/"+root+c.file,import.meta.url)))])));
        built={manifest,templates,chunks};
      }else built=await createCustomPosition(position.definition,"victory-march-probe",catalog);
      stores.set(g.position,new PositionStore(built.manifest,built.templates,"",built.chunks));
    }
    const replay=await readMarchReplay(stores.get(g.position),position,g);
    const [offer,reply]=replay.moves.slice(g.challengePly-1,g.challengePly+1);
    assert.equal(offer.piece,"queensB");assert.equal(offer.role,"Register sacrifice");
    assert.equal(reply.captured,"queensB");assert.deepEqual(reply.to,offer.to);
    if(position.stockMachine){
      assert.deepEqual(replay.target,[111,85]);
      endings.push(replay.moves.length);
      assert.equal(g.prefix,31);
    }else assert.equal(replay.moves.at(-1).captured,"kingsB");
  }
  assert.deepEqual(endings,[305,301,293]);
});
