import {loadReviewedStrategy} from "../strategy/black/reviewed-strategy-loader.js";
import {componentLabel} from "../ui/component-names.js";
import {boardCameraShortcut,zoomBoardCamera} from "../ui/board-camera-shortcuts.js";

// Optional, read-only background overlay. It never delays a player move, reads
// browser-local drafts, or treats an unapproved/red square as certified.
export function setupMachineStrategyUI({getGame,isBusy,render,pause,pieceImages}) {
  const $=id=>document.getElementById(id);
  const toggle=$("strategy-overlay"),inspect=$("strategy-inspect"),status=$("strategy-status");
  let source=null,engine=null,load=null,generation=0,timer=null,viewKey="",green=new Map(),stamp=-1;
  let preview=null,previewContext=null,previewCaptures=[],previewSquare=null,localPreview=true;
  let camera=null,drag=null,previewPieces=[];
  let inspection=0,overlayVersion=-1,overlayLoad=null;const overlayResults=new Map();
  const dialog=$("strategy-preview"),board=$("strategy-preview-board"),ctx=board.getContext("2d");
  async function initialize(game) {
    if(source!==game) {source=game;engine=null;load=null;green.clear();overlayResults.clear();overlayVersion=-1;viewKey="";stamp=-1;generation++;inspection++;if(dialog.open)dialog.close();}
    load??=loadReviewedStrategy().then(({MachineStrategy,approvals})=>{
      const result=new MachineStrategy(game.store,approvals);
      if(source===game){engine=result;}return result;
    }).catch(error=>{if(source===game)load=null;throw error;});
    return load;
  }
  async function initializeOverlay(game) {
    // The signed display table is shared across machines. Each analyzer
    // still matches it against its own position and current approvals.
    overlayLoad??=fetch("./data/reviews/capture-redesign-overlay.json",{cache:"no-cache"})
      .then(r=>{if(!r.ok)throw new Error("Capture overlay unavailable.");return r.json();})
      .catch(()=>{overlayLoad=null;return null;});
    const [analyzer,overlay]=await Promise.all([initialize(game),overlayLoad]);
    analyzer.useOverlay(overlay);
    return analyzer;
  }
  function cancel() {
    generation++;inspection++;clearTimeout(timer);timer=null;green.clear();overlayResults.clear();overlayVersion=-1;stamp=-1;viewKey="";render();
  }
  toggle.onchange=()=>{
    if(!toggle.checked)inspect.checked=false;
    cancel();
    status.textContent=toggle.checked ? "Pan or zoom to inspect nearby reviewed components." : "Capture overlay off.";
  };
  inspect.onchange=()=>{if(inspect.checked){toggle.checked=true;cancel();}pause();};
  function drawPreview() {
    if(!preview)return;
    const focus=preview.current.move?.to??previewSquare.target;
    const w=board.width,h=board.height;
    if(!camera){
      const fit=localPreview ? {minX:focus[0]-16,maxX:focus[0]+16,minY:focus[1]-16,maxY:focus[1]+16} : preview.bounds;
      camera={x:(fit.minX+fit.maxX+1)/2,y:(fit.minY+fit.maxY+1)/2,
        scale:Math.min(w/(fit.maxX-fit.minX+3),h/(fit.maxY-fit.minY+3))};
    }
    const {x:cx,y:cy,scale}=camera;
    const b={minX:Math.max(preview.bounds.minX,Math.floor(cx-w/(2*scale))),maxX:Math.min(preview.bounds.maxX,Math.ceil(cx+w/(2*scale))),
      minY:Math.max(preview.bounds.minY,Math.floor(cy-h/(2*scale))),maxY:Math.min(preview.bounds.maxY,Math.ceil(cy+h/(2*scale)))};
    const at=([x,y])=>[w/2+(x-cx)*scale,h/2-(y+1-cy)*scale];
    ctx.fillStyle="#262421";ctx.fillRect(0,0,w,h);
    for(let x=b.minX;x<=b.maxX;x++)for(let y=b.minY;y<=b.maxY;y++) {
      const [px,py]=at([x,y]);ctx.fillStyle=(x+y)%2 ? "#b58863" : "#f0d9b5";ctx.fillRect(px,py,scale+.3,scale+.3);
    }
    const images=pieceImages();
    for(const [x,y,p] of previewPieces) {
      if(x<b.minX||x>b.maxX||y<b.minY||y>b.maxY)continue;
      const [px,py]=at([x,y]),img=images.get(p);
      if(img?.complete)ctx.drawImage(img,px,py,scale,scale);
      else {ctx.fillStyle=p.endsWith("W")?"#fff":"#111";ctx.fillRect(px+scale*.2,py+scale*.2,scale*.6,scale*.6);}
    }
    const move=preview.current.move;
    if(move?.from && move?.to){ctx.strokeStyle="#e39c00";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(...at(move.from).map(v=>v+scale/2));ctx.lineTo(...at(move.to).map(v=>v+scale/2));ctx.stroke();}
  }
  function showPosition(){
    const outside=new Set(preview.externalGuards.map(guard=>guard.from.join()));
    previewPieces=[];
    for(const [square,piece] of preview.board)if(!outside.has(square))previewPieces.push([...square.split(",").map(Number),piece]);
    camera=null;drawPreview();
    $("strategy-preview-text").textContent=preview.current.text+(preview.current.endpoint ? ` ${preview.current.endpoint}` : "");
    $("strategy-preview-branch").replaceChildren(...preview.choices.map(n=>new Option(n.text,String(n.id))));
    $("strategy-preview-next").disabled=!preview.choices.length;
    $("strategy-preview-back").disabled=preview.node===0;
  }
  function chooseCapture(index) {preview=engine.preview(previewSquare,previewCaptures[index]);showPosition();}
  $("strategy-preview-capturer").onchange=()=>chooseCapture(Number($("strategy-preview-capturer").value));
  $("strategy-preview-back").onclick=()=>{preview.back();showPosition();};
  $("strategy-preview-next").onclick=()=>{preview.next(Number($("strategy-preview-branch").value));showPosition();};
  $("strategy-preview-close").onclick=()=>dialog.close();
  function fit(detail){localPreview=detail;camera=null;drawPreview();}
  $("strategy-preview-detail").onclick=()=>fit(true);
  $("strategy-preview-whole").onclick=()=>fit(false);
  function boardPoint(event){
    const r=board.getBoundingClientRect();
    return {x:(event.clientX-r.left)*board.width/r.width,y:(event.clientY-r.top)*board.height/r.height};
  }
  function zoom(factor,point=drag){
    const scale=Math.max(1,Math.min(128,camera.scale*factor));
    camera=zoomBoardCamera(camera,scale,point?point.x-board.width/2:0,point?point.y-board.height/2:0);
    drawPreview();
  }
  board.onpointerdown=event=>{
    if(drag||event.button!==0)return;
    drag={id:event.pointerId,...boardPoint(event)};board.focus();board.setPointerCapture(event.pointerId);
  };
  board.onpointermove=event=>{
    if(!drag||drag.id!==event.pointerId)return;
    const point=boardPoint(event);
    camera.x-=(point.x-drag.x)/camera.scale;camera.y+=(point.y-drag.y)/camera.scale;
    Object.assign(drag,point);drawPreview();
  };
  board.onpointerup=board.onpointercancel=board.onlostpointercapture=event=>{if(event.pointerId===drag?.id)drag=null;};
  board.addEventListener("wheel",event=>{event.preventDefault();zoom(event.deltaY<0?1.25:0.8,boardPoint(event));},{passive:false});
  dialog.addEventListener("close",()=>{drag=null;});
  dialog.addEventListener("keydown",event=>{
    if(event.target.tagName==="SELECT"||!preview)return;
    if(boardCameraShortcut(event,{pan:(x,y)=>{camera.x+=x*board.width/(6*camera.scale);camera.y+=y*board.height/(6*camera.scale);drawPreview();},zoom,fit:()=>fit(false)}))return;
    if(event.key==="ArrowLeft" && preview.node){event.preventDefault();preview.back();showPosition();}
    if(event.key==="ArrowRight" && preview.choices.length){event.preventDefault();preview.next(Number($("strategy-preview-branch").value));showPosition();}
  });
  return {
    get previewOpen(){return dialog.open;},
    cancel,
    inspect(point) {
      if(!toggle.checked||!inspect.checked)return false;
      pause();const ticket=++inspection;
      const square=source===getGame() && stamp===source?.positionVersion ? green.get(point.join()) : null;
      if(!square){status.textContent="No current approved capture at this square. Absence of green is not a proof that White is safe.";return true;}
      const game=getGame(),version=game.positionVersion;
      const current=()=>getGame()===game && game.positionVersion===version && inspection===ticket && inspect.checked;
      const show=full=>{
        if(!current())return;
        if(!full){status.textContent="This square no longer has a matching live refutation.";return;}
        previewSquare=full;previewContext=full.context;previewCaptures=full.captures;
        $("strategy-preview-title").textContent=`${componentLabel(previewContext.cat.componentSource)} · (${point})`;
        $("strategy-preview-capturer").replaceChildren(...previewCaptures.map((c,i)=>new Option(`Black captures from (${c.worldFrom})`,String(i))));
        chooseCapture(0);dialog.showModal();
      };
      if(square.summaryOnly) {
        status.textContent="Loading the selected square’s detailed refutation…";
        engine.at(game,point,{isCurrent:current}).then(show).catch(error=>{if(current())status.textContent=error.message;});
      } else show(square);
      return true;
    },
    frame(bounds,scale,context,toScreen) {
      const game=getGame();if(!game)return;
      if(source!==game){
        if(!toggle.checked)return;
        cancel();
        initialize(game).then(render).catch(error=>{
          if(getGame()===game && toggle.checked)status.textContent=error.message;
        });
        return;
      }
      if(stamp===game.positionVersion && toggle.checked && scale>=8) {
        context.fillStyle="#16a66a66";
        for(const k of green.keys()) {
          const [x,y]=k.split(",").map(Number);if(x<bounds.minX || x>bounds.maxX || y<bounds.minY || y>bounds.maxY)continue;
          const [px,py]=toScreen(x,y+1);context.fillRect(px+1,py+1,Math.max(1,scale-2),Math.max(1,scale-2));
        }
      }
      if(!toggle.checked || isBusy())return;
      // Cache the entire eight-square pan interval. A small pan or resize
      // can reveal an approved square at any edge without changing the key.
      const field={minX:Math.floor(bounds.minX/8)*8,maxX:Math.floor(bounds.maxX/8)*8+7,
        minY:Math.floor(bounds.minY/8)*8,maxY:Math.floor(bounds.maxY/8)*8+7};
      const tooWide=scale<8 || (bounds.maxX-bounds.minX)*(bounds.maxY-bounds.minY)>50000;
      const signature=[game.positionVersion,tooWide,field.minX,field.maxX,field.minY,field.maxY].join();
      if(signature===viewKey)return;
      viewKey=signature;generation++;const request=generation;clearTimeout(timer);
      // Panning does not change the position. Keep completed local results
      // visible and reusable instead of clearing them and restarting all work.
      if(overlayVersion!==game.positionVersion){overlayResults.clear();green.clear();stamp=-1;overlayVersion=game.positionVersion;}
      if(tooWide){status.textContent="Zoom in to see approved capture squares; large-scale navigation never scans the board.";return;}
      const version=game.positionVersion,isCurrent=()=>getGame()===game && source===game && game.positionVersion===version && generation===request && toggle.checked && !isBusy();
      timer=setTimeout(async()=>{
        try {
          if(!isCurrent())return;
          const analyzer=await initializeOverlay(game);if(!isCurrent())return;
          const placements=await analyzer.placements(field);if(!isCurrent())return;
          status.textContent="Checking nearby reviewed arrangements…";
          const inView=k=>{const [x,y]=k.split(",").map(Number);return x>=field.minX && x<=field.maxX && y>=field.minY && y<=field.maxY;};
          // The reuse cache is bounded; the current viewport is not limited to
          // its first six components (or its first 64 cached results).
          const visibleGreen=new Map([...green].filter(([k])=>inView(k)));
          green=visibleGreen;stamp=version;
          let matched=0,checked=0;
          for(const placement of placements) {
            if(!isCurrent())return;
            const key=JSON.stringify([placement.source,placement.origin,placement.repeat]);
            const result=overlayResults.has(key) ? overlayResults.get(key) : await analyzer.analyze(game,placement,{isCurrent,overlay:true});if(!isCurrent())return;
            overlayResults.set(key,result);
            if(overlayResults.size>64)overlayResults.delete(overlayResults.keys().next().value);
            if(result)matched++;
            for(const [k,square] of result?.green??[])if(inView(k))visibleGreen.set(k,square);
            render();checked++;
            if(checked%6===0 && checked<placements.length) {
              status.textContent=`${green.size} approved capture squares · checking component ${checked} of ${placements.length}…`;
              // Even cache hits must yield so a move/pan can cancel this pass.
              await new Promise(resolve=>setTimeout(resolve,0));
            }
          }
          status.textContent=`${green.size} approved capture squares nearby · ${matched} matched arrangements. Click with Inspect enabled for the local refutation. External waits/handoffs are labelled in the preview.`;
          render();
        } catch(error){if(isCurrent())status.textContent=`Review overlay: ${error.message}`;}
        finally {
          // A modal or animation can interrupt a lookup without changing the
          // board or viewport. The first idle frame should resume its work.
          if(generation===request && !isCurrent())viewKey="";
        }
      },30);
    },
  };
}
