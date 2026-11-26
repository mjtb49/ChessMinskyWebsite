import {SparseGame} from "../chess/game.js";

// Read future authored moves without changing the paused viewer, its input
// choices, or any live pieces. Chapter identities and history prefixes also
// distinguish repeated visits to the same marks.
export function forkAtDeviation(game,playback) {
  const index=playback?.deviation?.index, before=game.history[index]?.before;
  if(!before)return null;
  const shadow=new SparseGame(game.store);
  shadow.restore(before);shadow.history=game.history.slice(0,index);
  const clone=source=>Object.assign(Object.create(Object.getPrototypeOf(source)),source,
    {game:shadow,validateMoves:false,busy:false});
  const route=clone(playback);
  if(playback.machine) {
    route.chapters=playback.chapters.map(chapter=>({...chapter,playback:clone(chapter.playback)}));
    route.whiteInputs=new WeakMap();
    for(const chapter of playback.chapters) {
      const input=playback.whiteInputs.get(chapter.context.whiteInputKey);
      if(input)route.whiteInputs.set(chapter.context.whiteInputKey,{...input,
        entry:route.chapters[playback.chapters.findIndex(c=>c.playback===input.entry)]?.playback});
    }
  }
  route.sync();
  return route;
}
