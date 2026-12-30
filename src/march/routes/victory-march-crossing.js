import {liftMarchFloorRook,marchWallSector} from "./victory-march-route.js";
import {whitePieceAttackersAfter} from "../../strategy/white/white-mainline-continuation.js";
import {SparseGame} from "../../chess/game.js";

const same=(a,b)=>a[0]===b[0] && a[1]===b[1];

// Nothing before the first touch of the rook or a wing pawn can affect
// this replay. The first touch can predate the wall queen's activation.
function firstCrossingBlock(game,lookup,[x,y]){
  return lookup?.firstTouchBlock&&lookup.matches(game.history)
    ?lookup.firstTouchBlock([[x,y],[x-2,y-4],[x+2,y-4]]):0;
}

// Once this rook reaches a cleared flank, it can take the side pawn and
// then work its way out of the original crossing. Cover that capture before
// opening the lower band. The reserve's actual ray and all ordinary White
// capture checks still apply.
export async function coverCrossingRook(game,march,active,{accept,isCurrent,lookup}){
  const [, ,x,y]=march.part,origin=[x+22,y+23];
  let rook=origin,side=null;
  const openedSides=new Set();
  for(let i=firstCrossingBlock(game,lookup,origin);i<game.history.length;i++){
    const m=game.history[i];
    if(m.piece==="rooksB"&&same(m.from,rook)){
      rook=m.to;
      if(rook[1]===y+20&&(rook[0]===x+21||rook[0]===x+23))side=rook[0]-x;
      // From the central foot it can instead enter the outer pawn file
      // along rank 21 without ever occupying either rank-20 flank.
      if(rook[1]>=y+19&&rook[1]<=y+22){
        if(rook[0]<=x+20)side=21;
        if(rook[0]>=x+24)side=23;
      }
    }
    else if(m.captured==="rooksB"&&same(m.to,rook))return null;
    if(m.piece==="queensW"&&m.captured==="pawnsB"&&m.to[1]===y+19){
      if(m.to[0]===x+20){side=21;openedSides.add(21);}
      if(m.to[0]===x+24){side=23;openedSides.add(23);}
    }
  }
  let threatened=null;
  for(const file of [21,23]){
    const flank=[x+file,y+20];
    const occupant=await game.pieceAt(...flank);
    if((!occupant||active.actors.some(p=>same(p,flank)))&&await game.validatePattern("rooksB",rook,flank,occupant)){
      if(occupant)threatened=flank;
      side=file;break;
    }
  }
  const offer=async(from,to,captured,stage,reason)=>{
    if(!isCurrent()||same(from,to)||await game.pieceAt(...to)!==captured)return null;
    const move={from,to,piece:"queensW",captured},context={travelling:true,inTransition:true};
    if(await game.validatePattern(move.piece,from,to,captured)&&!(await whitePieceAttackersAfter(game,move)).length&&await accept(move,context))
      return {ok:true,move,stage,reason,...context};
    return null;
  };
  for(const from of active.actors){
    const take=await offer(from,rook,"rooksB","transition-crossing","Capture the crossing rook before it can open another file.");
    if(take)return take;
  }
  for(const file of openedSides){
    const sign=file-22,outer=[x+22+2*sign,y+19];
    if(!active.actors.some(q=>same(q,outer))||!await game.validatePattern("rooksB",rook,outer,"queensW"))continue;
    for(const [to,occupant] of [[[x+22-sign,y+16],"pawnsB"],[[x+22,y+17],null]]){
      const escape=await offer(outer,to,occupant,"breach-gate","Move the attacked queen down the diagonal and keep her former square covered.");
      if(escape)return escape;
    }
  }
  if(side===null)return null;
  // If the rook can take an outer pawn on its very next move, first
  // put a queen on that pawn's open diagonal. The common centre is best
  // when both sides are open; a queen on the opposite wing can sometimes
  // reach only the nearer intermediate square in one move.
  let threatenedOuter=false;
  for(const file of openedSides){
    const sign=file-22,pawn=[x+22+3*sign,y+20];
    if(await game.pieceAt(...pawn)!=="pawnsW"||!await game.validatePattern("rooksB",rook,pawn,"pawnsW"))continue;
    threatenedOuter=true;
    let covered=false;
    for(const q of active.actors)if(await game.validatePattern("queensW",q,pawn,"rooksB")){covered=true;break;}
    if(covered)continue;
    for(const p of [[x+22,y+17],[x+file,y+18],[x+22+2*sign,y+19],[x+22-sign,y+16]]){
      if(!await game.validatePattern("queensW",p,pawn,"rooksB"))continue;
      const occupant=await game.pieceAt(...p);
      if(occupant&&occupant!=="pawnsB")continue;
      for(const from of active.actors){
        const guard=await offer(from,p,occupant,"transition-crossing","Guard the outer pawn that the rook can take next.");
        if(guard)return guard;
      }
    }
  }
  const wing=side===21?-1:1,sidePawn=[x+22+2*wing,y+19];
  const helpers=threatened?active.actors.filter(p=>!same(p,threatened)):active.actors;
  for(const from of helpers){
    const cover=await offer(from,sidePawn,"pawnsB","transition-crossing","Cover the side pawn before the crossing rook can take it and escape.");
    if(cover)return cover;
  }
  // When the rook releases the opposite flank, use the central foot to
  // take its pawn. A surviving flank pawn would defend the opposite side
  // pawn if the rook changed files along rank 21.
  const otherFlank=[x+22-wing,y+20],foot=[x+22,y+21];
  const onFoot=await game.pieceAt(...foot);
  const reachesFoot=same(rook,foot)||!onFoot?.endsWith("B")&&await game.validatePattern("rooksB",rook,foot,onFoot);
  const secondSide=!threatenedOuter&&openedSides.size===1&&await game.pieceAt(x+21,y+20)!=="pawnsB"&&await game.pieceAt(x+23,y+20)!=="pawnsB";
  if(reachesFoot||secondSide)for(const sign of [-1,1]){
    const flank=[x+22+sign,y+20],outer=[x+22+2*sign,y+19];
    for(const from of active.actors){
      if(!secondSide&&!same(from,flank))continue;
      const take=await offer(from,outer,"pawnsB","transition-crossing","Open the side diagonal before the rook can change files along the foot.");
      if(take)return take;
    }
  }
  if(openedSides.size===2){
    // The rook can switch wings even after a lower pawn was taken. The
    // centre of the two cleared diagonals guards both outer pawns.
    const post=[x+22,y+17];
    for(const file of [21,23]){
      const floor=[x+file,y+16];
      if(!active.actors.some(q=>same(q,floor)))continue;
      const clear=await offer(floor,post,null,"clear-pawn-file","Clear the lower pawn and guard both open side diagonals.");
      if(clear)return clear;
    }
  }
  // The rook can change from one outer file to the other along rank 21.
  // Keep a single queen with a direct ray to its foot in place until a
  // second native reaches the open wing and can answer the same incursion.
  if(openedSides.size&&reachesFoot&&!onFoot&&await game.pieceAt(...otherFlank)==="pawnsB"){
    const watchers=[];
    for(const from of active.actors)if(await game.validatePattern("queensW",from,foot,null))watchers.push(from);
    if(watchers.length===1){
      for(const file of [side,44-side]){
        const entry=[x+file,y+24],flank=[x+file,y+20];
        for(const [from,to] of [[entry,flank],[[x+22,y+25],entry],[[x+22,y+26],[x+22,y+25]]]){
          if(same(from,watchers[0])||await game.pieceAt(...from)!=="queensW"||!active.owns(from,game.history,march.sector))continue;
          const occupant=await game.pieceAt(...to);
          if(occupant&&occupant!=="pawnsB")continue;
          const guard=await offer(from,to,occupant,"transition-crossing","Bring another native queen through the open wing while the first guards the rook's central file.");
          if(guard)return guard;
        }
      }
    }
  }
  // A second queen guarding the foot frees the traveller to descend the
  // outside of her wing, even if the rook has returned to the middle
  // rank. Her route ends on the opposite lower pawn.
  for(const file of openedSides){
    const sign=file-22,outer=x+22+2*sign;
    const route=[[x+file,y+21],[outer,y+20],[outer,y+19],[x+22-sign,y+16]];
    if(await game.pieceAt(...route[3])!=="pawnsB")continue;
    for(let i=2;i>=0;i--){
      const from=route[i];
      if(!active.actors.some(q=>same(q,from)))continue;
      let guarded=false;
      for(const q of active.actors){
        if(!same(q,from)&&(same(q,foot)||await game.validatePattern("queensW",q,foot,null))){guarded=true;break;}
      }
      if(!guarded)continue;
      const move=await offer(from,route[i+1],i===2?"pawnsB":null,"breach-gate","Follow the open side file toward the lower pawn while the other queen guards the foot.");
      if(move)return move;
    }
  }
  if(await game.pieceAt(...otherFlank)==="pawnsB"&&
      !await game.validatePattern("rooksB",rook,otherFlank,"queensW")){
    for(const from of active.actors){
      if(!same(from,foot)&&!same(from,sidePawn))continue;
      const next=same(from,foot)?otherFlank:foot;
      const guard=await offer(from,next,same(next,foot)?null:"pawnsB","transition-crossing","Clear the opposite flank while the crossing rook has left its defense.");
      if(guard)return guard;
    }
  }
  if(!openedSides.has(side)){
    if(threatened){
      for(const from of helpers){
        const support=await offer(from,[x+22,y+17],null,"transition-crossing","Keep the reserve on the diagonal covering a possible rook capture on the flank.");
        if(support)return support;
      }
      const leave=await offer(threatened,sidePawn,"pawnsB","transition-crossing","Move the attacked queen onto the diagonal that guards the side pawn.");
      if(leave)return leave;
    }
    return null;
  }
  // This same diagonal covers the vulnerable White pawn on (19,20) or
  // (25,20). Open the receiver at the opposite end, then park at (22,17)
  // to uncover the lower pawn and keep both side squares in reach.
  const floor=[x+22-wing,y+16],post=[x+22,y+17],mid=[x+22+wing,y+18];
  for(const from of active.actors){
    if(![sidePawn,mid,post,floor].some(p=>same(p,from)))continue;
    for(const to of [floor,mid]){
      const take=await offer(from,to,"pawnsB","breach-gate","Open the lower crossing band along the diagonal that covers the side pawn.");
      if(take)return take;
    }
    if(same(from,floor)){
      const clear=await offer(from,post,null,"clear-pawn-file","Uncover the lower pawn while keeping the crossing's side pawn protected.");
      if(clear)return clear;
    }
  }
  return null;
}

