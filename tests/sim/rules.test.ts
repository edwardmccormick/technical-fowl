import { describe, expect, it } from 'vitest';
import {
  benchStats,
  createMatch,
  debugGiveBall,
  inbounderIndex,
  startNextPeriod,
  stepMatch,
  substitute,
  ticksToBestRelease,
  type SimState,
} from '../../src/sim/index';
import type { GameEvent } from '../../src/sim/types';
import { botInputs, createBots, idle, liveScene, makeSetup, pad, place, slot, step, stepUntil } from './helpers';

describe('determinism', () => {
  function run(seed: number, ticks: number): string {
    const state = createMatch(makeSetup({ seed }));
    const bots = createBots(seed);
    for (let i = 0; i < ticks; i++) {
      if (state.phase === 'periodEnd') startNextPeriod(state);
      stepMatch(state, botInputs(state, bots));
    }
    return JSON.stringify(state);
  }

  it('same seed and inputs give the same state', () => {
    expect(run(11, 6000)).toBe(run(11, 6000));
    expect(run(11, 6000)).not.toBe(run(12, 6000));
  });

  it('state is plain JSON and a clone continues identically', () => {
    const a = createMatch(makeSetup({ seed: 5 }));
    const botsA = createBots(5);
    for (let i = 0; i < 2500; i++) stepMatch(a, botInputs(a, botsA));
    const b = JSON.parse(JSON.stringify(a)) as SimState;
    expect(b).toEqual(a);
    const botsB = createBots(5);
    botsB.rng.state = botsA.rng.state;
    botsB.minds = JSON.parse(JSON.stringify(botsA.minds));
    botsB.last = JSON.parse(JSON.stringify(botsA.last));
    for (let i = 0; i < 2500; i++) {
      stepMatch(a, botInputs(a, botsA));
      stepMatch(b, botInputs(b, botsB));
    }
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });
});

describe('tip-off', () => {
  it('tosses the ball and the jumper tips it to the teammate', () => {
    const state = createMatch(makeSetup({ seed: 3 }));
    expect(state.phase).toBe('tipoff');
    expect(Math.abs(state.players[0].pos.x - 47)).toBeLessThan(2);
    expect(Math.abs(state.players[2].pos.x - 47)).toBeLessThan(2);
    const events: GameEvent[] = [];
    const clock0 = state.clock;
    stepUntil(
      state,
      (s) => {
        const run = idle();
        run[0] = pad({ mx: 1, shoot: s.ball.vel.z < 5 && s.ball.pos.z > 9 });
        return run;
      },
      (s) => s.phase === 'live',
      300,
      events,
    );
    expect(events.some((e) => e.type === 'tipoff')).toBe(true);
    expect(events.some((e) => e.type === 'jump' && e.player === 0)).toBe(true);
    expect(clock0 - state.clock).toBeLessThan(0.05);
    expect(state.ball.mode).toBe('pass');
    expect(state.ball.to).toBe(1);
    expect(Math.abs(state.players[0].pos.x - 47)).toBeLessThan(2);
    stepUntil(state, () => idle(), (_s, ev) => ev.some((e) => e.type === 'catch'), 120, events);
    expect(state.players[1].hasBall).toBe(true);
    expect(state.possession).toBe(0);
  });

  it('resolves by itself when nobody jumps', () => {
    for (let seed = 1; seed < 20; seed++) {
      const state = createMatch(makeSetup({ seed }));
      const ok = stepUntil(state, () => idle(), (s) => s.phase === 'live' && s.ball.mode === 'held', 400);
      expect(ok).toBe(true);
    }
  });
});

