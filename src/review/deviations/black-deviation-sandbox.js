import {BlackDeviationSession,visibleSandboxMoves} from "./black-deviation-session.js";
import {ReplayTimer} from "./replay-timer.js";
import {boardCameraShortcut,zoomBoardCamera} from "../../ui/board-camera-shortcuts.js";
import {pieceSources} from "../../ui/cburnett-pieces.js";
import {createCaptureRestrictionInspector} from "../../ui/capture-restriction-view.js";
import {chooseWhiteQueenReleaseResponse} from "../../strategy/release/white-queen-release-response.js";
import {releaseSafetyObstacle,setupInventoryExplanation,guardianRejectionDiagnostic} from "../../analysis/search/deviation-diagnostics.js";
import {interiorAreaLayers,interiorAreaLabelAt,interiorArrangementLabel,criticalPawnExplanation,renderRegionLegend,forEachVisibleRegionRun,paintCheckerboard} from "../../ui/interior-area-view.js";
import {reviewOptionLabel} from "../../ui/review-labels.js";
import {componentLabel} from "../../ui/component-names.js";
import {analyzeExposedSquares} from "../../strategy/white/exposed-squares.js";
import {analyzeExposedView,paintExposedSquares,exposedSquareNote,exposedSquareLabel} from "../../ui/exposed-square-view.js";

const key=point=>point.join(","),point=value=>value.split(",").map(Number);
const pieceName=piece=>piece?.replace(/[WB]$/,"").replace(/s$/,"")??"piece";
const moveText=move=>move?.pass||move?.kind==="pass"?"passes (abstract move elsewhere)":`${pieceName(move.piece)} (${move.from}) ${move.captured?"captures on":"→"} (${move.to})`;

export function createSandboxWorkerClient(WorkerClass=globalThis.Worker,releaseTimeoutMs=12000) {
  let worker=null,closed=false,sequence=0;
  const pending=new Map();
  function stop(message){
    if(worker){worker.onerror=worker.onmessageerror=worker.onmessage=null;worker.terminate();worker=null;}
    for(const job of pending.values()){clearTimeout(job.timer);job.reject(new Error(message));}
    pending.clear();
  }
  function connect(){
    worker=new WorkerClass(new URL("./black-deviation-sandbox-worker.js",import.meta.url),{type:"module"});
    worker.onmessage=({data})=>{
      const job=pending.get(data.id);if(!job)return;
      clearTimeout(job.timer);pending.delete(data.id);
      data.ok?job.resolve(data):job.reject(new Error(data.message));
    };
    worker.onerror=event=>stop(event.message||"The component worker stopped.");
    worker.onmessageerror=()=>stop("The component worker response could not be read.");
  }
  return {request:payload=>new Promise((resolve,reject)=>{
    if(closed){reject(new Error("Sandbox closed."));return;}
    if(!worker)connect();
    const id=++sequence;
    const timer=payload.kind==="release"?setTimeout(()=>stop("The White response worker timed out."),releaseTimeoutMs):null;
    pending.set(id,{resolve,reject,timer});
    try{worker.postMessage({...payload,id});}catch(error){stop(error.message);}
  }),destroy(){closed=true;stop("Sandbox closed.");}};
}

