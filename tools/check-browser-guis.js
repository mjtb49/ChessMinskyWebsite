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

// Read the same square coordinates a player sees under the pointer. This
// checks the actual view and floating panels without exposing the camera.
async function cameraProbe(points) {
  const board=document.getElementById("board"), output=document.getElementById("coordinates");
  const square=async(x,y)=>{
    board.dispatchEvent(new PointerEvent("pointermove",{clientX:x,clientY:y}));
    await new Promise(requestAnimationFrame);
    return output.value.split(/,\s+/).map(n=>Number(n.replaceAll(",","")));
  };
  const [left,top]=await square(0,0);
  const [right,bottom]=await square(innerWidth-1,innerHeight-1);
  const center=await square(innerWidth/2,innerHeight/2);
  // Locate both boundaries of the square. Rounding the coordinates at
  // screen corners can shift a test click under a neighbouring phone panel.
  async function boundary(file,rank) {
    let x0=0,x1=innerWidth,y0=0,y1=innerHeight;
    while(x1-x0>1||y1-y0>1){
      const x=Math.floor((x0+x1)/2),y=Math.floor((y0+y1)/2);
      const [a,b]=await square(x,y);
      if(a<file)x0=x;else x1=x;
      if(b>rank)y0=y;else y1=y;
    }
    return [x1,y1];
  }
  const visible=[],cells=[];
  for(const [x,y] of points){
    if(x<left||x>right||y<bottom||y>top){visible.push(false);cells.push(null);continue;}
    const [x0,y0]=await boundary(x,y),[x1,y1]=await boundary(x+1,y-1);
    visible.push(document.elementFromPoint((x0+x1)/2,(y0+y1)/2)===board);
    cells.push([x0,y0,x1,y1]);
  }
  return {center,visible,cells,scale:(innerWidth-1)/(right-left)};
}

// Inspect the painted ray and destination. Exclude
// the ray itself from the destination sample so it cannot stand in for the
// yellow square. At the long register move only the clipped ray is sampled:
// White's subsequent capture preview also ends on that register's square.
async function inspectLastMoveFlash(cells,dx,dy) {
  const board=document.getElementById("board"),context=board.getContext("2d");
  const rect=board.getBoundingClientRect(),scale=board.width/rect.width;
  function ink([left,top,right,bottom],arrival) {
    const x0=Math.round((left-rect.left)*scale),y0=Math.round((top-rect.top)*scale);
    const width=Math.max(1,Math.round((right-left)*scale)),height=Math.max(1,Math.round((bottom-top)*scale));
    const {data}=context.getImageData(x0,y0,width,height);
    let count=0;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      if(arrival&&Math.abs((x+.5-width/2)*dy-(y+.5-height/2)*dx)<3*scale*Math.hypot(dx,dy))continue;
      const i=4*(y*width+x);
      if(Math.abs(data[i]-243)<9&&Math.abs(data[i+1]-201)<9&&Math.abs(data[i+2]-92)<9)count++;
    }
    return count;
  }
  const read=()=>cells.map((cell,i)=>ink(cell,i===1));
  document.getElementById("jump-last-move").click();
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const highlighted=read(),deadline=performance.now()+5000;
  let cleared=highlighted;
  while(performance.now()<deadline){
    await new Promise(resolve=>setTimeout(resolve,50));
    cleared=read();
    cleared.forEach((count,i)=>{highlighted[i]=Math.max(highlighted[i],count);});
    if(highlighted.every((n,i)=>n-cleared[i]>=4))break;
  }
  return {highlighted,cleared};
}

