import { COURT, hoopPos } from '../../src/shared/court';
import { createCanvas } from '../../src/gfx/canvas';
import type { SpriteSystem } from '../../src/gfx/sprites/api';
import { DEFAULT_RULES, type ArenaId, type AthleteDef, type MatchSetup, type PlayerSlot } from '../../src/shared/types';
import { emptyBoxLine, type AnimId, type GameState, type PlayerState } from '../../src/sim/types';

function athlete(id: string, name: string, headId: string, skinTone: number, height: number, weight: number, jerseyNumber: number): AthleteDef {
  return {
    id,
    name,
    attrs: { height, weight, speed: 6, power: 5, shooting: 6, dunking: 7, stealing: 5, blocking: 5 },
    appearance: { headId, skinTone, jerseyNumber },
    archetype: 'wing',
  };
}

const slot = (a: AthleteDef, pad: number | null): PlayerSlot => ({
  athlete: a,
  control: pad === null ? { kind: 'cpu' } : { kind: 'human', pad },
  perks: [],
});

export function mockSetup(arenaId: ArenaId = 'royal'): MatchSetup {
  return {
    teams: [
      {
        teamId: 'migrants',
        name: 'MIGRANTS',
        abbr: 'MIG',
        uniform: { primary: '#d8232a', secondary: '#ffc83a', trim: '#ffffff' },
        players: [slot(athlete('a', 'SIR QUACKS', 'mallard', 3, 5, 4, 7), 0), slot(athlete('b', 'GOOSE TODD', 'goose', 1, 9, 9, 44), 1)],
      },
      {
        teamId: 'waders',
        name: 'WADERS',
        abbr: 'WAD',
        uniform: { primary: '#1c6fd0', secondary: '#ffffff', trim: '#46f0c8' },
        players: [slot(athlete('c', 'PINK SHERRY', 'flamingo', 4, 4, 3, 12), 2), slot(athlete('d', 'COLD FEET', 'penguin', 0, 8, 6, 88), null)],
      },
    ],
    rules: DEFAULT_RULES,
    seed: 1,
    difficulty: 'pro',
    arenaId,
    modifiers: {},
  };
}

export function mockState(arenaId: ArenaId = 'royal'): GameState {
  const setup = mockSetup(arenaId);
  const slots = [...setup.teams[0].players, ...setup.teams[1].players];
  const spots = [[42, 20], [38, 34], [52, 22], [57, 33]];
  const players = slots.map(
    (s, idx): PlayerState => ({
      idx,
      team: idx < 2 ? 0 : 1,
      slot: s,
      pos: { x: spots[idx][0], y: spots[idx][1], z: 0 },
      vel: { x: 0, y: 0, z: 0 },
      dirX: idx < 2 ? 1 : -1,
      dirY: 0,
      facing: idx < 2 ? 1 : -1,
      action: 'free',
      actionTick: 0,
      actionDur: 0,
      anim: 'stand',
      animT: 0.2,
      animDur: 0,
      animVariant: 0,
      turbo: [0.9, 0.55, 0.2, 1][idx],
      turboOn: false,
      hasBall: false,
      streak: 0,
      onFire: false,
      oopReady: false,
      noBallTicks: 0,
      stats: emptyBoxLine(),
    }),
  );
  return {
    setup,
    tick: 300,
    rngState: 1,
    phase: 'live',
    phaseTick: 0,
    period: 2,
    clock: 95.2,
    shotClock: 17,
    score: [28, 31],
    periodScores: [[15, 13], [18, 13]],
    attackDir: [1, -1],
    possession: 0,
    players,
    ball: {
      mode: 'loose', pos: { x: 47, y: 25, z: 6 }, vel: { x: 0, y: 0, z: 0 }, holder: -1, from: -1, to: -1, willScore: false,
      shotValue: 2, shotSide: 1, lastTouch: -1, lastTeam: -1, flaming: false, spin: 0.4,
    },
    teamFire: [
      { coopStreak: 0, active: false, secondsLeft: 0 },
      { coopStreak: 0, active: false, secondsLeft: 0 },
    ],
    hoops: [
      { shake: 0, net: 0, hung: false },
      { shake: 0, net: 0, hung: false },
    ],
    events: [],
  };
}

function put(s: GameState, i: number, x: number, y: number, z: number, anim: AnimId, extra: Partial<PlayerState> = {}): void {
  Object.assign(s.players[i], { pos: { x, y, z }, anim }, extra);
}

