// Author once in gadget-local squares; bind to parent templates without expanding
// positions or relying on displayed state numbers / template array indices.
import { editKeysInBand } from "../chess/sparse-lines.js";
import { registerDestination, validateIncrementEntry } from "./inc-line.js";
import { gameMachineSnapshot } from "./abstract-machine.js";
import { blackInputDestination, isBlackInputSquare, validateInstructionEntry } from "./instruction-lines.js";
import { deviationText, outcomeText } from "./playback-outcome.js";
function localLine(id, title, bounds, squares, actors, moves, approach, complete, demoQueenStart) {
  const nodes = Object.fromEntries(moves.map(([actor, to, text], index) => [`step-${index}`, {
    edges: [{ id: `${id}-${index}`, actor, to, text, block: "component", next: index + 1 === moves.length ? "complete" : `step-${index+1}` }],
  }]));
  nodes.complete = { edges: [], text: complete };
  return { id, title, bounds, squares, actors, nodes, approach, demoQueenStart, start: "step-0", firstSquare: moves[0][1],
    sequenceLength: moves.length };
}

const queen = { stateQueen: { piece: "queensW", external: true }, bishop: { piece: "bishopsB", start: "beta" } };
const gateMoves = [
  ["stateQueen", "1", "Enter the gate and threaten its first critical pawn."],
  ["bishop", "alpha", "Black plays Bα to guard the pawn and open the crossing."],
  ["stateQueen", "2", "Cross the gate and threaten its second critical pawn."],
  ["bishop", "beta", "Black restores the bishop to β."],
];
function transitionTurn(right, merger = false) {
  const line = localLine(`transition-${merger ? "merger" : "turn"}-${right ? "right" : "left"}`,
    `Transition ${merger ? "merger (turning route)" : "90° turn"} · ${right ? "left to right" : "right to left"}`,
    { minX: 0, maxX: 43, minY: 0, maxY: merger ? (right ? 46 : 45) : 25 },
    { "1": [right?15:29,15], "2": [right?29:15,15], alpha: [right?17:27,13], beta: [right?19:25,15] }, queen, gateMoves, "below",
    "The local bishop is restored. White continues down the outgoing diagonal toward the destination state's Transition Exit; that following move belongs to the next component.", right ? [0,0] : [43,1]);
  line.approachDirection = [right?1:-1,1];
  line.source = "Draft Section 2.8, Figure 25 and Figure C13";
  if (merger) line.passThrough = { from: right ? [0,44] : [43,43], to: right ? [43,1] : [0,0],
    text: "The other incoming diagonal passes straight through this merger without stopping or moving its bishop. Its move ends at a later forcing component, not at this merger." };
  if (merger) line.nodes["step-0"].edges[0].text += ` ${line.passThrough.text}`;
  return line;
}

function transitionDeparture(right) {
  // Two added bottom rows raise the gate while its entrance stays at [22,0].
  const line = localLine(`transition-departure-${right?"right":"left"}`,
    `Transition Entrance · ${right?"right":"left"}-going transition`,
    { minX: 0, maxX: right?43:31, minY: 0, maxY: right?58:59 },
    { "1": [22,11], "2": [22,35], alpha: [20,13], beta: [22,15] },
    queen, gateMoves, "below", "The bishop is restored. White leaves along the upward diagonal towards the next state. This non-WHITE variant has no repeat-state choice.", [22,0]);
  line.blocks = { component: { minX: 14,maxX: 28,minY: 6,maxY: 37 } };
  line.labels = { "2": "2′" };
  line.source = "Draft Section 2.8, Figures 22, C10 and C11";
  return line;
}

function transitionArrival(right) {
  const line = localLine(`transition-arrival-${right?"right":"left"}`,
    `Transition Exit · arriving from ${right?"right":"left"}`,
    { minX: 0,maxX: 43,minY: 0,maxY: 29 },
    { "1": [right?31:13,14], "2": [22,14], alpha: [right?30:14,12], beta: [right?28:16,14] }, queen, gateMoves, "above",
    "The bishop is restored. White can continue down through the open bishop lock into the destination state. Its current-state indicator changes only upon entering that state, not here in the transition area.", right?[43,26]:[0,27]);
  line.approachDirection = [right?-1:1,-1];
  line.source = "Draft Section 2.8, Figure 23 and Figure C12";
  return line;
}