// The upper queen band of a diagonal transition crossing faces its
// originally mobile Black rook. Each wing has a White rook above the pawn
// line. One wing suffices to enter beside the Black rook and capture it.
export async function leaveCrossingBand(game,march,active,options,t) {
  if(march.sector!==marchWallSector(t,[22,29]))return null;
  const [, ,ox,oy]=march.part,at=([x,y])=>[ox+x,oy+y];
  const moves=game.history.slice(march.ply+1);
  const offer=async(a,b,piece,stage,reason)=>{
    const from=at(a),to=at(b),captured=await game.pieceAt(...to);
    if(!options.isCurrent()||await game.pieceAt(...from)!==piece||captured?.endsWith("W")||
      piece==="queensW"&&!active.owns(from,game.history,march.sector))return null;
    const move={from,to,piece,captured},context={travelling:piece==="queensW",inTransition:true};
    if(!await game.validatePattern(piece,from,to,captured)||
      piece==="queensW"&&(await whitePieceAttackersAfter(game,move)).length||!await options.accept(move,context))return null;
    return {ok:true,move,stage,reason,...context};
  };
  // A rook on a neighbouring file or rank can guard the usual central
  // landing. A queen already through the pawn wall may pass its attack in
  // one move and take the central foot or one of the flanks directly.
  let rook=at([22,23]),rookMoved=false;
  for(let i=firstCrossingBlock(game,options.lookup,rook);rook&&i<game.history.length;i++){
    const m=game.history[i];
    if(m.piece==="rooksB"&&same(m.from,rook)){rook=m.to;rookMoved=true;}
    else if(m.captured==="rooksB"&&same(m.to,rook))rook=null;
  }
  if(rookMoved){
    const approach=active.actors.map(([x,y])=>[x-ox,y-oy]).filter(([x,y])=>x>=20&&x<=24&&y>=20&&y<=25);
    if(!approach.some(p=>same(p,[22,25])))approach.push([22,25]);
    const rookTarget=rook&&[rook[0]-ox,rook[1]-oy];
    for(const to of [...(rookTarget?[rookTarget]:[]),[22,21],[21,20],[23,20]]){
      if(!["pawnsB","rooksB"].includes(await game.pieceAt(...at(to))))continue;
      for(const from of approach){
        if(same(from,to))continue;
        const take=await offer(from,to,"queensW","transition-crossing",rookTarget&&same(to,rookTarget)?
          "Capture the crossing rook before it can occupy another entrance.":"Take an accessible crossing pawn through the open wing.");
        if(take)return take;
      }
    }
    for(const x of [21,23]){
      if(await game.pieceAt(...at([x,21])))continue;
      const inside=await offer([x,24],[x,21],"queensW","transition-crossing","Pass the rook's rank through the open wing.");
      if(inside)return inside;
    }
  }
  if(await game.pieceAt(...at([22,21]))==="pawnsB"){
    const foot=await offer([22,23],[22,21],"queensW","transition-crossing","Take the unguarded pawn behind the crossing rook.");
    if(foot)return foot;
  }
  // The two flank pawns both attack (22,19), the entry to the lower
  // band. Removing just one still leaves that entry under attack.
  if(moves.some(m=>m.piece==="queensW"&&m.captured==="pawnsB"&&same(m.to,at([22,21])))){
    for(const x of [21,23]){
      if(await game.pieceAt(...at([x,20]))!=="pawnsB")continue;
      const take=await offer([22,21],[x,20],"queensW","transition-crossing","Remove a pawn guarding the passage to the crossing's lower queen band.");
      if(take)return take;
      const back=await offer([44-x,20],[22,21],"queensW","transition-crossing","Return to the central file to reach the remaining flank pawn.");
      if(back)return back;
    }
    // A rook patrolling the other wing can defend its last flank pawn
    // indefinitely. The already cleared side exposes a safe diagonal
    // through the neighbouring pawn to the floor of the lower band.
    if(rookMoved&&rook)for(const [cleared,other,outside] of [[23,21,24],[21,23,20]]){
      if(await game.pieceAt(...at([cleared,20]))==="pawnsB"||await game.pieceAt(...at([other,20]))!=="pawnsB")continue;
      if(await game.pieceAt(...at([outside,19]))==="pawnsB"){
        for(const from of [[22,21],[cleared,20]]){
          if(from[0]===cleared&&await game.pieceAt(...at([cleared,21]))!=="queensW"&&
              (!options.stalled||!await game.validatePattern("rooksB",rook,at([22,21]),null)))continue;
          const side=await offer(from,[outside,19],"queensW","transition-crossing","Take the side pawn along the cleared wing of the crossing.");
          if(side)return side;
        }
      }
      for(const file of [other,cleared]){
        if(await game.pieceAt(...at([file,16]))!=="pawnsB")continue;
        const floor=await offer([outside,19],[file,16],"queensW","breach-gate","Enter the lower crossing band along the open diagonal.");
        if(floor)return floor;
      }
    }
  }
  if(moves.some(m=>m.piece==="queensW"&&same(m.to,at([22,23]))))return null;
  for(const x of [21,23]){
    if(moves.some(m=>m.piece==="pawnsW"&&same(m.from,at([x,24])))){
      const capture=await offer([x,24],[22,23],"queensW","transition-crossing","Enter the crossing on the mobile Black rook's square.");
      if(capture)return capture;
      const leave=await offer([22,25],[x,24],"queensW","leave-wall","Leave the native band through the opened wing pawn.");
      if(leave)return leave;
    }
  }
  if(moves.filter(m=>m.piece.endsWith("W")).length>=40)return null;
  for(const x of [21,23]){
    const push=await offer([x,24],[x,25],"pawnsW","open-wall","Push the crossing's wing pawn into the rook's vacancy.");
    if(push)return push;
    const lift=await liftMarchFloorRook(game,march,at([x,25]),{...options,inTransition:true});
    if(lift)return lift;
  }
  return null;
}

