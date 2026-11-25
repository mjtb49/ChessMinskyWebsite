import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {access, mkdir, mkdtemp, readFile, rm} from "node:fs/promises";
import path from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {fileURLToPath} from "node:url";
import {createPreviewServer} from "./serve.js";

async function browserPath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const candidates = process.platform === "win32"
    ? [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA]
      .filter(Boolean).flatMap(dir => ["Google/Chrome/Application/chrome.exe", "Microsoft/Edge/Application/msedge.exe"].map(file => path.join(dir, file)))
    : ["/usr/bin/chromium", "/usr/bin/google-chrome", "/usr/bin/chromium-browser", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"];
  for (const file of candidates) {
    try { await access(file); return file; } catch {}
  }
  throw new Error("Set CHROME_PATH to an installed Chromium browser.");
}

// A fresh browser profile keeps test approvals, saved machines and downloads
// separate from the user's work. The preview server serves the real dist/.
export async function withBrowser(run) {
  if (typeof WebSocket !== "function") throw new Error("The browser check requires Node 22 or newer.");
  const executable = await browserPath();
  const scratch = fileURLToPath(new URL("../.tmp", import.meta.url));
  await mkdir(scratch,{recursive:true});
  const profile = await mkdtemp(path.join(scratch, "minsky-gui-"));
  const server = createPreviewServer();
  let chrome, socket, exit;
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    chrome = spawn(executable, ["--headless=new", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--disable-default-apps", "--disable-component-update",
      "--disable-sync", "--remote-debugging-port=0", "--remote-debugging-address=127.0.0.1", "--window-size=1280,800",
      "--user-data-dir=" + profile, "about:blank"], {windowsHide:true, stdio:"ignore"});
    let launchError;
    chrome.on("error", error => { launchError = error; });
    exit = new Promise(resolve => chrome.once("close", resolve));
    let port;
    for (let i=0; i<150 && !port; i++) {
      if (launchError || chrome.exitCode !== null) throw launchError ?? new Error("Browser exited during startup.");
      try { port = Number((await readFile(path.join(profile, "DevToolsActivePort"), "utf8")).split("\n")[0]); } catch {}
      if (!port) await delay(100);
    }
    if (!port) throw new Error("Browser did not start its debugging session.");
    const tabs = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
    socket = new WebSocket(tabs.find(tab => tab.type === "page").webSocketDebuggerUrl);
    await once(socket, "open");
    const requests=new Map(), errors=[];
    let sequence=0;
    socket.addEventListener("message", ({data}) => {
      const event=JSON.parse(data), pending=requests.get(event.id);
      if (pending) {
        requests.delete(event.id); clearTimeout(pending.timer);
        if (event.error) pending.reject(new Error(event.error.message));
        else pending.resolve(event.result);
      }
      if (event.method==="Runtime.exceptionThrown") {
        const detail=event.params.exceptionDetails;
        errors.push(detail.exception?.description ?? detail.text);
      }
      if (event.method==="Network.responseReceived") {
        const {status,url}=event.params.response;
        if (url.startsWith(origin+"/") && status>=400) errors.push(status+" "+url);
      }
    });
    function call(method, params={}) {
      return new Promise((resolve,reject) => {
        const id=++sequence;
        const timer=setTimeout(()=>{requests.delete(id);reject(new Error("Timed out waiting for "+method));},60000);
        requests.set(id,{resolve,reject,timer});
        socket.send(JSON.stringify({id,method,params}));
      });
    }
    async function evaluate(expression) {
      const result=await call("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true});
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    }
    async function open(page) {
      await call("Page.navigate",{url:origin+"/"+page});
    }
    await call("Runtime.enable"); await call("Page.enable"); await call("Network.enable");
    await call("Browser.setDownloadBehavior",{behavior:"allow",downloadPath:profile});
    await run({call,evaluate,open,origin,profile,errors});
    assert.deepEqual(errors,[], "Browser errors or missing resources");
  } finally {
    if (socket?.readyState===WebSocket.OPEN) {
      socket.send(JSON.stringify({id:0,method:"Browser.close"}));
      socket.close();
    }
    if (chrome && chrome.exitCode===null) {
      const timer=setTimeout(()=>chrome.kill(),2500);
      try { await exit; } finally { clearTimeout(timer); }
    }
    server.close();
    if (path.dirname(profile)===scratch && path.basename(profile).startsWith("minsky-gui-")) {
      await rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:150});
    }
  }
}

