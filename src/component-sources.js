// Filesystem component names are canonical. Historical source identifiers remain
// aliases solely for saved audit/review compatibility; they never grant approvals.
export const COMPONENT_SOURCE_ALIASES = Object.freeze({
  "Misc/Black Input State Middle.txt": "misc/black_input_state_middle.txt",
  "Misc/HALT State Middle.txt": "misc/halt_state_middle.txt",
  "Misc/INC State Middle.txt": "misc/inc_state_middle.txt",
  "Misc/JZDEC State Middle.txt": "misc/jzdec_state_middle.txt",
  "Misc/Pipe Quantum.txt": "misc/pipe_quantum.txt",
  "Misc/Pipe-L (leak).txt": "misc/pipe_l_leak.txt",
  "Misc/Pipe-L (no leak).txt": "misc/pipe_l_no_leak.txt",
  "Misc/Pipe-R (leak).txt": "misc/pipe_r_leak.txt",
  "Misc/Pipe-R (no leak).txt": "misc/pipe_r_no_leak.txt",
  "Misc/Wall Bottom Left Corner.txt": "misc/wall_bottom_left_corner.txt",
  "Misc/Wall Bottom Right Corner.txt": "misc/wall_bottom_right_corner.txt",
  "Misc/Wall Hole-L.txt": "misc/wall_hole_l.txt",
  "Misc/Wall Hole-R.txt": "misc/wall_hole_r.txt",
  "Misc/Wall Left T.txt": "misc/wall_left_t.txt",
  "Misc/Wall Right T.txt": "misc/wall_right_t.txt",
  "Misc/Wall Top Left Corner.txt": "misc/wall_top_left_corner.txt",
  "Misc/Wall Top Right Corner.txt": "misc/wall_top_right_corner.txt",
  "Misc/Wall horizontal.txt": "misc/wall_horizontal.txt",
  "Misc/Wall vertical.txt": "misc/wall_vertical.txt",
  "Single Pieces/Black Pawn.txt": "single_pieces/black_pawn.txt",
  "Single Pieces/Black Queen.txt": "single_pieces/black_queen.txt",
  "Single Pieces/White Pawn.txt": "single_pieces/white_pawn.txt",
  "Single Pieces/White Queen.txt": "single_pieces/white_queen.txt",
  "State Blocks/Black input gate.txt": "state_blocks/black_input_gate.txt",
  "State Blocks/Gate Bottom to Top.txt": "state_blocks/gate_bottom_to_top.txt",
  "State Blocks/Gate Top to Bottom.txt": "state_blocks/gate_top_to_bottom.txt",
  "State Blocks/JZ.txt": "state_blocks/jz.txt",
  "State Caps/Black Input State Bottom.txt": "state_caps/black_input_state_bottom.txt",
  "State Caps/Black Input State Top.txt": "state_caps/black_input_state_top.txt",
  "State Caps/HALT State Bottom.txt": "state_caps/halt_state_bottom.txt",
  "State Caps/HALT State Top.txt": "state_caps/halt_state_top.txt",
  "State Caps/INC State Bottom.txt": "state_caps/inc_state_bottom.txt",
  "State Caps/INC State Top.txt": "state_caps/inc_state_top.txt",
  "State Caps/JZDEC State Bottom.txt": "state_caps/jzdec_state_bottom.txt",
  "State Caps/JZDEC State Top.txt": "state_caps/jzdec_state_top.txt",
  "Transitions/50-Move-Rule Gate .txt": "transitions/fifty_move_rule_gate.txt",
  "Transitions/50-Move-Rule Gate-START.txt": "transitions/fifty_move_rule_gate_start.txt",
  "Transitions/Bishop Lock.txt": "transitions/bishop_lock.txt",
  "Transitions/Crossing.txt": "transitions/crossing.txt",
  "Transitions/Diagonal Merger-L.txt": "transitions/diagonal_merger_l.txt",
  "Transitions/Diagonal Merger-R.txt": "transitions/diagonal_merger_r.txt",
  "Transitions/Diagonal Pipe Quantum.txt": "transitions/diagonal_pipe_quantum.txt",
  "Transitions/Diagonal Turn-L.txt": "transitions/diagonal_turn_l.txt",
  "Transitions/Diagonal Turn-R.txt": "transitions/diagonal_turn_r.txt",
  "Transitions/Horizontal White Input Connector.txt": "transitions/horizontal_white_input_connector.txt",
  "Transitions/Transition Entrance-L with White Input.txt": "transitions/transition_entrance_l_with_white_input.txt",
  "Transitions/Transition Entrance-L.txt": "transitions/transition_entrance_l.txt",
  "Transitions/Transition Entrance-R with White Input.txt": "transitions/transition_entrance_r_with_white_input.txt",
  "Transitions/Transition Entrance-R.txt": "transitions/transition_entrance_r.txt",
  "Transitions/Transition Exit with White Input.txt": "transitions/transition_exit_with_white_input.txt",
  "Transitions/Transition Exit-L with White Input.txt": "transitions/transition_exit_l_with_white_input.txt",
  "Transitions/Transition Exit-L.txt": "transitions/transition_exit_l.txt",
  "Transitions/Transition Exit-R with White Input.txt": "transitions/transition_exit_r_with_white_input.txt",
  "Transitions/Transition Exit-R.txt": "transitions/transition_exit_r.txt",
  "Transitions/Transition Exit-START with White Input.txt": "transitions/transition_exit_start_with_white_input.txt",
  "Transitions/Transition Exit-START.txt": "transitions/transition_exit_start.txt",
  "Transitions/Transition Exit.txt": "transitions/transition_exit.txt"
});
const reverse = new Map(Object.entries(COMPONENT_SOURCE_ALIASES).map(([old,current])=>[current,old]));
export const canonicalComponentSource = source => Object.hasOwn(COMPONENT_SOURCE_ALIASES,source) ? COMPONENT_SOURCE_ALIASES[source] : source;
export const legacyComponentSource = source => reverse.get(source) ?? source;
const canonicalPairs = Object.entries(COMPONENT_SOURCE_ALIASES).sort((a,b)=>b[0].length-a[0].length);
const legacyPairs = canonicalPairs.map(([old,current])=>[current,old]).sort((a,b)=>b[0].length-a[0].length);
function references(value,pairs) {
  if(typeof value==='string') {if(!value.includes('/'))return value;for(const [from,to] of pairs)value=value.replaceAll(from,to);return value;}
  if(Array.isArray(value))return value.map(item=>references(item,pairs));
  if(value && typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[references(key,pairs),references(item,pairs)]));
  return value;
}
// Adapters return a copy without mutating the caller's saved evidence object.
export const canonicalComponentReferences = value => references(value,canonicalPairs);
// Hash the historical spelling so a filename-only change cannot revoke or
// manufacture geometry approvals, including existing browser-local reviews.
export const legacyComponentReferences = value => references(value,legacyPairs);
