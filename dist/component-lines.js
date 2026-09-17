// Author once in gadget-local squares; bind to parent templates without expanding
// positions or relying on displayed state numbers / template array indices.
import { registerDestination, validateIncrementEntry } from "./inc-line.js";
import { blackInputDestination, isBlackInputSquare, validateInstructionEntry } from "./instruction-lines.js";
import { deviationText, outcomeText } from "./playback-status.js";
export const downwardGate = {
  id: "ordinary-downward-gate",
  title: "Ordinary downward one-way gate",
  source: "Draft Figure 5 (embedded gate geometry)",
  bounds: { minX: 0, maxX: 30, minY: 0, maxY: 35 },
  squares: { "1": [22, 21], "2": [8, 21], alpha: [18, 17], beta: [14, 21], entrance: [22, 35], exit: [8, 0] },
  actors: { stateQueen: { piece: "queensW", external: true }, bishop: { piece: "bishopsB", start: "beta" } },
  start: "enter",
  nodes: {
    enter: { edges: [{ id: "queen-1", actor: "stateQueen", to: "1", next: "defend-right",
      text: "Move the state queen to square 1, threatening the critical pawn on the right." }] },
    "defend-right": { edges: [{ id: "bishop-alpha", actor: "bishop", to: "alpha", next: "cross",
      text: "Black moves the local bishop to alpha to defend the right-hand pawn, opening the path to square 2." }] },
    cross: { edges: [{ id: "queen-2", actor: "stateQueen", to: "2", next: "defend-left",
      text: "Move the state queen to square 2. It now threatens the critical pawn on the left." }] },
    "defend-left": { edges: [{ id: "bishop-beta", actor: "bishop", to: "beta", next: "complete",
      text: "Black returns the bishop to beta to defend the left-hand pawn. The gate is restored." }] },
    complete: { edges: [], text: "Gate complete: the bishop is back on beta and the queen is on square 2. The next move down the outgoing pipe belongs to the enclosing instruction." },
  },
};

export const upwardGate = {
  ...downwardGate, id: "ordinary-upward-gate", title: "Ordinary upward one-way gate", approach: "below",
  squares: { "1": [8,21], "2": [22,21], alpha: [12,17], beta: [16,21], entrance: [8,0], exit: [22,35] },
  nodes: {
    enter: { edges: [{ id: "queen-1", actor: "stateQueen", to: "1", next: "defend-left", text: "Enter the upward gate and threaten the left critical pawn." }] },
    "defend-left": { edges: [{ id: "bishop-alpha", actor: "bishop", to: "alpha", next: "cross", text: "Black defends the left pawn with Bα, opening the cross-gate move." }] },
    cross: { edges: [{ id: "queen-2", actor: "stateQueen", to: "2", next: "defend-right", text: "Cross to square 2 and threaten the right critical pawn." }] },
    "defend-right": { edges: [{ id: "bishop-beta", actor: "bishop", to: "beta", next: "complete", text: "Return the bishop to β, restoring the gate." }] },
    complete: { edges: [], text: "Upward gate complete: the bishop is restored and the state queen can continue up the outgoing pipe." },
  },
};

function localLine(id, title, bounds, squares, actors, moves, approach, complete) {
  const nodes = Object.fromEntries(moves.map(([actor, to, text], index) => [`step-${index}`, {
    edges: [{ id: `${id}-${index}`, actor, to, text, block: "component", next: index + 1 === moves.length ? "complete" : `step-${index+1}` }],
  }]));
  nodes.complete = { edges: [], text: complete };
  return { id, title, bounds, squares, actors, nodes, approach, start: "step-0", firstSquare: moves[0][1],
    sequenceLength: moves.length };
}