// Runs in the loaded document. Each pair must change the actual board or control
// state and then restore it. Undo in the sandbox retains the replayable turn.
async function exerciseControls(page, forward, backward, state) {
  const el=id=>document.getElementById(id);
  async function wait(condition) {
    const start=performance.now();
    while (!condition()) {
      if (performance.now()-start>25000) throw new Error("Control timed out on "+page+" ("+forward+", "+backward+")");
      await new Promise(resolve=>setTimeout(resolve,35));
    }
  }
  const value=()=>{
    const node=el(state);
    return node.getAttribute("aria-pressed")??node.value??node.textContent;
  };
  await wait(()=>el(forward) && !el(forward).disabled && el(state) && document.querySelector("canvas")?.clientWidth>0
    && (page!=="white-deviation-review.html" || el("review-case")?.options.length>0));
  const before=value();
  el(forward).click();await wait(()=>value()!==before && !el(backward).disabled);
  el(backward).click();
  await wait(()=>value()===before || (page==="black-deviation-sandbox.html" && value().startsWith("0 / ")));
  const ids=[...document.querySelectorAll("[id]")].map(node=>node.id);
  return ids.filter((id,index)=>ids.indexOf(id)!==index);
}

async function exerciseMarchCollection(kind){
  const el=id=>document.getElementById(id);
  const select=(id,value)=>{const field=el(id);field.value=value;field.dispatchEvent(new Event("change"));};
  async function wait(check){
    const start=performance.now();
    while(!check()){
      if(performance.now()-start>45000)throw Error(kind+" timed out: "+el("status").textContent);
      await new Promise(resolve=>setTimeout(resolve,50));
    }
  }
  select("collection",kind);
  if(kind==="sacrifices"){
    await wait(()=>el("game").options.length===11&&!el("end").disabled);
    for(const [id,goal] of [["small-black-pawn-recapture","Bishop-lock pawn captured"],["jz-bypass-exit-capture","White captured the king"]]){
      select("game",id);
      await wait(()=>!el("end").disabled&&el("role").textContent==="Register sacrifice");
      el("next").click();
      if(!el("moves").selectedOptions[0].text.includes("×"))throw Error("The register was not recaptured in "+id);
      el("end").click();
      if(el("outcome").textContent!==goal)throw Error("Unexpected physical ending in "+id);
    }
    return true;
  }
  if(kind==="exits"||kind==="outside"){
    await wait(()=>el("game-label").textContent==="Released component"&&el("trial").options.length>0&&!el("end").disabled);
    el("end").click();
    return /queen|departure/i.test(el("outcome").textContent)&&el("progress").textContent.split(" / ").every(x=>Number(x)>1);
  }
  if(kind==="raids"){
    await wait(()=>Array.from(el("game").options).some(o=>o.value.endsWith("-corner-raid"))&&!el("end").disabled);
    el("end").click();
    return el("outcome").textContent==="White captured the king";
  }
  if(kind==="clock"){
    await wait(()=>el("trial").options.length>50&&!el("end").disabled);
    if(el("role").textContent!=="Clock pawn recapture")return false;
    el("next-challenge").click();
    if(el("role").textContent!=="Clock pawn recapture")return false;
    el("end").click();
    if(el("outcome").textContent!=="White captured the king")return false;
    select("trial",el("trial").options[1].value);
    await wait(()=>el("outcome").textContent==="Ready to play local reply");
    el("run-trial").click();
    await wait(()=>!el("end").disabled&&el("role").textContent==="Local clock reply");
    el("end").click();if(el("outcome").textContent!=="White captured the king")return false;
    select("game","halt-clock-wait");
    const variation=()=>Array.from(el("trial").options).find(o=>o.text==="Variation 3");
    await wait(()=>variation()&&!el("end").disabled);select("trial",variation().value);
    await wait(()=>el("outcome").textContent==="Ready to play local variation");
    el("run-trial").click();await wait(()=>!el("end").disabled&&el("outcome").textContent==="White captured the king");
    el("end").click();return el("slider").value===el("slider").max;
  }
  if(kind==="rook"){
    const id="four-state-machine-ply-153-rook-patrol";
    await wait(()=>Array.from(el("game").options).some(o=>o.value===id));
    select("game",id);
    const choice=()=>Array.from(el("trial").options).find(o=>o.text.startsWith("Ply 218")&&o.text.includes("rook"));
    await wait(()=>choice()&&!el("end").disabled&&el("role").textContent==="Crossing rook");
    select("trial",choice().value);
    await wait(()=>el("outcome").textContent==="Ready to play local reply");
    if(!Array.from(el("second-reply").options).some(o=>o.text.includes("king shuttle")))return false;
    el("run-trial").click();
    await wait(()=>!el("end").disabled&&el("role").textContent==="Crossing rook");
    el("end").click();
    return el("outcome").textContent==="White captured the king"&&el("slider").value===el("slider").max;
  }
  if(kind==="four"){
    await wait(()=>Array.from(el("game").options).some(o=>o.value.includes("bishop_lock.txt")));
    select("game",Array.from(el("game").options).find(o=>o.value.includes("bishop_lock.txt")).value);
    await wait(()=>el("outcome").textContent==="pass-through");
    const passage=Array.from(el("trial").options).find(o=>o.text.includes("main-line passage"));
    if(!passage)throw Error("Missing physical passage for the selected bishop lock");
    select("trial",passage.value);await wait(()=>!el("end").disabled);
    if(!el("scope").textContent.includes("critical"))return false;
    select("game","four-state-machine/transitions/transition_entrance_r.txt@308,54/interior-1");
    const bishop=()=>Array.from(el("trial").options).find(o=>o.text.includes("Gate bishop threatens"));
    await wait(bishop);select("trial",bishop().value);
    await wait(()=>el("progress").textContent==="84 / 139");
    el("next").click();
    if(el("role").textContent!=="gate bishop capture")return false;
    el("end").click();
    if(el("progress").textContent!=="139 / 139"||el("outcome").textContent!=="White captured the king")return false;
    for(const [position,origin,ply] of [["four-state-machine","440,199",210],["four-state-machine-fifty","440,207",244]]){
      const crossing=Array.from(el("game").options).find(o=>o.value.startsWith(position+"/transitions/crossing.txt@"+origin+"/"));
      if(!crossing)throw Error("Missing reviewed crossing at "+origin);
      select("game",crossing.value);
      await wait(()=>el("progress").textContent.startsWith(ply+" / ")&&el("role").textContent==="Crossing rook");
      const total=el("slider").max;
      if(el("next-challenge").disabled)return false;
      el("next-challenge").click();
      if(el("role").textContent!=="Crossing rook"||el("progress").textContent===ply+" / "+total)return false;
      el("end").click();
      if(el("progress").textContent!==total+" / "+total||el("outcome").textContent!=="White captured the king")return false;
    }
    return true;
  }
  if(kind==="captures"||kind.endsWith("-captures")){
    const eligible=()=>Array.from(el("game").options).find(o=>/\([1-9]\d* tests\)$/.test(o.text));
    await wait(()=>!el("game").disabled&&eligible());
    select("game",kind==="captures"?"critical-crossing":eligible().value);
    await wait(()=>!el("run-trial").disabled&&el("trial").options.length>1);
    select("trial",el("trial").options[el("trial").options.length-1].value);
    await wait(()=>!el("run-trial").disabled&&!el("end").disabled);
    el("run-trial").click();
    return el("run-trial").disabled;
  }
  await wait(()=>!el("end").disabled&&el("deviation").disabled);
  el("next-challenge").click();
  if(!el("role").textContent.toLowerCase().includes("interception"))return false;
  select("game","stock-jzdec-from-start");
  await wait(()=>!el("end").disabled&&!el("deviation").disabled&&el("slider").max==="267");
  el("deviation").click();
  if(el("slider").value!=="14")return false;
  el("next-challenge").click();
  if(el("slider").value!=="188")return false;
  el("next").click();
  if(el("role").textContent==="Starting position")return false;
  el("end").click();
  return el("slider").value==="267"&&el("outcome").textContent==="Bishop-lock pawn captured";
}

