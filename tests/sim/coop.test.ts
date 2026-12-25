import { describe, expect, it } from 'vitest';
import { debugGiveBall, SIM, type SimState } from '../../src/sim/index';
import type { GameEvent, TeamId } from '../../src/sim/types';
import { idle, liveScene, pad, place, step, stepUntil } from './helpers';

const RIGHT = 88.75;
const LEFT = 5.25;

function parkAll(state: SimState): void {
  place(state, 0, 50, 5);
  place(state, 1, 50, 10);
  place(state, 2, 44, 40);
  place(state, 3, 44, 45);
}

/** The handler stands with the ball, the teammate jumps, the handler lobs after `delay` ticks of oopReady. */
function alleyOop(state: SimState, team: TeamId, delay = 0): GameEvent[] {
  const handler = team * 2;
  const jumper = handler + 1;
  const side = state.attackDir[team];
  const hoopX = side === 1 ? RIGHT : LEFT;
  parkAll(state);
  place(state, handler, hoopX - side * 24, 25);
  place(state, jumper, hoopX - side * 11, 31);
  debugGiveBall(state, handler);
  const events: GameEvent[] = [];
  const run = idle();
  run[jumper] = pad({ turbo: true, shoot: true });
  step(state, run, 1, events);
  let readyFor = 0;
  let thrown = false;
  stepUntil(
    state,
    (s) => {
      const inputs = idle();
      inputs[jumper] = pad({ turbo: true, shoot: true });
      if (s.players[jumper].oopReady) readyFor++;
      if (!thrown && s.players[jumper].oopReady && readyFor > delay) {
        inputs[handler].pass = true;
        thrown = true;
      }
      return inputs;
    },
    (s, ev) => ev.some((e) => e.type === 'score') || (thrown && s.ball.mode === 'loose'),
    240,
    events,
  );
  step(state, idle(), 3, events);
  return events;
}

function doubleDunk(state: SimState, delay = 0): GameEvent[] {
  parkAll(state);
  place(state, 0, RIGHT - 14, 25);
  place(state, 1, RIGHT - 13, 32);
  debugGiveBall(state, 0);
  const events: GameEvent[] = [];
  const run = idle();
  run[0] = pad({ mx: 1, turbo: true, shoot: true });
  step(state, run, 1, events);
  expect(state.players[0].action).toBe('dunk');
  let readyFor = 0;
  let thrown = false;
  stepUntil(
    state,
    (s) => {
      const inputs = idle();
      inputs[0] = pad({ mx: 1, turbo: true, shoot: true });
      inputs[1] = pad({ turbo: true, shoot: true });
      if (s.players[1].oopReady) readyFor++;
      if (!thrown && s.players[1].oopReady && readyFor > delay) {
        inputs[0].pass = true;
        thrown = true;
      }
      return inputs;
    },
    (_s, ev) => ev.some((e) => e.type === 'score' || e.type === 'miss'),
    240,
    events,
  );
  step(state, idle(), 3, events);
  return events;
}

describe('alley-oop', () => {
  it('scores when the lob comes inside the window', () => {
    const state = liveScene({ attrs: [{}, { dunking: 2 }] });
    const events = alleyOop(state, 0);
    const score = events.find((e) => e.type === 'score');
    expect(events.some((e) => e.type === 'oopCall' && e.player === 1)).toBe(true);
    expect(events.some((e) => e.type === 'passThrown' && e.lob)).toBe(true);
    expect(score).toMatchObject({ player: 1, team: 0, points: 2, kind: 'alleyOop', assist: 0 });
    expect(state.players[1].stats.dunks).toBe(1);
    expect(state.players[0].stats.assists).toBe(1);
    expect(state.teamFire[0].coopStreak).toBe(1);
  });

  it('is reliable across the whole ready window and many seeds', () => {
    let made = 0;
    let total = 0;
    let minWindow = Infinity;
    for (let i = 0; i < 40; i++) {
      for (const delay of [0, 8, 16, 24, 30]) {
        const state = liveScene({ seed: 50 + i });
        const events = alleyOop(state, 0, delay);
        total++;
        if (events.some((e) => e.type === 'score' && e.kind === 'alleyOop')) made++;
      }
      const probe = liveScene({ seed: 50 + i });
      parkAll(probe);
      place(probe, 0, RIGHT - 24, 25);
      place(probe, 1, RIGHT - 11, 31);
      debugGiveBall(probe, 0);
      const run = idle();
      run[1] = pad({ turbo: true, shoot: true });
      let ready = 0;
      for (let t = 0; t < 120; t++) {
        step(probe, run, 1);
        if (probe.players[1].oopReady) ready++;
      }
      minWindow = Math.min(minWindow, ready);
    }
    expect(made).toBe(total);
    expect(minWindow).toBeGreaterThanOrEqual(30);
  });

  it('the jumper comes down empty-handed without a pass', () => {
    const state = liveScene();
    parkAll(state);
    place(state, 0, RIGHT - 24, 25);
    place(state, 1, RIGHT - 11, 31);
    debugGiveBall(state, 0);
    const run = idle();
    run[1] = pad({ turbo: true, shoot: true });
    step(state, run, 1);
    expect(state.players[1].action).toBe('oopJump');
    expect(state.players[1].anim).toBe('oopReach');
    step(state, idle(), 150);
    expect(state.players[1].action).toBe('free');
    expect(state.players[1].pos.z).toBe(0);
    expect(state.score[0]).toBe(0);
  });
});

