import {preparePieceHistory} from "../chess/piece-origins.js";
import {lockedPlaybackMove} from "../chess/game.js";

// A component belongs to the queen on its original square. An arriving queen
// cannot activate her destination, even if she later leaves it again.
const ownerByMove = new WeakMap();
const progressByGame = new WeakMap();
// An editor can change a middle ply (or its Undo board) and retain both
// the release and the last move. Invalidate all derived histories together
// when the activation scan or physical replay discovers such an edit.
const revisions = new WeakMap();
export const marchHistoryRevision=game=>revisions.get(game);
export function invalidateMarchHistory(game){
  revisions.set(game,{});
  progressByGame.delete(game);
}
const sameSquare = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
export const MARCH_CLOCK_RESET_HALFMOVES = 92;

// Avoid cycling a traveller during a quiet sequence. A state queen or
// helper clearing the passage must leave it usable by a *different* queen.
// Follow each live queen back from her current square, even if her path
// crosses another queen's path, until a pawn move or capture changes play.
export function quietQueenVisits(history,since) {
  const paths=new Map(),occupants=new Map();
  for(let i=history.length-1;i>=since;i--){
    const m=history[i];
    if(m.captured||m.piece==="pawnsW"||m.piece==="pawnsB")break;
    if(m.piece!=="queensW")continue;
    const from=m.from.join(),to=m.to.join();
    let path=occupants.get(to);
    if(!path){
      path=new Set();
      paths.set(to,path);
    }
    occupants.delete(to);
    occupants.set(from,path);
    path.add(from);
  }
  return (from,to)=>paths.get(from.join())?.has(to.join())??false;
}

// Only a queen's first physical move can activate her original band. A
// shuffle can leave another queen, or the same returning queen, on this square.
export function unmovedWallQueen(game,part,from,lookup) {
  const square=[from[0]-part[2],from[1]-part[3]].join();
  return game.store.templates[part[1]].pieceMap.get(square)==="queensW" &&
    !sameSquare(from,game.store.manifest.markers?.whiteQueenStart) &&
    !(lookup?.touched && lookup.matches(game.history)?lookup.touched(from):
      game.history.some(m=>sameSquare(m.from,from)||sameSquare(m.to,from)));
}

// Walk back the physical piece, including manually replayed moves without
// annotations. A deployed actor or a replacement has no earlier identity.
export function originalMarchSquare(game, at, piece, end = game.history.length, prefix) {
  const start=prefix&&prefix.end<=end?prefix.end:0;
  for (let i = end - 1; i >= start; i--) {
    const move = game.history[i];
    if (sameSquare(move.to, at)) {
      if (move.piece !== piece || !move.from || move.deploy) return null;
      at = move.from;
    } else if (sameSquare(move.from, at)) return null;
  }
  return start?prefix.lookup.originAt(at,piece):at;
}

// Several travellers and captured local actors can require their identity
// at different post-release plies. Validate the common prefix once within
// this reconstruction and walk only the short individual suffixes.
export function marchOriginLookup(game,start){
  let prefix;
  return (at,piece,end)=>{
    if(prefix===undefined){
      const lookup=preparePieceHistory(game.history,start);
      prefix=lookup?{end:start,lookup}:null;
    }
    return originalMarchSquare(game,at,piece,end,prefix);
  };
}

async function originalOwner(store, move) {
  const [x, y] = move.from;
  const cached = ownerByMove.get(move);
  if (cached?.store === store && cached.x===x && cached.y===y) return cached.part;
  const parts = await store.componentsFor({minX:x, maxX:x, minY:y, maxY:y});
  const part = parts.find(([, template, dx, dy]) =>
    store.templates[template].pieceMap.get(`${x-dx},${y-dy}`) === "queensW");
  ownerByMove.set(move, {store, part, x, y});
  return part;
}