async function exerciseMarchCamera({call,evaluate}){
  const state=()=>evaluate(`(()=>{
    const el=id=>document.getElementById(id),rect=el("board").getBoundingClientRect();
    const [x,y,minX,maxX,minY,maxY]=el("location").textContent.match(/-?\\d+/g).map(Number);
    return {x,y,cols:maxX-minX,rows:maxY-minY,left:rect.left,top:rect.top,width:rect.width,height:rect.height,ply:el("slider").value};
  })()`);
  const paint=()=>evaluate("new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))");
  const press=async key=>{
    const event={key,code:"Key"+key.toUpperCase()};
    await call("Input.dispatchKeyEvent",{type:"keyDown",...event});await call("Input.dispatchKeyEvent",{type:"keyUp",...event});await paint();
  };
  const start=await state();
  const cursor={x:start.left+.78*start.width,y:start.top+.24*start.height};
  await call("Input.dispatchMouseEvent",{type:"mousePressed",...cursor,button:"left",buttons:1,clickCount:1});
  await press("q");await press("q");
  const zoomed=await state();
  assert.ok(zoomed.cols<start.cols&&zoomed.rows<start.rows);
  assert.ok(Math.abs(start.x+.28*start.cols-zoomed.x-.28*zoomed.cols)<2);
  assert.ok(Math.abs(start.y+.26*start.rows-zoomed.y-.26*zoomed.rows)<2);
  await press("e");await press("e");
  await call("Input.dispatchMouseEvent",{type:"mouseReleased",...cursor,button:"left",buttons:0,clickCount:1});
  await press("w");await press("a");
  const panned=await state();
  assert.ok(panned.x<start.x&&panned.y>start.y);
  await press("s");await press("d");
  const returned=await state();
  assert.ok(Math.abs(returned.x-start.x)<=1&&Math.abs(returned.y-start.y)<=1);
  await press("f");
  const fitted=await state();assert.ok(fitted.cols>start.cols&&fitted.ply===start.ply);
}

