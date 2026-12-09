// The component reviews and local demos include the individual gates inside instructions.
// Assembled machines traverse those instructions through their full recorded lines.
import { bindComponentLine, machineComponentBindings, localLine, gateMoves, gateActors as queen } from "./machine-components.js";
export {
  bindComponentLine, ComponentPlayback, fiftyGate, fiftyStart, fiftyRevisit,
  transitionRightTurn, transitionLeftTurn, transitionRightMerger, transitionLeftMerger,
  transitionDepartRight, transitionDepartLeft, transitionArriveRight, transitionArriveLeft,
} from "./machine-components.js";

export const downwardGate = {
  id: "ordinary-downward-gate",
  title: "Downward one-way gate",
  source: "Draft Figure 5 (embedded gate geometry)",
  bounds: { minX: 0, maxX: 30, minY: 0, maxY: 29 },
  squares: { "1": [22, 17], "2": [8, 17], alpha: [18, 13], beta: [14, 17] },
  demoQueenStart: [22,29],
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
  ...downwardGate, id: "ordinary-upward-gate", title: "Upward one-way gate", approach: "below",
  squares: { "1": [8,17], "2": [22,17], alpha: [12,13], beta: [16,17] },
  demoQueenStart: [8,0],
  nodes: {
    enter: { edges: [{ id: "queen-1", actor: "stateQueen", to: "1", next: "defend-left", text: "Enter the upward gate and threaten the left critical pawn." }] },
    "defend-left": { edges: [{ id: "bishop-alpha", actor: "bishop", to: "alpha", next: "cross", text: "Black defends the left pawn with Bα, opening the cross-gate move." }] },
    cross: { edges: [{ id: "queen-2", actor: "stateQueen", to: "2", next: "defend-right", text: "Cross to square 2 and threaten the right critical pawn." }] },
    "defend-right": { edges: [{ id: "bishop-beta", actor: "bishop", to: "beta", next: "complete", text: "Return the bishop to β, restoring the gate." }] },
    complete: { edges: [], text: "Upward gate complete: the bishop is restored and the state queen can continue up the outgoing pipe." },
  },
};

const tempoEnd = "All local bishops are restored. The state queen now looks along the outgoing pipe. Black must next guard its critical crossing with the appropriate register queen; that outside reply belongs to the enclosing instruction, not this isolated demo.";
export const bottomTurn = localLine("bottom-u-turn", "Tempo-losing bottom U-turn",
  { minX: 94, maxX: 142, minY: 10, maxY: 54 },
  { "1": [140,16], "2": [122,16], "3": [96,42], alpha: [136,12], beta: [132,16] }, queen,
  [...gateMoves, ["stateQueen", "3", "Make the diagonal U-turn. This gives Black a tempo to guard the next register-block crossing."]], "above", tempoEnd, [140,54]);
export const topTurn = localLine("top-u-turn", "Tempo-losing top U-turn",
  { minX: 64, maxX: 112, minY: 0, maxY: 42 },
  { "1": [110,40], "2": [92,40], "3": [66,14], alpha: [106,36], beta: [102,40] }, queen,
  [...gateMoves, ["stateQueen", "3", "Make the diagonal U-turn. This gives Black a tempo to guard the next logic-block crossing."]], "below", tempoEnd, [110,0]);
export const incEntrance = localLine("inc-entrance", "Tempo-losing downward one-way gate set",
  { minX: 134, maxX: 156, minY: 17, maxY: 52 },
  { "1": [154,40], "2": [136,40], "3": [136,25], "4": [150,25], "5": [154,21],
    alpha: [150,36], beta: [146,40], gamma: [140,21], delta: [144,25] },
  { stateQueen: queen.stateQueen, upperBishop: { piece: "bishopsB", start: "beta" }, lowerBishop: { piece: "bishopsB", start: "delta" } },
  [["stateQueen","1","Enter the upper gate."], ["upperBishop","alpha","Black defends the first pawn with Bα."],
    ["stateQueen","2","Cross the upper gate."], ["upperBishop","beta","Restore the upper bishop to β."],
    ["stateQueen","3","Enter the lower gate."], ["lowerBishop","gamma","Black defends the lower gate's first pawn with Bγ."],
    ["stateQueen","4","Cross the lower gate."], ["lowerBishop","delta","Restore the lower bishop to δ."],
    ["stateQueen","5","Turn onto the downward pipe, threatening its unguarded B crossing."]], "above", tempoEnd, [154,52]);

export const componentLineBindings = [
  { id: "inc-middle-down-right", source: "misc/inc_state_middle.txt", offset: [132, 0], label: "Right downward gate", line: downwardGate },
  { id: "inc-middle-down-left", source: "misc/inc_state_middle.txt", offset: [44, 0], label: "Left downward gate", line: downwardGate },
  { id: "inc-middle-up-right", source: "misc/inc_state_middle.txt", offset: [88,0], label: "Right upward gate", line: upwardGate },
  { id: "inc-middle-up-left", source: "misc/inc_state_middle.txt", offset: [0,0], label: "Left upward gate", line: upwardGate },
  { id: "inc-bottom-turn-right", source: "state_caps/inc_state_bottom.txt", offset: [0,0], label: "Right bottom U-turn", line: bottomTurn },
  { id: "inc-bottom-turn-left", source: "state_caps/inc_state_bottom.txt", offset: [-88,0], label: "Left bottom U-turn", line: bottomTurn },
  { id: "inc-top-turn", source: "state_caps/inc_state_top.txt", offset: [0,0], label: "Top U-turn", line: topTurn },
  { id: "inc-entrance", source: "state_caps/inc_state_top.txt", offset: [0,0], label: "INC entrance", line: incEntrance },
  ...machineComponentBindings,
];

export function linesForComponents(components, templates) {
  return components.flatMap((component) => componentLineBindings
    .filter((binding) => templates[component[1]]?.source === binding.source)
    .map((binding) => bindComponentLine(component, templates, binding)));
}
