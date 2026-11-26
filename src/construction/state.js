export const State = Object.freeze({
  WHITE_IO: "readwhite",
  JZ_DEC: "jump if zero & decrement",
  INC: "increment",
  BLACK_IO: "readblack",
  HALT: "halt",
  DEC: "decrement",
  JZ: "jump if zero",
});

export const STATE_NAMES = new Map(Object.entries(State).map(([name, value]) => [value, name]));

export function formatState(state) {
  return `<State.${STATE_NAMES.get(state)}: '${state}'>`;
}