export async function exerciseClockReplyLinks({open,evaluate}) {
  const page="victory-march-review.html?collection=clock&game=halt-clock-wait&run=1&ply=598&case=";
  for(const [choice,preset] of [["lowerShield-34-1",true],["596_28,50_32,46&second=32,46_33,47",false]]){
    await open(page+choice);
    const result=await evaluate(`(async()=>{
      const el=id=>document.getElementById(id),start=performance.now();
      while(el("slider")?.value!=="598"||el("outcome").textContent!=="White captured the king"){
        if(performance.now()-start>50000)throw Error(el("status")?.textContent||"Clock replay timed out");
        await new Promise(resolve=>setTimeout(resolve,50));
      }
      const first=el("trial").selectedOptions[0];
      const data={group:first.parentNode.label,secondVisible:!el("second-controls").hidden,second:el("second-reply").value,
        move:el("moves").selectedOptions[0]?.text,recapture:el("moves").options[599]?.text};
      el("end").click();return {...data,terminal:el("moves").selectedOptions[0]?.text};
    })()`);
    assert.equal(result.group,preset?"Two consecutive bishop moves":"Black move at ply 596");
    assert.ok(result.secondVisible);
    assert.equal(result.second,preset?"":"32,46_33,47");
    assert.match(result.move,/Black bishop \(32, 46\) × \(33, 47\)/);
    assert.match(result.recapture,/White .* × \(33, 47\)/);
    assert.match(result.terminal,/White .* × /);
  }
  const third="victory-march-review.html?collection=clock&game=halt-clock-wait&case=lowerShield-34-1&third=27,51_27,50";
  for(const run of [false,true]){
    await open(third+(run?"&run=1":""));
    const state=await evaluate(`(async()=>{
      const el=id=>document.getElementById(id),start=performance.now();
      const ready=async(ply,outcome)=>{
        while(el("slider")?.value!==ply||el("outcome").textContent!==outcome){
          if(performance.now()-start>50000)throw Error(el("status")?.textContent||"Third move timed out");
          await new Promise(resolve=>setTimeout(resolve,50));
        }
      };
      if(!${run}){
        await ready("599","Ready to play local reply");
        if(!el("moves").selectedOptions[0]?.text.includes("× (33, 47)"))throw Error("Missing White bishop recapture");
        el("run-trial").click();
      }
      await ready("600","White captured the king");
      const move=el("moves").selectedOptions[0].text;
      el("end").click();
      return {move,final:el("slider").value,options:el("second-reply").options.length,choice:el("second-reply").value};
    })()`);
    assert.match(state.move,/Black pawn \(27, 51\) → \(27, 50\)/);
    assert.equal(state.choice,"27,51_27,50");assert.equal(state.options,10);assert.equal(state.final,"613");
  }
}