export const transitionRightTurn = transitionTurn(true), transitionLeftTurn = transitionTurn(false);
export const transitionRightMerger = transitionTurn(true,true), transitionLeftMerger = transitionTurn(false,true);
export const transitionDepartRight = transitionDeparture(true), transitionDepartLeft = transitionDeparture(false);
export const transitionArriveRight = transitionArrival(true), transitionArriveLeft = transitionArrival(false);

function whiteDeparture(right) {
  const base=transitionDeparture(right);
  const line={...base,id:`transition-white-departure-${right?"right":"left"}`,title:"Transition Entrance · WHITE repeat or continue",
    bounds:{...base.bounds,maxX:43},
    squares:{...base.squares,repeat:[22,25],"3":[39,25],"4":[39,42],gamma:[31,32],delta:[39,40]},
    actors:{...queen,repeatBishop:{piece:"bishopsB",start:"delta"}},nodes:structuredClone(base.nodes)};
  line.nodes["step-2"].edges=[
    {...line.nodes["step-2"].edges[0],id:"white-continue",branch:"continue",text:"Finish WHITE input and leave for the next state."},
    {id:"white-repeat",actor:"stateQueen",to:"repeat",branch:"repeat",next:"repeat-restore",block:"component",text:"Choose to repeat this WHITE state. The next traversal will add one more to the register."},
  ];
  line.nodes["repeat-restore"]={edges:[{id:"repeat-beta",actor:"bishop",to:"beta",next:"repeat-enter",block:"component",text:"Black restores the first bishop."}]};
  line.nodes["repeat-enter"]={edges:[{id:"repeat-3",actor:"stateQueen",to:"3",next:"repeat-gamma",block:"corridor",text:"Enter the horizontal repeat corridor's gate."}]};
  line.nodes["repeat-gamma"]={edges:[{id:"repeat-gamma",actor:"repeatBishop",to:"gamma",next:"repeat-cross",block:"corridor",text:"Black defends the corridor's first pawn."}]};
  line.nodes["repeat-cross"]={edges:[{id:"repeat-4",actor:"stateQueen",to:"4",next:"repeat-delta",block:"corridor",text:"Cross the gate onto the horizontal corridor returning to this state."}]};
  line.nodes["repeat-delta"]={edges:[{id:"repeat-delta",actor:"repeatBishop",to:"delta",next:"repeat-complete",block:"corridor",text:"Black restores the corridor bishop. Continue horizontally to the same state's Transition Exit."}]};
  line.nodes.complete.text="The bishop is restored. White has chosen to finish this input and can continue along the upward diagonal toward the next state.";
  line.nodes["repeat-complete"]={edges:[],text:"Both bishops are restored. White has chosen another increment and can return along the horizontal corridor to the same state; that increment has not happened yet."};
  line.blocks={...base.blocks,corridor:{minX:30,maxX:47,minY:21,maxY:47}};
  line.labels={...base.labels,repeat:"2"};
  // Keep the first defense in place if White retreats before crossing it.
  line.restoreAfterPass={bishop:"beta"};
  // WHITE's lower/repeat route can be resumed without losing a tempo at
  // either of these cues, provided its paired critical pawn is undefended.
  line.repeatResumption=[{cue:"3",pawn:[39,24],guard:"gamma"},{cue:"4",pawn:[38,41],guard:"delta"}];
  line.sequenceLength=null;
  return line;
}

const whiteRepeatArrival={...transitionArriveLeft,id:"transition-white-repeat-arrival",title:"Transition Exit · WHITE return to same state",
  squares:{...transitionArriveLeft.squares,"1-left":[12,14],"1-right":[14,14]},
  labels:{"1-left":"1−","1-right":"1+"},
  demoQueenStart:[0,14],nodes:structuredClone(transitionArriveLeft.nodes),approachDirection:[1,0],approach:"left"};
