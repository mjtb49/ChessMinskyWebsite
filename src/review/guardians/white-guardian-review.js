import {pieceSources} from "../../ui/cburnett-pieces.js";
import {boardCameraShortcut,zoomBoardCamera} from "../../ui/board-camera-shortcuts.js";
import {WhiteGuardianModel,guardianPieceName,guardianRoleName,guardianRuleName} from "../../strategy/white/white-guardian-model.js";
import {deviationRegions} from "../../analysis/components/black-deviation-regions.js";
import {reviewOptionLabel} from "../../ui/review-labels.js";
import {createCaptureRestrictionInspector} from "../../ui/capture-restriction-view.js";
import {interiorAreaLayers,interiorAreaLabelAt,interiorArrangementLabel,renderRegionLegend,paintCheckerboard,forEachVisibleRegionRun} from "../../ui/interior-area-view.js";
import {analyzeExposedSquares} from "../../strategy/white/exposed-squares.js";
import {analyzeExposedView,exposedSquareView,paintExposedSquares,exposedSquareNote,exposedDefenseSafetyNote,exposedDefenseCategory,designatedExposedDefenders,exposedSquareLabel,exposedSquareInInventory,originalExposedDefense,exposedRequirementNote,EXPOSED_CATEGORY_DEFINITIONS} from "../../ui/exposed-square-view.js";

const key=at=>at.join(","),coordinate=at=>`(${at[0]}, ${at[1]})`;
const pieceLabel=actor=>`${guardianPieceName(actor.piece)} ${coordinate(actor.origin)}${actor.enabled?"":" · excluded"}`;

export function guardianWorkerClient(WorkerClass=globalThis.Worker) {
  const worker=new WorkerClass(new URL("./white-guardian-review-worker.js",import.meta.url),{type:"module"});
  let sequence=0,closed=false;const pending=new Map();
  worker.onmessage=({data})=>{
    const task=pending.get(data.id);if(!task)return;pending.delete(data.id);
    if(data.ok)task.resolve(data);else task.reject(new Error(data.message??"Guardian compilation failed."));
  };
  function close(message){
    if(closed)return;
    closed=true;worker.terminate();
    for(const task of pending.values())task.reject(new Error(message));
    pending.clear();
  }
  worker.onerror=event=>close(event.message??"Guardian worker failed.");
  worker.onmessageerror=()=>close("Could not read the guardian worker response.");
  return {
    request(payload){return new Promise((resolve,reject)=>{
      if(closed){reject(new Error("Guardian worker is closed."));return;}
      const id=++sequence;pending.set(id,{resolve,reject});
      try{worker.postMessage({id,...payload});}catch(error){pending.delete(id);reject(error);}
    });},
    destroy(){close("Guardian inspector closed.");}
  };
}

