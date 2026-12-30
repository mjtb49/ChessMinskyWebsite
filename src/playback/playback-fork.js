import {SparseGame,readHistoricalPosition} from "../chess/game.js";
import {forkMachineHistory} from "./abstract-machine.js";

// Read future authored moves without changing the paused viewer, its input
// choices, or any live pieces. Chapter identities and history prefixes also
// distinguish repeated visits to the same marks.
export function forkAtDeviation(game,playback,options) {
  const index=playback?.deviation?.index, before=readHistoricalPosition(game.history[index]);
  if(!before)return null;
  const shadow=new SparseGame(game.store);
  shadow.restore(before);forkMachineHistory(game,shadow,index);
  return forkPlayback(playback,shadow,options);
}

// Forward strategy previews need only the retained cursor and its original
// input chapter, even across many iterations of the same state.
function routeChapters(chapters,history) {
  let i=chapters.length-1;
  if(i<0)return [];
  while(i>0){
    const entry=chapters[i].playback;
    if(history.length>=entry.baseLength&&history[entry.baseLength-1]===entry.baseTail)break;
    i--;
  }
  const chapter=chapters[i],entry=chapter.inputEntryIndex;
  if(entry===undefined)return [chapter];
  const cursor={...chapter,inputEntryIndex:0};
  return entry===i?[cursor]:[{...chapters[entry],inputEntryIndex:0},cursor];
}

// The caller supplies a private board at the playback cursor or an exact
// prefix of it. Branches keep independent cursors and input confirmations.
export function forkPlayback(playback,shadow,{forwardOnly=false}={}) {
  const clone=source=>Object.assign(Object.create(Object.getPrototypeOf(source)),source,
    {game:shadow,validateMoves:false,busy:false});
  const route=clone(playback);
  if(playback.machine) {
    route.whiteInputs=new WeakMap();
    const chapters=forwardOnly?routeChapters(playback.chapters,shadow.history):playback.chapters;
    route.chapters=chapters.map(chapter=>{
      const copy=clone(chapter.playback);
      const key=chapter.context.whiteInputKey;
      const input=playback.whiteInputs.get(key);
      // Repeated WHITE chapters share one confirmation. Rebind it once at
      // the original prompted move so speculative Undo belongs to the fork.
      if(input?.entry===chapter.playback)route.whiteInputs.set(key,{...input,entry:copy});
      return {...chapter,playback:copy};
    });
  }
  route.sync();
  return route;
}
