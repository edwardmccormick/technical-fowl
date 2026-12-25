import { COURT, hoopPos, isThreePoint } from '../shared/court';
import { SIM } from './config';
import {
  attackSide,
  attrs,
  ballGravity,
  chance,
  clamp,
  emit,
  ext,
  isDown,
  px,
  rand,
  randRange,
} from './state';
import type { GameState, PlayerState, ShotKind } from './types';

export function baseChance(dist: number): number {
  const table = SIM.shot.baseByDistance;
  if (dist <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (dist <= table[i][0]) {
      const [d0, p0] = table[i - 1];
      const [d1, p1] = table[i];
      return p0 + ((p1 - p0) * (dist - d0)) / (d1 - d0);
    }
  }
  return table[table.length - 1][1];
}

export function shootingFactor(rating: number, dist: number): number {
  const C = SIM.shot;
  const f =
    rating <= 5
      ? C.shootingFactorLow + ((1 - C.shootingFactorLow) * rating) / 5
      : 1 + ((C.shootingFactorHigh - 1) * (rating - 5)) / 5;
  const w = clamp(dist / C.shootingFullEffectDist, C.shootingMinEffect, 1);
  return 1 + (f - 1) * w;
}

export function timingFactor(shooting: number, releaseTick: number, bestTick: number): number {
  const C = SIM.shot;
  const window = C.timingWindowBase + C.timingWindowPerShooting * shooting;
  const off = Math.abs(releaseTick - bestTick);
  if (off <= window) return 1;
  return Math.max(C.timingMin, 1 - (off - window) * C.timingFalloffPerTick);
}

export function pressureFactor(state: GameState, shooter: PlayerState, relieved: boolean): number {
  const C = SIM.shot;
  const hoop = hoopPos(attackSide(state, shooter.team));
  const hx = hoop.x - shooter.pos.x;
  const hy = hoop.y - shooter.pos.y;
  let sum = 0;
  for (const opp of state.players) {
    if (opp.team === shooter.team || isDown(opp) || opp.action === 'stagger') continue;
    const dx = opp.pos.x - shooter.pos.x;
    const dy = opp.pos.y - shooter.pos.y;
    const dd = Math.hypot(dx, dy);
    if (dd >= C.pressureRadius) continue;
    const a = attrs(opp);
    let w = (1 - dd / C.pressureRadius) * (C.pressureBase + C.pressurePerHeight * a.height + C.pressurePerBlocking * a.blocking);
    if (opp.action === 'blockJump' && opp.pos.z > 0.5) w *= C.pressureAirMult;
    if (dx * hx + dy * hy <= 0) w *= C.pressureBehindMult;
    sum += w;
  }
  sum *= 1 - C.shooterHeightRelief * attrs(shooter).height;
  if (relieved) sum *= C.pressureStyleRelief;
  return clamp(1 - sum, C.pressureMin, 1);
}

export interface ShotContext {
  kind: ShotKind;
  /** 0 set, 1 fadeaway, 2 leaner. */
  style: number;
  dist: number;
  timing: number;
  moving: boolean;
}

export function makeProbability(state: GameState, p: PlayerState, ctx: ShotContext): number {
  const C = SIM.shot;
  const a = attrs(p);
  let prob: number;
  if (ctx.kind === 'layup' || ctx.kind === 'putback') {
    const pf = pressureFactor(state, p, false);
    const soft = 1 - (1 - pf) * C.layupPressureSoftness;
    if (ctx.kind === 'layup') {
      prob = C.layupBase * (1 + (a.dunking - 5) * C.layupPerDunking + (a.shooting - 5) * C.layupPerShooting) * soft;
    } else {
      prob = (C.putbackBase + C.putbackPerDunking * a.dunking + C.putbackPerHeight * a.height) * soft;
    }
    if (p.onFire) prob += C.fireLayupBonus;
  } else {
    const relieved = ctx.kind === 'hook' || ctx.style === 1;
    prob = baseChance(ctx.dist) * shootingFactor(a.shooting, ctx.dist) * ctx.timing * pressureFactor(state, p, relieved);
    if (ctx.kind === 'hook') prob *= C.hookMult;
    else if (ctx.style === 1) prob *= C.fadeMult;
    else if (ctx.style === 2) prob *= C.leanMult;
    else if (ctx.moving) prob *= C.movingPenalty;
    if (p.onFire) prob = Math.max(prob, Math.min(C.fireCap, prob + C.fireBonus));
  }
  return clamp(prob, C.minChance, C.maxChance);
}

/** Send the ball on a ballistic path that reaches the target after T ticks. */
export function launchShotLeg(state: GameState, tx: number, ty: number, tz: number, T: number): void {
  const b = state.ball;
  const s = ext(state).shot;
  const sec = T * SIM.dt;
  s.t = 0;
  s.T = T;
  s.sx = b.pos.x;
  s.sy = b.pos.y;
  s.sz = b.pos.z;
  s.vx = (tx - b.pos.x) / sec;
  s.vy = (ty - b.pos.y) / sec;
  s.vz = (tz - b.pos.z) / sec + 0.5 * ballGravity(state) * sec;
  b.vel.x = s.vx;
  b.vel.y = s.vy;
  b.vel.z = s.vz;
}

