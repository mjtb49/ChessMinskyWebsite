import {checkRoot} from "./probe-march-counterplay.js";
import {forkMarchGame} from "../../../src/march/victory-march-history.js";

// The 28 original two-challenge prefixes with a surviving game and a
// retained third-turn inventory. Each pair records only Black's choices.
// White must supply the intervening responses on the reconstructed board.
const prefixes={
  "clock-gate/conditioned":[
    ["28,50>32,46","-134,-1208>-175,-1167"],["28,50>29,51","-175,-1169>-175,-1167"],
    ["27,51>27,50","-134,-1208>327,-747"],["-134,-1208>-175,-1167","-175,-1167>-24,-1016"]],
  "kingless-crossing/conditioned":[
    ["22,94>13,103","-220,-1021>75,-726"],["160,67>161,68","-220,-1021>-220,-1019"],
    ["-220,-1021>239,-562","-301,-1022>-301,-1019"],["-220,-1021>75,-726","85,-698>86,-699"]],
  "release-entrance/blocked":[
    ["25,18>25,19","906,375>906,374"],["25,20>25,19","906,375>903,372"],
    ["330,54>331,53","906,375>906,374"],["467,51>467,50","906,375>906,374"]],
  "release-entrance/open":[
    ["25,18>25,19","-256,-2375>-256,-2372"],["25,20>25,19","-94,-2373>-94,-2332"],
    ["330,54>331,53","-256,-2375>-256,-2372"],["467,51>467,50","-256,-2375>-256,-2372"]],
  "release-exit/blocked":[
    ["25,19>25,18","906,375>906,374"],["331,53>330,52","906,375>903,372"],
    ["468,50>469,51","248,50>249,51"],["467,51>467,50","906,375>906,374"]],
  "release-exit/open":[
    ["25,19>25,18","-256,-2375>-256,-2372"],["331,53>330,52","-94,-2373>-94,-2332"],
    ["468,50>469,51","248,50>249,51"],["467,51>467,50","-256,-2375>-256,-2372"]],
  "reported-four-state-clock/conditioned":[
    ["352,-2269>348,-2273","-26,396>864,396"],["352,-2269>353,-2268","-26,396>862,396"],
    ["440,-2269>441,-2270","-26,396>862,396"],["-26,396>860,396","860,396>860,393"]],
  "two-halts-right/conditioned":[]
};
const key=move=>move.from+">"+move.to;
const path=moves=>moves.map(key).join("/");
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];
const endpoint=leaf=>["White king capture","Bishop-lock pawn capture"].includes(leaf.outcome);

export async function probeClockLimits({base,first,settings,checked,threshold}){
  const reports={},errors=[];
  // Condition the clock before Black plays. A physical Black capture or
  // pawn push consequently leaves White a real clock of zero in every run.
  for(const clock of [0,threshold-2,threshold-1,threshold,97,98]){
    const position=forkMarchGame(base);position.halfmoves=clock;
    const report=await checkRoot(position,position.history,position.history.length,
      {...settings,depth:1,tail:0},checked,()=>({eligible:first,selected:first}));
    reports[clock]=report;
    for(const [i,leaf] of report.leaves.entries()){
      const [black,white]=leaf.moves,control=reports[0].leaves[i].moves[1];
      if(!white||!control||!endpoint(leaf)&&leaf.outcome!=="Continuation bound"){
        errors.push({clock,index:i,outcome:leaf.outcome,detail:leaf.detail});continue;
      }
      if(key(black)!==key(reports[0].leaves[i].moves[0]))throw Error("First candidate order changed");
      const due=black.clock>=threshold;
      if(!due && key(white)!==key(control))errors.push({clock,index:i,reason:"Early reset changed the physical reply"});
      if(due && white.clock!==0)errors.push({clock,index:i,reason:"A previously resettable position stayed quiet"});
      // These starting boards already have a checked reset. A different
      // deadline reply can be appropriate on other boards with no safe reset.
      const firstDue=reports[threshold-1]?.leaves[i].moves[1];
      if(due && firstDue && key(white)!==key(firstDue))errors.push({clock,index:i,reason:"Different reset above the trigger"});
    }
  }
  if(errors.length)process.exitCode=1;
  return {reports,errors};
}

function ranked(moves,trace){
  const lastWhite=trace.at(-1),lastBlack=trace.at(-2);
  const score=move=>move.captured==="kingsW"?0:move.captured&&same(move.to,lastWhite.to)?1:
    move.captured==="queensW"?2:move.interposition?3:move.offeredTo?.length?4:move.captured?5:6;
  return moves.slice().sort((a,b)=>score(a)-score(b)||
    Number(same(b.from,lastBlack.to))-Number(same(a.from,lastBlack.to))||
    key(a).localeCompare(key(b),"en"));
}

