import {WHITE_RELEASE_ROUTES} from "../../strategy/release/white-release-routes.js";
import {finalClockContact,lockFlankProgress,marchDestination} from "../routes/victory-march-destination.js";
import {originalDeviationRegions} from "../../analysis/components/black-deviation-regions.js";
import {whitePieceAttackersAfter} from "../../strategy/white/white-mainline-continuation.js";
import {checkedTransitionPath} from "../routes/victory-march-transition-path.js";
import {SparseGame} from "../../chess/game.js";
import {appendPieceHistory,preparePieceHistory} from "../../chess/piece-origins.js";
import {onBoardSegment,queenAligned} from "../../chess/board-geometry.js";
import {marchConfinementViolation} from "../victory-march-confinement.js";
import {victoryMarchState} from "../victory-march-state.js";
import {clockShieldDefense} from "./victory-march-clock-defense.js";

const points=[[4,26],[22,26],[22,14],[18,14],[4,14]];
const critical=[[[7,23]],[[17,21],[23,25]],[[23,13]],[[15,11]],[[7,11]]];
const gateOrigins=[[8,22],[12,26],[30,18],[24,12],[14,10],[10,14]];

function* livingGateBishops(game,clock,template,lookup) {
  for(const origin of gateOrigins){
    if(template.pieceMap.get(key(origin))!=="bishopsB")continue;
    const start=[clock[0]+origin[0],clock[1]+origin[1]],to=liveSquare(start,game.history,"bishopsB",lookup);
    if(to && to[0]>=clock[0] && to[0]<clock[0]+template.width && to[1]>=clock[1] && to[1]<clock[1]+template.height)
      yield {origin,to};
  }
}

const shieldGates=at=>[0,3].map(i=>({pawn:at(critical[i][0]),mark:at(points[i])}));

// A clock reset can change a defender's ray or leave the existing shield
// uncovered for a turn. Test the same bishop capture as the interior route.
export async function haltClockResetShield(game,march,{clock},options) {
  const placed=game.store.manifest.overview.components.find(([id,x,y])=>x===clock[0]&&y===clock[1]&&
    game.store.templates[id].source.startsWith("transitions/fifty_move_rule_gate"));
  if(!placed)return null;
  const bishops=Array.from(livingGateBishops(game,clock,game.store.templates[placed[0]],options?.lookup),b=>b.to);
  const at=([x,y])=>[clock[0]+x,clock[1]+y];
  return clockShieldDefense(game,bishops,shieldGates(at),{...options,march});
}
// A guard holds both diagonals on the marked rank. The same original
// bishop can return to the other diagonal after leaving its usual seat.
function exchangeGate([x,y]){
  if(y===26&&(x===12||x===14))return "upper";
  if(y===14&&(x===8||x===10))return "lower";
  return null;
}
const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1],key=p=>p.join(",");
const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
const between=(p,a,b)=>queenAligned(a,p)&&onBoardSegment(p,a,b);

function after(board,m,history=[...board.history,m]){
  const next=new SparseGame(board.store);next.restore(board);next.history=history;
  next.applySparseMove(m.from,m.to,m.piece,m.captured);return next;
}

function original(at,piece,history,lookup,end=history.length){
  if(end===history.length&&lookup?.matches(history))return lookup.originAt(at,piece);
  let start=lookup?.matches(history)?lookup.firstTouchBlock([at]):0;
  for(let i=end-1;i>=start;i--){
    const m=history[i];if(same(m.to,at)){if(m.piece!==piece)return null;at=m.from;start=0;}
    else if(same(m.from,at))return null;
  }
  return at;
}

