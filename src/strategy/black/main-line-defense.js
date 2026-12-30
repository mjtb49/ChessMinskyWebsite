import {gameMachineSnapshot,gameMachineSnapshotAt} from "../../playback/abstract-machine.js";
import {instructionRegisterRay,registerDestination} from "../../playback/inc-line.js";
import {queenLineKey,sameDiagonal} from "../../chess/board-geometry.js";
import {lockedPlaybackMove} from "../../chess/game.js";
export {leakSquares} from "../../chess/overview-placements.js";

const same=(a,b)=>a && b && a[0]===b[0] && a[1]===b[1];
const aligned=(a,b)=>a && b && !same(a,b) && (a[0]===b[0] || a[1]===b[1] || sameDiagonal(a,b));
const diagonal=(a,b)=>a && b && !same(a,b) && sameDiagonal(a,b);
const cache=new WeakMap();
const bishopPairings=new WeakMap();
const visitBranches=new WeakMap();
const lineResponses=new WeakMap();

function responseEdges(line) {
  let edges=lineResponses.get(line);
  if(edges)return edges;
  edges=[];
  for(const node of Object.values(line.nodes))for(const white of node.edges) {
    if(white.actor!=="stateQueen" || typeof white.to!=="string")continue;
    for(const edge of line.nodes[white.next]?.edges??[]) {
      const actor=line.actors[edge.actor];
      if(actor?.piece==="bishopsB" || actor?.piece==="queensB")edges.push({cue:white.to,edge,actor});
    }
  }
  lineResponses.set(line,edges);
  return edges;
}

// This is an index of authored responses, not a legal-move generator. In
// particular, no destinations are taken from the review's bishop arrangements.
function* defenseInstances(playback) {
  function* instances() {
    yield playback.active?.instance;
    for (const map of [playback.instructions, playback.parts, playback.routes])
      for (const group of map?.values() ?? []) yield* group;
  }
  const visited = new Set();
  for(const instance of instances()) {
    if (!instance || visited.has(instance)) continue;
    visited.add(instance);
    if(instance.binding?.id?.startsWith("fifty-"))continue; // explicit reactive clock rules
    yield instance;
  }
}

function* bindResponses(instance,edges,seen,bound) {
  const {line}=instance,squares=new Map();
  const square=name=>{
    if(!squares.has(name))squares.set(name,instance.square(name));
    return squares.get(name);
  };
  const scope=JSON.stringify([line.registerIndex,instance.state?.[0],line.branch]);
  for(const response of edges) {
    let entry=bound?.get(response);
    if(!entry) {
      const {edge,actor}=response,cue=square(response.cue);
      const start=actor.start ? square(actor.start) : null;
      const to=typeof edge.to==="string" ? square(edge.to) : null;
      const signature=`${scope}:${cue}:${start}:${to??JSON.stringify(edge.to)}`;
      entry={signature,rule:{instance,edge,actor,cue,start,to}};
      bound?.set(response,entry);
    }
    if(!seen.has(entry.signature)) {seen.add(entry.signature);yield entry.rule;}
  }
}

function* authoredDefenseRules(playback) {
  const seen=new Set();
  for(const instance of defenseInstances(playback))
    yield* bindResponses(instance,responseEdges(instance.line),seen);
}

export function mainLineDefenseRules(playback) {
  if(!playback)return [];
  if(!cache.has(playback))cache.set(playback,Array.from(authoredDefenseRules(playback)));
  return cache.get(playback);
}

// MachinePlayback instances are translations of shared instruction and
// component lines. A large machine can have tens of thousands of bishop
// responses, but only a few of their placements can matter on one turn.
// Keep the full ordered list for reviews, arbitrary bindings and small boards.
const liveIndexes=new WeakMap(),localLayouts=new WeakMap();
const localRange=p=>p?.length===2 && p.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<2**50);

