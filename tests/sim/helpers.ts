import { hoopPos } from '../../src/shared/court';
import { Rng } from '../../src/shared/rng';
import {
  DEFAULT_RULES,
  type Attributes,
  type MatchSetup,
  type Modifiers,
  type PadInput,
  type PerkId,
  type PlayerSlot,
  type Rules,
} from '../../src/shared/types';
import {
  createMatch,
  debugGiveBall,
  debugPlace,
  dunkRangeOf,
  startNextPeriod,
  stepMatch,
  ticksToBestRelease,
  type SimState,
} from '../../src/sim/index';
import type { GameEvent, GameState, PlayerState } from '../../src/sim/types';

export const AVERAGE: Attributes = {
  height: 5,
  weight: 5,
  speed: 5,
  power: 5,
  shooting: 5,
  dunking: 5,
  stealing: 5,
  blocking: 5,
};

export function slot(id: string, attrs: Partial<Attributes> = {}, perks: PerkId[] = []): PlayerSlot {
  return {
    athlete: {
      id,
      name: id.toUpperCase(),
      attrs: { ...AVERAGE, ...attrs },
      appearance: { headId: 'mallard', skinTone: 0, jerseyNumber: 7 },
      archetype: 'custom',
    },
    control: { kind: 'cpu' },
    perks,
  };
}

export interface SetupOptions {
  seed?: number;
  attrs?: Partial<Attributes>[];
  perks?: PerkId[][];
  rules?: Partial<Rules>;
  modifiers?: Modifiers;
}

export function makeSetup(o: SetupOptions = {}): MatchSetup {
  const a = o.attrs ?? [];
  const k = o.perks ?? [];
  return {
    teams: [
      {
        teamId: 'mallards',
        name: 'Test Mallards',
        abbr: 'MAL',
        uniform: { primary: '#d8232a', secondary: '#ffffff', trim: '#111111' },
        players: [slot('a0', a[0], k[0]), slot('a1', a[1], k[1])],
      },
      {
        teamId: 'geese',
        name: 'Test Geese',
        abbr: 'GSE',
        uniform: { primary: '#2340d8', secondary: '#ffffff', trim: '#111111' },
        players: [slot('b0', a[2], k[2]), slot('b1', a[3], k[3])],
      },
    ],
    rules: { ...DEFAULT_RULES, ...o.rules },
    seed: o.seed ?? 1,
    difficulty: 'pro',
    arenaId: 'royal',
    modifiers: o.modifiers ?? {},
  };
}

export function pad(p: Partial<PadInput> = {}): PadInput {
  return { mx: 0, my: 0, turbo: false, shoot: false, pass: false, ...p };
}

export function idle(): PadInput[] {
  return [pad(), pad(), pad(), pad()];
}

export function place(state: GameState, idx: number, x: number, y: number): void {
  debugPlace(state, idx, x, y);
}

/** A live match with the ball in the hands of `holder`, everybody else parked far from the play. */
export function liveScene(o: SetupOptions & { holder?: number } = {}): SimState {
  const state = createMatch(makeSetup(o)) as SimState;
  place(state, 0, 60, 25);
  place(state, 1, 60, 45);
  place(state, 2, 20, 5);
  place(state, 3, 20, 45);
  debugGiveBall(state, o.holder ?? 0);
  return state;
}

export function step(state: GameState, inputs: PadInput[], ticks = 1, sink?: GameEvent[]): void {
  for (let i = 0; i < ticks; i++) {
    stepMatch(state, inputs);
    if (sink) sink.push(...state.events);
  }
}

export function stepUntil(
  state: GameState,
  inputs: (s: GameState) => PadInput[],
  done: (s: GameState, events: GameEvent[]) => boolean,
  maxTicks = 600,
  sink?: GameEvent[],
): boolean {
  for (let i = 0; i < maxTicks; i++) {
    stepMatch(state, inputs(state));
    if (sink) sink.push(...state.events);
    if (done(state, state.events)) return true;
  }
  return false;
}

/** Player 0 shoots a well-timed jump shot from the current spot. Returns true on a make. */
export function takeTimedShot(state: SimState, idx = 0, releaseOffset = 0): { made: boolean; blocked: boolean; value: number } {
  let made = false;
  let blocked = false;
  let value = 0;
  let over = false;
  let started = false;
  stepUntil(
    state,
    (s) => {
      const inputs = idle();
      const t = ticksToBestRelease(s, idx);
      if (!started) {
        inputs[idx].shoot = true;
        started = true;
      } else if (t !== null && t > 1 - releaseOffset) inputs[idx].shoot = true;
      return inputs;
    },
    (_s, events) => {
      for (const e of events) {
        if (e.type === 'score' && e.player === idx) {
          made = true;
          value = e.points;
          over = true;
        } else if (e.type === 'miss' && e.player === idx) over = true;
        else if (e.type === 'block') {
          blocked = true;
          over = true;
        }
      }
      return over;
    },
    400,
  );
  return { made, blocked, value };
}