export async function exerciseHaltChamberLink({open,evaluate}){
  await open("victory-march-review.html?collection=clock&game=halt-clock-wait&case=chamber-14&run=1");
  const result=await evaluate(`(async()=>{
    const el=id=>document.getElementById(id),start=performance.now();
    while(el("slider")?.value!=="608"||el("outcome").textContent!=="White captured the king"){
      if(performance.now()-start>50000)throw Error(el("status")?.textContent||"HALT chamber replay timed out");
      await new Promise(r=>setTimeout(r,50));
    }
    const group=el("trial").selectedOptions[0].parentNode,first=el("moves").selectedOptions[0].text;
    el("end").click();return {group:group.label,choices:group.children.length,first,final:el("slider").value,
      terminal:el("moves").selectedOptions[0].text,extra:!el("second-controls").hidden};
  })()`);
  assert.equal(result.group,"HALT chamber");assert.equal(result.choices,14);assert.ok(!result.extra);
  assert.match(result.first,/Black rook \(25, 20\) → \(25, 19\)/);
  assert.equal(result.final,"615");assert.match(result.terminal,/White .* × /);
}

async function smoke({open,evaluate,call}) {
  const cases=[
    ["index.html","line-next","line-previous","move-count"],
    ["white-deviation-review.html","review-coordinates","review-coordinates","review-coordinates"],
    ["white-guardian-review.html","guardian-next","guardian-previous","guardian-actor"],
    ["black-deviation-review.html","deviation-record-next","deviation-record-back","deviation-case"],
    ["black-deviation-sandbox.html","sandbox-pass","sandbox-undo","sandbox-history-count"],
    ["victory-march-review.html","next","previous","slider"],
  ];
  for (const [page,forward,back,state] of cases) {
    await open(page);
    const args=[page,forward,back,state].map(value=>JSON.stringify(value)).join(",");
    const result=await evaluate(`(${exerciseControls})(${args})`);
    assert.deepEqual(result,[],page+" has duplicate element IDs");
    if(page==="white-deviation-review.html"){
      await evaluate(`(async()=>{
        const el=id=>document.getElementById(id),summary=el("review-example-progress");
        for(const [button,count] of [["review-reject",1],["review-pending",0]]){
          const end=performance.now()+20000;
          while(el(button).disabled){
            if(performance.now()>end)throw Error("Example editor did not become ready");
            await new Promise(resolve=>setTimeout(resolve,50));
          }
          el("review-notes").value="Browser check of a local correction";
          el("review-notes").dispatchEvent(new Event("input"));
          el(button).click();
          while(!summary.textContent.startsWith(count+" of ")||el(button).disabled){
            if(performance.now()>end)throw Error("Example correction count after "+button+": "+summary.textContent);
            await new Promise(resolve=>setTimeout(resolve,50));
          }
        }
      })()`);
    }
    if(page==="victory-march-review.html"){
      const wide=await evaluate('(()=>{const b=document.getElementById("board").getBoundingClientRect();return [b.width/innerWidth,b.height/innerHeight]})()');
      assert.ok(wide[0]>.7&&wide[1]>.8,"Desktop march replay board should fill its pane: "+wide);
      assert.ok(await evaluate(`(()=>{const toggle=document.getElementById("toggle-inspector"),ply=document.getElementById("slider").value;
        toggle.click();const full=document.getElementById("board").getBoundingClientRect().width>innerWidth*.98;
        toggle.click();return full&&toggle.getAttribute("aria-expanded")==="true"&&document.getElementById("slider").value===ply;})()`));
      await exerciseMarchCamera({call,evaluate});
    }
    for (const [width,height] of [[390,844],[667,375]]) {
      await call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
      const layout=await evaluate(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
        const rect=document.querySelector("canvas").getBoundingClientRect();
        resolve({width:rect.width,height:rect.height,page:document.documentElement.scrollWidth});
      })))`);
      assert.ok(layout.width>=width/2 && layout.height>=height/3,page+" board at "+width+" x "+height+": "+JSON.stringify(layout));
      assert.ok(layout.page<=width+1,page+" overflows the mobile viewport");
      if(page==="victory-march-review.html")assert.ok(layout.height>=height*(height>width?.59:.65), "March board height at "+width+" x "+height+": "+layout.height);
    }
    await call("Emulation.clearDeviceMetricsOverride");
    console.log("Passed "+page);
  }
  for(const collection of ["four","clock","rook","gate","raids","sacrifices","exits","outside","captures","raid-captures","four-captures","gate-captures","sacrifice-captures"]){
    assert.ok(await evaluate(`(${exerciseMarchCollection})(${JSON.stringify(collection)})`),"March reviewer collection "+collection);
    if(collection==="captures"||collection.endsWith("-captures")){
      const started=Date.now();
      for(;;){
        const progress=await evaluate(`(()=>{
          const el=id=>document.getElementById(id);
          return {ready:!el("end").disabled&&el("scope").textContent.includes("teleport"),role:el("role").textContent,
            running:el("run-trial").disabled||el("status").textContent.includes("Checking"),status:el("status").textContent}
        })()`);
        if(progress.ready){assert.match(progress.role,/simulated/i);break;}
        assert.ok(progress.running&&Date.now()-started<180000,collection+": "+progress.status);
        await delay(250);
      }
    }
    console.log("Passed march collection "+collection);
  }
  await open("victory-march-review.html?collection=clock&game=halt-clock-505-register&case=seed-1&run=1&ply=542");
  assert.ok(await evaluate(`(async()=>{
    const el=id=>document.getElementById(id),start=performance.now();
    while(el("slider").value!=="542"||el("end").disabled||el("outcome").textContent!=="White captured the king"){
      if(performance.now()-start>45000)return false;
      await new Promise(resolve=>setTimeout(resolve,40));
    }
    return el("trial").selectedOptions[0]?.text==="Variation 1"&&
      !performance.getEntriesByType("resource").some(r=>r.name.endsWith("/victory-march-games.json"));
  })()`),"A shared clock-variation URL must restore the computed game and requested ply.");
  await exerciseClockReplyLinks({open,evaluate});
  await exerciseHaltChamberLink({open,evaluate});
  await open("victory-march-review.html?collection=gate&game=stock-jzdec-from-start&ply=188");
  const atGate=await evaluate(`(async()=>{
    const start=performance.now();
    while(document.getElementById("slider")?.value!=="188"){
      if(performance.now()-start>30000)return false;
      await new Promise(resolve=>setTimeout(resolve,40));
    }
    return document.getElementById("role").textContent.includes("interception")&&
      !performance.getEntriesByType("resource").some(r=>r.name.endsWith("/victory-march-games.json"));
  })()`);
  assert.ok(atGate,"A direct gate link should load its own board and open at the requested interception.");
  const transport=await evaluate(`(()=>{
    const el=id=>document.getElementById(id),ply=()=>Number(el("slider").value);
    const select=(id,value,type="change")=>{el(id).value=value;el(id).dispatchEvent(new Event(type));};
    el("release").click();const first=ply();
    el("next-activation").click();const second=ply();
    if(!(second>first))return false;
    select("moves","187");if(ply()!==187)return false;
    select("slider","188","input");if(el("moves").value!=="188")return false;
    el("play").click();if(ply()!==189||el("play").textContent!=="Pause")return false;
    el("play").click();if(ply()!==189||el("play").textContent!=="Play")return false;
    for(const mode of ["from","white","halt","to"])select("focus",mode);
    for(const control of ["smaller","larger","fit"])el(control).click();
    return ply()===189&&!el("next").disabled&&new URL(location.href).searchParams.get("ply")==="189";
  })()`);
  assert.ok(transport,"Replay jumps, dropdowns, slider, playback and camera controls should preserve the selected game.");
  const four=JSON.parse(await readFile(new URL("../dist/data/march-four-interiors.json",import.meta.url),"utf8"));
  const file=fileURLToPath(new URL("../audit-results/victory-march/four-interiors-"+four.runtime.fullEvidenceSha256+".json",import.meta.url));
  const pocket="four-state-machine/state_caps/jzdec_state_top.txt@308,-17/interior-6";
  await open("victory-march-review.html?collection=four&game="+pocket+"&case=four-state-machine-ply-1-register&ply=51");
  assert.ok(await evaluate(`(async()=>{
    const start=performance.now(),el=id=>document.getElementById(id);
    while(el("slider")?.value!=="51"||el("end").disabled){if(performance.now()-start>45000)return false;await new Promise(r=>setTimeout(r,40));}
    return el("outcome").textContent==="White captured the king"&&el("trial").selectedOptions[0]?.text.includes("Play full game");
  })()`),"A fresh checkout must play the additional register game at its saved ply.");
  if(await access(file).then(()=>true,error=>{if(error.code==="ENOENT")return false;throw error;})){
    assert.ok(await evaluate('(()=>{const panel=document.getElementById("archive-controls");panel.querySelector("summary").click();return panel.open;})()'));
    const {root}=await call("DOM.getDocument"),{nodeId}=await call("DOM.querySelector",{nodeId:root.nodeId,selector:"#four-archive"});
    await call("DOM.setFileInputFiles",{nodeId,files:[file]});
    assert.ok(await evaluate(`(async()=>{
      const start=performance.now(),el=id=>document.getElementById(id);
      while(el("slider").value!=="51"||el("end").disabled||!el("archive-status").textContent.includes("361")){
        if(performance.now()-start>30000)return false;await new Promise(r=>setTimeout(r,40));
      }
      return el("outcome").textContent==="White captured the king"&&el("archive-status").textContent.includes("361")&&
        new URL(location.href).searchParams.get("case")==="four-state-machine-ply-1-register";
    })()`),"The full archive should restore the additional physical register game at its saved ply.");
  }
  const clockPocket="four-state-machine-fifty/transitions/diagonal_turn_r.txt@285,272/interior-1";
  await open("victory-march-review.html?collection=four&game="+clockPocket+"&case=four-state-machine-fifty-ply-391-recorded&ply=471");
  assert.ok(await evaluate(`(async()=>{
    const start=performance.now(),el=id=>document.getElementById(id);
    while(el("slider")?.value!=="471"||el("end").disabled){if(performance.now()-start>55000)return false;await new Promise(r=>setTimeout(r,40));}
    if(el("slider").max!=="595"||!el("trial").selectedOptions[0]?.text.includes("Recorded continuation"))return false;
    const current=Array.from(el("trial").options).find(o=>o.text.includes("ply 392")&&o.text.includes("Play full game"));
    if(!current)return false;
    el("trial").value=current.value;el("trial").dispatchEvent(new Event("change"));
    while(el("slider").max!=="569"||el("end").disabled){if(performance.now()-start>55000)return false;await new Promise(r=>setTimeout(r,40));}
    el("end").click();return el("outcome").textContent==="White captured the king";
  })()`),"The recorded and live continuations should each reach their own physical king capture.");
}

if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) await withBrowser(smoke);
