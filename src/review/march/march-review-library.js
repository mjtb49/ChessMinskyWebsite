import {componentName} from "../../ui/component-names.js";
import {clockBishopCases} from "./games/march-clock-pair-cases.js";
import {haltChamberCases} from "./games/march-halt-chamber-replays.js";
import {unpackMarchCaptureReport} from "./captures/march-capture-report.js";
import {expandMarchGames} from "./march-game-library.js";
import {currentMarchGames} from "./games/march-current-games.js";

// The main machine viewer never imports the evidence library or its worker.
export async function setupMarchLibrary({el,json,selectGame,clearReplay}){
  const url=new URL(location.href),mode=el("collection"),games=el("game"),trials=el("trial");
  let ticket=0,worker=null,rows=[],library=null,points=[],captures=null,four=null,fourCaptures=null,guardedCaptures=null,exits=null,outside=null;
  let standard=null,current=null,bishopDefense=null,crossingRooks=null,clockGames=null,varied=null,variedCaptures=null;
  const localChoices=new Map();
  const nextMenu=el("second-reply"),nextControls=el("second-controls");
  let lastNextPosition=null;
  const localCaseId=c=>c.pair??(c.chamber?"chamber-"+c.chamber:c.seed?"seed-"+c.seed:[c.ply+1,c.move.from,c.move.to].join("_"));
  const moveId=m=>m.from.join()+"_"+m.to.join();
  let archivedGames=null,liveSeeds=null,lastLiveTrial=null,archiveRead=0;
  const localMode=()=>mode.value==="clock"||mode.value==="rook";
  function crossingGames(){
    return crossingRooks??Promise.all([import("./games/march-crossing-rook-replays.js"),json("./data/march-crossing-rooks.json")])
      .then(([{crossingRookGames},wire])=>crossingRooks=crossingRookGames(four,wire));
  }
  function physicalGames(){
    return standard??=json("./data/victory-march-games.json").then(expandMarchGames).catch(error=>{standard=null;throw error;});
  }
  function currentPhysicalGames(){
    return current??=Promise.all([physicalGames(),json("./data/march-current-games.json")])
      .then(([base,update])=>({library:currentMarchGames(base,update),changed:new Set(Object.keys(update.games))}))
      .catch(error=>{current=null;throw error;});
  }
  const extraLibraries=new Map(),extraReports=new Map();
  const dropdown=(node,items)=>node.replaceChildren(...items.map(([label,key])=>new Option(label,String(key))));
  const captureMode=()=>mode.value==="captures"||mode.value.endsWith("-captures");
  function clear(){
    ++ticket;worker?.terminate();worker=null;clearReplay();
  }
  function link(key,value){
    const current=new URL(location.href);
    if(value===null)current.searchParams.delete(key);else current.searchParams.set(key,value);
    if(current.href!==location.href)history.replaceState(null,"",current);
  }
  function status(reason){el("status").textContent=reason;}
  function linkedPly(initial,fallback){
    const value=initial&&url.searchParams.get("ply");
    return typeof value==="string"&&/^\d+$/.test(value)&&Number.isSafeInteger(Number(value))?Number(value):fallback;
  }
  function reviewWorker(script,payload,done,failed=status){
    const version=ticket;
    worker=new Worker(script,{type:"module"});
    const finish=(error,data)=>{
      if(version!==ticket)return;
      worker.terminate();worker=null;
      if(error)failed(error);else done(data);
    };
    worker.onmessage=({data})=>finish(data.error,data);
    worker.onerror=e=>finish(e.message||"Could not compute this game.");
    worker.onmessageerror=()=>finish("Could not read the computed game.");
    worker.postMessage(payload);
  }
  function localWorker(row,choice,done,action){
    reviewWorker(new URL("./march-local-defense-worker.js",import.meta.url),
      {position:library.positions[row.record.position],record:row.record,choice,action},done,
      error=>{status(error);el("run-trial").disabled=!choice;});
  }
  async function selectLocal(initial=false,nextKey=null){
    clear();const version=ticket,row=rows[games.selectedIndex],index=Number(trials.value)-1;
    const choice=localChoices.get(row.key)?.[index],m=choice?.move;
    const id=choice?localCaseId(choice):"original";
    const order=choice?.pair?"third":"second";
    const wanted=m?(initial?url.searchParams.get(order):nextKey):null;
    let active=choice;
    nextControls.hidden=!m;nextMenu.disabled=true;
    link("case",id);link("second",order==="second"&&wanted||null);link("third",order==="third"&&wanted||null);
    if(!initial){link("ply",null);link("run",null);}
    el("run-trial").disabled=!choice;
    const run=(restore=false)=>{
      link("run","1");if(!restore)link("ply",null);
      clear();el("run-trial").disabled=true;status("Playing the Black move and its continuation in the background…");
      localWorker(row,active,({branch})=>{
        el("run-trial").disabled=false;
        selectGame(library,branch,linkedPly(restore,active.third?active.ply+5:branch.challengePly));
      });
    };
    el("run-trial").onclick=()=>run();
    if(m){
      el("next-reply-label").textContent=choice.pair?"Black’s third move after White answers both bishop moves":"Black’s next move after White’s reply";
      const show=async({choices,branch})=>{
        dropdown(nextMenu,[[choice.pair?"Continue with king shuttles":"Continue with the recorded defense",""],...choices.map(move=>[
          `${move.role??move.piece.slice(0,-1).replace(/s$/,"")} (${move.from}) ${move.captured?"×":"→"} (${move.to})`,moveId(move)])]);
        const next=choices.find(move=>moveId(move)===wanted);
        nextMenu.value=next?moveId(next):"";
        nextMenu.disabled=!choices.length;
        el("run-trial").disabled=false;
        if(next)active={...choice,[order]:next};
        if(wanted&&!next){
          link(order,null);link("run",null);
          await selectGame(library,branch,branch.prefix+branch.moves.length);
          if(version===ticket)status(`The linked ${order} move is unavailable after White’s reply. Choose an available continuation.`);
          return;
        }
        if(initial&&url.searchParams.get("run")==="1"){run(true);return;}
        await selectGame(library,branch,linkedPly(initial,branch.prefix+branch.moves.length));
        if(version===ticket&&choices.length){
          el("outcome").textContent="Ready to play local reply";
          el("detail").textContent=next?`Black will play (${next.from}) ${next.captured?"×":"→"} (${next.to}), then shuttle the king.`:branch.detail;
        }
      };
      nextMenu.onchange=()=>selectLocal(false,nextMenu.value);
      if(lastNextPosition?.record===row.record&&lastNextPosition.id===id){
        await show(lastNextPosition.result);
      }else{
        el("run-trial").disabled=true;dropdown(nextMenu,[["Finding legal moves…",""]]);
        status(choice.pair?"Playing both bishop moves and White’s replies…":"Playing the first Black move and White’s response…");
        localWorker(row,choice,result=>{lastNextPosition={record:row.record,id,result};show(result);},"nextChoices");
      }
      return;
    }
    if(initial&&choice&&url.searchParams.get("run")==="1"){run(true);return;}
    await selectGame(library,row.record,linkedPly(initial,choice?.ply??row.record.challengePly));
    if(choice&&ticket===version){
      el("outcome").textContent="Ready to play local variation";
      el("detail").textContent=choice.chamber?`White has reached the fifth marked square. Black’s chamber defense is ${choice.title}. Run it to see White’s replies.`:
        `Variation ${choice.seed} chooses a legal local defense or a king shuttle on each Black turn from the lock breach.`;
    }
  }
  function selectPoint(){
    clear();
    link("ply",null);
    const row=rows[games.selectedIndex],p=points[trials.selectedIndex];
    link("case",p?String(p.ply)+(p.chain?"-chain":""):null);
    el("scope").textContent="Each branch starts after the selected physical White queen move. A live register may capture her regardless of distance or blockers. Subsequent White moves use the normal responder.";
    el("run-trial").textContent=p?.outcome?"Recompute and replay":"Run and replay";
    el("run-trial").disabled=!p;trials.disabled=!p;
    if(!p){
      status(mode.value==="captures"&&row.record.base?"After this interposition there is no eligible travelling queen move with a live register before transition entry. Earlier capture points are under the original game.":
        "This game has no eligible non-state queen move before entry into the transition area with a live register.");
      return;
    }
    const selected=ticket;
    selectGame(library,row.record,p.ply).then(()=>{
      if(selected!==ticket)return;
      el("scope").textContent="The board shows the selected White move before Black's simulated capture. The test uses an original register even if its physical ray is blocked.";
      if(p.gate){
        const g=p.gate,number=g.interior.replace(/^interior-/,"");
        el("scope").textContent=`Guarded entrance test. The queen captured the pawn at (${g.square}) in Interior ${number} of the component at (${g.origin}). Up to ${guardedCaptures.maxRegisters} original registers can capture in succession. The continuation limit is ${guardedCaptures.maxPlies} plies.`;
      }
      el("outcome").textContent=p.outcome??"Ready to run";
      el("detail").textContent=p.outcome?`Black's first simulated capture follows ply ${p.ply}. The recorded branch used ${p.registers} distinct simulated register capture(s) and ${p.plies} continuation plies. `+(p.reason??""):"Run this capture to see the live continuation and its outcome.";
      if(p.invariantFailure)el("detail").textContent+=" "+(p.invariantFailure.violations?.[0]?.reason??"A construction invariant failed.");
    });
    el("run-trial").onclick=()=>{
      clear();const version=ticket;el("run-trial").disabled=true;
      status("Computing the selected continuation in a background worker...");
      worker=new Worker(new URL("./captures/march-capture-worker.js",import.meta.url),{type:"module"});
      const finish=(error,branch)=>{
        if(ticket!==version)return;
        worker.terminate();worker=null;el("run-trial").disabled=false;
        if(error)status(error);else selectGame(library,branch,p.ply+1);
      };
      worker.onerror=e=>finish(e.message||"The capture test worker failed.");
      worker.onmessageerror=()=>finish("Could not read the capture test result.");
      worker.onmessage=({data})=>finish(data.error,data.branch);
      worker.postMessage({position:library.positions[row.record.position],record:row.record,point:p});
    };
  }
  function selectFourTest(initial=false){
    clear();
    if(!initial)link("ply",null);
    const row=rows[games.selectedIndex],probe=row.choices[trials.selectedIndex];
    if(!probe)return;
    link("case",probe.id);
    if(probe.record?.liveFourState){
      const seed=probe.record,display=result=>{
        const branch=probe.recordedVariation?result.recorded:result.branch;
        if(!branch){status(result.recordedError??"The recorded continuation could not be verified.");return;}
        let detail=branch.detail;
        if(!probe.recordedVariation&&branch.matchesRecordedMoves===false){
          detail+=" The live continuation differs from the recorded game.";
          if(seed.hasRecordedVariation)detail+=" Choose Recorded continuation to inspect its original moves.";
        }
        selectGame(library,detail===branch.detail?branch:{...branch,detail},linkedPly(initial,branch.critical?.ply));
      };
      if(lastLiveTrial?.branch.id===seed.id){display(lastLiveTrial);return;}
      status("Playing this four-state game from its recorded critical-pawn capture…");
      reviewWorker(new URL("./games/march-four-live-worker.js",import.meta.url),
        {position:library.positions[seed.position],seed},result=>{lastLiveTrial=result;display(result);});
      return;
    }
    if(probe.record){
      const version=ticket;
      selectGame(library,probe.record,linkedPly(initial,probe.ply)).then(()=>{
        if(ticket===version && probe.note)el("scope").textContent+=" "+probe.note;
      });
    }else{
      el("outcome").textContent=row.inventory?.status??"No physical witness";
      el("detail").textContent=row.inventory?.reason??"No critical-pawn stage in this pocket.";
      el("scope").textContent=row.label;
    }
  }
  async function selectRow(initial=false){
    clear();const row=rows[games.selectedIndex];
    nextControls.hidden=true;if(!initial){link("second",null);link("third",null);}
    if(!row)return;
    if(mode.value==="games")el("trial-controls").hidden=!row.choices;
    if(!initial)link("ply",null);
    link("game",row.key);
    if(localMode()){
      const show=choices=>{
        trials.replaceChildren(new Option("Recorded game","0"));
        const groups=new Map();
        for(const [i,{ply,move:m,seed,pair,title,second,chamber}] of choices.entries()){
          const label=chamber?"HALT chamber":pair?"Two consecutive bishop moves":seed?"Sustained local defenses":"Black move at ply "+(ply+1);
          let group=groups.get(label);
          if(!group){group=document.createElement("optgroup");group.label=label;groups.set(label,group);trials.append(group);}
          const name=chamber?title:pair?`${title} · ply ${ply+1} · (${m.to}) → (${second.to})`:seed?"Variation "+seed:`Ply ${ply+1} · ${m.role??m.piece.slice(0,-2)} (${m.from}) ${m.captured?"×":"→"} (${m.to})`;
          group.append(new Option(name,String(i+1)));
        }
        const wanted=initial?url.searchParams.get("case"):null;
        const i=wanted&&choices.findIndex(c=>localCaseId(c)===wanted);
        if(Number.isInteger(i)&&i>=0)trials.selectedIndex=i+1;
        trials.disabled=false;selectLocal(initial);
      };
      const cached=localChoices.get(row.key);
      if(cached)show(cached);
      else{
        dropdown(trials,[]);trials.disabled=true;el("run-trial").disabled=true;
        status("Finding every legal local Black reply along the recorded game…");
        localWorker(row,null,({choices})=>{
          choices.push(...clockBishopCases(row.record),...haltChamberCases(row.record));
          localChoices.set(row.key,choices);show(choices);
        });
      }
      return;
    }
    if(captureMode()){
      if(!row.inventory){
        // Scope the asynchronous reconstruction to this exact selection.
        // Replacing the collection or game terminates the old worker.
        const version=ticket;trials.disabled=true;dropdown(trials,[]);
        el("run-trial").disabled=true;status("Checking which White queens can be intercepted...");
        worker=new Worker(new URL("./captures/march-capture-worker.js",import.meta.url),{type:"module"});
        worker.onmessage=({data})=>{
          if(ticket!==version)return;
          worker.terminate();worker=null;
          if(data.error){status(data.error);return;}
          row.inventory={points:data.points};selectRow(initial);
        };
        worker.onerror=e=>{if(ticket===version){clear();status(e.message||"Could not determine capture points.");}};
        worker.postMessage({position:library.positions[row.record.position],record:row.record});return;
      }
      points=row.inventory.points;
      if(row.supplement?.length){
        const other=row.supplement.filter(p=>!points.some(q=>p.ply===q.ply&&Boolean(p.chain)===Boolean(q.chain)));
        points=[...points,...other].sort((a,b)=>a.ply-b.ply||Number(!!a.chain)-Number(!!b.chain));
      }
      dropdown(trials,points.map((p,i)=>[`Ply ${p.ply} · ${p.gate?"guarded entrance, successive captures":p.chain?"successive captures":"single capture"} · ${p.outcome??"run in viewer"}`,i]));
      const wanted=initial?url.searchParams.get("case"):null;
      if(wanted){const index=points.findIndex(p=>p.ply+(p.chain?"-chain":"")===wanted);if(index>=0)trials.selectedIndex=index;}
      selectPoint();return;
    }
    if(row.choices){
      const wanted=initial?(url.searchParams.get("case")??(row.referencePlies&&url.searchParams.has("ply")?"original":null)):null;
      dropdown(trials,row.choices.map((p,i)=>[p.label,i]));trials.disabled=!row.choices.length;
      const index=row.choices.findIndex(p=>p.id===wanted);if(index>=0)trials.selectedIndex=index;
      return selectFourTest(initial);
    }
    link("case",null);
    if(row.record){
      return selectGame(library,row.record,linkedPly(initial,row.inventory?.criticalPly??row.record.challengePly));
    }
    el("outcome").textContent=row.inventory?.status??"No physical witness";
    el("detail").textContent=row.inventory?.reason??"No recorded critical-pawn deviation in this interior.";
    el("scope").textContent=row.label;
  }
  async function switchCollection(initial=false){
    clear();const version=ticket,kind=mode.value;
    nextControls.hidden=true;if(!initial||!localMode()){link("second",null);link("third",null);}
    el("archive-controls").hidden=kind!=="four";
    el("four-archive").disabled=true;
    link("collection",kind==="games"?null:kind);
    if(!initial||!localMode())link("run",null);
    const departures=kind==="exits"||kind==="outside";
    games.disabled=true;el("trial-controls").hidden=kind!=="four"&&!localMode()&&!departures&&!captureMode();
    el("game-label").textContent=departures?"Released component":kind==="four"?"Placed interior":"Test game";
    el("run-trial").hidden=!captureMode()&&!localMode();el("trial-label").textContent=localMode()?"Local Black reply":kind==="four"?"Test or game":kind==="games"?"Physical line":departures?"Activation fixture":"Capture point";
    if(localMode())el("run-trial").textContent="Run local reply and replay";
    el("run-trial").disabled=true;trials.disabled=true;status("Loading the selected collection...");
    try{
      if(kind==="four"||kind==="four-captures"||localMode()){
        const mod=await import("./games/march-four-interiors.js");
        const expanded=four??await mod.expandFourStateMarch(await json("./data/march-four-interiors.json"));
        if(version!==ticket)return;four=expanded;library=four;
        if(kind==="clock"){
          clockGames??=(await import("./games/march-four-alternatives.js")).clockReviewGames(four,await json("./data/march-halt-clock.json"));
          if(version!==ticket)return;
          rows=clockGames.map(record=>({key:record.id,record,label:record.title}));
        }else if(kind==="rook"){
          const items=await crossingGames();
          if(version!==ticket)return;
          rows=items.map(({record})=>({key:record.id,record,label:record.title}));
        }else if(kind==="four-captures"){
          [fourCaptures,guardedCaptures]=await Promise.all([fourCaptures??json("./data/four-state-capture-tests.json").then(unpackMarchCaptureReport),
            guardedCaptures??json("./data/four-state-guarded-capture-tests.json").catch(()=>null)]);
          if(version!==ticket)return;
          const byGame=new Map(fourCaptures.inventory.map(r=>[r.game,r]));
          const guarded=guardedCaptures?.physicalEvidenceSha256===four.runtime.fullEvidenceSha256?
            new Map(guardedCaptures.inventory.map(r=>[r.game,r.points.map(p=>({...p,gate:r.gate}))])):new Map();
          rows=four.games.map(record=>{
            const inventory=byGame.get(record.id);
            const supplement=(guarded.get(record.id)??[]).filter(p=>!inventory?.points.some(q=>p.ply===q.ply&&Boolean(p.chain)===Boolean(q.chain)));
            const n=inventory?.points.length??0;
            const count=supplement.length?`${n} standard tests + ${supplement.length} guarded entrance test`:`${n} tests`;
            return {key:record.id,record,inventory,supplement,label:record.title+" ("+count+")"};
          });
        }else{
          if(!liveSeeds){
            const [{fourStateReplaySeeds},index]=await Promise.all([import("./games/march-four-live.js"),json("./data/march-four-seeds.json")]);
            liveSeeds=fourStateReplaySeeds(four,index);
          }
          if(version!==ticket)return;
          const exact=new Map(archivedGames?.map(g=>[g.id,g]));
          const physical=[...four.games,...liveSeeds.map(seed=>seed.hasRecordedVariation?seed:exact.get(seed.id)??seed)];
          const byId=new Map(physical.map(g=>[g.id,g])),probes=new Map((four.trials??[]).map(g=>[g.id,g]));
          el("four-archive").disabled=false;
          const filename="four-interiors-"+four.runtime.fullEvidenceSha256+".json";
          el("archive-status").textContent=archivedGames?"All "+physical.length+" recorded games are available.":"File in audit-results/victory-march/ · "+filename;
          el("four-archive").onchange=async event=>{
            const file=event.target.files[0],request=++archiveRead;
            if(!file)return;
            el("archive-status").textContent="Checking the local four-state evidence…";
            try{
              const extra=await mod.extraFourStateGames(file,four);
              if(request!==archiveRead)return;
              archivedGames=extra;
              if(mode.value==="four"){
                url.href=location.href;await switchCollection(true);
              }
            }catch(error){
              if(request===archiveRead)el("archive-status").textContent=error.message+" "+filename;
            }finally{if(request===archiveRead)el("four-archive").value="";}
          };
          const trialChoice=id=>{
            const g=probes.get(id);
            return {label:"Deviation at ply "+(g.prefix+1)+" · "+g.outcome,id,record:g,ply:g.prefix+g.moves.length};
          };
          [bishopDefense,crossingRooks]=await Promise.all([
            bishopDefense??json("./data/march-bishop-defense.json"),
            crossingGames()
          ]);
          if(version!==ticket)return;
          rows=four.inventory.map(r=>{
            const record=byId.get(r.gameId),name=componentName(r.source);
            const clock=four.positions[r.position].definition.fiftyMoveRule?"Clock gates":"No clock gates";
            const label=`${name} (${r.componentOrigin}) · ${r.interior} · ${clock} · ${record?.outcome??r.status}`;
            const choices=[{id:"march",label:record?(record.style==="register"?"Register assault":"Passive defense")+" · "+record.outcome:"Interior coverage",record,ply:record?.critical?.ply}];
            if(bishopDefense.critical.areas.includes(r.id))choices.push({id:bishopDefense.id,label:bishopDefense.title,
              record:bishopDefense,ply:bishopDefense.challengePly});
            for(const {record:rook,crossingOrigin} of crossingRooks){
              const crossing=r.source==="transitions/crossing.txt"&&r.componentOrigin.join()===crossingOrigin.join();
              if(rook.position!==r.position||(!crossing&&!rook.critical?.areas.includes(r.id)))continue;
              const choice={id:rook.id,label:rook.title,record:rook,ply:rook.challengePly};
              if(crossing&&!choices[0].record)choices.unshift(choice);
              else choices.push(choice);
            }
            for(const [policy,id] of [["Passive defense",r.passiveGameId],["Register assault",r.registerGameId]]){
              const game=byId.get(id);
              if(game && game!==record)choices.push({id:game.id,label:policy+" · "+game.outcome,record:game,ply:game.critical?.ply});
            }
            const linkedIds=[...(r.failedGameIds??[]),...(r.additionalGameIds??[])];
            const inPocket=physical.filter(g=>g.position===r.position&&g.critical?.areas?.includes(r.id));
            const others=new Set([...linkedIds.map(id=>byId.get(id)),...inPocket]);
            for(const game of others){
              if(game && !choices.some(c=>c.record===game))choices.push({id:game.id,record:game,
                ply:game.liveFourState?game.critical?.ply:game.prefix+game.moves.length,
                label:({register:"Register assault",bishop:"Bishop wait",king:"King wait"}[game.style]??"Passive defense")+" at ply "+(game.prefix+1)+" · "+(game.liveFourState?"Play full game":game.outcome)});
              if(game?.hasRecordedVariation)choices.push({id:game.id+"-recorded",record:exact.get(game.id)??game,
                recordedVariation:true,ply:game.critical.ply,label:"Recorded continuation at ply "+(game.prefix+1)});
            }
            for(const p of r.probes??[])if(probes.has(p.trialId))choices.push(trialChoice(p.trialId));
            const related=byId.get(r.relatedGameId)??probes.get(r.relatedGameId);
            if(related)choices.push({id:"passage",label:"Show the main-line passage",record:related,ply:r.transitPly,note:r.reason});
            return {choices,key:r.id??[r.position,r.source,...r.componentOrigin,r.interior].join("/"),label,inventory:r,record};
          });
          for(const [position,items] of Object.entries(four.unassigned??{})){
            const ids=items.map(p=>typeof p==="string"?p:p.trialId).filter(id=>probes.has(id));
            if(ids.length)rows.push({key:position+"/other",label:position+" · crossings and direct endings",choices:ids.map(trialChoice)});
          }
        }
      }else if(departures){
        if(kind==="exits"){
          const {firstExitLibrary}=await import("./departures/march-first-exit-library.js");
          exits??=firstExitLibrary(await json("./data/march-first-exit-seeds.json"));
        }else{
          const {outsideMarchLibrary}=await import("./departures/march-outside-library.js");
          outside??=outsideMarchLibrary(await json("./data/march-outside-activations.json"));
        }
        if(version!==ticket)return;
        library=kind==="exits"?exits:outside;
        const groups=new Map();
        for(const record of library.games){
          const key=record.row.source;
          const [component,...rest]=record.title.split(" · ");
          if(!groups.has(key))groups.set(key,{key,label:component,choices:[]});
          groups.get(key).choices.push({id:record.id,record,ply:record.activationPly??1,label:rest.join(" · ")||record.title});
        }
        rows=[...groups.values()].map(r=>({...r,label:r.label+" ("+r.choices.length+" fixtures)"}));
      }else if(["raids","raid-captures","gate","gate-captures","sacrifices","sacrifice-captures"].includes(kind)){
        const key=kind.startsWith("gate")?"gate":kind.startsWith("sacrif")?"sacrifice":"raid";
        const libraryKey=kind==="sacrifices"?"current-sacrifice":key;
        if(!extraLibraries.has(libraryKey)){
          const loaded=key==="gate"?await (await import("./captures/march-gate-witness.js")).loadMarchGateWitness()
            :key==="sacrifice"?(await import("./captures/march-sacrifice-games.js")).sacrificeReviewLibrary(
              await physicalGames(),await json("./data/march-opening-sacrifices.json"),kind==="sacrifices"?await json("./data/march-current-sacrifices.json"):undefined)
            :await (await import("./captures/march-raid-replays.js")).fetchMarchRaidReplays(await physicalGames());
          extraLibraries.set(libraryKey,loaded);
        }
        if(version!==ticket)return;
        if(captureMode()&&!extraReports.has(key))extraReports.set(key,unpackMarchCaptureReport(await json("./data/"+key+"-capture-tests.json")));
        if(version!==ticket)return;
        library=extraLibraries.get(libraryKey);
        rows=library.games.map(record=>{
          const inventory=captureMode()?extraReports.get(key).inventory.find(r=>r.game===record.id):null;
          return {key:record.id,record,inventory,label:inventory?record.title+" ("+inventory.points.length+" tests)":record.title};
        });
      }else{
        if(kind==="captures"){
          [captures,variedCaptures]=await Promise.all([captures??json("./data/march-capture-tests.json"),
            variedCaptures??json("./data/varied-capture-tests.json").then(unpackMarchCaptureReport)]);
          if(version!==ticket)return;
        }
        const [physical,latest]=await Promise.all([physicalGames(),kind==="games"?currentPhysicalGames():null]);
        varied??=(await import("./games/march-varied-blocks.js")).expandVariedBlocks(physical,await json("./data/march-varied-blocks.json"));
        if(version!==ticket)return;
        library=latest?.library??physical;
        rows=library.games.flatMap((record,i)=>{
          const inventory=captures?.inventory.find(r=>r.game===record.id);
          const row={key:record.id,record,inventory,label:kind==="captures"?record.title+" ("+(inventory?.points.length??0)+" tests)":record.title};
          const alternatives=varied.games.filter(g=>g.base===record.id);
          const changed=latest?.changed.has(record.id);
          if(!changed&&!alternatives.length)return [row];
          if(kind==="games"){
            const original=physical.games[i];
            row.referencePlies=changed;
            row.choices=[...(changed?[{id:"current",record,label:"Current strategy",ply:record.challengePly}]:[]),
              {id:"original",record:original,label:changed?"Archived reference game":"Original game",ply:original.challengePly},...alternatives.map(g=>({
              id:g.id,record:g,label:g.variantLabel,ply:g.challengePly
            }))];
            return [row];
          }
          return [row,...alternatives.map(g=>{
            const tests=variedCaptures.inventory.find(r=>r.game===g.id);
            return {key:g.id,record:g,inventory:tests,label:g.title+" ("+tests.points.length+" tests after divergence)"};
          })];
        });
      }
      const wanted=initial?url.searchParams.get("game"):null;
      dropdown(games,rows.map(r=>[r.label,r.key]));games.disabled=!rows.length;
      const index=rows.findIndex(r=>r.key===wanted||r.record?.id===wanted);
      if(index>=0)games.selectedIndex=index;
      await selectRow(initial);
    }catch(e){if(version===ticket)status("Could not load this collection. "+e.message);}
  }
  games.onchange=()=>selectRow();mode.onchange=()=>switchCollection();trials.onchange=()=>captureMode()?selectPoint():localMode()?selectLocal():selectFourTest();
  const initial=url.searchParams.get("collection");
  mode.value=Array.from(mode.options).some(o=>o.value===initial)?initial:"games";
  return switchCollection(true);
}
