import {squareKey,squarePoint} from '../../chess/finite-review-board.js';
import {authoredGateBishopGroups,compileWhiteCapturePolicy} from './white-strategy.js';
import {gateBishopStarts} from '../../analysis/components/release-invariants.js';
import {authoredWhiteCaptureExceptions} from './white-guardian-exceptions.js';

const guardianOrder=["queensW","pawnsW","rooksW","bishopsW","knightsW","kingsW"];
const pieceList = board => [...board].map(([key,piece]) => [...squarePoint(key),piece]);

export function compileComponentWhitePolicy(template,board,context=null,arrangement=null) {
  const stateQueenOrigins=arrangement?.stateQueenOrigin?[arrangement.stateQueenOrigin]:template.stateQueenOrigins;
  if(!context)return compileWhiteCapturePolicy({...template,stateQueenOrigins,pieces:pieceList(board),exposureTemplate:template});
  const actors=new Map(),kings=new Map();
  for(const part of context.parts){const [ox,oy]=part.offset,local=[];
    for(const[key,piece]of board){const[x,y]=squarePoint(key);if(x>=ox&&x<ox+part.width&&y>=oy&&y<oy+part.height)local.push([x-ox,y-oy,piece]);}
    const policy=compileWhiteCapturePolicy({...part,pieces:local,captureRestrictionContext:context});
    for(const actor of policy.actors){const shifted={...actor,origin:[actor.origin[0]+ox,actor.origin[1]+oy],componentSource:part.source,componentOrigin:part.offset};actors.set(squareKey(shifted.origin),shifted);}
    for(const king of policy.kingOrigins){const shifted=[king[0]+ox,king[1]+oy];kings.set(squareKey(shifted),shifted);}
  }
  const policy=compileWhiteCapturePolicy({...template,stateQueenOrigins,pieces:pieceList(board),exposureTemplate:template,captureRestrictionContext:context});
  policy.actors=[...actors.values()].sort((a,b)=>guardianOrder.indexOf(a.piece)-guardianOrder.indexOf(b.piece)||a.origin[1]-b.origin[1]||a.origin[0]-b.origin[0]);
  policy.kingOrigins=[...kings.values()];
  const groups=context.parts.flatMap(part=>(part.gateBishopGroups??authoredGateBishopGroups(part.source)).map(group=>group.map(([x,y])=>[x+part.offset[0],y+part.offset[1]])));
  const original=new Map((context.pieces??template.pieces).map(([x,y,piece])=>[`${x},${y}`,piece]));
  Object.assign(policy,gateBishopStarts(original,board,groups));
  policy.captureExceptions=context.parts.flatMap(part=>authoredWhiteCaptureExceptions(part.source,part.offset));
  policy.bounds={minX:context.bounds.minX-1,minY:context.bounds.minY-1,maxX:context.bounds.maxX+1,maxY:context.bounds.maxY+1};
  return policy;
}
