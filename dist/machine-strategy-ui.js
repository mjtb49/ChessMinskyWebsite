import {loadReviewedStrategy} from "./reviewed-strategy-loader.js";
import {componentLabel} from "./component-names.js";

// Optional, read-only background overlay. It never delays a player move, reads
// browser-local drafts, or treats an unapproved/red square as certified.
export function setupMachineStrategyUI({getGame,isBusy,render,pause,pieceImages}) {
  const $=id=>document.getElementById(id);
  const toggle=$("strategy-overlay"),inspect=$("strategy-inspect"),status=$("strategy-status");
  let source=null,engine=null,load=null,generation=0,timer=null,viewKey="",green=new Map(),stamp=-1;
  let preview=null,previewContext=null,previewCaptures=[],previewSquare=null,localPreview=true;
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
    const analyzer=await initialize(game);
    // The signed display table is shared across machines. Each analyzer
    // still matches it against its own position and current approvals.
    overlayLoad??=fetch("./data/reviews/capture-redesign-overlay.json",{cache:"no-cache"})
      .then(r=>{if(!r.ok)throw new Error("Capture overlay unavailable.");return r.json();})
      .catch(()=>{overlayLoad=null;return null;});
    analyzer.useOverlay(await overlayLoad);
    return analyzer;
  }
  function cancel() {
    generation++;inspection++;clearTimeout(timer);timer=null;green.clear();overlayResults.clear();overlayVersion=-1;stamp=-1;viewKey="";render();
  }
  toggle.onchange=()=>{cancel();status.textContent=toggle.checked ? "Pan or zoom to inspect nearby reviewed components." : "Capture overlay off.";};
  inspect.onchange=()=>{if(inspect.checked){toggle.checked=true;cancel();}pause();};
  function drawPreview() {
    if(!preview)return;
    const focus=preview.current.move?.to??previewSquare.target;
    const b=localPreview ? {minX:focus[0]-16,maxX:focus[0]+16,minY:focus[1]-16,maxY:focus[1]+16} : preview.bounds,w=board.width,h=board.height;
    const scale=Math.min(w/(b.maxX-b.minX+3),h/(b.maxY-b.minY+3));
    const cx=(b.minX+b.maxX+1)/2,cy=(b.minY+b.maxY+1)/2;
    const at=([x,y])=>[w/2+(x-cx)*scale,h/2-(y+1-cy)*scale];
    ctx.fillStyle="#262421";ctx.fillRect(0,0,w,h);
    for(let x=b.minX;x<=b.maxX;x++)for(let y=b.minY;y<=b.maxY;y++) {
      const [px,py]=at([x,y]);ctx.fillStyle=(x+y)%2 ? "#b58863" : "#f0d9b5";ctx.fillRect(px,py,scale+.3,scale+.3);
    }
    ctx.save();ctx.beginPath();
    ctx.rect(...at([b.minX,b.maxY]),(b.maxX-b.minX+1)*scale,(b.maxY-b.minY+1)*scale);ctx.clip();
    for(const [k,p] of preview.board) {
      if(preview.externalGuards.some(g=>g.from.join()===k))continue;
      const [px,py]=at(k.split(",").map(Number)),img=pieceImages().get(p);
      if(img?.complete)ctx.drawImage(img,px,py,scale,scale);
      else {ctx.fillStyle=p.endsWith("W")?"#fff":"#111";ctx.fillRect(px+scale*.2,py+scale*.2,scale*.6,scale*.6);}
    }
    const move=preview.current.move;
    if(move?.from && move?.to){ctx.strokeStyle="#e39c00";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(...at(move.from).map(v=>v+scale/2));ctx.lineTo(...at(move.to).map(v=>v+scale/2));ctx.stroke();}
    ctx.restore();
    $("strategy-preview-text").textContent=preview.current.text+(preview.current.endpoint ? ` ${preview.current.endpoint}` : "");
    $("strategy-preview-branch").replaceChildren(...preview.choices.map(n=>new Option(n.text,String(n.id))));
    $("strategy-preview-next").disabled=!preview.choices.length;
    $("strategy-preview-back").disabled=preview.node===0;
  }
  function chooseCapture(index) {preview=engine.preview(previewSquare,previewCaptures[index]);drawPreview();}
  $("strategy-preview-capturer").onchange=()=>chooseCapture(Number($("strategy-preview-capturer").value));
  $("strategy-preview-back").onclick=()=>{preview.back();drawPreview();};
  $("strategy-preview-next").onclick=()=>{preview.next(Number($("strategy-preview-branch").value));drawPreview();};
  $("strategy-preview-close").onclick=()=>dialog.close();
  $("strategy-preview-detail").onclick=()=>{localPreview=true;drawPreview();};
  $("strategy-preview-whole").onclick=()=>{localPreview=false;drawPreview();};
  dialog.addEventListener("keydown",event=>{
    if(event.target.tagName==="SELECT")return;
    if(event.key==="ArrowLeft"){event.preventDefault();preview.back();drawPreview();}
    if(event.key==="ArrowRight" && preview.choices.length){event.preventDefault();preview.next(Number($("strategy-preview-branch").value));drawPreview();}
  });
  return {
    get previewOpen(){return dialog.open;},
    cancel,
    inspect(point) {
      if(!inspect.checked)return false;
      pause();const square=stamp===getGame()?.positionVersion ? green.get(point.join()) : null;
      if(!square){status.textContent="No current approved capture at this square. Absence of green is not a proof that White is safe.";return true;}
      const game=getGame(),version=game.positionVersion,ticket=++inspection;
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
      if(source!==game){if(!toggle.checked)return;cancel();source=null;initialize(game).then(render).catch(e=>{status.textContent=e.message;});return;}
      if(stamp===game.positionVersion && toggle.checked && scale>=8) {
        context.fillStyle="#16a66a66";
        for(const k of green.keys()) {
          const [x,y]=k.split(",").map(Number);if(x<bounds.minX || x>bounds.maxX || y<bounds.minY || y>bounds.maxY)continue;
          const [px,py]=toScreen(x,y+1);context.fillRect(px+1,py+1,Math.max(1,scale-2),Math.max(1,scale-2));
        }
      }
      if(!toggle.checked || isBusy())return;
      const signature=[game.positionVersion,scale>=8,...[bounds.minX,bounds.maxX,bounds.minY,bounds.maxY].map(v=>Math.floor(v/8))].join();
      if(signature===viewKey)return;
      viewKey=signature;generation++;const request=generation;clearTimeout(timer);
      // Panning does not change the position. Keep completed local results
      // visible and reusable instead of clearing them and restarting all work.
      if(overlayVersion!==game.positionVersion){overlayResults.clear();green.clear();stamp=-1;overlayVersion=game.positionVersion;}
      if(scale<8 || (bounds.maxX-bounds.minX)*(bounds.maxY-bounds.minY)>50000){status.textContent="Zoom in to see approved capture squares; large-scale navigation never scans the board.";return;}
      const version=game.positionVersion,isCurrent=()=>source===game && game.positionVersion===version && generation===request && toggle.checked && !isBusy();
      timer=setTimeout(async()=>{
        try {
          const analyzer=await initializeOverlay(game);if(!isCurrent())return;
          const placements=await analyzer.placements(bounds);if(!isCurrent())return;
          status.textContent="Checking nearby reviewed arrangements…";
          const inView=k=>{const [x,y]=k.split(",").map(Number);return x>=bounds.minX && x<=bounds.maxX && y>=bounds.minY && y<=bounds.maxY;};
          // The reuse cache is bounded; the current viewport is not limited to
          // its first six components (or its first 64 cached results).
          const visibleGreen=new Map([...green].filter(([k])=>inView(k)));
          let matched=0,checked=0;
          for(const placement of placements) {
            if(!isCurrent())return;
            const key=JSON.stringify([placement.source,placement.origin,placement.repeat]);
            const result=overlayResults.has(key) ? overlayResults.get(key) : await analyzer.analyze(game,placement,{isCurrent,overlay:true});if(!isCurrent())return;
            overlayResults.set(key,result);
            if(overlayResults.size>64)overlayResults.delete(overlayResults.keys().next().value);
            if(result)matched++;
            for(const [k,square] of result?.green??[])if(inView(k))visibleGreen.set(k,square);
            green=visibleGreen;stamp=version;render();checked++;
            if(checked%6===0 && checked<placements.length) {
              status.textContent=`${green.size} approved capture squares · checking component ${checked} of ${placements.length}…`;
              // Even cache hits must yield so a move/pan can cancel this pass.
              await new Promise(resolve=>setTimeout(resolve,0));
            }
          }
          status.textContent=`${green.size} approved capture squares · ${matched} matched arrangements. Click with Inspect enabled for the local refutation. External waits/handoffs are labelled in the preview.`;
          render();
        } catch(error){if(isCurrent())status.textContent=`Review overlay: ${error.message}`;}
      },30);
    },
  };
}