// The vulnerability sacrifice in the sealed HALT clock has two physical
// continuations. If Black takes the locally released queen, a different
// free queen can immediately capture the original guard pawn. Reconstruct
// the evidence from the pre-capture board for both manual and proposed play.
export async function verifiedHaltClockExchange(game,move,history,attackers,invariants,isCurrent,clocks,lookup){
  if(move.piece!=="queensW"||move.captured!=="bishopsB"||attackers.length!==1||attackers[0].piece!=="pawnsB")return false;
  const destination=marchDestination(game.store);
  for(const [,i,x,y] of clocks){
    const t=game.store.templates[i];if(!t.source.startsWith("transitions/fifty_move_rule_gate"))continue;
    const local=([u,v])=>[u-x,v-y],world=([u,v])=>[x+u,y+v],at=local(move.to);
    const gate=exchangeGate(at);if(!gate)continue;
    const upper=gate==="upper";
    const pawn=world(upper?[13,27]:[9,15]),reply=attackers[0];
    if(!same(reply.from,pawn))continue;
    if(!lookup?.matches(history))lookup=preparePieceHistory(history);
    const criticalSquare=world(upper?[7,23]:[15,11]);
    const releasedOrigin=world(releases.get(key(local(criticalSquare))).at(-1).slice(0,2));
    const native=original(move.from,"queensW",history,lookup);
    if(!same(native,releasedOrigin)||t.pieceMap.get(key(local(native)))!=="queensW"||same(native,game.store.manifest.markers?.whiteQueenStart))continue;
    if(!same(original(pawn,"pawnsB",history,lookup),pawn))continue;
    const bishop=original(move.to,"bishopsB",history,lookup);
    if(!bishop||!(upper?[[8,22],[12,26]]:[[14,10],[10,14]]).some(p=>same(world(p),bishop)))continue;
    const halt=destination.halts.find(p=>p[0]+22===x+4);if(!halt)continue;
    const before=new SparseGame(game.store);before.restore(game);before.history=history;
    const march=await victoryMarchState(before,isCurrent,lookup);if(!march?.part)continue;
    const clockLock=destination.locks.find(([u,v])=>u===x&&v===y+t.height);
    const contact=finalClockContact(before,march,{clock:[x,y],halt,clockLock},lookup);
    if(!contact)continue;
    const entrance=world(points[0]),recent=history.slice(contact.index);
    const entered=recent.findIndex(m=>m.piece==="queensW"&&same(m.to,entrance)&&m.from[0]===x+4&&m.from[1]>m.to[1]);
    if(entered<0)continue;
    const entry=entered+contact.index;
    const start=lookup?.firstTouchBlock([criticalSquare,native])??0;
    const localHistory=history.slice(start);
    const breach=localHistory.findIndex(m=>m.piece==="queensW"&&m.captured==="pawnsB"&&same(m.to,criticalSquare)&&same(m.from,world(points[upper?0:3])));
    if(breach<0||!same(original(criticalSquare,"pawnsB",history,lookup,start+breach),criticalSquare)||
        localHistory.findIndex(m=>m.piece==="queensW"&&same(m.from,native))<=breach)continue;
    const landingHistory=appendPieceHistory(history,move,lookup),landing=after(before,move,landingHistory.history);
    const replyHistory=appendPieceHistory(landing.history,reply,landingHistory.lookup),arrival=after(landing,reply,replyHistory.history);
    for(const [board,m,index] of [[landing,move,landingHistory.lookup],[arrival,reply,replyHistory.lookup]]){
      const changed=[m.from,m.to];
      if(await invariants.changedPositionViolation(board,changed,board.history,isCurrent,true,false,index)||
        await marchConfinementViolation(board,changed,board.history,isCurrent,{lookup:index}))return false;
    }
    // Both endpoints must lie in this clock. No eligible recapturer can be
    // farther away than the longest file, rank or diagonal of the template.
    for(const ray of await arrival.slidingRayLimits(move.to,"queensB",{captureType:"queensW",maxDistance:Math.max(t.width,t.height)-1}))if(ray.capture){
      const from=ray.blockerSquare,take={from,to:move.to,piece:"queensW",captured:"pawnsB"};
      const [u,v]=local(from),other=original(from,"queensW",history,lookup);
      if(u<0||u>=t.width||v<0||v>=t.height||!other||same(other,game.store.manifest.markers?.whiteQueenStart))continue;
      const movedHere=t.pieceMap.get(key(local(other)))==="queensW"&&
        history.slice(lookup?.firstTouchBlock([other])??0).some(m=>m.piece==="queensW"&&same(m.from,other))||
        history.slice(entry).some((m,j)=>m.piece==="queensW"&&same(m.to,world(points[0]))&&m.from[0]===x+4&&m.from[1]>m.to[1]&&
          same(liveSquare(m.to,history.slice(entry+j+1),"queensW"),from));
      if(!movedHere||!await arrival.validatePattern(take.piece,from,take.to,take.captured))continue;
      if(await invariants.captureViolation(arrival,take,arrival.history,{isCurrent,lookup:replyHistory.lookup})||
        await invariants.actorMoveViolation(take,arrival.history)||(await whitePieceAttackersAfter(arrival,take)).length)continue;
      const finishHistory=appendPieceHistory(arrival.history,take,replyHistory.lookup);
      const finish=after(arrival,take,finishHistory.history),changed=[from,take.to];
      if(!await invariants.changedPositionViolation(finish,changed,finish.history,isCurrent,true,false,finishHistory.lookup)&&
        !await marchConfinementViolation(finish,changed,finish.history,isCurrent,{lookup:finishHistory.lookup})&&
        !await invariants.newlyEnabledPawnViolation(arrival,take,{isCurrent,afterCandidate:marchConfinementViolation,lookup:replyHistory.lookup}))return true;
    }
  }
  return false;
}

