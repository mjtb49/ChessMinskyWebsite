import {createHash} from "node:crypto";
import {choicesAfterWhite} from "./march-counterplay.js";

const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
const key=move=>move.from+">"+move.to;

// Follow one reproducible line on each release board. Prefer captures of
// queens, then other material. The pawn policy also favours pawn advances
// over captures by other actors. Repeated moves lose priority and ties
// are seeded per case and turn, independently of the order of the suite.
export function releasePressure(id,policy){
  if(!["capture","pawns","wait"].includes(policy))throw Error("Unknown release policy: "+policy);
  return async (game,_reference,settings,_leg,wait,trace)=>{
    const last=game.history.at(-1),turn=trace.length/2;
    const {eligible}=policy==="wait"?{eligible:[]}:await choicesAfterWhite(game,null,settings);
    const local=eligible.filter(m=>m.families.includes("local"));
    if(!local.length){
      const selected=wait?.from?[{...wait,families:["wait"]}]:[];
      return {eligible:selected,selected};
    }
    const visits=new Map();
    for(const move of trace){
      if(move.families?.includes("local"))visits.set(key(move),(visits.get(key(move))??0)+1);
    }
    function priority(move){
      const capture=move.captured,moveId=key(move);
      let score=capture==="kingsW"?100000:capture==="queensW"?10000:capture?1000:0;
      if(policy==="pawns" && move.piece==="pawnsB")score+=1500;
      const tie=createHash("sha256").update([policy,id,turn,moveId].join("|")).digest().readUInt32BE()/2**32;
      const near=Math.min(60,distance(move.to,last.from),distance(move.to,last.to));
      return score+50*tie-80*(visits.get(moveId)??0)-near;
    }
    const ranked=local.map(move=>({move,score:priority(move)})).sort((a,b)=>b.score-a.score);
    return {eligible:local,selected:[ranked[0].move]};
  };
}