whiteRepeatArrival.nodes["step-0"].edges[0].alternatives=["1-left","1-right"];
whiteRepeatArrival.nodes["step-0"].edges[0].text="Enter the Transition Exit on square 1 or either adjacent horizontal square; all three threaten the same critical pawn.";

const fiftySquares = { "1":[4,26], "2":[22,26], "3":[22,14], "4":[18,14], "5":[4,14],
  alpha:[8,22], beta:[12,26], gamma:[30,18], delta:[24,12], epsilon:[14,10], zeta:[10,14] };
const fiftyTail = [
  ["stateQueen","2","Cross the upper gate, threatening the next critical pawn."],
  ["upperBishop","beta","Restore the upper bishop to β."],
  ["stateQueen","3","Enter the right-hand gate."],
  ["rightBishop","delta","Restore the right-hand bishop to δ."],
  ["stateQueen","4","Cross to square 4, threatening the lower gate's critical pawn."],
  ["lowerBishop","epsilon","Black defends with Bε."],
  ["stateQueen","5","Cross the lower gate and turn onto the outgoing state pipe."],
  ["lowerBishop","zeta","Restore the lower bishop to ζ. All three bishops are ready for the next visit."],
];
const fiftyActors = { stateQueen:queen.stateQueen, upperBishop:{piece:"bishopsB",start:"beta"},
  rightBishop:{piece:"bishopsB",start:"delta"}, lowerBishop:{piece:"bishopsB",start:"zeta"} };
export const fiftyGate = localLine("fifty-gate","50-move-rule component",{minX:0,maxX:32,minY:0,maxY:35}, fiftySquares,
  {...fiftyActors,clockPawn:{piece:"pawnsW",external:true}},
  [["stateQueen","1","Enter the 50-move-rule component."],["upperBishop","alpha","Black defends with Bα."],
    ["clockPawn",{offset:[0,1]},"Advance the outside white pawn exactly one square, resetting the 50-move clock."],
    ["rightBishop","gamma","Black defends with Bγ."],...fiftyTail],"above","The clock is reset and every local bishop is restored. Continue into the state.",[4,35]);
export const fiftyStart = localLine("fifty-start","50-move-rule component · initial position",fiftyGate.bounds,fiftySquares,
  {...fiftyActors,upperBishop:{piece:"bishopsB",start:"alpha"},rightBishop:{piece:"bishopsB",start:"gamma"}},
  fiftyTail,"below","The initial gate is complete. Continue into the starting state; later visits use the full gate including the outside pawn move.");
fiftyStart.approachDirection = [1,0];
fiftyStart.requiredQueenStart = "1";
fiftyStart.initialQueenSquare = "1";
fiftyStart.restoredActors = {upperBishop:"beta",rightBishop:"delta",lowerBishop:"zeta"};
// START's static template has shifted bishops. After its first traversal the
// ordinary, restored configuration is represented by sparse overrides instead.
export const fiftyRevisit = {...fiftyGate,id:"fifty-revisit",entryChanges:{alpha:null,beta:"bishopsB",gamma:null,delta:"bishopsB"}};

