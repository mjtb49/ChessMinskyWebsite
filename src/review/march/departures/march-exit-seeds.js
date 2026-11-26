// Each release identifier contains its original pocket and endpoint. Keep those
// labels once across the cases and store the physical prefix and exit separately.
export function packExitSeeds(data){
  if(data.caseFormat===1)return data;
  const areas=[],outcomes=[],ends=[],origins=[],indices=new Map();
  function intern(table,value){
    if(!indices.has(table))indices.set(table,new Map());
    const ids=indices.get(table),key=JSON.stringify(value);
    if(!ids.has(key)){ids.set(key,table.length);table.push(value);}
    return ids.get(key);
  }
  const cases=data.cases.map(c=>{
    // Successful first departures and bounded failures have two known row
    // shapes. Preserve new or partial endpoint metadata verbatim.
    const fields=Object.keys(c).join();
    if(fields!=="id,source,scope,start,prefix,origin,outcome,white,from,to,opening"&&
       fields!=="id,source,scope,start,prefix,origin,outcome,reason")return c;
    const part=":"+c.scope+":",at=c.scope&&c.id.indexOf(part);
    const head=Number.isInteger(at)&&at>=0?c.id.slice(0,at):c.id;
    const end=head===c.id?-1:intern(ends,c.id.slice(at+part.length));
    const identity=[intern(areas,[c.source,c.scope]),head,end,c.start,c.prefix,intern(origins,c.origin),intern(outcomes,c.outcome)];
    return c.white===undefined?[...identity,c.reason]:[...identity,c.white,c.from,c.to,c.opening];
  });
  return {...data,caseFormat:1,areas,outcomes,ends,origins,cases};
}

export function expandExitSeeds(wire){
  if(wire.caseFormat!==1)return wire;
  const {caseFormat,areas,outcomes,ends,origins,...data}=wire;
  const cases=data.cases.map(entry=>{
    if(!Array.isArray(entry))return entry;
    const [area,head,end,start,prefix,where,result,...fields]=entry;
    const [source,scope]=areas[area],id=end<0?head:head+":"+scope+":"+ends[end];
    const row={id,source,scope,start,prefix,origin:origins[where],outcome:outcomes[result]};
    return fields.length===1?{...row,reason:fields[0]}:{...row,white:fields[0],from:fields[1],to:fields[2],opening:fields[3]};
  });
  return {...data,cases};
}