interface BotMind {
  plan: 'drive' | 'three' | 'mid';
  planTick: number;
  holdShoot: boolean;
  reactTick: number;
  wait: number;
}

export interface Bots {
  rng: Rng;
  minds: BotMind[];
  last: PadInput[];
}

export function createBots(seed: number): Bots {
  return {
    rng: new Rng((seed * 7919 + 17) | 0),
    minds: [0, 1, 2, 3].map(() => ({ plan: 'drive', planTick: -999, holdShoot: false, reactTick: -999, wait: 0 })),
    last: idle(),
  };
}

function moveTo(out: PadInput, p: PlayerState, x: number, y: number, slack = 1): number {
  const dx = x - p.pos.x;
  const dy = y - p.pos.y;
  const d = Math.hypot(dx, dy);
  if (d > slack) {
    out.mx = dx / d;
    out.my = dy / d;
  }
  return d;
}

function press(out: PadInput, last: PadInput, key: 'shoot' | 'pass'): void {
  out[key] = !last[key];
}

function botFor(state: GameState, bots: Bots, p: PlayerState): PadInput {
  const out = pad();
  const mind = bots.minds[p.idx];
  const last = bots.last[p.idx];
  const rng = bots.rng;
  const b = state.ball;
  const side = state.attackDir[p.team];
  const hoop = hoopPos(side);
  const ownHoop = hoopPos(side === 1 ? -1 : 1);
  const m = state.players[p.idx ^ 1];
  const d = Math.hypot(hoop.x - p.pos.x, hoop.y - p.pos.y);

  if (state.phase === 'periodEnd' || state.phase === 'final') return out;
  if (state.phase === 'tipoff') {
    if ((p.idx & 1) === 0 && b.vel.z < 6 && b.pos.z > 9 && state.phaseTick > 45 && rng.chance(0.3)) press(out, last, 'shoot');
    return out;
  }
  if (p.action === 'inbounder') {
    if (state.phaseTick > 25 && rng.chance(0.1)) press(out, last, 'pass');
    return out;
  }

  if (p.hasBall) {
    if (p.action === 'jumpShot' || p.action === 'hook' || p.action === 'layup') {
      const t = ticksToBestRelease(state, p.idx);
      out.shoot = t !== null && t > mind.wait;
      return out;
    }
    if (p.action === 'dunk') {
      if (m.oopReady && rng.chance(0.5)) press(out, last, 'pass');
      return out;
    }
    if (p.action !== 'free' && p.action !== 'catch') return out;
    if (state.tick - mind.planTick > 240 || mind.planTick < 0) {
      const a = p.slot.athlete.attrs;
      const r = rng.next() * (8 + a.shooting + a.dunking);
      mind.plan = r < 3 + a.dunking ? 'drive' : r < 5 + a.dunking + a.shooting * 0.6 ? 'three' : 'mid';
      mind.planTick = state.tick;
      mind.wait = rng.int(-3, 3);
    }
    if (m.oopReady) {
      press(out, last, 'pass');
      return out;
    }
    const range = dunkRangeOf(state, p.idx, true);
    const hurry = state.shotClock < 5 || state.clock < 3;
    let near = 99;
    for (const q of state.players) {
      if (q.team !== p.team) near = Math.min(near, Math.hypot(q.pos.x - p.pos.x, q.pos.y - p.pos.y));
    }
    if (near < 4 && d > 10 && m.action === 'free' && rng.chance(0.02)) {
      press(out, last, 'pass');
      return out;
    }
    if (hurry) {
      out.shoot = true;
      out.mx = side;
      return out;
    }
    if (mind.plan === 'drive') {
      moveTo(out, p, hoop.x - side * 1, hoop.y, 0.5);
      out.turbo = p.turbo > 0.15 && d < 30;
      if ((range > 0 && d < range - 1) || d < 6) out.shoot = true;
      return out;
    }
    const want = mind.plan === 'three' ? 25 : 15;
    const ang = Math.atan2(p.pos.y - hoop.y, (p.pos.x - hoop.x) * -side);
    const a2 = Math.max(-1.2, Math.min(1.2, ang));
    const sx = hoop.x - side * Math.cos(a2) * want;
    const sy = hoop.y + Math.sin(a2) * want;
    const left = moveTo(out, p, sx, sy, 1.2);
    if (left <= 1.2) {
      out.mx = 0;
      out.my = 0;
      if (Math.hypot(p.vel.x, p.vel.y) < 2) out.shoot = true;
    }
    return out;
  }

  const teamBall = state.possession === p.team;
  if (teamBall && b.mode !== 'shot') {
    if (p.action === 'oopJump') return out;
    const wingY = m.pos.y < 25 ? 37 : 13;
    moveTo(out, p, hoop.x - side * 9, wingY, 1.5);
    const mateD = Math.hypot(hoop.x - m.pos.x, hoop.y - m.pos.y);
    if (m.hasBall && d < 22 && p.turbo > 0.3) {
      if (m.action === 'dunk' && d < 20 && rng.chance(0.02)) {
        out.turbo = true;
        press(out, last, 'shoot');
      } else if (m.action === 'free' && mateD < 40 && mateD > 14 && rng.chance(0.004)) {
        out.turbo = true;
        press(out, last, 'shoot');
      }
    }
    return out;
  }

  if (b.mode === 'loose' || b.mode === 'shot') {
    const tx = b.mode === 'shot' ? hoopPos(b.shotSide).x - b.shotSide * 3 : b.pos.x + b.vel.x * 0.2;
    const ty = b.mode === 'shot' ? 25 + (p.idx & 1 ? 2 : -2) : b.pos.y + b.vel.y * 0.2;
    const left = moveTo(out, p, tx, ty, 0.5);
    out.turbo = b.mode === 'loose' && left > 4;
    if (b.mode === 'loose' && left < 3 && b.pos.z > 8 && b.vel.z < 2 && rng.chance(0.25)) out.shoot = true;
    else if (last.shoot && p.action === 'blockJump') out.shoot = true;
    return out;
  }

  const man = state.players[(p.idx + 2) % 4];
  const carrier = man.hasBall;
  const gap = carrier ? 2.6 : 5;
  const mx = ownHoop.x - man.pos.x;
  const my = ownHoop.y - man.pos.y;
  const md = Math.hypot(mx, my) || 1;
  const left = moveTo(out, p, man.pos.x + (mx / md) * gap, man.pos.y + (my / md) * gap, 0.6);
  out.turbo = left > 6 && p.turbo > 0.2;
  const dist = Math.hypot(man.pos.x - p.pos.x, man.pos.y - p.pos.y);
  if (carrier && dist < 5) {
    const shooting = man.action === 'jumpShot' || man.action === 'hook' || man.action === 'layup' || man.action === 'dunk';
    if (shooting) {
      if (state.tick - mind.reactTick > 50 && man.actionTick >= 4 && rng.chance(0.2)) {
        mind.reactTick = state.tick;
        out.turbo = p.turbo > 0.1;
        press(out, last, 'shoot');
      }
    } else if (rng.chance(0.02)) {
      press(out, last, 'pass');
      out.turbo = rng.chance(0.2) && p.turbo > 0.2;
    }
  }
  return out;
}

