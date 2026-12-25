import { hoopPos } from '../shared/court';
import { rngNext } from '../shared/rng';
import type { AthleteTrait, Attributes, PerkId } from '../shared/types';
import { SIM } from './config';
import type { ActionKind, BoxLine, GameEvent, GameState, PlayerState, ShotKind, TeamId } from './types';

/** Per-player working data that the public contract does not carry. Plain JSON. */
export interface PlayerX {
  prevTurbo: boolean;
  prevShoot: boolean;
  prevPass: boolean;
  bufShoot: number;
  bufPass: number;
  lastTurboPress: number;
  turboLock: number;
  turboIdle: number;
  stealCd: number;
  shoveCd: number;
  spinCd: number;
  hitDone: boolean;
  dribbleT: number;
  airborne: boolean;
  indFire: boolean;
  callForBall: number;
  autoRun: boolean;
  shotKind: ShotKind;
  /** 0 set shot, 1 fadeaway, 2 leaner. */
  shotStyle: number;
  gather: number;
  released: boolean;
  firstTick: number;
  bestTick: number;
  lastTick: number;
  takeX: number;
  takeY: number;
  movingShot: boolean;
  sx: number;
  sy: number;
  sz: number;
  ex: number;
  ey: number;
  ez: number;
  arcH: number;
  dunkDist: number;
  dunkTurbo: boolean;
  assistFrom: number;
  /** Bit i set: defender i already rolled a block against this player's current shot or dunk. */
  blockRolled: number;
  elbow: boolean;
}

export interface ShotFlight {
  /** 0 first flight, 1 bank to rim, 2 rattle on the rim. */
  stage: number;
  t: number;
  T: number;
  sx: number;
  sy: number;
  sz: number;
  vx: number;
  vy: number;
  vz: number;
  result: 'swish' | 'rimIn' | 'rimOut' | 'air';
  bank: boolean;
  kind: ShotKind;
  style: number;
  rolled: number;
  assist: number;
}

export interface PassFlight {
  t: number;
  T: number;
  sx: number;
  sy: number;
  sz: number;
  tx: number;
  ty: number;
  tz: number;
  arc: number;
  lob: boolean;
  kind: '' | 'alleyOop' | 'doubleDunk';
  rolled: number;
}

export interface BenchLine {
  athleteId: string;
  team: TeamId;
  stats: BoxLine;
}

export interface SimX {
  p: PlayerX[];
  arrow: TeamId;
  buzzer: boolean;
  clockHold: boolean;
  ballInCourt: boolean;
  deadTicks: number;
  nextInbound: { team: TeamId; x: number; y: number } | null;
  inbounder: number;
  tipTossed: boolean;
  shot: ShotFlight;
  pass: PassFlight;
  reboundLive: boolean;
  reboundTeam: TeamId | -1;
  lastPassFrom: number;
  lastPassTo: number;
  lastPassTick: number;
  clockTeam: TeamId | -1;
  /** Ticks the ball stayed in its current mode, for watchdogs. */
  modeTicks: number;
  lastMode: string;
  bench: BenchLine[];
}

export interface SimState extends GameState {
  x: SimX;
}

export function ext(state: GameState): SimX {
  return (state as SimState).x;
}

export function px(state: GameState, p: PlayerState): PlayerX {
  return (state as SimState).x.p[p.idx];
}

export function rand(state: GameState): number {
  const r = rngNext(state.rngState);
  state.rngState = r.state;
  return r.value;
}

export function randRange(state: GameState, lo: number, hi: number): number {
  return lo + (hi - lo) * rand(state);
}

export function chance(state: GameState, p: number): boolean {
  return rand(state) < p;
}

export function pick<T>(state: GameState, items: readonly T[]): T {
  return items[Math.floor(rand(state) * items.length)];
}

export function emit(state: GameState, event: GameEvent): void {
  state.events.push(event);
}

export function callout(state: GameState, list: readonly string[], team: TeamId | -1, odds = 1): void {
  if (odds >= 1 || chance(state, odds)) emit(state, { type: 'callout', text: pick(state, list), team });
}

export function attrs(p: PlayerState): Attributes {
  return p.slot.athlete.attrs;
}

export function hasPerk(p: PlayerState, perk: PerkId): boolean {
  return p.slot.perks.includes(perk);
}

export function hasTrait(p: PlayerState, trait: AthleteTrait): boolean {
  return p.slot.athlete.traits?.includes(trait) ?? false;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function playerGravity(state: GameState): number {
  return SIM.jump.gravity * (state.setup.modifiers.moonGravity ? SIM.jump.moonGravityMult : 1);
}

export function ballGravity(state: GameState): number {
  return SIM.ball.gravity * (state.setup.modifiers.moonGravity ? SIM.jump.moonGravityMult : 1);
}

export function standReach(p: PlayerState): number {
  return SIM.jump.reachBase + SIM.jump.reachPerHeight * attrs(p).height;
}

export function handZ(p: PlayerState): number {
  return p.pos.z + standReach(p);
}

export function topSpeed(p: PlayerState): number {
  return SIM.move.baseSpeed + SIM.move.speedPerPoint * attrs(p).speed;
}

export function attackSide(state: GameState, team: TeamId): 1 | -1 {
  return state.attackDir[team];
}

export function attackHoop(state: GameState, team: TeamId): { x: number; y: number; z: number } {
  return hoopPos(state.attackDir[team]);
}

export function hoopIndex(side: 1 | -1): 0 | 1 {
  return side === 1 ? 1 : 0;
}

export function otherTeam(team: TeamId): TeamId {
  return team === 0 ? 1 : 0;
}

export function mate(state: GameState, p: PlayerState): PlayerState {
  return state.players[p.idx ^ 1];
}

export function setAction(state: GameState, p: PlayerState, action: ActionKind, dur = 0): void {
  p.action = action;
  p.actionTick = 0;
  p.actionDur = dur;
  p.oopReady = false;
  const x = px(state, p);
  x.hitDone = false;
}

export function isScripted(p: PlayerState): boolean {
  return p.action === 'dunk' || p.action === 'oopJump' || p.action === 'hang';
}

export function isDown(p: PlayerState): boolean {
  return p.action === 'fall' || p.action === 'getUp';
}

export function dunkRange(p: PlayerState, turbo: boolean): number {
  const d = attrs(p).dunking;
  const C = SIM.dunk;
  if (d < C.minRating) return turbo ? C.lowRatingTurboRange + d : 0;
  return C.rangeBase + C.rangePerDunking * d + (turbo ? C.turboRange : 0);
}

export function newPlayerX(): PlayerX {
  return {
    prevTurbo: false,
    prevShoot: false,
    prevPass: false,
    bufShoot: 0,
    bufPass: 0,
    lastTurboPress: -999,
    turboLock: 0,
    turboIdle: 0,
    stealCd: 0,
    shoveCd: 0,
    spinCd: 0,
    hitDone: false,
    dribbleT: 0,
    airborne: false,
    indFire: false,
    callForBall: 0,
    autoRun: false,
    shotKind: 'jumpShot',
    shotStyle: 0,
    gather: 0,
    released: false,
    firstTick: 0,
    bestTick: 0,
    lastTick: 0,
    takeX: 0,
    takeY: 0,
    movingShot: false,
    sx: 0,
    sy: 0,
    sz: 0,
    ex: 0,
    ey: 0,
    ez: 0,
    arcH: 0,
    dunkDist: 0,
    dunkTurbo: false,
    assistFrom: -1,
    blockRolled: 0,
    elbow: false,
  };
}
