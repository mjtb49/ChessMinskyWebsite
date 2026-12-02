const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
function exactLegLength(a,b) {
  const axis=a[0]===b[0]?1:0;
  return BigInt(Math.max(a[axis],b[axis]))-BigInt(Math.min(a[axis],b[axis]));
}

// Intersections of ranks, files and diagonals give every change of direction
// for a two-move queen transfer between fixed squares on the infinite board.
export function queenBends(from,to) {
  const directions=[[1,0],[0,1],[1,1],[1,-1]],result=new Map();
  const distant=[...from,...to].some(n=>Math.abs(n)>Number.MAX_SAFE_INTEGER/4);
  for(const a of directions)for(const b of directions) {
    const determinant=a[0]*b[1]-a[1]*b[0];
    if(!determinant)continue;
    let at;
    if(distant){
      const numerator=(BigInt(to[0])-BigInt(from[0]))*BigInt(b[1])-
        (BigInt(to[1])-BigInt(from[1]))*BigInt(b[0]);
      if(numerator%BigInt(determinant)!==0n)continue;
      const n=numerator/BigInt(determinant);
      at=from.map((v,i)=>Number(BigInt(v)+n*BigInt(a[i])));
    }else{
      const n=((to[0]-from[0])*b[1]-(to[1]-from[1])*b[0])/determinant;
      at=[from[0]+n*a[0],from[1]+n*a[1]];
    }
    if(at.every(Number.isSafeInteger)&&distance(at,from)&&distance(at,to))result.set(at.join(),at);
  }
  const bends=[...result.values()];
  // Intersection with a rank, file or diagonal makes each leg at most
  // twice the original Chebyshev distance. Longer totals can differ by one
  // square even when both endpoint coordinates are ordinary safe integers.
  if(distance(from,to)<=Number.MAX_SAFE_INTEGER/4){
    return bends.sort((a,b)=>(distance(from,a)+distance(a,to))-(distance(from,b)+distance(b,to)));
  }
  const lengths=new Map(bends.map(b=>[b,exactLegLength(from,b)+exactLegLength(b,to)]));
  return bends.sort((a,b)=>Number(lengths.get(a)-lengths.get(b)));
}
