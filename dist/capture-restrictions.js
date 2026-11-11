// Read-only capture diagnostics. These reuse the executable policy checks;
// passing them is not a selected response or a complete queen-release proof.
import {compileWhiteCapturePolicy,whiteGuardianPositions,registerQueenTargetDefense,authoredGateBishopGroups} from "./white-strategy.js";
import {whiteCapturersOf,createDefenderSafetyContext} from "./exposed-squares.js";
import {compileReleaseInvariants,releaseInvariantActorLocations,checkReleaseInvariants,checkReleaseMove} from "./release-invariants.js";
import {isAuthoredWhiteCapture} from "./white-guardian-exceptions.js";

const key=p=>p.join(","),point=k=>k.split(",").map(Number),same=(a,b)=>a&&b&&key(a)===key(b);
const pieceName=p=>p?.replace(/[WB]$/,"").replace(/s$/,"")??"piece";
const ordinaryTargets=new Set(["queensB","rooksB","bishopsB","pawnsB"]);
const yieldTask=()=>new Promise(resolve=>setTimeout(resolve,0));
export const CAPTURE_RESTRICTION_SCOPE="Current-position diagnostics for physically legal White captures of occupied Black squares on this finite board. Permitted means the displayed capture checks pass, not that this is the next programmed move or that its full release continuation is proved. Unmarked or empty squares are not certified safe. State-queen route planning, adjoining geometry and general future continuations are not searched.";

function setupBoard(board,history){
  const setup=new Map(board);
  for(let i=history.length-1;i>=0;i--){const move=history[i];if(!move.from||!move.to)continue;
    setup.delete(key(move.to));setup.set(key(move.from),move.piece);if(move.captured)setup.set(key(move.to),move.captured);}
  return setup;
}
function violationText(v){
  if(v.kind==="defended-gate-bishop-capture")return `The original gate bishop is defended after this capture: ${(v.defenders??[]).map(d=>`Black ${pieceName(d.piece)} (${d.from})`).join(", ")} can recapture on (${v.to}).`;
  const actor=`Black ${pieceName(v.piece)}${v.origin?` originally at (${v.origin})`:""}${v.from?` now at (${v.from})`:""}`;
  if(v.kind==="initially-immobile-black-piece-mobile")return `${actor} would gain a move${v.to?` to (${v.to})`:""}.`;
  if(v.kind==="initially-immobile-black-piece-moved")return `${actor} has already moved despite its original immobility requirement.`;
  if(v.kind==="release-actor-identity-unknown")return `The identity or location of ${actor} cannot be established from this setup and history.`;
  return v.reason??`${v.kind}: ${actor}.`;
}
const reason=(code,text)=>({code,text});

