import {pieceSources} from "./cburnett-pieces.js";
import {createIntrusionPageClient} from "./black-intrusion-pages.js";
import {classifyIntrusionSquare} from "./black-intrusion-regions.js";
import {whiteGuardianExceptions} from "./white-guardian-exceptions.js";

export const INTRUSION_AUDIT_FORMAT="minsky-black-intrusion-audit/v2";
const auditReports={standard:"./data/black-intrusion-audit.json",extended:"./data/black-intrusion-deep-audit.json"};
const square=point=>Array.isArray(point) && point.length===2 && point.every(Number.isSafeInteger);
const key=point=>point.join(",");
const point=value=>typeof value==="string"?value.split(",").map(Number):value;
const words=value=>String(value).replace(/([a-z])([A-Z])/g,"$1 $2").replace(/[-_]/g," ");
const description=value=>typeof value==="string"?value:JSON.stringify(value);
export function intrusionStatusLabel(status) {
  return {failure:"Counterexample",defended:"Capture response",contained:"Contained",continued:"Continuation explored",deferred:"Deferred until state-queen arrival",inconclusive:"Inconclusive","context-required":"Context required",
    "bounded-no-counterexample":"Bounded pass"}[status]??"Unclassified";
}

const regionLayers=new WeakMap();
export function intrusionRegionLayers(entry) {
  const regions=entry?.template.regions??{};
  if(regionLayers.has(regions))return regionLayers.get(regions);
  const layers=[
    {id:"interior",label:"Interior criterion",color:"#e9784077"},
    {id:"entranceCorridors",label:"Entrance rays / squares",color:"#3998e977"},
    {id:"allowedTransit",label:"Allowed transit",color:"#3bb98577"},
  ].map(layer=>{
    const name={entranceCorridors:"corridors",allowedTransit:"transit"}[layer.id]??layer.id;
    const squares=regions[layer.id]??(regions.runs?.[name]??[]).flatMap(([y,x1,x2])=>Array.from({length:x2-x1+1},(_,i)=>[x1+i,y]));
    return {...layer,squares};
  });
  regionLayers.set(regions,layers);return layers;
}

export function intrusionEntries(report) {
  if(report?.format!==INTRUSION_AUDIT_FORMAT || !Array.isArray(report.templates))
    throw new Error("This file is not a supported Black intrusion audit.");
  return report.templates.flatMap((template,index)=>{
    const cases=template.cases?.length?template.cases:[{id:"summary",status:template.status,
      kind:"Component summary",reason:"No concrete witness was retained for this component.",witness:[]}];
    return cases.map((item,caseIndex)=>({key:`${index}:${caseIndex}`,template,item}));
  });
}

export function filterIntrusionEntries(entries,{status="all",context="all",template="all",query=""}={}) {
  const needle=query.trim().toLowerCase();
  return entries.filter(entry=>(status==="all" || entry.item.status===status)
    && (context==="all" || (entry.template.context?.kind??"unspecified")===context)
    && (template==="all" || entry.template.source===template)
    && (!needle || [entry.template.source,entry.item.id,entry.item.arrangementId,entry.item.kind,entry.item.reason]
      .some(value=>String(value??"").toLowerCase().includes(needle))));
}

function legalWitnessMove(board,move) {
  const {from,to,piece,captured}=move,dx=to[0]-from[0],dy=to[1]-from[1],ax=Math.abs(dx),ay=Math.abs(dy);
  if(!ax && !ay)return false;
  if(piece.startsWith("pawns"))return dy===(piece.endsWith("W")?1:-1) && ax===(captured?1:0);
  if(piece.startsWith("knights"))return ax*ay===2;
  if(piece.startsWith("kings"))return Math.max(ax,ay)===1;
  const diagonal=ax===ay && ax>0,straight=(dx===0)!==(dy===0);
  if(!((piece.startsWith("queens") && (diagonal || straight))
    || (piece.startsWith("bishops") && diagonal) || (piece.startsWith("rooks") && straight)))return false;
  const direction=[Math.sign(dx),Math.sign(dy)],length=Math.max(ax,ay);
  for(const at of board.keys()) {
    const [x,y]=point(at),offset=[x-from[0],y-from[1]];
    const distance=direction[0]?offset[0]*direction[0]:offset[1]*direction[1];
    if(distance>0 && distance<length && offset.every((value,i)=>value===distance*direction[i]))return false;
  }
  return true;
}

