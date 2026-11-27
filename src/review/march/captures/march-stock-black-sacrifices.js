import {SparseGame} from "../../../chess/game.js";
import {WhiteStrategy} from "../../../strategy/white/white-strategy.js";
import {victoryMarchState} from "../../../march/victory-march-state.js";
import {componentName} from "../../../ui/component-names.js";
import {proposeDeviatorWait} from "../../../playback/deviator-wait.js";

// Physical moves on the stock Small BLACK I/O machine shared by both reports.
// The second register shuttles while the vacancy reaches the right-hand roof.
const initial =
  "110,71>128,71|114,67>118,71|128,71>128,59|136,63>130,57|128,59>124,59|116,59>120,55|124,59>110,59|120,55>116,59|"+
  "110,59>110,32|102,32>106,28|110,32>96,32|106,28>102,32|96,32>96,17|104,17>100,13|96,17>110,17|100,13>104,17|"+
  "110,17>110,-13|102,-13>106,-17|110,-13>96,-13|106,-17>102,-13|96,-13>96,-28|100,-28>98,-30|96,-28>106,-28|98,-30>100,-28|"+
  "106,-28>106,-38|-147,-940>992,-940|106,-38>114,-46|992,-940>122,-70|114,-46>114,-55|106,-55>110,-59|114,-55>100,-55|110,-59>109,-58|"+
  "100,-55>103,-58|-228,-941>-228,-942|103,-58>102,-58|-228,-942>-227,-941|103,-59>103,-58|-227,-941>-226,-940";
const vacancy =
  "102,-58>102,-59|102,-59>101,-60|101,-60>102,-59|101,-61>101,-60|101,-62>101,-61|102,-63>101,-62|103,-64>102,-63|"+
  "104,-65>103,-64|105,-66>104,-65|106,-67>105,-66|107,-68>106,-67|108,-68>107,-68|109,-68>108,-68|110,-68>109,-68|"+
  "111,-67>110,-68|112,-66>111,-67|113,-65>112,-66|114,-64>113,-65|115,-63>114,-64|116,-62>115,-63|117,-61>116,-62|"+
  "116,-60>117,-61|117,-59>116,-60|116,-58>117,-59|117,-57>116,-58|116,-56>117,-57|117,-55>116,-56|116,-54>117,-55|"+
  "117,-53>116,-54|116,-52>117,-53|117,-51>116,-52|118,-50>117,-51|119,-49>118,-50|119,-48>119,-49";
const shuttle=["-226,-940>-227,-941","-227,-941>-226,-940"];
const squares=text=>text.split(">").map(s=>s.split(",").map(Number));

export function smallBlackSacrificePrefix(interceptsQueen) {
  const moves=initial.split("|");
  const wallMoves=vacancy.split("|");
  for(const [i,move] of wallMoves.entries()){
    moves.push(move);
    if(i<wallMoves.length-1)moves.push(shuttle[i%2]);
  }
  if(interceptsQueen)moves.push(shuttle[1],"118,-49>121,-46",shuttle[0],"121,-46>122,-45");
  moves.push("122,-70>122,-45");
  return moves.map(squares);
}

export const stockBlackSacrificeCases=[
  {id:"small-black-queen-recapture",title:"Small BLACK I/O · queen recaptures the interceptor",interceptsQueen:true},
  {id:"small-black-pawn-recapture",title:"Small BLACK I/O · recover after the pawn recapture",interceptsQueen:true,manualPawn:true},
  {id:"small-black-early-offer",title:"Small BLACK I/O · register offered before the queen leaves",interceptsQueen:false},
];

export async function playStockBlackSacrifice(store,scenario) {
  const game=new SparseGame(store),moves=[],strategy=new WhiteStrategy(store);
  const save=(role,proposal)=>{
    const {from,to,piece,captured}=game.history.at(-1);
    moves.push({from,to,piece,...(captured?{captured}:{}),halfmoveClock:game.halfmoves,role,
      ...(proposal?.marchStage?{stage:proposal.marchStage}:{}),...(proposal?.marchGate?{marchGate:proposal.marchGate}:{})});
  };
  const manual=async(from,to,role)=>{
    const result=await game.move(from,to);
    if(!result.ok)throw Error("Illegal recorded move at ply "+(moves.length+1)+": "+result.message);
    save(role);
  };
  const history=smallBlackSacrificePrefix(scenario.interceptsQueen),prefix=31;
  let milestone;
  try{
    for(const [i,[from,to]] of history.entries()){
      const role=i<prefix?"Main line":i===prefix?"Black deviation":i===history.length-1?"Register sacrifice":"Recorded move";
      await manual(from,to,role);
    }
    if(scenario.manualPawn)await manual([123,-46],[122,-45],"Recorded pawn recapture");
    for(let i=0;i<500&&!milestone&&!game.outcome;i++){
      if(game.turn==="B"){
        const home=[-227,-941],away=[-226,-940];
        const [a,b]=await Promise.all([game.pieceAt(...home),game.pieceAt(...away)]);
        if(a==="queensB"&&!b)await manual(home,away,"Register shuttle");
        else if(b==="queensB"&&!a)await manual(away,home,"Register shuttle");
        else{
          const wait=await proposeDeviatorWait(game);
          if(!wait?.ok)throw Error("Black has no physical wait at ply "+(moves.length+1));
          await manual(wait.from,wait.to,"Black wait");
        }
      }else{
        const proposal=await strategy.propose(game);
        if(!proposal.ok||proposal.priorInvariantFailure)throw Error("White stopped at ply "+(moves.length+1)+": "+(proposal.priorInvariantFailure??proposal).reason);
        const played=await strategy.play(game,proposal);
        if(!played.ok)throw Error(played.message);
        save(proposal.role??"White response",proposal);
        milestone=played.marchMilestone;
      }
    }
  }finally{strategy.dispose();}
  if(!milestone)throw Error("The Small BLACK I/O continuation did not reach an original bishop-lock pawn within 500 plies.");
  const {activations}=await victoryMarchState(game);
  return {mainline:moves.slice(0,prefix),record:{id:scenario.id,title:scenario.title,position:"small-black-io",prefix,
    moves:moves.slice(prefix),activationPly:activations[0].ply+1,activations:activations.map(({ply,origin,part})=>({
      ply:ply+1,source:store.templates[part[1]].source,component:componentName(store.templates[part[1]].source),
      componentOrigin:part.slice(2,4),queenOrigin:origin})),
    outcome:"Bishop-lock pawn captured",milestone,
    detail:scenario.interceptsQueen?"The register takes the lead queen on (122, −45). White recaptures and completes the march."
      :"The register occupies (122, −45) before any queen has left. White takes it with the pawn and reopens the diagonal."}};
}