function give(s: GameState, i: number): void {
  s.players[i].hasBall = true;
  Object.assign(s.ball, { mode: 'held', holder: i, pos: { ...s.players[i].pos } });
  s.possession = s.players[i].team;
}

export interface Scenario {
  state: GameState;
  /** Sim ticks to feed to onTick before the frame is drawn. Events fire on the first one. */
  warmup: number;
}

const right = hoopPos(1);
const left = hoopPos(-1);

export const SCENARIOS: Record<string, () => Scenario> = {
  tipoff: () => {
    const state = mockState();
    Object.assign(state, { phase: 'tipoff', period: 1, clock: 180, shotClock: 24, score: [0, 0], possession: -1 });
    put(state, 0, 44.6, 25, 2.5, 'blockJump', { animDur: 0.6 });
    put(state, 2, 49.4, 25, 2, 'blockJump', { animDur: 0.6 });
    put(state, 1, 38, 36, 0, 'defend');
    put(state, 3, 57, 16, 0, 'defend');
    state.ball.pos = { x: 47, y: 25, z: 10.5 };
    state.events = [{ type: 'tipoff' }];
    return { state, warmup: 20 };
  },
  dunk: () => {
    const state = mockState();
    put(state, 0, right.x - 2.6, 25, 5, 'dunk', { animT: 0.3, animDur: 0.6, animVariant: 2, turboOn: true, vel: { x: 16, y: 0, z: 2 } });
    put(state, 1, 72, 33, 0, 'runTurbo', { turboOn: true, vel: { x: 24, y: 0, z: 0 } });
    put(state, 2, 82, 19, 1.5, 'blockJump', { animDur: 0.6, facing: 1 });
    put(state, 3, 74, 41, 0, 'run', { facing: 1, vel: { x: 15, y: 0, z: 0 } });
    give(state, 0);
    return { state, warmup: 12 };
  },
  slam: () => {
    const state = mockState();
    put(state, 0, right.x - 1.6, 25.3, 3.2, 'hang', {});
    put(state, 1, 78, 34, 0, 'celebrate');
    put(state, 2, 82, 19, 0, 'fall', { animDur: 0.6 });
    put(state, 3, 74, 41, 0, 'dejected');
    state.hoops[1] = { shake: 0.38, net: 0.36, hung: true };
    state.phase = 'deadball';
    state.ball.pos = { x: right.x, y: 25, z: 6 };
    state.events = [
      { type: 'score', player: 0, team: 0, points: 2, kind: 'dunk', assist: 1, swish: false },
      { type: 'callout', text: 'POSTERIZED!', team: 0 },
    ];
    return { state, warmup: 8 };
  },
  jumpshot: () => {
    const state = mockState();
    put(state, 2, 30, 15, 2, 'jumpShot', { animT: 0.4, animDur: 0.7 });
    put(state, 0, 27, 17, 1.5, 'blockJump', { animDur: 0.6, facing: 1 });
    put(state, 1, 14, 30, 0, 'defend', { facing: 1 });
    put(state, 3, 16, 38, 0, 'stand');
    Object.assign(state.ball, { mode: 'shot', pos: { x: 19, y: 20, z: 13.5 }, vel: { x: -20, y: 6, z: 1 }, shotSide: -1, from: 2 });
    state.possession = 1;
    return { state, warmup: 12 };
  },
  hang: () => {
    const state = mockState();
    put(state, 3, left.x + 1.6, 25.2, 3.2, 'hang', { facing: -1 });
    put(state, 2, 12, 36, 0, 'celebrate');
    put(state, 0, 9, 20, 0, 'dejected');
    put(state, 1, 18, 30, 0, 'dejected');
    state.hoops[0] = { shake: 0.2, net: 0.15, hung: true };
    state.phase = 'deadball';
    state.possession = -1;
    state.ball.pos = { x: 6, y: 27, z: 0.6 };
    return { state, warmup: 6 };
  },
  fire: () => {
    const state = mockState();
    put(state, 0, 66, 28, 0, 'dribbleTurbo', { onFire: true, streak: 4, turboOn: true, vel: { x: 22, y: 0, z: 0 } });
    put(state, 1, 74, 16, 0, 'run', { streak: 2 });
    put(state, 2, 72, 30, 0, 'defend');
    put(state, 3, 80, 21, 0, 'defend');
    give(state, 0);
    state.tick = 210;
    state.teamFire[0] = { coopStreak: 3, active: true, secondsLeft: 21.4 };
    state.events = [{ type: 'callout', text: "HE'S ON FRYER!", team: 0 }];
    return { state, warmup: 40 };
  },
  knockdown: () => {
    const state = mockState();
    put(state, 1, 44, 28, 0, 'shove', { animT: 0.15, animDur: 0.4 });
    put(state, 2, 48.5, 28, 0.6, 'fall', { animT: 0.3, animDur: 0.8 });
    put(state, 0, 36, 18, 0, 'run', { vel: { x: 14, y: 0, z: 0 } });
    state.ball.pos = { x: 52, y: 32, z: 2 };
    state.possession = -1;
    state.events = [
      { type: 'shove', player: 1, target: 2, knockdown: true },
      { type: 'callout', text: "THAT'S A FLAGRANT FOWL!", team: 0 },
    ];
    return { state, warmup: 14 };
  },
  fireshot: () => {
    const state = mockState();
    put(state, 0, 64, 28, 1.6, 'jumpShot', { onFire: true, streak: 4, animT: 0.45, animDur: 0.7 });
    put(state, 1, 80, 14, 0, 'run');
    put(state, 2, 69, 30, 1.2, 'blockJump', { animDur: 0.6 });
    put(state, 3, 82, 26, 0, 'defend');
    Object.assign(state.ball, { mode: 'shot', pos: { x: 77, y: 26.5, z: 14.5 }, vel: { x: 24, y: -2, z: -3 }, flaming: true, from: 0 });
    return { state, warmup: 30 };
  },
  oop: () => {
    const state = mockState();
    put(state, 0, 66, 34, 0, 'dribbleRun', { vel: { x: 12, y: 0, z: 0 } });
    put(state, 1, 81, 23, 3.5, 'oopReach', { oopReady: true, animT: 0.25, animDur: 0.7 });
    put(state, 2, 70, 32, 0, 'defend');
    put(state, 3, 78, 30, 0, 'defend');
    give(state, 0);
    state.events = [{ type: 'oopCall', player: 1 }];
    return { state, warmup: 10 };
  },
  shotclock: () => {
    const state = mockState();
    state.shotClock = 2.6;
    state.clock = 8.4;
    put(state, 0, 70, 20, 0, 'dribbleStand');
    put(state, 1, 52, 40, 0, 'stand');
    put(state, 2, 73, 22, 0, 'steal', { animDur: 0.3 });
    put(state, 3, 40, 36, 0, 'run', { facing: 1 });
    give(state, 0);
    state.events = [{ type: 'shove', player: 2, target: 0, knockdown: false }];
    return { state, warmup: 6 };
  },
  final: () => {
    const state = mockState();
    Object.assign(state, { phase: 'final', period: 4, clock: 0, score: [58, 61], possession: -1 });
    state.periodScores = [[15, 13, 14, 16], [18, 13, 12, 18]];
    put(state, 2, 47, 40, 0, 'celebrate');
    put(state, 3, 56, 44, 0, 'celebrate');
    put(state, 0, 34, 38, 0, 'dejected');
    put(state, 1, 28, 30, 0, 'dejected');
    state.events = [{ type: 'final', winner: 1 }];
    return { state, warmup: 200 };
  },
  halftime: () => {
    const state = mockState();
    Object.assign(state, { phase: 'periodEnd', clock: 0 });
    return { state, warmup: 5 };
  },
};

for (const arena of ['rooftop', 'lunar', 'volcano'] as const) {
  SCENARIOS[arena] = () => {
    const base = SCENARIOS[arena === 'rooftop' ? 'jumpshot' : arena === 'lunar' ? 'tipoff' : 'dunk']();
    base.state.setup.arenaId = arena;
    return base;
  };
}

export const COURT_LENGTH = COURT.length;

/** Plain blocks, so that renderer checks do not depend on the athlete art. */
export function stubSprites(): SpriteSystem {
  const { canvas, ctx } = createCanvas(30, 64);
  ctx.fillStyle = '#c03050';
  ctx.fillRect(4, 0, 22, 64);
  return {
    getFrame: (_look, req) => ({ canvas, ax: 15, ay: 63, ball: { dx: 12 * req.facing, dy: -28, behind: req.facing < 0 }, headTopDy: -62 }),
    getPortrait: () => canvas,
    listHeads: () => [],
  };
}
