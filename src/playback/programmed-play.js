import {lockPlaybackMove} from "../chess/game.js";
import {kingCandidates} from "../chess/sparse-lines.js";
import {proposeBlackTerminal} from "../strategy/black/terminal.js";

const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>v===b[i]);
export const sameProgrammedMove=(move,action)=>Boolean(action?.ok&&same(move.from,action.from)&&same(move.to,action.to));
// Post an ordinary task so pointer events, rendering and playback timers can
// run between batches of a cold strategy decision.
export function yieldViewerControl(){
  return globalThis.scheduler?.postTask?.(()=>{})??new Promise(resolve=>setTimeout(resolve,0));
}

export function conciseProgrammedReason(reason="") {
  const text=String(reason).replace(/\s+/g," ").trim();
  return text.length>220?`${text.slice(0,217).trimEnd()}…`:text;
}

function mayHaveKing(game, side) {
  // Older/custom stores can lack an index. Their full physical scan still
  // runs, as does the scan for an edited or newly placed king in a sparse game.
  if (game.store?.manifest?.kings?.[side === "B" ? "black" : "white"]?.length !== 0) return true;
  for (const [,piece] of kingCandidates(game.dynamic)) if (piece === "kings"+side) return true;
  return false;
}

// One position-scoped decision feeds the preview, manual matching and playback.
// Rendering never invokes a strategy. Stale asynchronous decisions cannot be
// used after a move, Undo, input change or position replacement.
export class ProgrammedPlay {
  constructor({getGame,getPlayback,getChoice=()=>null,getInput=()=>null,getPrompt=()=>null,
    blackFor,whiteFor,onChange=()=>{}}) {
    Object.assign(this,{getGame,getPlayback,getChoice,getInput,getPrompt,blackFor,whiteFor,onChange});
    this.generation = 0;
    this.execution = 0;
    this.decision = {phase: "idle"};
    this.records = new WeakMap();
    this.automatic = {B: false, W: false};
  }
  get action() {
    return this.decision.phase === "ready" ? this.decision.action : null;
  }
  set action(action) {
    this.decision = action ? {phase: "ready", action} : {phase: "idle"};
  }
  get pending() {
    return this.decision.phase === "checking" ? this.decision.task : null;
  }
  invalidate() {
    this.generation++;
    this.execution++;
    this.decision = {phase: "idle"};
    this.onChange();
  }
  setAutomatic(side,value){this.automatic[side]=Boolean(value);this.onChange();}
  setBoth(value){this.automatic.B=this.automatic.W=Boolean(value);this.onChange();}
  get automaticEnabled(){return this.automatic.B||this.automatic.W;}
  get bothAutomatic(){return this.automatic.B&&this.automatic.W;}
  get sideEnabled(){return Boolean(this.automatic[this.getGame()?.turn]);}
  isDummyMove(move){return this.records.get(move)?.kind==="dummy";}
  cancelCheckpoint(){this.checkpointJob=null;}
  checkpointMainline(){
    const game=this.getGame(),ply=game?.history.length;
    if(!ply||ply%128||this.checkpointJob?.game===game)return;
    // At longer histories, space out the full-prefix reference copies so
    // total bookkeeping grows linearly with the number of moves played.
    const interval=ply<4096?128:2**Math.max(9,Math.floor(Math.log2(ply))-8);
    if(ply%interval)return;
    const playback=this.getPlayback();
    if(!playback?.machine||playback.paused||playback.complete)return;
    const job={game};
    this.checkpointJob=job;
    const current=()=>this.checkpointJob===job&&this.getGame()===game&&this.getPlayback()===playback&&
      !playback.paused&&!playback.complete;
    return yieldViewerControl().then(async()=>{
      if(!current())return false;
      // Accelerated or hidden playback can skip the status panel for many
      // moves. Keep its adherence summary current with the physical checks.
      this.historyEvaluation(game.history,playback.deviation?.index);
      const opponent=await this.whiteFor(game,{isCurrent:current});
      return current()&&Boolean(await opponent?.checkpointHistory?.(game,current));
    }).catch(()=>false).finally(()=>{if(this.checkpointJob===job)this.cancelCheckpoint();});
  }
  current(action=this.action){const game=this.getGame();return Boolean(action&&action.game===game&&action.version===game?.positionVersion&&action.generation===this.generation);}
  async refresh() {
    if(this.current())return this.action;
    const game=this.getGame(),version=game?.positionVersion,ticket=this.generation;
    if(!game)return null;
    if (this.pending && this.current(this.decision)) return this.pending;
    const checking = {phase: "checking", game, version, generation: ticket};
    this.decision = checking;
    const current=()=>this.getGame()===game&&game.positionVersion===version&&this.generation===ticket;
    const task=(async()=>{
      let action;
      try {
        const playback=this.getPlayback();await playback?.prepare?.();playback?.sync?.();
        if(!current())return null;
        const onLine=playback&&!playback.paused&&!playback.complete;
        const prompt=!game.outcome&&this.getPrompt();
        const evaluation=!game.outcome&&!prompt&&!onLine&&this.evaluate({ignoreAction:true});
        // The full White responder already checks every king before any
        // other policy. Main-line, input and manual stops still need a scan.
        const whiteReply=evaluation?.kind==="strategy"&&evaluation.firstDeviator==="B";
        let terminalMove=null;
        if(!game.outcome&&game.turn==="W"&&!whiteReply&&mayHaveKing(game,"B")) {
          const opponent=await this.whiteFor(game,{kingCaptureOnly:true,isCurrent:current});if(!current())return null;
          const proposal=await opponent?.proposeKingCapture?.(game,{isCurrent:current});if(!current())return null;
          if(proposal?.ok)terminalMove={...proposal,kind:"response",endsGame:true,opponent,
            execute:({isCurrent=current}={})=>opponent.play(game,proposal,{isCurrent})};
        } else if(!game.outcome&&game.turn==="B"&&onLine&&game.store?.manifest&&
            (mayHaveKing(game,"W")||(game.halfmoves>=99&&game.store.manifest.fiftyMoveRule===true))) {
          const proposal=await proposeBlackTerminal(game,{isCurrent:current});
          if(!current())return null;
          if(proposal?.ok)terminalMove={...proposal,kind:"response",endsGame:true,
            execute:({isCurrent=current}={})=>game.move(proposal.from,proposal.to,{isCurrent})};
        }
        if(game.outcome)action={ok:false,terminal:true,reason:"The game has ended."};
        else if(terminalMove)action=terminalMove;
        else if(prompt)action={ok:false,input:true,reason:prompt.message??prompt.title};
        else if(onLine) {
          const choices=playback.choices??[],choice=playback.automaticWhiteChoice?.()??this.getChoice();
          const move=choices.find(candidate=>candidate.edge.id===choice)??((choices.length===1||choices.every(m=>m.edge.equivalent))?choices[0]:null);
          action=move?{...move,ok:true,kind:"mainline",reason:move.edge.text,
            execute:({isCurrent=current}={})=>playback.next(choice,this.getInput(),{isCurrent})}
            :{ok:false,input:choices.length>1,reason:playback.explanation??"No recorded continuation is available."};
        } else {
          if(evaluation.marchMilestone)action={ok:false,manual:true,marchMilestone:evaluation.marchMilestone,reason:evaluation.reason};
          else if(evaluation.bothDeviated||evaluation.unverifiedReply)action={ok:false,manual:true,
            reason:`${evaluation.reason} Continue manually or Undo the responding side's move.`};
          else if(evaluation.firstDeviator===game.turn) {
            const {proposeDeviatorWait}=await import("./deviator-wait.js");
            if(!current())return null;
            const wait=await proposeDeviatorWait(game,current,playback);
            if(!current())return null;
            action={...wait,kind:"dummy",deviatorTurn:true,
              execute:({isCurrent=current}={})=>game.move(wait.from,wait.to,{isCurrent})};
          }
          else {
            const opponent=await (game.turn==="B"?this.blackFor(game):this.whiteFor(game));
            if(!current())return null;
            const proposal=game.turn==="B"?await opponent.propose(game,playback,{isCurrent:current}):await opponent.propose(game,{playback,isCurrent:current});
            action={...proposal,kind:"response",opponent,...(proposal?.terminalKingCapture&&{endsGame:true}),
              reason:proposal?.reason??"No supported response is available.",
              execute:({isCurrent=current}={})=>opponent.play(game,proposal,{isCurrent})};
          }
        }
      } catch(error){action={ok:false,reason:error.message};}
      if(!current() || this.decision !== checking)return null;
      this.action={...action,game,version,generation:ticket,side:game.turn};this.onChange();return this.action;
    })();
    checking.task = task;
    try {
      return await task;
    } finally {
      if (this.decision === checking) this.decision = {phase: "idle"};
    }
  }
  async move(from=null,to=null,{submitBlackInput=false}={}) {
    const manual=from!==null,game=this.getGame();
    let action;
    if(manual&&this.pending&&!this.current()) {
      // A human move must not wait for an older planner or leave it armed when
      // this move later fails legality. An uncached defender move is unknown.
      this.invalidate();
      action={ok:false,kind:"unchecked-manual",game,version:game.positionVersion,generation:this.generation,side:game.turn};
    }
    const execution=++this.execution;
    action??=await this.refresh();
    const current=()=>execution===this.execution&&this.current(action);
    if(!current())return {ok:false,cancelled:true,message:"The position changed."};
    let selected=action,matching=false,result;
    const historyIndex=game.history.length;
    try {
      if(action.blackInput && (manual ? same(from,action.blackInput.from) : submitBlackInput)) {
        selected=await action.opponent.resolveInput(game,action,manual?{to}:this.getInput(),{isCurrent:current});
        if(!current()||selected.cancelled)return {ok:false,cancelled:true,message:"The input position changed."};
      }
      if(!manual&&!selected.ok)return {...selected,message:selected.reason};
      matching=selected.ok&&(!manual||sameProgrammedMove({from,to},selected));
      if(!matching)result=await game.move(from,to,{isCurrent:current});
      else if(selected===action)result=await action.execute({isCurrent:current});
      else result=await action.opponent.play(game,selected,{isCurrent:current});
    }
    catch(error){result={ok:false,message:error.message};}
    if(!result.ok&&!result.cancelled&&matching&&action.ok&&current()) {
      this.action={...action,...result,ok:false,reason:result.reason??result.message??"The programmed move could not be played."};
      this.onChange();
    }
    if(result.ok&&this.getGame()===game){
      const played=game.history[historyIndex];
      const playback=this.getPlayback();await playback?.prepare?.();playback?.sync?.();
      const acceptedMainline=Boolean(playback&&!playback.paused&&action.kind!=="response");
      if(this.getGame()!==game||!played||game.history[historyIndex]!==played)return {...result,cancelled:true};
      const playedKind=matching?action.kind:acceptedMainline?"mainline":"manual";
      // The reply now has its physical move and any strategy metadata.
      // Later plans can compare this immutable entry even in a long march.
      if(playback?.lockHistory)lockPlaybackMove(played);
      this.records.set(played,{side:action.side,matches:matching||acceptedMainline,verified:Boolean(action.ok||action.blackInput),kind:playedKind,reason:selected.reason});
      if(this.historySummary?.prefixes.has(played)||this.historySummary?.departed.has(played))this.historySummary=null;
      this.invalidate();
      if(playedKind==="mainline")this.checkpointMainline();
    }
    return result;
  }
  historyEvaluation(history,deviationIndex) {
    let cache=this.historySummary;
    if(!cache || cache.history!==history) {
      cache={history,deviationIndex,prefixes:new WeakMap(),departed:new WeakMap(),length:0};
      this.historySummary=cache;
    } else if(cache.deviationIndex!==deviationIndex){
      cache.deviationIndex=deviationIndex;
      cache.departed=new WeakMap();
    }
    // Undo pops physical move objects. A replayed branch has fresh moves.
    // Leave the tail live until the responder has attached its move record.
    // A changed departure affects only that ply and later. The same verified
    // prefix can lead into a new departure, or back onto the line after Undo.
    const prefixesAt=i=>deviationIndex!=null&&i>=deviationIndex?cache.departed:cache.prefixes;
    let index=Math.max(0,Math.min(history.length,cache.length)-1);
    cache.length=history.length;
    while(index && !prefixesAt(index-1).has(history[index-1]))index--;
    let state=index?prefixesAt(index-1).get(history[index-1]):{};
    for(;index<history.length;index++){
      const move=history[index],record=this.records.get(move);
      if(!state.first && (record?.matches===false || deviationIndex===index))
        state={...state,first:{side:record?.side??move.piece?.at(-1),index}};
      else if(state.first && move.piece?.at(-1)!==state.first.side && record?.matches!==true) {
        if(record?.verified && !state.bothDeviated)state={...state,bothDeviated:true};
        if(!record?.verified && !state.unverifiedReply)state={...state,unverifiedReply:true};
      }
      if(!state.marchMilestone && move.whiteResponse?.marchMilestone)
        state={...state,marchMilestone:move.whiteResponse.marchMilestone};
      if(index<history.length-1)prefixesAt(index).set(move,state);
    }
    return state;
  }
  evaluate({ignoreAction=false}={}) {
    const game=this.getGame(),playback=this.getPlayback();
    if(game?.outcome)return {kind:"outcome",title:game.outcome.reason==="king-capture"?`${game.outcome.winner==="W"?"White":"Black"} wins`:"Draw",reason:game.outcome.reason==="king-capture"?"The opponent's king was captured.":game.outcome.reason==="fifty-move"?"The 50-move rule reached 100 half-moves without a pawn move or capture.":"The game has ended."};
    const {first,bothDeviated=false,unverifiedReply=false,marchMilestone:playedMilestone}=
      this.historyEvaluation(game?.history??[],playback?.deviation?.index);
    const marchMilestone=playedMilestone??(!ignoreAction && this.current() && !this.action.ok && this.action.marchMilestone);
    if(marchMilestone)return {kind:"march-complete",title:"White reached the first bishop lock",marchMilestone,
      reason:`White captured an original Black lock pawn on (${marchMilestone.square.join(", ")}) at ply ${marchMilestone.ply}. The programmed march is complete. You can continue manually or Undo.`};
    if(!first)return {kind:"mainline",title:"Following the main line",reason:"Both sides follow the recorded main line."};
    const unsupported=!ignoreAction&&this.current()&&!this.action.ok&&!this.action.input&&!this.action.terminal&&!this.action.deviatorTurn;
    if(bothDeviated||unverifiedReply||unsupported)return {kind:"unknown",title:"Unknown — manual play",bothDeviated,unverifiedReply,firstDeviator:first.side,
      reason:bothDeviated?"The responding side also departed from its exact programmed reply.":unverifiedReply?
        "The responding side played before its programmed reply was verified.":this.action.reason};
    if(!ignoreAction&&this.current()&&this.action.blackInput)return {kind:"input",title:"Waiting for Black input",
      firstDeviator:first.side,reason:this.action.reason};
    if(!ignoreAction&&game.turn!==first.side&&(!this.current()||!this.action.ok))
      return {kind:"checking",title:"Checking the programmed response",firstDeviator:first.side,
        reason:"The position has changed; no strategy evaluation is claimed until the response is checked."};
    const kingless=game.store?.manifest?.kings?.black?.length===0;
    return {kind:"strategy",title:first.side==="B"?(kingless?"White pursuing the first bishop lock":"White winning"):"Black can force a draw",firstDeviator:first.side,
      reason:`${first.side==="B"?"Black":"White"} deviated at half-move ${first.index+1}; ${first.side==="B"?"White":"Black"} follows the supported response policy.`};
  }
}
