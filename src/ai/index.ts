import { Rng } from '../shared/rng';
import { NEUTRAL_PAD, type Difficulty, type MatchSetup, type PadInput } from '../shared/types';
import { athleteAiStyle } from '../meta/species';
import { inbounderIndex, SIM } from '../sim/index';
import { ballGravity, playerGravity } from '../sim/state';
import type { GameState, PlayerState } from '../sim/types';
import { AI_CONFIG, skillAt, type Skill } from './config';
import { gauss, moveTo, press, rimOf, type Ctx, type Mind, type Seen, type TeamMind } from './context';
import { chaseLoose, defend, defendInbound, defendPass, followShot } from './defense';
import { inbound, receiveInbound, supportBall, withBall } from './offense';

export { AI_CONFIG } from './config';

export interface AiOptions {
  /** 0..1. Replaces the strength that setup.difficulty gives. */
  strength?: number;
}

export interface Ai {
  /** Call once per tick for each CPU player, before stepMatch. */
  input(state: GameState, idx: number): PadInput;
  reset(): void;
}

const HISTORY = 40;
const TIERS: readonly Difficulty[] = ['rookie', 'pro', 'allstar', 'legend'];

function newMind(seed: number, idx: number): Mind {
  return {
    rng: new Rng((Math.imul(seed ^ 0x5f3759df, 2654435761) + idx * 7919 + 101) | 0),
    last: { ...NEUTRAL_PAD },
    plan: { kind: 'hold', x: 47, y: 25 },
    nextThink: 0,
    driveStart: 0,
    softFinish: false,
    driveSide: 1,
    sideTick: -999,
    gotBallTick: 0,
    hadBall: false,
    releaseError: 0,
    burst: false,
    turboScript: [],
    mateReadyTicks: 0,
    mateCallTicks: 0,
    dish: true,
    spot: { x: 47, y: 25 },
    spotUntil: 0,
    cutUntil: 0,
    nextOop: 0,
    rollKey: -1e9,
    roll: 0,
    crash: true,
    sawPass: false,
    passSwiped: false,
    jumped: -1e9,
    nextSwipe: 0,
    nextShove: 0,
    guardOffset: { x: 0, y: 0 },
    guardOffsetUntil: 0,
    tipError: 0,
    inboundWait: 20,
  };
}

function snapshot(p: PlayerState): Seen {
  return {
    idx: p.idx,
    x: p.pos.x,
    y: p.pos.y,
    z: p.pos.z,
    vx: p.vel.x,
    vy: p.vel.y,
    action: p.action,
    actionTick: p.actionTick,
    actionDur: p.actionDur,
    hasBall: p.hasBall,
    attrs: p.slot.athlete.attrs,
  };
}

function tipOff(c: Ctx): void {
  const { state, p, mind, skill } = c;
  if ((p.idx & 1) === 1) return;
  if (state.phaseTick <= 2) mind.tipError = Math.abs(gauss(c.rng)) * skill.timingError * 0.8;
  if (state.phaseTick <= SIM.rules.tipTossTick || p.action !== 'free') return;
  const ballTicks = (state.ball.vel.z / ballGravity(state)) * SIM.tickRate;
  const jumpTicks = (Math.sqrt(2 * SIM.jump.gravity * SIM.jump.tipApex) / playerGravity(state)) * SIM.tickRate;
  if (ballTicks <= jumpTicks - 2 - mind.tipError) press(c, 'shoot');
}

function decide(c: Ctx): void {
  const { state, p, m } = c;
  if (state.phase === 'tipoff') return tipOff(c);
  const inbounder = inbounderIndex(state);
  if (inbounder >= 0) {
    if (inbounder === p.idx) {
      if (p.action === 'inbounder') inbound(c);
      return;
    }
    if (inbounder === m.idx) return receiveInbound(c, m.pos);
    return defendInbound(c, inbounder);
  }
  if (p.hasBall) return withBall(c);
  switch (state.ball.mode) {
    case 'loose':
      return chaseLoose(c);
    case 'shot':
      return followShot(c);
    case 'pass': {
      const from = state.players[state.ball.from];
      if (from && from.team !== p.team) return defendPass(c);
      if (state.ball.to === p.idx) {
        if (p.action !== 'oopJump') moveTo(c, state.ball.pos, 6);
        return;
      }
      return supportBall(c);
    }
    case 'held':
      return state.possession === p.team ? supportBall(c) : defend(c);
    case 'dead':
      moveTo(c, { x: 47, y: 25 }, 6);
  }
}