const queen = { stateQueen: { piece: "queensW", external: true }, bishop: { piece: "bishopsB", start: "beta" } };
const gateMoves = [
  ["stateQueen", "1", "Enter the gate and threaten its first critical pawn."],
  ["bishop", "alpha", "Black plays Bα to guard the pawn and open the crossing."],
  ["stateQueen", "2", "Cross the gate and threaten its second critical pawn."],
  ["bishop", "beta", "Black restores the bishop to β."],
];
const tempoEnd = "All local bishops are restored. The state queen now looks along the outgoing pipe. Black must next guard its critical crossing with the appropriate register queen; that outside reply belongs to the enclosing instruction, not this isolated demo.";
export const bottomTurn = localLine("bottom-u-turn", "Tempo-losing bottom U-turn",
  { minX: 94, maxX: 142, minY: 10, maxY: 56 },
  { "1": [140,16], "2": [122,16], "3": [96,42], alpha: [136,12], beta: [132,16], entrance: [140,56] }, queen,
  [...gateMoves, ["stateQueen", "3", "Make the diagonal U-turn. This gives Black a tempo to guard the next register-block crossing."]], "above", tempoEnd);
export const topTurn = localLine("top-u-turn", "Tempo-losing top U-turn",
  { minX: 64, maxX: 112, minY: 0, maxY: 46 },
  { "1": [110,44], "2": [92,44], "3": [66,18], alpha: [106,40], beta: [102,44], entrance: [110,0] }, queen,
  [...gateMoves, ["stateQueen", "3", "Make the diagonal U-turn. This gives Black a tempo to guard the next logic-block crossing."]], "below", tempoEnd);
export const incEntrance = localLine("inc-entrance", "Tempo-losing INC entrance",
  { minX: 134, maxX: 156, minY: 20, maxY: 58 },
  { "1": [154,44], "2": [136,44], "3": [136,28], "4": [150,28], "5": [154,24],
    alpha: [150,40], beta: [146,44], gamma: [140,24], delta: [144,28], entrance: [154,58] },
  { stateQueen: queen.stateQueen, upperBishop: { piece: "bishopsB", start: "beta" }, lowerBishop: { piece: "bishopsB", start: "delta" } },
  [["stateQueen","1","Enter the upper gate."], ["upperBishop","alpha","Black defends the first pawn with Bα."],
    ["stateQueen","2","Cross the upper gate."], ["upperBishop","beta","Restore the upper bishop to β."],
    ["stateQueen","3","Enter the lower gate."], ["lowerBishop","gamma","Black defends the lower gate's first pawn with Bγ."],
    ["stateQueen","4","Cross the lower gate."], ["lowerBishop","delta","Restore the lower bishop to δ."],
    ["stateQueen","5","Turn onto the downward pipe, threatening its unguarded B crossing."]], "above", tempoEnd);

function transitionTurn(right, merger = false) {
  const line = localLine(`transition-${merger ? "merger" : "turn"}-${right ? "right" : "left"}`,
    `Transition ${merger ? "merger (turning route)" : "90° turn"} · ${right ? "left to right" : "right to left"}`,
    { minX: 0, maxX: 43, minY: 0, maxY: merger ? (right ? 46 : 45) : 25 },
    { "1": [right?15:29,15], "2": [right?29:15,15], alpha: [right?17:27,13], beta: [right?19:25,15],
      entrance: right ? [0,0] : [43,1], exit: right ? [43,1] : [0,0] }, queen, gateMoves, "below",
    "The local bishop is restored. White continues down the outgoing diagonal toward the destination state's entrance; that following move belongs to the next component.");
  line.approachDirection = [right?1:-1,1];
  line.source = "Draft Section 2.8, Figure 25 and Figure C13";
  if (merger) line.passThrough = { from: right ? [0,44] : [43,43], to: line.squares.exit,
    text: "The other incoming diagonal passes straight through this merger without stopping or moving its bishop. Its move ends at a later forcing component, not at this merger." };
  if (merger) line.nodes["step-0"].edges[0].text += ` ${line.passThrough.text}`;
  return line;
}

function transitionDeparture(right) {
  const line = localLine(`transition-departure-${right?"right":"left"}`,
    `Leave state · ${right?"right":"left"}-going transition`,
    { minX: 0, maxX: right?43:31, minY: 0, maxY: right?80:81 },
    { "1": [22,37], "2": [22,57], alpha: [20,39], beta: [22,41], entrance: [22,0], exit: right?[43,78]:[0,79] },
    queen, gateMoves, "below", "The bishop is restored. White leaves along the upward diagonal towards the next state. This non-WHITE variant has no repeat-state choice.");
  line.blocks = { component: { minX: 14,maxX: 28,minY: 30,maxY: 61 } };
  line.labels = { "2": "2′" };
  line.source = "Draft Section 2.8, Figures 22, C10 and C11";
  return line;
}

