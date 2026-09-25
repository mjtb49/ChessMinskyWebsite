import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
import {PairingAuditDecisions,nextUnapprovedPairing,triggerDescription} from "../dist/pairing-audit.js";
import {componentName} from "../dist/component-names.js";

const code=(await readFile(new URL("../dist/pairing-audit-ui.js",import.meta.url),"utf8"))
  .replace(/^import .*\r?\n/gm,"").replace("export function setupPairingAuditUI","function setupPairingAuditUI");
function fixture() {
  const elements=new Map(),stats={pauses:0,downloads:[],labels:[]};
  const ctx=new Proxy({fillText:text=>stats.labels.push(text)},{get:(target,key)=>target[key]??(()=>{})});
  const element=id=>{
    if(!elements.has(id))elements.set(id,{value:id==="pairing-focus"?"target":"",textContent:"",open:false,width:800,height:540,
      getContext:()=>ctx,replaceChildren(...children){this.children=children;},listeners:{},
      addEventListener(event,fn){this.listeners[event]=fn;},showModal(){this.open=true;},close(){this.open=false;this.listeners.close?.();}});
    return elements.get(id);
  };
  const storage={value:null,getItem(){return this.value;},setItem(k,v){this.value=v;}};
  const make=(id)=>({key:id,fingerprint:id.repeat(64),geometry:"d".repeat(64),origin:[0,0],state:0,
    rule:{source:"test.txt",target:[2,2],cue:[40,40],to:[3,3],start:[4,4],triggers:[],response:"guard"},
    template:{width:50,height:50,pieces:[]}});
  const a=make("a"),b=make("b"),records=[a,{...a},b],game={history:[]};let busy=false;
  const scope={document:{getElementById:element,createElement:()=>({click(){stats.downloads.push(this.download);}})},
    componentName,PairingAuditDecisions,nextUnapprovedPairing,triggerDescription,buildPairingAudit:async()=>records,
    localStorage:storage,setTimeout,clearTimeout,Blob,URL:{createObjectURL:()=>"blob:test",revokeObjectURL(){}},
    Option:function(text,value){this.text=text;this.value=value;}};
  vm.createContext(scope);vm.runInContext(code,scope);
  scope.setupPairingAuditUI({getGame:()=>game,getPlayback:()=>({}),pause:()=>stats.pauses++,isBusy:()=>busy,pieceImages:()=>new Map()});
  return {element,storage,stats,game,records,setBusy:value=>{busy=value;},open:()=>element("pairing-open").onclick()};
}

test("audit autosaves notes before navigation, export and close without approving rules",async()=>{
  const f=fixture();await f.open();
  const notes=f.element("pairing-notes");notes.value="first draft";notes.oninput();
  f.element("pairing-next").onclick();assert.equal(f.element("pairing-rule").value,"2","Skip translated copy");
  let saved=new PairingAuditDecisions(f.storage);
  assert.equal(saved.note(f.records[0]),"first draft");assert.equal(saved.status(f.records[0]),"pending");
  notes.value="second draft";notes.oninput();f.element("pairing-export").onclick();
  saved=new PairingAuditDecisions(f.storage);assert.equal(saved.note(f.records[2]),"second draft");
  notes.value="closed draft";notes.oninput();f.element("pairing-close").onclick();
  await f.open();f.element("pairing-rule").value="2";f.element("pairing-rule").onchange();
  assert.equal(notes.value,"closed draft");assert.equal(f.game.history.length,0);
  f.element("pairing-close").onclick();
});

test("audit notes debounce and focus changes remain read-only",async()=>{
  const f=fixture();f.setBusy(true);await f.open();assert.equal(f.stats.pauses,0);
  f.setBusy(false);await f.open();
  f.element("pairing-approve").onclick();
  const notes=f.element("pairing-notes");notes.value="more evidence";notes.oninput();
  await new Promise(resolve=>setTimeout(resolve,350));
  const saved=new PairingAuditDecisions(f.storage);
  assert.equal(saved.note(f.records[0]),"more evidence");assert.equal(saved.status(f.records[0]),"approved");
  f.element("pairing-focus").value="cue";f.element("pairing-focus").onchange();
  assert.match(f.stats.labels.at(-1),/centered at local \(40,40\)/);
  f.element("pairing-focus").value="whole";f.element("pairing-focus").onchange();
  assert.match(f.stats.labels.at(-1),/whole component/);assert.equal(f.game.history.length,0);
  f.element("pairing-close").onclick();
});

test("an open audit dialog prevents document keyboard shortcuts from advancing playback",async()=>{
  const app=(await readFile(new URL("../dist/app.js",import.meta.url),"utf8")).replaceAll("\r\n","\n");
  const start=app.indexOf('document.addEventListener("keydown", (event) => {');
  assert.notEqual(start,-1);
  let handler,open=true,advances=0;
  const scope={document:{addEventListener:(type,fn)=>{handler=fn;},querySelector:()=>open?{}:null},
    positionActions:{open:false},keyboardPlaybackAction:()=>"next",componentPlayback:{},nextLineButton:{click:()=>advances++}};
  vm.createContext(scope);vm.runInContext(app.slice(start,app.indexOf("\n});",start)+4),scope);
  handler({key:"ArrowRight",preventDefault(){}});assert.equal(advances,0);
  open=false;handler({key:"ArrowRight",preventDefault(){}});assert.equal(advances,1);
});
