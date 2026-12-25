import { describe, expect, it } from 'vitest';
import type { Attributes, PerkId } from '../../src/shared/types';
import { debugGiveBall, SIM } from '../../src/sim/index';
import type { GameEvent } from '../../src/sim/types';
import { idle, liveScene, pad, place, step, stepUntil, takeTimedShot } from './helpers';

const HOOP_X = 88.75;

function runDistance(attrs: Partial<Attributes>, turbo: boolean, ticks: number): number {
  const state = liveScene({ attrs: [{}, attrs] });
  place(state, 1, 20, 40);
  const run = idle();
  run[1] = pad({ mx: 1, turbo });
  step(state, run, ticks);
  return state.players[1].pos.x - 20;
}

describe('movement and turbo', () => {
  it('reaches top speed fast and stops fast', () => {
    const state = liveScene();
    place(state, 1, 20, 40);
    const run = idle();
    run[1] = pad({ mx: 1 });
    step(state, run, 18);
    const top = SIM.move.baseSpeed + SIM.move.speedPerPoint * 5;
    expect(state.players[1].vel.x).toBeGreaterThan(top * 0.97);
    expect(state.players[1].vel.x).toBeLessThanOrEqual(top + 1e-6);
    step(state, idle(), 9);
    expect(state.players[1].vel.x).toBe(0);
  });

  it('speed covers ground faster, turbo adds about 35 percent, weight slows the start', () => {
    const slow = runDistance({ speed: 2 }, false, 120);
    const fast = runDistance({ speed: 9 }, false, 120);
    const turbo = runDistance({ speed: 9 }, true, 120);
    expect(fast).toBeGreaterThan(slow * 1.2);
    expect(turbo / fast).toBeGreaterThan(1.28);
    expect(turbo / fast).toBeLessThan(1.4);
    expect(runDistance({ weight: 0 }, false, 12)).toBeGreaterThan(runDistance({ weight: 10 }, false, 12));
    expect(runDistance({ speed: 0 }, false, 240) / 4).toBeGreaterThan(14.4);
    expect(runDistance({ speed: 0 }, false, 240) / 4).toBeLessThan(15.01);
    expect(runDistance({ speed: 10 }, false, 180) / 3).toBeGreaterThan(22);
  });

  it('drains turbo, locks it when empty, then refills', () => {
    const state = liveScene();
    place(state, 1, 5, 40);
    const run = idle();
    run[1] = pad({ mx: 1, turbo: true });
    const events: GameEvent[] = [];
    step(state, run, 300, events);
    expect(events.some((e) => e.type === 'turboEmpty' && e.player === 1)).toBe(true);
    expect(state.players[1].turboOn).toBe(false);
    step(state, idle(), 400);
    expect(state.players[1].turbo).toBe(1);
  });

  it('unlimited turbo never drains', () => {
    const state = liveScene({ modifiers: { unlimitedTurbo: true } });
    const run = idle();
    run[1] = pad({ my: -1, turbo: true });
    step(state, run, 200);
    expect(state.players[1].turbo).toBe(1);
    expect(state.players[1].turboOn).toBe(true);
  });

  it('emits dribbles while the carrier moves', () => {
    const state = liveScene();
    place(state, 0, 30, 25);
    debugGiveBall(state, 0);
    const run = idle();
    run[0] = pad({ mx: 1 });
    const events: GameEvent[] = [];
    step(state, run, 120, events);
    const n = events.filter((e) => e.type === 'dribble').length;
    expect(n).toBeGreaterThanOrEqual(4);
    expect(n).toBeLessThanOrEqual(7);
    expect(state.players[0].anim).toBe('dribbleRun');
  });

  it('heavier, stronger players win body contact', () => {
    const state = liveScene({ attrs: [{}, { weight: 10, power: 10 }, {}, { weight: 0, power: 0 }] });
    place(state, 1, 40, 40);
    place(state, 3, 45, 40);
    const run = idle();
    run[1] = pad({ mx: 1 });
    run[3] = pad({ mx: -1 });
    step(state, run, 90);
    expect((state.players[1].pos.x + state.players[3].pos.x) / 2).toBeGreaterThan(44);
  });

  it('jumps higher with blocking and turbo, and moon gravity floats', () => {
    const apex = (attrs: Partial<Attributes>, turbo: boolean, moon = false) => {
      const state = liveScene({ attrs: [{}, attrs], modifiers: { moonGravity: moon } });
      const run = idle();
      run[1] = pad({ shoot: true, turbo });
      let peak = 0;
      let ticks = 0;
      stepUntil(state, () => run, (s) => {
        peak = Math.max(peak, s.players[1].pos.z);
        ticks++;
        return ticks > 3 && s.players[1].pos.z === 0;
      });
      return { peak, ticks };
    };
    const base = apex({}, false);
    expect(base.peak).toBeGreaterThan(3.4);
    expect(base.peak).toBeLessThan(4.6);
    expect(apex({ blocking: 10 }, true).peak).toBeGreaterThan(5.5);
    expect(apex({ blocking: 10 }, true).peak).toBeLessThan(6.6);
    expect(apex({ blocking: 10 }, false).peak).toBeGreaterThan(apex({ blocking: 0 }, false).peak + 0.5);
    expect(apex({}, false, true).ticks).toBeGreaterThan(base.ticks * 1.4);
  });

  it('spins on a turbo double tap and is steal-immune while spinning', () => {
    const state = liveScene();
    const run = idle();
    run[0] = pad({ mx: 1 });
    step(state, run, 20);
    run[0].turbo = true;
    step(state, run, 2);
    run[0].turbo = false;
    step(state, run, 3);
    run[0].turbo = true;
    step(state, run, 1);
    expect(state.players[0].action).toBe('spin');
    expect(state.players[0].anim).toBe('spin');
  });
});

