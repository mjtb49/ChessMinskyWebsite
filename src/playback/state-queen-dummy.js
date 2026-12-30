import {SparseGame} from "../chess/game.js";
import {clockPawnPosition} from "./machine-line.js";
import {forkAtDeviation} from "./playback-fork.js";
import {yieldViewerControl} from "./programmed-play.js";
import {queenBends} from "../strategy/black/queen-bends.js";

const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
const queen="queensW", routes=new WeakMap(), namedMarks=new WeakMap();

// Grow the main line only as far as actual White moves require. Black's
// shadow replies supply marked coordinates; they never make a live move safe.
async function nextMark(route) {
  for(;;){
    if(route.machine)await route.prepare();else route.sync();
    if(route.paused||route.complete||route.needsInput||route.needsWhiteInput)return null;
    const choices=route.choices,selected=route.automaticWhiteChoice?.();
    const choice=choices.find(c=>c.edge.id===selected)??
      (choices.length===1||choices.every(c=>c.edge.equivalent)?choices[0]:null);
    if(!choice)return null;
    const chapter=route.active??route;
    route.game.halfmoves=0;
    if(!(await route.next(choice.edge.id)).ok)return null;
    if(choice.edge.actor==="stateQueen")return {from:choice.from,to:choice.to,
      alternatives:choice.edge.alternatives?.map(name=>chapter.instance.square(name))??[],
      captured:choice.edge.capture??null,chapter};
  }
}

function routeFor(game,playback){
  const anchor=game.history[playback.deviation.index],input=playback.whiteInputCount;
  let reader=routes.get(playback);
  if(!reader||reader.anchor!==anchor||reader.input!==input){
    const route=forkAtDeviation(game,playback,{forwardOnly:true});
    if(!route)return null;
    reader={anchor,input,route,marks:[],finished:false,pending:null};
    routes.set(playback,reader);
  }
  return reader;
}

async function markAt(reader,index){
  while(!reader.finished&&reader.marks.length<=index){
    reader.pending??=nextMark(reader.route).then(mark=>{
      if(mark)reader.marks.push(mark);else reader.finished=true;
    }).finally(()=>{reader.pending=null;});
    await reader.pending;
  }
  return reader.marks[index];
}

function namedMark(chapter,point){
  const {instance}=chapter;
  if(!namedMarks.has(instance)){
    const names=new Set([instance.line.requiredQueenStart].filter(Boolean));
    for(const node of Object.values(instance.line.nodes))for(const edge of node.edges){
      if(edge.actor!=="stateQueen")continue;
      if(typeof edge.to==="string")names.add(edge.to);
      for(const alternative of edge.alternatives??[])names.add(alternative);
    }
    namedMarks.set(instance,new Set([...names].map(name=>instance.square(name).join())));
  }
  return namedMarks.get(instance).has(point.join());
}

async function liveCursor(game,playback,reader,isCurrent){
  const saved=reader.cursor;
  const reuse=saved&&game.history[saved.length-1]===saved.tail;
  let from=reuse?saved.from:(playback.active??playback).actors.stateQueen,index=reuse?saved.index:0;
  // Erase a loop as soon as the queen revisits a square. Intermediate
  // manual moves can supply a route back through an irregular pocket.
  let trail=reuse?saved.trail:[from];
  for(let i=reuse?saved.length:playback.deviation.index;i<game.history.length;i++){
    const actual=game.history[i];
    if(actual.captured===queen&&same(actual.to,from)){from=null;break;}
    if(actual.piece!==queen||!same(actual.from,from))continue;
    from=actual.to;
    const mark=await markAt(reader,index);
    if(!isCurrent())return null;
    if(!mark)break;
    if(same(from,mark.to)||mark.alternatives.some(p=>same(p,from))){index++;trail=[from];continue;}
    const seen=trail.findIndex(p=>same(p,from));
    trail=seen<0?[...trail,from]:trail.slice(0,seen+1);
    // A manually chosen queen move can already reach a later authored mark
    // in this visit. Never conflate two visits to the same component.
    if(!same(from,mark.from)&&namedMark(mark.chapter,from)){
      for(let j=index+1;;j++){
        const future=await markAt(reader,j);
        if(!future||future.chapter!==mark.chapter||!isCurrent())break;
        if(same(from,future.to)||future.alternatives.some(p=>same(p,from))){index=j+1;trail=[from];break;}
      }
    }
  }
  if(!isCurrent())return null;
  reader.cursor={from,index,trail,length:game.history.length,tail:game.history.at(-1)};
  if(!from)return null;
  const mark=await markAt(reader,index);
  return mark&&{from,index,mark,trail};
}

// A lock can close behind the live queen. Check only the remaining part of
// the authored passage, measured along its direction of travel. An off-file
// queen beside a blocker cannot hop around it to a later mark.
async function forwardPassage(game,from,mark){
  if(same(from,mark.from)||same(mark.from,mark.to))return true;
  const [dx,dy]=mark.to.map((v,i)=>Math.sign(v-mark.from[i]));
  const projected=projectOnPassage(from,mark.from,mark.to,dx,dy);
  if(same(projected,mark.to))return true;
  if(!same(projected,mark.from)&&!same(from,projected)&&await game.pieceAt(...projected))return false;
  const segment=new SparseGame(game.store);segment.restore(game);
  segment.dynamic.delete(from.join());segment.removed.add(from.join());
  return segment.validatePattern(queen,projected,mark.to,mark.captured);
}

