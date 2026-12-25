import { COURT, hoopPos } from '../shared/court';
import type { Rng } from '../shared/rng';
import type { AthleteDef, Attributes, PadInput } from '../shared/types';
import type { athleteAiStyle } from '../meta/species';
import type { ActionKind, GameState, PlayerState } from '../sim/types';
import type { Skill } from './config';

export interface Point {
  x: number;
  y: number;
}

export interface Seen extends Point {
  idx: number;
  z: number;
  vx: number;
  vy: number;
  action: ActionKind;
  actionTick: number;
  actionDur: number;
  hasBall: boolean;
  attrs: Attributes;
}

export type Plan =
  | { kind: 'hold'; x: number; y: number }
  | { kind: 'drive' }
  | { kind: 'shoot'; mx: number; my: number }
  | { kind: 'fake' }
  | { kind: 'pass' };

export interface Mind {
  rng: Rng;
  last: PadInput;
  athlete: AthleteDef | null;
  plan: Plan;
  planTick: number;
  nextThink: number;
  driveStart: number;
  driveSide: 1 | -1;
  sideTick: number;
  gotBallTick: number;
  hadBall: boolean;
  releaseError: number;
  burst: boolean;
  turboScript: boolean[];
  spinDir: Point | null;
  mateReadyTicks: number;
  mateCallTicks: number;
  dish: boolean;
  spot: Point;
  spotUntil: number;
  cutUntil: number;
  nextOop: number;
  /** Start tick of the event that the current roll belongs to. */
  rollKey: number;
  roll: number;
  crash: boolean;
  jumped: number;
  nextSwipe: number;
  nextShove: number;
  guardOffset: Point;
  guardOffsetUntil: number;
  tipError: number;
  inboundWait: number;
}

export interface TeamMind {
  /** guard[slot] is the opponent index that the player in that slot defends. */
  guard: [number, number];
  tick: number;
}

export interface Ctx {
  state: GameState;
  p: PlayerState;
  m: PlayerState;
  attrs: Attributes;
  opps: [Seen, Seen];
  side: 1 | -1;
  hoop: Point;
  ownHoop: Point;
  skill: Skill;
  strength: number;
  style: ReturnType<typeof athleteAiStyle>;
  mind: Mind;
  team: TeamMind;
  rng: Rng;
  out: PadInput;
  mateHuman: boolean;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function gauss(rng: Rng): number {
  return Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(Math.PI * 2 * rng.next());
}

/** Bernoulli draw for an event that has the given rate per second. */
export function perSecond(rng: Rng, rate: number): boolean {
  return rng.chance(rate / 60);
}

export function press(c: Ctx, key: 'shoot' | 'pass'): void {
  c.out[key] = !c.mind.last[key];
}

export function steer(c: Ctx, dx: number, dy: number): void {
  const n = Math.hypot(dx, dy);
  if (n < 0.001) return;
  c.out.mx = (dx / n) * c.skill.stickEffort;
  c.out.my = (dy / n) * c.skill.stickEffort;
}

export function moveTo(c: Ctx, target: Point, slack = 0.8): number {
  const dx = target.x - c.p.pos.x;
  const dy = target.y - c.p.pos.y;
  const d = Math.hypot(dx, dy);
  if (d > slack) steer(c, dx, dy);
  return d;
}

export function inCourt(pt: Point, margin = 2): Point {
  return { x: clamp(pt.x, margin, COURT.length - margin), y: clamp(pt.y, margin, COURT.width - margin) };
}

export function toward(from: Point, to: Point, feet: number): Point {
  const d = dist(from, to) || 1;
  return { x: from.x + ((to.x - from.x) / d) * feet, y: from.y + ((to.y - from.y) / d) * feet };
}

/** Distance of a point from the segment a-b, and the position of its projection as a share of a-b. */
export function lane(a: Point, b: Point, q: Point): { off: number; at: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy || 1;
  const at = ((q.x - a.x) * dx + (q.y - a.y) * dy) / len2;
  const u = clamp(at, 0, 1);
  return { off: Math.hypot(a.x + dx * u - q.x, a.y + dy * u - q.y), at };
}

export function isOut(o: Seen): boolean {
  return o.action === 'fall' || o.action === 'getUp' || o.action === 'stagger' || o.action === 'hang';
}

export function canGuard(o: Seen): boolean {
  return !isOut(o) && o.z < 0.5;
}

export function secondsLeft(state: GameState): number {
  return Math.min(state.shotClock, state.clock) / state.setup.rules.clockRate;
}

export function useTurbo(c: Ctx, want: boolean, start: number, stop: number): void {
  const t = c.p.onFire ? 1 : c.p.turbo;
  if (!want || t <= stop) c.mind.burst = false;
  else if (t >= start) c.mind.burst = true;
  c.out.turbo = c.mind.burst;
}

export function rimOf(side: 1 | -1): Point {
  const h = hoopPos(side);
  return { x: h.x, y: h.y };
}