// Replay retained evidence without altering its JSON. Waits and later exterior
// deployments are displayed as explicit model assumptions, not ordinary moves.
export function intrusionReplay(entry,step=0) {
  const {template,item}=entry,board=new Map(),moves=item.witness??[];
  const context=item.contextId?template.contexts?.find(context=>context.id===item.contextId):null;
  if(item.contextId&&!context)throw new Error(`Missing adjoining context ${item.contextId} in the audit fixture.`);
  const place=(at,piece)=>{
    if(!square(at) || !Object.hasOwn(pieceSources,piece))throw new Error("Invalid piece in the audit fixture.");
    board.set(key(at),piece);
  };
  for(const [x,y,piece] of item.pieces??context?.pieces??template.pieces??[])place([x,y],piece);
  for(const [at,piece] of item.setup??[]) {
    const coordinate=point(at);if(!square(coordinate))throw new Error("Invalid arrangement square in the audit fixture.");
    if(piece===null)board.delete(key(coordinate));else place(coordinate,piece);
  }
  for(const attacker of item.attackers??[]) {
    if(Array.isArray(attacker))place(attacker.slice(0,2),attacker[2]??"queensB");
    else place(attacker.position??attacker.from,attacker.piece??"queensB");
  }
  const stationaryPawns=new Set();
  for(const part of context?.parts?.length?context.parts:[{source:template.source,offset:[0,0]}])
    for(const rule of whiteGuardianExceptions)if(rule.source===part.source&&rule.role==="stationary-pawn"&&rule.piece==="pawnsW") {
      const at=key(rule.origin.map((n,i)=>n+part.offset[i]));if(board.get(at)==="pawnsW")stationaryPawns.add(at);
    }
  if(!Number.isInteger(step) || step<0 || step>moves.length)throw new Error("Invalid witness step.");
  for(let index=0;index<step;index++) {
    const move=moves[index];
    if(move.kind==="wait") {
      if(move.side!=="W")throw new Error(`Witness step ${index+1} has an unsupported waiting assumption.`);
      continue;
    }
    if(!square(move.from) || !square(move.to))throw new Error(`Witness step ${index+1} has invalid coordinates.`);
    const from=key(move.from),to=key(move.to);
    if(move.deploy) {
      if(move.side!=="B" || move.piece!=="queensB" || (board.has(from) && board.get(from)!==move.piece))
        throw new Error(`Witness step ${index+1} has an invalid exterior deployment.`);
      place(move.from,move.piece);
    }
    if(board.get(from)!==move.piece || !move.piece?.endsWith(move.side))
      throw new Error(`Witness step ${index+1} does not match its moving piece.`);
    const captured=board.get(to)??null;
    if(captured!==(move.captured??null) || captured?.endsWith(move.side))
      throw new Error(`Witness step ${index+1} does not match its capture.`);
    if(!legalWitnessMove(board,move))throw new Error(`Witness step ${index+1} is not a legal local move.`);
    const stationary=stationaryPawns.delete(from);stationaryPawns.delete(to);if(stationary)stationaryPawns.add(to);
    board.delete(from);board.set(to,move.piece);
  }
  return {board,step,moves,context,stationaryPawns,move:step?moves[step-1]:null,next:moves[step]??null};
}

export function intrusionMoveText(move) {
  if(move.kind==="wait")return `White wait (model assumption): ${move.reason??"No interference with the local search."}`;
  const actor=words(move.piece.replace(/[WB]$/,"")),side=move.side==="W"?"White":"Black";
  return `${side} ${actor}: (${move.from}) ${move.captured?"captures on":"→"} (${move.to})`
    +(move.deploy?" · exterior deployment (model assumption)":"")
    +(move.role?` · ${words(move.role)}`:"");
}

