import assert from "node:assert/strict";
import {withBrowser} from "./check-browser-guis.js";

await withBrowser(async ({open,evaluate,call}) => {
  await open("");
  console.log((await call("Browser.getVersion")).product);
  const collect = async id => {
    const el = key => document.getElementById(key);
    const picker = el("machine-select"), next = el("line-next"), state = el("state-next");
    const until = async (test,label) => {
      const end = performance.now() + 40000;
      while (!test()) {
        if (performance.now() > end) throw Error(id + " " + label + ": " + el("main-line-status").textContent);
        await new Promise(resolve => setTimeout(resolve,5));
      }
    };
    const ply = () => Number(el("move-count").textContent);
    const prompt = () => !el("white-submit-input").hidden ? "W" : !el("line-input-controls").hidden ? "B" : null;
    const signature = () => [ply(),el("abstract-state").textContent,el("next-move-message").textContent,prompt(),
      ...[...el("move-list").children].map(li=>li.textContent)];
    picker.value = id; picker.dispatchEvent(new Event("change"));
    await until(()=>ply()===0 && picker.value===id && !next.disabled && !picker.disabled,"load");
    if(el("animate-moves").checked) el("animate-moves").click();
    const entries=[],inputs=[],replays=[],positions=[];
    let rows=0,updates=0;
    const observer = new MutationObserver(records=>{
      for (const r of records) {
        if(r.target===el("move-count")) updates++;
        if(r.target===el("move-list"))rows+=r.addedNodes.length;
      }
    });
    observer.observe(el("move-count"),{childList:true});
    observer.observe(el("move-list"),{childList:true});
    const submit = async side => {
      const field = el(side==="W"?"white-iterations":"line-input");
      field.value=side==="W"?"2":"117623871";
      field.dispatchEvent(new Event("input"));
      await until(()=>!next.disabled,"input ready");
      const old=ply();
      next.click();
      await until(()=>!next.disabled && (ply()>old || prompt()!==side),"input commit");
      inputs.push([side,old,ply()]);
      positions.push(signature());
    };
    const jump = async () => {
      const old=ply(),start=performance.now();
      await until(()=>!state.disabled,"state jump enabled");
      let last=start,longest=0;
      const sample=()=>{
        const now=performance.now();
        longest=Math.max(longest,now-last);
        last=now;
      };
      const interval=setInterval(sample,10);
      try{
        state.click();
        await until(()=>ply()>old && !picker.disabled && !el("state-previous").disabled,"state jump completed");
      }finally{clearInterval(interval);sample();}
      entries.push({old,ply:ply(),ms:Math.round((last-start)*10)/10,longestTaskGap:Math.round(longest*10)/10,
        readout:el("abstract-state").textContent,prompt:prompt()});
      positions.push(signature());
    };
    try {
      for(let j=0;j<3;j++){
        if(prompt()) await submit(prompt());
        await jump();
        const after=signature(), record=entries.at(-1);
        if (record.prompt==="B") continue;
        // A terminal outcome also has a history and can be revisited.
        el("state-previous").click();
        await until(()=>ply()<after[0] && !picker.disabled && !next.disabled,"rewind");
        const previous=ply();
        positions.push(signature());
        while(ply()<after[0]){
          if(prompt())await submit(prompt());
          if(ply()<after[0])await jump();
        }
        const repeated=signature();
        if(JSON.stringify(repeated)!==JSON.stringify(after)) throw Error(id+" replay mismatch from "+previous+" to "+after[0]+", got "+repeated[0]);
        replays.push([previous,ply()]);
        if(next.disabled)break;
      }
    } finally {observer.disconnect();}
    const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(positions)));
    const trace=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
    return {id,entries,inputs,replays,updates,rows,trace};
  };
  const ids = await evaluate(`(async()=>{
    const deadline=performance.now()+40000;
    while(!document.querySelector("#machine-select")?.options.length || document.querySelector("#line-next").disabled){
      if(performance.now()>deadline)throw Error("The initial machine did not become playable.");
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    return Array.from(document.querySelector("#machine-select").options,o=>o.value);
  })()`);
  assert.ok(ids.length);
  for (const id of ids) {
    const record = await evaluate("("+collect.toString()+")("+JSON.stringify(id)+")");
    console.log(JSON.stringify(record));
    assert.ok(record.entries.length);
  }
}, {built: process.argv.includes("--built")});
