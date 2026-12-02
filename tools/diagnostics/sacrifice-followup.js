import assert from "node:assert/strict";
import {findWhiteKingCapture,originalKingSquares,trackedKingSquare} from "../../src/chess/king-squares.js";
import {gameMachineSnapshot,registerGuidesFor} from "../../src/playback/abstract-machine.js";
import {clockPawnPosition} from "../../src/playback/machine-line.js";

const describe=({from,to,piece,captured})=>({from,to,piece,captured:captured??null});

export async function sacrificeChoices(game,entry,sacrifice,{node=entry.preview.nodes[1],lastPawn=null,kings=null,enclosed=false}={}) {
  const found=new Map(),add=(from,to,piece,kind,id)=>found.set(JSON.stringify([from,to]),{from,to,piece,kind,id});
  const targets=[sacrifice.from,sacrifice.to,entry.move.from];
  if(lastPawn)targets.push([lastPawn[0],lastPawn[1]+1]);
  for(const [x,y] of targets)for(const d of [-1,0,1]) {
    const from=[x+d,y-1];
    if(await game.pieceAt(...from)!=="pawnsW")continue;
    for(const dx of [-1,0,1])add(from,[from[0]+dx,y],"pawnsW","local");
  }
  for(const id of node.children) {
    const m=entry.preview.nodes[id].move;
    if(m.piece?.endsWith("W"))add(entry.context.world(m.from),entry.context.world(m.to),m.piece,"signed",id);
  }
  if(node.handoff)add(entry.context.world(node.handoff.from),entry.context.world(node.handoff.to),"pawnsW","handoff");
  const clock=clockPawnPosition(game.store.manifest,game.history);
  if(clock)add(clock,[clock[0],clock[1]+1],"pawnsW","clock");
  for(const start of kings??await originalKingSquares(game.store,"W")) {
    const from=trackedKingSquare(start,"kingsW",game.history);
    if(from)for(const dy of [-1,1]) {
      const to=[from[0],from[1]+dy];
      if(!enclosed || Math.abs(to[1]-start[1])<=1)add(from,to,"kingsW","king");
    }
  }
  const legal=[];
  for(const move of found.values()) {
    const target=await game.pieceAt(...move.to);
    if(!target?.endsWith("W") && await game.pieceAt(...move.from)===move.piece
      && await game.validatePattern(move.piece,move.from,move.to,target))legal.push(move);
  }
  return legal;
}

// Independently identify a Small BLACK stop at X. S values are obtained
// by projecting R1 horizontally; its zero-value rank and direction survive.
function waitPosition(game) {
  const {manifest}=game.store,snapshot=gameMachineSnapshot(game),r1=snapshot.positions[1];
  if(!r1)return {r1:null};
  const ray=manifest.registerRays.S?.find(s=>s[0]===r1[0] && s[1]===r1[1]);
  if(!ray)return {r1};
  const {base,ray:home,spacing}=registerGuidesFor(manifest)[0];
  const offset=(BigInt(r1[1])-BigInt(base[1]))*BigInt(home[3]);
  return {r1,onX:true,projectedSOffset:String(offset),valueWidth:spacing};
}

export async function followSacrifice(game,playback,opponent,sacrifice,{deadline=false}={}) {
  const length=game.history.length,initial=game.snapshot(),firstEntry=opponent.certificates.at(-1);
  const kings=await originalKingSquares(game.store,"W");
  const first=await sacrificeChoices(game,firstEntry,sacrifice,{kings,enclosed:true});
  const result={ply:length-2,sacrifice:describe(sacrifice),capture:describe(firstEntry.move),lines:[]};
  const plans=first.map(move=>({move,limit:10,policy:"mixed"}));
  const king=first.find(move=>move.kind==="king");
  if(deadline && king)plans.push({move:king,limit:52,policy:"king shuttles"});
  for(const {move,limit,policy} of plans) {
    const line={policy,rounds:[]};
    let entry=firstEntry,node=entry.preview.nodes[1],choice=move,lastPawn=null;
    for(let i=0;i<limit && choice;i++) {
      const row={kind:choice.kind,white:describe(choice),clockBefore:game.halfmoves};
      const played=await game.move(choice.from,choice.to);
      assert.ok(played.ok,played.message);
      row.white=describe(game.history.at(-1));line.rounds.push(row);
      if(choice.kind==="signed")node=entry.preview.nodes[choice.id];
      if(["signed","handoff","local"].includes(choice.kind) && choice.piece==="pawnsW")lastPawn=choice.to;
      if(game.outcome){line.end=game.outcome.reason;break;}
      let response=await opponent.propose(game,playback);
      if(response.blackInput)response=await opponent.resolveInput(game,response,{value:"7",squareOffset:17});
      row.reason=response.reason;
      if(!response.ok){line.end="manual";row.waitPosition=waitPosition(game);break;}
      const reply=await opponent.play(game,response);
      assert.ok(reply.ok,reply.message);row.black=describe(game.history.at(-1));row.clockAfter=game.halfmoves;
      if(game.outcome){line.end=game.outcome.reason;break;}
      const win=await findWhiteKingCapture(game);
      if(win){line.end="White king capture available";row.whiteWin=describe(win);break;}
      if(response.startCertificate) {
        entry=opponent.certificates.at(-1);node=entry.preview.nodes[1];
      }else if(response.certificate && response.node!==undefined)node=response.certificate.preview.nodes[response.node];
      const options=await sacrificeChoices(game,entry,sacrifice,{node,lastPawn,kings,enclosed:true});
      // Repeated king moves can bring the actual fifty-move counter to 100.
      // In the mixed schedules interrupt local play twice, then return to
      // signed responses or the previously freed pawn on the current board.
      const priorities=policy==="king shuttles"?["king"]:
        i%4===0 ? ["king","clock","signed","handoff","local"] :
        i%4===1 ? ["clock","king","signed","handoff","local"] :
        ["signed","handoff","local","king","clock"];
      choice=priorities.map(kind=>options.find(m=>m.kind===kind)).find(Boolean);
    }
    line.end??=choice?"bound":"no selected White move";result.lines.push(line);
    while(game.history.length>length)assert.ok(game.undo());
    assert.deepEqual(game.snapshot(),initial,"Undo changed the starting position");
  }
  return result;
}
