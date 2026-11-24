import {pieceSources} from "./cburnett-pieces.js";
import {boardCameraShortcut,zoomBoardCamera} from "./board-camera-shortcuts.js";
import {buildCustomMachine} from "./custom-machines.js";
import {SparseGame,kindOf} from "./game.js";
import {paintCheckerboard} from "./interior-area-view.js";
import {PositionStore} from "./position-store.js";
import {marchDestination} from "./victory-march-destination.js";

const point = p => `(${p.join(", ")})`;
const actor = piece => `${piece.endsWith("W")?"White":"Black"} ${kindOf(piece)}`;
const sameSquare=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a[0]===b[0]&&a[1]===b[1];
const isChallenge=move=>Boolean(move.interference)||move.role==="Register interception"||move.role==="Register raid";
const leg=move=>`${point(move.from)} → ${point(move.to)}`;
const sameMove=(a,b)=>a&&b&&sameSquare(a.from,b.from)&&sameSquare(a.to,b.to);
const square=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isSafeInteger);

async function validInterposition(game,move) {
  const {intended,referenceReply}=move.interference;
  if(![intended?.from,intended?.to,referenceReply?.from,referenceReply?.to].every(square)
    || move.captured || await game.pieceAt(...intended.from)!=="queensW")return false;
  const waiting=await game.pieceAt(...referenceReply.from);
  if(!waiting?.endsWith("B") || await game.pieceAt(...referenceReply.to)
    || !await game.validatePattern(waiting,referenceReply.from,referenceReply.to,null))return false;
  const {from,to}=intended, dx=to[0]-from[0],dy=to[1]-from[1];
  const x=move.to[0]-from[0],y=move.to[1]-from[1];
  const distance=Math.max(Math.abs(x),Math.abs(y));
  if(!distance || distance>=Math.max(Math.abs(dx),Math.abs(dy))
    || x!==distance*Math.sign(dx) || y!==distance*Math.sign(dy))return false;
  const target=await game.pieceAt(...to);
  return !target?.endsWith("W") && game.validatePattern("queensW",from,to,target);
}

