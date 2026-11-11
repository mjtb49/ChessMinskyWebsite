import {captureRestrictionReport} from "./capture-restrictions.js";
import {forEachVisibleRegionRun} from "./interior-area-view.js";
import {reviewOptionLabel} from "./review-labels.js";
import {compileReleaseInvariants,releaseInvariantActorLocations} from "./release-invariants.js";
import {authoredGateBishopGroups} from "./white-strategy.js";

export const CAPTURE_RESTRICTION_COLOR="#ffb14c";
export const CAPTURE_RESTRICTION_NOTE="Orange dashed inset outlines mark occupied Black targets with forbidden or not-prescribed candidate White captures in this position. They do not change exposed-square colors. Permitted means the displayed capture checks passed; it does not select White's next move or certify a complete release. An unmarked or empty square is not a claim that White may capture there.";
const coordinate=at=>Array.isArray(at)?`(${at.join(",")})`:"unrecorded square";
const piece=kind=>String(kind??"piece").replace(/[WB]$/,"").replace(/s$/,"");
const key=at=>at.join(",");
const statusName=status=>({permitted:"Permitted by these checks",forbidden:"Forbidden", "not-prescribed":"Not prescribed",unchecked:"Unchecked"}[status]??status);

async function withJoinedContext(input){
  const context=input.context;if(!context?.pieces||!context.parts)return input;
  const original=new Map(context.pieces.map(([x,y,p])=>[`${x},${y}`,p]));
  if(!input.baseline){
    const gateBishopGroups=context.parts.flatMap(part=>authoredGateBishopGroups(part.source)
      .map(group=>group.map(at=>at.map((n,i)=>n+part.offset[i]))));
    input.baseline=compileReleaseInvariants(input.template,{initialBoard:original,gateBishopGroups,parts:context.parts});
  }
  if(!input.actorLocations){
    const setup=new Map(input.board);
    for(const move of [...input.history].reverse())if(move.from&&move.to){
      setup.delete(key(move.to));if(!move.deploy)setup.set(key(move.from),move.piece);
      if(move.captured)setup.set(key(move.to),move.captured);
    }
    input.actorLocations=releaseInvariantActorLocations(setup,{baseline:input.baseline});
  }
  if(!input.policy){
    const {compileAuditWhitePolicy}=await import("./black-deviation-audit.js");
    input.policy=compileAuditWhitePolicy(input.template,original,context,{stateQueenOrigin:input.stateQueenOrigin});
  }
  return input;
}

function actorText(actor){
  if(Array.isArray(actor))return coordinate(actor);
  const at=actor.from??actor.at??actor.square??actor.to??actor.origin;
  return `${actor.piece?.endsWith("B")?"Black ":actor.piece?.endsWith("W")?"White ":""}${piece(actor.piece)} at ${coordinate(at)}`+
    (actor.origin&&key(actor.origin)!==key(at??actor.origin)?` (originally ${coordinate(actor.origin)})`:"");
}
export function captureRestrictionCandidateText(candidate){
  const text=[`White ${piece(candidate.piece)} ${coordinate(candidate.from)}: ${statusName(candidate.status)}. ${candidate.reason??candidate.reasonCode??"No explanation recorded."}`];
  if(candidate.defenders?.length)text.push(`Black defenders: ${candidate.defenders.map(actorText).join("; ")}.`);
  for(const violation of candidate.violations??[]){
    const actor=violation.actor??violation,origin=actor.origin??violation.original,at=violation.from??actor.at??origin;
    text.push(`${violation.reason??violation.kind??"Safety restriction"}${actor.piece?`: ${piece(actor.piece)}${origin?` originally ${coordinate(origin)}`:""}`:""}${at?` at ${coordinate(at)}`:""}${violation.to?` can reach ${coordinate(violation.to)}`:""}.`);
  }
  if(candidate.blackReply?.from&&candidate.blackReply?.to)text.push(`Hypothetical Black blocker reply ${coordinate(candidate.blackReply.from)} → ${coordinate(candidate.blackReply.to)}; this reply has not been played.`);
  return text.join(" ");
}
export function captureRestrictionView(report){
  const targets=new Map((report?.targets??[]).map(target=>[key(target.to),target]));
  return {report,targets,layer:{squares:[...targets.values()].filter(target=>target.hasRestrictions).map(target=>target.to)}};
}
export function paintCaptureRestrictions(ctx,view,bounds,screen,scale){
  if(!view)return;ctx.save();ctx.strokeStyle=CAPTURE_RESTRICTION_COLOR;ctx.lineWidth=Math.min(2.5,Math.max(1,scale*.08));
  ctx.setLineDash?.([Math.max(2,scale*.13),Math.max(1.5,scale*.08)]);
  forEachVisibleRegionRun(view.layer,bounds,(y,left,right)=>{for(let x=left;x<=right;x++){
    const [sx,sy]=screen([x,y]),inset=Math.min(scale*.18,6);ctx.strokeRect(sx+inset,sy+inset,Math.max(.5,scale-2*inset),Math.max(.5,scale-2*inset));
  }});ctx.restore();
}