export const machineComponentBindings = [
  {id:"fifty-gate",source:"transitions/fifty_move_rule_gate.txt",offset:[0,0],label:"50-move-rule component",line:fiftyGate},
  {id:"fifty-start",source:"transitions/fifty_move_rule_gate_start.txt",offset:[0,0],label:"50-move-rule component · initial position",line:fiftyStart},
  ...[
    ["transition-turn-right","diagonal_turn_r.txt","Transition turn · left to right",transitionRightTurn],
    ["transition-turn-left","diagonal_turn_l.txt","Transition turn · right to left",transitionLeftTurn],
    ["transition-merger-right","diagonal_merger_r.txt","Transition merger · turning right",transitionRightMerger],
    ["transition-merger-left","diagonal_merger_l.txt","Transition merger · turning left",transitionLeftMerger],
    ["transition-depart-right","transition_entrance_r.txt","Transition Entrance · right-going transition",transitionDepartRight],
    ["transition-depart-left","transition_entrance_l.txt","Transition Entrance · left-going transition",transitionDepartLeft],
    ["transition-arrive-left","transition_exit_l.txt","Transition Exit · from left",transitionArriveLeft],
    ["transition-arrive-right","transition_exit_r.txt","Transition Exit · from right",transitionArriveRight],
    ["transition-arrive-both-left","transition_exit.txt","Transition Exit · two-sided block, from left",transitionArriveLeft],
    ["transition-arrive-both-right","transition_exit.txt","Transition Exit · two-sided block, from right",transitionArriveRight],
  ].map(([id,source,label,line])=>({id,source:`transitions/${source}`,offset:[0,0],label,
    line: source === "transition_exit_l.txt" ? {...line,bounds:{...line.bounds,maxX:23}}
      : source === "transition_exit_r.txt" ? {...line,bounds:{...line.bounds,maxY:28}} : line})),
  ...[true,false].map(right=>({id:`transition-depart-white-${right?"right":"left"}`,source:`transitions/transition_entrance_${right?"r":"l"}_with_white_input.txt`,offset:[0,0],label:"Transition Entrance · WHITE repeat or continue",line:whiteDeparture(right)})),
  // These labels form stable saved binding IDs, independent of display-name formatting.
  ...["","R","L","START"].flatMap(side=>{
    const stem=side?"transition_exit_"+side.toLowerCase():"transition_exit";
    const source=side?"Transition Exit-"+side:"Transition Exit";
    const repeat={id:`transition-arrive-white-repeat-${source}`,source:`transitions/${stem}_with_white_input.txt`,offset:[0,0],label:"Transition Exit · WHITE return to same state",line:whiteRepeatArrival};
    const directions=side==="START"?[]:side==="L"?[false]:side==="R"?[true]:[false,true];
    return [repeat,...directions.map(right=>({...repeat,id:`transition-arrive-white-${source}-${right?"right":"left"}`,label:`Transition Exit · WHITE arrival from ${right?"right":"left"}`,line:right?transitionArriveRight:transitionArriveLeft}))];
  }),
];

const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];

export function bindComponentLine(component, templates, binding) {
  const [, templateIndex, x, y] = component;
  if (templates[templateIndex]?.source !== binding.source) throw new Error("The line does not match this component template.");
  const origin = [x + binding.offset[0], y + binding.offset[1]];
  if (!origin.every(Number.isSafeInteger)) throw new Error("Component coordinates are outside the exact integer range.");
  return {
    key: `${binding.source}:${x},${y}:${binding.id}`,
    component, binding, line: binding.line, origin,
    square(name) {
      const local = binding.line.squares[name];
      if (!local) throw new Error(`Unknown component square ${name}.`);
      const world = [origin[0] + local[0], origin[1] + local[1]];
      if (!world.every(Number.isSafeInteger)) throw new Error("Move coordinates are outside the exact integer range.");
      return world;
    },
  };
}