async function exerciseOffLineMoves({call,evaluate}) {
  const click=id=>evaluate(`document.getElementById(${JSON.stringify(id)}).click()`);
  const probe=(...points)=>evaluate(`(${cameraProbe})(${JSON.stringify(points)})`);
  async function wait(expression) {
    const end=Date.now()+20000;
    while(!await evaluate(expression)){
      assert.ok(Date.now()<end,"Main viewer timed out waiting for "+expression);
      await delay(40);
    }
  }
  const next=ply=>wait(`document.getElementById("move-count").textContent==="${ply}" && !document.getElementById("line-next").disabled`);
  async function checkFlash(squares,dx,dy){
    const {cells,visible}=await probe(...squares);
    assert.ok(visible.every(Boolean),"Move highlight samples must be visible");
    const {highlighted,cleared}=await evaluate(`(${inspectLastMoveFlash})(${JSON.stringify(cells)},${dx},${dy})`);
    assert.ok(highlighted.every((n,i)=>n>=cleared[i]+4),
      "Expected temporary yellow "+(squares.length===2?"ray and destination":"ray from the offscreen origin")+
      "; painted pixels "+highlighted+" during the highlight, "+cleared+" afterwards");
  }
  await evaluate(`(()=>{const field=document.getElementById("machine-select");field.value="four-state-machine";field.dispatchEvent(new Event("change"));})()`);
  await wait('document.getElementById("next-move-message").textContent.includes("(506, 87)") && !document.getElementById("line-next").disabled');
  assert.ok(await evaluate('document.getElementById("jump-last-move").disabled'));
  await click("animate-moves");
  await click("line-next");await next(1);
  await click("jump-last-move");
  assert.deepEqual((await probe([506,23])).visible,[true],"Jump to the first recorded move");
  await evaluate('document.querySelector(\'[data-landmark="3"]\').click()');
  const from=[-296,-2327];
  assert.deepEqual((await probe()).center,from);
  const center=await evaluate("({x:innerWidth/2,y:innerHeight/2})");
  async function clickBoard(point=center){
    await call("Input.dispatchMouseEvent",{type:"mousePressed",...point,button:"left",clickCount:1});
    await call("Input.dispatchMouseEvent",{type:"mouseReleased",...point,button:"left",clickCount:1});
  }
  await clickBoard();
  // Pan up the register queen's open file, well beyond the sprite-scale view.
  await evaluate(`(async()=>{for(let i=0;i<20;i++){
    document.dispatchEvent(new KeyboardEvent("keydown",{key:"w",code:"KeyW",bubbles:true}));
    await new Promise(requestAnimationFrame);
  }})()`);
  const to=(await probe()).center;
  assert.equal(to[0],from[0]);assert.ok(to[1]-from[1]>90);
  await clickBoard();await next(2);
  assert.equal(await evaluate('document.getElementById("line-follow").disabled'),false);
  // Re-enable follow from a different part of the machine.
  await click("line-follow");await evaluate('document.querySelector(\'[data-landmark="0"]\').click()');
  assert.deepEqual((await probe(to)).visible,[false]);
  await click("jump-last-move");
  assert.deepEqual((await probe(from,to)).visible,[false,true]);
  await checkFlash([[to[0],to[1]-2]],0,-1);
  assert.equal(await evaluate('document.getElementById("line-follow").checked'),false);
  await next(2);
  await evaluate('document.querySelector(\'[data-landmark="0"]\').click()');
  await click("line-follow");
  const long=await probe(from,to);
  assert.deepEqual(long.visible,[false,true]);assert.ok(long.scale>=8.9);
  const reply=await evaluate('document.getElementById("next-move-message").textContent');
  const squares=[...reply.matchAll(/\((-?\d+), (-?\d+)\)/g)].map(m=>[Number(m[1]),Number(m[2])]);
  assert.equal(squares.length,2,reply);
  await click("line-next");await next(3);
  const short=await probe(...squares);
  assert.deepEqual(short.visible,[true,true],reply);assert.ok(short.scale>=8.9);
  for(const [width,height] of [[390,844],[667,375]]){
    await call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
    await click("line-follow");await click("line-follow");
    const resized=await probe(...squares);
    assert.deepEqual(resized.visible,[true,true],reply+" at "+width+" × "+height);
    assert.ok(resized.scale>=8.8);
  }
  await call("Emulation.clearDeviceMetricsOverride");
  await click("line-previous");await next(2);
  await click("jump-last-move");
  assert.deepEqual((await probe(from,to)).visible,[false,true],"Undo restores the last move button’s target");

  await click("reset-game");await next(0);
  await click("line-next");await next(1);
  await click("line-next");await next(2);
  await click("jump-last-move");
  await checkFlash([[500,21],[502,19]],1,1);
  await evaluate('document.querySelector(\'[data-landmark="0"]\').click()');
  const queen=await probe();
  assert.deepEqual(queen.center,[506,23]);
  await clickBoard();await probe();
  // Stop after one file instead of reaching the mark, then let Black close the forward lock.
  await clickBoard({x:center.x-queen.scale,y:center.y});await next(3);
  await click("line-next");await next(4);
  const dummy=await evaluate('document.getElementById("next-move-message").textContent');
  assert.match(dummy,/White dummy move \(505, 23\) → \(492, 23\)/);
  await click("white-plays-automatically");await next(5);
  assert.equal(await evaluate('document.getElementById("turn-label").textContent'),"Black to move");
  await click("undo");await next(4);
  assert.equal(await evaluate('document.getElementById("next-move-message").textContent'),dummy);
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
    if(page==="index.html")await exerciseOffLineMoves({call,evaluate});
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
