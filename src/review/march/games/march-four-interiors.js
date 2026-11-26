export function expandFourStateMarch(data) {
  if(data.format!=="four-state-interior-march/v1")throw new Error("Unsupported four-state replay collection.");
  const moves=data.dictionary.map(([x,y,u,v,piece,captured,halfmoveClock,role,stage,marchGate])=>({
    from:[x,y],to:[u,v],piece,...(captured?{captured}:{}),halfmoveClock,role:data.roles[role],
    ...(stage==null?{}:{stage:data.stages[stage]}),...(marchGate?{marchGate}:{})
  }));
  const expand=index=>{
    if(!Number.isSafeInteger(index)||!moves[index])throw new Error("Invalid four-state replay move.");
    return moves[index];
  };
  function fingerprint(value){
    if(typeof value==="string")return value;
    const sha=data.fingerprints?.[value];
    if(!Number.isSafeInteger(value)||typeof sha!=="string")throw Error("Invalid four-state replay provenance.");
    return sha;
  }
  return {...data,positions:Object.fromEntries(Object.entries(data.positions).map(([id,p])=>[id,{...p,mainline:p.mainline.map(expand)}])),
    games:data.games.map(g=>({...g,...(g.fingerprint===undefined?{}:{fingerprint:fingerprint(g.fingerprint)}),
      ...(g.prefixFingerprint===undefined?{}:{prefixFingerprint:fingerprint(g.prefixFingerprint)}),moves:g.moves.map(expand)})),
    trials:(data.trials??[]).map(t=>({...t,moves:t.moves.map(expand)}))};
}

// Full evidence stays on the reader's computer. Only accept the exact
// archive for the loaded publication and reuse its verified board prefixes.
export async function extraFourStateGames(file,four){
  if(!globalThis.crypto?.subtle)throw Error("Open this reviewer on localhost or HTTPS to verify a local evidence file.");
  const bytes=await file.arrayBuffer();
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  const hex=Array.from(digest,n=>n.toString(16).padStart(2,"0")).join("");
  if(hex!==four.runtime.fullEvidenceSha256)throw Error("Choose the four-state evidence file named below.");
  const saved=JSON.parse(new TextDecoder().decode(bytes)),included=new Set(four.games.map(g=>g.id));
  return Object.keys(four.positions).flatMap(id=>saved.gameSets[id].filter(g=>!included.has(g.id)));
}
