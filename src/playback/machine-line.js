import { ComponentPlayback, bindComponentLine, machineComponentBindings, fiftyRevisit } from "./machine-components.js";
import { instructionIndex } from "./instruction-lines.js";
import { gameMachineSnapshot, stateLabel } from "./abstract-machine.js";
import { SparseGame, lockPlaybackMove } from "../chess/game.js";
import { gameClockPawnPosition } from "../chess/clock-pawn.js";
export { clockPawnPosition, clockPawnTarget } from "../chess/clock-pawn.js";
import { isBlackInputSquare } from "./instruction-lines.js";
import { deviationText, outcomeText } from "./playback-outcome.js";
const same=(a,b)=>a?.[0]===b?.[0] && a?.[1]===b?.[1];

function approachDistance(instance, queen) {
  const line = instance.line;
  const first = instance.square(line.entry==="increment" ? "entry-upper-1" : line.firstSquare ?? "1");
  const direction = line.approachDirection ?? [0,line.approach==="below"?1:-1];
  const delta = first.map((n,i)=>n-queen[i]);
  const distance = direction[0] ? delta[0]/direction[0] : delta[1]/direction[1];
  return Number.isSafeInteger(distance) && distance>0 && delta.every((n,i)=>n===distance*direction[i]) ? distance : Infinity;
}

// One chapter at a time, with at most one prepared successor. Route discovery
// uses forcing-component metadata and named squares, not pieces along pipes.
// Merger through-routes and ordinary crossings need no separate chess moves.
export class MachinePlayback {
  static async attach(game,{validateMoves=true,requireWhiteInput=false,lockHistory=false}={}) {
    if (game.store.manifest.tutorial) throw new Error("Machine playback requires a full machine position.");
    // Audit the entire existing history from the generated start. Detaching and
    // reattaching cannot turn a deviation into an accepted new main-line entry.
    const audit=game.history.length ? new SparseGame(game.store) : game;
    const session = new MachinePlayback(audit,{validateMoves});
    await session.prepare();
    if (!session.chapters.length) throw new Error(session.stopped);
    if(audit!==game){
      for(const actual of game.history){
        const choice=session.choices.find(candidate=>same(candidate.from,actual.from) && candidate.piece===actual.piece
          && (actual.captured ?? null)===(candidate.edge.capture ?? null)
          && (same(candidate.to,actual.to) || candidate.edge.alternatives?.some(name=>same(session.active.instance.square(name),actual.to)) || (candidate.edge.to?.input && isBlackInputSquare(session.active.instance,actual.to))));
        if(!choice || session.paused || session.complete)throw new Error("History deviates from the recorded main line. Undo the deviation or reset before playback can continue.");
        const result=validateMoves ? await audit.move(actual.from,actual.to)
          : audit.recordedMove(actual.from,actual.to,actual.piece,actual.captured);
        if(!result.ok)throw new Error("History cannot be replayed as a recorded main line.");
        await session.prepare();
      }
      session.game=game;
      for(const {playback} of session.chapters){playback.game=game;playback.baseTail=game.history[playback.baseLength-1];}
      session.sync();
    }
    session.requireWhiteInput=requireWhiteInput;
    session.lockHistory=lockHistory;
    // Recorded prefixes must be eligible for locking from their first
    // move. The default editor still owns its early Undo boards directly.
    game.compactUndo=lockHistory;
    return session;
  }

  constructor(game,{validateMoves=true,requireWhiteInput=false}={}) {
    this.game = game;
    this.machine = true;
    this.baseLength = game.history.length;
    this.chapters = [];
    this.busy = false;
    this.validateMoves=validateMoves;
    this.stopped = null;
    this.whiteIterations=null;
    this.whiteInputs=new WeakMap();
    this.requireWhiteInput=requireWhiteInput;
    const {manifest,templates} = game.store;
    this.states = new Map(manifest.states.map(state=>[state[0],state]));
    this.instructions = instructionIndex(manifest, templates);
    this.parts = new Map();
    this.routes = new Map();
    const bySource = new Map();
    for (const binding of machineComponentBindings) {
      if (!bySource.has(binding.source)) bySource.set(binding.source,[]);
      bySource.get(binding.source).push(binding);
    }
    for (const [id,part] of (manifest.overview?.components ?? []).entries()) {
      for (const binding of bySource.get(templates[part[0]].source) ?? []) {
        const instance = bindComponentLine([id,...part.slice(0,3)],templates,binding);
        instance.states = part[3] ?? [];
        instance.connections = part[4] ?? [];
        for (const state of instance.states) {
          if (!this.parts.has(state)) this.parts.set(state,[]);
          this.parts.get(state).push(instance);
        }
        if (binding.id.startsWith("transition-turn-") || binding.id.startsWith("transition-merger-")) {
          for (const connection of instance.connections) {
            const key = connection.join(",");
            if (!this.routes.has(key)) this.routes.set(key,[]);
            this.routes.get(key).push(instance);
          }
        }
      }
    }
  }

