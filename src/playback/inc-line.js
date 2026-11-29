import { machineSnapshot, registerGuidesFor } from "./abstract-machine.js";
import { valueAtCoordinate } from "../ui/guide-math.js";

const TOP = "state_caps/inc_state_top.txt";
const MIDDLE = "misc/inc_state_middle.txt";
const BOTTOM = "state_caps/inc_state_bottom.txt";
const DELAY = "state_blocks/gate_bottom_to_top.txt";
const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];
const cache = new WeakMap();

// Work from the linear-size component overview, never the pipe atoms/chunks.
export function incrementLines(manifest, templates) {
  const cached = cache.get(manifest);
  if (cached?.templates === templates) return cached.lines;
  const overview = manifest.overview?.components ?? [];
  const byState = new Map();
  for (const [template, x, y, states] of overview) {
    const source = templates[template]?.source;
    if (![TOP, MIDDLE, BOTTOM, DELAY].includes(source)) continue;
    for (const state of states ?? []) {
      if (!byState.has(state)) byState.set(state, []);
      byState.get(state).push([0, template, x, y]);
    }
  }
  const lines = (manifest.states ?? [])
    .filter((state) => ["increment", "readwhite"].includes(state[6]?.[0]))
    .flatMap((state) => {
      const parts = byState.get(state[0]) ?? [];
      const find = (source) =>
        parts.find((part) => templates[part[1]].source === source);
      const top = find(TOP),
        middle = find(MIDDLE),
        bottom = find(BOTTOM);
      if (!top || !middle || !bottom) return [];
      return [
        bindIncrement(
          manifest,
          templates,
          state,
          top,
          middle,
          bottom,
          parts
            .filter((part) => templates[part[1]].source === DELAY)
            .sort((a, b) => a[3] - b[3]),
        ),
      ];
    });
  cache.set(manifest, { templates, lines });
  return lines;
}