// The last move can survive a correction to an earlier departure. Compare
// the suffix after the indexed state-queen path. Locked moves need only an
// identity check. Editable moves need their original physical fields too.
function sameProgress(saved,history,first,queen){
  if(!saved||saved.first!==first||!sameSquare(saved.queen,queen)||saved.length>history.length)return false;
  for(let i=first;i<saved.length;i++){
    const old=saved.steps[i-first],move=history[i];
    if(old===move)continue;
    if(old.move!==move||!move||old.piece!==move.piece||old.captured!==move.captured||
       !sameSquare(old.from,move.from)||!sameSquare(old.to,move.to))return false;
  }
  return true;
}

export async function victoryMarchState(game, isCurrent = () => true, lookup) {
  const stateOrigin = game.store.manifest.markers?.whiteQueenStart;
  if (!stateOrigin) return null;
  if(!lookup?.matches(game.history))lookup=preparePieceHistory(game.history);
  const quiet=lookup?.quietPrefix?.(stateOrigin);
  const first=quiet?.length??0,queen=quiet?.queen??stateOrigin;
  const saved=progressByGame.get(game);
  const previous=sameProgress(saved,game.history,first,queen)?saved:null;
  if(saved?.activations.length&&!previous)invalidateMarchHistory(game);
  const moved=new Set(previous?.moved??[queen.join()]);
  const activated=new Map(previous?.activated), activations=[...(previous?.activations??[])];
  let unowned=previous?.unowned??false;
  const end=game.history.length, last=game.history[end-1];
  const steps=previous?.steps??[];
  for (let ply=previous?.length??first; ply<end; ply++) {
    const move=game.history[ply];
    if (!move || !isCurrent()) return null;
    steps[ply-first]=lockedPlaybackMove(move)??{move,piece:move.piece,captured:move.captured,
      from:move.from?.slice(),to:move.to?.slice()};
    if(move.captured!=="queensW"&&move.piece!=="queensW")continue;
    const to = move.to?.join();
    if (move.captured === "queensW") moved.delete(to);
    if (move.piece !== "queensW" || !move.from) continue;
    if (!moved.delete(move.from.join())) {
      const part = await originalOwner(game.store, move);
      if (!isCurrent()) return null;
      if (!part) unowned = true;
      else {
        const {marchWallSector,marchReentryTarget,returnedClockGate}=await import("./routes/victory-march-route.js");
        const template=game.store.templates[part[1]], placement=part.slice(1,4).join();
        const sector=marchWallSector(template,[move.from[0]-part[2],move.from[1]-part[3]]);
        const id=`${placement}/${sector}`, latest=activations.at(-1), earlier=activated.get(id);
        let reentry=false;
        if(earlier){
          // A compulsory capture in another wall can interrupt a handoff.
          // Read the physical clearance since this band last activated,
          // including a pawn or rook that moved before the interruption.
          reentry=marchReentryTarget(template,part,move,game.history,earlier.ply+1,ply);
          if(!reentry && latest.part.slice(1,4).join()!==placement && template.source.startsWith("transitions/fifty_move_rule_gate") && !move.captured &&
              marchWallSector(template,[move.to[0]-part[2],move.to[1]-part[3]])===sector){
            reentry=returnedClockGate(game.store,latest,earlier,game.history,ply)!==null;
          }
        }
        if (!earlier || reentry) {
          const activation={part, ply, origin:[...move.from], sector};
          activated.set(id,activation);
          activations.push(activation);
        }
      }
    }
    moved.add(to);
  }
  if (!isCurrent() || game.history.length!==end || game.history[end-1]!==last) return null;
  progressByGame.set(game,{length:end,first,queen:[...queen],steps,moved,activated,activations,unowned});
  const latest = activations.at(-1);
  if (latest) return {...latest, activations};
  // Edited positions can contain queens with no original component. They
  // cannot acquire ownership by entering a construction wall.
  return unowned ? {part:null, activations} : null;
}
