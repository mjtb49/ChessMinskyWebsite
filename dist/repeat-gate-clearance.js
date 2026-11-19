const critical = [38,41], bridge = [36,41], wall = [27,32];
const same = (a,b) => a && b && a[0] === b[0] && a[1] === b[1];

export function isWhiteRepeatGateEntrance(source) {
  return source === "transitions/transition_entrance_r_with_white_input.txt" ||
    source === "transitions/transition_entrance_l_with_white_input.txt";
}

// Follow the surviving state queen backwards. Another queen taking the pawn
// cannot start her route, even if both queens have since returned home.
export function hasRepeatGateCapture(history,stateQueen) {
  let at = stateQueen;
  for (let i = history.length - 1; at && i >= 0; i--) {
    const move = history[i];
    if (!same(move.to,at)) continue;
    if (move.piece !== "queensW" || !move.from) return false;
    if (move.captured === "pawnsB" && same(move.to,critical)) return true;
    at = move.from;
  }
  return false;
}

// Figure 22, with the author's explicit continuation after Qxah43.
// Occupancy determines the next step even after a guardian interrupts the
// sequence. A bishop detour can rejoin the bridge on the next White turn.
export function repeatGateWallMove(board,{template,stateQueen,history}) {
  if (!isWhiteRepeatGateEntrance(template.source) || !stateQueen) return null;
  const queen = to => ({from:stateQueen,to,piece:"queensW",captured:null});
  if (!hasRepeatGateCapture(history,stateQueen)) {
    if (!same(stateQueen,[39,42]) || board.get("38,41") !== "pawnsB") return null;
    return {...queen(critical),captured:"pawnsB",opening:true};
  }
  if (board.get("27,32") === "pawnsB") {
    return same(stateQueen,bridge) ? {...queen(wall),captured:"pawnsB"} : queen(bridge);
  }
  if (same(stateQueen,wall)) return queen(bridge);
  if (board.get("27,31") === "pawnsW") return {from:[27,31],to:wall,piece:"pawnsW",captured:null};
  if (board.get("27,30") === "rooksW") return {from:[27,30],to:[27,31],piece:"rooksW",captured:null};
  return {from:[27,29],to:[27,30],piece:"queensW",captured:null,endpoint:true};
}