  get active() { return this.chapters.at(-1)?.playback; }
  get display() { return this.active?.steps===0 && this.chapters.length>1 ? this.chapters.at(-2).playback : this.active; }
  get instance() { return this.display.instance; }
  get steps() { return this.game.history.length-this.baseLength; }
  get paused() { return this.active?.paused; }
  get deviation() { return this.active?.deviation; }
  get complete() { return Boolean(this.stopped || this.game.outcome); }
  get lastEdge() { return this.display?.lastEdge ? {...this.display.lastEdge,instance:this.display.instance} : null; }
  get choices() { return this.active?.choices.map(move=>({...move,edge:{...move.edge,instance:this.active.instance}})) ?? []; }
  get needsInput() { return this.active?.needsInput ?? false; }
  get stateBoundaries() {
    return [this.baseLength,...this.chapters.flatMap((chapter,i)=>i>0 && this.chapters[i-1].visit!==chapter.visit
      ? [chapter.playback.baseLength] : [])];
  }
  get visit() {
    const ply=this.game.history.length;
    return this.chapters.findLast(chapter=>chapter.playback.baseLength<=ply)?.visit ?? (ply<this.baseLength?-1:0);
  }
  get whiteIteration() { return this.chapters.at(-1)?.context.whiteIteration ?? 1; }
  get whiteInputKey() { return this.chapters.at(-1)?.context.whiteInputKey; }
  get whiteInputCount() { return this.whiteInputs.get(this.whiteInputKey)?.count ?? null; }
  get whiteInputEntry() {
    const chapter=this.chapters.at(-1);
    return chapter?.context.whiteInputKey ? this.chapters[chapter.inputEntryIndex]?.playback : null;
  }
  get whiteInputMovePending() {
    const entry=this.whiteInputEntry;
    return Boolean(this.needsWhiteInput && entry && this.game.history.length===entry.baseLength
      && this.game.history[entry.baseLength-1]===entry.baseTail);
  }
  get needsWhiteInput() {
    if (this.paused || this.complete || !this.requireWhiteInput || !this.whiteInputKey || this.whiteInputs.has(this.whiteInputKey)) return false;
    const phase = this.chapters.at(-1).context.phase;
    // A matching manual move can carry the queen past the input instruction.
    // Keep asking until she physically chooses the exit or a count is confirmed.
    return phase === "gate" || phase === "instruction"
      || (phase === "departure" && this.active.selectedBranch !== "continue")
      || (phase === "arrival" && this.whiteIteration > 1);
  }
  confirmWhiteInput(value) {
    const text=String(value).trim(),count=Number(text);
    if(!this.needsWhiteInput || this.paused || this.complete)return {ok:false,message:"No WHITE input is waiting for confirmation."};
    if(!/^[1-9]\d*$/.test(text) || !Number.isSafeInteger(count))return {ok:false,message:"WHITE iterations must be a positive exact integer."};
    const minimum = this.whiteIteration + Number(this.active.selectedBranch === "repeat");
    if (count < minimum) return {ok:false,message:`The moves already played require at least ${minimum} WHITE iterations.`};
    const advance=this.whiteInputMovePending,entry=this.whiteInputEntry;
    this.whiteInputs.set(this.whiteInputKey,{count,entry,move:this.game.history[entry.baseLength] ?? null});
    this.whiteIterations=count;
    return {ok:true,advance};
  }
  automaticWhiteChoice() {
    const count=this.whiteInputCount ?? this.whiteIterations;
    if(this.needsWhiteInput || count===null || this.paused || this.game.outcome)return null;
    const active=this.active, edges=active?.instance.line.nodes[active.node].edges;
    if(edges?.length!==2 || !edges.some(edge=>edge.id==="white-repeat"))return null;
    return this.whiteIteration<count?"white-repeat":"white-continue";
  }
  get explanation() {
    return outcomeText(this.game.outcome) ?? (this.paused ? deviationText(this) : null) ?? this.stopped ?? (this.active?.complete
      ? "Continue into the next recorded component." : this.active?.explanation);
  }

