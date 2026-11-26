// Each seed reuses a verified critical-pawn trial from the four-state gallery.
// Only a worker or an explicit Node replay loads the live responder.
export function fourStateReplaySeeds(four,wire){
  if(wire.format!=="four-state-march-seeds/v1"||wire.evidenceSha256!==four.runtime?.fullEvidenceSha256)
    throw Error("The four-state replay seeds belong to a different publication.");
  const trials=new Map(four.trials.map(t=>[t.id,t])),areas=new Map(four.inventory.map(r=>[r.id,r]));
  const records=new Map(four.games.map(g=>[g.id,g]));
  const included=new Set(four.games.map(g=>g.id)),seeds=[];
  for(const [position,styles] of Object.entries(wire.positions)){
    if(!four.positions[position])throw Error("Unknown four-state starting position.");
    for(const [style,rows] of Object.entries(styles)){
      if(!Object.hasOwn(four.styles,style))throw Error("Unknown four-state defense.");
      for(const [prefix,recordedPlies,recordedMoveSha256] of rows){
        const trial=trials.get(position+"-probe-"+prefix),area=areas.get(trial?.critical?.areas[0]);
        const id=position+"-ply-"+prefix+(style==="king"?"":"-"+style);
        if(included.has(id)||!area||!Number.isSafeInteger(recordedPlies)||recordedPlies<trial.moves.length||
          !/^[0-9a-f]{64}$/.test(recordedMoveSha256)||trial.critical.ply!==prefix+trial.moves.length)
          throw Error("Invalid four-state replay seed for "+id+".");
        included.add(id);
        const title=records.get(area.gameId)?.title??area.interior;
        let recordedTail;
        if(wire.recordedTails?.[id]){
          const [start,donorId,donorStart]=wire.recordedTails[id],donor=records.get(donorId);
          if(!donor||donor.position!==position||![start,donorStart].every(n=>Number.isSafeInteger(n)&&n>=0)||
            start+donor.moves.length-donorStart!==recordedPlies)throw Error("Invalid four-state recorded continuation.");
          recordedTail={start,donorId,moves:donor.moves.slice(donorStart)};
        }
        seeds.push({id,position,title,style,prefix,critical:trial.critical,moves:trial.moves,activations:[],
          activationPly:null,liveFourState:true,outcome:"Ready to play",recordedPlies,recordedMoveSha256,
          ...(recordedTail?{hasRecordedVariation:true,recordedTail}:{}),
          whiteIterations:four.limits.whiteIterations,blackInput:four.limits.blackInput,gamePlies:four.limits.gamePlies});
      }
    }
  }
  return seeds;
}

export function fourStateTraceText(moves){
  return JSON.stringify(moves.map(m=>[...m.from,...m.to,m.piece,m.captured??null,m.halfmoveClock]));
}

export async function matchesFourStateRecord(moves,seed){
  if(!globalThis.crypto?.subtle)return null;
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(fourStateTraceText(moves)));
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("")===seed.recordedMoveSha256;
}

export async function playFourStateSeed(store,position,seed,options){
  const {playFourStateContinuation}=await import("./march-four-continuation.js");
  return playFourStateContinuation(store,position,seed,options);
}

export async function recordedFourStateVariation(store,position,seed,branch){
  const tail=seed.recordedTail;
  if(!tail)return null;
  const moves=[...branch.moves.slice(0,tail.start),...tail.moves];
  if(!await matchesFourStateRecord(moves,seed))throw Error("Could not verify the archived four-state continuation.");
  const recorded={...branch,liveFourState:false,recordedVariation:true,matchesRecordedMoves:true,moves,
    outcome:"White captured the king",detail:"The original continuation matches the archived physical moves."};
  const [{readMarchReplay},{SparseGame},{fourStateActivations}]=await Promise.all([
    import("../march-physical-replay.js"),import("../../../chess/game.js"),import("./march-four-continuation.js")]);
  const game=new SparseGame(store);await readMarchReplay(store,position,recorded,game);
  const activations=await fourStateActivations(game);
  return {...recorded,activations,activationPly:activations[0]?.ply??null};
}
