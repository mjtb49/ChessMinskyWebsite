import {whiteCaptureCandidates, whiteGuardianSquares} from "./white-strategy.js";

const key=at=>at.join(",");
const rays=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const inside=(at,b)=>at[0]>=b.minX&&at[0]<=b.maxX&&at[1]>=b.minY&&at[1]<=b.maxY;
export const guardianPieceName=piece=>({queensW:"Queen",pawnsW:"Pawn",rooksW:"Rook",bishopsW:"Bishop",knightsW:"Knight",kingsW:"King"}[piece]??piece);
export const guardianRoleName=actor=>({"wall-queen-guardian":"Wall queen guardian","pawn-capture-guardian":"Pawn capture guardian","rank-file-guardian":"Rank and file guardian","diagonal-guardian":"Diagonal guardian","knight-guardian":"Knight guardian","adjacent-square-guardian":"Adjacent square guardian","state-queen":"Mobile state queen","stationary-pawn":"Stationary pawn — ordinary captures excluded"}[actor?.role]??"Unclassified White piece");
export const guardianRuleName=actor=>({"queen-rays":"Ranks, files and diagonals","white-pawn-diagonals":"One square diagonally toward increasing Y","orthogonal-rays":"Ranks and files","diagonal-rays":"Diagonals","knight-jumps":"Knight jumps","adjacent-squares":"Adjacent squares"}[actor?.captureRule]??"No derived capture rule");

