// Read-only replays advance immediately and pause between displayed turns.
// Each run owns its timeout so replacing the selection also cancels its tick.
export class ReplayTimer {
  constructor(delay, onChange) {
    this.delay = delay;
    this.onChange = onChange;
    this.run = null;
  }

  get playing() {
    return this.run !== null;
  }

  stop() {
    if (this.run) clearTimeout(this.run.timer);
    this.run = null;
    this.onChange(false);
  }

  play(advance) {
    if (this.playing) return;
    const run = {timer: null};
    this.run = run;
    this.onChange(true);
    const tick = () => {
      if (this.run !== run) return;
      const hasNext = advance();
      if (this.run !== run) return;
      if (hasNext) run.timer = setTimeout(tick, this.delay);
      else this.stop();
    };
    tick();
  }
}
