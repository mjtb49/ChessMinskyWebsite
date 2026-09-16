// One awaited move/animation at a time. Pause invalidates scheduled successors,
// never interrupts an in-flight legality check or commits an extra move.
export class PlaybackControls {
  constructor({step,previous,canAdvance,visit,delay=()=>100,onChange=()=>{}}) {
    Object.assign(this,{step,previous,canAdvance,visit,delay,onChange});
    this.running=false;this.busy=false;this.generation=0;this.timer=null;
  }
  pause() { this.running=false;this.generation++;clearTimeout(this.timer);this.timer=null;this.onChange(); }
  async play() {
    if(this.running || this.busy || !this.canAdvance())return false;
    this.running=true;const generation=++this.generation;this.onChange();
    const tick=async()=>{
      if(!this.running || generation!==this.generation)return;
      if(!this.canAdvance()){this.pause();return;}
      this.busy=true;this.onChange();
      let result;
      try {result=await this.step();} catch {result={ok:false};}
      finally {this.busy=false;this.onChange();}
      if(generation!==this.generation)return;
      if(!result?.ok || !this.canAdvance()){this.pause();return;}
      this.timer=setTimeout(tick,this.delay());
    };
    await tick();return true;
  }
  async next() { return this.run(()=>this.step()); }
  async back() { return this.run(()=>this.previous()); }
  async nextState() {
    return this.run(async()=>{
      this.stateJump=true;
      const initial=this.visit();let result={ok:false};
      try {do {
        if(!this.canAdvance())break;
        result=await this.step();
      } while(result?.ok && this.visit()===initial);} finally {this.stateJump=false;}
      return result;
    });
  }
  async run(action) {
    this.pause();if(this.busy)return false;
    this.busy=true;this.onChange();
    try{return await action();}finally{this.busy=false;this.onChange();}
  }
}

export function playbackTiming(speed) {
  const multiplier=Math.max(.25,Math.min(8,Number(speed)||1));
  return {duration:220/multiplier,lead:70/multiplier,tail:80/multiplier,delay:110/multiplier};
}

export function keyboardPlaybackAction(event) {
  if(event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey)return null;
  if(event.target?.closest?.("input,select,textarea,[contenteditable='true']"))return null;
  if(event.key===" " && event.target?.closest?.("button,summary"))return null;
  return {ArrowRight:"next",ArrowLeft:"back",ArrowDown:"nextState",ArrowUp:"previousState", " ":"toggle"}[event.key] ?? null;
}