// Optional analysis is position-scoped and cooperative. Neither painting nor
// hover performs policy work, and stale answers cannot repaint another board.
export function createCaptureRestrictionInspector({document:doc,prefix,analyze=captureRestrictionReport,onChange=()=>{}}){
  const $=name=>doc.getElementById(`${prefix}-restriction-${name}`),toggle=doc.getElementById(`${prefix}-restrictions`);
  const make=(tag,text="")=>{const node=doc.createElement(tag);node.textContent=text;return node;};
  let position=null,args=null,view=null,selected=null,request=0,destroyed=false,pending=null;
  function details(){
    const target=selected&&view?.targets.get(key(selected));$("details").replaceChildren();
    if(!target){$("target-note").textContent=selected?`${coordinate(selected)} has no occupied Black target in this report. No capture permission is inferred.`:"Choose an occupied Black target, or click one on the board.";return;}
    const candidates=target.candidates??[],allowed=candidates.filter(candidate=>candidate.status==="permitted");
    $("target-note").textContent=`Black ${piece(target.piece)} ${coordinate(target.to)}. ${target.summary??""} `+
      (candidates.length?`${allowed.length} candidate ${allowed.length===1?"capture passes":"captures pass"} these checks.`:"No actual White capturer currently reaches this target; this does not prescribe a future capture.");
    $("details").replaceChildren(...candidates.map(candidate=>{const li=make("li",captureRestrictionCandidateText(candidate));li.setAttribute("data-status",candidate.status);return li;}));
  }
  function render(){
    $("panel").hidden=!toggle.checked;$("note").textContent=CAPTURE_RESTRICTION_NOTE;
    if(!view){$("select").replaceChildren();$("select").disabled=true;$("target-note").textContent=pending?"Checking candidate captures for this position…":"Enable the overlay to inspect the current position.";$("details").replaceChildren();return;}
    const targets=[...view.targets.values()].sort((a,b)=>Number(b.hasRestrictions)-Number(a.hasRestrictions)||a.to[1]-b.to[1]||a.to[0]-b.to[0]);
    if(!selected||!view.targets.has(key(selected)))selected=targets.find(target=>target.hasRestrictions)?.to??targets[0]?.to??null;
    $("select").replaceChildren(...targets.map(target=>{const option=make("option",reviewOptionLabel(`Black ${piece(target.piece)} ${coordinate(target.to)}${target.hasRestrictions?" · restricted candidates":""}`,`${target.candidates?.length??0} candidates`));option.value=key(target.to);return option;}));
    $("select").disabled=!targets.length;$("select").value=selected?key(selected):"";
    $("note").textContent=CAPTURE_RESTRICTION_NOTE+` ${typeof view.report.scope==="string"?view.report.scope:JSON.stringify(view.report.scope??{})}`+(args?.viewNote?` ${args.viewNote}`:"");
    if(view.report.complete===false)$("note").textContent+=" This candidate inventory is incomplete.";details();
  }
  async function prepare(){
    if(destroyed||!toggle.checked||!args){render();onChange();return;}
    if(view||pending){render();onChange();return pending;}
    const current=++request,input={...args,board:new Map(args.board),history:[...(args.history??[])],isCurrent:()=>!destroyed&&current===request};
    const task=withJoinedContext(input).then(prepared=>input.isCurrent()?analyze(prepared):{cancelled:true});pending=task;render();onChange();
    try{const report=await task;if(destroyed||current!==request)return;if(report.cancelled){pending=null;render();return;}view=captureRestrictionView(report);pending=null;render();onChange();}
    catch(error){if(destroyed||current!==request)return;pending=null;render();$("target-note").textContent=`Capture restrictions unavailable: ${error.message}`;onChange();}
  }
  toggle.onchange=()=>{if(!toggle.checked){request++;pending=null;}return prepare();};
  $("select").onchange=()=>{selected=$("select").value.split(",").map(Number);details();onChange();};
  return {setPosition(token,input){if(token===position)return;position=token;args=input;request++;pending=null;view=null;selected=null;return prepare();},
    inspect(at){if(!toggle.checked)return;selected=[...at];$("select").value=key(at);details();},
    labelAt(at){if(!toggle.checked||!view||!Array.isArray(at))return "";const target=view.targets.get(key(at));if(!target)return "";return target.hasRestrictions?"capture restrictions: inspect this Black target for candidate-specific reasons":"no rejected capture in this inventory; no next-move permission is inferred";},
    paint(ctx,bounds,screen,scale){if(toggle.checked)paintCaptureRestrictions(ctx,view,bounds,screen,scale);},
    get view(){return view;},get pending(){return pending;},destroy(){destroyed=true;request++;pending=null;}};
}