describe('double dunk', () => {
  it('the trailer finishes a mid-air dish', () => {
    const state = liveScene();
    const events = doubleDunk(state);
    const score = events.find((e) => e.type === 'score');
    expect(score).toMatchObject({ player: 1, kind: 'doubleDunk', assist: 0, points: 2 });
    expect(state.teamFire[0].coopStreak).toBe(1);
  });

  it('is reliable across seeds and timing', () => {
    let made = 0;
    let total = 0;
    for (let i = 0; i < 40; i++) {
      for (const delay of [0, 6, 12]) {
        const state = liveScene({ seed: 900 + i });
        const events = doubleDunk(state, delay);
        total++;
        if (events.some((e) => e.type === 'score' && e.kind === 'doubleDunk')) made++;
      }
    }
    expect(made).toBe(total);
  });
});

function soloDunk(state: SimState, idx: number): GameEvent[] {
  const team = (idx >> 1) as TeamId;
  const side = state.attackDir[team];
  parkAll(state);
  place(state, idx, (side === 1 ? RIGHT : LEFT) - side * 3.5, 25);
  debugGiveBall(state, idx);
  const events: GameEvent[] = [];
  const run = idle();
  run[idx].shoot = true;
  stepUntil(state, () => run, (_s, ev) => ev.some((e) => e.type === 'score'), 200, events);
  step(state, idle(), 5, events);
  return events;
}

describe('individual fire', () => {
  it('heats up after two, catches fire after three, ends when the other team scores', () => {
    const state = liveScene();
    let ev = soloDunk(state, 0);
    expect(state.players[0].streak).toBe(1);
    expect(ev.some((e) => e.type === 'heatingUp')).toBe(false);
    ev = soloDunk(state, 0);
    expect(ev.some((e) => e.type === 'heatingUp' && e.player === 0)).toBe(true);
    expect(state.players[0].onFire).toBe(false);
    ev = soloDunk(state, 1);
    expect(state.players[0].streak).toBe(2);
    ev = soloDunk(state, 0);
    expect(ev.some((e) => e.type === 'onFire' && e.player === 0)).toBe(true);
    expect(state.players[0].onFire).toBe(true);
    expect(state.players[1].onFire).toBe(false);

    place(state, 0, 30, 25);
    debugGiveBall(state, 0);
    const run = idle();
    run[0] = pad({ mx: 1, turbo: true });
    step(state, run, 120);
    expect(state.players[0].turbo).toBe(1);
    expect(state.ball.flaming).toBe(true);

    ev = soloDunk(state, 2);
    expect(ev.some((e) => e.type === 'fireOut' && e.player === 0)).toBe(true);
    expect(state.players[0].onFire).toBe(false);
    expect(state.players[0].streak).toBe(0);
    expect(state.players[2].streak).toBe(1);
  });

  it('alwaysOnFire keeps everybody lit', () => {
    const state = liveScene({ modifiers: { alwaysOnFire: true } });
    expect(state.players.every((p) => p.onFire)).toBe(true);
    soloDunk(state, 2);
    expect(state.players.every((p) => p.onFire)).toBe(true);
  });
});

describe('team fire', () => {
  it('starts after three coop dunks, counts down in possession time, and an opponent coop dunk cancels it', () => {
    const state = liveScene();
    const all: GameEvent[] = [];
    all.push(...alleyOop(state, 0));
    all.push(...soloDunk(state, 2));
    expect(state.teamFire[0].coopStreak).toBe(1);
    all.push(...doubleDunk(state));
    expect(all.some((e) => e.type === 'teamFire')).toBe(false);
    all.push(...alleyOop(state, 0));
    expect(all.filter((e) => e.type === 'teamFire' && e.team === 0)).toHaveLength(1);
    expect(state.teamFire[0].active).toBe(true);
    expect(state.teamFire[0].secondsLeft).toBeCloseTo(SIM.rules.teamFireSeconds, 5);
    expect(state.players[0].onFire && state.players[1].onFire).toBe(true);
    expect(state.players[2].onFire).toBe(false);

    soloDunk(state, 3);
    expect(state.teamFire[0].active).toBe(true);
    expect(state.players[0].onFire).toBe(true);

    parkAll(state);
    debugGiveBall(state, 2);
    step(state, idle(), 120);
    expect(state.teamFire[0].secondsLeft).toBeCloseTo(SIM.rules.teamFireSeconds, 5);
    debugGiveBall(state, 0);
    step(state, idle(), 120);
    expect(state.teamFire[0].secondsLeft).toBeCloseTo(SIM.rules.teamFireSeconds - 2, 1);

    const ev = alleyOop(state, 1);
    expect(ev.some((e) => e.type === 'score' && e.kind === 'alleyOop' && e.team === 1)).toBe(true);
    expect(ev.some((e) => e.type === 'teamFireOut' && e.team === 0)).toBe(true);
    expect(state.teamFire[0].active).toBe(false);
    expect(state.teamFire[0].coopStreak).toBe(0);
    expect(state.players[0].onFire).toBe(false);
  });

  it('runs out after 25 seconds of possession', () => {
    const state = liveScene({ rules: { shotClockSeconds: 9999, periodSeconds: 9999 } });
    alleyOop(state, 0);
    alleyOop(state, 0);
    alleyOop(state, 0);
    expect(state.teamFire[0].active).toBe(true);
    parkAll(state);
    debugGiveBall(state, 0);
    const events: GameEvent[] = [];
    step(state, idle(), 25 * 60 + 5, events);
    expect(events.some((e) => e.type === 'teamFireOut' && e.team === 0)).toBe(true);
    expect(state.players[0].onFire).toBe(false);
    expect(state.players[1].onFire).toBe(true);
  });
});
