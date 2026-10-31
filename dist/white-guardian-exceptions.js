// Small authored exceptions to the generic White capture roles. Coordinates
// are local to the named template, never global board coordinates. Keep the
// matching human-readable explanations in docs/white-guardian-exceptions.md.
export const WHITE_GUARDIAN_EXCEPTION_VERSION=1;
export const whiteGuardianExceptions=Object.freeze([
  ...[
    "transitions/transition_entrance_r.txt",
    "transitions/transition_entrance_l.txt",
    "transitions/transition_entrance_r_with_white_input.txt",
    "transitions/transition_entrance_l_with_white_input.txt",
  ].map(source=>Object.freeze({id:"transition-entrance-stationary-pawn",source,
    origin:Object.freeze([23,12]),piece:"pawnsW",role:"stationary-pawn",restriction:"never-capture",
    reason:"This pawn must remain on (23,12). It never captures; moving it would open a route for Black's local pawns.",
    authority:"Author instruction, 2026-10-30"})),
  ...[[20,22],[24,22]].map(origin=>Object.freeze({id:"crossing-stationary-pawn",source:"transitions/crossing.txt",
    origin:Object.freeze(origin),piece:"pawnsW",role:"stationary-pawn",restriction:"never-capture",
    reason:`This Crossing pawn must remain on (${origin}). It never captures, including captures of the crossing rook.`,
    authority:"Author clarification, 2026-10-30"})),
  Object.freeze({id:"start-mobile-state-queen",source:"transitions/fifty_move_rule_gate_start.txt",
    origin:Object.freeze([4,26]),piece:"queensW",role:"state-queen",restriction:"not-a-fixed-guardian",
    reason:"The state queen follows the machine route; it is not a fixed capture guardian. No guard overlay is assigned.",
    authority:"Manuscript main line and tracked state-queen identity"}),
]);

export function whiteGuardianException(source,origin,piece) {
  return whiteGuardianExceptions.find(rule=>rule.source===source && rule.piece===piece
    &&rule.origin[0]===origin[0]&&rule.origin[1]===origin[1])??null;
}

export function validateWhiteGuardianExceptions(templates) {
  for(const rule of whiteGuardianExceptions) {
    const template=templates.find(item=>item.source===rule.source);
    if(!template?.pieces.some(([x,y,piece])=>x===rule.origin[0]&&y===rule.origin[1]&&piece===rule.piece))
      throw new Error(`White guardian exception ${rule.id} no longer matches ${rule.source} at (${rule.origin}).`);
  }
}
