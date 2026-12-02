import assert from "node:assert/strict";
import {withBrowser} from "./check-browser-guis.js";

await withBrowser(async ({open,evaluate,call}) => {
  await open("");
  console.log((await call("Browser.getVersion")).product);
  const check = async (id, offset, keyboard, autoplay) => {
    const el = key => document.getElementById(key);
    const until = async (test, label) => {
      const deadline = performance.now() + 30000;
      while (!test()) {
        if (performance.now() > deadline) throw Error(id + " " + label + ": " + el("main-line-status").textContent);
        await new Promise(resolve => setTimeout(resolve, 5));
      }
    };
    const picker = el("machine-select"), step = el("line-next"), state = el("state-next"), play = el("line-play");
    const ply = () => Number(el("move-count").textContent);
    await until(() => picker.options.length && !step.disabled, "initial machine");
    picker.value = id;
    picker.dispatchEvent(new Event("change"));
    await until(() => ply() === 0 && !step.disabled && !picker.disabled, "replacement");
    if (el("animate-moves").checked) el("animate-moves").click();
    if (!el("white-submit-input").hidden) {
      el("white-submit-input").click();
      await until(() => ply() > 0 && !step.disabled, "WHITE input");
    }
    await until(() => !state.disabled, "state jump enabled");
    const {MachinePlayback} = await import("./playback/machine-line.js");
    const next = MachinePlayback.prototype.next, start = ply();
    let attempts = 0, release;
    MachinePlayback.prototype.next = async function (...args) {
      if (attempts++ === offset) await new Promise(resolve => { release = resolve; });
      return next.apply(this, args);
    };
    try {
      (autoplay ? play : state).click();
      await until(() => release, "held physical move " + (offset + 1));
      const pause = {disabled: play.disabled, text: play.textContent.trim()};
      if (keyboard) document.body.dispatchEvent(new KeyboardEvent("keydown", {key:" ", bubbles:true}));
      else play.click();
      release();
      await until(() => !picker.disabled && !step.disabled, "playback settled");
      const end = ply(), preview = el("next-move-message").textContent;
      const last = el("move-list").lastElementChild.textContent;
      const automatic = ["black-plays-automatically","white-plays-automatically"].map(key => el(key).checked);
      if (end > start) {
        el("undo").click();
        await until(() => ply() === end - 1 && !step.disabled, "undo interrupted move");
        step.click();
        await until(() => ply() === end && !step.disabled, "replay interrupted move");
      }
      return {id, offset, keyboard, autoplay, start, end, pause, automatic,
        replay: last === el("move-list").lastElementChild.textContent && preview === el("next-move-message").textContent};
    } finally {
      release?.();
      MachinePlayback.prototype.next = next;
    }
  };
  const presets = await evaluate(`(async () => {
    const picker = document.getElementById("machine-select"), deadline = performance.now() + 30000;
    while(!picker.options.length) {
      if(performance.now() > deadline) throw Error("The picker did not load");
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    return Array.from(picker.options, option => option.value);
  })()`);
  const records = [];
  for (const id of presets) {
    for (const [offset, keyboard, autoplay] of [[0,false,false],[3,true,false],[0,true,true],[3,false,true]]) {
      const record = await evaluate(`(${check.toString()})(${JSON.stringify(id)},${offset},${keyboard},${autoplay})`);
      records.push(record);
      console.log(JSON.stringify(record));
    }
  }
  for (const record of records) {
    assert.equal(record.pause.disabled, false, record.id);
    assert.match(record.pause.text, /Pause/);
    assert.equal(record.end, record.start + record.offset + 1, record.id);
    assert.deepEqual(record.automatic, [false,false]);
    assert.equal(record.replay, true, record.id);
  }
}, {built: process.argv.includes("--built")});
