// Explicit manuscript gate-guard obligations, reviewed against component and
// instruction bishop actors. A pawn push which only removes the gate bishop's
// guard is deferred; it does not demand an immediate White recapture.
// main (14).tex:291 explains the n19 pawn; :324 generalizes the gate blueprint.
import {whiteGeometryFingerprint} from "../../strategy/white/white-strategy.js";
import {quietHistoryForSquares} from "../../chess/piece-origins.js";

export const BLACK_DEVIATION_OBLIGATION_VERSION=1;
const records=[
  {"source":"state_caps/inc_state_top.txt","fingerprint":"white-v1:87219:383d5684aab25f60","guards":[{"from":[101,41],"to":[101,40],"bishopSquares":[[102,40],[106,36]],"binding":"inc-top-turn/bishop"},{"from":[145,41],"to":[145,40],"bishopSquares":[[146,40],[150,36]],"binding":"inc-entrance/upperBishop"},{"from":[145,26],"to":[145,25],"bishopSquares":[[144,25],[140,21]],"binding":"inc-entrance/lowerBishop"},{"from":[13,26],"to":[13,25],"bishopSquares":[[14,25],[18,21]],"binding":"increment-traversal/exit-lower"},{"from":[17,41],"to":[17,40],"bishopSquares":[[16,40],[12,36]],"binding":"increment-traversal/exit-upper"}],"bishopGroups":[[[102,40],[106,36]],[[146,40],[150,36]],[[144,25],[140,21]],[[14,25],[18,21]],[[16,40],[12,36]]]},
  {"source":"state_caps/jzdec_state_top.txt","fingerprint":"white-v1:119184:ec0cfca9409732ed","guards":[{"from":[189,41],"to":[189,40],"bishopSquares":[[190,40],[194,36]],"binding":"jzdec-zero-traversal/entry-upper"},{"from":[193,26],"to":[193,25],"bishopSquares":[[192,25],[188,21]],"binding":"jzdec-zero-traversal/entry-lower"},{"from":[277,26],"to":[277,25],"bishopSquares":[[278,25],[282,21]],"binding":"jzdec-zero-traversal/exit-lower"},{"from":[281,41],"to":[281,40],"bishopSquares":[[280,40],[276,36]],"binding":"jzdec-zero-traversal/exit-upper"},{"from":[101,41],"to":[101,40],"bishopSquares":[[102,40],[106,36]],"binding":"jzdec-nonzero-traversal/top-turn"},{"from":[13,26],"to":[13,25],"bishopSquares":[[14,25],[18,21]],"binding":"jzdec-nonzero-traversal/exit-lower"},{"from":[17,41],"to":[17,40],"bishopSquares":[[16,40],[12,36]],"binding":"jzdec-nonzero-traversal/exit-upper"}],"bishopGroups":[[[190,40],[194,36]],[[192,25],[188,21]],[[278,25],[282,21]],[[280,40],[276,36]],[[102,40],[106,36]],[[14,25],[18,21]],[[16,40],[12,36]]]},
  {"source":"state_caps/black_input_state_top.txt","fingerprint":"white-v1:50993:2e4b7c25dbf33c49","guards":[{"from":[101,33],"to":[101,32],"bishopSquares":[[102,32],[106,28]],"binding":"black-input-traversal/entry-upper"},{"from":[105,18],"to":[105,17],"bishopSquares":[[104,17],[100,13]],"binding":"black-input-traversal/entry-lower"},{"from":[13,18],"to":[13,17],"bishopSquares":[[14,17],[18,13]],"binding":"black-input-traversal/exit-lower"},{"from":[17,33],"to":[17,32],"bishopSquares":[[16,32],[12,28]],"binding":"black-input-traversal/exit-upper"}],"bishopGroups":[[[102,32],[106,28]],[[104,17],[100,13]],[[14,17],[18,13]],[[16,32],[12,28]]]},
  {"source":"misc/inc_state_middle.txt","fingerprint":"white-v1:57577:274ff333affdcd37","guards":[{"from":[145,18],"to":[145,17],"bishopSquares":[[146,17],[150,13]],"binding":"inc-middle-down-right/bishop"},{"from":[57,18],"to":[57,17],"bishopSquares":[[58,17],[62,13]],"binding":"inc-middle-down-left/bishop"},{"from":[105,18],"to":[105,17],"bishopSquares":[[104,17],[100,13]],"binding":"inc-middle-up-right/bishop"},{"from":[17,18],"to":[17,17],"bishopSquares":[[16,17],[12,13]],"binding":"inc-middle-up-left/bishop"}],"bishopGroups":[[[146,17],[150,13]],[[58,17],[62,13]],[[104,17],[100,13]],[[16,17],[12,13]]]},
  {"source":"misc/jzdec_state_middle.txt","fingerprint":"white-v1:90569:d610857aa2a4751e","guards":[{"from":[189,18],"to":[189,17],"bishopSquares":[[190,17],[194,13]],"binding":"jzdec-zero-traversal/down-zero"},{"from":[281,18],"to":[281,17],"bishopSquares":[[280,17],[276,13]],"binding":"jzdec-zero-traversal/up-zero"},{"from":[145,18],"to":[145,17],"bishopSquares":[[146,17],[150,13]],"binding":"jzdec-nonzero-traversal/down-right"},{"from":[105,18],"to":[105,17],"bishopSquares":[[104,17],[100,13]],"binding":"jzdec-nonzero-traversal/up-right"},{"from":[57,18],"to":[57,17],"bishopSquares":[[58,17],[62,13]],"binding":"jzdec-nonzero-traversal/down-left"},{"from":[17,18],"to":[17,17],"bishopSquares":[[16,17],[12,13]],"binding":"jzdec-nonzero-traversal/up-left"}],"bishopGroups":[[[190,17],[194,13]],[[280,17],[276,13]],[[146,17],[150,13]],[[104,17],[100,13]],[[58,17],[62,13]],[[16,17],[12,13]]]},
  {"source":"misc/black_input_state_middle.txt","fingerprint":"white-v1:38160:e9623e826cfffdce","guards":[{"from":[101,18],"to":[101,17],"bishopSquares":[[102,17],[106,13]],"binding":"black-input-traversal/down"},{"from":[17,18],"to":[17,17],"bishopSquares":[[16,17],[12,13]],"binding":"black-input-traversal/up"}],"bishopGroups":[[[102,17],[106,13]],[[16,17],[12,13]]]},
  {"source":"state_caps/inc_state_bottom.txt","fingerprint":"white-v1:90876:70fd543eb0e45eea","guards":[{"from":[131,17],"to":[131,16],"bishopSquares":[[132,16],[136,12]],"binding":"inc-bottom-turn-right/bishop"},{"from":[43,17],"to":[43,16],"bishopSquares":[[44,16],[48,12]],"binding":"inc-bottom-turn-left/bishop"}],"bishopGroups":[[[132,16],[136,12]],[[44,16],[48,12]]]},
  {"source":"state_caps/jzdec_state_bottom.txt","fingerprint":"white-v1:167626:5b5f887cbd794d78","guards":[{"from":[193,65],"to":[193,64],"bishopSquares":[[192,64],[188,60]],"binding":"jzdec-zero-traversal/bottom-zero-0"},{"from":[211,49],"to":[211,48],"bishopSquares":[[210,48],[206,44]],"binding":"jzdec-zero-traversal/bottom-zero-1"},{"from":[229,33],"to":[229,32],"bishopSquares":[[228,32],[224,28]],"binding":"jzdec-zero-traversal/bottom-zero-2"},{"from":[247,17],"to":[247,16],"bishopSquares":[[246,16],[242,12]],"binding":"jzdec-zero-traversal/bottom-zero-3"},{"from":[131,17],"to":[131,16],"bishopSquares":[[132,16],[136,12]],"binding":"jzdec-nonzero-traversal/bottom-right"},{"from":[43,17],"to":[43,16],"bishopSquares":[[44,16],[48,12]],"binding":"jzdec-nonzero-traversal/bottom-left"}],"bishopGroups":[[[192,64],[188,60]],[[210,48],[206,44]],[[228,32],[224,28]],[[246,16],[242,12]],[[132,16],[136,12]],[[44,16],[48,12]]]},
  {"source":"state_caps/black_input_state_bottom.txt","fingerprint":"white-v1:76879:3eaed6990846e43d","guards":[{"from":[87,51],"to":[87,50],"bishopSquares":[[88,50],[92,46]],"binding":"black-input-traversal/bottom-first"},{"from":[69,35],"to":[69,34],"bishopSquares":[[70,34],[74,30]],"binding":"black-input-traversal/bottom-second"},{"from":[51,17],"to":[51,16],"bishopSquares":[[52,16],[56,12]],"binding":"black-input-traversal/bottom-third"}],"bishopGroups":[[[88,50],[92,46]],[[70,34],[74,30]],[[52,16],[56,12]]]},
  {"source":"transitions/transition_exit.txt","fingerprint":"white-v1:7273:4f307420d0faae5c","guards":[{"from":[17,15],"to":[17,14],"bishopSquares":[[16,14],[14,12]],"binding":"transition-arrive-both-left/bishop"},{"from":[27,15],"to":[27,14],"bishopSquares":[[28,14],[30,12]],"binding":"transition-arrive-both-right/bishop"}],"bishopGroups":[[[16,14],[14,12]],[[28,14],[30,12]]]},
  {"source":"transitions/transition_exit_r.txt","fingerprint":"white-v1:4076:1bc0c6702d99f06c","guards":[{"from":[27,15],"to":[27,14],"bishopSquares":[[28,14],[30,12]],"binding":"transition-arrive-right/bishop"}],"bishopGroups":[[[28,14],[30,12]]]},
  {"source":"transitions/transition_exit_l.txt","fingerprint":"white-v1:4045:1325853455a17990","guards":[{"from":[17,15],"to":[17,14],"bishopSquares":[[16,14],[14,12]],"binding":"transition-arrive-left/bishop"}],"bishopGroups":[[[16,14],[14,12]]]},
  {"source":"transitions/transition_exit_with_white_input.txt","fingerprint":"white-v1:7904:1320596f67b2b21b","guards":[{"from":[17,15],"to":[17,14],"bishopSquares":[[16,14],[14,12]],"binding":"transition-arrive-white-repeat-Transition Exit/bishop"},{"from":[27,15],"to":[27,14],"bishopSquares":[[28,14],[30,12]],"binding":"transition-arrive-white-Transition Exit-right/bishop"}],"bishopGroups":[[[16,14],[14,12]],[[28,14],[30,12]]]},
  {"source":"transitions/transition_exit_r_with_white_input.txt","fingerprint":"white-v1:7604:19bccaa672a7cfca","guards":[{"from":[17,15],"to":[17,14],"bishopSquares":[[16,14],[14,12]],"binding":"transition-arrive-white-repeat-Transition Exit-R/bishop"},{"from":[27,15],"to":[27,14],"bishopSquares":[[28,14],[30,12]],"binding":"transition-arrive-white-Transition Exit-R-right/bishop"}],"bishopGroups":[[[16,14],[14,12]],[[28,14],[30,12]]]},
  {"source":"transitions/transition_exit_l_with_white_input.txt","fingerprint":"white-v1:4676:461df8cf48140b4b","guards":[{"from":[17,15],"to":[17,14],"bishopSquares":[[16,14],[14,12]],"binding":"transition-arrive-white-repeat-Transition Exit-L/bishop"}],"bishopGroups":[[[16,14],[14,12]]]},
  {"source":"transitions/transition_exit_start_with_white_input.txt","fingerprint":"white-v1:4376:4a14870347f87917","guards":[{"from":[17,15],"to":[17,14],"bishopSquares":[[16,14],[14,12]],"binding":"transition-arrive-white-repeat-Transition Exit-START/bishop"}],"bishopGroups":[[[16,14],[14,12]]]},
  {"source":"transitions/diagonal_turn_l.txt","fingerprint":"white-v1:5805:86aab51456788968","guards":[{"from":[24,16],"to":[24,15],"bishopSquares":[[25,15],[27,13]],"binding":"transition-turn-left/bishop"}],"bishopGroups":[[[25,15],[27,13]]]},
  {"source":"transitions/diagonal_turn_r.txt","fingerprint":"white-v1:5805:5f241925ca585999","guards":[{"from":[20,16],"to":[20,15],"bishopSquares":[[19,15],[17,13]],"binding":"transition-turn-right/bishop"}],"bishopGroups":[[[19,15],[17,13]]]},
  {"source":"transitions/diagonal_merger_l.txt","fingerprint":"white-v1:6538:476c58529fb8b79e","guards":[{"from":[24,16],"to":[24,15],"bishopSquares":[[25,15],[27,13]],"binding":"transition-merger-left/bishop"}],"bishopGroups":[[[25,15],[27,13]]]},
  {"source":"transitions/diagonal_merger_r.txt","fingerprint":"white-v1:6552:30240ce67d24cfca","guards":[{"from":[20,16],"to":[20,15],"bishopSquares":[[19,15],[17,13]],"binding":"transition-merger-right/bishop"}],"bishopGroups":[[[19,15],[17,13]]]},
  {"source":"state_blocks/black_input_gate.txt","fingerprint":"white-v1:61117:488d537a66fe8c16","guards":[{"from":[14,106],"to":[14,105],"bishopSquares":[[15,105],[19,101]],"binding":"black-input-traversal/input-entry"},{"from":[14,91],"to":[14,90],"bishopSquares":[[13,90],[11,88]],"binding":"black-input-traversal/input-upper"},{"from":[18,64],"to":[18,63],"bishopSquares":[[19,63],[23,59]],"binding":"black-input-traversal/input-middle"},{"from":[18,49],"to":[18,48],"bishopSquares":[[17,48],[15,46]],"binding":"black-input-traversal/input-lower"},{"from":[22,34],"to":[22,33],"bishopSquares":[[23,33],[27,29]],"binding":"black-input-traversal/input-final"},{"from":[18,18],"to":[18,17],"bishopSquares":[[17,17],[15,15]],"binding":"black-input-traversal/input-exit"}],"bishopGroups":[[[15,105],[19,101]],[[13,90],[11,88]],[[19,63],[23,59]],[[17,48],[15,46]],[[23,33],[27,29]],[[17,17],[15,15]]]},
  {"source":"state_blocks/jz.txt","fingerprint":"white-v1:68535:bdf6a772bcb3678e","guards":[{"from":[57,71],"to":[57,70],"bishopSquares":[[58,70],[62,66]],"binding":"jzdec-zero-traversal/jz-entry"},{"from":[63,56],"to":[63,55],"bishopSquares":[[62,55],[55,48]],"binding":"jzdec-zero-traversal/dual"},{"from":[65,35],"to":[65,34],"bishopSquares":[[66,34],[70,30]],"binding":"jzdec-zero-traversal/jz-lower"},{"from":[61,19],"to":[61,18],"bishopSquares":[[60,18],[58,16]],"binding":"jzdec-zero-traversal/jz-exit"},{"from":[39,56],"to":[39,55],"bishopSquares":[[40,55],[50,45]],"binding":"jzdec-nonzero-traversal/dual"},{"from":[33,35],"to":[33,34],"bishopSquares":[[32,34],[30,32]],"binding":"jzdec-nonzero-traversal/jz-lower"},{"from":[27,19],"to":[27,18],"bishopSquares":[[28,18],[33,13]],"binding":"jzdec-nonzero-traversal/jz-exit"}],"bishopGroups":[[[58,70],[62,66]],[[62,55],[55,48]],[[66,34],[70,30]],[[60,18],[58,16]],[[40,55],[50,45]],[[32,34],[30,32]],[[28,18],[33,13]]]},
  {"source":"state_blocks/gate_bottom_to_top.txt","fingerprint":"white-v1:16489:413d0ba08b9c76c4","guards":[{"from":[13,18],"to":[13,17],"bishopSquares":[[14,17],[18,13]],"binding":"increment-traversal/delay-0-lower"},{"from":[17,33],"to":[17,32],"bishopSquares":[[16,32],[12,28]],"binding":"increment-traversal/delay-0-upper"}],"bishopGroups":[[[14,17],[18,13]],[[16,32],[12,28]]]},
  {"source":"transitions/fifty_move_rule_gate.txt","fingerprint":"white-v1:10949:07b5309f4f4073a3","guards":[{"from":[13,27],"to":[13,26],"bishopSquares":[[12,26],[8,22]],"binding":"fifty-gate/upperBishop"},{"from":[9,15],"to":[9,14],"bishopSquares":[[10,14],[14,10]],"binding":"fifty-gate/lowerBishop"}],"bishopGroups":[[[12,26],[8,22]],[[24,12],[30,18]],[[10,14],[14,10]]]},
  {"source":"transitions/fifty_move_rule_gate_start.txt","fingerprint":"white-v1:10970:c23404f2ef07c3fe","guards":[{"from":[13,27],"to":[13,26],"bishopSquares":[[8,22],[12,26]],"binding":"fifty-start/upperBishop"},{"from":[9,15],"to":[9,14],"bishopSquares":[[10,14],[14,10]],"binding":"fifty-start/lowerBishop"}],"bishopGroups":[[[8,22],[12,26]],[[30,18],[24,12]],[[10,14],[14,10]]]}
];
export const gateGuardObligations=Object.fromEntries(records.map(r=>[r.source,r]));
const key=p=>p.slice(0,2).join(","),same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1];
const checkedTemplates=new WeakMap();

