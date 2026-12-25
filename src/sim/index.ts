import { hoopPos } from '../shared/court';
import type { MatchSetup, PadInput, PlayerSlot } from '../shared/types';
import { updatePlayers } from './actions';
import { updateBall } from './ball';
import { SIM } from './config';
import { giveBall, resetPlayer, setupPeriodInbound, setupTipoff, updateDeadball, updateLiveRules, updateTipoff } from './rules';
import { dunkRange, ext, newPlayerX, px, type SimState, type SimX } from './state';
import { emptyBoxLine, type GameState, type PlayerState, type TeamId } from './types';

export { SIM } from './config';
export type { SimConfig } from './config';
export type { SimState, SimX, PlayerX } from './state';
export { baseChance, makeProbability, pressureFactor, shootingFactor, timingFactor } from './shooting';

function newPlayer(idx: number, slot: PlayerSlot): PlayerState {
  return {
    idx,
    team: (idx >> 1) as TeamId,
    slot,
    pos: { x: 0, y: 0, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    dirX: 1,
    dirY: 0,
    facing: 1,
    action: 'free',
    actionTick: 0,
    actionDur: 0,
    anim: 'stand',
    animT: 0,
    animDur: 0,
    animVariant: 0,
    turbo: 1,
    turboOn: false,
    hasBall: false,
    streak: 0,
    onFire: false,
    oopReady: false,
    noBallTicks: 0,
    stats: emptyBoxLine(),
  };
}

export function createMatch(setup: MatchSetup): GameState {
  const players = [
    newPlayer(0, setup.teams[0].players[0]),
    newPlayer(1, setup.teams[0].players[1]),
    newPlayer(2, setup.teams[1].players[0]),
    newPlayer(3, setup.teams[1].players[1]),
  ];
  const x: SimX = {
    p: players.map(() => newPlayerX()),
    arrow: 0,
    buzzer: false,
    clockHold: true,
    ballInCourt: true,
    deadTicks: 0,
    nextInbound: null,
    inbounder: 0,
    tipTossed: false,
    shot: { stage: 0, t: 0, T: 1, sx: 0, sy: 0, sz: 0, vx: 0, vy: 0, vz: 0, result: 'swish', bank: false, kind: 'jumpShot', style: 0, rolled: 0, assist: -1 },
    pass: { t: 0, T: 1, sx: 0, sy: 0, sz: 0, tx: 0, ty: 0, tz: 0, arc: 0, lob: false, kind: '', rolled: 0 },
    reboundLive: false,
    reboundTeam: -1,
    lastPassFrom: -1,
    lastPassTo: -1,
    lastPassTick: -9999,
    clockTeam: -1,
    modeTicks: 0,
    lastMode: 'dead',
    bench: [],
  };
  const state: SimState = {
    setup,
    tick: 0,
    rngState: setup.seed | 0,
    phase: 'tipoff',
    phaseTick: 0,
    period: 1,
    clock: setup.rules.periodSeconds,
    shotClock: setup.rules.shotClockSeconds,
    score: [0, 0],
    periodScores: [[0], [0]],
    attackDir: [1, -1],
    possession: -1,
    players,
    ball: {
      mode: 'dead',
      pos: { x: 0, y: 0, z: 0 },
      vel: { x: 0, y: 0, z: 0 },
      holder: -1,
      from: -1,
      to: -1,
      willScore: false,
      shotValue: 2,
      shotSide: 1,
      lastTouch: -1,
      lastTeam: -1,
      flaming: false,
      spin: 0,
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
    x,
  };
  setupTipoff(state);
  if (setup.modifiers.alwaysOnFire) for (const p of players) p.onFire = true;
  return state;
}

/** Advance the match by one tick of 1/60 s. inputs[i] drives player index i. */
export function stepMatch(state: GameState, inputs: readonly PadInput[]): void {
  state.events.length = 0;
  state.tick++;
  state.phaseTick++;
  for (const fx of state.hoops) {
    if (fx.shake > 0) fx.shake = Math.max(0, fx.shake - SIM.dt);
    if (fx.net > 0) fx.net = Math.max(0, fx.net - SIM.dt);
  }
  updatePlayers(state, inputs);
  if (state.phase === 'tipoff') updateTipoff(state);
  updateBall(state);
  if (state.phase === 'live') updateLiveRules(state);
  else if (state.phase === 'deadball') updateDeadball(state);
}

/** Start the next period or overtime. Valid only in phase 'periodEnd'. */
export function startNextPeriod(state: GameState): void {
  if (state.phase !== 'periodEnd') return;
  const x = ext(state);
  const rules = state.setup.rules;
  state.period++;
  const overtime = state.period > rules.periods;
  state.clock = overtime ? rules.overtimeSeconds : rules.periodSeconds;
  state.periodScores[0].push(0);
  state.periodScores[1].push(0);
  if (!overtime && state.period === Math.floor(rules.periods / 2) + 1) {
    state.attackDir = [state.attackDir[1], state.attackDir[0]];
  }
  for (const p of state.players) p.turbo = 1;
  x.buzzer = false;
  if (overtime) {
    setupTipoff(state);
    return;
  }
  const team = x.arrow;
  x.arrow = team === 0 ? 1 : 0;
  setupPeriodInbound(state, team);
}

/** Swap an athlete into a slot. Valid only in phase 'periodEnd'. Box lines follow the athlete. */
export function substitute(state: GameState, team: TeamId, slot: 0 | 1, player: PlayerSlot): void {
  if (state.phase !== 'periodEnd') return;
  const x = ext(state);
  const p = state.players[team * 2 + slot];
  if (p.slot.athlete.id === player.athlete.id) {
    p.slot = player;
    return;
  }
  x.bench.push({ athleteId: p.slot.athlete.id, team, stats: p.stats });
  const at = x.bench.findIndex((b) => b.team === team && b.athleteId === player.athlete.id);
  p.stats = at >= 0 ? x.bench.splice(at, 1)[0].stats : emptyBoxLine();
  p.slot = player;
  p.turbo = 1;
  p.streak = 0;
  const me = px(state, p);
  if (me.indFire) {
    me.indFire = false;
    p.onFire = !!state.setup.modifiers.alwaysOnFire || state.teamFire[team].active;
  }
}

/** Box lines of athletes who left the game through substitute(). */
export function benchStats(state: GameState): readonly { athleteId: string; team: TeamId; stats: PlayerState['stats'] }[] {
  return ext(state).bench;
}

/** Dunk range in feet for a player, with or without turbo. 0 means the player cannot dunk. */
export function dunkRangeOf(state: GameState, idx: number, turbo: boolean): number {
  return dunkRange(state.players[idx], turbo);
}

/**
 * Ticks until the best release point of the current jump shot, hook or layup. Negative after it
 * passed. Null when the player is not in an unreleased shot.
 */
export function ticksToBestRelease(state: GameState, idx: number): number | null {
  const p = state.players[idx];
  const me = px(state, p);
  if ((p.action !== 'jumpShot' && p.action !== 'hook' && p.action !== 'layup') || me.released) return null;
  return me.bestTick - p.actionTick;
}

/** True for a short time after an off-ball offensive player pressed PASS to call for the ball. */
export function isCallingForBall(state: GameState, idx: number): boolean {
  return px(state, state.players[idx]).callForBall > 0;
}

/** Index of the player who will inbound or is inbounding, or -1. */
export function inbounderIndex(state: GameState): number {
  if (state.phase === 'inbound' || state.phase === 'deadball') return ext(state).inbounder;
  return -1;
}

/** Test and tooling helper: hand the ball to a player and make the match live. */
export function debugGiveBall(state: GameState, idx: number): void {
  const x = ext(state);
  state.phase = 'live';
  x.nextInbound = null;
  x.buzzer = false;
  for (const p of state.players) px(state, p).autoRun = false;
  giveBall(state, state.players[idx], 'silent');
  const p = state.players[idx];
  state.ball.pos.x = p.pos.x;
  state.ball.pos.y = p.pos.y;
  state.ball.pos.z = p.pos.z + SIM.pass.chestHeight;
}

/** Test and tooling helper: put a player on the floor at a spot, standing and idle. */
export function debugPlace(state: GameState, idx: number, x: number, y: number): void {
  const p = state.players[idx];
  const turbo = p.turbo;
  resetPlayer(state, p, x, y);
  p.turbo = turbo;
}

/** Rim center a team attacks. */
export function attackRim(state: GameState, team: TeamId): { x: number; y: number; z: number } {
  return hoopPos(state.attackDir[team]);
}