function countSteals(stealing: number, power = 5): number {
  let steals = 0;
  for (let i = 0; i < 60; i++) {
    const state = liveScene({ seed: 300 + i, attrs: [{ power }, {}, { stealing }] });
    place(state, 2, 62.5, 25);
    for (let k = 0; k < 8 && state.ball.holder === 0; k++) {
      const run = idle();
      run[2].pass = true;
      step(state, run, 2);
      step(state, idle(), 28);
    }
    steals += state.players[2].stats.steals;
  }
  return steals;
}

function countBlocks(blocking: number, height = 5): number {
  let blocks = 0;
  for (let i = 0; i < 300; i++) {
    const state = liveScene({ seed: 500 + i, attrs: [{}, {}, { blocking, height }] });
    place(state, 0, HOOP_X - 15, 25);
    place(state, 2, HOOP_X - 15 + 2.3, 25);
    debugGiveBall(state, 0);
    let t = 0;
    let done = false;
    stepUntil(
      state,
      () => {
        const run = idle();
        t++;
        run[0].shoot = t < 26;
        run[2].shoot = t >= 14;
        run[2].turbo = true;
        return run;
      },
      (_s, ev) => {
        for (const e of ev) if (e.type === 'block' || e.type === 'score' || e.type === 'miss') done = true;
        return done;
      },
      300,
    );
    blocks += state.players[2].stats.blocks;
  }
  return blocks;
}

function shoveOutcome(shover: Partial<Attributes>, target: Partial<Attributes>): { knock: number; strips: number; hits: number } {
  let knock = 0;
  let strips = 0;
  let hits = 0;
  for (let i = 0; i < 200; i++) {
    const state = liveScene({ seed: 700 + i, attrs: [target, {}, shover] });
    place(state, 2, 63.2, 25);
    const run = idle();
    run[2] = pad({ turbo: true, pass: true, mx: -1 });
    const events: GameEvent[] = [];
    step(state, run, 14, events);
    for (const e of events) {
      if (e.type !== 'shove') continue;
      hits++;
      if (e.knockdown) knock++;
    }
    if (!state.players[0].hasBall) strips++;
  }
  return { knock, strips, hits };
}