function localLayout(line) {
  if(localLayouts.has(line))return localLayouts.get(line);
  const starts=new Set(),plus=new Set(),minus=new Set(),bishops=[],registers=[];
  for(const response of responseEdges(line)){
    const {actor,edge}=response;
    if(actor.piece==="queensB"){
      if(actor.start)return null; // Only external register actors have disjoint signatures.
      registers.push(response);
      continue;
    }
    const from=line.squares?.[actor.start],to=line.squares?.[edge.to];
    if(!localRange(from)||!localRange(to))return null;
    starts.add(from);
    plus.add(to[0]+to[1]);
    minus.add(to[0]-to[1]);
    bishops.push(response);
  }
  const layout={starts,plus,minus,bishops,registers};
  localLayouts.set(line,layout);
  return layout;
}

class PlaybackDefenses {
  registers=[];
  starts=new Map();
  sums=new Map();
  differences=new Map();
  placements=[];
  pawnTargets=new Set();

  *build(playback){
    const seen=new Set();
    for(const instance of defenseInstances(playback)){
      const layout=localLayout(instance.line);
      if(!layout||!localRange(instance.origin))return mainLineDefenseRules(playback);
      const {registers,bishops,starts}=layout;
      if(registers.length)for(const rule of bindResponses(instance,registers,seen)){
        this.registers.push(rule);
        indexRule(this.registerIndex??=emptyDefenseIndex(),rule,this.registers.length-1);
      }
      const pawn=instance.defenseTargets?.registerPawn;
      if(pawn&&(registers.length||bishops.length))this.pawnTargets.add(pawn.join());
      if(bishops.length){
        const [x,y]=instance.origin;
        const order=this.placements.length;
        this.placements.push({instance,layout});
        for(const [a,b] of starts)addIndex(this.starts,(x+a)+","+(y+b),order);
        for(const sum of layout.plus)addIndex(this.sums,x+y+sum,order);
        for(const diff of layout.minus)addIndex(this.differences,x-y+diff,order);
      }
      yield;
    }
    if(this.registerIndex)defenseIndexes.set(this.registers,this.registerIndex);
    return this;
  }

  // Matching a diagonal or a start is only a filter. The original cue,
  // actor, target and actual physical defense are checked by the same
  // code as for the full list. Deduplicate in original traversal order.
  select(rows,accept) {
    const seen=new Set(),matches=[];
    for(const row of rows)
      for(const rule of bindResponses(row.instance,row.layout.bishops,seen,row.bound??=new Map()))
        if(accept(rule))matches.push(rule);
    return matches;
  }
  from(squares) {
    const rows=inOrder(this.placements,Array.from(squares,square=>this.starts.get(square)));
    return this.select(rows,r=>squares.has(r.start.join()));
  }
  forTargets(targets) {
    // Outside the exact translated range use the full geometric comparison.
    const rows=targets.every(localRange)?inOrder(this.placements,targets.flatMap(([x,y])=>
      [this.sums.get(x+y),this.differences.get(x-y)])):this.placements;
    return this.select(rows,r=>targets.some(p=>same(r.to,p)||sameDiagonal(r.to,p)));
  }
}

function useLayouts(playback){
  return playback?.machine && playback.states?.size>=64 && !cache.has(playback);
}
export function liveDefenseRules(playback){
  if(liveIndexes.has(playback))return liveIndexes.get(playback);
  if(!useLayouts(playback))return mainLineDefenseRules(playback);
  const steps=new PlaybackDefenses().build(playback);
  let step;
  do step=steps.next();while(!step.done);
  liveIndexes.set(playback,step.value);
  return step.value;
}
export async function prepareLiveDefenseRules(playback,yieldControl,isCurrent){
  if(!isCurrent())return null;
  if(liveIndexes.has(playback))return liveIndexes.get(playback);
  if(!useLayouts(playback))return prepareMainLineDefenseRules(playback,yieldControl,isCurrent);
  const steps=new PlaybackDefenses().build(playback);
  let nextYield=0;
  while(true){
    const step=steps.next();
    if(step.done){
      if(!isCurrent())return null;
      liveIndexes.set(playback,step.value);
      return step.value;
    }
    if(performance.now()<nextYield)continue;
    await yieldControl();
    if(!isCurrent())return null;
    if(liveIndexes.has(playback))return liveIndexes.get(playback);
    nextYield=performance.now()+12;
  }
}

