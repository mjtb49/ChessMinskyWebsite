import { bundledMachineUrl } from "../../../tools/construction/node-machine-data.js";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createCustomPosition} from "../../../src/viewer/custom-position.js";
import {PositionStore} from "../../../src/chess/position-store.js";
import {SparseGame} from "../../../src/chess/game.js";
import {MachinePlayback} from "../../../src/playback/machine-line.js";
import {buildPairingAudit,PairingAuditDecisions,triggerDescription,nextUnapprovedPairing} from "../../../src/analysis/search/pairing-audit.js";
import {MachineStrategy,ReviewedBlackOpponent} from "../../../src/strategy/black/machine-strategy.js";
const pieces=JSON.parse(await readFile(new URL("../../../src/data/builder-pieces.json",import.meta.url)));
const reviews=await readFile(new URL("../../../src/data/reviews/component-reviews.json",import.meta.url),"utf8");
async function fixture(name="inc_state") {
  const definition=JSON.parse(await readFile(bundledMachineUrl(name)));
  const p=await createCustomPosition({...definition,fiftyMoveRule:true},"audit-test",pieces);
  const game=new SparseGame(new PositionStore(p.manifest,p.templates,"",p.chunks));
  const playback=await MachinePlayback.attach(game);
  return {game,playback};
}

test("audit lists runtime bishop/clock targets without changing the game or playback",async()=>{
  const {game,playback}=await fixture(),before=game.snapshot(),choices=playback.choices.map(m=>[m.from,m.to,m.edge.id]);
  const records=await buildPairingAudit(game,playback);
  assert.ok(records.length>20);assert.equal(records.filter(r=>r.key.includes("clock-defense")).length,6);
  for(const r of records.filter(r=>r.rule.triggers[0].kind==="attack-pawn")) {
    assert.equal(await game.store.staticPieceAt(...r.target),"pawnsB");
    assert.ok(r.to && r.start);assert.match(triggerDescription(r.rule.triggers[0]),/discovered attack/);
  }
  assert.deepEqual(game.snapshot(),before);assert.equal(game.history.length,0);
  assert.deepEqual(playback.choices.map(m=>[m.from,m.to,m.edge.id]),choices);
  assert.deepEqual(await buildPairingAudit(game,playback,{isCurrent:()=>false}),[]);
});

test("audit includes JZDEC preparatory triggers and BLACK's X resource instead of only queen stops",async()=>{
  const jz=await fixture("jzdec_state"),black=await fixture("black_state");
  const jzRecords=await buildPairingAudit(jz.game,jz.playback),blackRecords=await buildPairingAudit(black.game,black.playback);
  assert.ok(jzRecords.some(r=>r.rule.triggers.some(t=>t.kind==="reach-empty")));
  assert.ok(jzRecords.some(r=>r.rule.branch==="zero"));assert.ok(jzRecords.some(r=>r.rule.branch==="nonzero"));
  const x=blackRecords.find(r=>r.rule.triggers.some(t=>t.kind==="attack-input-queen"));
  assert.ok(x);assert.match(triggerDescription(x.rule.triggers.find(t=>t.kind==="attack-input-queen")),/on X/);
});

test("translated pairings share approval; changed template geometry requires a fresh sign-off",async()=>{
  const a=await fixture(),b=await fixture("four_state_machine");
  const records=await buildPairingAudit(a.game,a.playback),other=await buildPairingAudit(b.game,b.playback);
  const r=records.find(r=>r.rule.source==="state_caps/inc_state_top.txt");
  assert.ok(other.some(o=>o.fingerprint===r.fingerprint && o.origin.join()!==r.origin.join()));
  const decisions=new PairingAuditDecisions();decisions.decide(r,"approved","Verified pawn and both guard endpoints.");
  const translated=other.find(o=>o.fingerprint===r.fingerprint);assert.equal(decisions.status(translated),"approved");
  r.template.width++;
  const changed=(await buildPairingAudit(a.game,a.playback)).find(o=>o.key===r.key);
  assert.notEqual(changed.fingerprint,r.fingerprint);assert.equal(decisions.status(changed),"changed");
  assert.equal(decisions.status(r),"approved","Old audit evidence is retained, not silently overwritten");
  const restored=new PairingAuditDecisions();restored.import(decisions.export());assert.equal(restored.status(r),"approved");
  const before=restored.export(),bad=JSON.parse(before);bad.entries.push({...bad.entries[0],fingerprint:"bad"});
  assert.throws(()=>restored.import(JSON.stringify(bad)),/Invalid/);assert.equal(restored.export(),before);
});