// Check the saved pieces, captures and clock against the live construction.
// A geometry change should give the reader a precise replay failure.
export async function readMarchReplay(store,data,record) {
  const position=data.positions?.[record.position]??data;
  const moves = [...position.mainline.slice(0,record.prefix),...record.moves];
  const game = new SparseGame(store);
  const kingless=!marchDestination(store).halts.length;
  const pawnOrigins=new Map();
  const registers=new Set((store.manifest.markers.registerQueens??[]).map(p=>p.join()));
  const movedWhiteQueens=new Map();
  let stateQueen=store.manifest.markers.whiteQueenStart,activated=false,firstLockCapture=null;
  for(const [i,move] of moves.entries()) {
    if(await game.pieceAt(...move.from)!==move.piece || await game.pieceAt(...move.to)!==(move.captured??null))
      throw new Error(`Piece or capture changed at ply ${i+1}.`);
    const challenge=move.interference;
    if(challenge){
      if(move.piece!=="queensB" || !registers.has(move.from.join())
        || !["logic","register","exterior"].includes(challenge.phase)
        || (moves[i+1] || challenge.alternative) && !sameMove(challenge.alternative,moves[i+1]))
        throw new Error(`Register challenge or played White reply differs at ply ${i+1}.`);
      if(challenge.kind==="block"){
        if(!await validInterposition(game,move))throw new Error(`No clear White ray to block at ply ${i+1}.`);
      }else if(challenge.kind!=="capture" || move.captured!=="queensW" ||
        !sameSquare(movedWhiteQueens.get(move.to.join()),challenge.travellerOrigin) ||
        sameSquare(challenge.travellerOrigin,store.manifest.markers.whiteQueenStart))
        throw new Error(`Travelling queen capture differs at ply ${i+1}.`);
    }
    const result = await game.move(move.from,move.to);
    if(!result.ok || move.halfmoveClock!==game.halfmoves)
      throw new Error(`Could not verify ply ${i+1}. ${result.ok?"The halfmove clock differs.":result.message}`);
    if(move.captured==="queensB")registers.delete(move.to.join());
    if(move.piece==="queensB" && registers.delete(move.from.join()))registers.add(move.to.join());
    if(move.captured==="queensW")movedWhiteQueens.delete(move.to.join());
    if(move.piece==="queensW"){
      const origin=movedWhiteQueens.get(move.from.join())??move.from;
      movedWhiteQueens.delete(move.from.join());movedWhiteQueens.set(move.to.join(),origin);
    }
    if(kingless) {
      if(move.piece==="pawnsB") {
        const origin=pawnOrigins.get(move.from.join())??move.from;
        pawnOrigins.delete(move.from.join());pawnOrigins.set(move.to.join(),origin);
      }
      if(move.piece==="queensW") {
        if(sameSquare(move.from,stateQueen))stateQueen=move.to;
        else activated=true;
      } else if(move.captured==="queensW" && sameSquare(move.to,stateQueen))stateQueen=null;
      if(move.captured==="pawnsB") {
        const origin=pawnOrigins.get(move.to.join())??move.to;
        pawnOrigins.delete(move.to.join());
        if(activated && !firstLockCapture) {
          const [x,y]=origin;
          for(const [,id,dx,dy] of await store.componentsFor({minX:x,maxX:x,minY:y,maxY:y})) {
            const t=store.templates[id];
            if(t.source==="transitions/bishop_lock.txt" && t.pieceMap.get([x-dx,y-dy].join())==="pawnsB"){
              firstLockCapture={ply:i+1,lock:[dx,dy],pawnOrigin:origin,square:move.to};break;
            }
          }
        }
      }
    }
  }
  if(record.outcome==="White captured the king" && game.outcome?.winner!=="W") throw new Error("The saved win has no physical king capture.");
  if(record.milestone || firstLockCapture || record.outcome==="Bishop-lock pawn captured"){
    const entry=record.milestone;
    if(!firstLockCapture || !entry || game.outcome || record.outcome!=="Bishop-lock pawn captured"
      || entry.ply!==moves.length || entry.ply!==firstLockCapture.ply
      || !["lock","pawnOrigin","square"].every(k=>sameSquare(entry[k],firstLockCapture[k])))
      throw new Error("The reported milestone must end on the first physical capture of an original bishop-lock pawn after activation.");
  }
  const positions = [...game.history.map(m=>m.before),game.snapshot()];
  const capturedKing=moves.at(-1)?.captured==="kingsB" ? moves.at(-1).to : null;
  return {moves,positions,target:capturedKing??firstLockCapture?.square??null};
}

