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
// separate from the user's work. A project-site prefix catches accidental
// origin-relative asset URLs in documents, dynamic imports and workers.
export async function withBrowser(run, { built = false } = {}) {
  if (typeof WebSocket !== "function") throw new Error("The browser check requires Node 22 or newer.");
  const executable = await browserPath();
  const scratch = fileURLToPath(new URL("../../.tmp", import.meta.url));
  await mkdir(scratch,{recursive:true});
  const profile = await mkdtemp(path.join(scratch, "minsky-gui-"));
  const root = built ? fileURLToPath(new URL("../../build/", import.meta.url)) : undefined;
  const basePath = "/ChessMinskyWebsite/";
  const server = createPreviewServer(root, basePath);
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
    const requests=new Map(), parsedDocuments=new Set(), errors=[];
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
      if(event.method==="Page.lifecycleEvent" && event.params.name==="DOMContentLoaded")
        parsedDocuments.add(event.params.loaderId);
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
      const {loaderId,errorText}=await call("Page.navigate",{url:origin+basePath+page});
      if(errorText)throw new Error(`Cannot open ${page}: ${errorText}`);
      // Page.navigate can finish while the new document still has no controls.
      // A same-document navigation has no new loader and preserves the DOM.
      const deadline=Date.now()+60000;
      while(loaderId && !parsedDocuments.delete(loaderId)){
        if(Date.now()>=deadline)throw new Error(`Timed out waiting for the document at ${page}`);
        await delay(25);
      }
    }
    await call("Runtime.enable"); await call("Page.enable"); await call("Network.enable");
    await call("Page.setLifecycleEventsEnabled",{enabled:true});
    await call("Browser.setDownloadBehavior",{behavior:"allow",downloadPath:profile});
    await run({call,evaluate,open,origin,profile,errors,built});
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

