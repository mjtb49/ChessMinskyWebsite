import {buildPairingAudit,PairingAuditDecisions,triggerDescription,nextUnapprovedPairing} from "./pairing-audit.js";
import {componentName} from "./component-names.js";

export function setupPairingAuditUI({getGame,getPlayback,pause,isBusy,pieceImages}) {
  const $=id=>document.getElementById(id),dialog=$("pairing-audit"),canvas=$("pairing-board"),ctx=canvas.getContext("2d");
  let records=[],index=0,ticket=0,decisions=null,noteTimer=null;
  const current=()=>records[index];
  const label=r=>`${r.state===null?"Component":`q${r.state}`} · ${componentName(r.rule.source)} · ${r.rule.branch??"all branches"} · ${r.rule.target?`target (${r.rule.target})`:`cue (${r.rule.cue??"—"})`}`;
  function draw(record) {
    ctx.fillStyle="#262421";ctx.fillRect(0,0,canvas.width,canvas.height);
    if(!record)return;
    const r=record.rule,view=$("pairing-focus").value,focus=r[view]??r.target??r.to??r.cue??[0,0],radius=14;
    const b=view==="whole"?{minX:0,maxX:record.template.width-1,minY:0,maxY:record.template.height-1}
      :{minX:focus[0]-radius,maxX:focus[0]+radius,minY:focus[1]-radius,maxY:focus[1]+radius};
    const scale=Math.min((canvas.width-60)/(b.maxX-b.minX+1),(canvas.height-60)/(b.maxY-b.minY+1));
    const center=[(b.minX+b.maxX)/2,(b.minY+b.maxY)/2];
    const at=p=>[canvas.width/2+(p[0]-center[0]-.5)*scale,canvas.height/2-(p[1]-center[1]+.5)*scale];
    // Whole-template views never enumerate a huge chessboard at tiny scales.
    if(scale>=5)for(let x=b.minX;x<=b.maxX;x++)for(let y=b.minY;y<=b.maxY;y++) {
      ctx.fillStyle=(x+y)%2?"#b58863":"#f0d9b5";ctx.fillRect(...at([x,y]),scale+.5,scale+.5);
    }
    for(const [x,y,piece] of record.template.pieces) {
      if(x<b.minX || x>b.maxX || y<b.minY || y>b.maxY)continue;
      const [px,py]=at([x,y]),img=pieceImages().get(piece);
      if(img?.complete && img.naturalWidth)ctx.drawImage(img,px,py,scale,scale);
      else {ctx.fillStyle=piece.endsWith("W")?"white":"black";ctx.fillRect(px+scale*.25,py+scale*.25,scale*.5,scale*.5);}
    }
    for(const [point,color,name] of [[r.cue,"#087bbd","cue"],[r.start,"#7750a7","start"],[r.to,"#087d3d","guard"],[r.target,"#c33412","target"]]) {
      if(!point)continue;const [px,py]=at(point);ctx.strokeStyle=color;ctx.lineWidth=3;ctx.strokeRect(px+1,py+1,scale-2,scale-2);
      const text=`${name} (${point})`;
      ctx.font="bold 13px sans-serif";ctx.lineWidth=3;ctx.strokeStyle="#fff";ctx.strokeText(text,px,py-3);ctx.fillStyle=color;ctx.fillText(text,px,py-3);
    }
    ctx.fillStyle="#fff";ctx.font="14px sans-serif";ctx.fillText(`Reference template · ${view==="whole"?"whole component":`centered at local (${focus})`}`,10,canvas.height-12);
  }
  function show() {
    const r=current();
    $("pairing-rule").replaceChildren(...records.map((entry,i)=>new Option(`${decisions.status(entry)} · ${label(entry)}`,String(i))));
    $("pairing-rule").value=String(index);
    for(const id of ["pairing-approve","pairing-correct","pairing-save","pairing-next"])$(id).disabled=!r;
    if(!r){$("pairing-description").textContent="No defense rules found for this selection. This is not an approval of coverage.";$("pairing-notes").value="";$("pairing-status").textContent="No defense rules to audit.";draw(null);return;}
    $("pairing-notes").value=decisions.note(r);
    const lines=[label(r),`Status: ${decisions.status(r)}`,"Coordinates below are local to this component.",
      `Critical target: ${r.rule.target?`(${r.rule.target})`:"not a direct pawn target"}`,
      ...r.rule.triggers.map(t=>`WHEN: ${triggerDescription(t)}`),`THEN: ${r.rule.response}`,
      `Named initial bishop: (${r.rule.start??"register queen / unavailable"}); endpoint: (${r.rule.to??r.rule.destination?.ray??"computed"}).`,
      `Historical main-line cue: (${r.rule.cue??"none — direct clock defense"}). A bishop pairing is not restricted to this queen square.`,
      `World target: (${r.target??r.cue??r.to??"none"}); component origin: (${r.origin}).`,
      "Triggers above are alternatives. Branch restrictions still apply. Real blockers, the tracked actor, legal moves and other critical defenses are checked at runtime.",
      "A required bishop endpoint or register queen on the guarding diagonal / X is an applicability condition, not a claim that an unavailable resource invalidates the proof."];
    if(r.rule.relevantLeaks?.length)lines.push(`Same-state candidate leaks (the named-diagonal/path tests further restrict these): ${r.rule.relevantLeaks.map(l=>`${componentName(l.source)} (${l.point})`).join("; ")}`);
    $("pairing-description").textContent=lines.join("\n");
    const unique=[...new Map(records.map(r=>[r.fingerprint,r])).values()];
    $("pairing-status").textContent=`${unique.filter(r=>decisions.status(r)==="approved").length}/${unique.length} distinct rules approved; ${unique.filter(r=>decisions.status(r)==="changed").length} changed. ${decisions.warning}`;
    draw(r);
  }
  function flushNotes() {
    clearTimeout(noteTimer);noteTimer=null;
    if(!current() || $("pairing-notes").value===decisions.note(current()))return;
    decisions.saveNotes(current(),$("pairing-notes").value);
    $("pairing-status").textContent=`Notes saved without changing the review decision. ${decisions.warning}`;
  }
  $("pairing-notes").oninput=()=>{clearTimeout(noteTimer);noteTimer=setTimeout(flushNotes,300);};
  $("pairing-focus").onchange=()=>draw(current());
  const save=status=>{if(!current())return;clearTimeout(noteTimer);noteTimer=null;decisions.decide(current(),status,$("pairing-notes").value);show();};
  $("pairing-open").onclick=async()=>{
    if(isBusy())return;
    pause();const game=getGame(),playback=getPlayback(),request=++ticket;
    if(!game || !playback)return;
    if(!decisions){let storage;try{storage=globalThis.localStorage;}catch{}decisions=new PairingAuditDecisions(storage);}
    records=[];index=0;dialog.showModal();show();$("pairing-status").textContent="Loading the live opponent's defense-rule inventory…";
    try {
      const fresh=await buildPairingAudit(game,playback,{isCurrent:()=>ticket===request && getGame()===game && dialog.open});
      if(ticket!==request || getGame()!==game || !dialog.open)return;
      records=fresh;show();
    } catch(error){$("pairing-status").textContent=`Could not build audit: ${error.message}`;}
  };
  $("pairing-close").onclick=()=>dialog.close();dialog.addEventListener("close",()=>{flushNotes();ticket++;});
  $("pairing-rule").onchange=()=>{const next=Number($("pairing-rule").value);flushNotes();index=next;show();};
  $("pairing-approve").onclick=()=>save("approved");
  $("pairing-correct").onclick=()=>save("needs-correction");
  $("pairing-save").onclick=()=>save("pending");
  $("pairing-next").onclick=()=>{
    flushNotes();const next=nextUnapprovedPairing(records,index,decisions);
    if(next>=0){index=next;show();return;}
    if(current() && decisions.status(current())!=="approved") {$("pairing-status").textContent="This is the only remaining unapproved rule; translated copies share its decision.";return;}
    $("pairing-status").textContent="All listed defense rules are approved. Lock routing, capture policies and completeness are separate audits.";
  };
  $("pairing-export").onclick=()=>{
    if(!decisions)return;
    flushNotes();
    const url=URL.createObjectURL(new Blob([decisions.export()],{type:"application/json"})),link=document.createElement("a");
    link.href=url;link.download="minsky-pairing-audit.json";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  $("pairing-import").onchange=async event=>{
    const file=event.target.files[0];if(!file || !decisions)return;
    flushNotes();
    try {if(file.size>20_000_000)throw new Error("File too large.");const raw=await file.text();flushNotes();decisions.import(raw);show();}
    catch(error){$("pairing-status").textContent=`Import failed: ${error.message}`;}
    finally {event.target.value="";}
  };
}