export async function prepareMainLineDefenseRules(playback,yieldControl,isCurrent) {
  if(!isCurrent())return null;
  if(!playback||cache.has(playback))return mainLineDefenseRules(playback);
  const rules=[];
  let nextYield=0,geometry;
  for(const rule of authoredDefenseRules(playback)) {
    rules.push(rule);
    if(rules.length===minimumIndexedRules)geometry=defenseIndex(rules);
    else if(geometry)indexRule(geometry,rule,rules.length-1);
    if(performance.now()<nextYield)continue;
    await yieldControl();
    if(!isCurrent())return null;
    if(cache.has(playback))return cache.get(playback);
    nextYield=performance.now()+12;
  }
  if(!isCurrent())return null;
  cache.set(playback,rules);
  return rules;
}

// Check whole blocks of recorded moves by reference, including on a
// hypothetical fork. Never reuse a replaced slot or an editable move.
// The partial block is short and is always played through by each caller.
const defenseBlocks=new WeakMap(),recentPrefixes=new WeakMap(),blockSize=1024;
const square=at=>at[0]+","+at[1];
function fixedBlock(history,start){
  const last=history[start+blockSize-1];
  if(!lockedPlaybackMove(last))return null;
  let saved=defenseBlocks.get(last);
  if(saved){
    let i=0;
    // Compare the move references directly. Object.is avoids inspecting
    // each frozen object during long playback scans in Chromium.
    while(i<blockSize&&Object.is(history[start+i],saved.moves[i]))i++;
    if(i===blockSize)return saved;
  }
  const moves=history.slice(start,start+blockSize);
  if(!moves.every(lockedPlaybackMove))return null;
  const departures=new Set();
  for(const move of moves)if(move.piece==="bishopsB")departures.add(square(move.from));
  saved={moves,departures};
  defenseBlocks.set(last,saved);
  return saved;
}

// Compose moves backwards so that a capture followed by a replacement
// never transfers the original piece's identity. A reviewed pawn origin
// is lost on *any* landing there (trackWhitePawns), a bishop on capture.
function destinations(block,piece){
  if(block[piece])return block[piece];
  const result=new Map(),pawn=piece==="pawnsW";
  for(let i=blockSize-1;i>=0;i--){
    const move=block.moves[i];
    if(!pawn&&!move.captured&&move.piece!==piece)continue;
    const to=square(move.to),destination=result.has(to)?result.get(to):move.to;
    if(pawn||move.captured)result.set(to,null);
    if(move.piece===piece)result.set(square(move.from),destination);
  }
  return block[piece]=result;
}

export function defenseHistory(history,knownOnly=false){
  if(history.length<blockSize||!Array.isArray(history)||knownOnly&&!recentPrefixes.has(history[0]))return null;
  const blocks=[];
  let end=0;
  while(end+blockSize<=history.length){
    const block=fixedBlock(history,end);
    if(!block)break;
    blocks.push(block);end+=blockSize;
  }
  if(!end)return null;
  // Share the composed result only after fixedBlock checked each slot.
  // Keep one prefix per root, including across speculative copies.
  const prior=recentPrefixes.get(history[0]);
  if(prior?.blocks.length===blocks.length&&blocks.every((block,i)=>block===prior.blocks[i]))return prior.index;
  const starts=new Set(),positions=new Map();
  for(const block of blocks)for(const start of block.departures)starts.add(start);
  const index={end,
    position(at,piece){
      if(!at)return null;
      // A review can ask about the same original pawns on many branches.
      // Cache only results of the verified blocks. An untouched actor must
      // retain the caller's own coordinates, never a previous query array.
      const id=piece+":"+square(at);
      if(positions.has(id)){
        const cached=positions.get(id);
        return cached===undefined?at:cached;
      }
      let landing,key=square(at);
      for(const block of blocks){
        const map=destinations(block,piece);
        if(!map.has(key))continue;
        landing=map.get(key);
        if(!landing)break;
        key=square(landing);
      }
      if(positions.size>=4096)positions.clear();
      positions.set(id,landing);
      return landing===undefined?at:landing;
    },
    departures(dynamic,result){
      for(const start of starts)if(!dynamic.has(start))result.add(start);
    },
  };
  recentPrefixes.set(history[0],{blocks,index});
  return index;
}