describe('violations and inbounds', () => {
  it('calls a shot clock violation, warns at 5 s, and gives the other team an inbound', () => {
    const state = liveScene();
    const events: GameEvent[] = [];
    const ok = stepUntil(state, () => idle(), (_s, ev) => ev.some((e) => e.type === 'shotClockViolation'), 1200, events);
    expect(ok).toBe(true);
    expect(state.tick).toBeGreaterThan(900);
    expect(events.filter((e) => e.type === 'shotClockWarn')).toHaveLength(1);
    expect(events.find((e) => e.type === 'shotClockViolation')).toMatchObject({ team: 0 });
    expect(state.phase).toBe('deadball');
    expect([2, 3]).toContain(inbounderIndex(state));

    stepUntil(state, () => idle(), (s) => s.phase === 'inbound', 120);
    const inb = state.players[inbounderIndex(state)];
    expect(inb.team).toBe(1);
    expect(inb.action).toBe('inbounder');
    expect(inb.anim).toBe('holdBall');
    expect(inb.hasBall).toBe(true);
    expect(inb.pos.y < 0 || inb.pos.y > 50 || inb.pos.x < 0 || inb.pos.x > 94).toBe(true);
    expect(state.shotClock).toBe(24);

    const clock = state.clock;
    step(state, idle(), 200);
    expect(state.phase).toBe('inbound');
    expect(state.clock).toBe(clock);
    const run = idle();
    run[0] = pad({ pass: true, turbo: true });
    step(state, run, 15);
    expect(state.players[inb.idx].hasBall).toBe(true);
    stepUntil(state, () => idle(), (s) => s.phase === 'live', 60);
    expect(state.tick).toBeGreaterThan(0);
    expect(state.ball.mode).toBe('pass');
    expect(state.clock).toBe(clock);
    stepUntil(state, () => idle(), (_s, ev) => ev.some((e) => e.type === 'catch'), 120);
    expect(state.players[inb.idx ^ 1].hasBall).toBe(true);
    step(state, idle(), 30);
    expect(state.clock).toBeLessThan(clock);
  });

  it('the inbounder throws in on a PASS press', () => {
    const state = liveScene();
    place(state, 0, 85, 25);
    debugGiveBall(state, 0);
    const run = idle();
    run[0].shoot = true;
    const events: GameEvent[] = [];
    stepUntil(state, () => run, (_s, ev) => ev.some((e) => e.type === 'score'), 200, events);
    expect(state.phase).toBe('deadball');
    stepUntil(state, () => idle(), (s) => s.phase === 'inbound', 200);
    expect(state.phaseTick).toBeLessThan(5);
    const inb = state.players[inbounderIndex(state)];
    expect(inb.team).toBe(1);
    expect(inb.pos.x).toBeGreaterThan(94);
    step(state, idle(), 12);
    const press = idle();
    press[inb.idx].pass = true;
    step(state, press, 1, events);
    expect(state.phase).toBe('live');
    expect(events.some((e) => e.type === 'passThrown' && e.player === inb.idx)).toBe(true);
  });

  it('a carrier who steps out of bounds turns the ball over', () => {
    const state = liveScene();
    place(state, 0, 60, 47);
    debugGiveBall(state, 0);
    const run = idle();
    run[0] = pad({ my: 1 });
    const events: GameEvent[] = [];
    const ok = stepUntil(state, () => run, (_s, ev) => ev.some((e) => e.type === 'outOfBounds'), 120, events);
    expect(ok).toBe(true);
    expect(events.find((e) => e.type === 'outOfBounds')).toMatchObject({ team: 0 });
    expect(state.players[0].stats.turnovers).toBe(1);
    expect(state.players[0].pos.y).toBeLessThan(53.01);
    stepUntil(state, () => idle(), (s) => s.phase === 'inbound', 120);
    expect(state.players[inbounderIndex(state)].team).toBe(1);
    expect(state.players[inbounderIndex(state)].pos.y).toBeGreaterThan(50);
  });

  it('a loose ball that leaves the court goes to the other team', () => {
    const state = liveScene();
    state.players[1].action = 'fall';
    state.players[1].actionDur = 2000;
    place(state, 0, 60, 5);
    debugGiveBall(state, 0);
    const run = idle();
    run[0].pass = true;
    const events: GameEvent[] = [];
    const ok = stepUntil(state, () => run, (_s, ev) => ev.some((e) => e.type === 'outOfBounds'), 400, events);
    expect(ok).toBe(true);
    stepUntil(state, () => idle(), (s) => s.phase === 'inbound', 120);
    expect(state.players[inbounderIndex(state)].team).toBe(1);
  });
});