function transitionArrival(right) {
  const line = localLine(`transition-arrival-${right?"right":"left"}`,
    `Enter state · arriving from ${right?"right":"left"}`,
    { minX: 0,maxX: 43,minY: 0,maxY: 37 },
    { "1": [right?31:13,22], "2": [22,22], alpha: [right?30:14,20], beta: [right?28:16,22],
      entrance: right?[43,34]:[0,35], exit: [22,0] }, queen, gateMoves, "above",
    "The bishop is restored. White can continue down through the open bishop lock into the destination state. Its current-state indicator changes only upon entering that state, not here in the transition area.");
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
  const line={...base,id:`transition-white-departure-${right?"right":"left"}`,title:"WHITE input · repeat or continue",
    bounds:{minX:0,maxX:43,minY:0,maxY:right?80:81},
    squares:{...base.squares,repeat:[22,49],"3":[39,49],"4":[39,66],gamma:[31,56],delta:[39,64]},
    actors:{...queen,repeatBishop:{piece:"bishopsB",start:"delta"}},nodes:structuredClone(base.nodes)};
  line.nodes["step-2"].edges=[
    {...line.nodes["step-2"].edges[0],id:"white-continue",branch:"continue",text:"Finish WHITE input and leave for the next state."},
    {id:"white-repeat",actor:"stateQueen",to:"repeat",branch:"repeat",next:"repeat-restore",block:"component",text:"Choose to repeat this WHITE state. The next traversal will add one more to the register."},
  ];
  line.nodes["repeat-restore"]={edges:[{id:"repeat-beta",actor:"bishop",to:"beta",next:"repeat-enter",block:"component",text:"Black restores the first bishop."}]};
  line.nodes["repeat-enter"]={edges:[{id:"repeat-3",actor:"stateQueen",to:"3",next:"repeat-gamma",block:"corridor",text:"Enter the horizontal repeat corridor's gate."}]};
  line.nodes["repeat-gamma"]={edges:[{id:"repeat-gamma",actor:"repeatBishop",to:"gamma",next:"repeat-cross",block:"corridor",text:"Black defends the corridor's first pawn."}]};
  line.nodes["repeat-cross"]={edges:[{id:"repeat-4",actor:"stateQueen",to:"4",next:"repeat-delta",block:"corridor",text:"Cross the gate onto the horizontal corridor returning to this state."}]};
  line.nodes["repeat-delta"]={edges:[{id:"repeat-delta",actor:"repeatBishop",to:"delta",next:"repeat-complete",block:"corridor",text:"Black restores the corridor bishop. Continue horizontally to the same state's entrance."}]};
  line.nodes.complete.text="The bishop is restored. White has chosen to finish this input and can continue along the upward diagonal toward the next state.";
  line.nodes["repeat-complete"]={edges:[],text:"Both bishops are restored. White has chosen another increment and can return along the horizontal corridor to the same state; that increment has not happened yet."};
  line.blocks={...base.blocks,corridor:{minX:30,maxX:47,minY:45,maxY:71}};
  line.labels={...base.labels,repeat:"2"};
  line.sequenceLength=null;
  return line;
}

const whiteRepeatArrival={...transitionArriveLeft,id:"transition-white-repeat-arrival",title:"WHITE input · return to same state",squares:{...transitionArriveLeft.squares,entrance:[0,22],i23:[8,22],k23:[10,22]},nodes:structuredClone(transitionArriveLeft.nodes),approachDirection:[1,0],approach:"left"};
whiteRepeatArrival.nodes["step-0"].edges[0].alternatives=["i23","k23"];

const fiftySquares = { "1":[4,33], "2":[22,33], "3":[22,21], "4":[18,21], "4′":[12,21], "5":[4,21],
  alpha:[8,29], beta:[12,33], gamma:[30,25], delta:[24,19], epsilon:[14,17], zeta:[10,21], entrance:[4,43] };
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
export const fiftyGate = localLine("fifty-gate","50-move-rule gate",{minX:0,maxX:32,minY:0,maxY:43}, fiftySquares,
  {...fiftyActors,clockPawn:{piece:"pawnsW",external:true}},
  [["stateQueen","1","Enter the 50-move-rule gate."],["upperBishop","alpha","Black defends with Bα."],
    ["clockPawn",{offset:[0,1]},"Advance the outside white pawn exactly one square, resetting the 50-move clock."],
    ["rightBishop","gamma","Black defends with Bγ."],...fiftyTail],"above","The clock is reset and every local bishop is restored. Continue into the state.");