// A patrolling rook can strand the visitors away from the usual diagonal.
// Search only this crossing's central pocket, on the actual board. Keep any
// sole defender of a threatened outer pawn (or the rook's central foot)
// covering it for every step of the proposed route.
export async function recoverCrossingVisitors(game,march,active,options){
  const {accept,acceptOn,isCurrent,invariants,checkpoint}=options;
  const t=game.store.templates[march.part[1]],at=(x,y)=>[march.part[2]+x,march.part[3]+y];
  const native=await leaveCrossingBand(game,march,active,{accept,isCurrent,lookup:options.lookup,stalled:true},t);
  if(native)return native;
  if(march.sector!==marchWallSector(t,[22,29])||!active.actors.length)return null;
  const floor=[at(21,16),at(23,16)],goals=[];
  for(const to of floor)if(await game.pieceAt(...to)==="pawnsB")goals.push({to,stage:"breach-gate",reason:"Reach the lower crossing pawn through the opened wing."});
  if(!goals.length)return null;
  let rook=at(22,23);
  for(let i=firstCrossingBlock(game,options.lookup,rook);i<game.history.length;i++){
    const m=game.history[i];
    if(m.piece==="rooksB"&&same(m.from,rook))rook=m.to;
    else if(m.captured==="rooksB"&&same(m.to,rook))return null;
  }
  const watched=[];
  for(const square of [at(19,20),at(25,20),at(22,21)]){
    const occupant=await game.pieceAt(...square);
    if(occupant?.endsWith("B")||!await game.validatePattern("rooksB",rook,square,occupant))continue;
    const defenders=[];
    for(const q of active.actors)if(await game.validatePattern("queensW",q,square,"rooksB"))defenders.push(q);
    if(defenders.length===1)watched.push({square,from:defenders[0]});
  }
  const preserves=async(board,move)=>{
    let after;
    for(const guard of watched){
      let from=guard.from;
      for(let i=game.history.length;i<board.history.length;i++){
        const m=board.history[i];
        if(m.piece==="queensW"&&same(m.from,from))from=m.to;
      }
      if(!same(from,move.from))continue;
      if(!after){
        after=new SparseGame(board.store);after.restore(board);
        after.applySparseMove(move.from,move.to,move.piece,move.captured);
      }
      if(!await after.validatePattern("queensW",move.to,guard.square,"rooksB"))return false;
    }
    return true;
  };
  const ready=async(from,goal,via)=>{
    const to=via??goal.to,captured=await game.pieceAt(...to),move={from,to,piece:"queensW",captured};
    const context={travelling:true,inTransition:true};
    if((via&&captured)||captured?.endsWith("W")||!await game.validatePattern(move.piece,from,to,captured)||
        !await preserves(game,move)||(await whitePieceAttackersAfter(game,move)).length||!await accept(move,context))return null;
    return {ok:true,move,stage:goal.stage,reason:goal.reason,...context};
  };
  const inside=(_,p)=>p[0]>=march.part[2]+19&&p[0]<=march.part[2]+25&&p[1]>=march.part[3]+16&&p[1]<=march.part[3]+25;
  const {checkedTransitionPath}=await import("./victory-march-transition-path.js");
  return checkedTransitionPath(game,march,active,goals,ready,isCurrent,inside,invariants,checkpoint,
    async(board,move,context)=>await preserves(board,move)&&await acceptOn(board,move,context));
}
