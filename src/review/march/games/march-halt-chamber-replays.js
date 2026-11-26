const fifthMark=new Map([
  ["halt-clock-recapture",407],["halt-clock-wait",607],["halt-clock-497",611],
  ["halt-clock-497-register",589],["halt-clock-505-register",601],["halt-clock-opposite-gates",377]
]);

// Squares are relative to the original Black king. Only Black choices are
// shared between the six positions. White answers on the actual board.
const retreat=["kingsB",[0,-1],[0,-2],"King retreats"];
const home=["kingsB",[0,-1],[0,0],"King returns home"];
const step=["kingsB",[0,0],[0,-1],"King steps down"];
const pawn=["pawnsB",[-1,-2],[-1,-3],"Pawn advances"];
const block=["rooksB",[0,1],[0,0],"Rook blocks"];
const back=["rooksB",[0,0],[0,1],"Rook withdraws"];
const paths=[
  [retreat],[home,step,retreat],[home,step,home,pawn],[home,step,home,step],
  [home,step,block,pawn],[home,step,block,retreat],[home,step,block,back],
  [block,retreat],[block,back,retreat],[block,back,home,pawn],[block,back,home,step],
  [block,back,block,pawn],[block,back,block,retreat],[block,back,block,back]
];

export function haltChamberCases(record){
  const ply=fifthMark.get(record.id);
  return ply?paths.map((path,i)=>({ply,chamber:i+1,title:path.map(m=>m[3]).join(" → ")})):[];
}

export function haltChamber(store,moves){
  const final=moves.at(-1);
  if(final.captured!=="kingsB")throw Error("The reference has no captured Black king.");
  let king=final.to;
  for(let i=moves.length-2;i>=0;i--){
    const m=moves[i];
    if(m.piece==="kingsB"&&m.to.join()===king.join())king=m.from;
  }
  const matches=store.manifest.overview.components.filter(([i,x,y])=>{
    const t=store.templates[i];
    return t.source==="state_caps/halt_state_top.txt"&&t.pieces.some(([u,v,p])=>p==="kingsB"&&x+u===king[0]&&y+v===king[1]);
  });
  if(matches.length!==1)throw Error("The original king’s HALT chamber could not be identified.");
  const [i,x,y]=matches[0],t=store.templates[i];
  const originals=new Map(t.pieces.filter(p=>p[2].endsWith("B")).map(([u,v,p])=>[[x+u,y+v].join(),p]));
  return {king,store,originals,bounds:{minX:x,minY:y,maxX:x+t.width-1,maxY:y+t.height-1}};
}

export async function chamberDefense(board,position,record,ply,chamber){
  const path=paths[chamber-1],[x,y]=record.clock,last=board.history.at(-1);
  if(!path||fifthMark.get(record.id)!==ply||last?.piece!=="queensW"||last.to[0]!==x+4||last.to[1]!==y+14)
    throw Error("This HALT defense requires its reference board at the fifth marked square.");
  const pocket=haltChamber(board.store,[...position.mainline.slice(0,record.prefix),...record.moves]);
  const {localBlackReplies}=await import("./march-clock-branches.js");
  const square=([dx,dy])=>[pocket.king[0]+dx,pocket.king[1]+dy].join();
  return async game=>{
    const turn=(game.history.length-ply)/2,next=path[turn];
    if(!next)throw Error("The selected chamber defense ended before White captured the king.");
    const [piece,from,to]=next;
    const reply=(await localBlackReplies(pocket,game)).find(m=>m.piece===piece&&m.from.join()===square(from)&&m.to.join()===square(to));
    if(!reply)throw Error("The original HALT defender’s selected move is unavailable.");
    return {...reply,role:"HALT chamber defense"};
  };
}