export function rimTarget(state: GameState, side: 1 | -1, result: 'swish' | 'rimIn' | 'rimOut' | 'air', fromX: number, fromY: number): { x: number; y: number; z: number } {
  const hoop = hoopPos(side);
  if (result === 'swish') {
    return { x: hoop.x + randRange(state, -0.12, 0.12), y: hoop.y + randRange(state, -0.12, 0.12), z: hoop.z };
  }
  if (result === 'air') {
    const d = Math.hypot(hoop.x - fromX, hoop.y - fromY) || 1;
    const short = randRange(state, 1.6, 3.2) * (chance(state, 0.75) ? 1 : -0.6);
    const off = randRange(state, -1.5, 1.5);
    const ux = (fromX - hoop.x) / d;
    const uy = (fromY - hoop.y) / d;
    return { x: hoop.x + ux * short - uy * off, y: hoop.y + uy * short + ux * off, z: hoop.z - 0.6 };
  }
  const ang = rand(state) * Math.PI * 2;
  return { x: hoop.x + Math.cos(ang) * COURT.rimRadius, y: hoop.y + Math.sin(ang) * COURT.rimRadius, z: hoop.z + 0.1 };
}

/** Release a shot from the current ball position. Decides the outcome and starts the flight. */
export function releaseShot(state: GameState, p: PlayerState, kind: ShotKind, style: number, timing: number): void {
  const C = SIM.shot;
  const x = ext(state);
  const me = px(state, p);
  const b = state.ball;
  const side = attackSide(state, p.team);
  const hoop = hoopPos(side);
  const dist = Math.hypot(hoop.x - p.pos.x, hoop.y - p.pos.y);
  const ranged = kind === 'jumpShot' || kind === 'hook';
  const value = ranged && isThreePoint(me.takeX, me.takeY, side) ? 3 : 2;
  const prob = makeProbability(state, p, { kind, style, dist, timing, moving: me.movingShot });
  const will = chance(state, prob);
  const close = kind === 'layup' || kind === 'putback';
  const inFront = (hoop.x - p.pos.x) * side > 1.5;

  let result: 'swish' | 'rimIn' | 'rimOut' | 'air';
  let bank = false;
  if (will) {
    const swish = close ? 0.25 : C.swishBase + C.swishPerShooting * attrs(p).shooting;
    result = chance(state, swish) ? 'swish' : 'rimIn';
    bank = inFront && chance(state, close ? C.layupBankChance : dist < C.bankMaxDist ? C.bankChance : 0);
  } else {
    const air = close ? 0 : dist > C.airballFarDist ? C.airballFarChance : C.airballChance + (1 - timing) * 0.5;
    result = chance(state, air) ? 'air' : 'rimOut';
    bank = result === 'rimOut' && inFront && chance(state, close ? C.layupBankChance * 0.7 : C.bankChance);
  }

  p.hasBall = false;
  me.released = true;
  b.mode = 'shot';
  b.holder = -1;
  b.from = p.idx;
  b.to = -1;
  b.willScore = will;
  b.shotValue = value;
  b.shotSide = side;
  b.lastTouch = p.idx;
  b.lastTeam = p.team;
  b.flaming = p.onFire;

  const s = x.shot;
  s.stage = 0;
  s.result = result;
  s.bank = bank;
  s.kind = kind;
  s.style = kind === 'hook' ? 1 : style;
  s.rolled = 0;
  s.assist =
    x.lastPassTo === p.idx && x.lastPassFrom >= 0 && state.tick - x.lastPassTick <= C.assistWindowTicks ? x.lastPassFrom : -1;

  const sec = close
    ? C.layupFlightBase + C.layupFlightPerFoot * dist
    : Math.min(C.flightMax, C.flightBase + C.flightPerFoot * dist);
  const T = Math.max(8, Math.round(sec * SIM.tickRate * (state.setup.modifiers.moonGravity ? 1.2 : 1)));
  if (bank) {
    const bx = side === 1 ? COURT.length - COURT.backboardInset - 0.2 : COURT.backboardInset + 0.2;
    const by = hoop.y + clamp((p.pos.y - hoop.y) * 0.12, -1.2, 1.2);
    launchShotLeg(state, bx, by, COURT.rimHeight + 1.3, T);
  } else {
    const t = rimTarget(state, side, result, p.pos.x, p.pos.y);
    launchShotLeg(state, t.x, t.y, t.z, T);
  }

  p.stats.fga++;
  if (value === 3) p.stats.tpa++;
  emit(state, { type: 'shotReleased', player: p.idx, kind, value });
}