export function setupWhiteGuardianReview({document:doc=globalThis.document,loadInventory,loadComponent,loadImages=true,analyzeExposed=analyzeExposedSquares}={}) {
  const $=id=>doc.getElementById(`guardian-${id}`),win=doc.defaultView??globalThis;
  const canvas=$("board"),ctx=canvas.getContext("2d",{alpha:false});
  let client;
  if(!loadInventory||!loadComponent)client=guardianWorkerClient();
  loadInventory??=async()=>(await client.request({kind:"inventory"})).inventory;
  loadComponent??=({source,arrangementId})=>client.request({kind:"component",source,arrangementId});
  let inventory=[],model=null,generation=0,destroyed=false,hover=null,drag=null,renderedFilter=null;
  let defendedLimit=40,defendedActor=null;
  let regions=null,areaLayers=[],frame=null,coverage=null;
  let exposureView=null;
  const restrictions=createCaptureRestrictionInspector({document:doc,prefix:"guardian",onChange:draw,onLocate:focus});
  let viewWidth=800,viewHeight=600,viewportRect=null;
  const camera={x:0,y:0,scale:12},images=new Map();
  const viewport=(fresh=false)=>{
    if(fresh||!viewportRect)viewportRect=canvas.getBoundingClientRect();
    viewWidth=viewportRect.width||800;viewHeight=viewportRect.height||600;return viewportRect;
  };
  const size=()=>{viewport();return {width:viewWidth,height:viewHeight};};
  // Share one layout measurement across an input burst and its paint. Commit
  // events and resize/scroll refresh it; the next frame never inherits it.
  const screen=at=>[viewWidth/2+(at[0]-camera.x)*camera.scale,viewHeight/2+(camera.y-at[1]-1)*camera.scale];
  const cell=(x,y)=>[Math.floor(camera.x+(x-viewWidth/2)/camera.scale),Math.floor(camera.y-(y-viewHeight/2)/camera.scale)];
  const message=text=>{$("status").textContent=text;};
  const option=(value,label)=>{const node=doc.createElement("option");node.value=value;node.textContent=label;return node;};
  function prepareExposure(){
    if(!model)return;
    if(!model.exposure){exposureView=analyzeExposedView(model.template,{board:model.board,regions},analyzeExposed);model.setExposure(exposureView.analysis);}
    if(exposureView?.analysis!==model.exposure)exposureView=exposedSquareView(model.exposure,{originalAnalysis:exposureView?.originalAnalysis??model.exposure});
    $("exposed-note").textContent=exposedSquareNote(exposureView);
  }
  function draw() {
    if(destroyed||frame!==null)return;
    if(win.requestAnimationFrame)frame=win.requestAnimationFrame(()=>{frame=null;paintFrame();});
    else paintFrame();
  }
  function paintFrame() {
    if(destroyed)return;
    const {width,height}=size(),dpr=Math.min(win.devicePixelRatio||1,2);viewportRect=null;
    const physical=[Math.round(width*dpr),Math.round(height*dpr)];
    if(canvas.width!==physical[0])canvas.width=physical[0];if(canvas.height!==physical[1])canvas.height=physical[1];
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle="#242622";ctx.fillRect(0,0,width,height);
    if(!model)return;
    const low=cell(0,height),high=cell(width,0),scale=camera.scale;
    const visible=at=>at[0]>=low[0]-1&&at[0]<=high[0]+1&&at[1]>=low[1]-1&&at[1]<=high[1]+1;
    const paint=(at,color,inset=0)=>{if(!visible(at))return;const [x,y]=screen(at);ctx.fillStyle=color;ctx.fillRect(x+inset,y+inset,Math.max(1,scale-2*inset),Math.max(1,scale-2*inset));};
    const outline=(at,color,line=2)=>{if(!visible(at))return;const [x,y]=screen(at);ctx.strokeStyle=color;ctx.lineWidth=line;ctx.strokeRect(x+1,y+1,Math.max(1,scale-2),Math.max(1,scale-2));};
    // Bound iteration by viewport size, including when a coordinate near the
    // integer precision limit cannot advance by one with x++.
    if(scale>=4&&!paintCheckerboard(doc,ctx,{width,height,scale,origin:screen([0,0]),light:"#48493e",dark:"#3a3b32"}))
      for(let ix=0;ix<=Math.ceil(width/scale)+1;ix++)for(let iy=0;iy<=Math.ceil(height/scale)+1;iy++) {
      const x=low[0]+ix,y=low[1]+iy;paint([x,y],(x+y)%2?"#3a3b32":"#48493e");
    }
    $("interior-legend").hidden=!$("interiors").checked;
    if($("interiors").checked)for(const layer of areaLayers)forEachVisibleRegionRun(layer,
      {minX:low[0],maxX:high[0],minY:low[1],maxY:high[1]},(y,left,right)=>{
      const [x,sy]=screen([left,y]);ctx.fillStyle=layer.color;ctx.fillRect(x,sy,(right-left+1)*scale,scale);
    });
    if($("exposed").checked||model.mode==="exposed")paintExposedSquares(ctx,exposureView,{minX:low[0],maxX:high[0],minY:low[1],maxY:high[1]},screen,scale);
    const [bx,by]=screen([0,model.template.height-1]);
    ctx.strokeStyle="#d3c5a253";ctx.lineWidth=1;ctx.strokeRect(bx,by,model.template.width*scale,model.template.height*scale);
    if(coverage?.model!==model||coverage.selected!==model.selected||coverage.mode!==model.mode)
      coverage={model,selected:model.selected,mode:model.mode,squares:model.squares(),
        current:model.mode==="support"?new Set(model.squares(model.selected,"current").map(key)):null};
    if(model.mode==="support") {
      for(const at of coverage.squares)paint(at,coverage.current.has(key(at))?"#62c8a76b":"#78b7ca63");
    } else for(const at of coverage.squares)paint(at,model.mode==="current"?"#62c8a76b":"#78b7ca63");
    for(const actor of model.actors)if(!actor.enabled)paint(actor.origin,"#ff986638");
    for(const actor of model.actors)if(actor.restriction==="never-capture")paint(actor.origin,"#f478b638");
    if(model.actor)paint(model.actor.origin,"#d8a73e9c");
    if(model.target)paint(model.target,"#b59bef70");
    for(const [px,py,piece] of model.pieceEntries) {
      const point=[px,py];if(!visible(point))continue;
      const [x,y]=screen(point),img=images.get(piece);
      if(img&&scale>=5)ctx.drawImage(img,x,y,scale,scale);
      else {ctx.fillStyle=piece.endsWith("W")?"#f0eadb":"#171c19";const inset=scale>=5?scale*.13:0;ctx.fillRect(x+inset,y+inset,Math.max(1,scale-2*inset),Math.max(1,scale-2*inset));}
    }
    for(const actor of model.actors)if(actor.restriction==="never-capture")outline(actor.origin,"#f478b6",Math.min(3,Math.max(1,scale/8)));
    if(model.actor)outline(model.actor.origin,"#f3c873",Math.min(3,Math.max(1,scale/8)));
    if(model.target) {
      outline(model.target,"#d3b5ff",3);
      if(model.mode!=="exposed"||exposedDefenseCategory(model.exposure?.defenses.get(key(model.target)))!=="unsafe")
        for(const id of model.guardians)if(model.actors[id])outline(model.actors[id].origin,"#baa0ec",1.5);
    }
    // Keep the excluded-role badge visible even when selection or target
    // overlays cover its background. Stationary pawns retain their rose mark.
    for(const actor of model.actors)if(!actor.enabled&&visible(actor.origin)) {
      const [x,y]=screen(actor.origin),side=Math.max(1,Math.min(9,scale*.24));
      ctx.fillStyle="#ff9866";ctx.fillRect(x+scale-side-1,y+1,side,side);
    }
    if(model.mode==="exposed"&&scale>=8)for(const [index,defender] of designatedExposedDefenders(model.exposure?.defenses.get(key(model.target??[]))).entries()){
      if(!visible(defender.from))continue;const [x,y]=screen(defender.from),side=Math.min(18,scale*.55);
      ctx.fillStyle="#123b29";ctx.fillRect(x,y,side,side);ctx.fillStyle="#fff";ctx.font=`bold ${Math.max(8,side*.8)}px sans-serif`;ctx.fillText(String(index+1),x+2,y+side-2);
    }
    restrictions.paint(ctx,{minX:low[0],maxX:high[0],minY:low[1],maxY:high[1]},screen,scale);
    if(hover)outline(hover,"#ffffff88",1);
    if(scale>=35 && hover) {
      const [x,y]=screen(hover);ctx.font="10px ui-monospace, monospace";ctx.fillStyle="#ffffff";ctx.fillText(key(hover),x+3,y+scale-4);
    }
    if(hover){const occupant=model.board.get(key(hover)),area=interiorAreaLabelAt(regions,hover);
      const exposure=exposedSquareLabel(exposureView,hover);
      $("coordinate").textContent=`${coordinate(hover)}${area?` · ${area}`:""}${occupant?` · ${occupant.endsWith("W")?"White":"Black"} ${guardianPieceName(occupant.replace(/B$/,"W")).toLowerCase()}`:" · empty"}${exposure?` · ${exposure}`:""}`;}
      const restriction=restrictions.labelAt(hover);if(restriction)$("coordinate").textContent+=' · '+restriction;
    const label=`${model.template.source}. ${model.actor?pieceLabel(model.actor)+", "+guardianRoleName(model.actor):"No White piece selected"}. ${coverage.squares.length} ${model.mode} guarded squares. Drag to pan; arrow keys pan; plus and minus zoom; F fits; N and P cycle White pieces. Coordinate form and target list provide the same inspection without the canvas.`;
    if(label!==canvas.getAttribute?.("aria-label"))canvas.setAttribute("aria-label",label);
  }
  function fit() {
    if(!model)return;
    const {width,height}=size(),b=model.bounds;
    camera.x=(b.minX+b.maxX+1)/2;camera.y=(b.minY+b.maxY+1)/2;
    camera.scale=Math.max(.05,Math.min(40,(width-56)/(b.maxX-b.minX+5),(height-140)/(b.maxY-b.minY+5)));draw();
  }
  function focus(at) {if(!at)return;camera.x=at[0]+.5;camera.y=at[1]+.5;camera.scale=Math.max(18,Math.min(42,camera.scale));draw();}
  function zoom(factor,px,py) {
    const {width,height}=size(),rect=viewport();
    const scale=Math.max(.05,Math.min(100,camera.scale*factor));
    if(scale===camera.scale)return;
    px??=drag?drag.x-rect.left:width/2;py??=drag?drag.y-rect.top:height/2;
    Object.assign(camera,zoomBoardCamera(camera,scale,px-width/2,py-height/2));
    if(drag)drag.zoomed=true;
    draw();
  }
  function targetDetails() {
    if(model?.target)restrictions.inspect(model.target);
    $("target-list").replaceChildren();$("target-note").textContent="";
    if(!model?.target){$("target").textContent="Click a target square to list its guardians in capture priority order.";return;}
    if(model.mode==="exposed"){
      const record=model.exposure?.defenses.get(key(model.target)),exposed=model.exposure?.exposed.has(key(model.target));
      const original=originalExposedDefense(exposureView,model.target),category=exposedDefenseCategory(original);
      const inInventory=exposedSquareInInventory(exposureView,model.target);
      $("target").textContent=exposed?`Exposed target ${coordinate(model.target)} · original classification: ${category}${category==="unsafe"?"; Black-queen captures forbidden":""}. ${exposedRequirementNote(original)} Current remaining safe successive defenders: ${record?.defenders?.length??0}.`:inInventory?`${coordinate(model.target)} is not an exposed square in the original component geometry.`:`${coordinate(model.target)} is outside the exposure inventory; no designation is claimed.`;
      if(exposed&&category!=="unsafe")for(let index=0;index<(original?.requiredDefenders??5);index++){
        const defender=designatedExposedDefenders(record)[index],li=doc.createElement("li");
        if(defender){const button=doc.createElement("button");button.textContent=`${guardianPieceName(defender.piece)} ${coordinate(defender.from)}`;
          button.onclick=()=>{const actor=model.actorAt.get(key(defender.from));if(actor!==undefined)model.selectActor(actor);render();focus(defender.from);};li.append(button);}
        else li.textContent="No further defender available";
        $("target-list").append(li);
      }
      const safeSequence="When no legal Black-king capture is available, capture a Black queen here with a safe actual capturer. "+
        "Numbers show how many defenders can safely recapture in succession from this position. "+
        "For a register capture, White tries current occupants of the original designated squares in order, then other safe capturers. "+
        "During the victory march, a register that just took a non-state White queen gives safe queen recaptures priority. "+
        "The original classification stays fixed as defenders move or are captured. Defender depletion alone records no audit failure. Each capture must preserve original Black immobility through the next local reply. "+
        "Click a defender to highlight its assigned exposed squares. ";
      $("target-note").textContent=(exposed?(category==="unsafe"?exposedDefenseSafetyNote(record)+` Geometric defenders: ${record?.geometricDefenderCount??0}; safe diagnostic prefix: ${record?.defenders?.length??0}. That prefix is not a designated capture sequence.`:safeSequence+exposedDefenseSafetyNote(record)):inInventory?"No exposed-square capture rule is assigned here. ":"This finite inventory does not determine the target's exposure or capture safety. ")+" "+EXPOSED_CATEGORY_DEFINITIONS;return;
    }
    const target=model.target,occupant=model.targetOccupant,guardians=model.guardians,b=model.policy.bounds,details=model.guardianDetails();
    $("target").textContent=`Target ${coordinate(target)} · ${occupant?`${occupant.endsWith("W")?"White":"Black"} ${guardianPieceName(occupant.replace(/B$/,"W")).toLowerCase()}`:"empty"} · ${guardians.length} ${model.mode} guardian${guardians.length===1?"":"s"}.`;
    for(const {actorIndex:id,blockers,direct} of details) {
      const actor=model.actors[id],li=doc.createElement("li"),button=doc.createElement("button"),name=doc.createElement("span"),detail=doc.createElement("small");
      name.textContent=pieceLabel(actor);detail.textContent=direct?`${guardianRoleName(actor)} · direct coverage`:
        `${guardianRoleName(actor)} · behind ${blockers.length} blocker${blockers.length===1?"":"s"}: ${blockers.map(item=>coordinate(item.at)).join(" → ")}`;button.append(name,detail);
      button.onclick=()=>{model.selectActor(id);render();focus(actor.origin);message(`Selected ${pieceLabel(actor)} from target capture priority.`);};
      li.append(button);$("target-list").append(li);
    }
    const outside=target[0]<b.minX||target[0]>b.maxX||target[1]<b.minY||target[1]>b.maxY;
    $("target-note").textContent=(outside?"Outside the finite guard drawing. The target query still follows the full capture rules. ":"")+
      (model.mode==="potential"?"Potential order ignores intervening blockers. A candidate here is not necessarily a legal capture in this arrangement.":
      model.mode==="support"?"Wall support includes reserve guardians behind friendly pieces; each listed blocker must first leave or be captured. Black blockers stop this coverage. Only direct coverage can respond now. Friendly pieces are defended, not legal White capture targets.":
      occupant?.endsWith("W")?"This White piece is defended by the listed guardians. Friendly pieces are not legal White capture targets.":
      occupant?.endsWith("B")?"The list shows current geometric captures in policy order. Runtime also checks original actor identity and which Black move is being answered.":
      "These guardians cover the empty target square. A capture requires an eligible Black piece to occupy it.");
  }
  function defendedDetails() {
    $("defended-list").replaceChildren();
    if(!model?.actor){$("defended-summary").textContent="No selected guardian.";$("defended-more").hidden=true;return;}
    if(defendedActor!==model.selected){defendedActor=model.selected;defendedLimit=40;}
    if(model.mode==="exposed"){
      const squares=model.squares();$("defended-summary").textContent=`${squares.length} exposed squares assigned to this defender in the ordered capture sequences.`;
      for(const at of squares.slice(0,defendedLimit)){const li=doc.createElement("li"),button=doc.createElement("button");button.textContent=`Exposed target ${coordinate(at)}`;
        button.onclick=()=>{model.inspect(at,{pick:"target"});render();focus(at);};li.append(button);$("defended-list").append(li);}
      $("defended-more").hidden=squares.length<=defendedLimit;$("defended-more").textContent=`Show more (${Math.min(defendedLimit,squares.length)} of ${squares.length})`;return;
    }
    const pieces=model.guardedPieces,direct=pieces.filter(item=>item.direct).length;
    $("defended-summary").textContent=`${direct} White pieces defended directly · ${pieces.length-direct} behind friendly blockers. Reserve support becomes available only after blockers clear.`;
    for(const item of pieces.slice(0,defendedLimit)) {
      const li=doc.createElement("li"),button=doc.createElement("button");
      button.textContent=`${guardianPieceName(item.piece)} ${coordinate(item.at)} · ${item.direct?"direct":"reserve support"}`;
      button.onclick=()=>{model.inspect(item.at,{pick:"target"});render();focus(item.at);message(`Inspecting the guardians of ${guardianPieceName(item.piece).toLowerCase()} ${coordinate(item.at)}.`);};
      li.append(button);$("defended-list").append(li);
    }
    $("defended-more").hidden=pieces.length<=defendedLimit;$("defended-more").textContent=`Show more (${Math.min(defendedLimit,pieces.length)} of ${pieces.length})`;
  }
  function render() {
    const active=!!model,visible=model?.visibleActors??[];
    for(const id of ["filter","actor","previous","next","focus","find"])$(id).disabled=!active||(["actor","previous","next","focus"].includes(id)&&!visible.length);
    if(!model){$("actor").replaceChildren();$("piece-title").textContent="Loading arrangement…";$("role").textContent="";$("rule").textContent="";$("enabled").textContent="";$("count").textContent="";$("square-count").textContent="—";$("squares").textContent="No piece selected.";$("target-list").replaceChildren();$("target").textContent="";$("target-note").textContent="";defendedDetails();draw();return;}
    $("filter").value=model.filter;$("mode").value=model.mode;
    $("count").textContent=`${visible.length} of ${model.actors.length}`;
    if(renderedFilter!==model.filter) {$("actor").replaceChildren(...visible.map(id=>option(String(id),pieceLabel(model.actors[id]))));renderedFilter=model.filter;}
    $("actor").value=model.selected===null?"":String(model.selected);
    const actor=model.actor;
    $("piece-title").textContent=actor?pieceLabel(actor):"No White pieces in this selection";
    $("role").textContent=actor?guardianRoleName(actor):"Try another piece filter or component.";
    $("role-tag").textContent=actor?.enabled===false?"Excluded actor":"Derived capture role";
    $("rule").textContent=actor?guardianRuleName(actor):"";
    const sourceNote=actor?.componentSource&&!actor.enabled&&actor.reason
      ?`From ${actor.componentSource.replace(/\.txt$/,"")}, translated by ${coordinate(actor.componentOrigin)}. This restriction uses that template's coordinates: `:"";
    $("enabled").textContent=actor?(actor.enabled?"This guardian keeps its identity and capture priority after moving.":sourceNote+(actor.reason??"The state queen follows the machine route; it is not a fixed capture guardian. No guard overlay is assigned.")):"";
    if(actor?.role==="stationary-pawn")$("enabled").textContent+=" This is an ordinary-policy restriction; legal king captures and safe exposed-square defense are allowed separately.";
    if(actor&&!actor.enabled&&model.mode==="exposed")$("enabled").textContent="Excluded from ordinary guardian captures. Physical exposed-square defense is a separate, earlier response rule and may still assign this piece a capture.";
    $("square-count").textContent=String(model.squares().length);
    $("squares").textContent=model.squares().map(coordinate).join(" · ")||"No capture-policy coverage for this selection.";
    $("square-label").textContent=model.mode==="exposed"?"exposed squares assigned to this defender":model.mode==="current"?"currently guarded squares shown":model.mode==="support"?"direct and reserve support squares shown":"potential squares shown after blockers vacate";
    $("pick-piece").setAttribute("aria-pressed",String(model.pick==="piece"));$("pick-target").setAttribute("aria-pressed",String(model.pick==="target"));
    targetDetails();defendedDetails();draw();
  }
  async function chooseComponent({resetArrangement=false}={}) {
    const ticket=++generation,source=$("component").value,item=inventory.find(item=>item.source===source);
    if(!item)return;
    if(resetArrangement){$("arrangement").replaceChildren(...item.arrangements.map(a=>option(a.id,interiorArrangementLabel(a))));$("arrangement").value=item.arrangements[0]?.id??"";}
    const arrangementId=$("arrangement").value;
    model=null;restrictions.setGeometry(null);regions=null;areaLayers=[];$("interior-legend").replaceChildren();hover=null;renderedFilter=null;defendedActor=null;$("arrangement").disabled=true;render();message("Deriving White capture roles for this arrangement…");
    try {
      const payload=await loadComponent({source,arrangementId});if(destroyed||ticket!==generation)return;
      const mode=$("mode").value;model=new WhiteGuardianModel(payload);if(mode)model.setMode(mode);exposureView=null;$("arrangement").disabled=item.arrangements.length<2;
      regions=payload.regions??deviationRegions(payload.template);areaLayers=interiorAreaLayers(regions);
      restrictions.setGeometry(model.template,model.arrangement?.context,model.policy.staticCaptureSquares);
      if($("exposed").checked||model.mode==="exposed")prepareExposure();
      renderRegionLegend(doc,$("interior-legend"),areaLayers);
      const filters=[["all","All White pieces",model.actors.length],
        ["queensW","Queens",model.actors.filter(actor=>actor.piece==="queensW").length],
        ["pawnsW","Pawns",model.actors.filter(actor=>actor.piece==="pawnsW").length],
        ["other","Rooks, bishops, knights and kings",model.actors.filter(actor=>!["queensW","pawnsW"].includes(actor.piece)).length],
        ["excluded","Excluded from capture policy",model.actors.filter(actor=>!actor.enabled).length]];
      $("filter").replaceChildren(...filters.filter(([value,,count])=>value==="all"||count).map(([value,label,count])=>option(value,reviewOptionLabel(label,count))));
      $("arrangement-note").textContent=(payload.arrangement?interiorArrangementLabel(payload.arrangement,regions):"Initial template")+(payload.arrangement?.context?" · joined fixture":"");
      $("coordinate").textContent="Local component coordinates";render();fit();message(`${model.actors.length} White pieces · read-only component view. Select a piece to inspect its capture role.`);
    }catch(error){if(destroyed||ticket!==generation)return;$("arrangement").disabled=item.arrangements.length<2;$("piece-title").textContent="Arrangement unavailable";message(error.message);}
  }
  $("component").onchange=()=>chooseComponent({resetArrangement:true});$("arrangement").onchange=()=>chooseComponent();
  $("filter").onchange=()=>{if(!model)return;model.setFilter($("filter").value);render();};
  $("actor").onchange=()=>{if(model?.selectActor(Number($("actor").value))){model.inspect(model.actor.origin);render();focus(model.actor.origin);}};
  const cycle=delta=>{if(model?.cycle(delta)){model.inspect(model.actor.origin);render();focus(model.actor.origin);message(`Selected ${pieceLabel(model.actor)}.`);}};
  $("previous").onclick=()=>cycle(-1);$("next").onclick=()=>cycle(1);$("focus").onclick=()=>focus(model?.actor?.origin);
  $("mode").onchange=()=>{if(!model)return;model.setMode($("mode").value);if(model.mode==="exposed")prepareExposure();render();message(model.mode==="exposed"?"Select an exposed target for its defense category and available numbered defenders. Purple unsafe targets forbid Black-queen captures and have no designated capturer. Select a White piece for its permitted exposed defense assignments.":model.mode==="current"?"Current coverage stops at the first occupied square on each ray.":model.mode==="support"?"Wall support extends through friendly blockers and stops at Black pieces. Reserve captures require those blockers to clear.":"Potential rays ignore blockers; clearing them may not be possible in play.");};
  $("defended-more").onclick=()=>{defendedLimit+=40;defendedDetails();};
  for(const pick of ["piece","target"])$("pick-"+pick).onclick=()=>{if(!model)return;model.pick=pick;render();message(pick==="piece"?"Click a White piece to select it; other squares inspect a target.":"Click any square to inspect its ordered guardians, including occupied White squares.");};
  $("search").onsubmit=event=>{
    event.preventDefault();if(!model)return;
    const raw=[$("x").value,$("y").value],at=raw.map(Number);
    if(raw.some(v=>!v.trim())||!at.every(Number.isSafeInteger)){message("Enter a whole-number X and Y coordinate within the safe integer range.");return;}
    model.inspect(at,{pick:"target"});render();focus(at);message(`Inspecting target ${coordinate(at)}. The ordered guardian list is below the coordinate fields.`);
  };
  $("fit").onclick=fit;$("zoom-in").onclick=()=>zoom(1.35);$("zoom-out").onclick=()=>zoom(1/1.35);
  $("interiors").onchange=draw;
  $("exposed").onchange=()=>{if($("exposed").checked)prepareExposure();draw();};
  const relative=(event,fresh=false)=>{const r=viewport(fresh);
    return [event.clientX-r.left,event.clientY-r.top];};
  canvas.addEventListener("pointerdown",event=>{
    if(event.button!==undefined&&event.button!==0)return;
    if(drag)return;
    relative(event,true);const x=event.clientX,y=event.clientY;
    drag={id:event.pointerId,x,y,startX:x,startY:y,moved:false};canvas.setPointerCapture?.(event.pointerId);draw();
  });
  canvas.addEventListener("pointermove",event=>{
    const [x,y]=relative(event);hover=cell(x,y);
    if(drag&&drag.id===event.pointerId){
      const clientX=event.clientX,clientY=event.clientY;
      if(Math.hypot(clientX-drag.startX,clientY-drag.startY)>4)drag.moved=true;
      if(drag.moved){camera.x-=(clientX-drag.x)/camera.scale;camera.y+=(clientY-drag.y)/camera.scale;}
      drag.x=clientX;drag.y=clientY;hover=cell(x,y);
    }
    draw();
  });
  canvas.addEventListener("pointerup",event=>{
    if(!drag||drag.id!==event.pointerId)return;const moved=drag.moved||drag.zoomed;drag=null;
    const point=relative(event,true);
    if(!moved&&model){const at=cell(...point);model.inspect(at);render();message(model.pick==="piece"&&model.actorAt.has(key(at))?`Selected ${pieceLabel(model.actor)}.`:`Inspecting target ${coordinate(at)}.`);}
    draw();
  });
  const cancelPointer=event=>{if(drag?.id===event.pointerId)drag=null;};
  canvas.addEventListener("pointercancel",cancelPointer);canvas.addEventListener("lostpointercapture",cancelPointer);
  canvas.addEventListener("pointerleave",()=>{if(!drag){hover=null;draw();}});
  canvas.addEventListener("wheel",event=>{event.preventDefault();zoom(Math.exp(-Math.max(-100,Math.min(100,event.deltaY))*.003),...relative(event));},{passive:false});
  const pan=(dx,dy)=>{camera.x+=dx*80/camera.scale;camera.y+=dy*80/camera.scale;draw();};
  const cameraKeys=event=>boardCameraShortcut(event,{pan,zoom,fit});
  doc.addEventListener?.("keydown",cameraKeys);
  canvas.addEventListener("keydown",event=>{
    const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[event.key];
    if(direction){event.preventDefault();pan(...direction);}
    else if(["+","="].includes(event.key)){event.preventDefault();zoom(1.35);}
    else if(event.key==="-"){event.preventDefault();zoom(1/1.35);}
    else if(["n","p"].includes(event.key.toLowerCase())){event.preventDefault();cycle(event.key.toLowerCase()==="n"?1:-1);}
  });
  const viewportChanged=()=>{viewportRect=null;draw();};
  win.addEventListener?.("resize",viewportChanged);win.addEventListener?.("scroll",viewportChanged,true);
  if(loadImages&&win.Image)for(const [piece,src] of Object.entries(pieceSources)){const img=new win.Image();img.onload=()=>{images.set(piece,img);draw();};img.src=src;}
  const ready=(async()=>{
    try {
      inventory=(await loadInventory()).filter(item=>item.arrangements?.length&&item.whitePieces!==0);if(destroyed)return;
      if(!inventory.length)throw new Error("No component templates are available.");
      $("component").replaceChildren(...inventory.map(item=>option(item.source,item.source.replace(/\.txt$/,""))));
      $("component").value=inventory.find(item=>item.source==="transitions/crossing.txt")?.source??inventory.find(item=>item.whitePieces>0)?.source??inventory[0].source;
      $("component").disabled=false;await chooseComponent({resetArrangement:true});
    }catch(error){if(!destroyed)message(error.message);}
  })();
  return {ready,get model(){return model;},get camera(){return {...camera};},chooseComponent,draw,
    destroy(){destroyed=true;doc.removeEventListener?.("keydown",cameraKeys);restrictions.destroy();generation++;if(frame!==null)win.cancelAnimationFrame?.(frame);frame=null;client?.destroy();win.removeEventListener?.("resize",viewportChanged);win.removeEventListener?.("scroll",viewportChanged,true);}};
}

if(typeof document!=="undefined"&&document.getElementById("guardian-board"))setupWhiteGuardianReview();
