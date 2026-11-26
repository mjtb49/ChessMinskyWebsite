import {boardMove,finiteMoves,withPawnWallContinuations} from "../../chess/finite-review-board.js";
import {guardedMoves} from "./external-review-guards.js";

export function previewMoveLabel(move) {
  if(move.externalGuard) return `Black: off-screen register queen captures on (${move.to}) along ${move.externalGuard} (conditional guard)`;
  if (move.kind==="wait") return move.action==="close-next-lock"
    ? "Black: close the next external bishop lock (assumed)"
    : "Black: wait with the king (external, assumed)";
  const side=move.piece.endsWith("W")?"White":"Black";
  const kind=move.piece.slice(0,-1).replace(/s$/,"");
  return `${side} ${kind}: (${move.from}) → (${move.to})${move.captured?" · capture":""}`;
}

// Read-only diagram playback, deliberately separate from SparseGame and saved
// authoring trees. Symbolic external waits change the turn, never the board.
export class CapturePreview {
  constructor(pieces,bounds,queen,target,capture,{victim="queensW"}={}) {
    if (!capture.safe) throw new Error(capture.chain?.reason ?? "No automatic refutation found for this capturer.");
    this.bounds=bounds;
    this.ignoredBlackPawns=new Set(capture.ignoredBlackPawns??[]);
    this.pawnWallContinuations=capture.chain?.pawnWallContinuations ?? [];
    this.start=new Map(pieces.map(([x,y,p])=>[`${x},${y}`,p]));
    this.externalGuards=capture.externalGuards??[];
    for(const guard of this.externalGuards) this.start.set(guard.from.join(),"queensB");
    if(victim==="queensW") {
      if (this.start.get(queen.join())!=="queensW") throw new Error("No state queen to preview.");
      if (target.join()!==queen.join() && this.start.get(target.join())?.endsWith("W")) throw new Error("The sacrifice square contains a White piece.");
      this.start.delete(queen.join()); this.start.set(target.join(),"queensW");
    } else if(victim!=="pawnsW" || this.start.get(target.join())!==victim) throw new Error("No incoming pipe pawn to preview.");
    this.nodes=[{id:0,parent:null,children:[],move:null,text:`${victim==="queensW"?"Hypothetical queen sacrifice":"Incoming pipe pawn"} at (${target}). No game move or review is saved.`}];
    const add=(parent,move)=>{
      if(this.nodes.length>=4098) throw new Error("Preview is too large.");
      const id=this.nodes.length;
      this.nodes.push({id,parent,move,children:[],text:previewMoveLabel(move)});
      this.nodes[parent].children.push(id); return id;
    };
    this.nodes[0].text+=this.externalGuards.map(g=>` ${g.assumption}`).join("");
    if(this.ignoredBlackPawns.size)this.nodes[0].text+=" Review abstraction: pink-ringed Black pawns cannot move or shield Black from White, but still block Black rays. White's illustrated options may be more permissive than ordinary board moves.";
    const root=add(0,{from:capture.from,to:target,piece:this.start.get(capture.from.join()),captured:victim,...(capture.externalGuard?{externalGuard:capture.externalGuard}:{})});
    const append=(certificate,parent)=>{
      for(const move of certificate.moves) parent=add(parent,move);
      if(certificate.branches?.length) for(const branch of certificate.branches) append(branch,parent);
      else {
        if(certificate.handoff) this.nodes[parent].handoff=structuredClone(certificate.handoff);
        const endpoint=certificate.handoff?.obligation ?? certificate.reason;
        this.nodes[parent].endpoint=endpoint + (this.pawnWallContinuations.length && !endpoint.includes("intact continuing vertical pipe walls")
          ? " · Assumes intact continuing vertical pipe walls at the upper port." : "");
      }
    };
    append(capture.chain ?? {moves:[],reason:"No newly available moves for non-ignorable White pieces; no continuation needed."},root);
    this.goTo(0);
  }
  get current() {return this.nodes[this.node];}
  get choices() {return this.current.children.map(id=>this.nodes[id]);}
  goTo(id) {
    if(!Number.isInteger(id)||!this.nodes[id]) throw new Error("Unknown preview step.");
    const path=[];
    for(let n=id;n!==0;n=this.nodes[n].parent) path.unshift(this.nodes[n]);
    let board=new Map(this.start),turn="B";
    for(const {move} of path) {
      if(move.kind==="wait") {
        if(turn!=="B"||move.color!=="B") throw new Error("Invalid preview waiting turn.");
      } else {
        if(move.piece?.at(-1)!==turn||board.get(move.from.join())!==move.piece
          ||(board.get(move.to.join())??null)!==move.captured
          ||!guardedMoves(move.from,move.piece,withPawnWallContinuations(board,this.pawnWallContinuations),this.bounds,this.externalGuards,this.ignoredBlackPawns).has(move.to.join())) throw new Error("Invalid automatic preview move.");
        board=boardMove(board,move.from,move.to).board;
      }
      turn=turn==="B"?"W":"B";
    }
    this.node=id; this.board=board; this.turn=turn; this.path=path;
  }
  next(id=this.current.children[0]) {
    if(!this.current.children.includes(id)) throw new Error("Choose a continuation from this position.");
    this.goTo(id);
  }
  back() {if(this.current.parent!==null) this.goTo(this.current.parent);}
}
