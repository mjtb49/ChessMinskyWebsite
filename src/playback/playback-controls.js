import {yieldViewerControl} from "./programmed-play.js";

const playbackSpeed = (speed) =>
  Math.max(0.1, Math.min(8, Number(speed) || 1));

// Animation timestamps and autoplay waits share this clock across positions.
// Changing speed preserves elapsed progress and retimes only the remaining wait.
export class PlaybackClock {
  constructor(speed = 1, now = () => performance.now()) {
    this.readTime = now;
    this.speed = playbackSpeed(speed);
    this.wallTime = now();
    this.elapsed = 0;
    this.timers = new Set();
  }
  now() {
    return this.elapsed + (this.readTime() - this.wallTime) * this.speed;
  }
  setSpeed(speed) {
    this.elapsed = this.now();
    this.wallTime = this.readTime();
    this.speed = playbackSpeed(speed);
    for (const timer of this.timers) {
      clearTimeout(timer.id);
      this.schedule(timer);
    }
    return this.speed;
  }
  setTimeout(callback, delay) {
    const timer = { callback, due: this.now() + delay, id: null };
    this.timers.add(timer);
    this.schedule(timer);
    return timer;
  }
  schedule(timer) {
    timer.id = setTimeout(
      () => {
        if (!this.timers.delete(timer)) return;
        timer.callback();
      },
      Math.max(0, (timer.due - this.now()) / this.speed),
    );
  }
  clearTimeout(timer) {
    if (!timer) return;
    clearTimeout(timer.id);
    this.timers.delete(timer);
  }
}

// One awaited move/animation at a time. Pause invalidates scheduled successors,
// never interrupts an in-flight legality check or commits an extra move.
export class PlaybackControls {
  constructor({
    step,
    previous,
    canAdvance,
    prepareNext,
    visit,
    delay = () => 100,
    onChange = () => {},
    clock = new PlaybackClock(),
  }) {
    Object.assign(this, {
      step,
      previous,
      canAdvance,
      prepareNext,
      visit,
      delay,
      onChange,
      clock,
    });
    this.phase = "idle";
    this.generation = 0;
    this.timer = null;
  }
  get running() {
    return this.phase === "auto-ready" || this.phase === "auto-step";
  }
  get stateJump() {
    return this.phase === "state-jump";
  }
  get busy() {
    return this.phase === "auto-step" || this.phase === "manual-step" ||
      this.phase === "finishing-step" || this.stateJump;
  }
  pause() {
    if (this.phase === "auto-step") this.phase = "finishing-step";
    if (this.phase === "auto-ready") this.phase = "idle";
    this.generation++;
    this.clock.clearTimeout(this.timer);
    this.timer = null;
    this.onChange();
  }
  async play() {
    if (this.running || this.busy || !this.canAdvance()) return false;
    this.phase = "auto-ready";
    const generation = ++this.generation;
    this.onChange();
    const tick = async () => {
      if (!this.running || generation !== this.generation) return;
      this.timer = null;
      if (!this.canAdvance()) {
        this.pause();
        return;
      }
      this.phase = "auto-step";
      this.onChange();
      let result;
      try {
        result = await this.step();
      } catch {
        result = { ok: false };
      } finally {
        this.phase = this.running ? "auto-ready" : "idle";
        this.onChange();
      }
      if (generation !== this.generation) return;
      // The move is visible and can already be undone. Wait for the next
      // position's decision outside the busy phase before scheduling its move.
      if (result?.ok && this.prepareNext) {
        await this.prepareNext();
        if (generation !== this.generation) return;
      }
      if (!result?.ok || !this.canAdvance()) {
        this.pause();
        return;
      }
      this.timer = this.clock.setTimeout(tick, this.delay());
    };
    await tick();
    return true;
  }
  async next() {
    return this.run(() => this.step());
  }
  async back() {
    return this.run(() => this.previous());
  }
  async nextState() {
    return this.run(async () => {
      const initial = this.visit();
      const generation = this.generation;
      let lastYield = performance.now();
      let result = { ok: false };
      do {
        if (performance.now() - lastYield >= 16) {
          await yieldViewerControl();
          lastYield = performance.now();
        }
        if (generation !== this.generation || !this.canAdvance()) break;
        result = await this.step();
      } while (result?.ok && this.visit() === initial);
      return result;
    }, "state-jump");
  }
  async run(action, phase = "manual-step") {
    this.pause();
    if (this.busy) return false;
    this.phase = phase;
    this.onChange();
    try {
      return await action();
    } finally {
      this.phase = "idle";
      this.onChange();
    }
  }
}

export function playbackTiming(speed) {
  const multiplier = playbackSpeed(speed);
  return {
    duration: 220 / multiplier,
    lead: 70 / multiplier,
    tail: 80 / multiplier,
    delay: 110 / multiplier,
  };
}

// Describe only actionable input stops, not ordinary WHITE loop-count settings.
export function playbackInputPrompt(
  playback,
  { choice = "", whiteIterationsVisible = false } = {},
) {
  if (!playback || playback.paused || playback.complete) return null;
  if (playback.needsWhiteInput)
    return {
      title: "Waiting for White input",
      field: "white-iterations",
      message: `WHITE input: Choose a positive loop count in the right panel. Submit input → ${playback.whiteInputMovePending ? "confirms it and plays this move" : "confirms it; the prompted move has already been played"}. Then use Play to run the remaining iterations or State → to finish one iteration at a time, without another input stop.`,
    };
  if (playback.needsInput)
    return {
      title: "Waiting for Black input",
      field: "line-input",
      message:
        "BLACK input: Choose a nonnegative integer and an S-square offset in the right panel, then Submit input → plays this move. 0 is also a valid choice.",
    };
  if (
    playback.machine &&
    whiteIterationsVisible &&
    playback.whiteIterations === null
  )
    return {
      title: "Check WHITE iteration count",
      field: "white-iterations",
      message:
        "Enter a positive exact integer in WHITE iterations in the right panel. Playback will use that many increments automatically.",
    };
  if (
    playback.choices.length > 1 &&
    !playback.choices.every((move) => move.edge?.equivalent) &&
    !playback.automaticWhiteChoice?.() &&
    !choice
  )
    return {
      title: "Choose a continuation",
      field: "line-choice",
      message:
        "Select a recorded continuation in the right panel, then click Move → or Play.",
    };
  return null;
}

export function keyboardPlaybackAction(event) {
  if (
    event.defaultPrevented ||
    event.ctrlKey ||
    event.altKey ||
    event.metaKey ||
    event.shiftKey
  )
    return null;
  if (event.target?.closest?.("input,select,textarea,[contenteditable='true']"))
    return null;
  if (event.key === " " && event.target?.closest?.("button,summary"))
    return null;
  return (
    {
      ArrowRight: "next",
      ArrowLeft: "back",
      ArrowDown: "nextState",
      ArrowUp: "previousState",
      " ": "toggle",
    }[event.key] ?? null
  );
}