export function createAi(setup: MatchSetup, opts: AiOptions = {}): Ai {
  let minds: Mind[] = [];
  let teams: [TeamMind, TeamMind];
  let history: Seen[][] = [];
  let lastTick = -1;
  const skills = new Map<number, Skill>();

  function reset(): void {
    minds = [0, 1, 2, 3].map((i) => newMind(setup.seed, i));
    teams = [
      { guard: [2, 3], tick: -1 },
      { guard: [0, 1], tick: -1 },
    ];
    history = [];
    lastTick = -1;
  }
  reset();

  function strengthOf(state: GameState, p: PlayerState): number {
    const m = state.players[p.idx ^ 1];
    const smart = m.slot.control.kind === 'human' && m.slot.perks.includes('smartTeammate');
    const scale = AI_CONFIG.strengthByDifficulty;
    let s = opts.strength ?? scale[setup.difficulty];
    if (smart) {
      const above = TIERS.map((t) => scale[t]).find((v) => v > s + 0.001);
      s = above ?? 1;
    }
    const cb = AI_CONFIG.comeback;
    if (cb.enabled && state.score[1 - p.team] - state.score[p.team] >= cb.deficit) s += cb.strengthBonus;
    return Math.max(0, Math.min(1, s));
  }

  function skillFor(strength: number): Skill {
    let s = skills.get(strength);
    if (!s) {
      s = skillAt(strength);
      skills.set(strength, s);
    }
    return s;
  }

  function see(state: GameState, idx: number, skill: Skill): Seen {
    const delay = Math.min(Math.round(skill.reactTicks), history.length - 1);
    const old = history[history.length - 1 - delay][idx];
    const lead = (delay / 60) * skill.anticipation;
    return { ...old, x: old.x + old.vx * lead, y: old.y + old.vy * lead, attrs: state.players[idx].slot.athlete.attrs };
  }

  function input(state: GameState, idx: number): PadInput {
    const p = state.players[idx];
    const mind = minds[idx];
    if (state.tick < lastTick) history = [];
    if (state.tick !== lastTick || history.length === 0) {
      lastTick = state.tick;
      history.push(state.players.map(snapshot));
      if (history.length > HISTORY) history.shift();
    }
    const out: PadInput = { ...NEUTRAL_PAD };
    if (state.phase === 'periodEnd' || state.phase === 'final') {
      mind.last = out;
      mind.turboScript = [];
      return { ...out };
    }
    const strength = strengthOf(state, p);
    const skill = skillFor(strength);
    const side = state.attackDir[p.team];
    const first = (1 - p.team) * 2;
    const c: Ctx = {
      state,
      p,
      m: state.players[idx ^ 1],
      attrs: p.slot.athlete.attrs,
      opps: [see(state, first, skill), see(state, first + 1, skill)],
      side,
      hoop: rimOf(side),
      ownHoop: rimOf(side === 1 ? -1 : 1),
      skill,
      strength,
      style: athleteAiStyle(p.slot.athlete),
      mind,
      team: teams[p.team],
      rng: mind.rng,
      out,
      mateHuman: state.players[idx ^ 1].slot.control.kind === 'human',
    };
    if (state.ball.mode !== 'pass') mind.sawPass = false;
    decide(c);
    if (mind.turboScript.length > 0) {
      if (p.hasBall && p.action === 'free' && !out.shoot && !out.pass) out.turbo = mind.turboScript.shift()!;
      else mind.turboScript = [];
    }
    mind.hadBall = p.hasBall;
    mind.last = out;
    return { ...out };
  }

  return { input, reset };
}