function projectOnPassage(at,start,end,dx,dy){
  if([...at,...start,...end].some(n=>Math.abs(n)>Number.MAX_SAFE_INTEGER/4)){
    const length=dx?BigInt(dx)*(BigInt(end[0])-BigInt(start[0])):BigInt(dy)*(BigInt(end[1])-BigInt(start[1]));
    const along=((BigInt(at[0])-BigInt(start[0]))*BigInt(dx)+(BigInt(at[1])-BigInt(start[1]))*BigInt(dy));
    const offset=along/BigInt(dx*dx+dy*dy);
    if(offset<=0n)return start;
    if(offset>=length)return end;
    return [Number(BigInt(start[0])+offset*BigInt(dx)),Number(BigInt(start[1])+offset*BigInt(dy))];
  }
  const length=Math.max(...end.map((v,i)=>Math.abs(v-start[i])));
  const offset=Math.max(0,Math.min(length,Math.floor(((at[0]-start[0])*dx+(at[1]-start[1])*dy)/(dx*dx+dy*dy))));
  return [start[0]+offset*dx,start[1]+offset*dy];
}

async function safeStep(game,from,to,captured,assess,isCurrent,reader,checkPattern=true){
  if(!isCurrent()||!await assess(game,from,to,queen,{route:true,captured,checkPattern}))return false;
  if(captured){
    const {WhiteStrategy}=await import("../strategy/white/white-strategy.js");
    reader.invariants??=new WhiteStrategy(game.store).worldInvariants();
    const rules=await reader.invariants;
    const move={from,to,piece:queen,captured};
    if(await rules.captureViolation(game,move,game.history,{isCurrent})||
        await rules.changedPositionViolation(queenAfter(game,from,to,captured),[from,to],[...game.history,move],isCurrent))return false;
  }
  return isCurrent();
}

function queenAfter(game,from,to,captured=null){
  const after=new SparseGame(game.store);
  after.restore(game);
  after.history=[...game.history,{from,to,piece:queen,captured}];
  after.applySparseMove(from,to,queen,captured);
  return after;
}

async function rejoin(game,from,targets,safe,isCurrent,allowBend){
  for(const target of targets){
    if(!isCurrent())return null;
    if(await safe(game,from,target.to,target.captured))return target;
  }
  if(allowBend)for(const target of targets){
    if((await game.pieceAt(...target.to)??null)!==target.captured)continue;
    for(const bend of queenBends(from,target.to)){
      if(!isCurrent())return null;
      if(!await safe(game,from,bend,null))continue;
      if(await safe(queenAfter(game,from,bend),bend,target.to,target.captured))
        return {to:bend,captured:null,reason:"Reposition the state queen to rejoin a reachable main-line mark."};
    }
  }
  return null;
}

// A player can spend several turns wandering around a corner. Only admit a
// waypoint after proving a continuation from it back to an authored mark,
// against today's board. Captures and newly closed locks can sever that path.
async function backtrack(game,from,trail,targets,safe,isCurrent){
  const exits=[];
  for(const at of trail.slice(1,-1)){
    if(!isCurrent())return null;
    if(await game.pieceAt(...at))continue;
    const board=queenAfter(game,from,at);
    if(await rejoin(board,at,[...targets,...exits],safe,isCurrent,false))
      exits.push({to:at,captured:null,reason:"Retrace the state queen’s path toward a reachable main-line mark."});
  }
  return rejoin(game,from,exits,safe,isCurrent,true);
}

export async function stateQueenDummy(game,playback,assess,isCurrent) {
  const reader=routeFor(game,playback);
  if(!reader)return null;
  const cursor=await liveCursor(game,playback,reader,isCurrent);
  if(!cursor||!isCurrent())return null;
  const {from,index,mark,trail}=cursor;
  if(await game.pieceAt(...from)!==queen)return null;
  const onRoute=same(from,mark.from)||(index>0&&trail.length===1);
  const targets=[];
  for(const to of [mark.to,...mark.alternatives]){
    if(await forwardPassage(game,from,{...mark,to}))
      targets.push({to,captured:mark.captured,reason:"Advance the state queen to the next main-line mark."});
  }
  if(!onRoute){
    // At chapter entry the previous mark may belong to the preceding gadget.
    if(index===0&&reader.initialMark===undefined)
      reader.initialMark=namedMark(mark.chapter,mark.from)||
        game.history.slice(0,playback.deviation.index).some(move=>move.piece===queen&&same(move.to,mark.from));
    if(index>0||reader.initialMark)
      targets.push({to:mark.from,captured:null,reason:"Return the state queen to her main-line mark."});
  }
  let lastYield=performance.now();
  const safe=async(board,a,b,captured,checkPattern=true)=>{
    if(performance.now()-lastYield>8){await yieldViewerControl();lastYield=performance.now();}
    return safeStep(board,a,b,captured,assess,isCurrent,reader,checkPattern);
  };
  let step=await rejoin(game,from,targets,safe,isCurrent,!onRoute);
  if(!step&&!onRoute&&targets.length&&trail.length>2)
    step=await backtrack(game,from,trail,targets,safe,isCurrent);
  if(!step&&!onRoute&&targets.length&&isCurrent()){
    const {localQueenReturn}=await import("./state-queen-local-return.js");
    step=await localQueenReturn(game,from,targets,safe,queenAfter,reader,isCurrent);
  }
  if(!step||!isCurrent())return null;
  if(game.halfmoves>=98&&!step.captured&&game.store.manifest.fiftyMoveRule!==false){
    const pawn=clockPawnPosition(game.store.manifest,game.history);
    if(pawn&&await game.pieceAt(...pawn)==="pawnsW"){
      const to=[pawn[0],pawn[1]+1];
      if(await assess(game,pawn,to,"pawnsW",{route:true}))return {ok:true,from:pawn,to,piece:"pawnsW",
        reason:"Advance the independent clock pawn to reset the fifty-move count before continuing the state queen’s route."};
    }
  }
  return {ok:true,from,...step,piece:queen};
}
