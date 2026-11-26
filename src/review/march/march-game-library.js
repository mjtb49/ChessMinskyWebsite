const format="march-game-library/v1";

// A complete move can occur in several games. Its field order is part of the
// reproducible source digest, and different collectors attach different fields.
// Keep one copy of each move shape, piece name, role and explanation.
const shared=new Set(["piece","captured","role","reason","stage","marchGate","interference"]);

function transformGames(data,convert){
  const positions=Object.fromEntries(Object.entries(data.positions).map(([id,p])=>
    [id,p.mainline?{...p,mainline:p.mainline.map(convert)}:p]));
  const games=data.games.map(g=>g.moves?{...g,moves:g.moves.map(convert)}:g);
  return {...data,positions,games};
}

// The same vacancy explanation occurs at hundreds of different coordinates.
// Keep each repeated sentence once with the literal numbers from each move.
function shareNumberedReasons(reasons){
  const groups=new Map(),patterns=[];
  for(const [i,reason] of reasons.entries()){
    const parts=reason.split(/(-?\d+)/g);
    if(parts.length===1)continue;
    const text=parts.filter((_,n)=>n%2===0),id=JSON.stringify(text);
    if(!groups.has(id))groups.set(id,{text,rows:[]});
    groups.get(id).rows.push([i,parts.filter((_,n)=>n%2===1)]);
  }
  for(const {text,rows} of groups.values()){
    if(rows.length<8)continue;
    const index=patterns.push(text)-1;
    for(const [i,numbers] of rows)reasons[i]=[index,...numbers];
  }
  return patterns;
}

export function packMarchGames(data,{shareReasonPatterns=false}={}){
  if(data.format===format)return data;
  const shapes=[],shapeIds=new Map(),columns={},indices=new Map(),moves=[],moveIds=new Map();
  function intern(table,ids,value){
    const key=JSON.stringify(value);
    if(!ids.has(key)){ids.set(key,table.length);table.push(value);}
    return ids.get(key);
  }
  const records=transformGames(data,move=>{
    const keys=Object.keys(move),shape=intern(shapes,shapeIds,keys);
    const values=keys.map(k=>{
      if(!shared.has(k))return move[k];
      if(!indices.has(k)){indices.set(k,new Map());columns[k]=[];}
      return intern(columns[k],indices.get(k),move[k]);
    });
    return intern(moves,moveIds,[shape,...values]);
  });
  const patterns=shareReasonPatterns&&columns.reason?.every(s=>typeof s==="string")?shareNumberedReasons(columns.reason):[];
  return {format,shapes,columns,...(patterns.length?{reasonPatterns:patterns}:{}),moves,records};
}

export function expandMarchGames(wire){
  if(wire.format!==format)return wire;
  const columns={...wire.columns};
  if(wire.reasonPatterns)columns.reason=columns.reason.map(row=>{
    if(typeof row==="string")return row;
    const [index,...numbers]=row,parts=wire.reasonPatterns[index];
    if(!parts||parts.length!==numbers.length+1)throw Error("Invalid march replay explanation.");
    return parts.map((part,i)=>part+(numbers[i]??"")).join("");
  });
  const moves=wire.moves.map(([shape,...values])=>{
    const keys=wire.shapes[shape];
    if(!keys||keys.length!==values.length)throw Error("Invalid march replay move.");
    return Object.fromEntries(keys.map((k,i)=>[k,columns[k]?columns[k][values[i]]:values[i]]));
  });
  return transformGames(wire.records,id=>{
    if(!Number.isSafeInteger(id)||!moves[id])throw Error("Invalid march replay move index.");
    return moves[id];
  });
}

// Existing audits fingerprint the full published JSON followed by a newline.
// Preserve that exact byte stream when its representative games share a table.
export function marchGameSourceText(wire){
  return wire.format===format?JSON.stringify(expandMarchGames(wire))+"\n":null;
}