export async function probeClockFollowups({id,prep,base,first,settings,checked,enumerate,previousChoices}){
  const pairs=prefixes[id+"/"+prep];
  if(!pairs)throw Error("No recorded third-turn inventory for "+id+"/"+prep);
  if(!pairs.length)return {prefixes:pairs};
  const prefix=new Map(pairs),cache=new Map([["",first]]);
  const run=(depth,tail,choose)=>checkRoot(base,base.history,base.history.length,{...settings,depth,tail},checked,
    async(board,ref,options,leg,wait,trace)=>{
      const signature=path(trace);
      if(!cache.has(signature))cache.set(signature,await enumerate(board,wait));
      const eligible=cache.get(signature);
      let selected;
      if(trace.length===0)selected=eligible.filter(m=>prefix.has(key(m)));
      else if(trace.length===2)selected=eligible.filter(m=>key(m)===prefix.get(key(trace[0])));
      else selected=choose(eligible,trace);
      if(trace.length===0&&selected.length!==prefix.size || trace.length===2&&selected.length!==1)
        throw Error("An opening move is missing from "+id+"/"+prep+" at "+signature);
      return {eligible,selected};
    });
  const thirds=await run(3,0,eligible=>eligible);
  const surviving=thirds.leaves.filter(l=>l.outcome==="Continuation bound"&&l.moves.length===6);
  const nextThird=new Map(),nextFourth=new Map();
  for(const leaf of surviving){
    const trace=leaf.moves.slice(0,4),signature=path(trace);
    if(nextThird.has(signature))continue;
    const eligible=cache.get(signature),prior=new Set(previousChoices(eligible,trace).map(key));
    const remaining=surviving.filter(l=>path(l.moves.slice(0,4))===signature).map(l=>l.moves[4]).filter(m=>!prior.has(key(m)));
    const choices=ranked(remaining,trace);
    // Explore one original register and one original local actor after
    // each prefix, independently of the two third attacks played earlier.
    const selected=[choices.find(m=>m.register!==undefined),choices.find(m=>m.families.includes("local"))].filter(Boolean);
    nextThird.set(signature,new Set(selected.map(key)));
  }
  // Some two-challenge prefixes can already finish on every third action.
  // Replay only the prefixes in which a fourth challenge is still defined.
  const live=thirds.nodes.filter(n=>n.after.length===4&&nextThird.get(n.after.join("/"))?.size);
  prefix.clear();for(const {after} of live)prefix.set(after[0],after[2]);
  const selectedThird=(eligible,trace)=>eligible.filter(m=>nextThird.get(path(trace))?.has(key(m)));
  const fourths=live.length?await run(4,0,(eligible,trace)=>trace.length===4?selectedThird(eligible,trace):eligible):null;
  for(const leaf of fourths?.leaves??[]){
    if(leaf.outcome!=="Continuation bound" || leaf.moves.length!==8)continue;
    const trace=leaf.moves.slice(0,6),signature=path(trace);
    if(!nextFourth.has(signature))nextFourth.set(signature,[]);
    nextFourth.get(signature).push(leaf.moves[6]);
  }
  const fourthChoices=new Map();
  for(const node of fourths?.nodes??[]){
    if(node.after.length!==6)continue;
    const signature=node.after.join("/"),eligible=nextFourth.get(signature);
    if(!eligible)continue;
    const trace=fourths.leaves.find(l=>path(l.moves.slice(0,6))===signature).moves.slice(0,6);
    const choices=ranked(eligible,trace);
    const sameActor=choices.find(m=>same(m.from,trace[4].to));
    // Prefer the pursuing actor on a register line and a different actor
    // on a local line. Use an available alternative if White took the pursuer.
    const selected=trace[4].register!==undefined?sameActor??choices[0]:
      choices.find(m=>!same(m.from,trace[4].to))??choices[0];
    fourthChoices.set(signature,key(selected));
  }
  const deepPrefixes=new Map();
  for(const node of fourths?.nodes??[]){
    if(node.after.length!==6||!fourthChoices.has(node.after.join("/")))continue;
    const signature=node.after.slice(0,4).join("/");
    if(!deepPrefixes.has(signature))deepPrefixes.set(signature,new Set());
    deepPrefixes.get(signature).add(node.after[4]);
  }
  prefix.clear();
  for(const {after} of live)if(deepPrefixes.has(after.join("/")))prefix.set(after[0],after[2]);
  const tails=prefix.size?await run(4,220,(eligible,trace)=>trace.length===4?
    eligible.filter(m=>deepPrefixes.get(path(trace)).has(key(m))):
    eligible.filter(m=>fourthChoices.get(path(trace))===key(m))):null;
  for(const r of [thirds,fourths,tails].filter(Boolean)){
    if(r.leaves.some(leaf=>!endpoint(leaf)&&(r===tails||leaf.outcome!=="Continuation bound")))process.exitCode=1;
  }
  return {prefixes:pairs,thirds,fourths,tails};
}
