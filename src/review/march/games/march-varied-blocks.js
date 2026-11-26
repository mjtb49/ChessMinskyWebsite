function moveTuple(move){
  return [...move.from,...move.to,move.piece,move.captured??null,move.role,move.stage??null,move.marchGate??null];
}
function tupleMove([x,y,u,v,piece,captured,role,stage,gate]){
  return {from:[x,y],to:[u,v],piece,...(captured?{captured}:{}),role,...(stage?{stage}:{}),...(gate?{marchGate:gate}:{})};
}

// Reference a move already displayed in the game's physical source by its
// zero-based index. A negative index names a new move shared by these suffixes.
export function packVariedBlocks(standard,data){
  const dictionary=[],newIds=new Map();
  const games=data.games.map(game=>{
    const base=standard.games.find(g=>g.id===game.base),known=new Map();
    base.moves.forEach((move,i)=>known.set(JSON.stringify(moveTuple(move)),i));
    const moves=game.moves.map(move=>{
      const tuple=moveTuple(move),key=JSON.stringify(tuple);
      if(known.has(key))return known.get(key);
      if(!newIds.has(key)){newIds.set(key,-1-dictionary.length);dictionary.push(tuple);}
      return newIds.get(key);
    });
    return {...game,moves};
  });
  return {...data,version:1,dictionary,games};
}

export function expandVariedBlocks(standard,wire){
  if(wire.version!==1)throw Error("Unknown physical interposition format.");
  const games=wire.games.map(game=>{
    const base=standard.games.find(g=>g.id===game.base);
    if(!base||game.startPly<base.prefix||game.startPly>base.prefix+base.moves.length)throw Error("Missing physical interposition prefix.");
    const moves=base.moves.slice(0,game.startPly-base.prefix);
    let clock=moves.at(-1)?.halfmoveClock??standard.positions[base.position].mainline[base.prefix-1]?.halfmoveClock??0;
    for(const id of game.moves){
      const row=id>=0?base.moves[id]&&moveTuple(base.moves[id]):wire.dictionary[-1-id];
      if(!Number.isSafeInteger(id)||!row)throw Error("Invalid physical interposition move.");
      const move=tupleMove(row);
      clock=move.captured||move.piece.startsWith("pawns")?0:clock+1;
      move.halfmoveClock=clock;
      if(base.prefix+moves.length+1===game.challengePly){
        const [from,to]=game.intended,[waitFrom,waitTo]=game.wait;
        move.interference={kind:"block",phase:game.region,intended:{from,to},referenceReply:{from:waitFrom,to:waitTo}};
        move.reason="An original register blocks the intended queen ray."+ (game.guarded?" A second register defends the blocking square.":"");
      }
      moves.push(move);
    }
    const challenge=game.challengePly-base.prefix-1,reply=moves[challenge+1];
    if(reply)moves[challenge].interference.alternative={from:reply.from,to:reply.to};
    const label=(game.guarded?"Defended interposition":"Register interposition")+" on ("+game.block.join(", ")+")";
    return {...game,title:base.title+" · "+label,variantLabel:label,position:base.position,prefix:base.prefix,
      moves,activationPly:game.activations[0]?.ply??null,detail:"White physically captured the Black king after the register obstruction."};
  });
  return {positions:standard.positions,games};
}
