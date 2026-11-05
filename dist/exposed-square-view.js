import {forEachVisibleRegionRun} from "./interior-area-view.js";
import {analyzeExposedSquares,cachedExposedSquares} from "./exposed-squares.js";

export const EXPOSED_DEFENDED_COLOR="#279b6088",EXPOSED_VULNERABLE_COLOR="#e34f5988",EXPOSED_UNSAFE_COLOR="#9b59d088";
// Classification is authoritative even if a later position admits five safe
// captures: an originally unsafe square remains a forbidden capture target.
export function exposedDefenseCategory(record) {
  if(["defended","vulnerable","unsafe"].includes(record?.classification))return record.classification;
  if(record?.unsafeInOriginalPosition)return "unsafe";
  if(record?.complete)return "defended";
  return (record?.defenders?.length??0)<(record?.geometricDefenderCount??0)?"unsafe":"vulnerable";
}
export const designatedExposedDefenders=record=>exposedDefenseCategory(record)==="unsafe"?[]:record?.defenders??[];
export const EXPOSED_CATEGORY_DEFINITIONS="Classification is shown within the component and its one-square halo; no designation is claimed beyond that inventory. Exposed: White controls the square and an outside Black queen can reach it by the permitted safe approach, including captures of undefended White pieces. Top state caps use southern approaches only; transitions are excluded. Defended: five distinct safe successive defenders capture on the same target. Vulnerable: fewer than five geometric defenders are available, and every available capture can be safe. Unsafe: immobility safety shortens the geometric sequence and no full safe alternative exists. White must never capture a Black queen there. Not exposed within the inventory: White control, outside access or component eligibility is absent. Safety includes the next local Black pawn reply: a defender must not let a pawn vacate and free an originally immobile Black non-pawn.";
export function exposedSquareInInventory(view,at){
  const bounds=view?.analysis?.bounds;return !bounds||at[0]>=bounds.minX&&at[0]<=bounds.maxX&&at[1]>=bounds.minY&&at[1]<=bounds.maxY;
}
const templates=new WeakMap();
export function exposedViewTemplate(template) {
  if(Number.isFinite(template.width)&&Number.isFinite(template.height))return template;
  if(templates.has(template))return templates.get(template);
  const bounds=template.regions?.bounds??template.bounds;
  let maxX=bounds?.maxX??0,maxY=bounds?.maxY??0;
  if(!bounds)for(const [x,y] of template.pieces??[]){maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  const result={...template,width:maxX+1,height:maxY+1};templates.set(template,result);return result;
}
export function exposedSquareView(analysis) {
  const defended=[],vulnerable=[],unsafe=[],categories={defended,vulnerable,unsafe};
  for(const key of analysis?.exposed??analysis?.defenses?.keys()??[]){const record=analysis.defenses?.get(key);
    categories[exposedDefenseCategory(record)].push(record?.square??key.split(",").map(Number));}
  return {analysis,layers:[{category:"defended",squares:defended,color:EXPOSED_DEFENDED_COLOR},{category:"vulnerable",squares:vulnerable,color:EXPOSED_VULNERABLE_COLOR},{category:"unsafe",squares:unsafe,color:EXPOSED_UNSAFE_COLOR}]};
}
export function analyzeExposedView(template,options,analyze=analyzeExposedSquares){
  const original=analyze===analyzeExposedSquares?cachedExposedSquares(template):null;
  return exposedSquareView(analyze(template,{...options,...(original?{exposed:original.exposed}:{})}));
}
export function paintExposedSquares(ctx,view,bounds,screen,scale) {
  for(const layer of view?.layers??[]){ctx.fillStyle=layer.color;ctx.strokeStyle=layer.color.slice(0,7);ctx.lineWidth=Math.min(2,Math.max(.5,scale/10));
    // Outline visible compressed rows; do not expand the whole component into
    // individual paint operations during a pan or zoom.
    forEachVisibleRegionRun(layer,bounds,(y,left,right)=>{const [x,sy]=screen([left,y]),width=(right-left+1)*scale;
      ctx.fillRect(x,sy,width,scale);if(scale>=3)ctx.strokeRect?.(x+.5,sy+.5,Math.max(.5,width-1),Math.max(.5,scale-1));});}
}
export function exposedSquareNote(view) {
  const analysis=view?.analysis;if(!analysis)return "Exposed-square defense is not loaded.";
  if(analysis.excluded)return "This component is excluded from exposed-square defense. "+EXPOSED_CATEGORY_DEFINITIONS;
  const total=analysis.exposed?.size??analysis.defenses?.size??0,defended=view.layers[0].squares.length,vulnerable=view.layers[1].squares.length,unsafe=view.layers[2].squares.length;
  const entrances=analysis.entranceCoverage;
  return `${total} exposed squares: ${defended} defended by five safe successive captures; ${vulnerable} vulnerable; ${unsafe} unsafe. Green: five safe defenders. Red: fewer than five defenders, with no unsafe capture in the available sequence. Purple: unsafe; White must never capture a Black queen on these squares. Defended and vulnerable targets require an immediate capture when a Black queen arrives.`+
    (entrances?.applicable!==false&&entrances?.total!==undefined?` Entrance check: ${entrances.defended} of ${entrances.total} satisfy the requirement; ${entrances.failures?.length??0} fail. This is separate from the continuation result.`:"")+" "+EXPOSED_CATEGORY_DEFINITIONS;
}
export function exposedDefenseSafetyNote(record){
  const unsafe=exposedDefenseCategory(record)==="unsafe";
  if(!unsafe&&!record?.safety?.geometricChainRejected)return "";
  const prefix=unsafe?"Unsafe target: White must never capture a Black queen on this square. No automatic capturer is designated. "+
    (record?.unsafeInOriginalPosition?"The original component already classified this square as unsafe; later defender changes do not remove that prohibition. ":"")+
    (record?.safety?.geometricChainRejected?"A geometric defender sequence was rejected because it would free an originally immobile Black piece. ":""):
    "The closest geometric sequence was unsafe; the numbered list uses a safe alternative.";
  const at=point=>Array.isArray(point)?`(${point.join(",")})`:null,reply=record?.safety?.reply;
  return prefix+(reply?.from&&reply?.to?` Hypothetical Black reply after the rejected capture: ${at(reply.from)} to ${at(reply.to)}. This reply has not been played.`:"");
}
export function exposedSquareLabel(view,at){
  if(!view?.analysis)return "";
  if(!exposedSquareInInventory(view,at))return "outside the exposure inventory; no designation is claimed";
  const key=at.join(",");if(!view.analysis.exposed?.has(key))return "not exposed; White control, outside access or component eligibility is absent";
  const category=exposedDefenseCategory(view.analysis.defenses?.get(key));
  return category==="unsafe"?"unsafe exposed square; White must not capture a Black queen here":`${category} exposed square; immediate Black-queen capture required`;
}