describe('period flow', () => {
  function playOut(state: SimState, events: GameEvent[]): void {
    stepUntil(state, () => idle(), (s) => s.phase === 'periodEnd' || s.phase === 'final', 5000, events);
  }

  it('runs four periods, swaps ends at halftime, then overtime on a tie, then final', () => {
    const state = createMatch(makeSetup({ seed: 9, rules: { periodSeconds: 6, overtimeSeconds: 9 } })) as SimState;
    const events: GameEvent[] = [];
    expect(state.attackDir).toEqual([1, -1]);
    playOut(state, events);
    expect(state.phase).toBe('periodEnd');
    expect(state.clock).toBe(0);
    expect(events.filter((e) => e.type === 'periodEnd')).toHaveLength(1);
    expect(events.some((e) => e.type === 'clockWarn')).toBe(true);
    const tipWinner = state.x.arrow === 0 ? 1 : 0;

    step(state, idle(), 30);
    expect(state.phase).toBe('periodEnd');
    startNextPeriod(state);
    expect(state.period).toBe(2);
    expect(state.phase).toBe('inbound');
    expect(state.clock).toBe(6);
    expect(state.possession).toBe(tipWinner === 0 ? 1 : 0);
    expect(state.attackDir).toEqual([1, -1]);
    playOut(state, events);

    startNextPeriod(state);
    expect(state.period).toBe(3);
    expect(state.attackDir).toEqual([-1, 1]);
    expect(state.possession).toBe(tipWinner);
    playOut(state, events);
    startNextPeriod(state);
    expect(state.attackDir).toEqual([-1, 1]);
    playOut(state, events);
    expect(state.period).toBe(4);
    expect(state.phase).toBe('periodEnd');
    expect(state.score).toEqual([0, 0]);

    startNextPeriod(state);
    expect(state.period).toBe(5);
    expect(state.phase).toBe('tipoff');
    expect(state.clock).toBe(9);
    expect(state.periodScores[0]).toHaveLength(5);
    stepUntil(state, () => idle(), (s) => s.phase === 'live' && s.ball.mode === 'held', 400);
    place(state, 2, 85, 25);
    debugGiveBall(state, 2);
    const run = idle();
    run[2].shoot = true;
    stepUntil(state, () => run, (_s, ev) => ev.some((e) => e.type === 'score'), 200, events);
    playOut(state, events);
    expect(state.phase).toBe('final');
    expect(events.filter((e) => e.type === 'final')).toEqual([{ type: 'final', winner: 1 }]);
    expect(state.periodScores[1]).toEqual([0, 0, 0, 0, 2]);
    step(state, idle(), 30);
    expect(state.players[2].anim).toBe('celebrate');
    expect(state.players[0].anim).toBe('dejected');
    const frozen = JSON.stringify(state.score);
    step(state, idle(), 60);
    startNextPeriod(state);
    expect(state.phase).toBe('final');
    expect(JSON.stringify(state.score)).toBe(frozen);
  });

  it('a shot in the air at the buzzer still counts', () => {
    let made = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const state = liveScene({ seed, attrs: [{ shooting: 10 }] });
      place(state, 0, 88.75 - 12, 25);
      debugGiveBall(state, 0);
      const events: GameEvent[] = [];
      let started = false;
      stepUntil(
        state,
        (s) => {
          const run = idle();
          const t = ticksToBestRelease(s, 0);
          run[0].shoot = !started || (t !== null && t > 1);
          started = true;
          if (s.ball.mode === 'shot' && s.clock > 0.02) s.clock = 0.02;
          return run;
        },
        (s) => s.phase === 'periodEnd',
        400,
        events,
      );
      expect(state.phase).toBe('periodEnd');
      const scoreAt = events.findIndex((e) => e.type === 'score');
      const endAt = events.findIndex((e) => e.type === 'periodEnd');
      expect(events.some((e) => e.type === 'shotReleased')).toBe(true);
      if (scoreAt >= 0) {
        made++;
        expect(endAt).toBeGreaterThan(scoreAt);
        expect(state.score[0]).toBe(2);
      } else {
        expect(state.score[0]).toBe(0);
      }
    }
    expect(made).toBeGreaterThan(8);
  });

  it('substitutes at a period break and keeps box lines per athlete', () => {
    const state = createMatch(makeSetup({ seed: 2, rules: { periodSeconds: 5 } })) as SimState;
    stepUntil(state, () => idle(), (s) => s.phase === 'live' && s.ball.mode === 'held', 400);
    place(state, 0, 85, 25);
    debugGiveBall(state, 0);
    const run = idle();
    run[0].shoot = true;
    stepUntil(state, () => run, (_s, ev) => ev.some((e) => e.type === 'score'), 200);
    substitute(state, 0, 0, slot('sub'));
    expect(state.players[0].slot.athlete.id).toBe('a0');
    stepUntil(state, () => idle(), (s) => s.phase === 'periodEnd', 3000);
    substitute(state, 0, 0, slot('sub', { speed: 9 }));
    expect(state.players[0].slot.athlete.id).toBe('sub');
    expect(state.players[0].stats.points).toBe(0);
    expect(benchStats(state)).toHaveLength(1);
    expect(benchStats(state)[0]).toMatchObject({ athleteId: 'a0', team: 0 });
    expect(benchStats(state)[0].stats.points).toBe(2);
    substitute(state, 0, 0, slot('a0'));
    expect(state.players[0].stats.points).toBe(2);
    expect(benchStats(state)[0]).toMatchObject({ athleteId: 'sub' });
    startNextPeriod(state);
    expect(state.phase).toBe('inbound');
  });
});
