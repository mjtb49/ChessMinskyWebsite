export const HORIZONTAL_CONNECTOR="Transitions/Horizontal White Input Connector.txt";

// The generator installs two 44-square strips between WHITE departure and
// arrival. Their adjoining edge geometry is not the same as an isolated strip.
// Source-local frame stays unchanged, preserving existing square annotations.
export function connectorReviewContexts(templates) {
  const strip=templates.find(t=>t.source===HORIZONTAL_CONNECTOR);
  const crop={minX:-8,maxX:51,minY:54,maxY:78};
  const extract=(t,dx,dy)=>t.pieces.map(([x,y,p])=>[x+dx,y+dy,p]).filter(([x,y])=>
    x>=crop.minX && x<=crop.maxX && y>=crop.minY && y<=crop.maxY);
  const context=(label,left,right)=>({label,setup:[...left,...right].map(([x,y,p])=>[`${x},${y}`,p]),
    witness:null,contextWitness:"machine-builder: WHITE departure → horizontal strip → horizontal strip → WHITE arrival"});
  const recipes=[
    ...["R","L"].map(side=>context(`First connector · ${side} departure on left`,
      extract(templates.find(t=>t.source===`Transitions/Transition Entrance-${side} with White Input.txt`),-44,26),extract(strip,44,0))),
    ...["","-R","-L","-START"].map(suffix=>context(`Second connector · ${suffix.slice(1)||"two-sided"} arrival on right`,extract(strip,-44,0),
      extract(templates.find(t=>t.source===`Transitions/Transition Exit${suffix} with White Input.txt`),44,52))),
  ];
  const unique=new Map();
  for(const recipe of recipes) {
    const key=JSON.stringify([...recipe.setup].sort());
    if(!unique.has(key)) unique.set(key,recipe);
  }
  return {crop,recipes:[...unique.values()]};
}