export function trackedActor(rule,game,snapshot=null,checked) {
  if(rule.actor.piece==="queensB")return (snapshot??gameMachineSnapshot(game)).positions[rule.instance.line.registerIndex+1]??null;
  const prefix=rule.actor.piece==="bishopsB"&&(checked===undefined?defenseHistory(game.history):checked);
  let at=prefix?prefix.position(rule.start,rule.actor.piece):rule.start;
  for(let i=prefix?.end??0;at&&i<game.history.length;i++) {
    const move=game.history[i];
    if(same(move.from,at) && move.piece===rule.actor.piece)at=move.to;
    else if(same(move.to,at) && move.captured)at=null;
  }
  return at;
}

// The paused playback has no chapter for a later JZDEC visit. Its register
// can reach zero before the nonzero branch's final gates. Recover the value
// when the tracked state queen crossed the entry file at the top of its cap.
// Her landing at the first marked square can be a later move from the side.
function branchAfterDeviation(playback,game,snapshot) {
  const start=playback?.paused?playback.deviation?.index:null;
  if(!Number.isInteger(start)||!game.history[start])return null;
  const instance=playback.instructions?.get(snapshot.stateIndex)?.find(p=>p.line.branch);
  if(!instance)return null;
  const cap=game.store.templates?.[instance.component?.[1]];
  if(!cap)return null;
  const file=instance.square(instance.line.firstSquare)[0],top=instance.component[3]+cap.height-1;
  const deviation=game.history[start];
  let queen=snapshot.positions[0],branch=null;
  for(let i=game.history.length-1;queen&&i>=start;i--){
    const move=game.history[i];
    // A live decision and its one-ply safety probes share the actual prefix.
    // Undo and replay create different move identities at the fork.
    const known=visitBranches.get(move);
    if(known?.instance===instance&&known.deviation===deviation){branch=known.branch;break;}
    if(move.piece!=="queensW"||!same(move.to,queen))continue;
    const [x,y]=move.from;
    if(y>top&&queen[1]<=top&&x+Math.sign(queen[0]-x)*(y-top)===file){
      const value=gameMachineSnapshotAt(game,i).registers[instance.line.registerIndex];
      if(Number.isSafeInteger(value))branch=value===0?"zero":"nonzero";
      break;
    }
    queen=move.from;
  }
  visitBranches.set(game.history.at(-1),{instance,deviation,branch});
  return branch;
}

export function applicableDefenseRules(playback,game,rules=mainLineDefenseRules(playback)) {
  if(!rules.some(rule=>rule.instance.line.branch))return rules;
  const snapshot=gameMachineSnapshot(game),branches=new Map();
  for(const chapter of playback?.chapters??[]) {
    const instance=chapter.playback.instance;
    if(instance.line.branch)branches.set(instance.state[0],instance.line.branch);
  }
  const branch=branchAfterDeviation(playback,game,snapshot);
  if(branch)branches.set(snapshot.stateIndex,branch);
  return rules.filter(rule=>!rule.instance.line.branch || rule.instance.line.branch===
    (branches.get(rule.instance.state[0])??(snapshot.registers[rule.instance.line.registerIndex]===0?"zero":"nonzero")));
}