export function setupBlackIntrusionReview({document:doc=globalThis.document,
  fetchReport=async(url,{signal}={})=>{const response=await fetch(url,{cache:"no-cache",signal});
    if(!response.ok)throw new Error(`Could not load the audit (${response.status}).`);return response.json();},
  loadImages=true,pageClient=createIntrusionPageClient()}={}) {
  const $=id=>doc.getElementById(id),canvas=$("intrusion-board"),ctx=canvas.getContext("2d",{alpha:false});
  const images=new Map(),window=doc.defaultView??globalThis;
  let report=null,entries=[],visible=[],selected=null,replay=null,step=0,playing=false,timer=null,loadId=0,reportRequest=null;
  let savedEntries=[],pageMode=false,pageTicket=0,pageBusy=false,pageHasNext=false;
  let camera={x:0,y:0,scale:18},viewWidth=800,viewHeight=600,drag=null,tween=null,animationFrame=null;
  const make=(tag,text)=>{const element=doc.createElement(tag);element.textContent=text;return element;};
  function stop() {playing=false;clearTimeout(timer);timer=null;$("intrusion-play").textContent="Play witness";}
  function clearAnimation() {tween=null;if(animationFrame!==null)window.cancelAnimationFrame?.(animationFrame);animationFrame=null;}
  function fillList(element,values) {element.replaceChildren(...values.map(value=>make("li",description(value))));}
  function fillDefinitions(element,values) {
    element.replaceChildren(...Object.entries(values??{}).flatMap(([label,value])=>[make("dt",words(label)),make("dd",description(value))]));
  }
  function options(element,items,value="all") {
    element.replaceChildren(...items.map(([label,id])=>{const option=make("option",label);option.value=id;return option;}));
    element.value=value;
  }
  function fixtureBounds() {
    const b=selected?.item.bounds??selected?.template.bounds;
    const bounds={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};
    const include=([x,y])=>{bounds.minX=Math.min(bounds.minX,x);bounds.maxX=Math.max(bounds.maxX,x);
      bounds.minY=Math.min(bounds.minY,y);bounds.maxY=Math.max(bounds.maxY,y);};
    for(const at of replay?.board.keys()??[])include(point(at));
    for(const move of replay?.moves??[])if(move.from && move.to){include(move.from);include(move.to);}
    if(b){include([b.minX,b.minY]);include([b.maxX,b.maxY]);}
    return Number.isFinite(bounds.minX)?bounds:{minX:-10,maxX:10,minY:-10,maxY:10};
  }
  function focus() {
    const bounds=fixtureBounds();
    if($("intrusion-view").value==="whole") {
      camera={x:(bounds.minX+bounds.maxX+1)/2,y:(bounds.minY+bounds.maxY+1)/2,
        scale:Math.max(.4,Math.min(viewWidth/(bounds.maxX-bounds.minX+5),viewHeight/(bounds.maxY-bounds.minY+5)))};
    } else {
      const target=replay?.move?.to??replay?.next?.to??selected?.item.survivor
        ??[(bounds.minX+bounds.maxX)/2,(bounds.minY+bounds.maxY)/2];
      camera={x:target[0]+.5,y:target[1]+.5,scale:Math.max(8,Math.min(viewWidth,viewHeight)/27)};
    }
  }
  const screen=([x,y])=>[viewWidth/2+(x-camera.x)*camera.scale,viewHeight/2+(camera.y-y-1)*camera.scale];
  const coordinate=(x,y)=>[Math.floor(camera.x+(x-viewWidth/2)/camera.scale),Math.floor(camera.y-(y-viewHeight/2)/camera.scale)];
  function draw() {
    if(!ctx)return;
    const rect=canvas.getBoundingClientRect?.()??{width:canvas.width,height:canvas.height};
    viewWidth=Math.max(1,rect.width||800);viewHeight=Math.max(1,rect.height||600);
    const ratio=Math.min(window.devicePixelRatio??1,2);
    if(canvas.width!==Math.round(viewWidth*ratio) || canvas.height!==Math.round(viewHeight*ratio)) {
      canvas.width=Math.round(viewWidth*ratio);canvas.height=Math.round(viewHeight*ratio);
    }
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle="#262421";ctx.fillRect(0,0,viewWidth,viewHeight);
    $("intrusion-stationary-legend").hidden=!replay?.stationaryPawns.size;
    if(!replay) {ctx.fillStyle="#d6cfc4";ctx.font="15px sans-serif";ctx.fillText("No local fixture selected.",24,40);return;}
    if(camera.scale>=4) {
      const bottom=coordinate(0,viewHeight),top=coordinate(viewWidth,0);
      for(let x=bottom[0];x<=top[0];x++)for(let y=bottom[1];y<=top[1];y++) {
        const [sx,sy]=screen([x,y]);ctx.fillStyle=(x+y)%2?"#a67e5c":"#e5cfaa";ctx.fillRect(sx,sy,camera.scale+.4,camera.scale+.4);
      }
    }
    if($("intrusion-regions").checked)for(const layer of intrusionRegionLayers(selected)) {
      ctx.fillStyle=layer.color;
      for(const at of layer.squares) {
        const [x,y]=screen(at),scale=camera.scale;
        if(x+scale<0 || y+scale<0 || x>viewWidth || y>viewHeight)continue;
        ctx.fillRect(x,y,scale,scale);
      }
    }
    if($("intrusion-regions").checked) {
      const regions=selected.template.regions,local=regions?.bounds;
      const bottom=coordinate(0,viewHeight),top=coordinate(viewWidth,0);
      ctx.fillStyle="#3998e977";
      for(const ray of regions?.entryRays??[]) {
        if(ray.x<bottom[0]||ray.x>top[0])continue;
        // The finite masks already draw the part inside the component. Extend
        // only the exterior part of each semi-infinite ray into this viewport.
        const low=ray.direction>0?Math.max(bottom[1],ray.y,(local?.maxY??ray.y)+1):bottom[1];
        const high=ray.direction<0?Math.min(top[1],ray.y,(local?.minY??ray.y)-1):top[1];
        if(low>high)continue;
        const [x,y]=screen([ray.x,high]);ctx.fillRect(x,y,camera.scale,(high-low+1)*camera.scale);
      }
      ctx.strokeStyle="#c4a6e7";ctx.lineWidth=2;
      for(const at of regions?.specialEntrances??[]) {
        const [x,y]=screen(at);if(x+camera.scale<0||y+camera.scale<0||x>viewWidth||y>viewHeight)continue;
        ctx.strokeRect(x+1,y+1,camera.scale-2,camera.scale-2);
      }
    }
    const move=replay.move;
    if(move?.from && move?.to)for(const at of [move.from,move.to]) {
      const [x,y]=screen(at);ctx.fillStyle="#f4c74599";ctx.fillRect(x,y,camera.scale,camera.scale);
    }
    const drawPiece=(at,piece)=>{
      const [x,y]=screen(at),scale=camera.scale;
      if(x+scale<0 || y+scale<0 || x>viewWidth || y>viewHeight)return;
      const stationary=replay.stationaryPawns.has(key(at));
      if(stationary){ctx.fillStyle="#f478b655";ctx.fillRect(x,y,scale,scale);}
      const img=images.get(piece);
      if(img?.complete && img.naturalWidth)ctx.drawImage(img,x,y,scale,scale);
      else {ctx.fillStyle=piece.endsWith("W")?"#fff":"#111";ctx.strokeStyle=piece.endsWith("W")?"#222":"#ddd";
        ctx.lineWidth=Math.min(1,scale/10);ctx.fillRect(x+scale*.2,y+scale*.2,scale*.6,scale*.6);ctx.strokeRect(x+scale*.2,y+scale*.2,scale*.6,scale*.6);}
      if(stationary){ctx.strokeStyle="#f478b6";ctx.lineWidth=Math.min(3,Math.max(1,scale*.08));ctx.strokeRect(x+scale*.06,y+scale*.06,scale*.88,scale*.88);}
    };
    const progress=tween?Math.min(1,((window.performance?.now()??Date.now())-tween.start)/260):1;
    for(const [at,piece] of replay.board)if(!tween || at!==key(tween.move.to))drawPiece(point(at),piece);
    if(tween) {
      const eased=1-(1-progress)**3;
      drawPiece(tween.move.from.map((value,i)=>value+(tween.move.to[i]-value)*eased),tween.move.piece);
      if(progress<1)animationFrame=window.requestAnimationFrame?.(draw)??null;else {tween=null;animationFrame=null;}
    }
    if(move?.from && move?.to) {
      const a=screen(move.from).map(value=>value+camera.scale/2),b=screen(move.to).map(value=>value+camera.scale/2);
      ctx.strokeStyle="#dd7614";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
    }
    const survivor=selected.item.survivor;
    if(survivor && step===replay.moves.length && replay.board.get(key(survivor))?.endsWith("B")) {
      const [x,y]=screen(survivor),scale=camera.scale;ctx.strokeStyle="#e677ff";ctx.lineWidth=3;
      ctx.beginPath();ctx.arc(x+scale/2,y+scale/2,scale*.47,0,Math.PI*2);ctx.stroke();
    }
  }
  function controls() {
    const length=replay?.moves.length??0;
    $("intrusion-first").disabled=!replay || step===0;
    $("intrusion-back").disabled=!replay || step===0;
    $("intrusion-next").disabled=!replay || step>=length;
    $("intrusion-play").disabled=!replay || !length;
    $("intrusion-play").textContent=playing?"Pause witness":"Play witness";
  }
  function showStep(next,{animate=false}={}) {
    if(!selected)return;
    clearAnimation();
    try {
      replay=intrusionReplay(selected,next);step=next;
      $("intrusion-step").classList.remove("intrusion-error");
      $("intrusion-step").textContent=`Step ${step} of ${replay.moves.length}. `+(replay.move?intrusionMoveText(replay.move):
        replay.moves.length?"Starting local arrangement and supplied exterior attackers.":"No move sequence was retained. Inspect the finding and its coverage limits.");
      for(const [index,button] of [...$("intrusion-history").querySelectorAll("button")].entries())
        button.setAttribute("aria-current",index+1===step?"step":"false");
      focus();
      if(animate && replay.move?.from && window.requestAnimationFrame)
        tween={move:replay.move,start:window.performance?.now()??Date.now()};
      controls();draw();
    } catch(error) {
      stop();clearAnimation();replay=null;controls();draw();
      $("intrusion-step").textContent=`The retained witness cannot be replayed: ${error.message}`;
      $("intrusion-step").classList.add("intrusion-error");
    }
  }
  function select(id) {
    stop();selected=visible.find(entry=>entry.key===id)??null;replay=null;step=0;clearAnimation();
    $("intrusion-case").value=selected?.key??"";
    if(!selected) {
      $("intrusion-title").textContent="No matching record";$("intrusion-source").textContent="";
      $("intrusion-result").textContent="";$("intrusion-reason").textContent="Try another filter or search.";
      $("intrusion-regions-note").textContent="";$("intrusion-region-legend").hidden=true;
      for(const id of ["intrusion-assumptions","intrusion-coverage","intrusion-history"])$(id).replaceChildren();
      $("intrusion-step").textContent="No matching audit record.";controls();draw();return;
    }
    const {template,item}=selected;
    $("intrusion-title").textContent=words(item.kind??item.id??"Audit record");
    $("intrusion-source").textContent=`${template.source} · ${item.arrangementId??"component context"}`;
    $("intrusion-result").textContent=intrusionStatusLabel(item.status);$("intrusion-result").dataset.status=item.status??"";
    $("intrusion-reason").textContent=item.reason??"No finding text was supplied.";
    $("intrusion-region-legend").hidden=!$("intrusion-regions").checked || !template.regions;
    $("intrusion-regions-note").textContent=template.regions
      ? `Region method: ${template.regions.method??"unspecified"}. ${template.regions.definition??template.regions.caveat??"Inspect the geometric classification before interpreting an entry finding."}`
        +(item.survivor?` Reported survivor: (${item.survivor}), marked at the end of the witness.`:"")
      : "This record does not provide an interior or corridor mask.";
    const notes=template.context?.notes;
    const assumptions=[...(item.assumptions??[]),...(Array.isArray(notes)?notes:notes?[notes]:[])];
    if(item.contextId) {
      const joined=template.contexts?.find(context=>context.id===item.contextId);
      assumptions.push(joined?`Joined boundary geometry: ${joined.parts.map(part=>`${part.source} at (${part.offset})`).join("; ")}`
        :`Missing adjoining context ${item.contextId}; this witness cannot be replayed.`);
    }
    assumptions.push(...(template.regions?.uncertainties??[]));
    if(template.context?.required)assumptions.push("Adjoining context is required; this isolated fixture does not settle the full component.");
    if(item.manuscriptException)assumptions.push(`Manuscript exception: ${item.manuscriptException}`);
    if(item.alternativeWhiteCapture) {
      const capture=item.alternativeWhiteCapture;
      assumptions.push(`The audit also found an alternative legal White capture by ${words(capture.piece)} from (${capture.from}). This capture differs from the recorded guardian response.`);
    }
    if(item.policyDependent)assumptions.push("This finding depends on the chosen guardian policy; it does not show that every White defense fails.");
    if(item.witness?.some(move=>move.deploy))assumptions.push("Later Black queens may be deployed on named exterior squares. Global reachability of these squares is an assumption.");
    if(item.witness?.some(move=>move.kind==="wait"))assumptions.push("Recorded White waits represent noninterference outside the local model; they are not asserted to be legal pass moves.");
    fillList($("intrusion-assumptions"),assumptions.length?assumptions:["No additional record-specific assumptions were supplied; the audit's global scope still applies."]);
    fillDefinitions($("intrusion-coverage"),{componentResult:intrusionStatusLabel(template.status),...template.coverage,
      ...(template.effectiveOptions?{searchSettings:template.effectiveOptions}:{}),
      ...(template.continuation?.checkpoints?{savedContinuations:template.continuation.checkpoints.map(({arrangementId,continuationEdges,pendingStates,droppedStates})=>
        `${arrangementId}: ${continuationEdges} continuation probes, ${pendingStates} pending states, ${droppedStates} omitted states`)}:{})});
    $("intrusion-history").replaceChildren(...(item.witness??[]).map((move,index)=>{
      const li=make("li",""),button=make("button",intrusionMoveText(move));button.type="button";
      button.onclick=()=>{stop();showStep(index+1);};li.append(button);return li;
    }));
    showStep(0);
  }
  function filter() {
    visible=filterIntrusionEntries(entries,{status:$("intrusion-status-filter").value,context:$("intrusion-context-filter").value,
      template:$("intrusion-template-filter").value,query:$("intrusion-search").value});
    const id=visible.find(entry=>entry.key===selected?.key)?.key??visible[0]?.key??"";
    options($("intrusion-case"),visible.map(entry=>[
      `${intrusionStatusLabel(entry.item.status)} · ${entry.template.source.split("/").at(-1)} · ${entry.item.arrangementId??entry.item.id}`,entry.key]),id);
    $("intrusion-count").textContent=pageMode
      ?`${visible.length} of ${entries.length} probes in this generated page. These include nonterminal moves; component coverage still determines what remains open.`
      :`${visible.length} of ${entries.length} retained records. These are representatives of ${report?.summary?.blackMoves?.toLocaleString()??"many"} tested Black moves, not the complete search history. Use Browse tested scenarios for individual probes.`;
    select(id);
  }
  function pageControls() {
    $("intrusion-probe-load").disabled=!report || pageBusy;$("intrusion-probe-cancel").disabled=!pageBusy;
    $("intrusion-probe-back").disabled=!report || pageBusy || Number($("intrusion-probe-offset").value)<=1;
    $("intrusion-probe-next").disabled=!report || pageBusy || !pageHasNext;
    $("intrusion-retained").disabled=!report;
    for(const id of ["intrusion-probe-component","intrusion-probe-arrangement","intrusion-probe-offset"])$(id).disabled=!report;
  }
  function cancelPage() {pageTicket++;pageClient.cancel();pageBusy=false;pageControls();}
  function arrangementOptions() {
    cancelPage();pageHasNext=false;$("intrusion-probe-offset").value="1";
    const template=report?.templates.find(item=>item.source===$("intrusion-probe-component").value);
    options($("intrusion-probe-arrangement"),[["All arrangements","all"],...(template?.arrangements??[]).map(item=>[item.label??item.id,item.id])]);
    pageControls();
  }
  async function loadPage(offset=Number($("intrusion-probe-offset").value)-1) {
    if(!report)return;
    if(!Number.isSafeInteger(offset) || offset<0) {$("intrusion-probe-status").textContent="Enter a positive whole probe number.";return;}
    cancelPage();const ticket=pageTicket;pageBusy=true;pageControls();
    const source=$("intrusion-probe-component").value,arrangement=$("intrusion-probe-arrangement").value;
    const component=report.templates.find(template=>template.source===source);
    $("intrusion-probe-offset").value=String(offset+1);$("intrusion-probe-status").textContent="Starting background search…";
    try {
      const result=await pageClient.request({source,arrangements:component?.arrangements,contexts:component?.contexts,
        options:{...report.options,...component?.effectiveOptions,probeOffset:offset,probeLimit:50},
        ...(arrangement!=="all"?{arrangementFilter:arrangement}:{})},message=>{if(ticket===pageTicket)$("intrusion-probe-status").textContent=message;});
      if(ticket!==pageTicket || result.cancelled)return;
      entries=(result.probes??[]).map((item,index)=>({key:`probe:${offset+index}`,template:result,item}));pageMode=true;
      // A full page may be the last exact page; the next request resolves that
      // boundary without inventing an uncomputed total.
      pageHasNext=entries.length===50;
      $("intrusion-probe-status").textContent=entries.length
        ?`Showing probes ${offset+1}–${offset+entries.length}. This is a page of the bounded search, not all possible play.`
        :"No probes at this offset within the selected search. Try an earlier number or another arrangement.";
      for(const id of ["intrusion-status-filter","intrusion-context-filter","intrusion-template-filter"])$(id).value="all";
      $("intrusion-search").value="";filter();
    } catch(error) {if(ticket===pageTicket)$("intrusion-probe-status").textContent=`Could not generate this page: ${error.message}`;}
    finally {if(ticket===pageTicket){pageBusy=false;pageControls();}}
  }
  async function load() {
    cancelPage();pageMode=false;pageHasNext=false;
    reportRequest?.abort();reportRequest=new AbortController();
    const url=auditReports[$("intrusion-audit").value]??auditReports.standard;
    report=null;entries=[];savedEntries=[];visible=[];select("");
    for(const id of ["intrusion-status-filter","intrusion-context-filter","intrusion-template-filter"])$(id).value="all";
    $("intrusion-search").value="";$("intrusion-count").textContent="";
    $("intrusion-case").replaceChildren();$("intrusion-options").replaceChildren();$("intrusion-scope").replaceChildren();
    options($("intrusion-context-filter"),[["All contexts","all"]]);options($("intrusion-template-filter"),[["All components","all"]]);
    options($("intrusion-probe-component"),[],"");arrangementOptions();
    $("intrusion-probe-status").textContent="Choose a component to inspect its tested moves.";
    $("intrusion-download").href=url;$("intrusion-download").hidden=true;pageControls();
    const ticket=++loadId;stop();$("intrusion-summary").textContent="Loading audit…";
    $("intrusion-summary").classList.remove("intrusion-error");
    try {
      const next=await fetchReport(url,{signal:reportRequest.signal});if(ticket!==loadId)return;
      const nextEntries=intrusionEntries(next);report=next;entries=nextEntries;savedEntries=nextEntries;
      $("intrusion-download").hidden=false;
      const cases=report.templates.flatMap(template=>template.cases??[]);
      const componentCount=status=>report.templates.filter(template=>template.status===status).length;
      const retainedCounts=[["failure","counterexamples"],["defended","capture responses"],["contained","contained"],
        ["continued","continuations"],["deferred","deferred until state-queen arrival"],["inconclusive","inconclusive"],
        ["context-required","requiring context"],["bounded-no-counterexample","bounded passes"]]
        .map(([status,label])=>[cases.filter(item=>item.status===status).length,label]).filter(([count])=>count)
        .map(([count,label])=>`${count} ${label}`).join(" · ");
      $("intrusion-summary").textContent=`${report.templates.length} components · ${report.summary?.blackMoves?.toLocaleString()??"many"} tested Black moves. `+
        `Component outcomes: ${componentCount("failure")} failure · ${componentCount("inconclusive")} inconclusive · `+
        `${componentCount("context-required")} require context · ${componentCount("bounded-no-counterexample")} bounded passes. `+
        `Retained witnesses: ${cases.length}${retainedCounts?` — ${retainedCounts}`:""}. `+
        (entries.length>cases.length?`${entries.length-cases.length} additional component ${entries.length-cases.length===1?"summary has":"summaries have"} no witness.`:"");
      fillDefinitions($("intrusion-options"),{...(report.options??{}),...(report.generatedAt?{generatedAt:report.generatedAt}:{})});
      fillList($("intrusion-scope"),Array.isArray(report.scope)?report.scope:Object.entries(report.scope??{}).map(([name,value])=>`${words(name)}: ${description(value)}`));
      options($("intrusion-context-filter"),[["All contexts","all"],...[...new Set(report.templates.map(template=>template.context?.kind??"unspecified"))].sort().map(value=>[words(value),value])]);
      options($("intrusion-template-filter"),[["All components","all"],...report.templates.map(template=>[template.source,template.source])]);
      options($("intrusion-probe-component"),report.templates.map(template=>[template.source,template.source]),report.templates[0]?.source??"");
      arrangementOptions();
      filter();
    } catch(error) {
      if(ticket!==loadId)return;
      $("intrusion-summary").textContent=`Audit unavailable: ${error.message}`;$("intrusion-summary").classList.add("intrusion-error");
    }
  }
  function next() {stop();if(replay && step<replay.moves.length)showStep(step+1,{animate:true});}
  function previous() {stop();if(step>0)showStep(step-1);}
  function play() {
    if(playing){stop();return;}
    if(!replay?.moves.length)return;
    if(step===replay.moves.length)showStep(0);
    playing=true;controls();
    const advance=()=>{
      if(!playing || !replay)return;
      if(step>=replay.moves.length){stop();controls();return;}
      showStep(step+1,{animate:true});
      if(playing && replay && step<replay.moves.length)timer=setTimeout(advance,750);else {stop();controls();}
    };
    advance();
  }
  for(const id of ["intrusion-status-filter","intrusion-context-filter","intrusion-template-filter"])$(id).onchange=filter;
  $("intrusion-search").oninput=filter;$("intrusion-case").onchange=()=>select($("intrusion-case").value);
  $("intrusion-probe-component").onchange=arrangementOptions;
  $("intrusion-probe-arrangement").onchange=()=>{cancelPage();pageHasNext=false;$("intrusion-probe-offset").value="1";pageControls();};
  $("intrusion-probe-load").onclick=()=>loadPage();
  $("intrusion-probe-back").onclick=()=>loadPage(Math.max(0,Number($("intrusion-probe-offset").value)-51));
  $("intrusion-probe-next").onclick=()=>loadPage(Number($("intrusion-probe-offset").value)+49);
  $("intrusion-probe-cancel").onclick=()=>{cancelPage();$("intrusion-probe-status").textContent="Scenario generation cancelled.";};
  $("intrusion-retained").onclick=()=>{cancelPage();pageMode=false;entries=savedEntries;filter();};
  $("intrusion-audit").onchange=load;$("intrusion-reload").onclick=load;$("intrusion-first").onclick=()=>{stop();showStep(0);};
  $("intrusion-back").onclick=previous;$("intrusion-next").onclick=next;$("intrusion-play").onclick=play;
  $("intrusion-view").onchange=()=>{focus();draw();};$("intrusion-center").onclick=()=>{focus();draw();};
  $("intrusion-regions").onchange=()=>{
    $("intrusion-region-legend").hidden=!$("intrusion-regions").checked || !selected?.template.regions;draw();
  };
  const zoom=factor=>{camera.scale=Math.max(.4,Math.min(90,camera.scale*factor));draw();};
  $("intrusion-zoom-in").onclick=()=>zoom(1.3);$("intrusion-zoom-out").onclick=()=>zoom(1/1.3);
  canvas.addEventListener("wheel",event=>{event.preventDefault();zoom(Math.exp(-event.deltaY*.001));},{passive:false});
  canvas.addEventListener("pointerdown",event=>{
    stop();drag={x:event.clientX,y:event.clientY,camera:{...camera}};canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener("pointermove",event=>{
    if(drag) {camera.x=drag.camera.x-(event.clientX-drag.x)/camera.scale;camera.y=drag.camera.y+(event.clientY-drag.y)/camera.scale;draw();}
    const rect=canvas.getBoundingClientRect(),at=coordinate(event.clientX-rect.left,event.clientY-rect.top);
    const region=selected?.template.regions?.bounds?classifyIntrusionSquare(selected.template.regions,at):null;
    $("intrusion-coordinate").textContent=`Local square (${at})${region?` · ${region}`:""}${replay?.stationaryPawns.has(key(at))?" · stationary; never captures":""}`;
  });
  canvas.addEventListener("pointerup",()=>{drag=null;});canvas.addEventListener("pointercancel",()=>{drag=null;});
  canvas.addEventListener("keydown",event=>{
    if(event.key==="ArrowRight"){event.preventDefault();next();}
    else if(event.key==="ArrowLeft"){event.preventDefault();previous();}
    else if(event.key===" "){event.preventDefault();play();}
  });
  const resize=()=>{draw();focus();draw();};window.addEventListener?.("resize",resize);
  if(loadImages && window.Image)for(const [piece,src] of Object.entries(pieceSources)) {
    const image=new window.Image();image.onload=draw;images.set(piece,image);image.src=src;
  }
  draw();
  return {ready:load(),next,previous,select,stop,reload:load,
    get current(){return selected;},get step(){return step;},get replay(){return replay;},
    destroy(){loadId++;reportRequest?.abort();cancelPage();stop();clearAnimation();window.removeEventListener?.("resize",resize);}};
}

if(typeof document!=="undefined" && document.getElementById("intrusion-board"))setupBlackIntrusionReview();