  sync() {
    // Entry history identities distinguish an Undo/replayed branch from stale
    // chapters even when its history length happens to be the same.
    while (this.chapters.length>1) {
      const entry = this.active;
      if (this.game.history.length>=entry.baseLength && this.game.history[entry.baseLength-1]===entry.baseTail) break;
      this.chapters.pop(); this.stopped = null;
    }
    this.active?.sync();
    if (this.active && !this.active.complete) this.stopped = null;
    // A choice belongs to the first prompted move, even when White confirms
    // after playing it manually. Undoing or replacing that move reopens input.
    const key=this.whiteInputKey,input=this.whiteInputs.get(key);
    if(input) {
      const entry=input.entry,move=this.game.history[entry.baseLength];
      if(this.game.history.length<entry.baseLength || this.game.history[entry.baseLength-1]!==entry.baseTail
        || (input.move && input.move!==move))this.whiteInputs.delete(key);
      else if(move)input.move=move;
    }
  }

  choose(instances, queen) {
    return instances.map(instance=>({instance,distance:approachDistance(instance,queen)}))
      .filter(({distance})=>distance!==Infinity).sort((a,b)=>a.distance-b.distance)[0]?.instance;
  }

  instructionAt(state,registers) {
    return this.instructions.get(state)?.find(({line})=>!line.branch
      || line.branch===(registers[line.registerIndex]===0?"zero":"nonzero"));
  }

  plan() {
    const manifest = this.game.store.manifest;
    const snapshot = gameMachineSnapshot(this.game);
    const queen = snapshot.positions[0];
    const last = this.chapters.at(-1);
    let context;
    if (!last) {
      const state = snapshot.stateIndex ?? manifest.startState;
      const initial = (this.parts.get(state) ?? []).find(instance=>instance.binding.id==="fifty-start"
        && queen.every((n,i)=>n===instance.square("1")[i]));
      if (initial) return {instance:initial,context:{phase:"gate",state}};
      context = {phase:"arrival",state};
    } else context = last.context;
    const parts = this.parts.get(context.state) ?? [];
    if (context.phase==="arrival") {
      const gates = parts.filter(instance=>instance.binding.id.startsWith("fifty-"))
        .map(instance=>instance.binding.id==="fifty-start" ? {...instance,
          // Bind again so square() closes over the ordinary line definition.
          ...bindComponentLine(instance.component,this.game.store.templates,{...instance.binding,id:"fifty-revisit",line:fiftyRevisit})} : instance);
      const gate = this.choose(gates,queen);
      if (gate) return {instance:gate,context:{...context,phase:"gate"}};
    }
    if (context.phase==="gate" || context.phase==="arrival") {
      const instruction = this.states.get(context.state)?.[6];
      const instance = this.instructionAt(context.state,snapshot.registers);
      if (!instance) throw new Error(`Recorded playback stops before ${stateLabel(manifest,context.state)}: ${instruction?.[0] ?? "unknown instruction"} has no recorded continuation here. Continue manually or Undo.`);
      const target=instruction[0]==="halt" ? null : instruction[0]==="readblack" ? instruction[1][0] : instruction[instance.line.branch==="nonzero"?3:2][0];
      return {instance,context:{phase:"instruction",state:context.state,target,whiteIteration:context.whiteIteration ?? 1,whiteInputKey:context.whiteInputKey}};
    }
    if (context.phase==="instruction") {
      const instance = this.choose(parts.filter(instance=>instance.binding.id.startsWith("transition-depart-")),queen);
      if (!instance) throw new Error("No recorded state-departure route matches the outgoing pipe.");
      return {instance,context:{...context,phase:"departure"}};
    }
    if (context.phase==="departure" && last.playback.selectedBranch==="repeat") {
      const instance=this.choose(parts.filter(instance=>instance.binding.id.startsWith("transition-arrive-white-repeat-")),queen);
      if (!instance) throw new Error("No recorded WHITE repeat entrance matches the horizontal corridor.");
      return {instance,context:{phase:"arrival",state:context.state,whiteIteration:(context.whiteIteration ?? 1)+1,whiteInputKey:context.whiteInputKey}};
    }
    const arrivals = (this.parts.get(context.target) ?? []).filter(instance=>instance.binding.id.startsWith("transition-arrive-") && !instance.binding.id.startsWith("transition-arrive-white-repeat-"));
    const turns = this.routes.get(`${context.state},${context.target}`) ?? [];
    const instance = this.choose([...turns,...arrivals],queen);
    if (!instance) throw new Error("No recorded forcing component matches this transition diagonal.");
    return {instance,context:instance.binding.id.startsWith("transition-arrive-")
      ? {phase:"arrival",state:context.target} : {...context,phase:"transition"}};
  }

