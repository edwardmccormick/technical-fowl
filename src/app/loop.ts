export const TICK_SECONDS = 1 / 60;

export interface LoopHooks {
  /** Runs once per rendered frame before any ticks (input polling). */
  frame(): void;
  /** Runs once per fixed simulation tick. */
  tick(): void;
  /** alpha is the fraction of a tick that has passed since the last tick. */
  render(alpha: number): void;
}

const MAX_CATCHUP_TICKS = 5;

export function startLoop(hooks: LoopHooks): () => void {
  let last = performance.now();
  let acc = 0;
  let raf = 0;
  let stopped = false;

  const step = (now: number) => {
    if (stopped) return;
    raf = requestAnimationFrame(step);
    acc += Math.min(0.25, (now - last) / 1000);
    last = now;
    hooks.frame();
    let ticks = 0;
    while (acc >= TICK_SECONDS && ticks < MAX_CATCHUP_TICKS) {
      hooks.tick();
      acc -= TICK_SECONDS;
      ticks++;
    }
    // A long stall (tab in background) must not cause a burst of catch-up ticks.
    if (acc > TICK_SECONDS * MAX_CATCHUP_TICKS) acc = 0;
    hooks.render(acc / TICK_SECONDS);
  };
  raf = requestAnimationFrame(step);
  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
  };
}