export class ComponentPlayback {
  static async attach(game, instance, externalActors, {validateMoves=true}={}) {
    if (game.outcome || game.turn !== "W") throw new Error("This line starts with White to move in an unfinished game.");
    const actors = {};
    for (const [name, actor] of Object.entries(instance.line.actors)) {
      const position = actor.external ? externalActors[name] : instance.square(actor.start);
      if (!position || (validateMoves && await game.pieceAt(...position) !== actor.piece)) throw new Error(`The ${name} is not in its required entry position.`);
      actors[name] = [...position];
    }
    const queen = actors.stateQueen;
    if (instance.line.requiredQueenStart && !same(queen,instance.square(instance.line.requiredQueenStart))) {
      throw new Error("The state queen must be on this line's initial square.");
    }
    const isIncrement = instance.line.entry === "increment";
    if (isIncrement || instance.line.entry === "instruction") {
      const snapshot = gameMachineSnapshot(game, instance.manifest);
      const validate = isIncrement ? validateIncrementEntry : validateInstructionEntry;
      validate(instance, actors, game.history, snapshot);
    }
    const first = instance.square(isIncrement ? "entry-upper-1" : instance.line.firstSquare ?? "1");
    const below = instance.line.approach === "below";
    const direction = instance.line.approachDirection ?? [0,below?1:-1];
    const delta = first.map((value,axis)=>value-queen[axis]);
    const distance = direction[0] ? delta[0]/direction[0] : delta[1]/direction[1];
    if (!Number.isSafeInteger(distance) || distance<=0 || delta.some((value,axis)=>value!==distance*direction[axis])) {
      throw new Error(`The state queen must approach from ${below ? "below" : "above"} along the recorded entrance pipe or diagonal.`);
    }
    // Inspect only sparse changes inside this gadget, not every starting piece.
    // Restored pieces may still be represented by sparse overrides.
    const bounds = instance.line.bounds;
    const changed = new Set();
    if (validateMoves) {
      const file=bounds.maxX-bounds.minX<=bounds.maxY-bounds.minY;
      const axis=file?0:1, low=instance.origin[axis]+(file?bounds.minX:bounds.minY);
      const high=instance.origin[axis]+(file?bounds.maxX:bounds.maxY);
      for(const edits of [game.removed,game.dynamic])
        for(const key of editKeysInBand(edits,axis,low,high))changed.add(key);
    }
    for (const key of changed) {
      const world = key.split(",").map(Number);
      const [x, y] = [world[0] - instance.origin[0], world[1] - instance.origin[1]];
      if (x < bounds.minX || x > bounds.maxX || y < bounds.minY || y > bounds.maxY
        || Object.entries(instance.line.actors).some(([name, actor]) => actor.external && same(world, actors[name]))) continue;
      // The external queen's vacated original square is not damage to a gadget,
      // including when a custom initial position starts her inside its entrance.
      if (same(world, game.store.manifest.markers.whiteQueenStart) && !await game.pieceAt(...world)) continue;
      const entryChange = Object.entries(instance.line.entryChanges ?? {}).find(([name])=>same(world,instance.square(name)));
      if (entryChange && await game.pieceAt(...world) === entryChange[1]) continue;
      if (await game.pieceAt(...world) !== await game.store.staticPieceAt(...world)) throw new Error("This gate has changed: use the separate demonstration or restore its entry position.");
    }
    const emptyAtEntry = isIncrement ? [] : instance.line.firstSquare ? [instance.line.firstSquare] : ["1", "2", "alpha"];
    for (const name of validateMoves ? emptyAtEntry : []) {
      if (await game.pieceAt(...instance.square(name))) throw new Error(`Square ${name} must be empty at entry.`);
    }
    if (validateMoves && !await game.validatePattern("queensW", queen, first, null)) throw new Error("The entrance move is blocked.");
    return new ComponentPlayback(game, instance, actors,{validateMoves});
  }

  constructor(game, instance, actors,{validateMoves=true}={}) {
    this.game = game;
    this.instance = instance;
    this.initialActors = structuredClone(actors);
    this.baseLength = game.history.length;
    this.baseTail = game.history.at(-1);
    this.busy = false;
    this.validateMoves=validateMoves;
    this.sync();
  }

  resolve(edge, input = this.inputValue) {
    const from = [...this.actors[edge.actor]];
    const to = typeof edge.to !== "object" ? this.instance.square(edge.to)
      : edge.to.actor ? [...this.actors[edge.to.actor]]
      : edge.to.offset ? from.map((value,axis)=>value+edge.to.offset[axis])
      : edge.to.input ? blackInputDestination(this.instance,input ?? 0)
      : registerDestination(this.instance, from, edge.to.ray,edge.to.horizontal);
    if (!to.every(Number.isSafeInteger)) throw new Error("Move coordinates are outside the exact integer range.");
    return { from, to,
      piece: this.instance.line.actors[edge.actor].piece, edge };
  }

