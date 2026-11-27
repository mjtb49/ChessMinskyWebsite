const fields=m=>[...m.from,...m.to,m.piece,m.captured??null,m.role,m.stage??null,m.marchGate??null];
const moveFrom=([x,y,u,v,piece,captured,role,stage,gate])=>({from:[x,y],to:[u,v],piece,
  ...(captured?{captured}:{}),role,...(stage?{stage}:{}),...(gate?{marchGate:gate}:{})});

export function packFourAlternatives(four,games){
  const dictionary=[],ids=new Map();
  const encoded=games.map(g=>{
    const base=four.games.find(b=>b.id===g.base),moves=new Map(base.moves.map((m,i)=>[JSON.stringify(fields(m)),i]));
    return {...g,moves:g.moves.map(m=>{
      const row=fields(m),key=JSON.stringify(row);
      if(moves.has(key))return moves.get(key);
      if(!ids.has(key)){ids.set(key,-1-dictionary.length);dictionary.push(row);}
      return ids.get(key);
    })};
  });
  return {version:1,dictionary,games:encoded};
}

export function expandFourAlternatives(four,wire){
  if(wire.version!==1)throw Error("Unsupported four-state replay collection.");
  return wire.games.map(g=>{
    const base=four.games.find(b=>b.id===g.base);
    if(!base||g.start<base.prefix||g.start>base.prefix+base.moves.length)throw Error("Missing four-state replay source.");
    const moves=base.moves.slice(0,g.start-base.prefix);
    let clock=moves.at(-1)?.halfmoveClock??four.positions[base.position].mainline[base.prefix-1]?.halfmoveClock??0;
    for(const index of g.moves){
      const row=index<0?wire.dictionary[-1-index]:base.moves[index]&&fields(base.moves[index]);
      if(!row||!Number.isSafeInteger(index))throw Error("Invalid four-state replay move.");
      const m=moveFrom(row);
      clock=m.captured||m.piece.startsWith("pawns")?0:clock+1;m.halfmoveClock=clock;moves.push(m);
    }
    return {alternative:g,record:{...base,activations:g.activations,outcome:g.outcome,moves}};
  });
}

export function clockReviewGames(four,wire){
  return expandFourAlternatives(four,wire).map(({alternative:g,record})=>({...record,id:g.id,start:g.start,clock:g.clock,fifthMark:g.fifthMark,defense:g.style,
    challengePly:g.challengePly,seedCount:wire.reviewSeeds?.[g.id]??g.seedCount,title:g.title??(g.style==="recapture"?"Both clock pawns recapture the offered queens":"Both clock bishops hold their gates"),
    detail:g.detail??(g.title?"The first release took place in this clock. After the lock is breached, White uses the existing opening and returns through the five marked squares.":
      g.style==="recapture"?"The two original guard pawns each take a released queen. A surviving queen crosses square 5 and captures the Black king.":
      "Black waits with the king while both bishops hold their gates. White releases two native helpers and crosses all five marked squares.")}));
}
