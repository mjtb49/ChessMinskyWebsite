// Only catalogues built from the CURRENT template belong in this collection.
// Keep capture policies/trees per fixture, but share permanent pawn identities
// across its bishop configurations and translated through-route views.
export function synchronizePawnMarks(entries, change=null) {
  const groups=new Map();
  for(const entry of entries) {
    const {catalogue:c,review:r}=entry;
    const group=JSON.stringify([c.componentSource,c.route?.repeat??null]);
    if(!groups.has(group))groups.set(group,new Map());
    groups.get(group).set(r.fingerprint,entry);
  }
  for(const members of groups.values()) {
    const rows=[...members.values()];
    if(change && !rows.some(e=>e.review===change.review))continue;
    for(const color of ["W","B"]) {
      const field=color==="W"?"ignoredPawns":"ignoredBlackPawns",piece=`pawns${color}`;
      const maps=rows.map(({catalogue:c,review})=>{
        const o=c.route?.sourceOffset??[0,0];
        const pawns=new Map(c.geometry.pieces.filter(p=>p[2]===piece)
          .map(([x,y])=>[`${x+o[0]},${y-32+o[1]}`,`${x},${y-32}`]));
        return {review,pawns};
      });
      const marked=new Set(maps.flatMap(({review,pawns})=>[...pawns].filter(([,id])=>review[field].has(id)).map(([p])=>p)));
      if(change?.color===color) {
        const source=maps.find(m=>m.review===change.review);
        const original=[...source.pawns].find(([,id])=>id===change.identity)?.[0];
        if(original) {if(change.ignored)marked.add(original);else marked.delete(original);}
      }
      for(const {review,pawns} of maps) for(const [original,id] of pawns) {
        const wanted=marked.has(original);
        if(review[field].has(id)!==wanted)review.setPawnIgnored(id,wanted,color);
      }
    }
  }
}