async function start() {
  const el = id => document.getElementById(id);
  const json = async path => {
    const response=await fetch(path);
    if(!response.ok) throw new Error(`Could not load ${path}.`);
    return response.json();
  };
  const data = await json("./data/victory-march-games.json");
  const stores=new Map();
  const canvas=el("board"),ctx=canvas.getContext("2d"),images={};
  await Promise.all(Object.entries(pieceSources).map(async ([piece,src])=>{
    const img=new Image();img.src=src;await img.decode();images[piece]=img;
  }));
  let store,replay,record,ply=0,selection=0,drawVersion=0,drag=null,animation=0,frame=0;
  let center=[0,0],scale=26,fitted=false;
  function fitView() {
    const bounds={...store.manifest.bounds};
    for(const square of replay.positions[ply].dynamic.keys()) {
      const [x,y]=square.split(",").map(Number);
      bounds.minX=Math.min(bounds.minX,x);bounds.maxX=Math.max(bounds.maxX,x);
      bounds.minY=Math.min(bounds.minY,y);bounds.maxY=Math.max(bounds.maxY,y);
    }
    const width=bounds.maxX-bounds.minX+1,height=bounds.maxY-bounds.minY+1;
    return {
      center:[(bounds.minX+bounds.maxX)/2,(bounds.minY+bounds.maxY)/2],
      scale:Math.min(72,.94*canvas.clientWidth/width,.94*canvas.clientHeight/height),
    };
  }
  function fit() {
    if(!replay || !canvas.clientWidth || !canvas.clientHeight)return;
    ({center,scale}=fitView());
    fitted=true;
    redraw();
  }
  function positionCamera() {
    const latestWhite=replay.moves.slice(0,ply).findLast(m=>m.piece.endsWith("W"));
    const move=replay.moves[ply-1];
    const focus=el("focus").value;
    center=(focus==="halt"?replay.target:focus==="white"?latestWhite?.to
      :focus==="from"?move?.from:move?.to)??store.manifest.markers.whiteQueenStart;
    center=[...center];
  }
  async function draw() {
    if(!replay)return;
    const version=++drawVersion;
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=window.devicePixelRatio||1;
    const left=center[0]+.5-w/(2*scale),top=center[1]+.5+h/(2*scale);
    const bounds={minX:Math.floor(left),maxX:Math.ceil(left+w/scale),minY:Math.floor(top-h/scale),maxY:Math.ceil(top)};
    const overview=scale<2;
    if(!overview) {
      await store.ensureBounds(bounds);
      if(version!==drawVersion) return;
    }
    const snap=replay.positions[ply],marks=replay.moves[ply-1];
    if(canvas.width!==Math.round(w*dpr))canvas.width=Math.round(w*dpr);
    if(canvas.height!==Math.round(h*dpr))canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const px=x=>(x-left)*scale,py=y=>(top-y-1)*scale;
    if(overview) {
      // Use the compact construction at sub-piece scale, even for a very large fit.
      ctx.fillStyle="#bd9b76";ctx.fillRect(0,0,w,h);
      ctx.strokeStyle="#655548";ctx.beginPath();
      for(const [,x,y,dx,dy,end] of store.manifest.lines) {
        ctx.moveTo(px(x),py(y));ctx.lineTo(px(x+dx*end),py(y+dy*end));
      }
      for(const [orientation,,fixed,start,end] of store.manifest.overview.walls) {
        if(orientation==="v"){ctx.moveTo(px(fixed),py(start));ctx.lineTo(px(fixed),py(end));}
        else {ctx.moveTo(px(start),py(fixed));ctx.lineTo(px(end),py(fixed));}
      }
      ctx.stroke();ctx.fillStyle="#574a3f";
      for(const [id,x,y] of store.manifest.overview.components) {
        const template=store.templates[id];
        ctx.fillRect(px(x),py(y+template.height-1),Math.max(1,template.width*scale),Math.max(1,template.height*scale));
      }
      for(const [square,piece] of snap.dynamic) {
        const [x,y]=square.split(",").map(Number);
        ctx.fillStyle=piece.endsWith("W")?"#fff7e7":"#26221d";
        ctx.fillRect(px(x),py(y),2,2);
      }
    } else {
      paintCheckerboard(document,ctx,{width:w,height:h,scale,origin:[px(0),py(0)],light:"#e6cfa8",dark:"#aa805a"});
    }
    for(const at of marks?[marks.from,marks.to]:[]) {
      ctx.fillStyle="#f4cf3fbb";ctx.fillRect(px(at[0]),py(at[1]),Math.max(3,scale),Math.max(3,scale));
    }
    if(marks?.interference?.kind==="block") {
      const {from,to}=marks.interference.intended;
      ctx.save();ctx.strokeStyle="#146287";ctx.lineWidth=3;ctx.setLineDash([7,5]);ctx.beginPath();
      ctx.moveTo(px(from[0]+.5),py(from[1]-.5));ctx.lineTo(px(to[0]+.5),py(to[1]-.5));ctx.stroke();ctx.restore();
    }
    if(!overview) {
      const {pieces}=store.visiblePieces(bounds,snap.removed,snap.dynamic);
      for(const [x,y,piece] of pieces)ctx.drawImage(images[piece],px(x),py(y),scale,scale);
    }
    el("location").textContent=`World center ${point(center.map(Math.round))} · ${bounds.minX} … ${bounds.maxX} files · ${bounds.minY} … ${bounds.maxY} ranks`;
  }
  function redraw(){
    if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw();});
  }
  function step(value) {
    if(!replay) return;
    const n=replay.moves.length;ply=Math.min(n,Math.max(0,value));
    const move=replay.moves[ply-1];
    el("moves").value=String(ply);el("slider").value=ply;
    el("progress").textContent=`${ply} / ${n}`;
    el("clock").textContent=`${replay.positions[ply].halfmoves} halfmoves${store.manifest.fiftyMoveRule?" · draw at 100":""}`;
    const active=record.activations.findLast(a=>a.ply<=ply);
    el("owner").textContent=active?`${active.component} at ${point(active.componentOrigin)} · ply ${active.ply}`:"Awaiting first activation";
    const since=active?replay.moves.slice(active.ply,ply):[];
    const opening=since.findIndex(m=>m.stage==="open-wall"||m.stage==="open-upper-wall");
    el("opening").textContent=opening<0?"—":`Ply ${active.ply+opening+1} · ${since[opening].stage==="open-upper-wall"?"upper-face rook move":"pawn push"} · ${since.slice(0,opening+1).filter(m=>m.piece.endsWith("W")).length} White moves after activation`;
    const place={logic:"logic block",register:"register block",exterior:"exterior"}[move?.interference?.phase];
    el("role").textContent=[(move?.stage??move?.role??"Starting position").replaceAll("-"," "),place].filter(Boolean).join(" · ");
    el("reason").textContent=move?.reason??(move?`${actor(move.piece)} to ${point(move.to)}.`:"The machine is at its generated starting position.");
    const challenge=move?.interference,notes=[];
    if(challenge?.kind==="block")notes.push(`After Black’s waiting move ${leg(challenge.referenceReply)}, White would play ${leg(challenge.intended)} (dashed blue line).`);
    if(challenge?.alternative)notes.push(`White’s played reply was ${leg(challenge.alternative)}.`);
    el("challenge-detail").hidden=!notes.length;el("challenge-detail").textContent=notes.join(" ");
    el("previous").disabled=ply===0;el("next").disabled=el("play").disabled=ply===n;
    el("next-activation").disabled=!record.activations.some(a=>a.ply>ply);
    el("next-challenge").disabled=!replay.moves.slice(ply).some(isChallenge);
    if(ply===n)pause();
    el("status").textContent=ply===n?`${record.outcome}. ${record.detail}`:"";
    if(fitted)fit();
    else {positionCamera();redraw();}
  }
  function pause(){
    clearInterval(animation);animation=0;el("play").textContent="Play";
  }
  function seek(value){pause();step(value);}
  async function selectGame() {
    const version=++selection;
    pause();
    ++drawVersion;
    record=data.games[Number(el("game").value)];
    const id=record.position??"clocked";
    const {definition} = data.positions?.[id]??data;
    const count=definition.states.length, halts=definition.states.filter(s=>s.instruction[0]==="halt").length;
    const kings=halts>1?` ${halts} HALT chambers each contain a Black king. Capturing any one wins.`:"";
    el("scope").textContent=`${definition.name} · ${count} ${count===1?"state":"states"}, three register queens and ${definition.fiftyMoveRule?"the fifty-move gates":"no fifty-move gates"}.${kings} Each game follows one Black probe for up to ${data.maxPlies} plies after its deviation.`;
    replay=null;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    el("moves").replaceChildren();
    for(const field of ["role","reason","clock","owner","opening","progress","location"])el(field).textContent="—";
    for(const id of ["moves","slider","previous","play","next","release","next-activation","next-challenge","end","deviation"])el(id).disabled=true;
    el("next-challenge").hidden=true;el("challenge-detail").hidden=true;
    el("status").textContent="Checking the recorded moves…";
    el("outcome").textContent=record.outcome;el("detail").textContent=record.detail;
    el("activation").textContent=record.activationPly===null?"No non-state queen moved":`Ply ${record.activationPly}`;
    el("peak").textContent=record.activationPly===null?"—":`${Math.max(...record.moves.slice(record.activationPly-record.prefix-1).map(m=>m.halfmoveClock))} halfmoves`;
    try {
      if(!stores.has(id)) stores.set(id,buildCustomMachine(definition,"victory-march-probe")
        .then(({manifest,templates,chunks})=>new PositionStore(manifest,templates,"",chunks))
        .catch(error=>{stores.delete(id);throw error;}));
      const loaded=await stores.get(id);
      if(version!==selection)return;
      store=loaded;
      const targetOption=el("focus").querySelector('[value="halt"]');
      const checked=await readMarchReplay(store,data,record);
      if(selection!==version)return;
      replay=checked;
      targetOption.textContent=record.milestone?"Bishop-lock target":"Captured king";
      targetOption.disabled=!replay.target;
      if(targetOption.disabled&&targetOption.selected)el("focus").value="to";
      el("next-challenge").hidden=!replay.moves.some(isChallenge);
      const entries=[new Option("Starting position","0"),...replay.moves.map((m,i)=>
        new Option(`${i+1}. ${actor(m.piece)} ${point(m.from)} ${m.captured?"×":"→"} ${point(m.to)}`,String(i+1)))];
      el("moves").replaceChildren(...entries);el("slider").max=replay.moves.length;
      for(const id of ["moves","slider","end","deviation"]) el(id).disabled=false;
      el("release").disabled=record.activationPly===null;
      step(record.activationPly??record.prefix+1);
    } catch(error) {if(version===selection)el("status").textContent=error.message;}
  }
  el("game").replaceChildren(...data.games.map((g,i)=>new Option(g.title,String(i))));
  const url=new URL(location.href);
  const requested=data.games.findIndex(g=>g.id===url.searchParams.get("game"));
  if(requested>=0)el("game").selectedIndex=requested;
  el("game").disabled=false;el("game").onchange=()=>{
    url.searchParams.set("game",data.games[el("game").selectedIndex].id);
    history.replaceState(null,"",url);
    selectGame();
  };
  el("moves").onchange=e=>seek(+e.target.value);el("slider").oninput=e=>seek(+e.target.value);
  el("previous").onclick=()=>seek(ply-1);el("next").onclick=()=>seek(ply+1);
  el("deviation").onclick=()=>seek(record.prefix+1);el("end").onclick=()=>seek(replay.moves.length);
  el("release").onclick=()=>seek(record.activationPly);
  el("next-activation").onclick=()=>{const next=record.activations.find(a=>a.ply>ply);if(next)seek(next.ply);};
  el("next-challenge").onclick=()=>{const next=replay.moves.findIndex((m,i)=>i>=ply&&isChallenge(m));if(next>=0)seek(next+1);};
  el("play").onclick=()=>{
    if(animation) {pause();return;}
    el("play").textContent="Pause";animation=setInterval(()=>step(ply+1),650);step(ply+1);
  };
  el("focus").onchange=()=>{if(replay){fitted=false;if(scale<2)scale=26;positionCamera();redraw();}};
  const zoom=(ratio,pointer=drag)=>{
    if(!replay)return;
    const nextScale=Math.max(fitView().scale/2,Math.min(72,scale*ratio));
    if(nextScale===scale)return;
    const rect=pointer?canvas.getBoundingClientRect():null;
    const next=zoomBoardCamera({x:center[0],y:center[1],scale},nextScale,
      pointer?pointer.x-rect.left-rect.width/2:0,pointer?pointer.y-rect.top-rect.height/2:0);
    center=[next.x,next.y];scale=next.scale;fitted=false;redraw();
  };
  const pan=(dx,dy)=>{
    fitted=false;
    center=[center[0]+dx*canvas.clientWidth/(5*scale),center[1]+dy*canvas.clientHeight/(5*scale)];
    redraw();
  };
  const cameraControls={pan,zoom,fit};
  document.addEventListener("keydown",e=>{if(replay)boardCameraShortcut(e,cameraControls);});
  el("smaller").onclick=()=>zoom(.8);el("larger").onclick=()=>zoom(1.25);
  el("fit").onclick=fit;
  canvas.onpointerdown=e=>{if(!drag){drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);}};
  canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    fitted=false;center=[center[0]-(e.clientX-drag.x)/scale,center[1]+(e.clientY-drag.y)/scale];
    drag.x=e.clientX;drag.y=e.clientY;redraw();
  };
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>{if(drag?.id===e.pointerId)drag=null;};
  canvas.addEventListener("wheel",e=>{
    if(!drag)return;
    e.preventDefault();zoom(Math.exp(-e.deltaY*.00135),{x:e.clientX,y:e.clientY});
  },{passive:false});
  canvas.onkeydown=e=>{if(["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();seek(ply+(e.key==="ArrowRight"?1:-1));}};
  new ResizeObserver(()=>{if(fitted)fit();else redraw();}).observe(canvas);
  await selectGame();
}
if(typeof document!=="undefined")start().catch(error=>{document.getElementById("status").textContent=error.message;});
