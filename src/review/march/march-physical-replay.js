import {SparseGame} from "../../chess/game.js";
import {marchDestination} from "../../march/routes/victory-march-destination.js";
import {marchGameResult} from "./march-game-result.js";

const sameSquare=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a[0]===b[0]&&a[1]===b[1];
const sameMove=(a,b)=>a&&b&&sameSquare(a.from,b.from)&&sameSquare(a.to,b.to);
const square=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isSafeInteger);

async function validInterposition(game,move) {
  const {intended,referenceReply}=move.interference;
  if(![intended?.from,intended?.to,referenceReply?.from,referenceReply?.to].every(square)
    || move.captured || await game.pieceAt(...intended.from)!=="queensW")return false;
  const waiting=await game.pieceAt(...referenceReply.from);
  if(!waiting?.endsWith("B") || await game.pieceAt(...referenceReply.to)
    || !await game.validatePattern(waiting,referenceReply.from,referenceReply.to,null))return false;
  const {from,to}=intended, dx=to[0]-from[0],dy=to[1]-from[1];
  const x=move.to[0]-from[0],y=move.to[1]-from[1];
  const distance=Math.max(Math.abs(x),Math.abs(y));
  if(!distance || distance>=Math.max(Math.abs(dx),Math.abs(dy))
    || x!==distance*Math.sign(dx) || y!==distance*Math.sign(dy))return false;
  const target=await game.pieceAt(...to);
  return !target?.endsWith("W") && game.validatePattern("queensW",from,to,target);
}

// Check the saved pieces, captures and clock against the live construction.
// A geometry change should give the reader a precise replay failure.
export async function readMarchReplay(store,data,record,game=new SparseGame(store)) {
  const position=data.positions?.[record.position]??data;
  const moves = [...position.mainline.slice(0,record.prefix),...record.moves];
  const kingless=!marchDestination(store).halts.length;
  const pawnOrigins=new Map();
  const registers=new Set((store.manifest.markers.registerQueens??[]).map(p=>p.join()));
  const movedWhiteQueens=new Map(),simulated=new Set();
  let stateQueen=store.manifest.markers.whiteQueenStart,activated=false,firstLockCapture=null;
  for(const [i,move] of moves.entries()) {
    if(await game.pieceAt(...move.from)!==move.piece || await game.pieceAt(...move.to)!==(move.captured??null))
      throw new Error(`Piece or capture changed at ply ${i+1}.`);
    const challenge=move.interference;
    if(challenge){
      if(move.piece!=="queensB" || !registers.has(move.from.join())
        || !["logic","register","exterior"].includes(challenge.phase)
        || (moves[i+1] || challenge.alternative) && !sameMove(challenge.alternative,moves[i+1]))
        throw new Error(`Register challenge or played White reply differs at ply ${i+1}.`);
      if(challenge.kind==="block"){
        if(!await validInterposition(game,move))throw new Error(`No clear White ray to block at ply ${i+1}.`);
      }else if(challenge.kind!=="capture" || move.captured!=="queensW" ||
        !sameSquare(movedWhiteQueens.get(move.to.join()),challenge.travellerOrigin) ||
        sameSquare(challenge.travellerOrigin,store.manifest.markers.whiteQueenStart))
        throw new Error(`Travelling queen capture differs at ply ${i+1}.`);
    }
    let result;
    if(move.syntheticRegister!==undefined){
      if(!record.synthetic||!activated||simulated.has(move.syntheticRegister))throw Error("Invalid synthetic register capture at ply "+(i+1));
      const {injectRegisterCapture}=await import("./captures/march-capture-branch.js");
      const applied=await injectRegisterCapture(game,move.syntheticRegister);
      if(!sameMove(applied,move))throw Error("The simulated capture differs from this register's position.");
      simulated.add(move.syntheticRegister);result={ok:true};
    }else result=await game.move(move.from,move.to);
    if(!result.ok || move.halfmoveClock!==game.halfmoves)
      throw new Error(`Could not verify ply ${i+1}. ${result.ok?"The halfmove clock differs.":result.message}`);
    if(move.captured==="queensB")registers.delete(move.to.join());
    if(move.piece==="queensB" && registers.delete(move.from.join()))registers.add(move.to.join());
    if(move.captured==="queensW")movedWhiteQueens.delete(move.to.join());
    if(move.piece==="queensW"){
      const origin=movedWhiteQueens.get(move.from.join())??move.from;
      movedWhiteQueens.delete(move.from.join());movedWhiteQueens.set(move.to.join(),origin);
    }
    if(move.piece==="queensW"){
      if(sameSquare(move.from,stateQueen))stateQueen=move.to;else activated=true;
    }else if(move.captured==="queensW" && sameSquare(move.to,stateQueen))stateQueen=null;
    if(kingless) {
      if(move.piece==="pawnsB") {
        const origin=pawnOrigins.get(move.from.join())??move.from;
        pawnOrigins.delete(move.from.join());pawnOrigins.set(move.to.join(),origin);
      }
      if(move.captured==="pawnsB") {
        const origin=pawnOrigins.get(move.to.join())??move.to;
        pawnOrigins.delete(move.to.join());
        if(activated && !firstLockCapture) {
          const [x,y]=origin;
          for(const [,id,dx,dy] of await store.componentsFor({minX:x,maxX:x,minY:y,maxY:y})) {
            const t=store.templates[id];
            if(t.source==="transitions/bishop_lock.txt" && t.pieceMap.get([x-dx,y-dy].join())==="pawnsB"){
              firstLockCapture={ply:i+1,lock:[dx,dy],pawnOrigin:origin,square:move.to};break;
            }
          }
        }
      }
    }
  }
  if (["White captured the king","Black captured the king","Fifty-move draw"].includes(record.outcome)
    && record.outcome!==marchGameResult(game)) throw new Error("The saved result differs from the physical end position.");
  if(record.milestone || firstLockCapture || record.outcome==="Bishop-lock pawn captured"){
    const entry=record.milestone;
    if(!firstLockCapture || !entry || game.outcome || record.outcome!=="Bishop-lock pawn captured"
      || entry.ply!==moves.length || entry.ply!==firstLockCapture.ply
      || !["lock","pawnOrigin","square"].every(k=>sameSquare(entry[k],firstLockCapture[k])))
      throw new Error("The reported milestone must end on the first physical capture of an original bishop-lock pawn after activation.");
  }
  const positions = [...game.history.map(m=>m.before),game.snapshot()];
  const capturedKing=moves.at(-1)?.captured==="kingsB" ? moves.at(-1).to : null;
  return {moves,positions,target:capturedKing??firstLockCapture?.square??null};
}
