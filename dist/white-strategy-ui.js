import {WhiteStrategy} from "./white-strategy.js";

// White's optional responder executes local captures, HALT threats, and the
// separate queen-release / recorded-route continuation up to its endpoint.
// Missing coverage is an ordinary stop, never an invented waiting move.
export function setupWhiteStrategyUI({getGame,getPlayback=()=>null,isBusy,isPlaying=()=>false,render,pause,playResponse,
  createStrategy=store=>new WhiteStrategy(store)}) {
  const auto=document.getElementById("white-strategy-opponent");
  const reply=document.getElementById("white-strategy-reply");
  const status=document.getElementById("white-strategy-status");
  const strategies=new WeakMap(),attemptedTurns=new WeakSet();
  let request=0,active=null,recentStrategy=null,recentStore=null;
  const lastMove=game=>game?.history.at(-1);
  const available=game=>game && game.turn==="W" && !game.outcome && lastMove(game)?.piece?.endsWith("B");
  const say=(message,error=false)=>{
    status.textContent=message;
    status.classList.toggle("strategy-error",error);
  };
  const invariantMessage=result=>`Construction rule violation: ${result.reason??result.message??"An original Black piece was released or a defended gate bishop was captured."}`;
  function strategyFor(game) {
    let strategy=strategies.get(game.store);
    if(!strategy){strategy=createStrategy(game.store);strategies.set(game.store,strategy);}
    if(recentStrategy&&recentStore!==game.store)recentStrategy.dispose?.();
    recentStrategy=strategy;recentStore=game.store;return strategy;
  }
  function cancel() {
    const pending=active!==null;
    request++;
    active=null;
    recentStrategy?.cancel?.();
    reply.disabled=false;
    if(pending)say("White response check cancelled.");
    render();
  }
  async function respond(automatic=false) {
    const game=getGame();
    if(active || !available(game) || isBusy() || isPlaying() || (automatic && !auto.checked))return;
    const ticket=++request,last=lastMove(game),version=game.positionVersion,length=game.history.length;
    const job={ticket};active=job;attemptedTurns.add(last);
    const sameRequest=()=>active===job && request===ticket && getGame()===game && (!automatic || auto.checked);
    const current=()=>sameRequest() && game.positionVersion===version && game.history.length===length
      && lastMove(game)===last && available(game);
    const appliedHere=()=>sameRequest() && game.positionVersion===version+1 && game.history.length===length+1
      && game.history[length-1]===last && lastMove(game)?.piece?.endsWith("W");
    const ready=()=>{
      if(!current())return false;
      if(isBusy() || isPlaying()){attemptedTurns.delete(last);return false;}
      return true;
    };
    let reported=false,dispatched=false;
    const report=(...args)=>{reported=true;say(...args);};
    reply.disabled=true;pause();say("Checking White's capture, queen release and recorded continuation…");render();
    try {
      const strategy=strategyFor(game);
      const proposal=await strategy.propose(game,{isCurrent:current,playback:getPlayback()});
      if(!ready())return;
      if(!proposal?.ok) {
        report(proposal?.invariantFailure?invariantMessage(proposal):proposal?.endpoint ? proposal.reason : proposal?.deferred ? proposal.reason ?? "No immediate White response is needed; respond when the state queen arrives."
          : `No supported White response: ${proposal?.reason ?? "No local policy applies."}`,Boolean(proposal?.invariantFailure));
        return;
      }
      const haltQuiet=proposal.role==="halt-continuation"&&proposal.piece==="queensW"&&proposal.captured===null;
      const continuation=["queen-release","main-line-continuation"].includes(proposal.role)&&proposal.captured===null;
      if(!proposal.piece?.endsWith("W") || (!proposal.captured?.endsWith("B")&&!haltQuiet&&!continuation)) {
        report("White response stopped: the proposed move is neither a White capture nor the authored HALT continuation.",true);return;
      }
      dispatched=true;
      const result=await playResponse(game,strategy,proposal,{isCurrent:()=>current() && !isPlaying()});
      if(result.cancelled){if(current())attemptedTurns.delete(last);return;}
      if(result.ok ? appliedHere() : current())
        report(result.ok ? proposal.endpoint?"White moved the first non-state queen. Endpoint reached; further play is deferred."
          :haltQuiet?"White played the prescribed HALT continuation.":result.message : result.invariantFailure?invariantMessage(result):`White response stopped: ${result.message}`,!result.ok);
    } catch(error) {
      if(current() || (dispatched && appliedHere()))report(`White response stopped: ${error.message}`,true);
    } finally {
      if(active===job) {
        if(!reported)say("White response check cancelled; the position changed or playback took over.");
        active=null;reply.disabled=false;render();
      }
    }
  }
  // Manual exploration remains unrestricted. This diagnostic only checks the
  // two construction invariants; it neither plans nor plays a White response.
  async function inspectAfterBlackMove() {
    const game=getGame(),last=lastMove(game);
    if(active||auto.checked||!game||!last?.piece?.endsWith("B")||isBusy()||isPlaying())return;
    const ticket=++request,version=game.positionVersion,length=game.history.length,job={ticket};active=job;
    const current=()=>active===job&&request===ticket&&getGame()===game&&!auto.checked
      &&game.positionVersion===version&&game.history.length===length&&lastMove(game)===last&&!isBusy()&&!isPlaying();
    let reported=false;
    reply.disabled=true;say("Checking construction rules after Black's move…");render();
    try {
      const rules=await strategyFor(game).worldInvariants();
      if(!current())return;
      const result=await rules.inspect(game,{isCurrent:current});
      if(!current())return;
      reported=true;
      say(result.invariantFailure?invariantMessage(result):result.ok?
        "No construction rule violation detected. Automatic White responses are off.":
        `Construction rule check stopped: ${result.reason??"No result was available."}`,!result.ok);
    } catch(error) {
      if(current()){reported=true;say(`Construction rule check unavailable: ${error.message}`,true);}
    } finally {
      if(active===job){if(!reported)say("Construction rule check cancelled; the position changed or playback took over.");
        active=null;reply.disabled=false;render();}
    }
  }
  auto.onchange=()=>{
    cancel();pause();
    say(auto.checked ? "White plays supported local responses after Black moves." : "Automatic White responses off.");
    if(auto.checked) {
      const last=lastMove(getGame());if(last)attemptedTurns.delete(last);
      return respond(true);
    }
  };
  reply.onclick=()=>respond(false);
  return {
    get busy(){return active!==null;},
    cancel,
    afterUndo() {
      cancel();
      const last=lastMove(getGame());if(last)attemptedTurns.add(last);
      say("Move undone. White waits until a new Black move or an explicit reply.");
    },
    async afterBlackMove(){if(auto.checked)await respond(true);else await inspectAfterBlackMove();},
    frame() {
      const game=getGame(),last=lastMove(game);
      if(recentStrategy&&recentStore!==game?.store){recentStrategy.dispose?.();recentStrategy=null;recentStore=null;}
      if(!auto.checked || !available(game) || active || isBusy() || isPlaying() || attemptedTurns.has(last))return;
      attemptedTurns.add(last);
      const ticket=request,version=game.positionVersion;
      queueMicrotask(()=>{
        if(request===ticket && auto.checked && getGame()===game && game.positionVersion===version && lastMove(game)===last) {
          if(isBusy() || isPlaying()){attemptedTurns.delete(last);return;}
          respond(true);
        }
      });
    },
  };
}