export function registerDefenseDestination(rule,from) {
  if(rule.to)return rule.to;
  if(rule.edge.to?.input)return null; // never invent a BLACK input
  if(rule.edge.to?.ray) {
    try {return registerDestination(rule.instance,from,rule.edge.to.ray,rule.edge.to.horizontal);}
    catch {return null;}
  }
  return null;
}

function guardingRay(rule) {
  return instructionRegisterRay(rule.instance,rule.edge.to?.ray);
}

function onRay(point,ray) {
  if(!ray)return false;
  const t=ray[2]?(point[0]-ray[0])/ray[2]:(point[1]-ray[1])/ray[3];
  return Number.isSafeInteger(t) && t>=0 && point.every((v,i)=>v===ray[i]+t*ray[i+2]);
}

// Bind targets once in the immutable construction, not in the changing live
// component. The authored cue identifies a pairing; White need not be on that
// cue, and later pieces on its sight line do not erase the pairing. Only the
// designated defender's actual path matters when applying it. Capture-tree
// approval remains a separate, stricter check in MachineStrategy.
export async function bishopThreatRules(game,rules,queen,targets,{identify=false}={}) {
  const result=[];
  if(!targets.length)return result;
  let index=bishopPairings.get(game.store);
  if(!index){index=new WeakMap();bishopPairings.set(game.store,index);}
  for(const rule of rules) {
    if(rule.actor.piece!=="bishopsB" || !rule.to)continue;
    const matching=targets.filter(p=>aligned(rule.cue,p) && diagonal(rule.to,p));
    if(!matching.length)continue;
    const from=identify?rule.start:trackedActor(rule,game);if(!from)continue;
    let pairs=index.get(rule);if(!pairs){pairs=new Map();index.set(rule,pairs);}
    for(const target of matching) {
      const key=target.join();
      if(!pairs.has(key)) {
        const removed=new Set([game.store.manifest.markers.whiteQueenStart,rule.start].filter(Boolean).map(p=>p.join()));
        pairs.set(key,!await game.store.firstOccupiedOnSegment(rule.cue,target,removed)
          && !await game.store.firstOccupiedOnSegment(rule.to,target,removed));
      }
      if(!pairs.get(key))continue;
      if(!identify) {
        if(await game.pieceAt(...from)!==rule.actor.piece)continue;
        const removed=new Set(game.removed),dynamic=new Map(game.dynamic);
        for(const p of [queen,from])if(p){removed.add(p.join());dynamic.delete(p.join());}
        if(await game.store.firstOccupiedOnSegment(rule.to,target,removed,dynamic))continue;
      }
      result.push({...rule,from,target});
    }
  }
  return result;
}

// A named register response is due at its authored tempo, or when White can
// already reach the leak it protects. This also handles a queen that stopped
// early/late on the same pipe, without scanning any of its repeated quanta.
export function registerDefenseTriggers(rule) {
  const type=rule.edge.to?.ray,critical=rule.instance.defenseTargets?.registerPawn;
  const triggers=[{kind:"queen-on",point:rule.cue}];
  if(critical && (["JA","JB"].includes(type) || rule.edge.to==="X"))
    triggers.push({kind:"attack-pawn",point:critical});
  if(critical && (["JA","JB"].includes(type) || type==="S"))
    triggers.push({kind:"reach-empty",point:rule.instance.square(type==="S"?"4":"jz-lower-1")});
  if(rule.edge.to?.input && rule.instance.line.id==="black-input-traversal")
    triggers.push({kind:"attack-input-queen",point:rule.instance.square("X")});
  if(type)triggers.push({kind:"reachable-leak",ray:type});
  return triggers;
}

