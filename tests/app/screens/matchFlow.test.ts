import { beforeEach, describe, expect, it } from 'vitest';
import { createCanvas } from '../../../tools/headless';
import type { MatchRequest, MatchResult } from '../../../src/app/flow';
import { MatchScene } from '../../../src/app/matchScene';
import type { Scene } from '../../../src/app/scene';
import { runMatch } from '../../../src/app/screens';
import { BOSS_TEAM, LEAGUE, bestPair, makeTeamSetup, type Team } from '../../../src/meta';
import { DEFAULT_RULES } from '../../../src/shared/types';
import type { GameState } from '../../../src/sim/types';
import { stubSprites } from '../../gfx/mockState';
import { PAD, createFakeApp, type FakeApp } from './fakeApp';

const PERIOD_END_HOLD = 95;
const FINAL_HOLD = 215;
const SCREEN_LOCK = 50;

const home: Scene = { tick() {}, render() {} };
let app: FakeApp;
let results: MatchResult[];
let games: MatchResult[];

beforeEach(() => {
  app = createFakeApp(stubSprites());
  app.scenes.reset(home);
  results = [];
  games = [];
});

function request(extra: Partial<MatchRequest> = {}, away: Team = LEAGUE[5]): MatchRequest {
  const ids = (t: Team) => bestPair(t).map((a) => a.id) as [string, string];
  return {
    setup: {
      teams: [
        makeTeamSetup(LEAGUE[4], ids(LEAGUE[4]), [{ kind: 'human', pad: 0 }, { kind: 'cpu' }], { perks: [['superRebounder'], []] }),
        makeTeamSetup(away, ids(away), [{ kind: 'cpu' }, { kind: 'cpu' }]),
      ],
      rules: { ...DEFAULT_RULES },
      seed: 42,
      difficulty: 'pro',
      arenaId: 'royal',
      modifiers: {},
    },
    mode: 'exhibition',
    rosters: [LEAGUE[4].roster, away.roster],
    ...extra,
  };
}

function start(req: MatchRequest, rewards?: string[]): GameState {
  runMatch(app, req, {
    onGame: (result) => {
      games.push(result);
      return rewards;
    },
    onDone: (result) => results.push(result),
  });
  app.run(30);
  app.keys('Enter');
  return match();
}

function match(): GameState {
  expect(app.scenes.top).toBeInstanceOf(MatchScene);
  return (app.scenes.top as MatchScene).state;
}

function endPeriod(state: GameState, period: number): void {
  state.period = period;
  state.phase = 'periodEnd';
  app.run(PERIOD_END_HOLD);
}

function finishGame(state: GameState): void {
  state.score = [21, 14];
  state.phase = 'final';
  app.run(FINAL_HOLD + SCREEN_LOCK);
  expect(app.topName()).toBe('FinalScene');
}

describe('pause', () => {
  it('resumes the same match', () => {
    const state = start(request());
    app.keys('Enter');
    expect(app.topName()).toBe('PauseScene');
    const { tick } = state;
    app.run(20);
    expect(state.tick).toBe(tick);
    app.keys('Enter');
    expect(match()).toBe(state);
  });

  it('quits after a confirmation and reports quit: true', () => {
    const state = start(request());
    app.keys('Enter', 'KeyW', 'Enter');
    expect(app.topName()).toBe('ConfirmDialog');
    app.keys('Enter');
    expect(app.topName()).toBe('PauseScene');
    app.keys('Enter', 'KeyD', 'Enter');
    expect(results).toEqual([{ state, quit: true, winner: -1 }]);
    expect(games).toHaveLength(0);
    expect(app.scenes.top).toBe(home);
  });
});

describe('period breaks', () => {
  it('shows a short report after the first period and then plays on', () => {
    const state = start(request());
    endPeriod(state, 1);
    expect(app.topName()).toBe('QuarterReportScene');
    app.run(30);
    app.keys('Enter');
    expect(match()).toBe(state);
    expect(state.period).toBe(2);
    expect(state.phase).not.toBe('periodEnd');
  });

  it('substitutes a bench bird at halftime and keeps control and perks', () => {
    const state = start(request());
    const before = state.players[0].slot;
    endPeriod(state, 2);
    expect(app.topName()).toBe('HalftimeScene');
    app.run(30);
    app.keys('KeyS', 'Enter', 'KeyD', 'Enter');
    const after = state.players[0].slot;
    expect(after.athlete.id).not.toBe(before.athlete.id);
    expect(LEAGUE[4].roster).toContain(after.athlete);
    expect(after.athlete.id).not.toBe(state.players[1].slot.athlete.id);
    expect(after.control).toEqual({ kind: 'human', pad: 0 });
    expect(after.perks).toEqual(['superRebounder']);
    app.keys('Enter');
    expect(match()).toBe(state);
    expect(state.period).toBe(3);
  });

  it('skips locked slots', () => {
    const state = start(request({ lockedSlots: [[true, false], [false, false]] }));
    const before = state.players.map((p) => p.slot.athlete.id);
    endPeriod(state, 2);
    app.run(30);
    // DOWN wraps from the button past the locked first bird to the second bird.
    app.keys('KeyS', 'Enter', 'Enter');
    const after = state.players.map((p) => p.slot.athlete.id);
    expect(after[0]).toBe(before[0]);
    expect(after[1]).not.toBe(before[1]);
    expect(after.slice(2)).toEqual(before.slice(2));
  });

  it('offers no substitution to a team without a bench', () => {
    const req = request({}, BOSS_TEAM);
    req.setup.teams[1].players[0].control = { kind: 'human', pad: 1 };
    app.connectPad(0);
    app.input.assign(1, 'gp0');
    const state = start(req);
    const before = state.players[2].slot;
    endPeriod(state, 2);
    app.run(30);
    app.pad(0, PAD.down, PAD.a);
    expect(state.players[2].slot).toBe(before);
    expect(app.topName()).toBe('HalftimeScene');
    app.keys('Enter');
    expect(match()).toBe(state);
  });
});

describe('final screen', () => {
  it('replays with a new seed and reports only the last result to onDone', () => {
    const first = start(request());
    finishGame(first);
    app.keys('Enter');
    const second = match();
    expect(second).not.toBe(first);
    expect(second.setup.seed).not.toBe(first.setup.seed);
    expect(second.setup.teams).toEqual(first.setup.teams);
    expect(results).toHaveLength(0);
    finishGame(second);
    app.keys('KeyS', 'Enter');
    expect(games.map((g) => g.state)).toEqual([first, second]);
    expect(results).toEqual([{ state: second, quit: false, winner: 0 }]);
    expect(app.scenes.top).toBe(home);
  });

  it('hides the rematch if the request forbids it', () => {
    const state = start(request({ allowRematch: false }), ['+2 ATTRIBUTE POINTS']);
    finishGame(state);
    app.scenes.render(createCanvas(480, 270).ctx, 1);
    app.keys('Enter');
    expect(results).toHaveLength(1);
    expect(app.scenes.top).toBe(home);
  });
});
