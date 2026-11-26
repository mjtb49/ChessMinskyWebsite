import test from "node:test";
import assert from "node:assert/strict";
import {CapturePreview} from "../../src/review/components/capture-preview.js";
import {analyzePawnChain} from "../../src/strategy/black/pawn-chain-review.js";
import {boardMove} from "../../src/chess/finite-review-board.js";
const bounds={minX:-2,minY:-2,maxX:12,maxY:12};
const pieces=[[8,8,"queensW"],[2,2,"pawnsB"],[2,1,"pawnsW"],[2,5,"pawnsB"],[5,0,"pawnsW"],[5,2,"pawnsB"]];
const before=new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p]));before.delete("8,8");before.set("1,1","queensW");
const chain=analyzePawnChain(before,boardMove(before,[2,2],[1,1]).board,bounds);
const capture={from:[2,2],safe:true,chain};

test("pipe previews retain structured handoffs and can start with a real pawn recapture",()=>{
  const handoff={from:[4,4],to:[4,5],direction:[1,1],required:[[5,5,"pawnsW"],[5,6,"pawnsB"],[6,6,"pawnsW"],[6,7,"pawnsB"]],obligation:"Outgoing pipe"};
  const continuation={from:[3,3],safe:true,chain:{moves:[],handoff}};
  const preview=new CapturePreview([[3,3,"pawnsB"],[2,2,"pawnsW"]],bounds,null,[2,2],continuation,{victim:"pawnsW"});
  assert.deepEqual(preview.nodes[1].handoff,handoff);
  preview.nodes[1].handoff.from[0]=9;assert.equal(handoff.from[0],4,"Preview metadata does not mutate the certificate");
  preview.next();assert.equal(preview.current.move.captured,"pawnsW");assert.equal(preview.board.get("2,2"),"pawnsB");
  assert.throws(()=>new CapturePreview([[3,3,"pawnsB"]],bounds,null,[2,2],continuation,{victim:"pawnsW"}),/No incoming pipe pawn/);
});

test("read-only preview steps capture, branches and external waits without changing input",()=>{
  assert.equal(chain.status,"contained");
  const original=JSON.stringify({pieces,capture});
  const preview=new CapturePreview(pieces,bounds,[8,8],[1,1],capture);
  assert.equal(preview.board.get("1,1"),"queensW");assert.equal(preview.turn,"B");
  preview.next();assert.equal(preview.board.get("1,1"),"pawnsB");assert.equal(preview.choices.length,2);
  for(const node of preview.nodes) {
    preview.goTo(node.id);
    if(node.move?.kind==="wait") {
      const after=[...preview.board];preview.back();assert.deepEqual([...preview.board],after);
      assert.equal(preview.turn,"B");preview.next(node.id);assert.equal(preview.turn,"W");
    }
  }
  preview.goTo(0);assert.deepEqual(preview.board,preview.start);
  assert.equal(JSON.stringify({pieces,capture}),original);
  assert.throws(()=>preview.next(999),/Choose a continuation/);
});

test("preview supports harmless captures and refuses uncertified/illegal continuations",()=>{
  const direct=new CapturePreview([[5,5,"queensW"],[2,2,"pawnsB"]],bounds,[5,5],[1,1],{from:[2,2],safe:true});
  direct.next();assert.equal(direct.choices.length,0);assert.match(direct.current.endpoint,/No newly available/);
  assert.throws(()=>new CapturePreview(pieces,bounds,[8,8],[1,1],{...capture,safe:false}),/No automatic|choices/);
  const bad=new CapturePreview(pieces,bounds,[8,8],[1,1],{...capture,chain:{moves:[{piece:"pawnsW",from:[2,1],to:[9,9],captured:null}]}});
  bad.next();assert.throws(()=>bad.next(),/Invalid automatic/);
  assert.equal(bad.node,1,"Failed preview move must not change its displayed state");
});
