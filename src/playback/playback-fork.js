import {SparseGame,readHistoricalPosition} from "../chess/game.js";

// Read future authored moves without changing the paused viewer, its input
// choices, or any live pieces. Chapter identities and history prefixes also
// distinguish repeated visits to the same marks.
export function forkAtDeviation(game,playback) {
  const index=playback?.deviation?.index, before=readHistoricalPosition(game.history[index]);
  if(!before)return null;
  const shadow=new SparseGame(game.store);
  shadow.restore(before);shadow.history=game.history.slice(0,index);
  const clone=source=>Object.assign(Object.create(Object.getPrototypeOf(source)),source,
    {game:shadow,validateMoves:false,busy:false});
  const route=clone(playback);
  if(playback.machine) {
    route.whiteInputs=new WeakMap();
    route.chapters=playback.chapters.map(chapter=>{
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
