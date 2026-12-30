import assert from "node:assert/strict";
import {withBrowser} from "./check-browser-guis.js";

await withBrowser(async ({open,evaluate,call})=>{
  await call("Emulation.setCPUThrottlingRate",{rate:4});
  await call("Emulation.setFocusEmulationEnabled",{enabled:true});
  if(process.argv.includes("--slow-network"))await call("Network.emulateNetworkConditions",{
    offline:false,latency:120,downloadThroughput:512000,uploadThroughput:256000,
  });
  await open("");
  const result=await evaluate(`(async()=>{
    const el=id=>document.getElementById(id);
    async function until(test,label){
      const end=performance.now()+20000;
      while(!test()){
        if(performance.now()>end)throw Error(label);
        await new Promise(resolve=>setTimeout(resolve,10));
      }
    }
    const picker=el("machine-select"),next=el("line-next"),dialog=el("position-editor");
    const status=()=>el("status").querySelector("em").textContent;
    const select=id=>{picker.value=id;picker.dispatchEvent(new Event("change"));};
    const ready=id=>until(()=>picker.value===id && !next.disabled && !picker.disabled,"Expected first move for "+id);
    await ready("four-state-machine-fifty");
    const events=[];
    const coldEditor=performance.getEntriesByType("resource").some(r=>r.name.includes("position-editor"));
    const coldForm=Boolean(el("editor-name"));
    const previewButtonSize=()=>getComputedStyle(el("strategy-preview-close")).fontSize;
    const coldPreviewButtonSize=previewButtonSize();
    const nativeFetch=window.fetch;
    let formRequests=0,releaseForm;
    window.fetch=async (input,options)=>{
      if(String(input).endsWith("position-editor-form.html")){
        if(++formRequests===1)throw Error("Unavailable editor form");
        await new Promise(resolve=>releaseForm=resolve);
      }
      return nativeFetch(input,options);
    };
    el("create-position").click();
    await until(()=>el("status").textContent.includes("Unavailable editor form"),"Editor failure was not displayed");
    const failedClosed=!dialog.open && !document.querySelector('link[href*="position-editor.css"]');
    el("duplicate-position").click();
    await until(()=>releaseForm,"Retry did not request the editor form");
    select("game-simulator");
    await ready("game-simulator");
    releaseForm();
    await until(()=>el("editor-name"),"Editor form was not installed");
    await new Promise(resolve=>setTimeout(resolve,20));
    const obsoleteEditor=dialog.open;
    window.fetch=nativeFetch;
    if(obsoleteEditor)el("editor-cancel").click();
    el("duplicate-position").click();
    await until(()=>dialog.open,"Editor did not open for the replacement");
    events.push({stage:"copy then replace",coldEditor,coldForm,failedClosed,formRequests,obsoleteEditor,
      editorName:el("editor-name").value,coldPreviewButtonSize,openedPreviewButtonSize:previewButtonSize()});
    const startSelect=el("editor-start"),startId=startSelect.value;
    const states=[...el("editor-states").children];
    const renamed=states.find(row=>row.querySelector("input").value===startSelect.selectedOptions[0].text);
    const selectors=[startSelect,...states.flatMap(row=>[...row.querySelectorAll(".editor-state-arguments select[required]")])
      .filter(select=>select.options[0]?.value==="")];
    const destinations=selectors.map(select=>select.value);
    const retained=selectors.map(select=>select.selectedOptions[0]);
    const name=renamed.querySelector("input");
    name.value="Renamed starting state";name.dispatchEvent(new Event("input",{bubbles:true}));
    if(selectors.some((select,i)=>select.value!==destinations[i] || select.selectedOptions[0]!==retained[i] ||
      (select.value===startId && select.selectedOptions[0].text!==name.value)))
      throw Error("Renaming rebuilt a destination or lost its current selection");
    startSelect.focus();
    if(startSelect.options.length!==states.length+1)throw Error("Focusing a destination must offer the whole program: "+
      startSelect.options.length+" options for "+states.length+" states, focus on "+document.activeElement?.id);
    name.focus();
    renamed.querySelector(".editor-state-controls button").click();
    if(selectors.some((select,i)=>select.isConnected && select.value!==(destinations[i]===startId?"":destinations[i])))
      throw Error("Removing a state must clear its incoming links and preserve the others");
    el("editor-cancel").click();

    // Hold an obsolete manifest even after its fetch signal has been
    // aborted. A late rejection must not change the new machine's status.
    let release,held,signal;
    window.fetch=async (input,options)=>{
      if(String(input).includes("/universal/")&&!held){
        held=true;signal=options?.signal;
        await new Promise(resolve=>release=resolve);
        throw new DOMException("Superseded manifest","AbortError");
      }
      return nativeFetch(input,options);
    };
    select("universal");
    await until(()=>held,"Universal manifest was not requested");
    const canSwitch=!picker.disabled;
    select("small-white-io");
    await ready("small-white-io");
    const before=status();
    release();
    await new Promise(resolve=>setTimeout(resolve,40));
    events.push({stage:"replace while fetching",canSwitch,aborted:signal?.aborted,before,after:status()});
    window.fetch=nativeFetch;

    // Interrupt a second request after its manifest and region have loaded.
    const {MachinePlayback}=await import("./playback/machine-line.js");
    const attach=MachinePlayback.attach;
    let resume,finished=false;
    MachinePlayback.attach=async function(game,options){
      if(game.store.manifest.id==="game-simulator"){
        await new Promise(resolve=>resume=resolve);
        try{return await attach.call(this,game,options);}finally{finished=true;}
      }
      return attach.call(this,game,options);
    };
    select("game-simulator");
    await until(()=>resume,"Simulator did not reach playback attachment");
    const switchWhileAttaching=!picker.disabled;
    // The replacement fails before its own board exists. The last fully
    // playable machine must retain its playback and input.
    window.fetch=(input,options)=>String(input).includes("/universal/")?
      Promise.reject(Error("Unavailable replacement")):nativeFetch(input,options);
    select("universal");
    await until(()=>status()==="Could not open that position","Replacement failure was not displayed");
    const restored=picker.value;
    const firstPreview=el("next-move-message").textContent;
    resume();await until(()=>finished,"Superseded attachment did not finish");
    events.push({stage:"replace during attachment",switchWhileAttaching,restored,firstPreview,preview:el("next-move-message").textContent});
    MachinePlayback.attach=attach;
    window.fetch=nativeFetch;
    if(restored!=="small-white-io")select("small-white-io");
    await ready("small-white-io");

    const count=el("white-iterations");
    for(const value of ["","0","7","3"]){count.value=value;count.dispatchEvent(new Event("input"));}
    el("white-submit-input").click();
    await until(()=>el("move-count").textContent==="1"&&!next.disabled,"WHITE submission did not finish");
    el("undo").click();
    await until(()=>el("move-count").textContent==="0"&&!next.disabled,"Undo did not restore WHITE prompt");
    count.value="2";count.dispatchEvent(new Event("input"));el("white-submit-input").click();
    await until(()=>el("move-count").textContent==="1"&&!next.disabled,"Second WHITE submission did not finish");
    events.push({stage:"input then Undo and replay",value:count.value,ply:el("move-count").textContent,machine:picker.value});
    select("small-black-io");await ready("small-black-io");
    if(el("animate-moves").checked)el("animate-moves").click();
    const ply=()=>Number(el("move-count").textContent);
    async function move(button){
      const before=ply();button.click();
      await until(()=>ply()===before+1 && !next.disabled,"Move did not finish at "+before);
    }
    while(el("line-input-controls").hidden && ply()<64)await move(next);
    if(el("line-input-controls").hidden)throw Error("BLACK prompt was not reached");
    const initial=ply(),input=el("line-input"),offset=el("input-square-offset");
    const legal=[...offset.options].filter(option=>!option.disabled);
    const landings=[];
    for(const [index,value] of ["117623871","0"].entries()){
      if(index){
        el("undo").click();
        await until(()=>ply()===initial && !el("line-input-controls").hidden && !next.disabled,"BLACK input was not restored");
      }
      for(const x of ["","0",value]){input.value=x;input.dispatchEvent(new Event("input"));}
      offset.value=legal.at(index?-1:0).value;offset.dispatchEvent(new Event("change"));
      await move(el("line-submit-input"));
      landings.push(el("move-list").lastElementChild.textContent);
    }
    events.push({stage:"BLACK input after Undo",initial,ply:ply(),landings});

    // Keep an old attack highlight pending as a slower board starts loading.
    // The old decoration must yield the network before the new board appears.
    const {SparseGame}=await import("./chess/game.js");
    const rays=SparseGame.prototype.slidingRayLimits;
    let pendingRay,releaseRay;
    const gate=new Promise(resolve=>releaseRay=resolve);
    SparseGame.prototype.slidingRayLimits=async function(from,piece,options){
      if(this.store.manifest.id==="four-state-machine" && options?.background && options.signal){
        pendingRay=options.signal;
        await gate;
      }
      return rays.call(this,from,piece,options);
    };
    select("four-state-machine");await ready("four-state-machine");
    await until(()=>pendingRay&&!pendingRay.aborted,"No pending landmark preview");
    select("game-simulator");
    events.push({stage:"retire landmark rays",aborted:pendingRay.aborted});
    SparseGame.prototype.slidingRayLimits=rays;
    releaseRay();
    await ready("game-simulator");
    return events;
  })()`);
  console.log((await call("Browser.getVersion")).product,JSON.stringify(result));
  const editor=result[0];
  assert.equal(editor.coldEditor,false);
  assert.equal(editor.coldForm,false);
  assert.equal(editor.failedClosed,true);
  assert.equal(editor.formRequests,2);
  assert.equal(editor.obsoleteEditor,false);
  assert.equal(editor.editorName,"Halting Game Simulator (copy)");
  assert.equal(editor.coldPreviewButtonSize,editor.openedPreviewButtonSize);
  assert.equal(result[1].canSwitch,true);
  assert.equal(result[1].aborted,true);
  assert.equal(result[1].after,result[1].before);
  assert.equal(result[2].switchWhileAttaching,true);
  assert.equal(result[2].restored,"small-white-io");
  assert.equal(result[2].preview,result[2].firstPreview);
  assert.deepEqual(result[3],{stage:"input then Undo and replay",value:"2",ply:"1",machine:"small-white-io"});
  assert.equal(result[4].ply,result[4].initial+1);
  assert.notEqual(result[4].landings[0],result[4].landings[1]);
  assert.equal(result[5].aborted,true,"Obsolete ray requests survived the next selection");
  await open("victory-march-review.html?collection=gate&game=stock-jzdec-from-start&ply=188");
  const review=await evaluate(`(async()=>{
    const el=id=>document.getElementById(id);
    async function until(test){
      const end=performance.now()+40000;
      while(!test()){
        if(performance.now()>end)throw Error(el("status").textContent);
        await new Promise(resolve=>setTimeout(resolve,20));
      }
    }
    await until(()=>!el("end").disabled && el("slider").value==="188");
    const live=el("collection"),pending=[],completed=[];
    const json=window.fetch;
    window.fetch=async (input,options)=>{
      if(String(input).endsWith(".json") && !String(input).includes("/gate-")){
        const url=String(input);await new Promise(resolve=>pending.push(resolve));
        try{return await json(input,options);}finally{completed.push(url);}
      }
      return json(input,options);
    };
    const select=value=>{live.value=value;live.dispatchEvent(new Event("change"));};
    el("play").click();
    const kinds=Array.from(live.options,o=>o.value);
    for(const kind of kinds)select(kind);
    select("gate");
    await until(()=>!el("end").disabled && live.value==="gate");
    el("end").click();
    const endpoint=el("progress").textContent,expectedGame=el("game").value;
    await until(()=>pending.length>0);
    // Future dependencies, including those of obsolete requests, can finish.
    window.fetch=json;
    for(const resolve of pending.reverse())resolve();
    await until(()=>completed.length===pending.length);
    await new Promise(resolve=>setTimeout(resolve,600));
    if(el("progress").textContent!==endpoint || el("game").value!==expectedGame ||
      live.value!=="gate" || el("play").textContent!=="Play" || !el("next").disabled)
      throw Error("A retired review replaced the selected endpoint");
    el("previous").click();
    return {collections:kinds.length,delayed:pending.length,endpoint,previous:el("progress").textContent,
      savedPly:new URL(location.href).searchParams.get("ply")};
  })()`);
  assert.ok(review.collections>=13 && review.delayed>0);
  assert.equal(Number(review.savedPly),Number(review.endpoint.split(" / ")[0])-1);
  console.log("Review switches",JSON.stringify(review));
},{built:process.argv.includes("--built")});