  async prepare() {
    this.sync();
    if (this.paused || this.game.outcome || (this.active && !this.active.complete)) return;
    const game = this.game;
    const version = game.positionVersion;
    if (this.preparation?.game === game && this.preparation.version === version) return this.preparation.task;
    const request = {game, version};
    this.preparation = request;
    const current = () => this.preparation === request && this.game === game && game.positionVersion === version;
    request.task = this.prepareChapter(current);
    try {
      await request.task;
    } finally {
      if (this.preparation === request) this.preparation = null;
    }
  }

  async prepareChapter(current) {
    try {
      const {instance,context} = this.plan();
      // A repeat carries the same input identity; an ordinary state arrival
      // (including the initial START gate) creates a fresh player's choice.
      if(!context.whiteInputKey && this.states.get(context.state)?.[6]?.[0]==="readwhite")context.whiteInputKey={};
      const snapshot = gameMachineSnapshot(this.game);
      const playback = await ComponentPlayback.attach(this.game,instance,{stateQueen:snapshot.positions[0],
        registerQueen:snapshot.positions[instance.line.registerIndex+1],clockPawn:gameClockPawnPosition(this.game)},
        {validateMoves:this.validateMoves});
      if (current()) {
        const previous=this.chapters.at(-1);
        const entered=previous?.context.phase==="arrival" && (context.phase==="gate" || context.phase==="instruction");
        const visit=(previous?.visit ?? 0)+(entered?1:0);
        const chapter={playback,context,visit};
        if(context.whiteInputKey){
          // Repeats share the first prompted chapter. Keep its index on this
          // branch so Undo and a speculative route each use their own playback.
          const entry=previous?.context.whiteInputKey===context.whiteInputKey?previous.inputEntryIndex:undefined;
          chapter.inputEntryIndex=entry??(["gate","instruction"].includes(context.phase)?this.chapters.length:undefined);
        }
        this.chapters.push(chapter);
        this.stopped = null;
      }
    } catch (error) {
      if (current()) this.stopped = error.message;
    }
  }

  async next(edgeId = null, input = null, {isCurrent = () => true} = {}) {
    if (this.busy) return {ok:false,message:"A playback move is already being checked."};
    this.busy = true;
    try {
      await this.prepare();
      if (!isCurrent()) return {ok:false,cancelled:true,message:"The position changed."};
      if (this.paused || this.complete) return {ok:false,message:this.explanation};
      if(this.needsWhiteInput)return {ok:false,message:"Enter and confirm WHITE's loop count before continuing."};
      const playback = this.active;
      playback.validateMoves=this.validateMoves;
      const result = await playback.next(edgeId ?? this.automaticWhiteChoice(),input,{isCurrent});
      if (result.move) result.move.edge = {...result.move.edge,instance:playback.instance};
      if (result.ok && this.lockHistory) lockPlaybackMove(this.game.history.at(-1));
      if (result.ok) await this.prepare();
      return result;
    } finally { this.busy = false; }
  }

  previous() {
    if (this.busy || this.steps<=0) return false;
    this.game.undo(); this.stopped = null; this.sync();
    return true;
  }
}
