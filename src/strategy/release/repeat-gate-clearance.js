const critical = [38,41], bridge = [36,41], wall = [27,32];
const same = (a,b) => a && b && a[0] === b[0] && a[1] === b[1];

export function isWhiteRepeatGateEntrance(source) {
  return source === "transitions/transition_entrance_r_with_white_input.txt" ||
    source === "transitions/transition_entrance_l_with_white_input.txt";
}

// Follow the surviving state queen backwards. Another queen taking the pawn
// cannot start her route, even if both queens have since returned home.
export function repeatGateProgress(history=[],stateQueen,offsetX=0,offsetY=0) {
  const on = (at,square) => at?.[0] === square[0]+offsetX && at[1] === square[1]+offsetY;
  let at = stateQueen;
  let bridgeDetour = false;
  for (let i = history.length - 1; at && i >= 0; i--) {
    const move = history[i];
    if (!same(move.to,at)) continue;
    if (move.piece !== "queensW" || !move.from) return null;
    if (move.captured === "pawnsB" && on(move.to,critical)) return bridgeDetour?"bridge-bishop-capture":"critical-pawn-capture";
    if (move.captured === "bishopsB" && on(move.from,bridge)) bridgeDetour = true;
    at = move.from;
  }
  return null;
}

// Figure 22, with the author's explicit continuation after Qxah43.
// After a bishop capture from the bridge, try the next wall pawn directly.
// The bridge remains the fallback if the actual position rules out that capture.
export function repeatGateWallMove(board,{template,stateQueen,history}) {
  if (!isWhiteRepeatGateEntrance(template.source) || !stateQueen) return null;
  const queen = to => ({from:stateQueen,to,piece:"queensW",captured:null});
  const progress=repeatGateProgress(history,stateQueen);
  if (!progress) {
    if (!same(stateQueen,[39,42]) || board.get("38,41") !== "pawnsB") return null;
    return {...queen(critical),captured:"pawnsB",opening:true};
  }
  if (board.get("27,32") === "pawnsB") {
    const capture = {...queen(wall),captured:"pawnsB"};
    if (same(stateQueen,bridge)) return capture;
    const next = queen(bridge);
    if (progress === "bridge-bishop-capture") next.shortcut = capture;
    return next;
  }
  if (same(stateQueen,wall)) return queen(bridge);
  if (board.get("27,31") === "pawnsW") return {from:[27,31],to:wall,piece:"pawnsW",captured:null};
  if (board.get("27,30") === "rooksW") return {from:[27,30],to:[27,31],piece:"rooksW",captured:null};
  return {from:[27,29],to:[27,30],piece:"queensW",captured:null,endpoint:true};
}