export function botInputs(state: GameState, bots: Bots): PadInput[] {
  const inputs = state.players.map((p) => botFor(state, bots, p));
  bots.last = inputs;
  return inputs;
}

export interface MatchReport {
  state: GameState;
  counts: Record<string, number>;
  kinds: Record<string, number>;
  ticks: number;
  longestBallMode: number;
  finished: boolean;
}

/** Play a whole match with the scripted bots. */
export function playBotMatch(setup: MatchSetup, maxTicks = 200000): MatchReport {
  const state = createMatch(setup);
  const bots = createBots(setup.seed);
  const counts: Record<string, number> = {};
  const kinds: Record<string, number> = {};
  let longest = 0;
  let ticks = 0;
  while (state.phase !== 'final' && ticks < maxTicks) {
    if (state.phase === 'periodEnd') {
      startNextPeriod(state);
      continue;
    }
    stepMatch(state, botInputs(state, bots));
    ticks++;
    for (const e of state.events) {
      counts[e.type] = (counts[e.type] ?? 0) + 1;
      if (e.type === 'score') kinds[e.kind] = (kinds[e.kind] ?? 0) + 1;
    }
    const x = (state as SimState).x;
    if (state.ball.mode !== 'dead' && x.modeTicks > longest) longest = x.modeTicks;
  }
  return { state, counts, kinds, ticks, longestBallMode: longest, finished: state.phase === 'final' };
}