test("opening and approving an audit cannot alter the next main-line moves",async()=>{
  for(const name of ["inc_state","jzdec_state","black_state","white_state"]) {
    const {game,playback}=await fixture(name),records=await buildPairingAudit(game,playback);
    const decisions=new PairingAuditDecisions();for(const r of records)decisions.decide(r,"needs-correction","Audit only, no executable change.");
    const strategy=new MachineStrategy(game.store,reviews),opponent=new ReviewedBlackOpponent(strategy);
    for(let n=0;n<50;n++) {
      if(game.turn==="B" && !playback.needsInput) {
        const expected=playback.choices[0];if(!expected)break;
        const reply=await opponent.propose(game,playback);assert.equal(reply.ok,true,`${name}: ${reply.reason}`);
        assert.deepEqual(reply.from,expected.from);assert.deepEqual(reply.to,expected.to);
      }
      const result=await playback.next(null,playback.needsInput?3:null);
      if(!result.ok && (playback.complete || playback.choices.length>1))break;
      assert.equal(result.ok,true,`${name}: ${result.message}`);
    }
  }
});

test("main viewer exposes both response strategies and White deviations without the retired pairing modal",async()=>{
  const app=await readFile(new URL("../../../src/viewer/app.js",import.meta.url),"utf8"),html=await readFile(new URL("../../../src/index.html",import.meta.url),"utf8");
  assert.doesNotMatch(app,/setupPairingAuditUI|pairing-audit-ui/);assert.doesNotMatch(html,/id="pairing-|Audit defense pairings/);
  assert.match(html,/Black plays automatically/);assert.match(html,/White plays automatically/);
  const debug=html.slice(html.indexOf('<details id="playback-debug"'),html.indexOf('<aside'));
  assert.match(debug,/href="\.\/white-deviation-review\.html"/);
  assert.match(debug,/href="\.\/black-deviation-sandbox\.html"/);
});

test("draft notes persist independently of approvals, including changed rules and legacy exports",()=>{
  const storage={value:null,getItem(){return this.value;},setItem(k,v){this.value=v;}};
  const r={key:"rule",fingerprint:"a".repeat(64),geometry:"b".repeat(64),rule:{source:"test"}};
  const changed={...r,fingerprint:"c".repeat(64)},d=new PairingAuditDecisions(storage);
  d.decide(r,"approved","original evidence");d.saveNotes(changed,"Check the new bishop endpoint");
  assert.equal(d.status(changed),"changed");assert.equal(d.status(r),"approved");
  let restored=new PairingAuditDecisions(storage);
  assert.equal(restored.note(changed),"Check the new bishop endpoint");assert.equal(restored.status(changed),"changed");
  restored.saveNotes(r,"Extra explanation");assert.equal(restored.status(r),"approved");
  restored.decide(changed,"needs-correction",restored.note(changed));assert.equal(restored.drafts.has(changed.fingerprint),false);
  const before=restored.export(),bad=JSON.parse(before);bad.drafts.push({fingerprint:"bad",notes:"broken"});
  assert.throws(()=>restored.import(JSON.stringify(bad)),/Invalid/);assert.equal(restored.export(),before);
  const legacy=JSON.parse(before);delete legacy.drafts;
  restored=new PairingAuditDecisions();restored.import(JSON.stringify(legacy));assert.equal(restored.status(r),"approved");
});

test("next unapproved skips translated copies and never loops back to the current rule",()=>{
  const a={fingerprint:"a"},b={fingerprint:"b"},c={fingerprint:"c"};
  const records=[a,{...a},b,c,{...b}],decisions={status:r=>r===c?"approved":"pending"};
  assert.equal(nextUnapprovedPairing(records,0,decisions),2);
  assert.equal(nextUnapprovedPairing(records,2,decisions),0);
  assert.equal(nextUnapprovedPairing([a,{...a}],0,decisions),-1);
  assert.equal(nextUnapprovedPairing([],0,decisions),-1);
});