// Exercise the deferred module through the toolbar. Read the canvas on
// either side of its fill to distinguish a painted overview from a loaded
// script or a frame that only displayed the background.
async function exerciseOverviewZoom() {
  const board=document.getElementById("board"),context=board.getContext("2d");
  const asset="/viewer/board-overview.js";
  const names="/construction/component-sources.js";
  const requests=(path=asset)=>performance.getEntriesByType("resource").filter(r=>new URL(r.name).pathname.endsWith(path)).length;
  const cold=requests(),coldNames=requests(names),original=context.fill;
  let changed=0;
  const pixels=()=>new Uint32Array(context.getImageData(0,0,board.width,board.height).data.buffer);
  context.fill=function(...args) {
    if (changed || !new Error().stack.includes(asset)) return original.apply(this,args);
    const before=pixels();
    const result=original.apply(this,args);
    const after=pixels();
    for (let i=0;i<before.length;i++) if (before[i]!==after[i]) changed++;
    return result;
  };
  try {
    for (let i=0;i<12 && !requests();i++) {
      document.getElementById("zoom-out").click();
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    }
    const deadline=performance.now()+20000;
    while ((!requests() || !changed) && performance.now()<deadline) await new Promise(resolve=>setTimeout(resolve,30));
    return {cold,coldNames,requests:requests(),nameRequests:requests(names),changed};
  } finally { context.fill=original; }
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

// Read both overlays in a single painted frame. Exclude the played ray
// from its destination sample, and sample the next ray near the cell center.
function moveHighlightPixels(cells,dx,dy) {
  const board=document.getElementById("board"),context=board.getContext("2d");
  const rect=board.getBoundingClientRect(),scale=board.width/rect.width;
  return cells.map(([left,top,right,bottom],index)=>{
    const x0=Math.round((left-rect.left)*scale),y0=Math.round((top-rect.top)*scale);
    const width=Math.max(1,Math.round((right-left)*scale)),height=Math.max(1,Math.round((bottom-top)*scale));
    const {data}=context.getImageData(x0,y0,width,height);
    let count=0;
    const color=index===2?[243,201,92]:[73,216,236];
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      if(index===1&&Math.abs((x+.5-width/2)*dy-(y+.5-height/2)*dx)<3*scale*Math.hypot(dx,dy))continue;
      if(index===2&&Math.abs(y+.5-height/2)>2*scale)continue;
      const i=4*(y*width+x);
      if(color.every((value,c)=>Math.abs(data[i+c]-value)<9))count++;
    }
    return count;
  });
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
  const moveSquares=message=>Array.from(message.matchAll(/\((-?\d+), (-?\d+)\)/g),m=>[Number(m[1]),Number(m[2])]);
  async function playVisibleMove(squares,ply){
    assert.ok(await evaluate('document.getElementById("line-follow").checked'));
    await evaluate('document.querySelector(\'[data-landmark="0"]\').click()');
    await probe();
    await click("zoom-out");
    const before=await probe(...squares);
    assert.deepEqual(before.visible,[true,true]);
    assert.ok(before.scale>=8.9);
    await click("line-next");await next(ply);
    assert.deepEqual(await probe(...squares),before,"Follow should preserve the screen coordinates of a visible move");
    return before;
  }
  async function playDummyFromOverview(control,ply){
    assert.ok(await evaluate('document.getElementById("line-follow").checked'));
    await click("fit");
    const overview=await probe();
    assert.ok(overview.scale<8,"Fit must put the dummy move below sprite scale");
    await click(control);
    await next(ply);
    assert.deepEqual(await probe(),overview,"A dummy move should preserve the displayed pan and zoom");
  }
  async function checkHistory(visible, scrollable) {
    const layout=await evaluate(`(()=>{
      const list=document.getElementById("move-list"), top=list.getBoundingClientRect().top+list.clientTop;
      const rows=Array.from(list.children,row=>row.getBoundingClientRect());
      return {
        height:list.clientHeight, row:rows[0].height, scrollable:list.scrollHeight>list.clientHeight,
        visible:rows.flatMap((row,i)=>row.top>=top-1 && row.bottom<=top+list.clientHeight+1?[i+1]:[]),
      };
    })()`);
    assert.ok(Math.abs(layout.height-4*layout.row)<=1,"History must reserve exactly four rows: "+JSON.stringify(layout));
    assert.equal(layout.scrollable,scrollable);
    assert.deepEqual(layout.visible,visible);
  }
  async function checkPanel() {
    const layout=await evaluate(`(()=>{
      const panel=document.querySelector(".side-panel"), rect=panel.getBoundingClientRect();
      const coversStatus=Array.from(document.querySelectorAll(".status-pill,.main-line-status")).some(status=>{
        const box=status.getBoundingClientRect();
        return rect.right>box.left && rect.left<box.right && rect.bottom>box.top && rect.top<box.bottom;
      });
      return {gap:innerHeight-rect.bottom, rem:parseFloat(getComputedStyle(document.documentElement).fontSize),
        wide:innerWidth>1100, overflowing:panel.scrollHeight>panel.clientHeight, coversStatus};
    })()`);
    assert.ok(layout.gap>0 && !layout.coversStatus,"The panel needs room above the edge and clear of status: "+JSON.stringify(layout));
    if(layout.wide && layout.overflowing) assert.ok(layout.gap<=2*layout.rem,"Use the available desktop height: "+JSON.stringify(layout));
  }
  async function checkFlash(squares,dx,dy){
    const home=await probe(),cells=[];
    let focused;
    for(const square of squares){
      await click("jump-last-move");
      focused=await probe(square);
      assert.ok(focused.scale!==home.scale||focused.center.join()!==home.center.join(),
        "This setup requires the camera to reframe the last move");
      assert.ok(focused.scale>=8.9,"The destination should be shown at sprite scale");
      assert.ok(focused.visible[0],"The sampled square "+square+" should be visible");
      cells.push(focused.cells[0]);
    }
    const sampleInk=()=>evaluate(`(${moveHighlightPixels})(${JSON.stringify(cells)},${dx},${dy})`);
    const ink=await sampleInk();
    assert.ok(ink.every(n=>n>=4),"Expected cyan played-move ink and any sampled yellow next ray; found "+ink);
    const end=Date.now()+6000;
    for(;;){
      const [ray,arrival,nextRay]=await sampleInk();
      if(ray<4&&arrival<4){
        if(squares.length===3) assert.ok(nextRay>=4,"The yellow preview should remain after the cyan flash expires");
        break;
      }
      assert.ok(Date.now()<end,"The cyan ray and arrival highlight did not expire");
      await delay(40);
    }
    assert.deepEqual(await probe(squares.at(-1)),focused,"Highlight expiry should preserve the framed camera");
  }
  const stateCard=()=>evaluate('[document.getElementById("abstract-state").textContent,document.getElementById("abstract-instruction").textContent]');
  const activeState=()=>evaluate('document.querySelector("#program-list .active b")?.textContent');
  assert.equal(await evaluate('document.getElementById("machine-select").value'), "four-state-machine-fifty");
  assert.deepEqual(await stateCard(),["Z3","JZDEC(R3, Z1, Z4)"]);
  assert.deepEqual(await evaluate('[...document.querySelectorAll("#abstract-registers small")].map(label=>label.textContent)'),["R1","R2","R3"]);
  await evaluate(`(()=>{const field=document.getElementById("machine-select");field.value="collatz-false";field.dispatchEvent(new Event("change"));})()`);
  await wait('document.querySelectorAll("#program-list button").length===18 && document.getElementById("abstract-state").textContent==="Z9"');
  assert.deepEqual(await stateCard(),["Z9","WHITE(Z17)"]);
  const collatzProgram=await evaluate('Object.fromEntries([...document.querySelectorAll("#program-list button")].map(b=>[b.firstElementChild.textContent,b.lastElementChild.textContent]))');
  assert.equal(collatzProgram["Z17:"],"JZDEC(R1, Z18, Z8)");
  assert.equal(collatzProgram["Z8:"],"INC(R3, Z17)");
  assert.equal(collatzProgram["Z18:"],"BLACK(Z3)");
  await evaluate(`(()=>{const field=document.getElementById("machine-select");field.value="four-state-machine";field.dispatchEvent(new Event("change"));})()`);
  await wait('document.getElementById("next-move-message").textContent.includes("(506, 87)") && !document.getElementById("line-next").disabled');
  const rows=await evaluate('[...document.querySelectorAll("#program-list button")].map(b=>[b.firstElementChild.textContent,b.lastElementChild.textContent])');
  assert.deepEqual(rows,[
    ["Z1:","HALT"],["Z2:","WHITE(Z3)"],
    ["Z3:","JZDEC(R3, Z1, Z4)"],["Z4:","BLACK(Z2)"],
  ]);
  assert.deepEqual(await stateCard(),["Z3",rows[2][1]]);
  await evaluate('document.querySelector("#program-list button").click()');
  assert.deepEqual((await probe()).center,[44,36],"The HALT row locates its physical state on the board");
  assert.equal(await activeState(),"Z3:","Locating a different state keeps the program pointer in place");
  await click("state-next");
  await wait('!document.getElementById("state-previous").disabled && !document.getElementById("line-next").disabled');
  assert.match((await stateCard())[0],/Z3 → Z4/);
  assert.equal(await activeState(),"Z4:");
  await click("line-next");
  await wait('document.getElementById("abstract-state").textContent==="Z4" && !document.getElementById("line-next").disabled');
  assert.deepEqual(await stateCard(),["Z4",rows[3][1]]);
  await click("reset-game");await next(0);
  assert.deepEqual(await stateCard(),["Z3",rows[2][1]]);
  assert.ok(await evaluate('document.getElementById("jump-last-move").disabled'));
  const historyControls=await evaluate(`[...document.querySelectorAll(".history-heading:has(#move-count),#jump-last-move,#undo,#reset-game,#move-list")].map(n=>{
    const {top,bottom}=n.getBoundingClientRect();return [n.id||"heading",top,bottom];
  })`);
  assert.deepEqual(historyControls.map(([name])=>name),["jump-last-move","undo","reset-game","heading","move-list"]);
  for(const [name,,bottom] of historyControls.slice(0,3))
    assert.ok(bottom<=historyControls[3][1],name+" should be above the Move history heading");
  assert.ok(historyControls[3][2]<=historyControls[4][1],"The move list should follow its heading");
  const checkEmptyHistory=async()=>assert.deepEqual(
    await evaluate('[...document.querySelectorAll("#move-list > li")].map(row=>row.textContent)'),
    ["No moves played yet."]);
  await checkEmptyHistory();
  await checkHistory([1],false); // The empty-state row occupies one of the four reserved slots.
  await checkPanel();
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
  await checkFlash([[to[0],to[1]-2],to],0,-1);
  assert.equal(await evaluate('document.getElementById("line-follow").checked'),false);
  await next(2);
  await click("line-follow");
  const long=await probe(from,to);
  assert.deepEqual(long.visible,[false,true]);assert.ok(long.scale>=8.9);
  const reply=await evaluate('document.getElementById("next-move-message").textContent');
  const squares=moveSquares(reply);
  assert.equal(squares.length,2,reply);
  await playVisibleMove(squares,3);
  const blackDummy=await evaluate('document.getElementById("next-move-message").textContent');
  assert.match(blackDummy,/Next: Black dummy move/);
  await playDummyFromOverview("line-next",4);
  await click("jump-last-move");
  const inspected=await probe(moveSquares(blackDummy)[1]);
  assert.ok(inspected.visible[0] && inspected.scale>=8.9,"Show last move can still locate a dummy move");
  await click("undo");await next(3);
  for(const [width,height] of [[1000,700],[390,844],[667,375]]){
    await call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
    await evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
    await checkHistory([1,2,3],false);
    await checkPanel();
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
  await checkEmptyHistory();
  await click("line-next");await next(1);
  await click("undo");await next(0);
  await checkEmptyHistory();
  await click("line-next");await next(1);
  // Jumping from the overview clears the old component frame before the bishop moves.
  await click("fit");await probe();
  await click("jump-last-move");await probe();
  const bishopEnds=[[498,23],[502,19]];
  const bishopView=await playVisibleMove(bishopEnds,2);
  await click("line-follow");await click("line-follow");
  assert.deepEqual(await probe(...bishopEnds),bishopView,"Enabling Follow should keep an already visible main-line move");
  await evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"f",code:"KeyF",bubbles:true}))');
  assert.ok((await probe()).scale<8,"Fit the machine before jumping to the played bishop move");
  await checkFlash([[500,21],[502,19],[500,23]],1,1);
  const framed=await probe(...bishopEnds);
  await evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"w",code:"KeyW",bubbles:true}))');
  const offset=await probe(...bishopEnds);
  assert.notDeepEqual(offset.cells,framed.cells,"The test pan should offset the bishop move");
  assert.deepEqual(offset.visible,[true,true]);
  assert.ok(offset.scale>=8.9);
  await click("jump-last-move");
  assert.deepEqual(await probe(...bishopEnds),offset,"Keep the player's pan and zoom when both endpoints are in view");
  const offsetInk=await evaluate(`(${moveHighlightPixels})(${JSON.stringify(offset.cells)},1,1)`);
  assert.ok(offsetInk[1]>=4,"The cyan arrival square should flash even when the camera stays in place");
  await evaluate('document.querySelector(\'[data-landmark="0"]\').click()');
  const queen=await probe();
  assert.deepEqual(queen.center,[506,23]);
  await clickBoard();await probe();
  // Stop after one file instead of reaching the mark, then let Black close the forward lock.
  await clickBoard({x:center.x-queen.scale,y:center.y});await next(3);
  await click("line-next");await next(4);
  await checkHistory([1,2,3,4],false);
  const dummy=await evaluate('document.getElementById("next-move-message").textContent');
  assert.match(dummy,/White dummy move \(505, 23\) → \(492, 23\)/);
  await click("animate-moves");
  await playDummyFromOverview("white-plays-automatically",5);
  await checkHistory([2,3,4,5],true);
  const longRow=await evaluate(`(()=>{
    const list=document.getElementById("move-list"), row=list.lastElementChild, scroller=list.parentElement;
    const text=row.lastChild, original=text.data;
    try {
      text.data="-123456789012345,234567890123456 → -123456789012344,234567890123456 ×";
      const height=row.getBoundingClientRect().height;
      scroller.scrollLeft=scroller.scrollWidth;
      const end=document.createRange();
      end.setStart(text,text.length-1); end.setEnd(text,text.length);
      const right=end.getBoundingClientRect().right;
      return {scrolled:scroller.scrollLeft>0, visible:right<=scroller.getBoundingClientRect().right+1,
        keepsFour:Math.abs(list.clientHeight-4*height)<=1};
    } finally {
      scroller.scrollLeft=0; text.data=original;
    }
  })()`);
  assert.deepEqual(longRow,{scrolled:true,visible:true,keepsFour:true},"Long coordinates must remain readable within a single row");
  await evaluate('document.getElementById("move-list").scrollTop=0');
  await checkHistory([1,2,3,4],true);
  assert.equal(await evaluate('document.getElementById("turn-label").textContent'),"Black to move");
  await click("white-plays-automatically");
  const blackReply=await evaluate('document.getElementById("next-move-message").textContent');
  assert.match(blackReply,/^Next: Black \(/);
  await click("line-next");await next(6);
  const resumed=await probe(moveSquares(blackReply)[1]);
  assert.ok(resumed.visible[0] && resumed.scale>=8.9,"Follow should frame the Black response after White's dummy move");
  await click("undo");await next(5);
  await click("undo");await next(4);
  await checkHistory([1,2,3,4],false);
  assert.equal(await evaluate('document.getElementById("next-move-message").textContent'),dummy);

  // The live input form must also work after the state queen leaves the
  // recorded line. Approach X in two moves, with Black closing the lock.
  await evaluate('(()=>{const picker=document.getElementById("machine-select");picker.value="small-black-io";picker.dispatchEvent(new Event("change"));})()');
  await next(0);
  for(let ply=1;ply<=36;ply++){await click("line-next");await next(ply);}
  async function playQueen(from,to){
    await evaluate('document.querySelector(\'[data-landmark="0"]\').click()');
    const view=await probe(from,to);
    assert.deepEqual(view.visible,[true,true]);
    for(const [left,top,right,bottom] of view.cells)await clickBoard({x:(left+right)/2,y:(top+bottom)/2});
  }
  await playQueen([114,-70],[115,-71]);
  await next(37);await click("line-next");await next(38);
  await playQueen([115,-71],[118,-74]);
  await wait('document.getElementById("move-count").textContent==="39" && !document.getElementById("line-input-controls").hidden && !document.getElementById("line-submit-input").disabled');
  await evaluate('(()=>{const value=document.getElementById("line-input"),offset=document.getElementById("input-square-offset");value.value="13";value.dispatchEvent(new Event("input"));offset.value="3";offset.dispatchEvent(new Event("change"));})()');
  await wait('!document.getElementById("line-submit-input").disabled');
  await click("line-submit-input");await next(40);
  assert.match(await evaluate('document.querySelector("#move-list li:last-child").textContent'),/1515,\s*-1463/);
  assert.equal(await evaluate('document.querySelector("#main-line-status strong").textContent'),"Black can force a draw");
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
    await wait(()=>el("progress").textContent==="84 / 129");
    el("next").click();
    if(el("role").textContent!=="gate bishop capture")return false;
    el("end").click();
    if(el("progress").textContent!=="129 / 129"||el("outcome").textContent!=="White captured the king")return false;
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

// Run the actual clipboard worker under the project URL using both published
// representations. The engine can export a position without visiting its chunks.
async function checkBuiltExport() {
  const { positionClipboardBlob } = await import("./viewer/position-clipboard.js");
  const baseUrl = "./data/positions/small-inc";
  const [manifest, catalog] = await Promise.all([
    fetch(baseUrl + "/manifest.json").then(response => response.json()),
    fetch("./data/templates.json").then(response => response.json()),
  ]);
  if (!Object.values(manifest.chunks).some(chunk => chunk.packedFile)) return false;
  const store = { baseUrl, manifest, templates: catalog.templates };
  const snapshot = { removed: new Set(), dynamic: new Map(), halfmoves: 0 };
  const packed = await (await positionClipboardBlob(store, snapshot)).text();
  for (const chunk of Object.values(manifest.chunks)) delete chunk.packedFile;
  const original = await (await positionClipboardBlob(store, snapshot)).text();
  return packed.length > 0 && packed === original;
}

async function exerciseLongHistory() {
  const {attachMoveHistory} = await import("./viewer/move-history.js");
  const list = document.createElement("ol");
  list.className = "move-list";
  document.querySelector(".history-scroll").append(list);
  const update = attachMoveHistory(list), samples = [];
  try {
    for (const length of [1000, 239338, 10000000]) {
      // Only materialize entries the renderer requests, so a traversal of
      // even a small fraction of a long prefix fails the regression.
      const entries = new Map(), backing = Array(length);
      const moves = new Proxy(backing, {get(array, key) {
        if (typeof key !== "string" || !/^\d+$/.test(key)) return Reflect.get(array, key);
        const i = Number(key);
        if (!entries.has(i)) entries.set(i, {from:[i,0], to:[i,1]});
        if (entries.size > 400) throw Error("History renderer traversed the prefix");
        return entries.get(i);
      }});
      const start = performance.now();
      update(moves);
      const elapsed = performance.now() - start;
      function visible() {
        const bounds = list.getBoundingClientRect();
        return [...list.children].filter(row => {
          const box = row.getBoundingClientRect();
          return box.top >= bounds.top - 0.1 && box.bottom <= bounds.bottom + 0.1;
        }).map(row => {
          const i = Number(row.getAttribute("aria-posinset")) - 1;
          if (row.textContent !== i + ",0 → " + i + ",1" || Number(row.getAttribute("aria-setsize")) !== length)
            throw Error("History row differs from the physical move at " + i);
          return i;
        });
      }
      function scroll(top) {
        list.scrollTop = top;
        list.dispatchEvent(new Event("scroll"));
        return visible();
      }
      const atEnd = visible(), atStart = scroll(0);
      const height = list.firstElementChild.getBoundingClientRect().height;
      const middle = scroll(Math.floor(list.scrollHeight / (2 * height)) * height);
      const adjacent = scroll(list.scrollTop + height);
      const backToEnd = scroll(list.scrollHeight);
      samples.push({length, elapsed, mounted:list.children.length, reads:entries.size,
        atEnd, atStart, middle, adjacent, backToEnd});
    }
    return samples;
  } finally { list.remove(); }
}

async function smoke({open,evaluate,call,built}) {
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
    if(page==="index.html"){
      const histories = await evaluate(`(${exerciseLongHistory})()`);
      for (const h of histories) {
        assert.ok(h.mounted <= 32 && h.reads < 400);
        assert.deepEqual(h.atStart, [0,1,2,3]);
        assert.deepEqual(h.atEnd, [h.length-4,h.length-3,h.length-2,h.length-1]);
        assert.deepEqual(h.backToEnd, h.atEnd);
        assert.ok(h.middle.length && h.middle[0] > 4 && h.middle.at(-1) < h.length-4);
        assert.deepEqual(h.adjacent, h.middle.map(i=>i+1));
      }
      console.log("History windows", JSON.stringify(histories));
      const fetchedTutorials=await evaluate(`performance.getEntriesByType("resource")
        .some(entry=>new URL(entry.name).pathname.endsWith("/playback/component-lines.js"))`);
      assert.equal(fetchedTutorials,false,"The assembled opening should load only the machine component lines");
      const overview=await evaluate(`(${exerciseOverviewZoom})()`);
      assert.equal(overview.cold,0,"The initial playable board should not request the overview");
      assert.equal(overview.coldNames,0,"The playable board should not request the historical component-name catalogue");
      assert.equal(overview.requests,1,"Zooming out should fetch the overview on demand");
      assert.equal(overview.nameRequests,1,"The overview should load its component names when opened");
      assert.ok(overview.changed>0,"The overview should paint visible component pixels");
      console.log("Overview zoom changed",overview.changed,"canvas pixels");
      if (built) assert.ok(await evaluate(`(${checkBuiltExport})()`), "Published clipboard export must match the original position");
      await exerciseOffLineMoves({call,evaluate});
    }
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
  const four=JSON.parse(await readFile(new URL("../../src/data/march-four-interiors.json",import.meta.url),"utf8"));
  const file=fileURLToPath(new URL("../../audit-results/victory-march/four-interiors-"+four.runtime.fullEvidenceSha256+".json",import.meta.url));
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
  const pocketId="four-state-machine-fifty/transitions/diagonal_turn_r.txt@285,272/interior-1";
  for (const query of [
    "?collection=four&game="+pocketId+"&case=four-state-machine-fifty-ply-391-recorded&ply=471",
    "?game=register-raid&case=original&ply=200",
  ]) {
    await open("victory-march-review.html"+query);
    assert.ok(await evaluate(`(async()=>{
      const el=id=>document.getElementById(id),start=performance.now();
      while(!el("status")?.textContent.includes("link is unavailable")){
        if(performance.now()-start>45000)return false;
        await new Promise(resolve=>setTimeout(resolve,40));
      }
      return el("end").disabled && !el("outcome").textContent && !el("game").disabled;
    })()`),"A removed continuation must leave the board empty and the current games selectable.");
  }
  assert.ok(await evaluate(`(async()=>{
    const el=id=>document.getElementById(id),start=performance.now();
    const games=el("game");games.value="register-raid";games.dispatchEvent(new Event("change"));
    while(el("end").disabled){if(performance.now()-start>45000)return false;await new Promise(resolve=>setTimeout(resolve,40));}
    return el("outcome").textContent==="White captured the king";
  })()`),"The reader can select the current game after opening a retired link.");

}

if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  await withBrowser(smoke, { built: process.argv.includes("--built") });
}