export async function captureRestrictionReport({template,board=null,history=[],policy=null,baseline=null,actorLocations=null,
  stateQueenOrigin=null,activeRelease=false,remainingQueenBudget=null,targets=null,isCurrent=()=>true}={}){
  if(!template)throw new Error("Capture diagnostics need an original component template.");
  board=new Map(board??template.pieces.map(([x,y,p])=>[`${x},${y}`,p]));history=[...history];
  policy??=compileWhiteCapturePolicy({...template,...(stateQueenOrigin?{stateQueenOrigins:[stateQueenOrigin]}:{})});
  baseline??=compileReleaseInvariants(template,{gateBishopGroups:template.gateBishopGroups??authoredGateBishopGroups(template.source)});
  actorLocations??=releaseInvariantActorLocations(setupBoard(board,history),{baseline});
  const invariantOptions={baseline,actorLocations,history},before=checkReleaseInvariants(board,invariantOptions);
  const positions=whiteGuardianPositions(policy,{history}),guardians=new Map();
  positions.forEach((at,i)=>{if(at&&board.get(key(at))===policy.actors[i].piece)guardians.set(key(at),policy.actors[i]);});
  let stateQueen=stateQueenOrigin??policy.stateQueenOrigins?.[0]??null;
  for(const move of history){if(same(move.from,stateQueen))stateQueen=move.piece==="queensW"?move.to:null;else if(same(move.to,stateQueen)&&move.captured)stateQueen=null;}
  const bounds={...policy.bounds};for(const at of board.keys()){const [x,y]=point(at);bounds.minX=Math.min(bounds.minX,x);bounds.maxX=Math.max(bounds.maxX,x);bounds.minY=Math.min(bounds.minY,y);bounds.maxY=Math.max(bounds.maxY,y);}
  const selected=targets?new Set(targets.map(key)):null,result=[];
  let processed=0;
  for(const [at,piece]of board){
    if(!piece?.endsWith("B")||selected&&!selected.has(at))continue;
    if(!isCurrent())return {complete:false,cancelled:true,scope:CAPTURE_RESTRICTION_SCOPE,targets:[]};
    const to=point(at),physical=whiteCapturersOf(board,to,{bounds}),candidates=[];
    // No practical multi-queen chain search is needed to assess one capture.
    const defense=piece==="queensB"&&physical.length?registerQueenTargetDefense(board,to,policy,{history,remainingQueenBudget:null}):null;
    const exposed=defense?.originallyExposed&&!defense.unsafeInOriginalPosition;
    for(const capturer of physical){
      const move={from:capturer.from,to,piece:capturer.piece,captured:piece},actor=guardians.get(key(move.from));
      const candidate={from:[...move.from],piece:move.piece,status:"permitted",reasonCode:"capture-checks-pass",reason:"Passes the displayed capture checks; priority and continuation may still select another move.",
        defenders:[],violations:[],blackReply:null,reasons:[],...(actor?{originalActor:[...actor.origin]}:{})};
      if(piece==="kingsB"){
        candidate.reasonCode="terminal-king-capture";candidate.reason="Legal capture of Black's king ends the game and has absolute White priority, regardless of ordinary guardian restrictions or Black defenses.";
        candidates.push(candidate);continue;
      }
      const failures=[],unsupported=[];
      if(defense?.unsafeInOriginalPosition)failures.push(reason("original-unsafe-exposed","This is an originally unsafe exposed square. Capturing a register queen here remains forbidden even if current blockers or defenders have changed."));
      const special=isAuthoredWhiteCapture(move,policy.captureExceptions);
      if(special)candidate.exception=policy.captureExceptions.find(rule=>isAuthoredWhiteCapture(move,[rule]))?.reason;
      if(!exposed){
        if(same(move.from,stateQueen)||actor?.role==="state-queen")unsupported.push(reason("state-queen-release-plan","The state queen is not an ordinary guardian. Her captures require a supported release or authored continuation, which this display does not search."));
        else if(!actor)unsupported.push(reason("no-original-guardian","This current White piece has no surviving original guardian identity in this fixture; a replacement does not inherit an ordinary guardian role."));
        else if(!actor.enabled)failures.push(reason("excluded-guardian",`${actor.reason??"This White actor is excluded from ordinary guardian captures."} Physical king captures and permitted exposed-register captures have separate priority.`));
        if(!special&&!ordinaryTargets.has(piece))unsupported.push(reason("unsupported-target","The ordinary last-moved-piece dispatcher has no generic capture rule for a Black knight. This is not a chess-legality prohibition."));
      }
      if(!before.ok){
        candidate.violations=[...before.violations];
        unsupported.push(reason("invalid-position",`The supplied position already violates or lacks a construction identity: ${before.violations.map(violationText).join(" ")} This is not a newly caused capture violation.`));
      }else{
        const immediate=checkReleaseMove(board,move,invariantOptions);
        if(!immediate.ok){candidate.violations=immediate.violations;candidate.defenders=immediate.violations.flatMap(v=>v.defenders??[]);
          failures.push(reason(immediate.violations.some(v=>v.kind==="defended-gate-bishop-capture")?"defended-gate-bishop":"immobility-after-capture",immediate.violations.map(violationText).join(" ")));}
        // Queen captures always receive the blocker-reply safeguard. During
        // a release it also applies to optional non-queen guardian captures.
        if(immediate.ok&&(piece==="queensB"||activeRelease&&move.piece!=="queensW"&&!special)){
          const after=new Map(board);after.delete(key(move.from));after.set(at,move.piece);
          const context=createDefenderSafetyContext(template,{board:after,baseline,actorLocations,history:[...history,move]});
          const safety=context.check(after,new Set());
          if(!safety.ok){candidate.violations.push(...safety.violations);candidate.blackReply=safety.reply??null;
            failures.push(reason(safety.reply?"black-blocker-reply":"immobility-after-capture",`${safety.reply?`After the capture, Black ${pieceName(safety.reply.piece)} can move (${safety.reply.from}) → (${safety.reply.to}). `:""}${safety.violations.map(violationText).join(" ")}`));}
        }
      }
      // The same queen-specific check used by the actual capture dispatcher
      // remains authoritative for its original classification and safety.
      const actualCheck=defense?.captureChecks?.find(check=>same(check.capture.from,move.from)&&check.capture.piece===move.piece);
      if(actualCheck?.ok===false&&!failures.some(r=>["black-blocker-reply","immobility-after-capture"].includes(r.code))){
        candidate.violations.push(...actualCheck.violations??[]);candidate.blackReply??=actualCheck.reply??null;
        failures.push(reason("unsafe-queen-capture",`${actualCheck.reply?`Black's blocker reply (${actualCheck.reply.from}) → (${actualCheck.reply.to}) would open the construction. `:""}${(actualCheck.violations??[]).map(violationText).join(" ")}`));}
      candidate.reasons=[...failures,...unsupported];
      if(candidate.reasons.length){candidate.status=failures.length?"forbidden":unsupported.some(r=>r.code==="invalid-position")?"unchecked":"not-prescribed";
        candidate.reasonCode=candidate.reasons[0].code;candidate.reason=candidate.reasons.map(r=>r.text).join(" ");}
      else if(exposed)candidate.reason="An actual safe exposed-register capture is available. Use the designated original squares with their current occupants in order; king capture remains first.";
      candidates.push(candidate);
    }
    const hasRestrictions=candidates.some(c=>c.status==="forbidden"||c.status==="not-prescribed"),permitted=candidates.filter(c=>c.status==="permitted").length;
    result.push({to,piece,hasRestrictions,originalExposure:defense?.originalClassification??defense?.classification??null,candidates,
      summary:!candidates.length?"No White piece can physically capture this occupant on the displayed board.":`${permitted} of ${candidates.length} physical captures pass the displayed checks. ${hasRestrictions?"Restrictions depend on the capturer and current blockers.":"No complete continuation or next-move claim is made."}`});
    if(++processed%8===0)await yieldTask();
  }
  return {complete:isCurrent(),cancelled:!isCurrent(),scope:CAPTURE_RESTRICTION_SCOPE,activeRelease,targets:isCurrent()?result:[]};
}
