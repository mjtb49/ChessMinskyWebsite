// A chunk stores a placement by its origin. Its footprint can cross a chunk
// boundary. Visit in PositionStore's precedence order so overlapping templates
// resolve identically to staticPieceAt.
const cellSize=32;
const cell=x=>Math.floor(x/cellSize);
const byOrigin=(a,b)=>a.x-b.x||a.y-b.y;

function chunkWindows(store){
  const chunks=Object.keys(store.manifest.chunks).map(key=>{
    const [x,y]=key.split(",").map(Number);
    return {key,x,y,neighbours:[],release:[],lastUse:0};
  }).sort(byOrigin);
  const size=store.manifest.chunkSize;
  const reachX=Math.ceil(Math.max(...store.templates.map(t=>t.width))/size);
  const reachY=Math.ceil(Math.max(...store.templates.map(t=>t.height))/size);
  const lookup=new Map(chunks.map((c,i)=>[c.key,i]));
  let firstX=0;
  for(let i=0;i<chunks.length;i++){
    const c=chunks[i],include=j=>{c.neighbours.push(j);chunks[j].lastUse=i;};
    if((2*reachX+1)*(2*reachY+1)<=chunks.length){
      for(let x=c.x-reachX;x<=c.x+reachX;x++)for(let y=c.y-reachY;y<=c.y+reachY;y++){
        const j=lookup.get(x+","+y);
        if(j!==undefined)include(j);
      }
    }else{
      while(chunks[firstX].x<c.x-reachX)firstX++;
      for(let j=firstX;j<chunks.length&&chunks[j].x<=c.x+reachX;j++)
        if(Math.abs(chunks[j].y-c.y)<=reachY)include(j);
    }
  }
  for(let i=0;i<chunks.length;i++)chunks[chunks[i].lastUse].release.push(i);
  return chunks;
}

async function chunkIndex(records,templates,isCurrent,checkpoint){
  const grid=new Map(),large=[],marks=new Uint32Array(records.length);
  for(let i=0;i<records.length;i++){
    if((i&511)===0){
      if(checkpoint)await checkpoint();
      if(!isCurrent())return null;
    }
    const [,t,x,y]=records[i],{width,height}=templates[t];
    const x0=cell(x),x1=cell(x+width-1),y0=cell(y),y1=cell(y+height-1);
    // Retain arbitrarily large custom rectangles once instead of allocating
    // a grid proportional to the number of squares in their bounding box.
    if((x1-x0+1)*(y1-y0+1)>128){large.push(i);continue;}
    for(let cy=y0;cy<=y1;cy++){
      let row=grid.get(cy);
      if(!row){row=new Map();grid.set(cy,row);}
      for(let cx=x0;cx<=x1;cx++){
        let values=row.get(cx);
        if(!values){values=[];row.set(cx,values);}
        values.push(i);
      }
    }
  }
  let visit=0;
  return (left,right,bottom,top,matches)=>{
    const x0=cell(left),x1=cell(right),y0=cell(bottom),y1=cell(top);
    const intersects=i=>{
      const [,t,x,y]=records[i];
      return x<=right&&y<=top&&x+templates[t].width>left&&y+templates[t].height>bottom;
    };
    if((x1-x0+1)*(y1-y0+1)>Math.max(128,records.length)){
      for(let i=0;i<records.length;i++)if(intersects(i))matches.push(records[i]);
      return;
    }
    if(++visit>0xffffffff){marks.fill(0);visit=1;}
    const indexes=[];
    function add(i){
      if(marks[i]===visit)return;
      marks[i]=visit;
      if(intersects(i))indexes.push(i);
    }
    for(const i of large)add(i);
    for(let cy=y0;cy<=y1;cy++){
      const row=grid.get(cy);if(!row)continue;
      for(let cx=x0;cx<=x1;cx++){
        const values=row.get(cx);
        if(values)for(const i of values)add(i);
      }
    }
    if(indexes.length>1)indexes.sort((a,b)=>a-b);
    for(const i of indexes)matches.push(records[i]);
  };
}

// Inspect every selected physical placement and all suppliers intersecting
// its rectangle padded by one square. Keep only neighbouring chunk indexes.
// Return false on cancellation so a partial scan is never cached as complete.
export async function visitMarchPlacements(store,{inspect,isRecipient=()=>true,isCurrent=()=>true,checkpoint}){
  const chunks=chunkWindows(store),types=await Promise.all(store.templates.map((_,i)=>isRecipient(i)));
  const maxWidth=Math.max(...store.templates.map(t=>t.width)),maxHeight=Math.max(...store.templates.map(t=>t.height));
  async function load(c){
    c.records??=await store.loadChunk(c.key);
    return c.records;
  }
  for(const c of chunks){
    if(checkpoint)await checkpoint();
    if(!isCurrent())return false;
    const records=await load(c),size=store.manifest.chunkSize;
    for(let r=0;r<records.length;r++){
      if((r&255)===0){
        if(checkpoint)await checkpoint();
        if(!isCurrent())return false;
      }
      const placement=records[r],[,t,x,y]=placement;
      if(!types[t])continue;
      const left=x-1,right=x+store.templates[t].width,bottom=y-1,top=y+store.templates[t].height;
      const nearby=[];
      for(const j of c.neighbours){
        const supplier=chunks[j];
        if(supplier.x*size>right||supplier.y*size>top||
          (supplier.x+1)*size-2+maxWidth<left||(supplier.y+1)*size-2+maxHeight<bottom)continue;
        supplier.query??=await chunkIndex(await load(supplier),store.templates,isCurrent,checkpoint);
        if(!supplier.query)return false;
        supplier.query(left,right,bottom,top,nearby);
      }
      await inspect(placement,nearby,store);
    }
    for(const j of c.release){chunks[j].query=null;chunks[j].records=null;}
    store.evict?.();
  }
  return isCurrent();
}
