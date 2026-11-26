import {marchWallSector} from "../routes/victory-march-route.js";
import {whitePieceAttackersAfter} from "../../strategy/white/white-mainline-continuation.js";

const steps=[[0,-1],[-1,-1],[1,-1],[-1,0],[1,0],[0,1],[-1,1],[1,1]];
const shelves=new WeakMap();

// Both clock templates share a left wall and a middle shelf. Their native
// queen bands meet at a row of rooks and bishops. A vacancy can pass through
// that row by using the actual movement directions of its surviving pieces.
function shelf(t){
  if(!shelves.has(t)){
    const left=marchWallSector(t,[3,16]),middle=marchWallSector(t,[12,17]);
    const cells=t.pieces.filter(([x,y,p])=>
      p==="queensW"&&[left,middle].includes(marchWallSector(t,[x,y]))||
      ["rooksW","bishopsW"].includes(p)&&y>=16&&y<=19&&x<=21).map(([x,y])=>[x,y]);
    shelves.set(t,{left,middle,cells});
  }
  return shelves.get(t);
}

export async function leftClockOpening(game,march,active,{accept,isCurrent=()=>true,checkpoint}){
  const [,id,ox,oy]=march.part,t=game.store.templates[id],{left,middle,cells}=shelf(t);
  if(march.sector!==left&&march.sector!==middle)return null;
  const world=([x,y])=>[ox+x,oy+y];
  async function offer(a,b,piece,stage,reason,travelling=false){
    const from=world(a),to=world(b);
    if(!isCurrent()||await game.pieceAt(...from)!==piece||await game.pieceAt(...to))return null;
    if(piece==="queensW"&&!active.owns(from,game.history))return null;
    const move={from,to,piece,captured:null},context={inTransition:true,travelling};
    if(!await game.validatePattern(piece,from,to,null)||!await accept(move,context))return null;
    if(travelling&&(await whitePieceAttackersAfter(game,move)).length)return null;
    return {ok:true,move,stage,reason,...context};
  }
  // Each pawn steps one square into the vacancy. The neighbouring queen can
  // then turn at the foot of the file and emerge southwest of the pipe.
  const file=await Promise.all(Array.from({length:14},(_,i)=>game.pieceAt(...world([3,i+3]))));
  if(file[0]==="queensW"){
    for(const to of [[1,1],[2,2],[0,0]]){
      const departure=await offer([3,3],to,"queensW","leave-wall","Take the cleared corner into the open space left of the clock component.",true);
      if(departure)return departure;
    }
    return null;
  }
  if(!file[0])return offer([2,4],[3,3],"queensW","clock-corner","Move one native queen into the opening at the foot of the pawn file.",true);
  // The same vacancy can cross into the adjoining band through its bishop
  // row. Count that preparation from the first activation of this clock.
  let start=march.ply;
  const activations=march.activations??[];
  for(let i=activations.length-1;i>=0;i--){
    const a=activations[i];
    if(a.part[1]!==id||a.part[2]!==ox||a.part[3]!==oy||a.sector!==left&&a.sector!==middle)break;
    start=a.ply;
  }
  const used=game.history.slice(start+1).filter(m=>m.piece?.endsWith("W")).length;
  for(let i=1;i<file.length;i++)if(!file[i]&&file[i-1]==="pawnsW"){
    if(used+i-1>40)return null;
    return offer([3,i+2],[3,i+3],"pawnsW",i===1?"open-wall":"clear-clock-file",
      i===1?"Open the bottom corner for the queen beside the pawn file.":"Push the next pawn into the vacancy to clear the clock component’s bottom corner.");
  }
  const occupants=new Map(await Promise.all(cells.map(async p=>[p.join(),await game.pieceAt(...world(p))])));
  // After the vacancy reaches rank 16, twelve pawn pushes bring it to
  // rank 4, where the final corner pawn can open the floor.
  const remaining=40-used-12;
  const rejected=new Set();
  while(isCurrent()){
    if(checkpoint)await checkpoint();
    const queue=cells.filter(p=>!occupants.get(p.join())).map(p=>({p,first:null,depth:0}));
    const seen=new Set(queue.map(({p})=>p.join()));
    let step=null;
    for(let i=0;i<queue.length&&!step;i++){
      const {p:[x,y],first,depth}=queue[i];
      if(depth>=remaining)continue;
      for(const [dx,dy] of steps){
        const q=[x+dx,y+dy],k=q.join(),piece=occupants.get(k);
        if(!["queensW",dx&&dy?"bishopsW":"rooksW"].includes(piece)||seen.has(k))continue;
        const next=first??{from:q,to:[x,y],piece};
        if(!first&&rejected.has([q,x,y].join()))continue;
        seen.add(k);
        if(q[0]===3&&q[1]===16){step=next;break;}
        queue.push({p:q,first:next,depth:depth+1});
      }
    }
    if(!step)return null;
    const plan=await offer(step.from,step.to,step.piece,"shift-vacancy","Bring the vacancy above the clock component’s left pawn file.");
    if(plan)return plan;
    rejected.add([step.from,step.to].join());
  }
  return null;
}
