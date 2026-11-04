// Small authored exceptions to the generic White capture roles. Coordinates
// are local to the named template, never global board coordinates. Keep the
// matching human-readable explanations in docs/white-guardian-exceptions.md.
export const WHITE_GUARDIAN_EXCEPTION_VERSION=3;
const entrance=/^transitions\/transition_entrance_[rl](?:_with_white_input)?\.txt$/;

// This is a target-square exception, independent of which eligible White
// guardian reaches it. The distinct stationary pawn at (23,12) stays excluded.
export function authoredWhiteCaptureExceptions(source,offset=[0,0]) {
  if(source==="state_blocks/black_input_gate.txt")return [{id:"black-input-pawn-recapture",to:[35+offset[0],78+offset[1]],targets:["pawnsB"],
    reason:"Capture a Black pawn on Black-input square (35,78) before continuing a queen release.",authority:"Author instruction, 2026-11-03"}];
  return entrance.test(source)?[{id:"transition-entrance-recapture",to:[13+offset[0],24+offset[1]],
    targets:["bishopsB","pawnsB"],reason:"Always capture a Black bishop or pawn on entrance square (13,24), including with the pawn from (12,23), even when defended.",
    authority:"Author instruction, 2026-11-03"}]:[];
}

export function isAuthoredWhiteCapture(move,exceptions=[]) {
  return move.piece?.endsWith("W")&&exceptions.some(rule=>rule.to[0]===move.to[0]&&rule.to[1]===move.to[1]&&rule.targets.includes(move.captured));
}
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

// An exact admission gate for the state queen's authored next route square.
// The release chooser still verifies the actual route, occupancy and safety.
// In particular, the separate mandatory (35,78) pawn capture never matches.
export function blackInputRouteCapture({source,stateQueen,guardianCapture,offset=[0,0]}={}) {
  if(source!=="state_blocks/black_input_gate.txt"||!Array.isArray(offset)||offset.length!==2||!offset.every(Number.isSafeInteger))return null;
  const at=(point,x,y)=>Array.isArray(point)&&point[0]===x+offset[0]&&point[1]===y+offset[1];
  const guardian=guardianCapture;
  if(!at(stateQueen,27,48)||!guardian?.ok||guardian.authoredCaptureException||guardian.piece!=="pawnsW"||guardian.captured!=="queensB"
    ||!at(guardian.from,30,43)||!at(guardian.to,31,44)||guardian.actorOrigin&&!at(guardian.actorOrigin,30,43))return null;
  return {from:[27+offset[0],48+offset[1]],to:[31+offset[0],44+offset[1]],piece:"queensW",captured:"queensB"};
}