export function gateGuardPawnRules(template) {
  if(!checkedTemplates.has(template)) {
    const record=gateGuardObligations[template.source];
    checkedTemplates.set(template,record?.fingerprint===whiteGeometryFingerprint(template)?record:null);
  }
  return checkedTemplates.get(template)?.guards??[];
}

// boardBefore is the actual component-local board before Black's move. History
// must include prior changes to this fixture. Conservative refusal after any
// sacrifice, capture, or previous pawn displacement preserves the strict test
// for genuinely released pawns; only the first quiet original guard push is
// covered. Authored bishop phases and the tracked state queen are permitted.
export function classifyBlackPawnObligation(template,move,{boardBefore,history=[],historyEnd=history.length,historyOffset=[0,0],stateQueenSquares=[],lookup}={}) {
  if(move?.piece!=="pawnsB" || move.captured || !boardBefore?.get)return null;
  const rule=gateGuardPawnRules(template).find(r=>same(r.from,move.from)&&same(r.to,move.to));
  if(!rule || boardBefore.get(key(rule.from))!=="pawnsB" || boardBefore.get(key(rule.to)))return null;
  const record=checkedTemplates.get(template),bishopKeys=new Set(record.bishopGroups.flatMap(g=>g.map(key)));
  const stateQueens=new Set(stateQueenSquares.map(key));
  if(template.source==="transitions/fifty_move_rule_gate_start.txt")stateQueens.add("4,26");
  for(const [x,y,piece] of template.pieces) {
    const square=`${x},${y}`;
    if(piece==="bishopsB" && bishopKeys.has(square))continue;
    if(piece==="queensW" && stateQueens.has(square))continue;
    if(boardBefore.get(square)!==piece)return null;
  }
  // Keep the original history in its coordinate system. In assembled play
  // it can contain hundreds of thousands of moves in other placements.
  const world=([x,y])=>[x+historyOffset[0],y+historyOffset[1]];
  const guard=world(rule.from),byFile=new Map(),phases=[];
  for(const group of record.bishopGroups) {
    const present=group.filter(p=>boardBefore.get(key(p))==="bishopsB");
    if(present.length!==1)return null;
    // A bishop on an authored endpoint must be the original gate actor.
    const origin=group.find(p=>template.pieces.some(([x,y,piece])=>piece==="bishopsB" && x===p[0] && y===p[1]));
    if(!origin)return null;
    const phase={at:world(origin),squares:group.map(world),present:world(present[0]),moved:false};
    phases.push(phase);
    for(const [x,y] of phase.squares){
      let file=byFile.get(x);
      if(!file)byFile.set(x,file=new Map());
      if(!file.has(y))file.set(y,[]);
      file.get(y).push(phase);
    }
  }
  if(lookup){
    const relevant=quietHistoryForSquares(history,lookup,[guard,...phases.flatMap(phase=>phase.squares)],historyEnd);
    if(relevant){history=relevant;historyEnd=history.length;}
  }
  for(let i=0;i<historyEnd;i++){
    const prior=history[i];
    if(prior.captured || prior.deploy || same(prior.from,guard) || same(prior.to,guard))return null;
    const related=prior.from && byFile.get(prior.from[0])?.get(prior.from[1]);
    if(!related)continue;
    for(const phase of related)if(same(prior.from,phase.at)){
      if(prior.piece!=="bishopsB" || !phase.squares.some(p=>same(p,prior.to)))return null;
      phase.at=prior.to;
      phase.moved=true;
    }
  }
  // Without a recorded move, snapshot arrangements can begin in either
  // authored phase. Once a bishop moves its physical endpoint is binding.
  if(phases.some(phase=>phase.moved&&!same(phase.at,phase.present)))return null;
  return {status:"deferred",kind:"gate-guard-pawn-push",source:template.source,
    from:[...rule.from],to:[...rule.to],bishopSquares:rule.bishopSquares.map(p=>[...p]),binding:rule.binding,
    manuscript:{section:"One-way gate analysis and universal gate blueprint",texLines:[291,324],pawn:"n19"},
    reason:"No immediate White response is needed: this original gate-guard pawn push weakens its bishop's defense and matters when the state queen reaches the gate."};
}