function liveSquare(origin,history,piece,lookup){
  if(lookup?.matches(history))return lookup.matchingPositionOf(origin,piece);
  let at=origin;
  for(const m of history){
    if(same(m.from,at)&&m.piece===piece)at=m.to;
    else if(same(m.to,at)&&m.captured===piece)return null;
  }
  return at;
}

// Use the original local critical-pawn clearances for both clock templates.
// START differs in the two initial bishops but has the same material walls.
const releases=new Map();
for(const rows of ["transitions/fifty_move_rule_gate.txt","transitions/fifty_move_rule_gate_start.txt"].map(s=>WHITE_RELEASE_ROUTES[s])){
  for(const row of rows){
    const i=row.findIndex(m=>m[5]==="pawnsB");if(i<0)continue;
    const seq=row.slice(i),id=key(seq[0].slice(2,4));
    if(!releases.has(id)||seq.length<releases.get(id).length)releases.set(id,seq);
  }
}
// The visiting queen must also cover the gate bishop's open square on
// Black's intervening turn. Keep the critical diagonal until the White pawn
// occupies the vacancy, then return to the pawn stack from its other side.
for(const [id,cover,bend] of [["7,23",[5,25],[5,23]],["15,11",[17,13],[17,11]]]){
  const seq=releases.get(id),[step,first,pawn,second,...rest]=seq;
  releases.set(id,[step,[...first.slice(0,2),...cover,"queensW"],pawn,[...cover,...bend,"queensW"],
    [...bend,...second.slice(2)],...rest]);
}