export function setupBlackDeviationSandbox({document:doc=globalThis.document,loadInventory,loadComponent,loadRelease,loadConfigurationPage,loadConfiguration,loadImages=true,analyzeExposed=analyzeExposedSquares}={}) {
  let client,pageClient,releaseClient;
  if(!loadInventory || !loadComponent) {
    client=createSandboxWorkerClient();
    loadInventory??=async()=>(await client.request({kind:"inventory"})).inventory;
    loadComponent??=(source,arrangementId)=>client.request({kind:"component",source,arrangementId});
  }
  loadRelease??=client?async context=>{releaseClient??=createSandboxWorkerClient();return (await releaseClient.request({kind:"release",context})).reply;}:
    async context=>chooseWhiteQueenReleaseResponse(new Map(context.board),context.options).reply;
  loadConfiguration??=client?(source,configuration)=>client.request({kind:"configuration",source,configuration}):null;
  loadConfigurationPage??=client?payload=>{pageClient??=createSandboxWorkerClient();return pageClient.request({kind:"configuration-page",...payload});}:null;
  const $=id=>doc.getElementById(id),canvas=$("sandbox-board"),ctx=canvas.getContext("2d",{alpha:false}),win=doc.defaultView??globalThis;
  const make=(tag,text="")=>{const node=doc.createElement(tag);node.textContent=text;return node;};
  let inventory=[],session=null,metadata=null,selected=null,activeQueen=null,busy=true,request=0,disposed=false,drag=null;
  const replayTimer = new ReplayTimer(800, playing => {
    $("sandbox-replay").textContent = playing ? "Pause replay" : "Replay turns";
  });
  let pageBusy=false,pageRequest=0,pageData=null,pageOffset=0;
  let camera={x:0,y:0,scale:24},width=800,height=600;const images=new Map();
  let renderFrame=null,viewport={left:0,top:0},hover=null,boardPieces=null,drawnRegions=null,regionLayers=[];
  let exposureView=null,exposurePosition=null;
  const restrictions=createCaptureRestrictionInspector({document:doc,prefix:"sandbox",onChange:draw,onLocate:focus});
  function prepareExposure(){
    if(!session)return;
    const signature=session.queens.map(queen=>queen.initial.join(",")).join(";");
    if(!exposurePosition||exposurePosition.board!==session.board||exposurePosition.cursor!==session.cursor||exposurePosition.turn!==session.turns[session.cursor-1]||exposurePosition.signature!==signature){
      exposurePosition={board:session.board,cursor:session.cursor,turn:session.turns[session.cursor-1],signature};
      exposureView=analyzeExposedView(metadata.template,{board:session.board,regions:metadata.regions,history:session.history},analyzeExposed);
    }
    $("sandbox-exposed-note").textContent=exposedSquareNote(exposureView);
  }
  const say=(text,error=false)=>{$("sandbox-status").textContent=text;$("sandbox-status").dataset.error=String(error);};
  function stopReplay(){replayTimer.stop();}
  function options(node,items,value) {
    node.replaceChildren(...items.map(([label,id])=>{const item=make("option",label);item.value=id;return item;}));node.value=value??items[0]?.[1]??"";
  }
  function selectedFields(at) {
    $("sandbox-from-x").value=at?String(at[0]):"";$("sandbox-from-y").value=at?String(at[1]):"";
  }
  function clearSelection() {
    drag=null;selected=null;selectedFields(null);
    $("sandbox-to-x").value="";$("sandbox-to-y").value="";
  }
  function setupFields() {
    const queen=session?.queens.find(item=>item.id===$("sandbox-setup-queen").value);
    if(queen){$("sandbox-setup-x").value=String(queen.initial[0]);$("sandbox-setup-y").value=String(queen.initial[1]);}
  }
  function selectQueen(queen, at, locate) {
    stopReplay();activeQueen=queen.id;selected=at;selectedFields(at);
    if(!queen.resident){$("sandbox-setup-queen").value=queen.id;setupFields();}
    if(locate)focus(at);
    refresh();
  }
  function stateQueenFields() {
    const value=$("sandbox-state-queen-stop").value;
    if(value){const at=point(value);$("sandbox-state-queen-x").value=String(at[0]);$("sandbox-state-queen-y").value=String(at[1]);}
  }
  function placeStateQueen(to) {
    if(busy||!session)return;stopReplay();
    const result=session.configureStateQueen(to,{restart:true});clearSelection();say(result.message,!result.ok||session.releaseStopped);
    if(result.ok&&to)focus(to);refresh();return result;
  }
  function cancelConfigurationPage(clear=false) {
    pageRequest++;pageClient?.destroy();pageClient=null;pageBusy=false;
    if(clear){pageData=null;pageOffset=0;$("sandbox-config-results").replaceChildren();options($("sandbox-config-select"),[]);}
    $("sandbox-config-status").textContent=clear?"Configurations are enumerated only when requested.":"Configuration work cancelled. No new test result was recorded.";refresh();
  }
  async function configurationPage(offset=0,audit=false) {
    if(!session||busy||pageBusy)return;
    if(!loadConfigurationPage){$("sandbox-config-status").textContent="The configuration worker is unavailable.";return;}
    const ticket=++pageRequest,source=$("sandbox-component").value;
    pageBusy=true;refresh();$("sandbox-config-status").textContent=audit?"Testing this page against local Black replies in a worker…":"Enumerating interior queen configurations…";
    try {
      const data=await loadConfigurationPage({source,arrangementId:$("sandbox-config-scope").value==="all"?null:$("sandbox-arrangement").value,
        offset,includeDeferredGuards:$("sandbox-config-guards").checked,audit,budget:$("sandbox-config-budget").value==="standard"?"standard":"quick"});
      if(disposed||ticket!==pageRequest)return;
      pageBusy=false;pageData=data.page;pageOffset=pageData.offset??offset;
      options($("sandbox-config-select"),pageData.configurations.map((configuration,index)=>[reviewOptionLabel(configuration.label,`configuration ${pageOffset+index+1}`),configuration.id]));
      const end=pageOffset+pageData.configurations.length;
      $("sandbox-config-status").textContent=pageData.total?`Showing configurations ${pageOffset+1}–${end} of ${pageData.total}. ${pageData.scope??"Each setup combines one queen square with a recorded Black arrangement."}`:"No empty interior queen squares are available in this selection.";
      if(data.results)$("sandbox-config-status").textContent+=` This run tested ${data.results.length} setups; ${Math.max(0,pageData.total-data.results.length)} configurations outside this page were not tested by this run.`;
      const setupNote=setupInventoryExplanation(data.setupInventory??pageData.setupInventory);
      if(setupNote)$("sandbox-config-status").textContent+=" "+setupNote;
      $("sandbox-config-results").replaceChildren(...(data.results??[]).map((result,index)=>{
        const coverage=result.coverage??{},item=make("li",`${pageOffset+index+1}. ${result.status??"Bounded result"}: ${coverage.endpoints??0} endpoints, ${coverage.failures??0} failures, ${coverage.unresolved??coverage.inconclusive??0} unresolved; ${coverage.blackMoves??0} Black replies tested.`);
        if(coverage.uniquePositions!==undefined)item.append(make("p",`${coverage.uniquePositions} distinct positions, ${coverage.transpositionHits??0} repeated positions reused, ${coverage.unexpandedStates??0} unexpanded states.`));
        for(const evidence of (result.cases??[]).slice(0,3)){
          item.append(make("p",`${evidence.status}: ${evidence.reason}`));
          if(evidence.criticalPawn)item.append(make("p",criticalPawnExplanation(evidence.criticalPawn,metadata.template)));
          if(evidence.witness?.length){const detail=make("details"),moves=make("ol");detail.append(make("summary","Observed move sequence"));
            for(const move of evidence.witness){
              if(move.pass&&move.side==="B")moves.append(make("li","Black: abstract pass (a move elsewhere; local board unchanged)."));
              else if(move.kind==="wait")moves.append(make("li","White: abstract wait (local board unchanged)."));
              else if(move.from&&move.to)moves.append(make("li",`${move.side==="B"?"Black":"White"}: ${moveText(move)}`));
            }detail.append(moves);item.append(detail);}
        }return item;
      }));refresh();
    } catch(error){if(ticket!==pageRequest||disposed)return;pageBusy=false;$("sandbox-config-status").textContent=`Configuration check failed: ${error.message}`;refresh();}
  }
  const screen=([x,y])=>[width/2+(x-camera.x)*camera.scale,height/2+(camera.y-y-1)*camera.scale];
  const coordinate=(x,y)=>[Math.floor(camera.x+(x-width/2)/camera.scale),Math.floor(camera.y-(y-height/2)/camera.scale)];
  function focus(at) {if(at){camera.x=at[0]+.5;camera.y=at[1]+.5;camera.scale=Math.max(18,Math.min(40,camera.scale));draw();}}
  function fit() {
    if(!session)return;
    const rect=canvas.getBoundingClientRect();width=Math.max(1,rect.width||800);height=Math.max(1,rect.height||600);
    const b={...session.bounds};for(const at of session.board.keys()){const [x,y]=point(at);b.minX=Math.min(b.minX,x);b.maxX=Math.max(b.maxX,x);b.minY=Math.min(b.minY,y);b.maxY=Math.max(b.maxY,y);}
    camera={x:(b.minX+b.maxX+1)/2,y:(b.minY+b.maxY+1)/2,scale:Math.max(.05,Math.min(40,width/(b.maxX-b.minX+7),height/(b.maxY-b.minY+7)))};draw();
  }
  function local() {
    if(!session)return;
    focus(selected??session.turns[session.cursor-1]?.black.to??session.queenPosition(activeQueen)
      ??point([...session.board].find(([,piece])=>piece.endsWith("B"))?.[0]??"0,0"));
  }
  function draw() {
    if(!ctx || disposed)return;
    if(!win.requestAnimationFrame){paint();return;}
    if(renderFrame!==null)return;
    renderFrame=win.requestAnimationFrame(()=>{renderFrame=null;if(!disposed)paint();});
  }
  function paint() {
    const rect=canvas.getBoundingClientRect();viewport=rect;width=Math.max(1,rect.width||800);height=Math.max(1,rect.height||600);
    const ratio=Math.min(win.devicePixelRatio??1,2);
    if(canvas.width!==Math.round(width*ratio) || canvas.height!==Math.round(height*ratio)){canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);}
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle="#25221e";ctx.fillRect(0,0,width,height);
    if(hover) {
      const at=coordinate(hover.x-(rect.left??0),hover.y-(rect.top??0)),piece=session?.board.get(key(at));
      const area=interiorAreaLabelAt(metadata?.regions,at);
      const exposure=$("sandbox-exposed").checked?exposedSquareLabel(exposureView,at):"";
      $("sandbox-coordinate").textContent=`Local square (${at})${area?` · ${area}`:""}${piece?` · ${piece.endsWith("B")?"Black":"White"} ${pieceName(piece)}`:""}${session?.stationaryPawns.has(key(at))?" · ordinary captures excluded; king captures and safe exposed defense allowed":""}${exposure?` · ${exposure}`:""}`;
      const restriction=restrictions.labelAt(at);if(restriction)$("sandbox-coordinate").textContent+=' · '+restriction;
    }
    $("sandbox-stationary-legend").hidden=!session?.stationaryPawns.size;
    if(!session){ctx.fillStyle="#d5cbb9";ctx.font="15px sans-serif";ctx.fillText(busy?"Preparing local component…":"Choose a component to begin.",24,42);return;}
    const stationary=session.stationaryPawns;
    const bottom=coordinate(0,height),top=coordinate(width,0),scale=camera.scale;
    const cell=(at,color)=>{const [x,y]=screen(at);if(x+scale<0 || y+scale<0 || x>width || y>height)return;ctx.fillStyle=color;ctx.fillRect(x,y,scale+.3,scale+.3);};
    if(scale>=4&&!paintCheckerboard(doc,ctx,{width,height,scale,origin:screen([0,0]),light:"#ead7b4",dark:"#aa825c"}))for(let x=bottom[0];x<=top[0];x++)for(let y=bottom[1];y<=top[1];y++)cell([x,y],(x+y)%2?"#aa825c":"#ead7b4");
    if($("sandbox-regions").checked && metadata?.regions) {
      const regions=metadata.regions;
      if(drawnRegions!==regions){drawnRegions=regions;regionLayers=[...interiorAreaLayers(regions,"66"),...[
        ["corridors","#3998e966"],["transit","#3bb98566"],["uncertain","#a27dd344"]
      ].map(([name,color])=>({color,runs:regions.runs?.[name],squares:regions[name]}))];}
      const bounds={minX:bottom[0],minY:bottom[1],maxX:top[0],maxY:top[1]};
      for(const layer of regionLayers) {
        ctx.fillStyle=layer.color;
        forEachVisibleRegionRun(layer,bounds,(y,left,right)=>{const [x,sy]=screen([left,y]);ctx.fillRect(x,sy,(right-left+1)*scale,scale);});
      }
      for(const {x,y,direction} of regions.entryRays??[])if(x>=bottom[0] && x<=top[0]) {
        const lo=direction>0?Math.max(bottom[1],y):bottom[1],hi=direction>0?top[1]:Math.min(top[1],y);
        if(lo<=hi){const [sx,sy]=screen([x,hi]);ctx.fillStyle="#3998e933";ctx.fillRect(sx,sy,scale,(hi-lo+1)*scale);}
      }
    }
    if($("sandbox-exposed").checked)paintExposedSquares(ctx,exposureView,{minX:bottom[0],maxX:top[0],minY:bottom[1],maxY:top[1]},screen,scale);
    const b=session.bounds,[bx,by]=screen([b.minX,b.maxY]);ctx.strokeStyle="#bb8d49";ctx.lineWidth=1.5;
    ctx.strokeRect(bx,by,(b.maxX-b.minX+1)*scale,(b.maxY-b.minY+1)*scale);
    const turn=session.turns[session.cursor-1];
    for(const [move,color] of [[turn?.black,"#e8a84488"],[turn?.white,"#61c9d477"]])if(move?.from)for(const at of [move.from,move.to])cell(at,color);
    if(session.stateQueenPosition)cell(session.stateQueenPosition,"#71cbdc99");
    if(selected && session.board.get(key(selected))?.endsWith("B")) {
      cell(selected,"#5eafd6aa");
      if(scale>=5) {
        const bounds={minX:bottom[0],maxX:top[0],minY:bottom[1],maxY:top[1]};
        for(const to of visibleSandboxMoves(session.board,selected,bounds)) {
          const [x,y]=screen(to);ctx.fillStyle="#164e5980";ctx.beginPath();ctx.arc(x+scale/2,y+scale/2,Math.max(2,scale*.1),0,Math.PI*2);ctx.fill();
        }
      }
    }
    if(drag?.to&&drag.moved&&drag.kind!=="pan")cell(drag.to,"#5eafd699");
    boardPieces??=[...session.board].map(([at,piece])=>[at,point(at),piece]);
    for(const [at,coords,piece] of boardPieces) {
      const [x,y]=screen(coords);if(x+scale<0 || y+scale<0 || x>width || y>height)continue;
      if(stationary.has(at)){ctx.fillStyle="#f478b655";ctx.fillRect(x,y,scale,scale);}
      const image=images.get(piece);
      if(image?.complete && image.naturalWidth)ctx.drawImage(image,x,y,scale,scale);
      else {ctx.fillStyle=piece.endsWith("W")?"#fff":"#111";ctx.strokeStyle=piece.endsWith("W")?"#222":"#ddd";ctx.lineWidth=1;ctx.fillRect(x+scale*.2,y+scale*.2,scale*.6,scale*.6);ctx.strokeRect(x+scale*.2,y+scale*.2,scale*.6,scale*.6);}
      if(stationary.has(at)){ctx.strokeStyle="#f478b6";ctx.lineWidth=Math.min(3,Math.max(1,scale*.08));ctx.strokeRect(x+scale*.06,y+scale*.06,scale*.88,scale*.88);}
    }
    restrictions.paint(ctx,{minX:bottom[0],maxX:top[0],minY:bottom[1],maxY:top[1]},screen,scale);
    if(scale>=12)for(const queen of session.queens) {
      const at=session.queenPosition(queen.id);if(!at)continue;
      const [x,y]=screen(at);ctx.font=`600 ${Math.max(9,Math.min(12,scale*.28))}px sans-serif`;
      ctx.fillStyle="#30261d";ctx.fillRect(x+scale*.6,y+scale*.66,scale*.55,scale*.4);ctx.fillStyle="#ffe2a3";ctx.fillText(queen.id,x+scale*.63,y+scale*.96);
    }
  }
  function refresh() {
    boardPieces=null;
    restrictions.setGeometry(metadata?.template,session?.arrangement.context,session?.policy.staticCaptureSquares);
    const ready=Boolean(session)&&!busy;
    $("sandbox-component").disabled=!inventory.length;$("sandbox-arrangement").disabled=!inventory.length;
    $("sandbox-undo").disabled=!ready || !session.canUndo;$("sandbox-redo").disabled=!ready || !session.canRedo;
    $("sandbox-reset").disabled=!ready;$("sandbox-replay").disabled=!ready || !session.turns.length;$("sandbox-start").disabled=!ready || !session.cursor;
    $("sandbox-pass").disabled=!ready || $("sandbox-setup").checked || Boolean(session?.outcome)||Boolean(session?.releaseComplete)||Boolean(session?.releaseStopped);
    $("sandbox-move").disabled=!ready || $("sandbox-setup").checked || Boolean(session?.outcome)||Boolean(session?.releaseComplete)||Boolean(session?.releaseStopped);
    $("sandbox-state-queen").disabled=!ready;$("sandbox-state-queen-place").disabled=!ready;
    $("sandbox-state-queen-form").hidden=!$("sandbox-state-queen").checked;
    $("sandbox-state-queen-locate").hidden=!session?.stateQueenPosition;
    $("sandbox-state-queen-locate").disabled=!ready;
    $("sandbox-config-browse").disabled=!ready||pageBusy;$("sandbox-config-cancel").disabled=!pageBusy;
    $("sandbox-config-previous").disabled=!ready||pageBusy||!pageData||pageOffset===0;
    $("sandbox-config-next").disabled=!ready||pageBusy||!pageData||pageData.complete||pageData.nextOffset===null||pageData.nextOffset===undefined;
    $("sandbox-config-load").disabled=!ready||pageBusy||!pageData?.configurations.length;
    $("sandbox-config-audit").disabled=!ready||pageBusy||!pageData?.configurations.length;
    $("sandbox-config-select").disabled=pageBusy||!pageData?.configurations.length;
    $("sandbox-config-limits").textContent=$("sandbox-config-budget").value==="standard"?
      "Standard budget: 32 expanded states, 256 Black replies, 24 plies and 64 planning nodes per configuration.":
      "Quick budget: 4 expanded states, 32 Black replies, 20 plies and 32 planning nodes per configuration.";
    $("sandbox-setup").disabled=!ready || !session.queens.some(queen=>!queen.resident);
    $("sandbox-setup-form").hidden=!$("sandbox-setup").checked;
    $("sandbox-legend").hidden=!$("sandbox-regions").checked || !metadata?.regions;
    renderRegionLegend(doc,$("sandbox-legend"),[...interiorAreaLayers(metadata?.regions),
      {label:"Entrance rays / squares",color:"#3998e9"},{label:"Allowed transit",color:"#3bb985"}]);
    $("sandbox-turn").textContent=busy?"Preparing experiment":session?.setupFailure?"Invalid setup":session?.outcome?`${session.outcome.winner==="W"?"White":"Black"} wins`:session?.releaseComplete?"Queen endpoint":session?.releaseStopped?"White stopped":$("sandbox-setup").checked?"Exterior setup":"Black to move";
    if(!session){exposureView=null;exposurePosition=null;draw();return;}
    if($("sandbox-exposed").checked)prepareExposure();
    const release=session.releaseStatus;
    $("sandbox-release-status").textContent=session.releaseComplete?"Local release complete. The first non-state White queen has moved. The victory march uses the assembled machine. Undo to inspect another Black response.":
      session.releaseStopped?`${session.setupFailure?"Invalid setup":"Stopped"}: ${release?.reason??"The prescribed White capture is unsafe."} Undo, Reset or select another setup. No win or loss is inferred.`:
      session.stateQueenOrigin?release?`${release.status??"Bounded local result"}: ${release.reason??session.turns[session.cursor-1]?.white?.reason??"Inspect the White response in the history."}`:
        "State queen probing is active. White immediately gives an eligible wall guardian the recapture when a gate bishop takes a White pawn, including when two original mobile gate bishops guard each other. The state queen can take an undefended gate bishop. Queen captures and captures of Black’s king keep priority.":
      $("sandbox-state-queen").checked?"Choose an empty interior square or a recorded local stop, then restart with the queen there.":"State queen probing is off. White uses the existing local capture policy.";
    $("sandbox-release-line").replaceChildren(...(release?.sequence??[]).map((move,index)=>make("li",`${index<(release.cursor??0)?"Played":"Planned"}: ${moveText(move)}`)));
    const guardianDiagnostic=guardianRejectionDiagnostic(release,moveText);
    const diagnostics=guardianDiagnostic?[guardianDiagnostic.note,...guardianDiagnostic.obstacles]:(release?.analysis?.violations??[]).map(releaseSafetyObstacle);
    $("sandbox-rule-diagnostics").replaceChildren(...diagnostics.map(text=>make("li",text)));
    $("sandbox-rule-diagnostics").hidden=!diagnostics.length;
    $("sandbox-relocation").hidden=!session.queens.length;
    $("sandbox-relocation").textContent=session.relocationUnlocked
      ?"Relocation is available until White's first actual response. Move a register queen between empty, unguarded exterior or entrance-ray squares; no setup toggle is needed."
      :"Exterior relocation is locked after White's first response. Legal moves remain available; Undo that response or Reset to unlock relocation.";
    $("sandbox-selection").textContent=selected?`${pieceName(session.board.get(key(selected)))} selected at (${selected}). Choose a destination, even after panning away.`:"Click a Black piece and its destination, or drag the piece. Drag empty board space to pan.";
    $("sandbox-queens").replaceChildren(...session.queens.map(queen=>{
      const at=session.queenPosition(queen.id),button=make("button",queen.id);button.type="button";
      button.setAttribute("aria-pressed",String(activeQueen===queen.id));button.append(make("span",at?`${queen.resident?"Resident · ":""}(${at})`:"Captured"));
      button.disabled=!ready||!at||($("sandbox-setup").checked&&queen.resident);
      button.onclick=()=>selectQueen(queen,at,true);return button;
    }));
    $("sandbox-history-count").textContent=`${session.cursor} / ${session.turns.length} turns`;
    $("sandbox-history").replaceChildren(...(session.turns.length?session.turns.map((turn,index)=>{
      const li=make("li"),button=make("button",`${turn.kind==="relocation"?"Relocate":"Black"} ${moveText(turn.black)}`);button.type="button";
      button.append(make("span",turn.kind==="relocation"?"Setup relocation · White did not move":turn.outcome?turn.outcome.reason:turn.white?.from?`White ${moveText(turn.white)}`:turn.white?.kind==="stopped"?`White stopped · ${turn.white.reason}`:"White passes · sandbox convention"));
      if(turn.releaseComplete)button.append(make("span","First non-state White queen move · endpoint reached"));
      else if(turn.white?.release)button.append(make("span",`${turn.white.release.status??"Release continuation"} · ${turn.white.reason??""}`));
      button.setAttribute("aria-current",session.cursor===index+1?"step":"false");button.onclick=()=>seek(index+1);li.append(button);return li;
    }):[make("li","No moves yet. Select a Black piece to begin.")]));draw();
  }
  function seek(cursor) {stopReplay();if(!session || busy)return;session.seek(cursor);clearSelection();refresh();local();say(session.releaseStopped?"White is stopped at this position. Undo or Reset to explore another branch.":cursor?`Showing the position after turn ${cursor}. Playing a new move here starts a new branch.`:"Starting setup restored. Redo or play a new move.");}
  function play(from,to,{pass=false}={}) {
    stopReplay();if(busy || !session || $("sandbox-setup").checked)return {ok:false};
    const context=session.queenReleaseRequest(from,to,{pass});
    if(context) {
      const active=session,ticket=request;busy=true;refresh();say("Checking the state queen's release continuation and Black replies…");
      return loadRelease(context).then(reply=>{
        if(disposed||session!==active||ticket!==request)return {ok:false,message:"The experiment changed before this response was ready."};
        busy=false;return finish(reply);
      }).catch(error=>{
        if(session===active&&ticket===request&&!disposed){busy=false;say(`White response check failed: ${error.message}`,true);refresh();}
        return {ok:false,message:error.message};
      });
    }
    return finish();
    function finish(releaseReply) {
    try {
      const result=session.play(from,to,{releaseReply,pass});say(result.message,!result.ok||session.releaseStopped);
      if(result.ok)clearSelection();refresh();return result;
    } catch(error){say(error.message,true);refresh();return {ok:false,message:error.message};}
    }
  }
  function place(to) {
    if(busy || !session || !$("sandbox-setup").checked)return;
    const result=session.placeQueen($("sandbox-setup-queen").value,to);say(result.message,!result.ok||session.releaseStopped);
    if(result.ok){activeQueen=$("sandbox-setup-queen").value;selected=[...to];selectedFields(to);setupFields();refresh();}
  }
  function click(at) {
    if(busy || !session)return;stopReplay();
    restrictions.inspect(at);
    if($("sandbox-setup").checked){
      const queen=session.queens.find(q=>!q.resident&&key(q.initial)===key(at));
      if(queen)selectQueen(queen,at,false);else place(at);
      return;
    }
    const piece=session.board.get(key(at));
    if(piece?.endsWith("B")) {
      selected=selected && key(selected)===key(at)?null:at;selectedFields(selected);refresh();
      say(selected?`Selected Black ${pieceName(piece)} at (${at}). Highlighted squares are legal local destinations.`:"Selection cleared.");return;
    }
    if(selected){$("sandbox-to-x").value=String(at[0]);$("sandbox-to-y").value=String(at[1]);play(selected,at);}
    else say(piece?"White's pieces are controlled by the local response policy. Select a Black piece.":"Select a Black piece first.");
  }
  async function chooseComponent(configuration=null) {
    releaseClient?.destroy();releaseClient=null;
    if(!configuration?.stateQueenOrigin){configuration=null;cancelConfigurationPage(true);}
    const ticket=++request;stopReplay();busy=true;session=null;metadata=null;clearSelection();$("sandbox-setup").checked=false;$("sandbox-state-queen").checked=false;refresh();say("Preparing this arrangement and its local White capture policy…");
    try {
      const data=configuration?await loadConfiguration($("sandbox-component").value,configuration):await loadComponent($("sandbox-component").value,$("sandbox-arrangement").value);
      if(ticket!==request || disposed)return;
      session=new BlackDeviationSession(data);metadata=data;busy=false;activeQueen=session.queens[0]?.id??null;
      if(configuration?.originalBlackArrangementId)$("sandbox-arrangement").value=configuration.originalBlackArrangementId;
      $("sandbox-state-queen").checked=Boolean(session.stateQueenOrigin);
      const exterior=session.queens.filter(queen=>!queen.resident),residents=session.queens.length-exterior.length;
      options($("sandbox-setup-queen"),exterior.map(queen=>[queen.id,queen.id]));setupFields();
      const stops=session.queenStops.filter(at=>!session.board.has(key(at))||(session.basePolicy.stateQueenOrigins??[]).some(origin=>key(origin)===key(at)));
      const queen=session.stateQueenPosition;
      const selectedStop=queen?stops.find(at=>key(at)===key(queen)):stops[0];
      options($("sandbox-state-queen-stop"),[["Custom interior square",""],...stops.map(at=>[`(${at})`,key(at)])],selectedStop?key(selectedStop):"");
      $("sandbox-state-queen-x").value=queen?String(queen[0]):"";$("sandbox-state-queen-y").value=queen?String(queen[1]):"";stateQueenFields();
      $("sandbox-queen-count").textContent=session.queens.length?`${session.queens.length} total: ${exterior.length} supplied outside${residents?`, ${residents} resident in the component`:""}. Select a queen to locate it.`:
        "Transition area: no register queens are supplied. Move its local Black pieces.";
      $("sandbox-scope").textContent=`${data.template.pieces.length.toLocaleString()} component pieces${data.arrangement.context?`, ${session.componentBoard.size.toLocaleString()} in the joined fixture`:""} · ${data.arrangement.label}`;
      $("sandbox-context").textContent=[...(data.context?.notes??[]),...(data.arrangement.assumptions??[]),...(data.arrangement.context?.assumptions??[])].filter((text,index,all)=>all.indexOf(text)===index).join(" ");
      $("sandbox-regions-note").textContent=[data.regions?.definition??data.regions?.caveat??"The region overlay is a geometric aid, not a proof of global reachability or of a winning strategy.",...(data.regions?.uncertainties??[])].join(" ");
      refresh();if(session.stateQueenPosition)focus(session.stateQueenPosition);else local();
      say(session.setupFailure?`Invalid setup: ${session.setupFailure.reason} Select another arrangement or inspect the rejected configuration.`:
        "Ready. Play any legal Black move; White plays its prescribed response or an explicit sandbox pass.",Boolean(session.setupFailure));
    } catch(error){if(ticket!==request || disposed)return;busy=false;say(`Could not prepare the component: ${error.message}`,true);refresh();}
  }
  function componentChanged() {
    const entry=inventory.find(item=>item.source===$("sandbox-component").value);
    options($("sandbox-arrangement"),(entry?.arrangements??[]).map(item=>[interiorArrangementLabel(item),item.id]));return chooseComponent();
  }
  $("sandbox-component").onchange=componentChanged;$("sandbox-arrangement").onchange=chooseComponent;
  $("sandbox-setup").onchange=()=>{stopReplay();if(!session)return;clearSelection();if($("sandbox-setup").checked){session.reset();activeQueen=$("sandbox-setup-queen").value;setupFields();say("New experiment: place an exterior queen, then turn setup off to play. No chess move is recorded.");}else say("Setup complete. Black may make a legal move.");
    if(session.setupFailure)say(`Invalid setup: ${session.setupFailure.reason} Select another setup to play.`,true);refresh();};
  $("sandbox-setup-queen").onchange=()=>{
    const queen=session?.queens.find(q=>q.id===$("sandbox-setup-queen").value);
    if(queen)selectQueen(queen,session.queenPosition(queen.id),true);
  };
  const numbers=ids=>ids.map(id=>$(id).value.trim()===""?NaN:Number($(id).value));
  $("sandbox-state-queen").onchange=()=>{
    if(busy||!session)return;
    if(!$("sandbox-state-queen").checked)placeStateQueen(null);
    else {const at=numbers(["sandbox-state-queen-x","sandbox-state-queen-y"]);if(at.every(Number.isSafeInteger))placeStateQueen(at);else refresh();}
  };
  $("sandbox-state-queen-stop").onchange=stateQueenFields;
  $("sandbox-state-queen-form").onsubmit=event=>{event.preventDefault();placeStateQueen(numbers(["sandbox-state-queen-x","sandbox-state-queen-y"]));};
  $("sandbox-state-queen-locate").onclick=()=>focus(session?.stateQueenPosition);
  $("sandbox-config-browse").onclick=()=>configurationPage(0);
  $("sandbox-config-previous").onclick=()=>configurationPage(Math.max(0,pageOffset-8));
  $("sandbox-config-next").onclick=()=>configurationPage(pageData?.nextOffset??0);
  $("sandbox-config-audit").onclick=()=>configurationPage(pageOffset,true);
  $("sandbox-config-cancel").onclick=()=>cancelConfigurationPage();
  $("sandbox-config-scope").onchange=()=>cancelConfigurationPage(true);$("sandbox-config-guards").onchange=()=>cancelConfigurationPage(true);
  $("sandbox-config-budget").onchange=()=>cancelConfigurationPage(true);
  $("sandbox-config-load").onclick=()=>{
    const configuration=pageData?.configurations.find(item=>item.id===$("sandbox-config-select").value);
    if(configuration&&loadConfiguration)return chooseComponent(configuration);
  };
  $("sandbox-setup-form").onsubmit=event=>{event.preventDefault();place(numbers(["sandbox-setup-x","sandbox-setup-y"]));};
  $("sandbox-move-form").onsubmit=event=>{event.preventDefault();play(numbers(["sandbox-from-x","sandbox-from-y"]),numbers(["sandbox-to-x","sandbox-to-y"]));};
  $("sandbox-pass").onclick=()=>play(null,null,{pass:true});
  $("sandbox-undo").onclick=()=>{if(session?.canUndo)seek(session.cursor-1);};$("sandbox-redo").onclick=()=>{if(session?.canRedo)seek(session.cursor+1);};
  $("sandbox-start").onclick=()=>seek(0);
  $("sandbox-reset").onclick=()=>{stopReplay();if(!session)return;session.reset();clearSelection();refresh();say(session.setupFailure?
    `Invalid setup: ${session.setupFailure.reason} Select another setup to play.`:"Experiment reset to this arrangement and its chosen exterior setup.",Boolean(session.setupFailure));};
  $("sandbox-replay").onclick=()=>{
    if(replayTimer.playing){stopReplay();return;}if(!session?.turns.length || busy)return;
    session.seek(0);clearSelection();
    replayTimer.play(() => {
      if (!session) return false;
      session.redo();refresh();local();say(`Replaying turn ${session.cursor} of ${session.turns.length}.`);
      return session.canRedo;
    });
  };
  $("sandbox-fit").onclick=fit;$("sandbox-local").onclick=local;$("sandbox-regions").onchange=refresh;
  $("sandbox-exposed").onchange=()=>{if($("sandbox-exposed").checked)prepareExposure();$("sandbox-exposed-note").hidden=!$("sandbox-exposed").checked;draw();};
  const zoom=(factor,pointer=drag)=>{
    const scale=Math.min(90,Math.max(.05,camera.scale*factor));
    if(scale===camera.scale)return;
    const dx=Number.isFinite(pointer?.x)?pointer.x-(viewport.left??0)-width/2:0;
    const dy=Number.isFinite(pointer?.y)?pointer.y-(viewport.top??0)-height/2:0;
    Object.assign(camera,zoomBoardCamera(camera,scale,dx,dy));
    if(drag)drag.zoomed=true;
    draw();
  };
  $("sandbox-zoom-in").onclick=()=>zoom(1.3);$("sandbox-zoom-out").onclick=()=>zoom(1/1.3);
  const cameraKeys=event=>boardCameraShortcut(event,{pan:(dx,dy)=>{
    camera.x+=dx*80/camera.scale;camera.y+=dy*80/camera.scale;draw();
  },zoom,fit});
  doc.addEventListener?.("keydown",cameraKeys);
  canvas.addEventListener("wheel",event=>{event.preventDefault();zoom(Math.exp(-event.deltaY*.001),{x:event.clientX,y:event.clientY});},{passive:false});
  canvas.addEventListener("pointerdown",event=>{
    if(drag)return;
    stopReplay();viewport=canvas.getBoundingClientRect();width=Math.max(1,viewport.width||800);height=Math.max(1,viewport.height||600);
    const at=coordinate(event.clientX-viewport.left,event.clientY-viewport.top);
    const setup=$("sandbox-setup").checked,queen=!busy&&setup&&session?.queens.find(q=>!q.resident&&key(q.initial)===key(at));
    const piece=!busy&&!setup&&session?.board.get(key(at))?.endsWith("B");
    if(queen)selectQueen(queen,at,false);
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,moved:false,kind:queen?"setup":piece?"piece":"pan",from:at};
    canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener("pointermove",event=>{
    const at=coordinate(event.clientX-viewport.left,event.clientY-viewport.top);
    if(drag && drag.id===event.pointerId) {
      drag.moved ||= Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)>4;
      if(drag.moved) {
        if(drag.kind!=="pan"){selected=drag.from;selectedFields(selected);drag.to=at;}
        else {camera.x-=(event.clientX-drag.x)/camera.scale;camera.y+=(event.clientY-drag.y)/camera.scale;}
      }
      drag.x=event.clientX;drag.y=event.clientY;
    }
    hover={x:event.clientX,y:event.clientY};draw();
  });
  canvas.addEventListener("pointerup",event=>{
    if(!drag||drag.id!==event.pointerId)return;
    const completed=drag;drag=null;
    viewport=canvas.getBoundingClientRect();width=Math.max(1,viewport.width||800);height=Math.max(1,viewport.height||600);
    const to=coordinate(event.clientX-viewport.left,event.clientY-viewport.top);
    if(completed.kind==="setup"&&completed.moved)place(to);
    else if(completed.kind==="piece"&&completed.moved)play(completed.from,to);
    else if(!completed.moved&&!completed.zoomed)click(to);
  });
  const cancelPointer=event=>{if(drag?.id===event.pointerId)drag=null;};
  canvas.addEventListener("pointercancel",cancelPointer);canvas.addEventListener("lostpointercapture",cancelPointer);
  canvas.addEventListener("keydown",event=>{if(event.key==="ArrowLeft"){event.preventDefault();$("sandbox-undo").onclick();}else if(event.key==="ArrowRight"){event.preventDefault();$("sandbox-redo").onclick();}else if(event.key==="Escape"){clearSelection();refresh();}});
  win.addEventListener?.("resize",draw);
  win.addEventListener?.("scroll",draw,{passive:true});
  if(loadImages && win.Image)for(const [piece,src] of Object.entries(pieceSources)){const image=new win.Image();image.onload=draw;images.set(piece,image);image.src=src;}
  const ready=(async()=>{try{inventory=(await loadInventory()).filter(item=>item.arrangements?.length);if(disposed)return;options($("sandbox-component"),inventory.map(item=>[reviewOptionLabel(componentLabel(item.source),`${item.arrangements.length} arrangements`),item.source]));await componentChanged();}
    catch(error){if(!disposed){busy=false;say(`Sandbox unavailable: ${error.message}`,true);refresh();}}})();
  draw();
  return {ready,play,pass:()=>play(null,null,{pass:true}),click,seek,fit,get session(){return session;},get busy(){return busy;},
    destroy(){disposed=true;doc.removeEventListener?.("keydown",cameraKeys);restrictions.destroy();request++;pageRequest++;stopReplay();if(renderFrame!==null)win.cancelAnimationFrame?.(renderFrame);renderFrame=null;client?.destroy();pageClient?.destroy();releaseClient?.destroy();win.removeEventListener?.("resize",draw);win.removeEventListener?.("scroll",draw);}};
}

if(typeof document!=="undefined" && document.getElementById("sandbox-board"))setupBlackDeviationSandbox();