// Audit classification only. An unrelated sacrifice does not turn a move that
// this exact original guard already had into evidence of a newly freed pawn.
// The changed gate may still need analysis; this is NOT the runtime assertion
// that an intact gate requires no immediate response. Newly legal release
// probes, captures, replacements, and later pushes keep the strict criterion.
export function classifyExistingGateGuardObligation(template,move,{initialBoard,boardBefore,history=[]}={}) {
  if(move?.piece!=="pawnsB" || move.captured || move.releaseProbe || !initialBoard?.get || !boardBefore?.get)return null;
  const rule=gateGuardPawnRules(template).find(r=>same(r.from,move.from)&&same(r.to,move.to));
  if(!rule || history.some(m=>same(m.from,rule.from)||same(m.to,rule.from)))return null;
  for(const board of [initialBoard,boardBefore])
    if(board.get(key(rule.from))!=="pawnsB" || board.get(key(rule.to)))return null;
  return {status:"deferred",kind:"existing-gate-guard-push",contextVerified:false,source:template.source,
    from:[...rule.from],to:[...rule.to],bishopSquares:rule.bishopSquares.map(p=>[...p]),binding:rule.binding,
    manuscript:{section:"One-way gate analysis and universal gate blueprint",texLines:[291,324],pawn:"n19"},
    reason:"This original gate-guard pawn already had this first quiet push before the attack. Its survival is not evidence of a newly freed pawn; the altered gate context remains a separate deferred obligation and is not certified safe."};
}