export async function finalHaltClockMarch(game,march,active,contact,options){
  const {clock,halt,lock,index,file}=contact,{accept,isCurrent,invariants,checkpoint,acceptOn,lookup}=options;
  const at=([x,y])=>[clock[0]+x,clock[1]+y],loc=([x,y])=>[x-clock[0],y-clock[1]];
  const blocked=reason=>({ok:false,haltClockBlocked:true,reason});
  let shield=null,needsCover=false;
  const offer=async(from,to,piece,stage,reason)=>{
    if(!from||!isCurrent()||same(from,to)||await game.pieceAt(...from)!==piece)return null;
    const captured=await game.pieceAt(...to);
    if(captured?.endsWith("W")||!await game.validatePattern(piece,from,to,captured))return null;
    const move={from,to,piece,captured},context={travelling:piece==="queensW",inTransition:true};
    const attackers=piece==="queensW"||stage==="halt-clock-clearance"?await whitePieceAttackersAfter(game,move):[];
    if(attackers.length&&(captured!=="bishopsB"||stage!=="halt-clock-bishop"||attackers.length!==1||attackers[0].piece!=="pawnsB"))return null;
    if(!await accept(move,context))return null;
    if(shield&&!await shield.safe(move)){needsCover=true;return null;}
    return {ok:true,move,stage,reason,...context};
  };
  const recent=game.history.slice(index),entrance=at(points[0]),lockFoot=[file,lock[1]+3];
  const entry=recent.findIndex(m=>m.piece==="queensW"&&same(m.to,entrance)&&m.from[0]===file&&m.from[1]>m.to[1]);
  if(entry<0){
    const actors=new Map(active.actors.map(p=>[key(p),p]));
    for(const [j,m] of recent.entries()){
      if(m.piece!=="queensW"||m.to[1]<lockFoot[1]||Math.abs(m.to[0]-file)>1)continue;
      const live=liveSquare(m.to,recent.slice(j+1),"queensW");
      if(live&&!same(original(live,"queensW",game.history,lookup),game.store.manifest.markers.whiteQueenStart))actors.set(key(live),live);
    }
    const near=[...actors.values()].filter(p=>p[1]>=lockFoot[1]&&Math.abs(p[0]-file)<=1).sort((a,b)=>a[1]-b[1]);
    for(const from of near)if(from[0]===file){
      const go=await offer(from,entrance,"queensW","halt-clock-entry","Descend from the HALT lock to square 1 of its clock gate.");if(go)return go;
    }
    for(const from of near){
      const go=await offer(from,lockFoot,"queensW","halt-lock","Enter the bottom of the HALT lock above its clock gate.");if(go)return go;
    }
    for(const dx of [3,5]){
      const flank=[lock[0]+dx,lock[1]+4];
      if(await game.pieceAt(...flank)!=="pawnsB")continue;
      for(const from of near){
        const go=await offer(from,flank,"queensW","bishop-lock","Remove the other flank pawn that guards entry to the HALT clock.");if(go)return go;
      }
    }
    // Leaving one cleared flank can enable the pawn directly behind it to
    // advance and attack the blue entrance. Approach from the other flank
    // if the landing and the next step are both safe on their actual boards.
    for(const from of near)for(const dx of [3,5]){
      const flank=[lock[0]+dx,lock[1]+4];
      if(await game.pieceAt(...flank))continue;
      const align=await offer(from,flank,"queensW","halt-lock","Cross the cleared lock to approach its bottom entrance from the safe flank.");
      if(!align)continue;
      const probe=after(game,align.move),step={from:flank,to:lockFoot,piece:"queensW",captured:await probe.pieceAt(...lockFoot)};
      if(!(await whitePieceAttackersAfter(probe,step)).length&&await acceptOn(probe,step,{travelling:true,inTransition:true}))return align;
    }
    if(near.length&&lockFlankProgress(game,lock,contact.first).pawns.every(p=>!p))
      return blocked("Both HALT lock flanks have been cleared, but the bottom entrance has no safe approach.");
    // A second original flank pawn or a central defender can still close
    // the lock. The ordinary lock assault must finish before entry.
    return null;
  }
  const history=recent.slice(entry),placed=game.store.manifest.overview.components.find(([i,x,y])=>x===clock[0]&&y===clock[1]&&
    game.store.templates[i].source.startsWith("transitions/fifty_move_rule_gate"));
  if(!placed)return blocked("The clock below the breached HALT lock has no original gate placement.");
  const template=game.store.templates[placed[0]],inClock=p=>p[0]>=clock[0]&&p[0]<clock[0]+template.width&&p[1]>=clock[1]&&p[1]<clock[1]+template.height;
  const native=new Set(),vacated=new Set(),entered=new Set([key(entrance)]);
  const stateOrigin=game.store.manifest.markers?.whiteQueenStart;
  // Follow each wall queen from her first departure. START also places
  // the state queen on square 1, which never supplies a native helper.
  function trackNative(m){
    if(m.captured==="queensW"){
      native.delete(key(m.to));
      if(inClock(m.to))vacated.add(key(m.to));
    }
    if(m.piece!=="queensW")return;
    const local=inClock(m.from);
    if(!local&&!native.size)return;
    const from=key(m.from),released=native.delete(from);
    if(released||local&&!vacated.has(from)&&!same(m.from,stateOrigin)&&
      template.pieceMap.get(key(loc(m.from)))==="queensW")native.add(key(m.to));
    if(local)vacated.add(from);
  }
  // A locked prefix with only the original state queen moving and no
  // captures cannot have activated or removed a native helper.
  const trail=lookup?.matches(game.history)?lookup:null;
  const start=trail?.quietPrefix?.(stateOrigin)?.length??0;
  for(let i=start;i<=index+entry;i++)trackNative(game.history[i]);
  let visited=0,lastVisit=0;
  for(let i=1;i<history.length;i++){
    trackNative(history[i]);
    const m=history[i],from=key(m.from),to=key(m.to);
    if(m.captured==="queensW")entered.delete(to);
    if(m.piece!=="queensW")continue;
    const traveller=entered.delete(from);
    if(traveller||same(m.to,entrance)&&m.from[0]===file&&m.from[1]>entrance[1])entered.add(to);
    if((entered.has(to)||native.has(to))&&visited+1<points.length&&same(m.to,at(points[visited+1]))){visited++;lastVisit=i;}
  }
  for(const k of native)if(!inClock(k.split(",").map(Number)))native.delete(k);
  const travellers=[...new Set([...entered,...native])].map(k=>k.split(",").map(Number));
  const here=at(points[visited]),next=visited<4?at(points[visited+1]):[file,halt[1]+16];
  if(visited===4){
    const exit=history.findLastIndex((m,j)=>j>lastVisit&&m.piece==="queensW"&&same(m.from,here)&&m.to[0]===file&&m.to[1]<clock[1]);
    const front=exit<0?null:liveSquare(history[exit].to,history.slice(exit+1),"queensW");
    if(front||game.dynamic.get(key(next))==="queensW"){
      const {finishHaltChamber}=await import("./victory-march-halt-finish.js");
      const finish=from=>finishHaltChamber(game,march,halt,from,offer,options);
      if(front){
        const move=await finish(front);if(move)return move;
      }
      // A wall queen can already have descended before the lock breach.
      // Follow her off the landing too, in case the next queen is boxed
      // behind her after entering the same chamber.
      for(let i=index+entry+lastVisit-1;i>=contact.first;i--){
        const m=game.history[i];
        if(m.piece!=="queensW"||!same(m.to,next)||m.from[0]!==file||m.from[1]<clock[1])continue;
        const earlier=liveSquare(next,game.history.slice(i+1),"queensW");
        if(!earlier||earlier[1]>=clock[1]||same(earlier,front)||same(original(earlier,"queensW",game.history,lookup),stateOrigin))continue;
        const move=await finish(earlier);if(move)return move;
      }
      if(front)return blocked("The queen in HALT has no safe approach to its king.");
    }
  }
  const part=history.slice(lastVisit+1);
  const tookCritical=m=>m.piece==="queensW"&&m.captured==="pawnsB"&&critical[visited].some(p=>same(m.to,at(p)))&&same(m.from,here);
  let releaseHistory=part,capture=part.findIndex(tookCritical),reused=false;
  if(capture<0){
    // A queen can rejoin a leg that another queen already opened after
    // entry. The pawn and its helper keep their physical identities.
    let old=trail?.firstTouchBlock?.([here])??0;
    while(old<game.history.length&&!tookCritical(game.history[old]))old++;
    if(old<game.history.length){
      const seq=releases.get(key(loc(game.history[old].to))),row=seq.at(-1),origin=at(row.slice(0,2));
      const moved=game.history.slice(old+1).some(m=>m.piece==="queensW"&&same(m.from,origin)&&same(m.to,at(row.slice(2,4))));
      const helper=moved&&liveSquare(origin,game.history,"queensW",lookup);
      if(helper&&inClock(helper)){
        native.add(key(helper));if(!travellers.some(p=>same(helper,p)))travellers.push(helper);
        releaseHistory=game.history;capture=old;reused=true;
      }
    }
  }
  const targets=[],bishops=[];let localGateSurvives=false;
  for(const {origin,to} of livingGateBishops(game,clock,template,lookup)){
    bishops.push(to);
    if(visited===0&&(same(origin,[8,22])||same(origin,[12,26]))||
        visited===3&&(same(origin,[14,10])||same(origin,[10,14])))localGateSurvives=true;
    if(!same(to,here)&&between(to,here,next)||await game.validatePattern("bishopsB",to,next,"queensW"))
      targets.push({to,stage:"halt-clock-bishop",reason:"Capture the bishop closing the interior clock gate."});
  }
  shield=await clockShieldDefense(game,bishops,shieldGates(at),{...options,march});
  const helpersFirst=[...travellers].sort((a,b)=>Number(native.has(key(b)))-Number(native.has(key(a))));
  // A released lower helper can still be boxed behind the adjacent pawn.
  // This clearance serves both a guarded bishop exchange and a shield handoff.
  const clearLowerHelper=async()=>{
    if(await game.pieceAt(...at([16,9]))!=="pawnsW")return null;
    const blocker=at([16,10]),state=game.store.manifest.markers?.whiteQueenStart;
    if(state&&await game.pieceAt(...blocker)==="queensW"&&same(original(blocker,"queensW",game.history,lookup),state)){
      for(const p of [[17,11],[17,10],[16,11]]){
        const move=await offer(blocker,at(p),"queensW","halt-clock-release","Move the original state queen aside so the lower wall pawn can advance.");
        if(move)return move;
      }
    }
    return offer(at([16,9]),blocker,"pawnsW","halt-clock-release","Advance the pawn in front of the released lower queen so she can reach the bishop.");
  };
  if(shield&&!await shield.safe(null)){
    const guard=await shield.defend(helpersFirst,offer);if(guard)return guard;
  }
  let unlocked=false;
  if(capture>=0){
    const seq=releases.get(key(loc(releaseHistory[capture].to)));let step=1;
    for(const m of releaseHistory.slice(capture+1)){
      const r=seq[step];if(!r)break;
      if(m.piece===r[4]&&same(m.from,at(r.slice(0,2)))&&same(m.to,at(r.slice(2,4))))step++;
    }
    if(!reused&&step<seq.length&&(targets.length||localGateSurvives)){
      const [x,y,u,v,piece]=seq[step],reply=await offer(at([x,y]),at([u,v]),piece,"halt-clock-release",
        "Clear the captured critical pawn’s wall to release a queen inside the HALT clock gate.");
      if(reply)return reply;
      // A native responder can already be free following an intervening
      // mandatory capture. The current board decides its availability.
      if(!native.size&&targets.length)return blocked("The critical pawn was captured, but its next interior clearance is blocked.");
    }
    unlocked=true;
  }
  const releasedFirst=helpersFirst;
  // A compulsory capture can put the lead partway along this very rank.
  // A guard pawn can also advance onto it before the queen arrives. Follow
  // the first real obstruction from the front, preserving all capture rules.
  const front=releasedFirst.filter(p=>!same(p,next)&&between(p,here,next)).sort((a,b)=>distance(a,next)-distance(b,next));
  for(const from of front){
    const go=await offer(from,next,"queensW",visited===4?"halt":"halt-clock-mainline",
      visited===4?"Leave square 5 through the bottom vertical pipe into HALT.":"Follow the marked interior path to square "+(visited+2)+" of the HALT clock gate.");
    if(go)return go;
    const dx=Math.sign(next[0]-from[0]),dy=Math.sign(next[1]-from[1]);
    for(let n=1;n<distance(from,next);n++){
      const to=[from[0]+dx*n,from[1]+dy*n],p=await game.pieceAt(...to);
      if(!p)continue;
      if(p==="pawnsB"||p==="bishopsB"){
        const take=await offer(from,to,"queensW","halt-clock-obstruction","Capture the piece blocking the next marked clock square.");
        if(take)return take;
      }
      break;
    }
  }
  if(needsCover){
    const guard=await shield.defend(helpersFirst,offer);if(guard)return guard;
    if(visited===3&&native.size){const clear=await clearLowerHelper();if(clear)return clear;}
  }
  if(!unlocked){
    for(const from of travellers.filter(p=>same(p,here))){
      for(const pawn of critical[visited]){
        const target=at(pawn);if(await game.pieceAt(...target)!=="pawnsB")continue;
        const take=await offer(from,target,"queensW","halt-clock-critical","Capture the undefended critical pawn at the closed clock gate.");if(take)return take;
      }
    }
    if(!front.length)for(const from of releasedFirst){
      const rejoin=await offer(from,here,"queensW","halt-clock-rejoin","Return to the marked route after the required capture.");if(rejoin)return rejoin;
    }
  }
  const free=async(actors,goals)=>{
    for(const goal of goals)for(const from of actors){
      const move=await offer(from,goal.to,"queensW",goal.stage,goal.reason);if(move)return move;
    }
    const mask=originalDeviationRegions(template);
    const cleared=reused?releaseHistory.slice(capture):history;
    const holes=new Set(cleared.flatMap(m=>m.piece.endsWith("W")&&inClock(m.from)?[key(m.from),key(m.to)]:[]));
    const inside=(_,p)=>inClock(p)&&(mask.interior.has(key(loc(p)))||mask.corridors.has(key(loc(p)))||holes.has(key(p)));
    const owned=new Set(actors.map(key));
    return checkedTransitionPath(game,march,{actors,owns:p=>owned.has(key(p))},goals,
      (from,goal,via)=>offer(from,via??goal.to,"queensW",goal.stage,goal.reason),isCurrent,inside,invariants,checkpoint,acceptOn,true,lookup);
  };
  if(unlocked){
    const sinceCapture=releaseHistory.slice(capture),lead=liveSquare(here,reused?part:sinceCapture,"queensW");
    const originOfHelper=at(releases.get(key(loc(sinceCapture[0].to))).at(-1).slice(0,2));
    const fresh=releasedFirst.filter(p=>{
      if(!native.has(key(p)))return false;
      const origin=original(p,"queensW",game.history,lookup);
      return same(origin,originOfHelper)&&sinceCapture.some(m=>m.piece==="queensW"&&same(m.from,origin));
    });
    for(const m of sinceCapture){
      if(m.captured!=="bishopsB"||!exchangeGate(loc(m.to)))continue;
      const target=m.to;
      if(await game.pieceAt(...target)!=="pawnsB")continue;
      for(const from of releasedFirst){
        const take=await offer(from,target,"queensW","halt-clock-exchange","Retake the original guard pawn after it captures the released queen.");if(take)return take;
      }
    }
    if(targets.length){
      const direct=await free(releasedFirst,targets);if(direct)return direct;
      for(const obstacle of targets){
        const helpers=fresh,leaders=lead?[lead]:releasedFirst.filter(p=>!fresh.some(q=>same(p,q)));
        const gate=exchangeGate(loc(obstacle.to)),upper=gate==="upper",lower=gate==="lower";
        if((upper||lower)&&helpers.length&&leaders.length){
          const escort={to:here,stage:"halt-clock-escort",reason:"Place the travelling queen behind the released queen to cover the gate exchange."};
          if(!leaders.some(p=>same(p,here))&&!helpers.some(p=>same(p,here))){
            const support=await free(leaders,[escort]);if(support)return support;
          }
          const dx=upper?-1:1,posts=[];
          for(let n=1;n<distance(here,obstacle.to);n++){
            const to=[obstacle.to[0]+dx*n,obstacle.to[1]];
            if(!await game.pieceAt(...to))posts.push({to,stage:"halt-clock-escort",reason:"Line up a released queen with the closed gate bishop."});
          }
          // If Black reclosed the gate, the helper may herself occupy
          // the starting mark. Move her forward to free it for her escort.
          if(!helpers.some(p=>!same(p,here)&&between(p,here,obstacle.to))){
            const support=await free(helpers,posts);if(support)return support;
            if(lower){const clear=await clearLowerHelper();if(clear)return clear;}
          }
        }
      }
    }
    if(!releasedFirst.some(p=>same(p,here))){
      const rejoin=await free(releasedFirst,[{to:here,stage:"halt-clock-rejoin",reason:"Return a free queen to the marked interior route."}]);
      if(rejoin)return rejoin;
    }
  }
  // An obligatory capture can leave the lead off the marked rank or file.
  // Re-enter that same leg inside the clock, checking the path again after
  // every Black turn. Square 5 remains the only exit into HALT.
  if(!front.length&&travellers.length){
    const landings=[];
    if(visited<4){
      const dx=Math.sign(next[0]-here[0]),dy=Math.sign(next[1]-here[1]);
      for(let n=1;n<=distance(here,next);n++){
        const to=[here[0]+n*dx,here[1]+n*dy];
        if(await game.pieceAt(...to))break;
        landings.push(to);
      }
    }
    const rejoin=await free(travellers,[here,...landings.reverse()].map(to=>({to,stage:"halt-clock-rejoin",
      reason:"Return the queen to the marked clock passage after her capture."})));
    if(rejoin)return rejoin;
  }
  // A travelling or state queen can occupy a marked leg. A compulsory
  // capture can also leave a guardian there, even before the march reaches
  // this clock. Only the actual capturer may move aside, never a replacement.
  for(const from of front){
    if(same(from,next))continue;
    const dx=Math.sign(next[0]-from[0]),dy=Math.sign(next[1]-from[1]);
    for(let n=1;n<=distance(from,next);n++){
      const blocker=[from[0]+n*dx,from[1]+n*dy],piece=await game.pieceAt(...blocker);
      if(!piece)continue;
      if(!piece.endsWith("W")||!inClock(blocker))break;
      if(piece==="queensW"){
        if(!travellers.some(p=>same(p,blocker))&&
          !same(original(blocker,piece,game.history,lookup),stateOrigin))break;
      }else{
        const arrival=game.history.findLast(m=>same(m.to,blocker));
        if(arrival?.piece!==piece||!arrival.captured||piece==="kingsW")break;
      }
      const remaining=[...points.slice(visited).map(at),[file,halt[1]+16]];
      const parking=[...originalDeviationRegions(template).interior].map(k=>at(k.split(",").map(Number)))
        .filter(p=>(piece==="knightsW"||queenAligned(blocker,p))&&!remaining.some((a,i)=>i>0&&between(p,remaining[i-1],a)))
        .sort((a,b)=>distance(blocker,a)-distance(blocker,b));
      for(const to of parking){
        if(await game.pieceAt(...to))continue;
        const clear=await offer(blocker,to,piece,"halt-clock-clearance",piece==="queensW"
          ?"Move the blocking queen aside to clear the next marked clock square."
          :"Move the earlier capturer aside to clear the marked clock route.");
        if(!clear)continue;
        const probe=after(game,clear.move),captured=await probe.pieceAt(...next);
        const onward={from,to:next,piece:"queensW",captured};
        if(!captured?.endsWith("W")&&await probe.validatePattern(onward.piece,from,next,captured)&&
          !(await whitePieceAttackersAfter(probe,onward)).length&&await acceptOn(probe,onward,{travelling:true,inTransition:true}))return clear;
      }
      break;
    }
  }
  return blocked("No safe interior move reaches the next marked square of the HALT clock gate.");
}
