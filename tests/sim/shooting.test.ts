import { describe, expect, it } from 'vitest';
import type { Attributes } from '../../src/shared/types';
import { debugGiveBall, dunkRangeOf, pressureFactor, SIM } from '../../src/sim/index';
import { idle, liveScene, pad, place, step, stepUntil, takeTimedShot, type SetupOptions } from './helpers';

const HOOP_X = 88.75;

interface PctOptions extends SetupOptions {
  defender?: { dist: number; jump?: boolean };
  releaseOffset?: number;
}

function pct(dist: number, n: number, o: PctOptions = {}): { pct: number; threes: number; blocked: number } {
  let made = 0;
  let threes = 0;
  let blocked = 0;
  let counted = 0;
  for (let i = 0; i < n; i++) {
    const state = liveScene({ ...o, seed: 1000 + i });
    place(state, 0, HOOP_X - dist, 25);
    if (o.defender) place(state, 2, HOOP_X - dist + o.defender.dist, 25);
    debugGiveBall(state, 0);
    const r = takeTimedShot(state, 0, o.releaseOffset ?? 0);
    if (r.blocked) {
      blocked++;
      continue;
    }
    counted++;
    if (r.made) made++;
    if (r.value === 3) threes++;
  }
  return { pct: made / Math.max(1, counted), threes, blocked };
}

function attrsFor(a: Partial<Attributes>): Partial<Attributes>[] {
  return [a];
}

describe('shot percentages', () => {
  it('matches the open bands for an average shooter', () => {
    const layup = pct(6, 500).pct;
    const ten = pct(10, 500).pct;
    const eighteen = pct(18, 500).pct;
    const three = pct(24.5, 700);
    expect(layup).toBeGreaterThan(0.78);
    expect(layup).toBeLessThan(0.92);
    expect(ten).toBeGreaterThan(0.52);
    expect(ten).toBeLessThan(0.68);
    expect(eighteen).toBeGreaterThan(0.4);
    expect(eighteen).toBeLessThan(0.56);
    expect(three.pct).toBeGreaterThan(0.29);
    expect(three.pct).toBeLessThan(0.43);
    expect(three.threes).toBeGreaterThan(150);
  });

  it('scales three-point accuracy with the shooting rating', () => {
    const low = pct(24.5, 600, { attrs: attrsFor({ shooting: 0 }) }).pct;
    const high = pct(24.5, 600, { attrs: attrsFor({ shooting: 10 }) }).pct;
    expect(low).toBeGreaterThan(0.11);
    expect(low).toBeLessThan(0.26);
    expect(high).toBeGreaterThan(0.44);
    expect(high).toBeLessThan(0.6);
  });

  it('shooting 9 beats shooting 2 from 20 feet', () => {
    const low = pct(20, 400, { attrs: attrsFor({ shooting: 2 }) }).pct;
    const high = pct(20, 400, { attrs: attrsFor({ shooting: 9 }) }).pct;
    expect(high).toBeGreaterThan(low + 0.15);
  });

  it('drops under defensive pressure and more against a taller defender', () => {
    const open = pct(18, 500).pct;
    const guarded = pct(18, 500, { defender: { dist: 2.5 } }).pct;
    const tall = pct(18, 500, { defender: { dist: 2.5 }, attrs: [{}, {}, { height: 10, blocking: 10 }] }).pct;
    const short = pct(18, 500, { defender: { dist: 2.5 }, attrs: [{}, {}, { height: 0, blocking: 0 }] }).pct;
    expect(guarded).toBeLessThan(open - 0.04);
    expect(tall).toBeLessThan(short - 0.03);
  });

  it('height contests better in the pressure formula', () => {
    const mk = (height: number) => {
      const s = liveScene({ attrs: [{}, {}, { height }] });
      place(s, 0, 70, 25);
      place(s, 2, 72.5, 25);
      return pressureFactor(s, s.players[0], false);
    };
    expect(mk(9)).toBeLessThan(mk(2));
    expect(mk(2)).toBeLessThan(1);
  });

  it('punishes bad release timing', () => {
    const good = pct(18, 500).pct;
    const early = pct(18, 500, { releaseOffset: -14 }).pct;
    expect(early).toBeLessThan(good - 0.06);
  });

  it('fire adds about 35 points on jumpers, capped', () => {
    const three = pct(24.5, 500, { modifiers: { alwaysOnFire: true } }).pct;
    const close = pct(10, 400, { modifiers: { alwaysOnFire: true }, attrs: attrsFor({ shooting: 10 }) }).pct;
    expect(three).toBeGreaterThan(0.62);
    expect(three).toBeLessThan(0.8);
    expect(close).toBeLessThan(SIM.shot.fireCap + 0.04);
    expect(close).toBeGreaterThan(0.84);
  });
});