// Query original pairings by geometry before consulting the current JZ
// branch or tracing actors. Store ordinal positions to retain authored order
// when several diagonals, cues, leaks or pawn targets select the same rule.
const defenseIndexes=new WeakMap();
const minimumIndexedRules=128;
const addIndex=(map,key,i)=>{
  if(!map.has(key))map.set(key,[]);
  map.get(key).push(i);
};
function axes([x,y]) {
  return [x,y,queenLineKey(x,y,2),queenLineKey(x,y,3)];
}
function emptyDefenseIndex() {
  return {bishops:[new Map(),new Map()],starts:new Map(),cues:new Map(),
    triggers:[new Map(),new Map(),new Map(),new Map()],leaks:new Map(),pawns:new Map()};
}
function defenseIndex(rules) {
  if(defenseIndexes.has(rules))return defenseIndexes.get(rules);
  const index=emptyDefenseIndex();
  for(const [i,rule] of rules.entries())indexRule(index,rule,i);
  defenseIndexes.set(rules,index);
  return index;
}

function indexRule(index,rule,i) {
  if(rule.actor.piece==="bishopsB") {
    if(rule.start)addIndex(index.starts,rule.start.join(),i);
    if(rule.to)axes(rule.to).slice(2).forEach((value,k)=>addIndex(index.bishops[k],value,i));
  }
  if(rule.actor.piece!=="queensB")return;
  const pawn=rule.instance.defenseTargets?.registerPawn;
  if(pawn)addIndex(index.pawns,pawn.join(),i);
  for(const trigger of registerDefenseTriggers(rule)) {
    if(trigger.kind==="queen-on")addIndex(index.cues,trigger.point.join(),i);
    else if(trigger.kind==="reachable-leak")addIndex(index.leaks,rule.instance.state?.[0],i);
    else axes(trigger.point).forEach((value,k)=>addIndex(index.triggers[k],value,i));
  }
}

function inOrder(rules,groups) {
  const indices=new Set();
  for(const group of groups)if(group)for(const index of group)indices.add(index);
  return Array.from(indices).sort((a,b)=>a-b).map(i=>rules[i]);
}

export function bishopRulesForTargets(rules,targets) {
  if(!targets.length)return [];
  if(rules instanceof PlaybackDefenses)return rules.forTargets(targets);
  if(rules.length<minimumIndexedRules)return rules;
  const {bishops}=defenseIndex(rules);
  return inOrder(rules,targets.flatMap(target=>axes(target).slice(2).map((value,k)=>bishops[k].get(value))));
}

export function bishopRulesFrom(rules,squares) {
  if(!squares.size)return [];
  if(rules instanceof PlaybackDefenses)return rules.from(squares);
  if(rules.length<minimumIndexedRules)return rules.filter(rule=>rule.start && squares.has(rule.start.join()));
  const {starts}=defenseIndex(rules);
  return inOrder(rules,Array.from(squares,square=>starts.get(square)));
}

export function registerRulesForPawn(rules,pawn) {
  if(rules instanceof PlaybackDefenses)rules=rules.registers;
  if(rules.length<minimumIndexedRules)return rules.filter(rule=>rule.actor.piece==="queensB" && same(rule.instance.defenseTargets?.registerPawn,pawn));
  return (defenseIndex(rules).pawns.get(pawn.join())??[]).map(i=>rules[i]);
}

// A single open register diagonal can cross thousands of leaks. Ownership
// alone would select every register move in every owning state. Bind the
// leak to the actual named diagonal once, using the same geometry as the
// final physical check below. Cues and direct threats remain independent.
function leakGuards(index,rules,leak) {
  const cache=index.guards??=new WeakMap();
  if(cache.has(leak))return cache.get(leak);
  const guards=[];
  for(const state of leak.part[3]??[])for(const i of index.leaks.get(state)??[]){
    const rule=rules[i],ray=guardingRay(rule);
    if(leakOnRay(leak.point,ray))guards.push({i,ray});
  }
  cache.set(leak,guards);
  return guards;
}

function leakOnRay(point,ray) {
  return ray && (point[0]-ray[0])*ray[3]===(point[1]-ray[1])*ray[2];
}