function bindIncrement(
  manifest,
  templates,
  state,
  top,
  middle,
  bottom,
  delays,
) {
  const origin = top.slice(2),
    squares = {},
    blocks = {},
    actors = {
      stateQueen: { piece: "queensW", external: true },
      registerQueen: { piece: "queensB", external: true },
    },
    sequence = [];
  const put = (name, part, point) => {
    squares[name] = [
      part[2] + point[0] - origin[0],
      part[3] + point[1] - origin[1],
    ];
    return name;
  };
  const block = (id, part, [minX, maxX, minY, maxY]) => {
    blocks[id] = {
      minX: part[2] + minX - origin[0],
      maxX: part[2] + maxX - origin[0],
      minY: part[3] + minY - origin[1],
      maxY: part[3] + maxY - origin[1],
    };
  };
  block("entry", top, [134, 156, 17, 52]);
  block("exit", top, [6, 24, 19, 52]);
  block("top-turn", top, [64, 112, 0, 42]);
  block("bottom-right", bottom, [94, 142, 10, 54]);
  block("bottom-left", bottom, [6, 54, 10, 54]);
  for (const [id, x] of [
    ["down-right", 132],
    ["down-left", 44],
    ["up-right", 88],
    ["up-left", 0],
  ])
    block(id, middle, [x, x + 30, 0, 29]);
  delays.forEach((part, index) =>
    block(`delay-${index}`, part, [0, 29, 0, 44]),
  );
  const move = (actor, to, text, phase, cameraBlock) =>
    sequence.push({ actor, to, text, phase, block: cameraBlock });
  const gate = (id, part, first, second, bishop, alpha, phase) => {
    const beta = put(`${id}-beta`, part, bishop);
    const cameraBlock = id.startsWith("entry-")
      ? "entry"
      : id.startsWith("exit-")
        ? "exit"
        : id.startsWith("delay-")
          ? id.split("-").slice(0, 2).join("-")
          : id;
    actors[id] = { piece: "bishopsB", start: beta };
    move(
      "stateQueen",
      put(`${id}-1`, part, first),
      `${phase}: enter the gate and threaten its first critical pawn.`,
      phase,
      cameraBlock,
    );
    move(
      id,
      put(`${id}-alpha`, part, alpha),
      "Black's local bishop defends the first pawn and opens the cross-gate move.",
      phase,
      cameraBlock,
    );
    move(
      "stateQueen",
      put(`${id}-2`, part, second),
      "Cross the gate, threatening the second critical pawn.",
      phase,
      cameraBlock,
    );
    move(
      id,
      beta,
      "Return the local bishop to its starting square; this gate is restored.",
      phase,
      cameraBlock,
    );
  };
  const registerIndex = state[6][1],
    name = `R${registerIndex + 1}`;
  const tempo = (id, part, square, ray, phase) => {
    const cameraBlock = sequence.at(-1).block;
    move(
      "stateQueen",
      put(id, part, square),
      `${phase}: the queen now looks along the next pipe and threatens its unguarded critical crossing.`,
      phase,
      cameraBlock,
    );
    move(
      "registerQueen",
      { ray },
      `Move the ${name} queen onto ${ray === "C" ? `R'${registerIndex + 1}` : ray === "R" ? name : ray} to guard that crossing. The other register queens stay on their diagonals.`,
      phase,
      cameraBlock,
    );
  };
  gate(
    "entry-upper",
    top,
    [154, 40],
    [136, 40],
    [146, 40],
    [150, 36],
    "Downward one-way gate set",
  );
  gate(
    "entry-lower",
    top,
    [136, 25],
    [150, 25],
    [144, 25],
    [140, 21],
    "Downward one-way gate set",
  );
  tempo("B-tempo", top, [154, 21], "B", "Ri → B");
  gate(
    "down-right",
    middle,
    [154, 17],
    [140, 17],
    [146, 17],
    [150, 13],
    "Downward logic-to-register gate",
  );
  gate(
    "bottom-right",
    bottom,
    [140, 16],
    [122, 16],
    [132, 16],
    [136, 12],
    "Bottom right U-turn",
  );
  tempo("C-tempo", bottom, [96, 42], "C", "B → R'i");
  gate(
    "up-right",
    middle,
    [96, 17],
    [110, 17],
    [104, 17],
    [100, 13],
    "Upward register-to-logic gate",
  );
  gate(
    "top-turn",
    top,
    [110, 40],
    [92, 40],
    [102, 40],
    [106, 36],
    "Top U-turn",
  );
  tempo("A-tempo", top, [66, 14], "A", "R'i → A");
  gate(
    "down-left",
    middle,
    [66, 17],
    [52, 17],
    [58, 17],
    [62, 13],
    "Downward logic-to-register gate",
  );
  gate(
    "bottom-left",
    bottom,
    [52, 16],
    [34, 16],
    [44, 16],
    [48, 12],
    "Bottom left U-turn",
  );
  tempo("R-tempo", bottom, [8, 42], "R", "A → Ri (+1)");
  for (const [index, delay] of delays.entries()) {
    gate(
      `delay-${index}-lower`,
      delay,
      [22, 17],
      [8, 17],
      [14, 17],
      [18, 13],
      "50-move rule clock delay gate set",
    );
    gate(
      `delay-${index}-upper`,
      delay,
      [8, 32],
      [22, 32],
      [16, 32],
      [12, 28],
      "50-move rule clock delay gate set",
    );
  }
  gate(
    "up-left",
    middle,
    [8, 17],
    [22, 17],
    [16, 17],
    [12, 13],
    "Final register-to-logic gate",
  );
  gate(
    "exit-lower",
    top,
    [22, 25],
    [8, 25],
    [14, 25],
    [18, 21],
    "Upward one-way gate set",
  );
  gate(
    "exit-upper",
    top,
    [8, 40],
    [22, 40],
    [16, 40],
    [12, 36],
    "Upward one-way gate set",
  );
  const nodes = Object.fromEntries(
    sequence.map((edge, index) => [
      `step-${index}`,
      {
        phase: edge.phase,
        edges: [
          {
            ...edge,
            id: `inc-${index}`,
            next:
              index + 1 === sequence.length ? "complete" : `step-${index + 1}`,
          },
        ],
      },
    ]),
  );
  const white = state[6][0] === "readwhite";
  nodes.complete = {
    edges: [],
    text: `${name} has increased by one and all local bishops are restored.${white ? " At the state departure, White can repeat this state or continue to the next state." : " Continue through the transition to the next state."}`,
  };
  const bounds = {
    minX: 0,
    maxX: templates[top[1]].width - 1,
    minY: bottom[3] - origin[1],
    maxY: templates[top[1]].height - 1,
  };
  const line = {
    id: white ? "white-increment-traversal" : "increment-traversal",
    title: `${white ? "WHITE input · increment" : "INC"} ${name}`,
    bounds,
    blocks,
    squares,
    demoQueenStart: [154, templates[top[1]].height - 1],
    actors,
    nodes,
    start: "step-0",
    sequenceLength: sequence.length,
    entry: "increment",
    registerIndex,
    source: "Draft Section 2.4, Figure 12; gates in Figures 5 and C1–C6",
  };
  const instance = {
    key: `INC:${state[0]}:${origin}`,
    component: top,
    origin,
    line,
    binding: {
      id: "increment-traversal",
      source: TOP,
      label: `Complete INC ${name} traversal`,
      line,
    },
    manifest,
    state,
    square(name) {
      const point = squares[name];
      if (!point) throw new Error(`Unknown INC square ${name}.`);
      const world = point.map((value, index) => value + origin[index]);
      if (!world.every(Number.isSafeInteger))
        throw new Error("INC coordinates are outside the exact integer range.");
      return world;
    },
  };
  return instance;
}