describe('shot selection', () => {
  function shotFrom(dist: number, inputs: Partial<ReturnType<typeof pad>>, attrs: Partial<Attributes> = {}): string {
    const state = liveScene({ attrs: [attrs] });
    place(state, 0, HOOP_X - dist, 25);
    debugGiveBall(state, 0);
    const run = idle();
    run[0] = pad({ mx: 1, ...inputs, shoot: false });
    step(state, run, 20);
    run[0] = pad({ mx: 1, ...inputs, shoot: true });
    step(state, run, 1);
    return state.players[0].action;
  }

  it('starts the shot on the tick of the press', () => {
    const state = liveScene();
    const run = idle();
    run[0].shoot = true;
    step(state, run, 1);
    expect(state.players[0].action).toBe('jumpShot');
  });

  it('dunking 8 dunks from farther than dunking 2', () => {
    const lo = liveScene({ attrs: [{ dunking: 2 }] });
    const hi = liveScene({ attrs: [{ dunking: 8 }] });
    expect(dunkRangeOf(hi, 0, false)).toBeGreaterThan(dunkRangeOf(lo, 0, false) + 4);
    expect(dunkRangeOf(hi, 0, true)).toBeGreaterThan(dunkRangeOf(hi, 0, false));
    expect(shotFrom(16, {}, { dunking: 8 })).toBe('dunk');
    expect(shotFrom(16, {}, { dunking: 2 })).not.toBe('dunk');
    expect(shotFrom(10, { turbo: true }, { dunking: 2 })).toBe('dunk');
  });

  it('picks layup, hook, fadeaway and leaner from context', () => {
    expect(shotFrom(9, {}, { dunking: 0 })).toBe('layup');
    const hook = liveScene();
    place(hook, 0, HOOP_X - 9, 25);
    debugGiveBall(hook, 0);
    const run = idle();
    run[0] = pad({ my: 1, shoot: true });
    step(hook, run, 1);
    expect(hook.players[0].action).toBe('hook');

    const fade = liveScene();
    run[0] = pad({ mx: -1, shoot: true });
    step(fade, run, 2);
    expect(fade.players[0].anim).toBe('fadeaway');
    const lean = liveScene();
    run[0] = pad({ mx: 1, shoot: true });
    step(lean, run, 2);
    expect(lean.players[0].anim).toBe('leaner');
  });

  it('a short standing tap is a pump fake and keeps the ball', () => {
    const state = liveScene();
    const run = idle();
    run[0].shoot = true;
    step(state, run, 2);
    run[0].shoot = false;
    step(state, run, 2);
    expect(state.players[0].action).toBe('pumpFake');
    expect(state.players[0].hasBall).toBe(true);
    step(state, run, 30);
    expect(state.players[0].action).toBe('free');
  });

  it('dunks fly a long arc, hang on the rim, then score', () => {
    const state = liveScene({ attrs: [{ dunking: 9 }] });
    place(state, 0, HOOP_X - 22, 25);
    debugGiveBall(state, 0);
    const run = idle();
    run[0] = pad({ mx: 1, turbo: true });
    const events: Parameters<typeof step>[3] = [];
    stepUntil(state, () => run, (s) => HOOP_X - s.players[0].pos.x < 16.5, 200);
    run[0].shoot = true;
    const startTick = state.tick;
    const startX = state.players[0].pos.x;
    let peak = 0;
    const ok = stepUntil(
      state,
      () => run,
      (s, ev) => {
        peak = Math.max(peak, s.players[0].pos.z);
        return ev.some((e) => e.type === 'score');
      },
      200,
      events,
    );
    expect(ok).toBe(true);
    const air = (state.tick - startTick) / 60;
    expect(air).toBeGreaterThan(0.8);
    expect(air).toBeLessThan(1.25);
    expect(HOOP_X - startX).toBeGreaterThan(12);
    expect(peak).toBeGreaterThan(3);
    expect(state.players[0].action).toBe('hang');
    expect(state.hoops[1].hung).toBe(true);
    expect(state.hoops[1].shake).toBeGreaterThan(0);
    expect(state.players[0].animVariant).toBeGreaterThanOrEqual(2);
    expect(state.players[0].stats.dunks).toBe(1);
    expect(state.score[0]).toBe(2);
    step(state, idle(), 90);
    expect(state.players[0].pos.z).toBe(0);
    expect(state.hoops[1].hung).toBe(false);
  });
});
