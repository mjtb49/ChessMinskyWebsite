import assert from "node:assert/strict";
import {setTimeout as delay} from "node:timers/promises";
import {withBrowser} from "./check-browser-guis.js";

await withBrowser(async ({open,evaluate,call}) => {
  const el = id => `document.getElementById(${JSON.stringify(id)})`;
  const ply = () => evaluate(`Number(${el("move-count")}.textContent)`);
  const click = id => evaluate(`${el(id)}.click()`);
  async function wait(condition) {
    const deadline = Date.now()+25000;
    while (!await evaluate(condition)) {
      if (Date.now()>=deadline) throw Error("Timed out waiting for "+condition+" at "+
        await evaluate(`JSON.stringify([${el("machine-select")}.value,${el("move-count")}.textContent,${el("line-play")}.textContent,${el("main-line-status")}.textContent,${el("next-move-message")}.textContent])`));
      await delay(35);
    }
  }
  async function select(id,value) {
    await evaluate(`(()=>{const e=${el(id)};e.value=${JSON.stringify(value)};e.dispatchEvent(new Event("change"));})()`);
  }
  async function ready() {
    await wait(`${el("line-next")} && !${el("line-next")}.disabled && (!${el("next-move-message")}.disabled ||
      ${el("next-move-message")}.textContent==="Next: confirm the required input.")`);
  }
  async function advanceTo(wanted) {
    const deadline=Date.now()+90000;
    while (await ply()<wanted) {
      if(Date.now()>deadline)throw Error("Playback stopped at "+await ply()+": "+await evaluate(`${el("main-line-status")}.textContent`));
      await evaluate(`(()=>{
        for(const [panel,button] of [["white-input-controls","white-submit-input"],["line-input-controls","line-submit-input"]]){
          const submit=document.getElementById(button);
          if(!document.getElementById(panel).hidden&&!submit.hidden&&!submit.disabled)submit.click();
        }
      })()`);
      await delay(50);
    }
  }
  async function preset(id) {
    await select("machine-select",id);
    await wait(`!${el("machine-select")}.disabled && !${el("line-next")}.disabled`);
    assert.equal(await ply(),0);
    assert.equal(await evaluate(`${el("machine-select")}.value`),id);
  }

  await open("");
  await ready();
  console.log((await call("Browser.getVersion")).product);
  // Hold a real placement lookup precisely while the position editor owns
  // the UI. Releasing it must leave the same viewport eligible for retry.
  await evaluate(`(async()=>{
    const {MachineStrategy}=await import("./strategy/black/machine-strategy.js");
    const original=MachineStrategy.prototype.placements;
    window.placementCalls=0;window.holdPlacement=true;window.finishedLookups=0;
    MachineStrategy.prototype.placements=async function(...args) {
      window.placementCalls++;
      const held=window.holdPlacement;
      if(held){
        window.holdPlacement=false;
        await new Promise(r=>window.finishPlacement=r);
      }
      const result=await original.apply(this,args);
      if(held)window.finishedLookups++;
      return result;
    };
  })()`);
  await click("strategy-overlay");
  await wait("typeof window.finishPlacement==='function'");
  await click("create-position");
  await wait(`${el("position-editor")}.open`);
  await evaluate("window.finishPlacement()");
  await wait("window.finishedLookups===1");
  await click("editor-cancel");
  await wait(`!${el("position-editor")}.open`);
  await wait(`${el("strategy-status")}.textContent.includes("matched arrangements")`);
  assert.ok(await evaluate("window.placementCalls>=2"));
  console.log("Overlay resumed on the same board after editor dismissal");
  await evaluate(`(()=>{${el("value-diagonal")}.value="R1";${el("value-input")}.value="1000000";${el("value-jump")}.requestSubmit();})()`);
  await wait(`${el("strategy-status")}.textContent.startsWith("0 approved capture squares")`);
  await evaluate("window.finishPlacement=null;window.holdPlacement=true");
  await click("next-move-message");
  await wait("typeof window.finishPlacement==='function'");
  await preset("four-state-machine");
  await wait(`${el("strategy-status")}.textContent.includes("matched arrangements") && !${el("strategy-status")}.textContent.startsWith("0 ")`);
  const replacement=await evaluate(`${el("strategy-status")}.textContent`);
  await evaluate("window.finishPlacement()");
  await wait("window.finishedLookups===2");
  assert.equal(await evaluate(`${el("strategy-status")}.textContent`),replacement);
  console.log("Empty exterior cleared the count and a superseded overlay left the replacement machine intact");
  // Fail one actual asynchronous decision. The alert belongs to that
  // position, including when both the old and new games have zero plies.
  await evaluate(`(async()=>{
    const {MachinePlayback}=await import("./playback/machine-line.js");
    const prepare=MachinePlayback.prototype.prepare;
    MachinePlayback.prototype.prepare=async function(){
      MachinePlayback.prototype.prepare=prepare;
      throw Error("Injected lookup interruption");
    };
    ${el("validate-playback")}.click();
    ${el("white-plays-automatically")}.click();
  })()`);
  await wait(`!${el("strategy-alert")}.hidden && ${el("strategy-alert-text")}.textContent.includes("Injected lookup")`);
  await preset("small-inc");
  await wait(`${el("strategy-alert")}.hidden`);
  await click("validate-playback");
  console.log("A new machine retired the previous calculation error at the same ply");

  // Verify a real tab visibility change while a deliberately slow move is
  // still animating. Hidden playback uses timers, which Chrome may throttle.
  const {targetInfo:{targetId:viewer}}=await call("Target.getTargetInfo");
  const {targetId:other}=await call("Target.createTarget",{url:"about:blank",background:true});
  try {
    for (const [automatic,otherSide] of [["white","black"],["black","white"]]) {
      await preset("small-inc");
      await select("playback-speed","8");
      await click(automatic+"-plays-automatically");
      if(automatic==="black")await click("line-next");
      const first=automatic==="white"?1:2;
      await wait(`Number(${el("move-count")}.textContent)===${first}`);
      await call("Target.activateTarget",{targetId:other});await wait("document.hidden");
      await ready();await delay(200);
      assert.equal(await ply(),first);
      await click("line-next");
      await wait(`Number(${el("move-count")}.textContent)===${first+2}`);
      await call("Target.activateTarget",{targetId:viewer});await wait("!document.hidden");
      await ready();
      assert.equal(await evaluate(`${el(automatic+"-plays-automatically")}.checked`),true);
      assert.equal(await evaluate(`${el(otherSide+"-plays-automatically")}.checked`),false);
      await click(automatic+"-plays-automatically");
    }
    console.log("Both single-side settings survived a tab switch and their opponent's manual move");
    // Measure the first refresh of a position. Button redraws and other
    // clients sharing a pending or ready decision contribute no extra sample.
    await evaluate(`(async()=>{
      const {ProgrammedPlay}=await import("./playback/programmed-play.js");
      const refresh=ProgrammedPlay.prototype.refresh;
      ProgrammedPlay.prototype.refresh=function(...args) {
        const samples=window.decisionSamples;
        if(!samples || this.current() || (this.pending && this.current(this.decision)))return refresh.apply(this,args);
        const start=performance.now(),hidden=document.hidden,ply=this.getGame()?.history.length;
        return refresh.apply(this,args).then(action=>{
          if(this.current(action))samples.push({ply,ms:performance.now()-start,hidden:hidden||document.hidden});
          return action;
        });
      };
    })()`);
    const ids=await evaluate(`[...${el("machine-select")}.options].map(option=>option.value)`);
    assert.ok(ids.length,"The preset catalogue should have playable machines");
    const filter=process.argv.find(arg=>arg.startsWith("--only="))?.slice(7);
    if(filter)assert.ok(ids.includes(filter),"Unknown machine "+filter);
    for (const id of ids) {
      if(filter && id!==filter)continue;
      await evaluate("window.decisionSamples=null");
      await preset(id);
      await evaluate("window.decisionSamples=[]");
      if(!await evaluate(`${el("animate-moves")}.checked`))await click("animate-moves");
      await select("playback-speed",".5");
      await click("line-play");
      await advanceTo(1);
      await call("Target.activateTarget",{targetId:other});
      await wait("document.hidden");
      const start=await ply();
      await wait(`Number(${el("move-count")}.textContent)>=${start+2}`);
      assert.deepEqual(await evaluate(`[${el("black-plays-automatically")}.checked,${el("white-plays-automatically")}.checked]`),[true,true]);
      await call("Target.activateTarget",{targetId:viewer});
      await wait("!document.hidden");
      await select("playback-speed","8");
      for (const [width,height] of [[390,844],[844,390],[1280,800]]) {
        await call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
        for(const control of ["zoom-in","zoom-out","guides","guides"])await click(control);
        const layout=await evaluate(`new Promise(resolve=>requestAnimationFrame(()=>{
          const c=${el("board")};resolve([c.width,c.height,c.clientWidth,c.clientHeight,innerWidth,innerHeight]);
        }))`);
        assert.deepEqual(layout.slice(0,2),layout.slice(2,4),"Canvas pixels should match the resized viewport at DPR 1");
        assert.deepEqual(layout.slice(4),[width,height]);
      }
      await click("animate-moves");
      await advanceTo(96);
      await click("line-play");
      await ready();
      const end=await ply();
      const preview=await evaluate(`${el("next-move-message")}.textContent`);
      await delay(120);
      assert.equal(await ply(),end,"Pause must retire the scheduled successor");
      await click("undo");
      await ready();
      assert.equal(await ply(),end-1);
      await click("line-next");
      await ready();
      assert.equal(await ply(),end);
      assert.equal(await evaluate(`${el("next-move-message")}.textContent`),preview);
      assert.deepEqual(await evaluate(`[${el("black-plays-automatically")}.checked,${el("white-plays-automatically")}.checked]`),[false,false]);
      const samples=await evaluate("window.decisionSamples");
      const times=samples.filter(s=>!s.hidden).map(s=>s.ms).sort((a,b)=>a-b);
      assert.ok(times.length,"The visible session should have calculated programmed moves");
      const median=(times[Math.floor((times.length-1)/2)]+times[Math.floor(times.length/2)])/2;
      console.log(id,JSON.stringify({hiddenAt:start,pausedAt:end,restoredPreview:preview,
        visibleDecisions:times.length,medianMs:+median.toFixed(2),p95Ms:+times[Math.ceil(.95*times.length)-1].toFixed(2)}));
      if(process.argv.includes("--samples"))console.log("decisions",id,JSON.stringify(samples));
    }
  } finally {
    await call("Target.closeTarget",{targetId:other});
    await call("Emulation.clearDeviceMetricsOverride");
  }
}, {built:process.argv.includes("--built")});
