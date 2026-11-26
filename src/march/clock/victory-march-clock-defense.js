import {forkMarchGame} from "../victory-march-history.js";

const same=(p,q)=>p[0]===q[0]&&p[1]===q[1];
const diagonal=(p,q)=>Math.abs(p[0]-q[0])===Math.abs(p[1]-q[1]);

// A White pawn on a breached critical square can be the last blocker between
// a returning gate bishop and a forbidden entrance or neighbouring interior.
// Check only the two physical diagonals and any real recapture on that square.
export async function clockShieldDefense(game,bishops,gates,{clockGuardReply,invariants,isCurrent=()=>true,march,checkpoint}){
  const threats=[];
  for(const {pawn,mark} of gates){
    if(!isCurrent())return null;
    const occupant=await game.pieceAt(...pawn);
    for(const bishop of bishops)if(!same(bishop,pawn)&&diagonal(bishop,pawn))
      threats.push({bishop,pawn,mark,occupant});
  }
  if(!threats.length||!isCurrent())return null;
  const projections=new Map();
  let localPolicy;
  async function afterBishopCaptures(move){
    const id=move?move.from+">"+move.to:"wait";
    if(projections.has(id))return projections.get(id);
    const replies=[];
    let landing;
    for(const {bishop,pawn,mark,occupant} of threats){
      if(!isCurrent())return null;
      if(move&&same(move.to,bishop))continue;
      const atPawn=move&&same(move.to,pawn)?move.piece:move&&same(move.from,pawn)?null:occupant;
      if(atPawn!=="pawnsW")continue;
      if(!landing){
        landing=forkMarchGame(game);
        if(move){
          if(!(await landing.move(move.from,move.to,{isCurrent})).ok)return null;
        }else landing.turn="B";
      }
      if(!await landing.validatePattern("bishopsB",bishop,pawn,"pawnsW"))continue;
      if(!isCurrent())return null;
      const reply=forkMarchGame(landing);
      // The tentative White move on landing still needs validation. Inherit
      // the original checked history, then inspect both appended plies.
      invariants.inheritCheckedHistory(game,reply);
      const capture=await reply.move(bishop,pawn,{isCurrent});
      if(!isCurrent())return null;
      if(!capture.ok)continue;
      const blocker=await reply.pieceAt(...mark);
      if(blocker?.endsWith("B")||!await reply.validatePattern("bishopsB",pawn,mark,blocker))continue;
      replies.push({reply,pawn});
    }
    if(!isCurrent())return null;
    const result={replies,answers:new Map()};
    projections.set(id,result);return result;
  }
  async function safe(move,requiredFrom=null){
    if(!isCurrent())return false;
    const position=await afterBishopCaptures(move);
    if(!position||!isCurrent())return false;
    const id=requiredFrom?.join()??"";
    if(position.answers.has(id))return position.answers.get(id);
    let covered=true;
    for(const {reply,pawn} of position.replies){
      // defend() asks whether this particular travelling queen covers the
      // pawn. With no requested origin, keep all ordinary guardian roles.
      if(requiredFrom&&(await reply.pieceAt(...requiredFrom)!=="queensW"||
        !await reply.validatePattern("queensW",requiredFrom,pawn,"bishopsB"))){covered=false;break;}
      if(!isCurrent())return false;
      if(clockGuardReply)covered=await clockGuardReply(reply,pawn,requiredFrom);
      else{
        if(!localPolicy){
          const {WhiteStrategy}=await import("../../strategy/white/white-strategy.js");
          if(!isCurrent())return false;
          // The restricted capture search uses the supplied invariants and
          // creates neither an exposure worker nor a continuation planner.
          localPolicy=new WhiteStrategy(game.store);
        }
        covered=await localPolicy.canRecaptureClockBishop(reply,pawn,requiredFrom,march,{isCurrent,checkpoint,invariants});
      }
      if(!covered||!isCurrent())break;
    }
    if(!isCurrent())return false;
    position.answers.set(id,covered);return covered;
  }
  async function defend(actors,offer){
    for(const {bishop,pawn,mark,occupant} of threats){
      if(occupant!=="pawnsW")continue;
      for(const from of actors){
        if(!isCurrent())return null;
        const take=await offer(from,bishop,"queensW","halt-clock-bishop","Capture the bishop threatening the opened clock wall.");
        if(take)return isCurrent()?take:null;
      }
      // A helper on the mark covers the shield pawn while the lead queen
      // advances. If it is occupied, test nearer posts on its diagonal.
      const dx=Math.sign(mark[0]-pawn[0]),dy=Math.sign(mark[1]-pawn[1]);
      const posts=[mark,[pawn[0]+dx,pawn[1]+dy],[pawn[0]+2*dx,pawn[1]+2*dy],
        [pawn[0]+dx,pawn[1]-dy],[mark[0],pawn[1]]];
      for(const from of actors){
        if(!isCurrent())return null;
        if(await safe(null,from))continue;
        for(const post of posts){
          if(!isCurrent())return null;
          if(await game.pieceAt(...post))continue;
          const guard=await offer(from,post,"queensW","halt-clock-shield","Cover the opened clock wall so the bishop can be recaptured if it takes the shielding pawn.");
          if(guard&&await safe(guard.move,post)&&isCurrent())return guard;
        }
      }
    }
    return null;
  }
  return {safe,defend};
}