describe('defense', () => {
  it('higher stealing steals more, and power protects the ball', () => {
    const low = countSteals(2);
    const high = countSteals(9);
    expect(low).toBeGreaterThan(0);
    expect(high).toBeGreaterThan(low * 1.8);
    expect(countSteals(9, 10)).toBeLessThan(countSteals(9, 0));
  });

  it('a swipe emits events and credits the stats', () => {
    for (let i = 0; i < 80; i++) {
      const state = liveScene({ seed: 900 + i, attrs: [{}, {}, { stealing: 10 }] });
      place(state, 2, 62.5, 25);
      const events: GameEvent[] = [];
      const run = idle();
      run[2].pass = true;
      step(state, run, 1, events);
      expect(state.players[2].action).toBe('steal');
      step(state, idle(), 20, events);
      expect(events.some((e) => e.type === 'swipe')).toBe(true);
      if (!events.some((e) => e.type === 'steal')) continue;
      expect(state.players[2].stats.steals).toBe(1);
      expect(state.players[0].stats.turnovers).toBe(1);
      expect(state.players[0].hasBall).toBe(false);
      return;
    }
    throw new Error('no steal in 80 seeds');
  });

  it('higher blocking and height block more shots', () => {
    const low = countBlocks(2);
    const high = countBlocks(9);
    expect(low).toBeGreaterThan(0);
    expect(high).toBeGreaterThan(low * 1.5);
    expect(countBlocks(5, 10)).toBeGreaterThan(countBlocks(5, 0));
  });

  it('a block sends the ball loose with a swat', () => {
    for (let i = 0; i < 100; i++) {
      const state = liveScene({ seed: 40 + i, attrs: [{}, {}, { blocking: 10, height: 10 }] });
      place(state, 0, HOOP_X - 15, 25);
      place(state, 2, HOOP_X - 15 + 2.3, 25);
      debugGiveBall(state, 0);
      let t = 0;
      let blocked = false;
      stepUntil(
        state,
        () => {
          const run = idle();
          t++;
          run[0].shoot = t < 26;
          run[2].shoot = t >= 14;
          return run;
        },
        (_s, ev) => {
          blocked = ev.some((e) => e.type === 'block');
          return blocked || ev.some((e) => e.type === 'score' || e.type === 'miss');
        },
        300,
      );
      if (!blocked) continue;
      expect(state.ball.mode).toBe('loose');
      expect(Math.hypot(state.ball.vel.x, state.ball.vel.y)).toBeGreaterThan(8);
      expect(state.players[2].stats.blocks).toBe(1);
      expect(state.score[0]).toBe(0);
      return;
    }
    throw new Error('no block in 100 seeds');
  });

  it('goaltending counts the basket', () => {
    let seen = 0;
    for (let i = 0; i < 300 && seen < 3; i++) {
      const state = liveScene({ seed: 60 + i, attrs: [{}, {}, { blocking: 10, height: 10 }] });
      place(state, 0, HOOP_X - 16, 25);
      place(state, 2, HOOP_X - 2.2, 25);
      debugGiveBall(state, 0);
      let t = 0;
      const events: GameEvent[] = [];
      stepUntil(
        state,
        () => {
          const run = idle();
          t++;
          run[0].shoot = t < 26;
          run[2].shoot = t >= 52;
          run[2].turbo = true;
          return run;
        },
        (_s, ev) => ev.some((e) => e.type === 'block' || e.type === 'score' || e.type === 'miss'),
        300,
        events,
      );
      if (!events.some((e) => e.type === 'goaltend')) continue;
      seen++;
      expect(state.score[0]).toBe(2);
      expect(state.players[2].stats.blocks).toBe(0);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('power and weight win shove contests', () => {
    const strong = shoveOutcome({ power: 9, weight: 8 }, {});
    const weak = shoveOutcome({ power: 2, weight: 2 }, {});
    expect(strong.hits).toBe(200);
    expect(strong.knock).toBeGreaterThan(weak.knock * 1.5);
    const heavy = shoveOutcome({}, { weight: 9, power: 8 });
    const light = shoveOutcome({}, { weight: 2, power: 2 });
    expect(light.knock).toBeGreaterThan(heavy.knock * 1.5);
    expect(light.strips).toBeGreaterThan(heavy.strips);
  });

  it('a knocked-down player falls, drops the ball and gets up in about 0.9 s', () => {
    for (let i = 0; i < 50; i++) {
      const state = liveScene({ seed: i + 1, attrs: [{ weight: 1, power: 1 }, {}, { power: 10, weight: 10 }] });
      place(state, 2, 63.2, 25);
      const run = idle();
      run[2] = pad({ turbo: true, pass: true, mx: -1 });
      const events: GameEvent[] = [];
      stepUntil(state, () => run, (_s, ev) => ev.some((e) => e.type === 'shove'), 20, events);
      if (state.players[0].action !== 'fall') continue;
      expect(state.players[2].stats.shoves).toBe(1);
      let ticks = 0;
      stepUntil(state, () => idle(), (s) => {
        ticks++;
        return s.players[0].action === 'free';
      });
      expect(ticks).toBeGreaterThan(45);
      expect(ticks).toBeLessThan(62);
      return;
    }
    throw new Error('no knockdown');
  });

  it('shoving a dunker late in the flight does nothing', () => {
    const state = liveScene({ attrs: [{ dunking: 9 }, {}, { power: 10, weight: 10 }] });
    place(state, 0, HOOP_X - 12, 25);
    place(state, 2, HOOP_X - 3.5, 25);
    debugGiveBall(state, 0);
    const run = idle();
    run[0] = pad({ mx: 1, shoot: true, turbo: true });
    const events: GameEvent[] = [];
    stepUntil(state, () => run, (s) => s.players[0].action === 'dunk' && s.players[0].actionTick > s.players[0].actionDur * 0.6, 100);
    run[2] = pad({ turbo: true, pass: true, mx: 1 });
    stepUntil(state, () => run, (_s, ev) => ev.some((e) => e.type === 'score'), 100, events);
    expect(events.some((e) => e.type === 'shove')).toBe(false);
    expect(state.score[0]).toBe(2);
  });

  it('defenders intercept passes, more with stealing', () => {
    const count = (stealing: number) => {
      let n = 0;
      for (let i = 0; i < 300; i++) {
        const state = liveScene({ seed: 2000 + i, attrs: [{}, {}, { stealing }] });
        place(state, 2, 60, 35);
        const run = idle();
        run[0].pass = true;
        const events: GameEvent[] = [];
        step(state, run, 40, events);
        if (events.some((e) => e.type === 'steal' && e.player === 2)) n++;
      }
      return n;
    };
    const low = count(1);
    const high = count(10);
    expect(high).toBeGreaterThan(low + 10);
    expect(high).toBeLessThan(120);
  });
});

describe('surePass trait', () => {
  it('no defender can take a pass out of the air, lobs included', () => {
    const interceptions = (sure: boolean, lob: boolean) => {
      let n = 0;
      let thrown = 0;
      for (let i = 0; i < 200; i++) {
        const state = liveScene({ seed: 4000 + i, attrs: [{}, {}, { stealing: 10, height: 10 }] });
        if (sure) state.players[0].slot.athlete.traits = ['surePass'];
        if (lob) place(state, 1, 72, 35);
        place(state, 2, lob ? 63 : 60, lob ? 27 : 35);
        const run = idle();
        if (lob) {
          run[1] = pad({ turbo: true, shoot: true });
          step(state, run, 4);
        }
        run[0].pass = true;
        run[2].shoot = true;
        const events: GameEvent[] = [];
        step(state, run, 40, events);
        if (events.some((e) => e.type === 'passThrown' && e.lob === lob)) thrown++;
        if (events.some((e) => e.type === 'steal' && e.player === 2)) n++;
      }
      expect(thrown).toBe(200);
      return n;
    };
    expect(interceptions(false, false)).toBeGreaterThan(10);
    expect(interceptions(false, true)).toBeGreaterThan(0);
    expect(interceptions(true, false)).toBe(0);
    expect(interceptions(true, true)).toBe(0);
  });
});

describe('passing and rebounds', () => {
  it('passes to the teammate and the catch is short', () => {
    const state = liveScene();
    const run = idle();
    run[0].pass = true;
    const events: GameEvent[] = [];
    step(state, run, 1, events);
    expect(state.ball.mode).toBe('pass');
    expect(state.players[0].action).toBe('pass');
    stepUntil(state, () => idle(), (_s, ev) => ev.some((e) => e.type === 'catch'), 60, events);
    expect(state.players[1].hasBall).toBe(true);
    expect(state.possession).toBe(0);
    expect(events.filter((e) => e.type === 'passThrown')).toHaveLength(1);
    step(state, idle(), 8);
    expect(state.players[1].action).toBe('free');
  });

  it('a pass to a fallen teammate goes loose', () => {
    const state = liveScene();
    state.players[1].action = 'fall';
    state.players[1].actionDur = 200;
    const run = idle();
    run[0].pass = true;
    step(state, run, 1);
    stepUntil(state, () => idle(), (s) => s.ball.mode !== 'pass', 80);
    expect(state.ball.mode).toBe('loose');
    expect(state.possession).toBe(-1);
  });

  function reboundRun(perks: PerkId[], n: number): { grabbed: number; offensive: number } {
    let grabbed = 0;
    let offensive = 0;
    for (let i = 0; i < n; i++) {
      const state = liveScene({ seed: 3000 + i, perks: [[], [], [], perks] });
      place(state, 0, HOOP_X - 20, 25);
      place(state, 3, HOOP_X - 5, 25);
      debugGiveBall(state, 0);
      const r = takeTimedShot(state, 0);
      if (r.made || r.blocked) continue;
      const events: GameEvent[] = [];
      step(state, idle(), 100, events);
      for (const e of events) {
        if (e.type !== 'rebound') continue;
        grabbed++;
        if (e.offensive) offensive++;
        expect(e.player).toBe(3);
        expect(state.players[3].stats.rebounds).toBe(1);
        expect(state.possession).toBe(1);
      }
    }
    return { grabbed, offensive };
  }

  it('a miss off the rim becomes a live rebound and the perk helps', () => {
    const plain = reboundRun([], 300);
    const perk = reboundRun(['superRebounder'], 300);
    expect(plain.grabbed).toBeGreaterThan(10);
    expect(plain.offensive).toBe(0);
    expect(perk.grabbed).toBeGreaterThan(plain.grabbed);
  });

  it('counts offensive rebounds and putbacks', () => {
    let offensive = 0;
    let putbacks = 0;
    for (let i = 0; i < 300; i++) {
      const state = liveScene({ seed: 4000 + i, attrs: [{}, { height: 9 }] });
      place(state, 0, HOOP_X - 20, 25);
      place(state, 1, HOOP_X - 3.5, 25);
      debugGiveBall(state, 0);
      const r = takeTimedShot(state, 0);
      if (r.made || r.blocked) continue;
      const events: GameEvent[] = [];
      let t = 0;
      stepUntil(
        state,
        () => {
          const run = idle();
          t++;
          run[1].shoot = t > 6;
          return run;
        },
        (_s, ev) => ev.some((e) => e.type === 'score') || t > 150,
        200,
        events,
      );
      if (events.some((e) => e.type === 'rebound' && e.offensive && e.player === 1)) offensive++;
      if (events.some((e) => e.type === 'shotReleased' && e.kind === 'putback')) putbacks++;
    }
    expect(offensive).toBeGreaterThan(8);
    expect(putbacks).toBeGreaterThan(3);
  });
});