export function registerRulesForQueen(rules,queen,leaks,game=null) {
  if(rules instanceof PlaybackDefenses)rules=rules.registers;
  if(rules.length<minimumIndexedRules)return rules;
  const index=defenseIndex(rules),groups=[index.cues.get(queen.join())];
  axes(queen).forEach((value,k)=>groups.push(index.triggers[k].get(value)));
  if(game && leaks.length){
    const snapshot=gameMachineSnapshot(game),guards=[];
    for(const leak of leaks)if(aligned(queen,leak.point))for(const {i,ray} of leakGuards(index,rules,leak)){
      const rule=rules[i],from=trackedActor(rule,game,snapshot);
      // Reaching this ray again would be a no-op, so the leak cannot
      // supply a destination. Test the actual register on each turn.
      if(from&&(rule.to||!onRay(from,ray)))guards.push(i);
    }
    groups.push(guards);
  }else for(const leak of leaks)if(aligned(queen,leak.point)){
    for(const state of leak.part[3]??[])groups.push(index.leaks.get(state));
  }
  return inOrder(rules,groups);
}

export async function registerThreatRules(game,rules,queen,leaks) {
  if(!rules.length)return [];
  const result=[],snapshot=gameMachineSnapshot(game);
  // Only a reachable leak owned by a rule's state can trigger that rule.
  const leaksByState=new Map();
  for(const entry of leaks)if(aligned(queen,entry.point))for(const state of entry.part[3]??[]) {
    if(!leaksByState.has(state))leaksByState.set(state,[]);
    leaksByState.get(state).push(entry);
  }
  for(const rule of rules) {
    if(rule.actor.piece!=="queensB")continue;
    const from=trackedActor(rule,game,snapshot);if(!from)continue;
    // The input is a retreat by the queen on X. White can stay on the
    // numbered cue through later clock moves after Black has chosen the value.
    if(rule.edge.to?.input && !same(from,rule.instance.square("X")))continue;
    let required=false,leak=null;
    const type=rule.edge.to?.ray;
    const critical=rule.instance.defenseTargets?.registerPawn;
    for(const trigger of registerDefenseTriggers(rule)) {
      const p=trigger.point;
      if(trigger.kind==="queen-on" && same(queen,p))required=true;
      if(trigger.kind==="attack-pawn" && aligned(queen,p) && await game.pieceAt(...p)==="pawnsB"
        && await game.validatePattern("queensW",queen,p,"pawnsB"))required=true;
      if(trigger.kind==="reach-empty" && aligned(queen,p) && !await game.pieceAt(...p)
        && await game.validatePattern("queensW",queen,p,null))required=true;
      if(trigger.kind==="attack-input-queen" && same(from,p)
        && await game.validatePattern("queensW",queen,from,"queensB"))required=true;
    }
    const localLeaks=type && leaksByState.get(rule.instance.state?.[0]);
    if(!required && !localLeaks?.length)continue;
    const to=registerDefenseDestination(rule,from);
    if(!required && to) {
      for(const entry of localLeaks) {
        if(!diagonal(entry.point,to))continue;
        // The prescribed destination must lie on this very leak's named
        // diagonal, not merely another queen axis through the component.
        const ray=guardingRay(rule);
        if(!leakOnRay(entry.point,ray))continue;
        if(!await game.validatePattern("queensW",queen,entry.point,await game.pieceAt(...entry.point)))continue;
        required=true;leak=entry.point;break;
      }
    }
    if(!required)continue;
    if(to && same(from,to))continue;
    // registerDestination deliberately rejects a no-op intersection. In that
    // case the queen already occupies its prescribed guarding diagonal.
    if(!to && rule.edge.to?.ray && onRay(from,guardingRay(rule))) {
      const guarded=type==="S"?rule.instance.square("X"):["JA","JB"].includes(type)?critical:leak;
      if(!guarded || same(from,guarded) || await game.validatePattern("queensB",from,guarded,"queensW"))continue;
    }
    result.push({...rule,from,to,target:leak??rule.cue,needsInput:Boolean(rule.edge.to?.input)});
  }
  return result;
}