export const fiftyStart = localLine("fifty-start","50-move-rule gate · initial position",fiftyGate.bounds,fiftySquares,
  {...fiftyActors,upperBishop:{piece:"bishopsB",start:"alpha"},rightBishop:{piece:"bishopsB",start:"gamma"}},
  fiftyTail,"below","The initial gate is complete. Continue into the starting state; later visits use the full gate including the outside pawn move.");
fiftyStart.approachDirection = [1,0];
fiftyStart.requiredQueenStart = "1";
fiftyStart.initialQueenSquare = "1";
fiftyStart.restoredActors = {upperBishop:"beta",rightBishop:"delta",lowerBishop:"zeta"};
for (const line of [fiftyGate,fiftyStart]) {
  const edge=Object.values(line.nodes).flatMap(node=>node.edges).find(edge=>edge.to==="4");
  edge.alternatives=["4′"];
  edge.text="Move to square 4 (or 4′), threatening the lower gate's critical pawn.";
}
// START's static template has shifted bishops. After its first traversal the
// ordinary, restored configuration is represented by sparse overrides instead.
export const fiftyRevisit = {...fiftyGate,id:"fifty-revisit",entryChanges:{alpha:null,beta:"bishopsB",gamma:null,delta:"bishopsB"}};

export const componentLineBindings = [
  { id: "inc-middle-down-right", source: "Misc/INC State Middle.txt", offset: [132, 0], label: "Right downward gate", line: downwardGate },
  { id: "inc-middle-down-left", source: "Misc/INC State Middle.txt", offset: [44, 0], label: "Left downward gate", line: downwardGate },
  { id: "inc-middle-up-right", source: "Misc/INC State Middle.txt", offset: [88,0], label: "Right upward gate", line: upwardGate },
  { id: "inc-middle-up-left", source: "Misc/INC State Middle.txt", offset: [0,0], label: "Left upward gate", line: upwardGate },
  { id: "inc-bottom-turn-right", source: "State Caps/INC State Bottom.txt", offset: [0,0], label: "Right bottom U-turn", line: bottomTurn },
  { id: "inc-bottom-turn-left", source: "State Caps/INC State Bottom.txt", offset: [-88,0], label: "Left bottom U-turn", line: bottomTurn },
  { id: "inc-top-turn", source: "State Caps/INC State Top.txt", offset: [0,0], label: "Top U-turn", line: topTurn },
  { id: "inc-entrance", source: "State Caps/INC State Top.txt", offset: [0,0], label: "INC entrance", line: incEntrance },
  {id:"fifty-gate",source:"Transitions/50-Move-Rule Gate .txt",offset:[0,0],label:"50-move-rule gate",line:fiftyGate},
  {id:"fifty-start",source:"Transitions/50-Move-Rule Gate-START.txt",offset:[0,0],label:"50-move-rule gate · initial position",line:fiftyStart},
  ...[
    ["transition-turn-right","Diagonal Turn-R.txt","Transition turn · left to right",transitionRightTurn],
    ["transition-turn-left","Diagonal Turn-L.txt","Transition turn · right to left",transitionLeftTurn],
    ["transition-merger-right","Diagonal Merger-R.txt","Transition merger · turning right",transitionRightMerger],
    ["transition-merger-left","Diagonal Merger-L.txt","Transition merger · turning left",transitionLeftMerger],
    ["transition-depart-right","Transition Entrance-R.txt","Leave state · right-going transition",transitionDepartRight],
    ["transition-depart-left","Transition Entrance-L.txt","Leave state · left-going transition",transitionDepartLeft],
    ["transition-arrive-left","Transition Exit-L.txt","Enter state · from left",transitionArriveLeft],
    ["transition-arrive-right","Transition Exit-R.txt","Enter state · from right",transitionArriveRight],
    ["transition-arrive-both-left","Transition Exit.txt","Enter state · two-sided block, from left",transitionArriveLeft],
    ["transition-arrive-both-right","Transition Exit.txt","Enter state · two-sided block, from right",transitionArriveRight],
  ].map(([id,source,label,line])=>({id,source:`Transitions/${source}`,offset:[0,0],label,
    line: source === "Transition Exit-L.txt" ? {...line,bounds:{...line.bounds,maxX:24}}
      : source === "Transition Exit-R.txt" ? {...line,bounds:{...line.bounds,maxY:36}} : line})),
  ...[true,false].map(right=>({id:`transition-depart-white-${right?"right":"left"}`,source:`Transitions/Transition Entrance-${right?"R":"L"} with White Input.txt`,offset:[0,0],label:"WHITE departure · repeat or continue",line:whiteDeparture(right)})),
  ...["Transition Exit","Transition Exit-R","Transition Exit-L","Transition Exit-START"].flatMap(source=>{
    const repeat={id:`transition-arrive-white-repeat-${source}`,source:`Transitions/${source} with White Input.txt`,offset:[0,0],label:"WHITE repeat · enter same state",line:whiteRepeatArrival};
    const directions=source.endsWith("-START")?[]:source.endsWith("-L")?[false]:source.endsWith("-R")?[true]:[false,true];
    return [repeat,...directions.map(right=>({...repeat,id:`transition-arrive-white-${source}-${right?"right":"left"}`,label:`Enter WHITE state · from ${right?"right":"left"}`,line:right?transitionArriveRight:transitionArriveLeft}))];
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

export function linesForComponents(components, templates) {
  return components.flatMap((component) => componentLineBindings
    .filter((binding) => templates[component[1]]?.source === binding.source)
    .map((binding) => bindComponentLine(component, templates, binding)));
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
    if (isIncrement) validateIncrementEntry(instance, actors, game.history);
    if (instance.line.entry === "instruction") validateInstructionEntry(instance,actors,game.history);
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
    const changed = validateMoves ? new Set([...game.removed, ...game.dynamic.keys()]) : [];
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
    this.actors = structuredClone(this.initialActors);
    this.node = this.instance.line.start;
    this.steps = 0;
    this.lastEdge = null;
    this.paused = null;
    this.deviation = null;
    this.selectedBranch = null;
    if (this.game.history.length < this.baseLength || (this.baseLength && this.game.history[this.baseLength - 1] !== this.baseTail)) {
      this.paused = "The game was rewound before this line's entry. Attach again.";
      return;
    }
    for (const move of this.game.history.slice(this.baseLength)) {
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
      this.actors[edge.actor] = [...move.to];
      if (edge.branch) this.selectedBranch = edge.branch;
      this.node = edge.next;
      this.lastEdge = edge;
      this.steps += 1;
    }
  }

  get choices() { return this.paused || this.game.outcome ? [] : this.instance.line.nodes[this.node].edges.map((edge) => this.resolve(edge)); }
  get complete() { return !this.paused && this.choices.length === 0; }
  get explanation() { return outcomeText(this.game.outcome) ?? this.paused ?? this.instance.line.nodes[this.node].text ?? this.choices[0]?.edge.text; }

  get needsInput() { return !this.paused && !this.game.outcome && this.instance.line.nodes[this.node].edges.some(edge=>edge.to?.input); }

  async next(edgeId = null, input = null) {
    if (this.busy) return { ok: false, message: "A playback move is already being checked." };
    this.sync();
    if (this.paused || this.complete) return { ok: false, message: this.explanation };
    if (this.needsInput && input === null) return {ok:false,message:"Choose a nonnegative Black input before continuing."};
    const choices = this.instance.line.nodes[this.node].edges.map(edge=>this.resolve(edge,input ?? this.inputValue));
    const choice = edgeId ? choices.find(({ edge }) => edge.id === edgeId) : choices.length === 1 || choices.every(move=>move.edge.equivalent) ? choices[0] : null;
    if (!choice) return { ok: false, message: "Choose a recorded continuation." };
    this.busy = true;
    try {
      if(this.validateMoves && choice.edge.capture && await this.game.pieceAt(...choice.to)!==choice.edge.capture)
        return {ok:false,message:"The recorded capture target is not in its required position."};
      const result = this.validateMoves ? await this.game.move(choice.from, choice.to)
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
