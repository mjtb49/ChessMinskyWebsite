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
    for (const [width,height] of [[390,844],[667,375]]) {
      await call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:true});
      const layout=await evaluate(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
        const rect=document.querySelector("canvas").getBoundingClientRect();
        resolve({width:rect.width,height:rect.height,page:document.documentElement.scrollWidth});
      })))`);
      assert.ok(layout.width>=width/2 && layout.height>=height/3,page+" board at "+width+" x "+height+": "+JSON.stringify(layout));
      assert.ok(layout.page<=width+1,page+" overflows the mobile viewport");
    }
    await call("Emulation.clearDeviceMetricsOverride");
    console.log("Passed "+page);
  }
}

if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) await withBrowser(smoke);