// A read-only view of one arrangement. Neither selection nor hypothetical ray
// inspection changes occupancy, actor identity, or the runtime reply policy.
export class WhiteGuardianModel {
  constructor({template,arrangement,policy,pieces=template.pieces}) {
    this.template=template;this.arrangement=arrangement;this.policy=policy;
    this.bounds={...(arrangement?.context?.bounds??{minX:0,minY:0,maxX:template.width-1,maxY:template.height-1})};
    this.board=new Map(pieces.map(([x,y,piece])=>[`${x},${y}`,piece]));
    this.actors=policy.actors;this.selected=this.actors.length?0:null;
    this.filter="all";this.mode="support";this.target=null;this.pick="piece";
    this.actorAt=new Map(this.actors.map((actor,i)=>[key(actor.origin),i]));
    this.coverageCache=new Map();this.guardianCache=new Map();this.pieceEntries=pieces;
    this.exposure=null;
  }
  get actor(){return this.actors[this.selected]??null;}
  get visibleActors(){return this.actors.map((_,i)=>i).filter(i=>{
    const actor=this.actors[i];
    return this.filter==="all" || (this.filter==="excluded"?!actor.enabled:
      this.filter==="other"?!["queensW","pawnsW"].includes(actor.piece):actor.piece===this.filter);
  });}
  setFilter(filter) {
    if(!["all","queensW","pawnsW","other","excluded"].includes(filter))throw new Error("Unknown White piece filter.");
    this.filter=filter;const visible=this.visibleActors;
    if(!visible.includes(this.selected))this.selected=visible[0]??null;
  }
  selectActor(index) {
    if(!Number.isInteger(index) || !this.actors[index])return false;
    this.selected=index;if(!this.visibleActors.includes(index))this.filter="all";return true;
  }
  cycle(delta) {
    const visible=this.visibleActors;if(!visible.length)return false;
    const at=visible.indexOf(this.selected);return this.selectActor(visible[(at+delta+visible.length)%visible.length]);
  }
  setMode(mode){if(!["exposed","current","support","potential"].includes(mode))throw new Error("Unknown guard display mode.");this.mode=mode;}
  setExposure(analysis){this.exposure=analysis;this.coverageCache.clear();this.guardianCache.clear();}
  inspect(at,{pick=this.pick}={}) {
    if(!Array.isArray(at)||at.length!==2||!at.every(Number.isSafeInteger))return false;
    const index=this.actorAt.get(key(at));
    this.target=[...at];
    if(pick==="piece" && index!==undefined)this.selectActor(index);
    return true;
  }
  squares(index=this.selected,mode=this.mode) {
    if(index===null)return [];
    const cacheKey=`${index}/${mode}`;
    if(!this.coverageCache.has(cacheKey)) {
      if(this.coverageCache.size>=128)this.coverageCache.delete(this.coverageCache.keys().next().value);
      const actor=this.actors[index];
      if(mode==="exposed")this.coverageCache.set(cacheKey,[...(this.exposure?.defendedByPiece.get(key(actor.origin))??[])].map(at=>at.split(",").map(Number)));
      else if(mode==="support"&&actor?.enabled&&/^(queens|rooks|bishops)W$/.test(actor.piece)) {
        const squares=[],directions=actor.piece==="rooksW"?rays.slice(0,4):actor.piece==="bishopsW"?rays.slice(4):rays;
        for(const [dx,dy]of directions)for(let step=1;;step++) {
          const at=[actor.origin[0]+dx*step,actor.origin[1]+dy*step];if(!inside(at,this.policy.bounds))break;
          squares.push(at);if(this.board.get(key(at))?.endsWith("B"))break;
        }
        this.coverageCache.set(cacheKey,squares);
      } else this.coverageCache.set(cacheKey,whiteGuardianSquares(this.policy,index,{board:mode==="potential"?null:this.board}));
    }
    return this.coverageCache.get(cacheKey);
  }
  guardianDetails(at=this.target,mode=this.mode) {
    if(!at)return [];
    if(mode==="exposed"){
      const record=this.exposure?.defenses.get(key(at));
      if(record?.classification==="unsafe"||record?.unsafeInOriginalPosition)return [];
      return (record?.defenders??[]).map((defender,index)=>({actorIndex:this.actorAt.get(key(defender.from)),blockers:[],direct:index===0,defenseIndex:index+1,...defender}));
    }
    const cacheKey=`${key(at)}/${mode}`;
    if(!this.guardianCache.has(cacheKey)) {
      if(this.guardianCache.size>=64)this.guardianCache.delete(this.guardianCache.keys().next().value);
      const candidates=whiteCaptureCandidates(this.policy,at,{board:mode==="current"?this.board:null}),details=[];
      for(const actorIndex of candidates) {
        const actor=this.actors[actorIndex],blockers=[];
        if(/^(queens|rooks|bishops)W$/.test(actor.piece)) {
          const [ox,oy]=actor.origin,dx=Math.sign(at[0]-ox),dy=Math.sign(at[1]-oy),distance=Math.max(Math.abs(at[0]-ox),Math.abs(at[1]-oy));
          for(const [x,y,piece]of this.pieceEntries) {
            const n=dx?(x-ox)*dx:(y-oy)*dy;
            if(n>0&&n<distance&&x-ox===n*dx&&y-oy===n*dy)blockers.push({at:[x,y],piece,distance:n});
          }
          blockers.sort((a,b)=>a.distance-b.distance);
        }
        if(mode==="support"&&blockers.some(item=>item.piece.endsWith("B")))continue;
        details.push({actorIndex,blockers,direct:blockers.length===0});
      }
      this.guardianCache.set(cacheKey,details);
    }
    return this.guardianCache.get(cacheKey);
  }
  get guardians(){return this.guardianDetails().map(item=>item.actorIndex);}
  get guardedPieces() {
    const actor=this.actor;if(!actor)return [];
    const current=new Set(this.squares(this.selected,"current").map(key)),support=new Set(this.squares(this.selected,"support").map(key));
    return this.pieceEntries.filter(([x,y,piece])=>piece.endsWith("W")&&support.has(`${x},${y}`))
      .map(([x,y,piece])=>({at:[x,y],piece,direct:current.has(`${x},${y}`)}))
      .sort((a,b)=>Number(b.direct)-Number(a.direct)||a.at[1]-b.at[1]||a.at[0]-b.at[0]);
  }
  get targetOccupant(){return this.target?this.board.get(key(this.target))??null:null;}
}
