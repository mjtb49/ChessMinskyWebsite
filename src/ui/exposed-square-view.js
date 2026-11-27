import {forEachVisibleRegionRun} from "./interior-area-view.js";
import {analyzeExposedSquares,cachedExposedSquares} from "../strategy/white/exposed-squares.js";

export const EXPOSED_DEFENDED_COLOR="#279b6088",EXPOSED_VULNERABLE_COLOR="#e34f5988",EXPOSED_UNSAFE_COLOR="#9b59d088";
// An originally unsafe square remains forbidden even if later defenders suffice.
export function exposedDefenseCategory(record) {
  if(["defended","vulnerable","unsafe"].includes(record?.classification))return record.classification;
  if(record?.unsafeInOriginalPosition)return "unsafe";
  if(record?.complete)return "defended";
  return (record?.defenders?.length??0)<(record?.geometricDefenderCount??0)?"unsafe":"vulnerable";
}
export const designatedExposedDefenders=record=>exposedDefenseCategory(record)==="unsafe"||record?.currentCaptureUnsafe?[]:record?.defenders??[];
export const EXPOSED_CATEGORY_DEFINITIONS="Original classification is shown within the component and its one-square halo; no designation is claimed beyond that inventory. Exposed: White controls the square and an outside Black queen can reach it by the permitted safe approach, including captures of undefended White pieces. Top state caps use southern approaches only; transitions are excluded. A defended square needs five distinct defenders plus one for each Black pawn attacking it in the original position, up to seven defenders. They must be able to capture safely in succession on the same square. A vulnerable square has fewer geometric defenders than required, and a safe sequence uses all of them. Unsafe: immobility safety shortens the original geometric sequence and no full safe alternative exists. White must never capture a Black queen there. Not exposed within the inventory: White control, outside access or component eligibility is absent. Safety includes the next local Black pawn reply: a defender must not let a pawn vacate and free an originally immobile Black non-pawn. Later defender losses leave the original classification unchanged.";
export function exposedRequirementNote(record){
  if(record?.requiredDefenders===7)return "Seven defenders are required because two Black pawns attack this square in the original position.";
  if(record?.requiredDefenders===6)return "Six defenders are required because one Black pawn attacks this square in the original position.";
  return "Five defenders are required because no Black pawn attacks this square in the original position.";
}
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
export function exposedSquareView(analysis,{originalAnalysis=analysis}={}) {
  if(analysis&&originalAnalysis&&analysis!==originalAnalysis){
    const defenses=new Map(),defendedByPiece=new Map();
    for(const [at,record]of analysis.defenses??[]){
      const original=originalAnalysis.defenses?.get(at),classification=exposedDefenseCategory(original??record);
      // The broad analyzer exhaustively selects a longest safe prefix. A
      // nonempty geometric chain with no safe first defender therefore means
      // every current capture fails safety, not merely a later chain shortage.
      // Reuse that existing result; no target analyses run during drawing.
      const currentCaptureUnsafe=record.currentCaptureUnsafe??Boolean(record.safety?.selectedPrefixesSafe
        &&record.defenders?.length===0&&(record.geometricDefenderCount??0)>0);
      const displayed={...record,classification,originalClassification:classification,requiredDefenders:original?.requiredDefenders??record.requiredDefenders??5,
        currentChainClassification:record.classification,unsafeInOriginalPosition:classification==="unsafe",currentCaptureUnsafe};
      defenses.set(at,displayed);
      for(const defender of designatedExposedDefenders(displayed)){const key=defender.from.join(","),targets=defendedByPiece.get(key)??new Set();targets.add(at);defendedByPiece.set(key,targets);}
    }
    analysis={...analysis,defenses,defendedByPiece};
  }
  const defended=[],vulnerable=[],unsafe=[],categories={defended,vulnerable,unsafe};
  for(const key of originalAnalysis?.exposed??originalAnalysis?.defenses?.keys()??[]){const record=originalAnalysis.defenses?.get(key);
    categories[exposedDefenseCategory(record)].push(record?.square??key.split(",").map(Number));}
  return {analysis,originalAnalysis,layers:[{category:"defended",squares:defended,color:EXPOSED_DEFENDED_COLOR},{category:"vulnerable",squares:vulnerable,color:EXPOSED_VULNERABLE_COLOR},{category:"unsafe",squares:unsafe,color:EXPOSED_UNSAFE_COLOR}]};
}
export function analyzeExposedView(template,options,analyze=analyzeExposedSquares){
  const original=analyze===analyzeExposedSquares?cachedExposedSquares(template):null;
  const analysis=analyze(template,{...options,...(original?{exposed:original.exposed}:{})});
  return exposedSquareView(analysis,{originalAnalysis:original??analysis});
}
export const originalExposedDefense=(view,at)=>(view?.originalAnalysis??view?.analysis)?.defenses?.get(at.join(","));
export function paintExposedSquares(ctx,view,bounds,screen,scale) {
  for(const layer of view?.layers??[]){ctx.fillStyle=layer.color;ctx.strokeStyle=layer.color.slice(0,7);ctx.lineWidth=Math.min(2,Math.max(.5,scale/10));
    // Outline visible compressed rows; do not expand the whole component into
    // individual paint operations during a pan or zoom.
    forEachVisibleRegionRun(layer,bounds,(y,left,right)=>{const [x,sy]=screen([left,y]),width=(right-left+1)*scale;
      ctx.fillRect(x,sy,width,scale);if(scale>=3)ctx.strokeRect?.(x+.5,sy+.5,Math.max(.5,width-1),Math.max(.5,scale-1));});}
}
export function exposedSquareNote(view) {
  const analysis=view?.originalAnalysis??view?.analysis;if(!analysis)return "Exposed-square defense is not loaded.";
  if(analysis.excluded)return "This component is excluded from exposed-square defense. "+EXPOSED_CATEGORY_DEFINITIONS;
  const total=analysis.exposed?.size??analysis.defenses?.size??0,defended=view.layers[0].squares.length,vulnerable=view.layers[1].squares.length,unsafe=view.layers[2].squares.length;
  return `Original geometry: ${total} exposed squares: ${defended} defended; ${vulnerable} vulnerable; ${unsafe} unsafe. Green marks defended squares, red marks vulnerable squares, and purple marks unsafe squares. White must never capture a Black queen on a purple square. A king capture comes first. On a defended or vulnerable square, White captures an arriving Black queen when the square permits capture and a safe defender is available.`+
    " "+EXPOSED_CATEGORY_DEFINITIONS;
}
export function exposedDefenseSafetyNote(record){
  const unsafe=exposedDefenseCategory(record)==="unsafe";
  if(!unsafe&&record?.currentCaptureUnsafe)return "Current capture check: every actual legal White capture is unsafe immediately or after the relevant next Black blocker reply. No capture is permitted in this position. This is a move-safety finding, not a failure caused by having fewer remaining defenders.";
  if(!unsafe&&!record?.safety?.geometricChainRejected)return "";
  const prefix=unsafe?"Unsafe target: White must never capture a Black queen on this square. No automatic capturer is designated. "+
    (record?.unsafeInOriginalPosition?"The original component already classified this square as unsafe; later defender changes do not remove that prohibition. ":"")+
    (record?.safety?.geometricChainRejected?"A geometric defender sequence was rejected because it would free an originally immobile Black piece. ":""):
    record.complete?"The closest geometric sequence was unsafe; the numbered list uses a safe alternative.":
    "A hypothetical later geometric sequence was unsafe. This diagnostic does not forbid the first actual safe capture or change the original classification.";
  const at=point=>Array.isArray(point)?`(${point.join(",")})`:null,reply=record?.safety?.reply;
  return prefix+(reply?.from&&reply?.to?` Hypothetical Black reply after the rejected capture: ${at(reply.from)} to ${at(reply.to)}. This reply has not been played.`:"");
}
export function exposedSquareLabel(view,at){
  if(!view?.analysis)return "";
  if(!exposedSquareInInventory(view,at))return "outside the exposure inventory; no designation is claimed";
  const key=at.join(",");if(!view.analysis.exposed?.has(key))return "not exposed; White control, outside access or component eligibility is absent";
  const original=originalExposedDefense(view,at),category=exposedDefenseCategory(original),current=view.analysis.defenses?.get(key);
  const remaining=view.analysis!==view.originalAnalysis?`; ${current?.defenders?.length??0} safe successive defenders remain in this position (count alone is not a failure)`+
    (current?.currentCaptureUnsafe?"; every actual capture is unsafe in this position":""):"";
  return (category==="unsafe"?"unsafe exposed square; White must not capture a Black queen here":`${category} exposed square in the original geometry; capture an arriving Black queen when the square permits capture and a safe capturer is available`)+remaining+". "+exposedRequirementNote(original);
}