  // Reconcile manual main-line moves and ordinary Undo with the tutorial cursor.
  // A different legal move pauses the tutorial; it is not declared illegal.
  sync() {
    const {history} = this.game;
    const hasEntry = history.length >= this.baseLength &&
      (!this.baseLength || history[this.baseLength - 1] === this.baseTail);
    // Played move objects identify the surviving branch after Undo. A redraw
    // or the next move can reuse every accepted edge on that branch.
    if (!this.actors || !hasEntry || (this.steps && history[this.baseLength + this.steps - 1] !== this.matchedTail)) {
      this.actors = structuredClone(this.initialActors);
      this.node = this.instance.line.start;
      this.steps = 0;
      this.matchedTail = null;
      this.lastEdge = null;
      this.deviation = null;
      this.selectedBranch = null;
    }
    if (!hasEntry) {
      this.paused = "The game was rewound before this line's entry. Attach again.";
      return;
    }
    if (this.deviation && history[this.deviation.index] === this.deviation.move) {
      this.paused = deviationText(this);
      return;
    }
    this.paused = null;
    this.deviation = null;
    for (let index = this.baseLength + this.steps; index < history.length; index++) {
      const move = history[index];
      const edge = this.instance.line.nodes[this.node].edges.find((candidate) => {
        const expected = this.resolve(candidate);
        if (candidate.to?.input) {
          // Accept any exact, outward S destination of a manual input move.
          return move.piece===expected.piece && same(move.from,expected.from) && !move.captured
            && isBlackInputSquare(this.instance,move.to);
        }
        return same(move.from, expected.from) && (same(move.to, expected.to) || candidate.alternatives?.some(name=>same(move.to,this.instance.square(name)))) && move.piece === expected.piece
          && (move.captured ?? null)===(candidate.capture ?? null);
      });
      if (!edge) {
        this.deviation={move,index:this.baseLength+this.steps,node:this.node,expected:this.instance.line.nodes[this.node].edges};
        this.paused=deviationText(this); return;
      }
      // Speculative routes start with the same cursor. Advancing one route
      // must leave the other route's actor locations at their common prefix.
      this.actors = {...this.actors, [edge.actor]: [...move.to]};
      if (edge.branch) this.selectedBranch = edge.branch;
      this.node = edge.next;
      this.lastEdge = edge;
      this.matchedTail = move;
      this.steps += 1;
    }
  }

  get choices() { return this.paused || this.game.outcome ? [] : this.instance.line.nodes[this.node].edges.map((edge) => this.resolve(edge)); }
  get complete() { return !this.paused && (Boolean(this.game.outcome) || this.instance.line.nodes[this.node].edges.length === 0); }
  get explanation() { return outcomeText(this.game.outcome) ?? this.paused ?? this.instance.line.nodes[this.node].text ?? this.choices[0]?.edge.text; }

  get needsInput() { return !this.paused && !this.game.outcome && this.instance.line.nodes[this.node].edges.some(edge=>edge.to?.input); }

  async next(edgeId = null, input = null, {isCurrent = () => true} = {}) {
    if (this.busy) return { ok: false, message: "A playback move is already being checked." };
    this.sync();
    if (this.paused || this.complete) return { ok: false, message: this.explanation };
    if (this.needsInput && input === null) return {ok:false,message:"Choose a nonnegative Black input before continuing."};
    const choices = this.instance.line.nodes[this.node].edges.map(edge=>this.resolve(edge,input ?? this.inputValue));
    const choice = edgeId ? choices.find(({ edge }) => edge.id === edgeId) : choices.length === 1 || choices.every(move=>move.edge.equivalent) ? choices[0] : null;
    if (!choice) return { ok: false, message: "Choose a recorded continuation." };
    this.busy = true;
    try {
      const target = this.validateMoves && choice.edge.capture ? await this.game.pieceAt(...choice.to) : choice.edge.capture;
      if (!isCurrent()) return {ok:false,cancelled:true,message:"The position changed."};
      if(target!==choice.edge.capture)
        return {ok:false,message:"The recorded capture target is not in its required position."};
      const result = this.validateMoves ? await this.game.move(choice.from, choice.to, {isCurrent})
        : this.game.recordedMove(choice.from,choice.to,choice.piece,choice.edge.capture ?? null);
      this.sync();
      return { ...result, move: choice, message: result.ok ? choice.edge.text : result.message };
    } finally { this.busy = false; }
  }

  previous() {
    if (this.busy) return false;
    this.sync();
    if (this.game.history.length<=this.baseLength || (this.baseLength && this.game.history[this.baseLength-1]!==this.baseTail)) return false;
    this.game.undo();
    this.sync();
    return true;
  }
}

export { localLine, gateMoves, queen as gateActors };