function onRay(ray, point) {
  if (!ray || !point) return false;
  const t = ray[2]
    ? (point[0] - ray[0]) / ray[2]
    : (point[1] - ray[1]) / ray[3];
  return (
    Number.isSafeInteger(t) &&
    t >= 0 &&
    point[0] === ray[0] + t * ray[2] &&
    point[1] === ray[1] + t * ray[3]
  );
}

export function instructionRegisterRay(instance, type) {
  const group = instance.manifest.registerRays[type];
  if (!group) return null;
  if (type === "R" || type === "C") return group[group.length - 1 - instance.line.registerIndex];
  if (["JA", "JB", "S"].includes(type)) return group.find(ray => ray[5] === instance.state?.[0]);
  return group[0];
}

// The outside route uses the lower horizontal and left vertical corridors.
export function registerDestination(
  instance,
  from,
  type,
  horizontal = ["B", "C", "JB", "S"].includes(type),
) {
  const ray = instructionRegisterRay(instance,type);
  if (!ray) throw new Error(`The ${type} diagonal is unavailable.`);
  const axis = horizontal ? 1 : 0,
    other = 1 - axis;
  const t = (from[axis] - ray[axis]) / ray[axis + 2];
  const to = [...from];
  to[other] = ray[other] + t * ray[other + 2];
  if (!to.every(Number.isSafeInteger) || !onRay(ray, to) || same(from, to))
    throw new Error(
      "The register move has no exact destination on the required outside diagonal.",
    );
  return to;
}

export function validateRegisterEntry(instance, actors, history) {
  const snapshot = machineSnapshot(instance.manifest, history);
  const index = instance.line.registerIndex;
  if (
    !same(snapshot.positions[0], actors.stateQueen) ||
    !same(snapshot.positions[index + 1], actors.registerQueen)
  ) {
    throw new Error(
      "Follow the designated state queen and this state's register queen, not another queen.",
    );
  }
  const guides = registerGuidesFor(instance.manifest);
  if (
    guides.length !== 3 ||
    guides.some(
      (guide, register) => !onRay(guide.ray, snapshot.positions[register + 1]),
    )
  ) {
    throw new Error(
      "All three register queens must start on their own Ri diagonals.",
    );
  }
  const guide = guides[index];
  if (!onRay(guide?.ray, actors.registerQueen))
    throw new Error(
      "The active register queen must start on its own Ri diagonal.",
    );
  if (
    valueAtCoordinate(
      guide.base,
      guide.ray.slice(2, 4),
      guide.spacing,
      ...actors.registerQueen,
      guide.continuous,
    ) === null
  )
    throw new Error("The register queen must encode a valid labelled value.");
}

export function validateIncrementEntry(instance, actors, history) {
  validateRegisterEntry(instance, actors, history);
  const guide = registerGuidesFor(instance.manifest)[
    instance.line.registerIndex
  ];
  let final = actors.registerQueen;
  for (const type of ["B", "C", "A", "R"])
    final = registerDestination(instance, final, type);
  if (
    !same(
      final,
      guide.ray
        .slice(2, 4)
        .map((step, axis) => actors.registerQueen[axis] + step * guide.spacing),
    )
  ) {
    throw new Error(
      "This position's diagonal spacing does not implement the recorded increment.",
    );
  }
}
