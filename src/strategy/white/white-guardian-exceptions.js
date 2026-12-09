// Small authored exceptions to the generic White capture roles. Coordinates
// are local to the named template, never global board coordinates. Keep the
// matching human-readable explanations in docs/white-guardian-exceptions.md.
export const WHITE_GUARDIAN_EXCEPTION_VERSION=5;
const entrance=/^transitions\/transition_entrance_[rl](?:_with_white_input)?\.txt$/;

// Permission for an otherwise eligible physical capture. Unlike the standing
// obligations below, this square never requests a capture after an unrelated move.
export function unrestrictedWhiteCaptureSquares(source,parts=null) {
  return (parts??[{source,offset:[0,0]}]).filter(part=>part.source==="state_blocks/jz.txt")
    .map(({offset:[x,y]})=>[x+52,y+43]);
}

export function isUnrestrictedWhiteCaptureSquare(square,policy) {
  return policy?.unrestrictedCaptureSquares?.some(([x,y])=>x===square[0]&&y===square[1])??false;
}

// This is a target-square exception, independent of which eligible White
// guardian reaches it. The distinct stationary pawn at (23,12) stays excluded.
export function authoredWhiteCaptureExceptions(source,offset=[0,0]) {
  if(source==="state_blocks/black_input_gate.txt")return [78,79].map(y=>({id:y===78?"black-input-pawn-recapture":"black-input-pawn-recapture-79",
    to:[35+offset[0],y+offset[1]],targets:["pawnsB"],
    reason:`Immediately capture a Black pawn on Black-input square (35,${y}) before continuing a queen release.`,authority:"Author correction, 2026-11-05"}));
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
    reason:"This pawn must remain on (23,12) during ordinary guardian play; moving it would open a route for Black's local pawns. Legal terminal king captures and safe exposed-register defense have separate priority.",
    authority:"Author instruction, 2026-10-30"})),
  ...[[20,22],[24,22]].map(origin=>Object.freeze({id:"crossing-stationary-pawn",source:"transitions/crossing.txt",
    origin:Object.freeze(origin),piece:"pawnsW",role:"stationary-pawn",restriction:"never-capture",
    reason:`This Crossing pawn must remain on (${origin}) during ordinary guardian play, including when the crossing rook is available. Legal terminal king captures and safe exposed-register defense have separate priority.`,
    authority:"Author clarification, 2026-10-30"})),
  Object.freeze({id:"start-mobile-state-queen",source:"transitions/fifty_move_rule_gate_start.txt",
    origin:Object.freeze([4,26]),piece:"queensW",role:"state-queen",restriction:"not-a-fixed-guardian",
    reason:"The state queen follows the machine route; it is not a fixed capture guardian. No guard overlay is assigned.",
    authority:"Manuscript main line and tracked state-queen identity"}),
]);

const exceptionsBySource = new Map();
for (const rule of whiteGuardianExceptions) {
  if (!exceptionsBySource.has(rule.source)) exceptionsBySource.set(rule.source, []);
  exceptionsBySource.get(rule.source).push(rule);
}

export function whiteGuardianException(source,origin,piece) {
  return exceptionsBySource.get(source)?.find(rule=>rule.piece===piece
    &&rule.origin[0]===origin[0]&&rule.origin[1]===origin[1])??null;
}

export function validateWhiteGuardianExceptions(templates) {
  for(const rule of whiteGuardianExceptions) {
    const template=templates.find(item=>item.source===rule.source);
    if(!template?.pieces.some(([x,y,piece])=>x===rule.origin[0]&&y===rule.origin[1]&&piece===rule.piece))
      throw new Error(`White guardian exception ${rule.id} no longer matches ${rule.source} at (${rule.origin}).`);
  }
}
